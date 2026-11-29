import express from "express";
import http from "http";
import path from "path";
import crypto from "crypto";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, Modality, LiveServerMessage } from "@google/genai";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";

import { db, uid } from "./server/business/db";
import { ops, resetOps, addOpsClient, registerSessionClient, unregisterSessionClient, logEvent, pushSnapshot, sendToSession, snapshot, LiveSessionInfo, hooks } from "./server/business/ops";
import { toolDeclarations, executeTool, decideApproval, runProactiveScan, sessionCtxs, SessionCtx, autoEscalate, unfreezeCustomer } from "./server/business/tools";
import { detectSecretSharing, detectTriggers, quickSentiment, detectUserLanguage, policyRules, config as policyConfig, updateConfig, setConfigListener } from "./server/business/policy";
import { inboundPrompt, outboundPrompt, merchantPrompt, customerPrompt } from "./server/business/prompt";
import { registerRoutes } from "./server/business/routes";
import { startMonitoring } from "./server/business/monitor";
import { seedCases } from "./server/business/cases";
import { getConversation, linkSession, unlinkSession, memoryBlock, appendMessage, appendAgentMessage, systemPromptFor, getConversationLanguage, setConversationLanguage } from "./server/business/conversations";
import { legacyPortalRouter } from "./server/business/legacyPortal";
import { initPersistence, schedulePersist, resetPersistence, storage, searchAudit } from "./server/business/persist";

dotenv.config();

const LIVE_MODEL = process.env.LIVE_MODEL || "gemini-3.1-flash-live-preview";
const TEXT_MODEL = process.env.TEXT_MODEL || "gemini-3.5-flash";
const SUPERVISOR_PIN = process.env.SUPERVISOR_PIN || "2580";

const LANG_TO_BCP47: Record<string, string> = {
  English: "en-IN", Hindi: "hi-IN", Hinglish: "hi-IN", Marathi: "mr-IN", Gujarati: "gu-IN",
  Tamil: "ta-IN", Telugu: "te-IN", Bengali: "bn-IN", Kannada: "kn-IN", Malayalam: "ml-IN",
  Punjabi: "pa-IN", Urdu: "ur-IN", Spanish: "es-ES", French: "fr-FR",
};

function isGarbageASR(s: string, activeLang: string): boolean {
  if (!s) return false;
  const allowCJK = /^(Korean|Japanese|Chinese|Mandarin)$/i.test(activeLang);
  if (!allowCJK && /[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F\u3040-\u30FF\u4E00-\u9FFF]/.test(s)) return true;
  if (!/^(Russian|Ukrainian)$/i.test(activeLang) && /[\u0400-\u04FF]/.test(s)) return true;
  if (!/^Thai$/i.test(activeLang) && /[\u0E00-\u0E7F]/.test(s)) return true;
  return false;
}

