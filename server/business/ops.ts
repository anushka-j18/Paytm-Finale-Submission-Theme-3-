/**
 * Ops bus: audit log, approvals, escalations, KPIs and live broadcast
 * to the supervisor dashboard (/ops WebSocket) and to customer sessions.
 */
import type { WebSocket } from "ws";
import { db, uid, Ticket } from "./db";

export type RiskTier = "AUTO" | "APPROVAL" | "ESCALATE" | "BLOCKED" | "INFO";

export interface AuditEvent {
  id: string;
  at: string;
  sessionId?: string;
  ticketId?: string;
  kind: "case" | "monitor" | "tool" | "policy" | "guardrail" | "approval" | "escalation" | "system" | "transcript" | "proactive" | "notification";
  tier?: RiskTier;
  title: string;
  detail?: string;
  rule?: string;
  /** Decision record per spec: {action, rule_applied, reason, confidence, timestamp, approver} */
  action?: string;
  reason?: string;
  confidence?: number;
  approver?: string;
  data?: any;
}

export interface Approval {
  id: string;
  sessionId: string;
  ticketId?: string;
  action: string;           // tool name that was held
  args: any;
  amount: number;
  reason: string;           // why approval is required
  customerName?: string;
  context?: string;         // what the AI wants to do and why
  rule?: string;
  txn?: { utr: string; amount: number; status: string; payee: string };
  transcriptSummary?: string;
  overdue?: boolean;
  allowCounter?: boolean;   // loans: approver may counter-offer
  counterAmount?: number;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
  note?: string;
}

export interface Escalation {
  id: string;
  sessionId: string;
  ticketId?: string;
  priority: "P1" | "P2" | "P3";
  reason: string;
  summary: string;
  sentiment: string;
  attempted: string[];
  suggestedResolution: string;
  trigger: "MODEL" | "CODE";
  rule?: string;
  timeline?: { at: string; text: string }[];
  customerName?: string;
  status: "WAITING" | "TAKEN" | "CLOSED";
  createdAt: string;
  takenBy?: string;
  takenAt?: string;
  copilot?: string[];
}

export interface TranscriptLine { role: "customer" | "myraa" | "agent"; text: string; at: string }

export interface QAReview { ticketId: string; sampledAt: string; verdict?: "OK" | "FLAGGED"; note?: string; reviewer?: string }

export interface LiveSessionInfo {
  sessionId: string;
  mode: "inbound" | "outbound";
  startedAt: string;
  ticketId?: string;
  subjectName?: string;
  transcript: TranscriptLine[];
  sentiment: "positive" | "neutral" | "negative" | "angry";
  humanJoined: boolean;
  angryStreak: number;
  failures: number;
  firedTriggers: string[];
  copilot?: string[];
}

export const ops = {
  audit: [] as AuditEvent[],
  approvals: [] as Approval[],
  escalations: [] as Escalation[],
  qa: [] as QAReview[],
  sessions: new Map<string, LiveSessionInfo>(),
};

export function resetOps() {
  ops.audit = [];
  ops.approvals = [];
  ops.escalations = [];
  ops.qa = [];
  for (const s of ops.sessions.values()) { s.transcript = []; s.ticketId = undefined; s.subjectName = undefined; }
}

// ---- broadcast plumbing -------------------------------------------------
const opsClients = new Set<WebSocket>();
const sessionClients = new Map<string, WebSocket>();

export function addOpsClient(ws: WebSocket) {
  opsClients.add(ws);
  ws.on("close", () => opsClients.delete(ws));
  ws.send(JSON.stringify({ type: "snapshot", snapshot: snapshot() }));
}
export function registerSessionClient(sessionId: string, ws: WebSocket) { sessionClients.set(sessionId, ws); }
export function unregisterSessionClient(sessionId: string) { sessionClients.delete(sessionId); }

function sendOps(msg: any) {
  const raw = JSON.stringify(msg);
  for (const c of opsClients) { try { if (c.readyState === 1) c.send(raw); } catch {} }
}
export function sendToSession(sessionId: string, msg: any) {
  const ws = sessionClients.get(sessionId);
  try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); } catch {}
}

/** Set by the server: persistence hook + storage status (avoids a circular import). */
export const hooks = { onChange: () => {}, storage: (): any => ({ mode: "memory" }), onSessionEvent: (_ev: AuditEvent) => {} };

let snapshotTimer: NodeJS.Timeout | null = null;
/** Debounced full-state push so the dashboard is always consistent. */
export function pushSnapshot() {
  hooks.onChange();
  if (snapshotTimer) return;
  snapshotTimer = setTimeout(() => {
    snapshotTimer = null;
    sendOps({ type: "snapshot", snapshot: snapshot() });
  }, 120);
}

export function logEvent(e: Omit<AuditEvent, "id" | "at">) {
  const ev: AuditEvent = { id: uid("EV"), at: new Date().toISOString(), ...e };
  ops.audit.unshift(ev);
  if (ops.audit.length > 500) ops.audit.pop();
  sendOps({ type: "event", event: ev });
  if (ev.sessionId && ev.kind !== "transcript") { sendToSession(ev.sessionId, { type: "action", event: ev }); hooks.onSessionEvent(ev); }
  pushSnapshot();
  return ev;
}

// ---- KPIs ----------------------------------------------------------------
/** Assumed fully-loaded cost of one human-handled ticket vs one AI-handled ticket (₹). */
const HUMAN_COST_PER_TICKET = 85;
const AI_COST_PER_TICKET = 4;
const HUMAN_BASELINE_MINUTES = 14;

