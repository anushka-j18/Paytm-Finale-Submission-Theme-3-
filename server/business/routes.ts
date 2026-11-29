/**
 * HTTP API for the merchant dashboard, customer view, evidence and supervisor case management.
 * Demo authentication: merchants/customers pick a DEMO account (no real login); supervisor
 * actions require the authenticated supervisor token.
 */
import express from "express";
import { db } from "./db";
import { ops, logEvent, pushSnapshot } from "./ops";
import { createMerchantComplaint, createCustomerComplaint, caseView, findCase, addNote, assign, transition, TransitionError, attachEvidence, escalateCase, isOpen, notifyCase } from "./cases";
import { verifyIncomingPayment, classifyCustomerTxn } from "./verification";
import { merchantLedger, simulateNextStep, simulateEvent, lookupByUtr, ADAPTER_MODE } from "./paymentAdapter";
import { saveEvidence, extractPaymentDetails, evidenceFilePath } from "./evidence";
import { sessionCtxs } from "./tools";
import { fileDisputeOnPortal } from "./portalBot";
import { monitorTick } from "./monitor";
import { createConversation, getConversation, sendChatMessage, conversationList, appendMessage, chatSessionId, ensureChatCtx, conversationForSession, setConversationLanguage } from "./conversations";
import { flushNow, ensureConversationLoaded } from "./persist";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

function overview(cases: ReturnType<typeof listFor>) {
  const open = cases.filter((c) => isOpen(c));
  const resolved = cases.filter((c) => c.resolution);
  const hrs = resolved.map((c) => (new Date(c.resolution!.at).getTime() - new Date(c.createdAt).getTime()) / 3600_000);
  return {
    total: cases.length,
    open: open.length,
    investigating: open.filter((c) => ["NEW", "INVESTIGATING", "WAITING_FOR_BANK_INFORMATION", "WAITING_FOR_HUMAN_REVIEW"].includes(c.status)).length,
    pendingReversals: open.filter((c) => c.status.startsWith("REVERSAL")).length,
    escalated: open.filter((c) => c.status === "ESCALATED").length,
    delayed: open.filter((c) => c.escalateBy && Date.now() > new Date(c.escalateBy).getTime()).length,
    resolved: cases.filter((c) => !isOpen(c)).length,
    avgResolutionHours: hrs.length ? +(hrs.reduce((a, b) => a + b, 0) / hrs.length).toFixed(1) : null,
  };
}
const listFor = (pred: (c: (typeof db.cases)[number]) => boolean) => db.cases.filter(pred).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
const lite = (c: (typeof db.cases)[number]) => {
  const last = db.caseEvents.filter((e) => e.caseId === c.id).sort((a, b) => b.at.localeCompare(a.at))[0];
  return { ref: c.ref, category: c.category, kind: c.kind, status: c.status, amount: c.amount, utr: c.utr, txnTime: c.txnTime, createdAt: c.createdAt, updatedAt: c.updatedAt, nextAction: c.nextAction, lastUpdate: last?.text, overdue: !!c.escalateBy && isOpen(c) && Date.now() > new Date(c.escalateBy).getTime(), merchantName: c.merchantName, customerName: c.customerName };
};

