/**
 * Conversations: one persistent history per chat, shared by TEXT and VOICE.
 * - Text turns run Gemini with the SAME tools + policy engine as voice calls.
 * - Voice transcripts and Myraa's actions are appended into the same history.
 * - Every new turn (text or voice) is primed with that history, so Myraa recalls earlier
 *   messages and can answer follow-ups whichever mode the user switches to.
 */
import { GoogleGenAI } from "@google/genai";
import { db, uid, Conversation, ConversationMessage } from "./db";
import { ops, logEvent, pushSnapshot, hooks, AuditEvent, LiveSessionInfo } from "./ops";
import { toolDeclarations, executeTool, SessionCtx, sessionCtxs, autoEscalate } from "./tools";
import { inboundPrompt, merchantPrompt, customerPrompt } from "./prompt";
import { detectSecretSharing, detectTriggers, detectUserLanguage, quickSentiment } from "./policy";

const CHAT_MODELS = () => [
  process.env.CHAT_MODEL || "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
];

/** Fast text generation with per-model timeout and fallback across active Flash tiers. */
async function generate(ai: GoogleGenAI, contents: any[], config: any) {
  const errors: string[] = [];
  for (const model of CHAT_MODELS()) {
    try {
      const extra = /^gemini-2\.5/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {};
      return await Promise.race([
        ai.models.generateContent({ model, contents, config: { ...config, ...extra } }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 12000)),
      ]);
    } catch (e: any) {
      const msg = String(e?.message || e);
      errors.push(`${model}: ${msg}`);
      console.warn(`[Chat] ${model} failed: ${msg}`);
    }
  }
  throw new Error(errors.join(" | "));
}
const now = () => new Date().toISOString();

/** session id (voice call or chat) → conversation id */
const sessionToConv = new Map<string, string>();
export const chatSessionId = (convId: string) => `CHAT-${convId}`;

export function linkSession(sessionId: string, convId: string) { sessionToConv.set(sessionId, convId); }
export function unlinkSession(sessionId: string) { sessionToConv.delete(sessionId); }
export function conversationForSession(sessionId: string) {
  const id = sessionToConv.get(sessionId);
  return id ? db.conversations.find((c) => c.id === id) : undefined;
}

export function getConversation(id: string) { return db.conversations.find((c) => c.id === id); }

export function createConversation(persona: Conversation["persona"]) {
  const c: Conversation = { id: uid("CNV"), title: "New chat", createdAt: now(), updatedAt: now(), persona, messages: [] };
  db.conversations.push(c);
  pushSnapshot();
  return c;
}

export function appendMessage(c: Conversation, m: Omit<ConversationMessage, "id" | "at"> & { at?: string }) {
  const text = m.text.trim();
  if (!text) return;
  const msg: ConversationMessage = { id: uid("MSG"), at: m.at || now(), ...m, text };
  const refMatch = text.match(/MYR-\d{4}-\d{5}/);
  if (refMatch) msg.caseRef = refMatch[0];
  c.messages.push(msg);
  c.updatedAt = msg.at;
  if (c.title === "New chat" && m.role === "myraa" && m.channel === "voice") c.title = `Voice chat · ${new Date(msg.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
  if ((c.title === "New chat" || c.title.startsWith("Voice chat ·")) && m.role === "user") c.title = text.replace(/\s+/g, " ").slice(0, 42) + (text.length > 42 ? "…" : "");
  pushSnapshot();
  return msg;
}

/** Myraa's actions (tool results, approvals, escalations, guardrails) become part of the conversation. */
hooks.onSessionEvent = (ev: AuditEvent) => {
  if (!ev.sessionId || !["tool", "guardrail", "escalation", "approval"].includes(ev.kind)) return;
  if (ev.title.startsWith("🖥️ Bank portal: ") && !/registered|FAILED/.test(ev.title)) return; // keep step noise out
  const c = conversationForSession(ev.sessionId);
  if (!c) return;
  appendMessage(c, { role: "action", text: ev.title, tier: ev.tier, channel: ev.sessionId.startsWith("CHAT-") ? "chat" : "voice" });
};

// ---------------------------------------------------------------- shared memory text
function lineFor(m: ConversationMessage) {
  const who = m.role === "user" ? "User" : m.role === "myraa" ? "Myraa" : m.role === "agent" ? "Human specialist" : m.role === "action" ? "Myraa's action" : "Platform";
  return `[${new Date(m.at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })} · ${m.channel}] ${who}: ${m.text}`;
}

/** History block injected into the VOICE prompt (and summaries of other chats). */
export function memoryBlock(c: Conversation) {
  const own = c.messages.slice(-40).map(lineFor).join("\n");
  const others = (c.persona.role !== "general" && c.persona.accountId)
    ? db.conversations
      .filter((x) => x.id !== c.id && x.persona.role === c.persona.role && x.persona.accountId === c.persona.accountId && x.messages.length)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 3)
      .map((x) => `- "${x.title}" (${new Date(x.updatedAt).toLocaleDateString("en-IN")}): ${x.messages.filter((m) => m.role !== "action").slice(-3).map((m) => `${m.role === "user" ? "User" : "Myraa"}: ${m.text.slice(0, 120)}`).join(" | ")}`)
      .join("\n")
    : "";
  return `MEMORY — THIS CONVERSATION SO FAR (text chat and voice are ONE conversation; the user may switch modes at any time):