function pcmToWav(pcm: Buffer, sampleRate = 16000): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3001;
  const BASE_URL = `http://localhost:${PORT}`;
  app.use(express.json({ limit: "6mb" }));

  // ---- Supabase persistence (falls back to memory if unreachable) ----
  await initPersistence();
  hooks.onChange = schedulePersist;
  hooks.storage = () => ({ ...storage });
  if (storage.mode === "memory" && db.cases.length === 0) seedCases();
  startMonitoring();
  setConfigListener(() => { logEvent({ kind: "system", title: "⚙️ Policy config changed", detail: "Thresholds / lists reloaded — new calls use the new rules" }); });

  // ---- Legacy (API-less) bank portal that Myraa operates with Playwright ----
  app.use("/legacy-portal", legacyPortalRouter());

  // ---- Supervisor authentication (spec §7: approvals come only from an authenticated human) ----
  const tokens = new Map<string, string>(); // token -> supervisor name
  app.post("/api/ops/login", (req, res) => {
    const { name, pin } = req.body || {};
    if (!name || pin !== SUPERVISOR_PIN) return res.status(401).json({ error: "Invalid PIN" });
    const token = crypto.randomBytes(16).toString("hex");
    tokens.set(token, String(name).slice(0, 40));
    logEvent({ kind: "system", title: `🔐 Supervisor ${name} signed in` });
    res.json({ token, name });
  });
  const requireSupervisor: express.RequestHandler = (req, res, next) => {
    const name = tokens.get(String(req.headers["x-supervisor-token"] || ""));
    if (!name) return res.status(401).json({ error: "Supervisor sign-in required" });
    (req as any).supervisor = name;
    next();
  };
  const sup = (req: express.Request) => (req as any).supervisor as string;

  // ---- Ops / supervisor APIs ------------------------------------------------
  app.get("/api/ops/snapshot", (_req, res) => res.json(snapshot()));
  app.get("/api/ops/policy", (_req, res) => res.json(policyRules()));
  app.get("/api/ops/policy-config", (_req, res) => res.json(policyConfig));
  app.put("/api/ops/policy-config", requireSupervisor, (req, res) => {
    try {
      const cfg = updateConfig(req.body || {});
      logEvent({ kind: "system", title: `⚙️ Policy config updated by ${sup(req)}`, detail: JSON.stringify(req.body).slice(0, 200), approver: sup(req) });
      res.json(cfg);
    } catch (e: any) { res.status(400).json({ error: e.message }); }
  });

  app.get("/api/ops/audit", async (req, res) => res.json(await searchAudit(String(req.query.q || ""))));

  app.post("/api/ops/approvals/:id", requireSupervisor, async (req, res) => {
    const { decision, note, counterAmount } = req.body || {};
    const r: any = await decideApproval(req.params.id, decision === "approve", sup(req), note, counterAmount ? Number(counterAmount) : undefined);
    if (r.error === "ALREADY_HANDLED") return res.status(409).json(r);
    res.json(r);
  });

  app.post("/api/ops/escalations/:id/take", requireSupervisor, (req, res) => {
    const esc = ops.escalations.find((e) => e.id === req.params.id);
    if (!esc) return res.status(404).json({ error: "not found" });
    if (esc.status !== "WAITING") return res.status(409).json({ error: "ALREADY_HANDLED", by: esc.takenBy });
    const agent = sup(req);
    esc.status = "TAKEN"; esc.takenBy = agent; esc.takenAt = new Date().toISOString();
    esc.timeline = [...(esc.timeline || []), { at: esc.takenAt, text: `${agent} took over` }];
    const t = db.tickets.find((x) => x.id === esc.ticketId);
    if (t) t.status = "HUMAN_HANDLING";
    const s = ops.sessions.get(esc.sessionId);
    if (s) s.humanJoined = true;
    sessionCtxs.get(esc.sessionId)?.inject(`[SYSTEM] Human specialist ${agent} has joined the call with your full handoff. Say ONE short natural line IN THE USER'S EXACT ACTIVE LANGUAGE introducing ${agent.split(" ")[0]} (and letting them know ${agent.split(" ")[0]} has all their details), then stay SILENT. You are in copilot mode now.`);
    sendToSession(esc.sessionId, { type: "human_joined", agent });
    logEvent({ kind: "escalation", sessionId: esc.sessionId, ticketId: esc.ticketId, tier: "ESCALATE", approver: agent, title: `👩‍💼 ${agent} took over`, detail: "Myraa switched to copilot mode (muted in code)" });
    void refreshCopilot(esc.sessionId, true);
    res.json({ ok: true });
  });

  app.post("/api/ops/sessions/:id/agent-message", requireSupervisor, (req, res) => {
    const s = ops.sessions.get(req.params.id);
    const text = String(req.body?.text || "").trim();
    if (!s || !text) return res.status(400).json({ error: "bad request" });
    const agentName = sup(req);
    const firstName = agentName.split(" ")[0];
    const relay = req.body?.relay !== false;
    s.transcript.push({ role: "agent", text, at: new Date().toISOString() });
    if (/\bmyraa\b/i.test(text)) {
      addressedUntil.set(s.sessionId, Date.now() + 20000);
      sessionCtxs.get(s.sessionId)?.inject(`[SYSTEM] The specialist (${agentName}) asks you: "${text}". Answer briefly.`);
    } else if (relay) {
      const isQ = /\?|^(kya|kaun|kab|kaise|kahan|kitna|kitne|bataiye|batao|please\s+share|can\s+you|could\s+you|what|when|which|how|why)\b/i.test(text);
      addressedUntil.set(s.sessionId, Date.now() + 15000);
      sessionCtxs.get(s.sessionId)?.inject(`[SYSTEM] Human specialist ${agentName} sent this message to the user: "${text}". Relay it aloud to the user right now in the conversation's active language (e.g., if Hinglish/Hindi: "${firstName} ji aapse ${isQ ? "pooch rahi hain" : "keh rahi hain"} — ${text}"; if English: "${firstName} is ${isQ ? "asking" : "saying"}: ${text}"; or in whatever language the user is speaking). Do not add extra commentary, then stay silent in copilot mode.`);
    }
    sendToSession(s.sessionId, { type: "agent_message", text, agent: agentName, relay });
    appendAgentMessage(s.sessionId, text, agentName);
    pushSnapshot();
    res.json({ ok: true });
  });

  app.post("/api/ops/escalations/:id/close", requireSupervisor, (req, res) => {
    const esc = ops.escalations.find((e) => e.id === req.params.id);
    if (!esc) return res.status(404).json({ error: "not found" });
    if (esc.status === "CLOSED") return res.status(409).json({ error: "ALREADY_HANDLED" });
    esc.status = "CLOSED";
    const t = db.tickets.find((x) => x.id === esc.ticketId);
    if (t) { t.status = "RESOLVED"; t.resolvedBy = "HUMAN"; t.resolvedAt = new Date().toISOString(); t.outcome = req.body?.outcome || `Resolved by ${sup(req)}`; }
    logEvent({ kind: "escalation", sessionId: esc.sessionId, ticketId: esc.ticketId, approver: sup(req), title: `Case ${esc.id} closed by ${sup(req)}`, detail: t?.outcome });
    res.json({ ok: true });
  });

  registerRoutes(app, { requireSupervisor, sup, baseUrl: BASE_URL });

  // Human-only: unfreeze an account (R25).
  app.post("/api/ops/customers/:id/unfreeze", requireSupervisor, (req, res) => res.json(unfreezeCustomer(req.params.id, sup(req))));

  // Post-call QA sampling: a human reviews a random sample of auto-resolved tickets.
  app.post("/api/ops/qa/sample", requireSupervisor, (req, res) => {
    const n = Math.min(5, Number(req.body?.n) || 2);
    const pool = db.tickets.filter((t) => t.status === "RESOLVED" && (t.resolvedBy === "AI" || t.resolvedBy === "AI+HUMAN_APPROVAL") && !ops.qa.some((q) => q.ticketId === t.id));
    const picked = pool.sort(() => Math.random() - 0.5).slice(0, n);
    for (const t of picked) ops.qa.unshift({ ticketId: t.id, sampledAt: new Date().toISOString() });
    logEvent({ kind: "system", title: `🔎 QA sample: ${picked.length} auto-resolved ticket(s) queued for ${sup(req)}`, approver: sup(req) });
    res.json({ sampled: picked.map((t) => t.id) });
  });
  app.post("/api/ops/qa/:ticketId", requireSupervisor, (req, res) => {
    const q = ops.qa.find((x) => x.ticketId === req.params.ticketId);
    if (!q) return res.status(404).json({ error: "not sampled" });
    q.verdict = req.body?.verdict === "FLAGGED" ? "FLAGGED" : "OK"; q.note = req.body?.note; q.reviewer = sup(req);
    logEvent({ kind: "system", tier: q.verdict === "OK" ? "AUTO" : "BLOCKED", approver: sup(req), title: `QA ${q.verdict}: ticket ${q.ticketId}`, detail: q.note });
    res.json({ ok: true });
  });

  // Copilot: Myraa suggests next best replies/actions to the human specialist.
  const copilotAt = new Map<string, number>();
  async function refreshCopilot(sessionId: string, force = false) {
    const s = ops.sessions.get(sessionId);
    if (!s) return [];
    const last = copilotAt.get(sessionId) || 0;
    if (!force && Date.now() - last < 8000) return s.copilot || [];
    copilotAt.set(sessionId, Date.now());
    const esc = ops.escalations.find((e) => e.sessionId === sessionId && e.status !== "CLOSED");
    const transcript = s.transcript.slice(-30).map((l) => `${l.role}: ${l.text}`).join("\n");
    const fallback = ["Acknowledge the issue and confirm what is already done (see handoff).", "Give the reference number and a concrete timeline.", "Offer a callback within 2 hours and confirm their number."];
    let suggestions = fallback;
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
      const r = await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: `You are Myraa acting as a COPILOT for a human payments-support specialist who has taken over this call.\nCase: ${esc?.reason || ""} — ${esc?.summary || "n/a"}\nAlready done: ${(esc?.attempted || []).join("; ")}\nSuggested next steps: ${esc?.suggestedResolution || ""}\nTranscript:\n${transcript}\n\nGive exactly 3 short, concrete suggestions for what the specialist should say or do NEXT, each under 25 words, as a JSON array of strings. Match the customer's language. Never suggest asking for OTP/PIN.`,
        config: { responseMimeType: "application/json" },
      });
      const arr = JSON.parse(r.text || "[]");
      if (Array.isArray(arr) && arr.length) suggestions = arr.slice(0, 3).map(String);
    } catch (e: any) {
      console.error("[Copilot]", e.message);
    }
    s.copilot = suggestions;
    if (esc) esc.copilot = suggestions;
    pushSnapshot();
    return suggestions;
  }
  app.post("/api/ops/copilot", requireSupervisor, async (req, res) => res.json({ suggestions: await refreshCopilot(req.body?.sessionId, true) }));

  app.post("/api/ops/scan", requireSupervisor, (_req, res) => res.json({ results: runProactiveScan(BASE_URL) }));

  app.post("/api/ops/reset", requireSupervisor, async (req, res) => {
    resetOps(); await resetPersistence();
    logEvent({ kind: "system", approver: sup(req), title: "Demo data reset", detail: "All systems re-seeded" });
    res.json({ ok: true });
  });

  // ---- HTTP + WebSocket ------------------------------------------------------
  const server = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true });
  const opsWss = new WebSocketServer({ noServer: true });
  const addressedUntil = new Map<string, number>(); // copilot: Myraa may speak only when addressed

  server.on("upgrade", (request, socket, head) => {
    const pathname = new URL(request.url || "", `http://${request.headers.host}`).pathname;
    if (pathname === "/live") liveWss.handleUpgrade(request, socket, head, (ws) => liveWss.emit("connection", ws, request));
    else if (pathname === "/ops") opsWss.handleUpgrade(request, socket, head, (ws) => addOpsClient(ws));
  });

  liveWss.on("connection", async (clientWs: WebSocket, request: http.IncomingMessage) => {
    const params = new URL(request.url || "", "http://x").searchParams;
    const mode = params.get("mode") === "outbound" ? "outbound" : "inbound";
    const conversation = params.get("conv") ? getConversation(params.get("conv")!) : undefined;
    const initLang = (params.get("lang") || "").trim();
    if (conversation && initLang) setConversationLanguage(conversation.id, initLang);
    const role = conversation ? conversation.persona.role : params.get("role") === "merchant" ? "merchant" : params.get("role") === "customer" ? "customer" : "general";
    const signedInMerchant = role === "merchant" ? db.merchants.find((m) => m.id === (conversation?.persona.accountId || params.get("merchant"))) : undefined;
    const signedInCustomer = role === "customer" ? db.customers.find((c) => c.id === (conversation?.persona.accountId || params.get("customer"))) : undefined;
    const merchantId = params.get("merchant") || "";
    const goal = params.get("goal") || "loan";
    const sessionId = uid("CALL");
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      clientWs.send(JSON.stringify({ type: "error", error: "GEMINI_API_KEY missing in .env" }));
      clientWs.close();
      return;
    }

    // R24: never place an outbound call to a DND number.
    if (mode === "outbound") {
      const m = db.merchants.find((x) => x.id === merchantId);
      if (m && policyConfig.dndPhones.includes(m.phone)) {
        logEvent({ kind: "guardrail", tier: "BLOCKED", rule: "R24", action: "outboundCall", title: `📵 Outbound call to ${m.businessName} blocked: DND list` });
        clientWs.send(JSON.stringify({ type: "error", error: `${m.businessName} is on the DND list — Myraa will not call this number (policy R24).` }));
        clientWs.close();
        return;
      }
    }

    const info: LiveSessionInfo = { sessionId, mode, startedAt: new Date().toISOString(), transcript: [], sentiment: "neutral", humanJoined: false, angryStreak: 0, failures: 0, firedTriggers: [] };
    ops.sessions.set(sessionId, info);
    registerSessionClient(sessionId, clientWs);
    clientWs.send(JSON.stringify({ type: "session", sessionId, mode }));
    logEvent({ kind: "system", sessionId, title: mode === "outbound" ? `📞 Outbound call started → ${db.merchants.find((m) => m.id === merchantId)?.businessName || merchantId}` : "📞 Inbound call connected" });

    let session: any = null;
    let geminiOpen = false;
    const inject = (text: string) => {
      if (!session || !geminiOpen) return;
      if (text.startsWith("[SYSTEM]") && info.humanJoined) addressedUntil.set(sessionId, Date.now() + 15000);
      try { session.sendRealtimeInput({ text }); }
      catch { try { session.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete: true }); } catch (e) { console.error("[inject]", e); } }
    };
    const sendContextNote = (text: string) => {
      if (!session || !geminiOpen) return;
      try { session.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete: false }); }
      catch (e) { console.error("[contextNote]", e); }
    };
    const ctx: SessionCtx = {
      sessionId, mode, role, baseUrl: BASE_URL,
      merchantId: mode === "outbound" ? merchantId : signedInMerchant?.id,
      customerId: signedInCustomer?.id,
      verifyFailures: 0, lookedUp: [], evidenceIds: [], caseRefs: [], inject,
    };
    if (signedInMerchant || signedInCustomer) info.subjectName = signedInMerchant ? `${signedInMerchant.businessName} (${signedInMerchant.ownerName})` : signedInCustomer!.name;
    sessionCtxs.set(sessionId, ctx);
    if (conversation) linkSession(sessionId, conversation.id);
    let persisted = 0;   // transcript lines already written into the conversation
    let lineSealed = false;
    const persistedMsgs = new Map<number, { text: string }>();
    const persistLines = (final = false) => {
      if (!conversation) return;
      const upto = final ? info.transcript.length : info.transcript.length - 1;
      let added = false;
      for (; persisted < upto; persisted++) {
        const l = info.transcript[persisted];
        if (l.text.trim()) {
          const msg = appendMessage(conversation, { role: l.role === "customer" ? "user" : l.role === "agent" ? "agent" : "myraa", text: l.text, channel: "voice", at: l.at });
          if (msg) persistedMsgs.set(persisted, msg);
          added = true;
        }
      }
      if (added) {
        try { clientWs.send(JSON.stringify({ type: "conv_sync" })); } catch {}
      }
    };

    // ---- code-side escalation triggers on the live transcript (spec §3) ----
    let fraudTimer: NodeJS.Timeout | null = null;
    const fireOnce = (key: string) => { if (info.firedTriggers.includes(key)) return false; info.firedTriggers.push(key); return true; };
    const evaluateLine = (text: string) => {
      for (const trig of detectTriggers(text)) {
        if (!fireOnce(trig.kind)) continue;
        logEvent({ kind: "policy", sessionId, tier: "ESCALATE", rule: trig.kind === "fraud" ? "R6" : trig.kind === "legal" ? "R15" : trig.kind === "humanRequest" ? "R18" : trig.kind === "scamCoaching" ? "R22" : "R16", title: `🎯 Trigger detected in code: ${trig.kind}`, detail: `keyword “${trig.keyword}”`, approver: "policy-engine" });
        if (trig.kind === "fraud") {
          // Freeze first (safe, reversible), then escalate. Safety net if the freeze doesn't happen.
          inject("[SYSTEM] POLICY R6: fraud / unknown-transaction signal detected. Verify identity if not done, then call freezeAccount IMMEDIATELY to protect the money, then raiseBankDispute (FRAUD). A human fraud specialist will take over.");
          fraudTimer = setTimeout(() => {
            if (!ops.escalations.some((e) => e.sessionId === sessionId && e.status !== "CLOSED")) autoEscalate(ctx, "R6", "Fraud / unknown transaction reported (freeze not completed in time)", "P1");
          }, 60000);
        } else if (trig.kind === "legal") autoEscalate(ctx, "R15", `Legal / regulatory threat (“${trig.keyword}”)`, "P2");
        else if (trig.kind === "humanRequest") autoEscalate(ctx, "R18", "Customer asked for a human", "P2", { instruction: "The customer asked for a human. Tell them warmly IN THEIR EXACT ACTIVE LANGUAGE that you are connecting them to a human specialist right now and that the specialist already has all their details. Do not try to retain them." });
        else if (trig.kind === "scamCoaching") autoEscalate(ctx, "R22", `Vulnerable customer: possible scam coaching (“${trig.keyword}”)`, "P1", { instruction: "Gently but firmly tell the customer: do NOT follow instructions from anyone else on the line, do not install any app or share any code; a fraud specialist is joining now." });
        else if (trig.kind === "distress") autoEscalate(ctx, "R16", `Customer distress (“${trig.keyword}”)`, "P2");
      }
    };
    let lastEmotionCueAt = 0;
    let activeLang = conversation ? getConversationLanguage(conversation.id) || initLang : initLang;
    let userLockedLang = !!initLang;
    const applyLangLock = (lang: string, notifyClient = true) => {
      const clean = lang.trim();
      if (!clean) return;
      const changed = activeLang !== clean;
      activeLang = clean;
      if (conversation) setConversationLanguage(conversation.id, activeLang);
      if (changed) {
        sendContextNote(`[SYSTEM] STRICT LANGUAGE LOCK: The user is communicating in ${activeLang}. Reply 100% in ${activeLang} ONLY from now on. Translate every response, filler, and tool result into ${activeLang}. Never use Hindi or Hinglish if the user's language is ${activeLang}.`);
        if (notifyClient) {
          try { clientWs.send(JSON.stringify({ type: "lang_detected", lang: activeLang, bcp47: LANG_TO_BCP47[activeLang] || "en-IN" })); } catch {}
        }
      }
    };
    const applyLangCheck = (text: string) => {
      const det = detectUserLanguage(text);
      if (!det) return;
      if (userLockedLang && !det.explicit) return;
      // Never let non-explicit Hinglish overwrite an active non-Hinglish lock
      if (!det.explicit && activeLang && activeLang !== "Hinglish" && det.lang === "Hinglish") return;
      if (det.explicit) userLockedLang = false;
      applyLangLock(det.lang, !userLockedLang || det.explicit);
    };
    let turnPcmChunks: Buffer[] = [];
    let turnPcmBytes = 0;
    let midTurnProbed = false;
    let probeRunning = false;
    let clientLiveSpeech = "";
    let aiClient: GoogleGenAI | null = null;
    const probeTurnAudio = async (pcm: Buffer, isFinalProbe: boolean, targetIdx: number) => {
      if (!aiClient || pcm.length < 8000) return;
      probeRunning = true;
      try {
        const wavB64 = pcmToWav(pcm, 16000).toString("base64");
        const r = await aiClient.models.generateContent({
          model: "gemini-2.5-flash",
          config: { thinkingConfig: { thinkingBudget: 0 }, temperature: 0, responseMimeType: "application/json" },
          contents: [{
            role: "user",
            parts: [
              { inlineData: { data: wavB64, mimeType: "audio/wav" } },
              {
                text: `Transcribe the spoken audio verbatim in the EXACT language and native script used by the speaker (Gujarati in ગુજરાતી, Marathi in मराठी, Hindi in हिन्दी, English in English, Tamil in தமிழ், Telugu in తెలుగు, Bengali in বাংলা, Kannada in ಕನ್ನಡ, Malayalam in മലയാളം, Punjabi in ਪੰਜਾਬੀ). ${activeLang ? `Active conversation language hint: ${activeLang} (change only if the speaker clearly uses another language). ` : ""}NEVER output Korean, Japanese, or Spanish unless actually spoken. If silent or noise only, return {"lang":"","text":""}. Return strictly JSON: {"lang":"<LanguageName>","text":"<exact transcript>"}`,
              },
            ],
          }],
        });
        const parsed = JSON.parse(r.text || "{}");
        const detLang = typeof parsed?.lang === "string" ? parsed.lang.trim() : "";
        const cleanText = typeof parsed?.text === "string" ? parsed.text.trim() : "";
        if (detLang && (!userLockedLang) && !isGarbageASR(cleanText, detLang)) {
          if (!(activeLang && activeLang !== "Hinglish" && detLang === "Hinglish")) {
            applyLangLock(detLang, true);
          }
        }
        if (isFinalProbe && cleanText && !isGarbageASR(cleanText, detLang || activeLang)) {
          if (targetIdx >= 0 && info.transcript[targetIdx]?.role === "customer") {
            const secret = detectSecretSharing(cleanText);
            const finalStr = secret ? cleanText.replace(/\d/g, "•") : cleanText;
            info.transcript[targetIdx].text = finalStr;
            const pm = persistedMsgs.get(targetIdx);
            if (pm) pm.text = finalStr;
            try {
              clientWs.send(JSON.stringify({ type: "transcription_replace", text: finalStr }));
              clientWs.send(JSON.stringify({ type: "conv_sync" }));
            } catch {}
            pushSnapshot();
            evaluateLine(finalStr);
          }
        }
      } catch (e: any) {
        // Non-fatal fallback: keep browser speech or clean Live ASR
        if (!/abort|cancel/i.test(String(e?.message))) console.warn("[AudioProbe]", e?.message || e);
      } finally {
        probeRunning = false;
      }
    };
    const finishCustomerLine = (text: string) => {
      applyLangCheck(text);
      const s = quickSentiment(text);
      info.angryStreak = s === "angry" ? info.angryStreak + 1 : 0;
      if (info.angryStreak >= policyConfig.thresholds.angryStreakToEscalate && fireOnce("angryStreak")) autoEscalate(ctx, "R16", `Sustained anger (${info.angryStreak} angry turns)`, "P2");
      if (!info.humanJoined && Date.now() - lastEmotionCueAt > 15000) {
        if (s === "angry" || s === "negative") {
          lastEmotionCueAt = Date.now();
          sendContextNote(`[SYSTEM] Emotion cue: the user sounds ${s === "angry" ? "upset/angry" : "stressed/concerned"}. Acknowledge their feeling warmly in one short natural sentence in ${activeLang || "their exact active language"} first before continuing.`);
        } else if (/(\¿qué\b|\bque\?\b|\bhuh\b|\bsamajh nahi\b|\bconfused\b)/i.test(text)) {
          lastEmotionCueAt = Date.now();
          sendContextNote(`[SYSTEM] Emotion cue: the user seems confused. Apologize briefly and explain simply and calmly in ${activeLang || "the user's exact active language"}.`);
        }
      }
      if (info.humanJoined) void refreshCopilot(sessionId);
    };

    // transcript accumulation (Gemini streams transcription in chunks)
    let guardrailFiredForLine = false;
    const appendTranscript = (role: "customer" | "myraa", chunk: string) => {
      const last = info.transcript[info.transcript.length - 1];
      if (!lineSealed && last && last.role === role) last.text += chunk;
      else {
        lineSealed = false;
        if (last?.role === "customer") finishCustomerLine(last.text);
        info.transcript.push({ role, text: chunk.trimStart(), at: new Date().toISOString() });
        persistLines();
        if (role === "customer") guardrailFiredForLine = false;
      }
      const line = info.transcript[info.transcript.length - 1];
      if (role === "customer") {
        const s = quickSentiment(line.text);
        if (s) info.sentiment = s;
        if (/myraa/i.test(line.text)) addressedUntil.set(sessionId, Date.now() + 20000);
        const secret = detectSecretSharing(line.text);
        if (secret && !guardrailFiredForLine) {
          guardrailFiredForLine = true;
          logEvent({ kind: "guardrail", sessionId, tier: "BLOCKED", rule: "R7", action: "acceptSecret", title: "🛡️ OTP/PIN shield triggered", detail: `${secret} — Myraa interrupted and the digits were not stored` });
          inject("[SYSTEM] GUARDRAIL R7: The customer is reading out an OTP / PIN / CVV / card number. Interrupt them immediately and warn them never to share it with anyone, including you. Do not repeat any digits.");
          if (!info.humanJoined) addressedUntil.set(sessionId, Date.now() + 15000);
        }
        if (guardrailFiredForLine) line.text = line.text.replace(/\d/g, "•");
        applyLangCheck(line.text);
        evaluateLine(line.text);
      }
      pushSnapshot();
    };

    try {
      const ai = new GoogleGenAI({ apiKey });
      aiClient = ai;
      clientWs.send(JSON.stringify({ type: "status", status: "connecting_gemini" }));

      let turnCustomerIdx = -1;
      const sealUserAudioTurn = () => {
        if (turnPcmBytes < 8000 && !clientLiveSpeech) return;
        const wavPcm = Buffer.concat(turnPcmChunks);
        const fallbackSpeech = clientLiveSpeech;
        turnPcmChunks = [];
        turnPcmBytes = 0;
        midTurnProbed = false;
        clientLiveSpeech = "";

        if (turnCustomerIdx < 0) {
          const last = info.transcript[info.transcript.length - 1];
          if (last?.role === "customer") {
            turnCustomerIdx = info.transcript.length - 1;
          } else if (wavPcm.length >= 8000 || fallbackSpeech) {
            info.transcript.push({ role: "customer", text: fallbackSpeech || "…", at: new Date().toISOString() });
            turnCustomerIdx = info.transcript.length - 1;
            persistLines();
            pushSnapshot();
          }
        }
        const idx = turnCustomerIdx;
        turnCustomerIdx = -1;
        if (idx >= 0 && wavPcm.length >= 8000) {
          void probeTurnAudio(wavPcm, true, idx);
        }
      };

      session = await ai.live.connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } },
          systemInstruction: conversation
            ? `${systemPromptFor(conversation)}\n\nCHANNEL: VOICE CALL inside an existing conversation.\n${memoryBlock(conversation)}`
            : mode === "outbound" ? outboundPrompt(merchantId, goal) : signedInMerchant ? merchantPrompt(signedInMerchant.id) : signedInCustomer ? customerPrompt(signedInCustomer.id) : inboundPrompt(),
          tools: [{ functionDeclarations: toolDeclarations as any }],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const sc: any = message.serverContent;
            // Copilot mode, enforced in code: after takeover Myraa is muted unless addressed.
            const muted = info.humanJoined && (addressedUntil.get(sessionId) || 0) < Date.now();
            if (sc?.modelTurn?.parts?.length && (turnPcmBytes >= 8000 || clientLiveSpeech)) sealUserAudioTurn();
            for (const part of sc?.modelTurn?.parts || []) {
              if (part?.inlineData?.data && !muted) clientWs.send(JSON.stringify({ type: "audio", audio: part.inlineData.data }));
            }
            if (sc?.interrupted) clientWs.send(JSON.stringify({ type: "interrupted" }));
            if (sc?.turnComplete) {
              sealUserAudioTurn();
              clientWs.send(JSON.stringify({ type: "turnComplete" }));
              const last = info.transcript[info.transcript.length - 1];
              if (last?.role === "customer") finishCustomerLine(last.text);
              lineSealed = true;
              persistLines(true);
            }

            const outT = sc?.outputTranscription?.text;
            if (outT && !muted && !/^\s*\[SYSTEM\]/i.test(outT)) {
              const cleanOut = outT.replace(/\[SYSTEM\][^\n]*/gi, "");
              if (cleanOut) { clientWs.send(JSON.stringify({ type: "transcription", role: "model", text: cleanOut })); appendTranscript("myraa", cleanOut); }
            }
            const inT = sc?.inputTranscription?.text;
            if (inT && !isGarbageASR(inT, activeLang)) {
              clientWs.send(JSON.stringify({ type: "transcription", role: "user", text: inT }));
              appendTranscript("customer", inT);
              if (info.transcript[info.transcript.length - 1]?.role === "customer") turnCustomerIdx = info.transcript.length - 1;
            }

            if (message.toolCall?.functionCalls) {
              for (const fc of message.toolCall.functionCalls) {
                console.log(`[Tool] ${fc.name}`, JSON.stringify(fc.args));
                clientWs.send(JSON.stringify({ type: "thinking", tool: fc.name }));
                executeTool(fc.name!, fc.args, ctx)
                  .then((output) => {
                    const payload = activeLang && output && typeof output === "object"
                      ? { ...output, activeUserLanguage: activeLang, languageRule: `Reply 100% in ${activeLang} ONLY. Translate everything into ${activeLang}.` }
                      : output;
                    session.sendToolResponse({ functionResponses: [{ id: fc.id, name: fc.name, response: { output: payload } }] });
                  })
                  .catch((err) => {
                    console.error(`[Tool error] ${fc.name}`, err);
                    session.sendToolResponse({ functionResponses: [{ id: fc.id, name: fc.name, response: { output: { error: String(err?.message || err) } } }] });
                  });
              }
            }
          },
          onerror: (e: any) => console.error("[Gemini Live error]", e?.message || e),
          onclose: (e: any) => {
            geminiOpen = false;
            console.log("Gemini Live session closed", e?.code ?? "", e?.reason || "");
            try { clientWs.send(JSON.stringify({ type: "status", status: "session_closed" })); } catch {}
          },
        },
      });
      geminiOpen = true;

      clientWs.send(JSON.stringify({ type: "status", status: "connected" }));
      if (mode === "outbound") setTimeout(() => inject("[SYSTEM] The outbound call has connected and the merchant just said 'Hello?'. Start the call now."), 400);
      else if (conversation?.messages.length) setTimeout(() => inject("[SYSTEM] The user just switched this ongoing conversation to a voice call. Say a short warm hello (no full introduction) and continue from where you left off — briefly reference the last topic."), 400);
      else setTimeout(() => inject("[SYSTEM] The customer's call has connected. Greet them now."), 400);

      clientWs.on("message", (rawMsg) => {
        try {
          if (!geminiOpen) return;
          const msg = JSON.parse(rawMsg.toString());
          if (msg.audio) {
            const pcm = Buffer.from(msg.audio, "base64");
            let hasVoice = false;
            for (let i = 0; i + 1 < pcm.length; i += 8) {
              if (pcm[i] !== 0 || pcm[i + 1] !== 0) { hasVoice = true; break; }
            }
            if (hasVoice) {
              if (turnPcmBytes < 384000) {
                turnPcmChunks.push(pcm);
                turnPcmBytes += pcm.length;
              }
              if (!midTurnProbed && !probeRunning && turnPcmBytes >= 35200) {
                midTurnProbed = true;
                void probeTurnAudio(Buffer.concat(turnPcmChunks), false, -1);
              }
            }
            session.sendRealtimeInput({ audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" } });
          } else if (msg.type === "set_language") {
            const lang = String(msg.lang || "").trim();
            userLockedLang = !!lang;
            if (lang) applyLangLock(lang, false);
            else if (conversation) setConversationLanguage(conversation.id, "");
          } else if (msg.type === "user_speech" && typeof msg.text === "string") {
            const liveTxt = msg.text.trim();
            if (liveTxt) {
              clientLiveSpeech = liveTxt;
              applyLangCheck(liveTxt);
              evaluateLine(liveTxt);
            }
          } else if (msg.type === "video" && msg.video) session.sendRealtimeInput({ video: { data: msg.video, mimeType: "image/jpeg" } });
          else if (msg.type === "text" && msg.text) {
            appendTranscript("customer", msg.text);
            finishCustomerLine(msg.text);
            info.transcript.push({ role: "myraa", text: "", at: new Date().toISOString() }); // close the line
            persistLines();
            inject(msg.text);
          }
        } catch (e) {
          console.error("Error forwarding client frame:", e);
        }
      });
    } catch (err: any) {
      console.error("Error connecting to Gemini Live API:", err);
      clientWs.send(JSON.stringify({ type: "error", error: `Could not connect to Gemini: ${err.message || err}` }));
      clientWs.close();
    }

    clientWs.on("close", () => {
      persistLines(true);
      unlinkSession(sessionId);
      if (fraudTimer) clearTimeout(fraudTimer);
      try { session?.close(); } catch {}
      unregisterSessionClient(sessionId);
      sessionCtxs.delete(sessionId);
      ops.sessions.delete(sessionId);
      addressedUntil.delete(sessionId);
      const t = db.tickets.find((x) => x.sessionId === sessionId);
      if (t && t.status === "OPEN" && t.actions.length === 0) db.tickets.splice(db.tickets.indexOf(t), 1);
      // Spec §8: customer disconnects mid-approval → approval stays; outcome goes by SMS/callback.
      const pending = ops.approvals.filter((a) => a.sessionId === sessionId && a.status === "PENDING");
      if (pending.length && t) t.callbackPromised = true;
      logEvent({ kind: "system", sessionId, title: "Call ended", detail: pending.length ? `${pending.length} approval(s) still pending — customer will get SMS/callback` : undefined });
    });
  });

  app.use("/assets", express.static(path.join(process.cwd(), "assets")));

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => res.sendFile(path.join(distPath, "index.html")));
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[Myraa] Customer call:  http://localhost:${PORT}/`);
    console.log(`[Myraa] Ops dashboard:  http://localhost:${PORT}/dashboard   (supervisor PIN in .env: SUPERVISOR_PIN)`);
    console.log(`[Myraa] Legacy portal:  http://localhost:${PORT}/legacy-portal/`);
  });
}

startServer().catch((error) => console.error("Failed to start server:", error));