export function registerRoutes(app: express.Express, opts: { requireSupervisor: express.RequestHandler; sup: (r: express.Request) => string; baseUrl: string }) {
  const { requireSupervisor, sup } = opts;
  const r = express.Router();

  r.get("/demo/accounts", (_q, res) => res.json({
    note: "DEMO DATA — synthetic accounts. Production would use real authentication.",
    adapter: ADAPTER_MODE,
    merchants: db.merchants.map((m) => ({ id: m.id, name: m.businessName, owner: m.ownerName, city: m.city })),
    customers: db.customers.map((c) => ({ id: c.id, name: c.name })),
  }));

  // ---------------- conversations (chat + voice share one history)
  r.get("/conversations", (_q, res) => res.json(conversationList()));
  r.post("/conversations", async (req, res) => {
    const role = ["merchant", "customer"].includes(req.body?.role) ? req.body.role : "general";
    const accountId = role === "merchant" ? (db.merchants.find((m) => m.id === req.body?.accountId)?.id || "M2001") : role === "customer" ? (db.customers.find((c) => c.id === req.body?.accountId)?.id || "C1001") : undefined;
    const c = createConversation({ role, accountId });
    if (typeof req.body?.language === "string" && req.body.language.trim()) setConversationLanguage(c.id, req.body.language.trim());
    if (process.env.VERCEL) await flushNow();
    res.json(c);
  });
  r.get("/conversations/:id", async (req, res) => {
    await ensureConversationLoaded(req.params.id);
    const c = getConversation(req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    const info = ops.sessions.get(chatSessionId(c.id));
    res.json({ ...c, chatSessionId: chatSessionId(c.id), humanJoined: !!info?.humanJoined, thinking: false });
  });
  r.patch("/conversations/:id", async (req, res) => {
    await ensureConversationLoaded(req.params.id);
    const c = getConversation(req.params.id);
    if (!c) return res.status(404).json({ error: "not found" });
    if (typeof req.body?.title === "string" && req.body.title.trim()) c.title = req.body.title.trim().slice(0, 60);
    if (typeof req.body?.pinned === "boolean") c.pinned = req.body.pinned;
    if (typeof req.body?.language === "string") setConversationLanguage(c.id, req.body.language.trim());
    pushSnapshot();
    if (process.env.VERCEL) await flushNow();
    res.json(c);
  });
  r.delete("/conversations/:id", async (req, res) => {
    const i = db.conversations.findIndex((c) => c.id === req.params.id);
    if (i >= 0) db.conversations.splice(i, 1);
    pushSnapshot();
    if (process.env.VERCEL) await flushNow();
    res.json({ ok: true });
  });
  r.post("/conversations/:id/messages", async (req, res) => {
    await ensureConversationLoaded(req.params.id);
    const c = getConversation(req.params.id);
    const text = String(req.body?.text || "").trim();
    const evidenceIds = Array.isArray(req.body?.evidenceIds) ? req.body.evidenceIds.map(String).filter(Boolean) : [];
    if (!c || (!text && evidenceIds.length === 0)) return res.status(400).json({ error: "bad request" });
    await sendChatMessage(c, text, evidenceIds);
    if (process.env.VERCEL) await flushNow();
    res.json(c);
  });

  // ---------------- merchant
  r.get("/merchant/:id/overview", (req, res) => {
    const m = db.merchants.find((x) => x.id === req.params.id);
    if (!m) return res.status(404).json({ error: "unknown merchant" });
    const cases = listFor((c) => c.merchantId === m.id);
    res.json({
      merchant: { id: m.id, businessName: m.businessName, ownerName: m.ownerName, city: m.city, vpa: m.vpa, settlementBank: m.settlementBank, qr: m.qr.status, soundbox: m.soundbox.status, settlement: m.settlement },
      stats: overview(cases),
      cases: cases.map(lite),
      recentCredits: merchantLedger(m.id, 10),
      notifications: db.notifications.filter((n) => n.channel === "IN_APP" && n.recipient?.kind === "merchant" && n.recipient.id === m.id).sort((a, b) => b.sentAt.localeCompare(a.sentAt)).slice(0, 30),
    });
  });
  r.post("/merchant/:id/verify", (req, res) => {
    if (!db.merchants.some((m) => m.id === req.params.id)) return res.status(404).json({ error: "unknown merchant" });
    const v = verifyIncomingPayment(req.params.id, req.body?.utr, req.body?.amount ? Number(req.body.amount) : undefined);
    logEvent({ kind: "tool", tier: "INFO", rule: "R0", action: "verify_incoming_payment", title: `Merchant ${req.params.id} verified UTR ${req.body?.utr} → ${v.result}`, detail: "via merchant dashboard" });
    res.json(v);
  });
  r.post("/merchant/:id/complaints", (req, res) => {
    const m = db.merchants.find((x) => x.id === req.params.id);
    if (!m) return res.status(404).json({ error: "unknown merchant" });
    const b = req.body || {};
    const out = createMerchantComplaint(m.id, { utr: b.utr, amount: b.amount ? Number(b.amount) : undefined, txnTime: b.txnTime, notes: b.notes, evidenceIds: b.evidenceIds, force: !!b.force, category: b.category }, { kind: "merchant", id: m.id, name: m.ownerName, channel: "DASHBOARD" });
    res.json("case" in out && out.case ? { ...out, case: caseView(out.case) } : out);
  });

  // ---------------- customer
  r.get("/customer/:id/overview", (req, res) => {
    const c = db.customers.find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "unknown customer" });
    const cases = listFor((k) => k.customerId === c.id);
    res.json({
      customer: { id: c.id, name: c.name, bank: c.bank, frozen: c.frozen },
      stats: overview(cases),
      cases: cases.map(lite),
      transactions: db.transactions.filter((t) => t.payerCustomerId === c.id).slice(0, 12).map((t) => ({ ...classifyCustomerTxn(t), payee: t.payeeName, type: t.type })),
      notifications: db.notifications.filter((n) => n.channel === "IN_APP" && n.recipient?.kind === "customer" && n.recipient.id === c.id).sort((a, b) => b.sentAt.localeCompare(a.sentAt)).slice(0, 30),
    });
  });
  r.post("/customer/:id/complaints", (req, res) => {
    const c = db.customers.find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "unknown customer" });
    const out = createCustomerComplaint(c.id, { utr: req.body?.utr, notes: req.body?.notes, evidenceIds: req.body?.evidenceIds }, { kind: "customer", id: c.id, name: c.name, channel: "DASHBOARD" });
    res.json("case" in out && out.case ? { ...out, case: caseView(out.case) } : out);
  });

  // ---------------- cases (owner or supervisor)
  r.get("/cases/:ref", (req, res) => {
    const c = findCase(req.params.ref);
    if (!c) return res.status(404).json({ error: "not found" });
    const as = String(req.query.as || "");
    const ownerOk = (as.startsWith("merchant:") && c.merchantId === as.slice(9)) || (as.startsWith("customer:") && c.customerId === as.slice(9));
    if (!ownerOk) return res.status(403).json({ error: "Not your case" });
    res.json(caseView(c));
  });
  r.post("/cases/:ref/evidence", (req, res) => {
    const c = findCase(req.params.ref);
    const as = String(req.body?.as || "");
    if (!c || !((as.startsWith("merchant:") && c.merchantId === as.slice(9)) || (as.startsWith("customer:") && c.customerId === as.slice(9)))) return res.status(403).json({ error: "Not your case" });
    try {
      const ev = saveEvidence({ kind: as.startsWith("merchant:") ? "merchant" : "customer", id: as.slice(9) }, { base64: req.body.base64, mime: req.body.mime, note: req.body.note, extracted: req.body.extracted });
      attachEvidence(c, [ev.id]);
      pushSnapshot();
      res.json(caseView(c));
    } catch (e: any) { res.status(400).json({ error: e.message }); }
  });

  // ---------------- evidence
  r.post("/evidence", async (req, res) => {
    const b = req.body || {};
    const ownerKind = b.ownerKind === "customer" ? "customer" : "merchant";
    if (!b.ownerId) return res.status(400).json({ error: "ownerId required" });
    try {
      let extracted;
      let extractFailed = false;
      if (b.base64 && b.extract !== false) {
        const x = await extractPaymentDetails(b.base64, b.mime);
        extracted = x.ok ? x.extracted : undefined;
        if (!x.ok) {
          extractFailed = true;
          logEvent({ kind: "tool", tier: "INFO", title: "Screenshot could not be read automatically", detail: x.error });
        }
      }
      const ev = saveEvidence({ kind: ownerKind, id: b.ownerId }, { base64: b.base64, mime: b.mime, note: b.note, extracted });
      // Hand the (unverified) extraction to a live Myraa conversation, unless the caller defers sending until the user submits.
      if (b.conversationId) await ensureConversationLoaded(b.conversationId);
      const conv = b.conversationId ? getConversation(b.conversationId) : b.sessionId ? conversationForSession(b.sessionId) : undefined;
      if (!b.deferMessage) {
        if (conv) appendMessage(conv, { role: "user", text: `📎 Uploaded a payment screenshot${extracted?.utr ? ` (shows UTR ${extracted.utr}${extracted.amount ? `, ₹${extracted.amount}` : ""} — unverified)` : ""}`, channel: b.sessionId && !b.sessionId.startsWith("CHAT-") ? "voice" : "chat", evidenceUrl: ev.fileName ? `/api/evidence/${ev.id}/file` : undefined });
        const ctx = b.sessionId ? sessionCtxs.get(b.sessionId) : conv ? ensureChatCtx(conv) : undefined;
        if (ctx) {
          ctx.evidenceIds.push(ev.id);
          ctx.inject(extractFailed
            ? `[SYSTEM] The user uploaded a payment screenshot (evidence ${ev.id}), but automatic OCR could not run right now. Ask the user to share the UTR number or amount, then verify against backend records.`
            : `[SYSTEM] The user uploaded a payment screenshot (evidence ${ev.id}). Vision extraction — UNVERIFIED, never proof of credit: UTR ${extracted?.utr || "not readable"}, amount ${extracted?.amount ?? "?"}, date ${extracted?.date || "?"} ${extracted?.time || ""}, displayed status "${extracted?.status || "?"}", payee ${extracted?.payee || "?"}. Read the key details back to confirm, then verify against backend records with the right tool.`);
        }
      } else if (conv) {
        const ctx = ensureChatCtx(conv);
        if (!ctx.evidenceIds.includes(ev.id)) ctx.evidenceIds.push(ev.id);
      }
      if (process.env.VERCEL) await flushNow();
      res.json({ evidence: ev, extracted, note: "Extracted details are unverified input and are always cross-checked against backend records." });
    } catch (e: any) { res.status(400).json({ error: e.message }); }
  });
  r.get("/evidence/:id/file", (req, res) => {
    const f = evidenceFilePath(req.params.id);
    if (!f) return res.status(404).end();
    res.setHeader("Content-Type", f.mime);
    res.setHeader("Cache-Control", "private, no-store");
    res.sendFile(f.path);
  });

  r.post("/notifications/read", (req, res) => {
    const { kind, id } = req.body || {};
    for (const n of db.notifications) if (n.recipient?.kind === kind && n.recipient.id === id) n.read = true;
    pushSnapshot();
    res.json({ ok: true });
  });

  // ---------------- supervisor case management
  r.get("/ops/cases/:ref", requireSupervisor, (req, res) => {
    const c = findCase(req.params.ref);
    if (!c) return res.status(404).json({ error: "not found" });
    const convo = db.tickets.filter((t) => t.caseRefs?.includes(c.ref));
    res.json({ ...caseView(c), conversations: convo.map((t) => ({ id: t.id, sessionId: t.sessionId, startedAt: t.startedAt, actions: t.actions, summary: t.summary, outcome: t.outcome })), approvals: ops.approvals.filter((a) => a.args?.caseRef === c.ref || a.args?.ref === c.ref) });
  });
  r.post("/ops/cases/:ref/note", requireSupervisor, (req, res) => {
    const c = findCase(req.params.ref);
    if (!c || !req.body?.text) return res.status(400).json({ error: "bad request" });
    addNote(c, sup(req), String(req.body.text).slice(0, 1000), !!req.body.notifyParty);
    res.json(caseView(c));
  });
  r.post("/ops/cases/:ref/assign", requireSupervisor, (req, res) => {
    const c = findCase(req.params.ref);
    if (!c) return res.status(404).json({ error: "not found" });
    assign(c, String(req.body?.to || sup(req)), sup(req));
    res.json(caseView(c));
  });
  r.post("/ops/cases/:ref/status", requireSupervisor, (req, res) => {
    const c = findCase(req.params.ref);
    if (!c) return res.status(404).json({ error: "not found" });
    try {
      const to = req.body?.status;
      transition(c, to, { role: "supervisor", name: sup(req) }, req.body?.note || "Updated by supervisor", { resolutionNote: req.body?.resolutionNote, criterion: to === "RESOLVED" ? "HUMAN_RESOLUTION" : undefined });
      if (req.body?.nextAction) c.nextAction = String(req.body.nextAction);
      if (to === "ESCALATED") c.escalations.push({ at: new Date().toISOString(), by: sup(req), reason: req.body?.note || "Escalated by supervisor", priority: "P2" });
      notifyCase(c, "CASE_UPDATED", { note: req.body?.resolutionNote || req.body?.note });
      res.json(caseView(c));
    } catch (e: any) {
      res.status(e instanceof TransitionError ? 409 : 400).json({ error: e.message });
    }
  });
  r.post("/ops/cases/:ref/escalate", requireSupervisor, (req, res) => {
    const c = findCase(req.params.ref);
    if (!c) return res.status(404).json({ error: "not found" });
    escalateCase(c, req.body?.reason || "Escalated by supervisor", sup(req), req.body?.priority || "P2", { notifyTrigger: "ESCALATED" });
    res.json(caseView(c));
  });
  /** SIMULATION ONLY — drives the mock bank/switch so the monitor can detect real state changes. */
  r.post("/ops/cases/:ref/simulate", requireSupervisor, (req, res) => {
    const c = findCase(req.params.ref);
    if (!c?.txnId) return res.status(400).json({ error: "Case has no linked transaction" });
    const ev = String(req.body?.event || "NEXT");
    const out: any = ev === "NEXT" ? simulateNextStep(c.txnId) : simulateEvent(c.txnId, ev as any);
    if (out.error) return res.status(400).json(out);
    logEvent({ kind: "monitor", tier: "INFO", approver: sup(req), title: `🧪 ${out.label} (SIMULATED by ${sup(req)})`, detail: `${c.ref} — the monitor will detect the change` });
    monitorTick();
    res.json(caseView(c));
  });
  r.post("/ops/cases/:ref/file-with-bank", requireSupervisor, async (req, res) => {
    const c = findCase(req.params.ref);
    const t = c?.utr ? lookupByUtr(c.utr) : undefined;
    if (!c || !t) return res.status(400).json({ error: "Case has no linked transaction" });
    const r2 = await fileDisputeOnPortal(opts.baseUrl, { utr: t.utr, type: "DEBIT_NO_CREDIT", remarks: `${c.ref}: ${c.category} — ${inr(t.amount)}`, approverRef: sup(req).toUpperCase().replace(/\s+/g, "") }, (m) => logEvent({ kind: "tool", tier: "AUTO", title: `🖥️ Bank portal: ${m}` }));
    if (!r2.ok) return res.status(502).json({ error: r2.error });
    db.portalDisputes.push({ ref: r2.ref!, utr: t.utr, amount: t.amount, reason: c.category, filedAt: new Date().toISOString(), filedBy: sup(req) });
    addNote(c, sup(req), `Filed with the bank reconciliation portal — bank reference ${r2.ref}`, true);
    if (TERMINAL_SAFE(c.status)) try { transition(c, "WAITING_FOR_BANK_INFORMATION", { role: "supervisor", name: sup(req) }, `Awaiting bank response on ${r2.ref}`); } catch {}
    res.json(caseView(c));
  });

  app.use("/api", r);
}

const TERMINAL_SAFE = (s: string) => ["INVESTIGATING", "WAITING_FOR_HUMAN_REVIEW", "ESCALATED"].includes(s);