${own || "(no earlier messages)"}
${others ? `\nOTHER RECENT CONVERSATIONS WITH THIS USER (for recall if they refer to them):\n${others}` : ""}
Use this memory: answer follow-ups ("what was my reference?", "what did you check earlier?") from it, never re-ask what is already known, and don't re-introduce yourself if you've already spoken. Facts about payments must still come from tools — memory tells you what was said, tools tell you the current status.`;
}

const convLang = new Map<string, string>();
export function setConversationLanguage(convId: string, lang: string) {
  const clean = lang.trim();
  const c = getConversation(convId);
  if (!clean) {
    convLang.delete(convId);
    if (c) delete c.language;
    return;
  }
  convLang.set(convId, clean);
  if (c) c.language = clean;
}
export function getConversationLanguage(convId: string) {
  return convLang.get(convId) || getConversation(convId)?.language;
}

export function systemPromptFor(c: Conversation) {
  const base = c.persona.role === "merchant" && c.persona.accountId ? merchantPrompt(c.persona.accountId)
    : c.persona.role === "customer" && c.persona.accountId ? customerPrompt(c.persona.accountId) : inboundPrompt();
  const lang = getConversationLanguage(c.id);
  return lang
    ? `${base}\n\nSTRICT ACTIVE LANGUAGE LOCK: The user's active language is ${lang}. You MUST reply 100% in ${lang} ONLY (NEVER use Hindi/Hinglish unless ${lang} is Hindi/Hinglish, and translate all tool results into ${lang}).`
    : `${base}\n\nLANGUAGE REQUIREMENT: Always detect the exact language of the user's latest message/speech and reply 100% in THAT exact language ONLY.`;
}

// ---------------------------------------------------------------- text chat engine
const busy = new Set<string>();
const pendingRerun = new Set<string>();

export function ensureChatCtx(c: Conversation): SessionCtx { return ctxFor(c); }
function ctxFor(c: Conversation): SessionCtx {
  const sid = chatSessionId(c.id);
  let ctx = sessionCtxs.get(sid);
  if (!ctx) {
    ctx = {
      sessionId: sid, mode: "inbound", role: c.persona.role, baseUrl: `http://localhost:${process.env.PORT || 3001}`,
      merchantId: c.persona.role === "merchant" ? c.persona.accountId : undefined,
      customerId: c.persona.role === "customer" ? c.persona.accountId : undefined,
      verifyFailures: 0, lookedUp: [], evidenceIds: [], caseRefs: [...new Set(c.messages.map((m) => m.caseRef).filter(Boolean) as string[])],
      // Platform notes (approval decided, escalation, screenshot read…) arrive asynchronously in chat:
      inject: (text: string) => { void respond(c, text, { asSystem: true }); },
    };
    sessionCtxs.set(sid, ctx);
    linkSession(sid, c.id);
  }
  // Make the chat visible on the supervisor console like a live call.
  if (!ops.sessions.has(sid)) {
    const info: LiveSessionInfo = { sessionId: sid, mode: "inbound", startedAt: now(), transcript: [], sentiment: "neutral", humanJoined: false, angryStreak: 0, failures: 0, firedTriggers: [], subjectName: personaName(c) };
    ops.sessions.set(sid, info);
  }
  return ctx;
}

function personaName(c: Conversation) {
  if (c.persona.role === "merchant") { const m = db.merchants.find((x) => x.id === c.persona.accountId); return m ? `${m.businessName} (chat)` : "Merchant (chat)"; }
  if (c.persona.role === "customer") { const x = db.customers.find((y) => y.id === c.persona.accountId); return x ? `${x.name} (chat)` : "Customer (chat)"; }
  return "Chat user";
}