export function kpis() {
  const t = db.tickets;
  const resolved = t.filter((x) => x.status === "RESOLVED");
  const autoResolved = resolved.filter((x) => x.resolvedBy === "AI" || x.resolvedBy === "AI+HUMAN_APPROVAL");
  const escalated = t.filter((x) => x.status === "ESCALATED" || x.status === "HUMAN_HANDLING" || x.resolvedBy === "HUMAN");
  const durations = resolved
    .filter((x) => x.resolvedAt)
    .map((x) => (new Date(x.resolvedAt!).getTime() - new Date(x.startedAt).getTime()) / 1000);
  const avgSec = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

  const cases = db.cases;
  const open = cases.filter((c) => c.status !== "RESOLVED" && c.status !== "CLOSED");
  const resolvedCases = cases.filter((c) => c.resolution);
  const caseDur = resolvedCases.map((c) => (new Date(c.resolution!.at).getTime() - new Date(c.createdAt).getTime()) / 3600_000);
  const overdue = open.filter((c) => c.escalateBy && Date.now() > new Date(c.escalateBy).getTime()).length;
  const reversalsConfirmed = db.reversals.filter((r) => r.status === "CREDIT_CONFIRMED");

  return {
    ticketsTotal: t.length,
    resolved: resolved.length,
    autoResolved: autoResolved.length,
    autoResolutionRate: t.length ? Math.round((autoResolved.length / Math.max(1, resolved.length + escalated.length)) * 100) : 0,
    escalated: escalated.length,
    pendingApprovals: ops.approvals.filter((a) => a.status === "PENDING").length,
    avgResolutionSec: Math.round(avgSec),
    humanBaselineMin: HUMAN_BASELINE_MINUTES,
    costSaved: autoResolved.length * (HUMAN_COST_PER_TICKET - AI_COST_PER_TICKET),
    casesTotal: cases.length,
    casesOpen: open.length,
    casesInvestigating: open.filter((c) => ["NEW", "INVESTIGATING", "WAITING_FOR_BANK_INFORMATION", "WAITING_FOR_HUMAN_REVIEW"].includes(c.status)).length,
    casesPendingReversal: open.filter((c) => c.status.startsWith("REVERSAL")).length,
    casesEscalated: open.filter((c) => c.status === "ESCALATED").length,
    casesOverdue: overdue,
    casesResolved: resolvedCases.length,
    avgCaseResolutionHours: caseDur.length ? +(caseDur.reduce((a, b) => a + b, 0) / caseDur.length).toFixed(1) : null,
    reversalsConfirmedAmount: reversalsConfirmed.reduce((a, r) => a + r.amount, 0),
    activeMonitors: db.monitors.filter((m) => m.active).length,
    pipeline: db.leads.reduce((a, l) => a + l.amount, 0),
    leads: db.leads.length,
    guardrailBlocks: ops.audit.filter((e) => e.kind === "guardrail").length,
    proactiveActions: ops.audit.filter((e) => e.kind === "proactive").length,
  };
}

export function snapshot() {
  return {
    kpis: kpis(),
    storage: hooks.storage(),
    audit: ops.audit.slice(0, 150),
    approvals: ops.approvals,
    escalations: ops.escalations,
    qa: ops.qa,
    customers: db.customers.map((c) => ({ id: c.id, name: c.name, phone: c.phone, tier: c.tier, frozen: c.frozen, kyc: c.kyc.status, walletBalance: c.walletBalance })),
    merchants: db.merchants.map((m) => ({ id: m.id, businessName: m.businessName, phone: m.phone, settlement: m.settlement.status, soundbox: m.soundbox.status, qr: m.qr.status })),
    sessions: [...ops.sessions.values()],
    tickets: db.tickets.slice().reverse(),
    cases: db.cases.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((c) => ({
      ref: c.ref, kind: c.kind, category: c.category, status: c.status, queue: c.queue, amount: c.amount, utr: c.utr,
      merchantName: c.merchantName, customerName: c.customerName, assignedTo: c.assignedTo, updatedAt: c.updatedAt, createdAt: c.createdAt,
      nextAction: c.nextAction, escalated: c.escalations.length > 0, overdue: !!c.escalateBy && c.status !== "RESOLVED" && c.status !== "CLOSED" && Date.now() > new Date(c.escalateBy).getTime(),
      raisedBy: c.raisedBy.kind,
    })),
    leads: db.leads,
    notifications: db.notifications.slice().reverse().slice(0, 150),
    portalDisputes: db.portalDisputes,
  };
}

// ---- tickets -------------------------------------------------------------
export function ensureTicket(sessionId: string, channel: Ticket["channel"] = "voice"): Ticket {
  const s = ops.sessions.get(sessionId);
  if (s?.ticketId) {
    const existing = db.tickets.find((t) => t.id === s.ticketId);
    if (existing) return existing;
  }
  // Sessions without a live record (e.g. proactive jobs) reuse their latest open ticket.
  const open = [...db.tickets].reverse().find((t) => t.sessionId === sessionId && t.status !== "RESOLVED");
  if (open) return open;
  const ticket: Ticket = {
    id: uid("TKT"), sessionId, channel,
    subject: { kind: "unknown" },
    status: "OPEN",
    startedAt: new Date().toISOString(),
    actions: [],
    impact: { refunded: 0, cashback: 0, pipeline: 0 },
  };
  db.tickets.push(ticket);
  if (s) s.ticketId = ticket.id;
  pushSnapshot();
  return ticket;
}
