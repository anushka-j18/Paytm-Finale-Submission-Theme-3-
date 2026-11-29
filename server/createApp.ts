import express from "express";
import crypto from "crypto";
import { GoogleGenAI, Modality } from "@google/genai";
import dotenv from "dotenv";

import { db } from "./business/db";
import { ops, hooks, resetOps, logEvent, pushSnapshot, sendToSession, snapshot } from "./business/ops";
import { decideApproval, runProactiveScan, sessionCtxs, unfreezeCustomer } from "./business/tools";
import { policyRules, config as policyConfig, updateConfig, setConfigListener } from "./business/policy";
import { registerRoutes } from "./business/routes";
import { startMonitoring } from "./business/monitor";
import { seedCases } from "./business/cases";
import { appendAgentMessage } from "./business/conversations";
import { legacyPortalRouter } from "./business/legacyPortal";
import { initPersistence, schedulePersist, resetPersistence, storage, searchAudit } from "./business/persist";

dotenv.config();

const TEXT_MODEL = process.env.TEXT_MODEL || "gemini-3.5-flash";

/**
 * Creates and initializes the Express application shared between the full Node HTTP/WS server
 * (`server.ts`) and stateless serverless handlers (`api/index.ts` on Vercel).
 */
export async function createBackendApp(opts: { baseUrl?: string; serverless?: boolean } = {}) {
  const SUPERVISOR_PIN = process.env.SUPERVISOR_PIN || "2580";
  const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3001;
  const BASE_URL = opts.baseUrl || `http://localhost:${PORT}`;

  const app = express();
  app.use(express.json({ limit: "6mb" }));

  // CORS helper for split frontend/backend deployments (e.g. Vercel UI + Render WS backend)
  app.use((_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-supervisor-token");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    next();
  });
  app.options("*", (_req, res) => res.status(204).end());

  // ---- Supabase persistence (falls back to memory if unreachable) ----
  await initPersistence();
  hooks.onChange = schedulePersist;
  hooks.storage = () => ({ ...storage });
  if (storage.mode === "memory" && db.cases.length === 0) seedCases();
  if (!opts.serverless) startMonitoring();
  setConfigListener(() => {
    logEvent({ kind: "system", title: "⚙️ Policy config changed", detail: "Thresholds / lists reloaded — new calls use the new rules" });
  });

  app.get("/api/health", async (req, res) => {
    const rawKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
    let geminiLiveCheck: any = undefined;
    if (req.query.probe === "1") {
      if (!rawKey) geminiLiveCheck = { ok: false, error: "GEMINI_API_KEY missing" };
      else {
        try {
          const ai = new GoogleGenAI({ apiKey: rawKey });
          const r = await ai.models.generateContent({ model: "gemini-3.1-flash-lite", contents: "hi" });
          geminiLiveCheck = { ok: true, model: "gemini-3.1-flash-lite", sample: (r.text || "").slice(0, 40) };
        } catch (e: any) {
          geminiLiveCheck = { ok: false, error: String(e?.message || e).slice(0, 220) };
        }
      }
    }
    res.json({
      ok: true,
      geminiConfigured: !!rawKey,
      dbConfigured: !!process.env.DATABASE_URL,
      storageMode: storage.mode,
      serverless: !!opts.serverless,
      ...(geminiLiveCheck ? { geminiProbe: geminiLiveCheck } : {}),
    });
  });

  // Neural TTS endpoint so Vercel voice fallback also uses Myraa's Aoede voice
  app.post("/api/tts", async (req, res) => {
    const rawKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
    const text = String(req.body?.text || "").replace(/\*\*/g, "").trim().slice(0, 800);
    if (!rawKey || !text) return res.status(400).json({ error: "bad request" });
    const ai = new GoogleGenAI({ apiKey: rawKey });
    for (const model of ["gemini-3.8-flash-lite-tts", "gemini-2.5-flash-preview-tts", "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview"]) {
      try {
        const r = await Promise.race([
          ai.models.generateContent({
            model,
            contents: text,
            config: { responseModalities: [Modality.AUDIO], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } } },
          }),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 8000)),
        ]);
        const part = r.candidates?.[0]?.content?.parts?.find((p: any) => p?.inlineData?.data);
        if (part?.inlineData?.data) {
          return res.json({ audio: part.inlineData.data, mimeType: part.inlineData.mimeType || "audio/L16;rate=24000" });
        }
      } catch (e: any) {
        console.warn(`[TTS] ${model} failed:`, e?.message || e);
      }
    }
    return res.status(503).json({ error: "tts_unavailable" });
  });

  // ---- Legacy (API-less) bank portal that Myraa operates with Playwright ----
  app.use("/legacy-portal", legacyPortalRouter());

  // ---- Supervisor authentication (HMAC-signed tokens work across serverless instances too) ----
  const signToken = (name: string) => {
    const clean = String(name).slice(0, 40);
    const sig = crypto.createHmac("sha256", SUPERVISOR_PIN).update(clean).digest("hex").slice(0, 24);
    return `${Buffer.from(clean).toString("base64url")}.${sig}`;
  };
  const verifyToken = (tok: string): string | null => {
    const [b64, sig] = tok.split(".");
    if (!b64 || !sig) return null;
    try {
      const name = Buffer.from(b64, "base64url").toString("utf8");
      const expected = crypto.createHmac("sha256", SUPERVISOR_PIN).update(name).digest("hex").slice(0, 24);
      return sig === expected ? name : null;
    } catch {
      return null;
    }
  };

  app.post("/api/ops/login", (req, res) => {
    const { name, pin } = req.body || {};
    if (!name || pin !== SUPERVISOR_PIN) return res.status(401).json({ error: "Invalid PIN" });
    const clean = String(name).slice(0, 40);
    const token = signToken(clean);
    logEvent({ kind: "system", title: `🔐 Supervisor ${clean} signed in` });
    res.json({ token, name: clean });
  });

  const requireSupervisor: express.RequestHandler = (req, res, next) => {
    const name = verifyToken(String(req.headers["x-supervisor-token"] || ""));
    if (!name) return res.status(401).json({ error: "Supervisor sign-in required" });
    (req as any).supervisor = name;
    next();
  };
  const sup = (req: express.Request) => (req as any).supervisor as string;
  const addressedUntil = new Map<string, number>();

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

  app.post("/api/ops/customers/:id/unfreeze", requireSupervisor, (req, res) => res.json(unfreezeCustomer(req.params.id, sup(req))));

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
      const apiKey = process.env.GEMINI_API_KEY;
      if (apiKey) {
        const ai = new GoogleGenAI({ apiKey });
        const r = await ai.models.generateContent({
          model: TEXT_MODEL,
          contents: `You are Myraa acting as a COPILOT for a human payments-support specialist who has taken over this call.\nCase: ${esc?.reason || ""} — ${esc?.summary || "n/a"}\nAlready done: ${(esc?.attempted || []).join("; ")}\nSuggested next steps: ${esc?.suggestedResolution || ""}\nTranscript:\n${transcript}\n\nGive exactly 3 short, concrete suggestions for what the specialist should say or do NEXT, each under 25 words, as a JSON array of strings. Match the customer's language. Never suggest asking for OTP/PIN.`,
          config: { responseMimeType: "application/json" },
        });
        const arr = JSON.parse(r.text || "[]");
        if (Array.isArray(arr) && arr.length) suggestions = arr.slice(0, 3).map(String);
      }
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

  return { app, addressedUntil, refreshCopilot, BASE_URL };
}