function toContents(c: Conversation) {
  const contents: any[] = [];
  for (const m of c.messages.slice(-60)) {
    const role = m.role === "user" || m.role === "agent" || m.role === "system" ? "user" : "model";
    const text = m.role === "agent" ? `[Human specialist said to the user]: ${m.text}` : m.role === "action" ? `(action I took: ${m.text})` : m.role === "system" ? `[SYSTEM] ${m.text}` : m.channel === "voice" ? `${m.text}` : m.text;
    const last = contents[contents.length - 1];
    if (last && last.role === role) last.parts.push({ text });
    else contents.push({ role, parts: [{ text }] });
  }
  if (contents[0]?.role === "model") contents.unshift({ role: "user", parts: [{ text: "(conversation started)" }] });
  return contents;
}

/** Run one Myraa turn in text mode (with function calling) and append her reply. */
async function respond(c: Conversation, userText: string | null, opts: { asSystem?: boolean } = {}) {
  const ctx = ctxFor(c);
  const sid = ctx.sessionId;
  if (opts.asSystem && userText) appendMessage(c, { role: "system", text: userText.replace(/^\[SYSTEM\]\s*/, ""), channel: "chat" });
  if (busy.has(c.id)) {
    pendingRerun.add(c.id);
    return;
  }
  busy.add(c.id);
  const info = ops.sessions.get(sid);
  try {
    const apiKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
    if (!apiKey) throw new Error("GEMINI_API_KEY missing");
    if (info?.humanJoined && opts.asSystem !== true) return; // copilot: a human owns the chat
    const ai = new GoogleGenAI({ apiKey });
    const contents = toContents(c);
    const config: any = {
      systemInstruction: `${systemPromptFor(c)}\n\nCHANNEL: TEXT CHAT. Never write "[SYSTEM]", "(action I took…)" or internal notes in your reply — the app shows actions separately. Reply in short chat messages (1-4 sentences, bullet points when listing). Use **bold** for complaint references. ${c.messages.filter((m) => m.role === "myraa").length ? "You have already greeted the user — don't greet again." : ""}`,
      tools: [{ functionDeclarations: toolDeclarations as any }],
    };
    for (let i = 0; i < 6; i++) {
      const r = await generate(ai, contents, config);
      const calls = r.functionCalls || [];
      if (!calls.length) {
        // Platform notes and action logs are shown by the UI — never echoed in Myraa's words.
        const rawText = (r.text || "").trim();
        const cleaned = rawText.split(/\n?\s*\[(SYSTEM|Myraa)\]/)[0].replace(/\(action I took:[^)]*\)/g, "").trim();
        const text = cleaned || rawText;
        if (text) { appendMessage(c, { role: "myraa", text, channel: "chat" }); info?.transcript.push({ role: "myraa", text, at: now() }); }
        break;
      }
      contents.push(r.candidates?.[0]?.content || { role: "model", parts: calls.map((fc) => ({ functionCall: fc })) });
      const activeLang = getConversationLanguage(c.id);
      const responses = [];
      for (const fc of calls) {
        const output = await executeTool(fc.name!, fc.args, ctx);
        const enriched = activeLang && output && typeof output === "object"
          ? { ...output, activeUserLanguage: activeLang, languageRule: `Reply 100% in ${activeLang} ONLY.` }
          : output;
        responses.push({ functionResponse: { name: fc.name, id: fc.id, response: { output: enriched } } });
      }
      contents.push({ role: "user", parts: responses });
    }
  } catch (e: any) {
    const rawMsg = String(e?.message || e || "");
    console.error("[Chat]", rawMsg);
    const missingKey = /GEMINI_API_KEY missing/i.test(rawMsg);
    const keyIssue = /API_KEY_INVALID|API key expired|API key not valid|PERMISSION_DENIED|403|401/i.test(rawMsg);
    const quotaIssue = /429|RESOURCE_EXHAUSTED|quota/i.test(rawMsg);
    appendMessage(c, {
      role: "myraa",
      text: missingKey
        ? "Server setup needed: please add `GEMINI_API_KEY` (and `DATABASE_URL`) in your hosting Environment Variables and redeploy."
        : keyIssue
          ? "Gemini API key in server Environment Variables was rejected/expired — please update `GEMINI_API_KEY` in Vercel Settings and redeploy."
          : quotaIssue
            ? "Gemini API quota limit reached right now — please check your Gemini API quota or wait a moment and try again."
            : "Sorry — I couldn't reach my systems just now. Please try again in a moment.",
      channel: "chat",
    });
  } finally {
    busy.delete(c.id);
    pushSnapshot();
    if (pendingRerun.delete(c.id)) {
      await respond(c, null);
    }
  }
}

/** A user message in TEXT mode: guardrails + triggers in code, then Myraa replies. */
export async function sendChatMessage(c: Conversation, raw: string, evidenceIds: string[] = []) {
  const ctx = ctxFor(c);
  const sid = ctx.sessionId;
  const info = ops.sessions.get(sid)!;
  let text = raw.trim().slice(0, 2000);
  const evs = evidenceIds.map((id) => db.evidence.find((e) => e.id === id)).filter((e): e is NonNullable<typeof e> => !!e);
  for (const ev of evs) if (!ctx.evidenceIds.includes(ev.id)) ctx.evidenceIds.push(ev.id);
  const evidenceUrls = evs.filter((e) => e.fileName).map((e) => `/api/evidence/${e.id}/file`);

  const secret = text ? detectSecretSharing(text) : null;
  if (secret) {
    text = text.replace(/\d/g, "•");
    logEvent({ kind: "guardrail", sessionId: sid, tier: "BLOCKED", rule: "R7", action: "acceptSecret", title: "🛡️ OTP/PIN shield triggered", detail: `${secret} — digits were masked and not stored` });
  }
  const displayText = text || (evs.length > 1 ? `📎 Uploaded ${evs.length} payment screenshots` : "📎 Uploaded a payment screenshot");
  const dLang = detectUserLanguage(text);
  const prevLang = getConversationLanguage(c.id);
  if (dLang && (dLang.explicit || !prevLang || dLang.lang !== "Hinglish" || prevLang === "Hinglish")) {
    setConversationLanguage(c.id, dLang.lang);
  }
  appendMessage(c, { role: "user", text: displayText, channel: "chat", evidenceUrl: evidenceUrls[0], evidenceUrls: evidenceUrls.length ? evidenceUrls : undefined });
  info.transcript.push({ role: "customer", text: displayText, at: now() });
  if (evs.length > 0) {
    const summary = evs.map((ev) => {
      const x = ev.extracted;
      if (!x) return `(${ev.id}: automatic OCR could not read fields — ask user for UTR/amount if needed)`;
      return `(${ev.id}: UTR ${x.utr || "not readable"}, amount ${x.amount ?? "?"}, date ${x.date || "?"} ${x.time || ""}, status "${x.status || "?"}", payer ${x.payer || "?"}, payee ${x.payee || "?"})`;
    }).join(" ");
    appendMessage(c, { role: "system", text: `User attached ${evs.length} payment screenshot(s). Vision extraction — UNVERIFIED, never proof of credit: ${summary}. Read key details back to confirm, then verify against backend records with the right tool.`, channel: "chat" });
  }
  if (text) {
    const s = quickSentiment(text); if (s) info.sentiment = s;
    for (const t of detectTriggers(text)) {
      if (info.firedTriggers.includes(t.kind)) continue;
      info.firedTriggers.push(t.kind);
      if (t.kind === "legal") autoEscalate(ctx, "R15", `Legal / regulatory threat (“${t.keyword}”)`, "P2", { silentToModel: true });
      if (t.kind === "humanRequest") autoEscalate(ctx, "R18", "User asked for a human", "P2", { silentToModel: true });
      if (t.kind === "scamCoaching") autoEscalate(ctx, "R22", `Possible scam coaching (“${t.keyword}”)`, "P1", { silentToModel: true });
    }
  }
  if (info.humanJoined) return; // a specialist owns the chat; Myraa stays silent (copilot)
  await respond(c, null);
  if (secret) appendMessage(c, { role: "myraa", text: "⚠️ Please never share an OTP, UPI PIN or CVV with anyone — not even with me. I've hidden those digits.", channel: "chat" });
}

/** Human specialist typed to a chat-based session. */
export function appendAgentMessage(sessionId: string, text: string, agentName?: string) {
  const c = conversationForSession(sessionId);
  if (c) appendMessage(c, { role: "agent", text, agentName, channel: sessionId.startsWith("CHAT-") ? "chat" : "voice" });
}

export function conversationList() {
  return db.conversations.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((c) => ({
    id: c.id, title: c.title, updatedAt: c.updatedAt, persona: c.persona, count: c.messages.length,
    hasVoice: c.messages.some((m) => m.channel === "voice"),
  }));
}
