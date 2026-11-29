/**
 * Case management — persistent complaints with a validated state machine, a chronological
 * event timeline, evidence, escalation history and backend-triggered notifications.
 *
 * Principles enforced here (not in the prompt):
 *  - complaint references are generated dynamically and never reused;
 *  - duplicate submissions return the existing open case (idempotency + incident matching);
 *  - only valid state transitions are allowed;
 *  - a case resolves ONLY on a verified backend criterion or by an authenticated human;
 *  - notifications are sent only from verified backend events.
 */
import { db, uid, Case, CaseStatus, CaseKind, Transaction, Verification } from "./db";
import { logEvent, ops, pushSnapshot } from "./ops";
import { verifyIncomingPayment, classifyCustomerTxn, senderSideView } from "./verification";
import { lookupByUtr, merchantCreditFor, reversalFor, snapshotOf, startScript, ADAPTER_MODE } from "./paymentAdapter";
import { tatPolicy, config } from "./policy";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const nowIso = () => new Date().toISOString();

// ---------------------------------------------------------------- state machine
export const TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  NEW: ["INVESTIGATING", "ESCALATED", "CLOSED"],
  INVESTIGATING: ["WAITING_FOR_BANK_INFORMATION", "WAITING_FOR_HUMAN_REVIEW", "REVERSAL_EXPECTED", "REVERSAL_INITIATED", "REVERSAL_PROCESSING", "REVERSAL_CREDIT_CONFIRMED", "ESCALATED", "RESOLVED"],
  WAITING_FOR_BANK_INFORMATION: ["INVESTIGATING", "WAITING_FOR_HUMAN_REVIEW", "REVERSAL_EXPECTED", "ESCALATED", "RESOLVED"],
  WAITING_FOR_HUMAN_REVIEW: ["INVESTIGATING", "WAITING_FOR_BANK_INFORMATION", "REVERSAL_EXPECTED", "ESCALATED", "RESOLVED"],
  REVERSAL_EXPECTED: ["REVERSAL_INITIATED", "ESCALATED", "WAITING_FOR_HUMAN_REVIEW"],
  REVERSAL_INITIATED: ["REVERSAL_PROCESSING", "REVERSAL_CREDIT_CONFIRMED", "ESCALATED"],
  REVERSAL_PROCESSING: ["REVERSAL_CREDIT_CONFIRMED", "ESCALATED"],
  REVERSAL_CREDIT_CONFIRMED: ["RESOLVED"],
  ESCALATED: ["INVESTIGATING", "WAITING_FOR_BANK_INFORMATION", "WAITING_FOR_HUMAN_REVIEW", "REVERSAL_EXPECTED", "REVERSAL_INITIATED", "REVERSAL_PROCESSING", "REVERSAL_CREDIT_CONFIRMED", "RESOLVED"],
  RESOLVED: ["CLOSED", "INVESTIGATING"],
  CLOSED: ["INVESTIGATING"],
};
export const TERMINAL: CaseStatus[] = ["RESOLVED", "CLOSED"];
export const isOpen = (c: Case) => !TERMINAL.includes(c.status);

export type ResolutionCriterion = "MERCHANT_CREDIT_CONFIRMED" | "REVERSAL_CREDIT_CONFIRMED" | "FINAL_STATUS_SUCCESS" | "FINAL_STATUS_FAILED_NO_DEBIT" | "FINAL_STATUS_FAILED_PAYEE" | "HUMAN_RESOLUTION";

export class TransitionError extends Error {}

export function addEvent(c: Case, type: string, text: string, by: string, data?: any) {
  const ev = { id: uid("CEV"), caseId: c.id, caseRef: c.ref, at: nowIso(), type, text, by, data };
  db.caseEvents.push(ev);
  c.updatedAt = ev.at;
  logEvent({ kind: "case", tier: type === "ESCALATED" ? "ESCALATE" : "INFO", title: `📁 ${c.ref}: ${text}`, detail: by !== "system" ? `by ${by}` : undefined, action: type, approver: by });
  return ev;
}

/**
 * Move a case to a new state. Resolving requires a verified backend criterion or a human
 * (role "supervisor") with a resolution note — never the AI.
 */
export function transition(c: Case, to: CaseStatus, by: { role: "system" | "supervisor" | "myraa"; name: string }, text: string, opts: { criterion?: ResolutionCriterion; resolutionNote?: string } = {}) {
  if (c.status === to) return c;
  if (!TRANSITIONS[c.status].includes(to)) throw new TransitionError(`Invalid transition ${c.status} → ${to}`);
  if (to === "RESOLVED") {
    if (by.role === "myraa") throw new TransitionError("Myraa cannot resolve a case (policy R25)");
    if (by.role === "system" && (!opts.criterion || opts.criterion === "HUMAN_RESOLUTION")) throw new TransitionError("Automatic resolution needs a verified backend criterion");
    if (by.role === "supervisor" && !opts.resolutionNote?.trim()) throw new TransitionError("A human resolution needs a resolution note");
    if (["CUSTOMER_FAILED_DEBIT"].includes(c.kind) && by.role === "system" && opts.criterion !== "REVERSAL_CREDIT_CONFIRMED" && opts.criterion !== "FINAL_STATUS_SUCCESS") {
      throw new TransitionError("A failed-debit case resolves only when the reversal credit is confirmed");
    }
    c.resolution = { at: nowIso(), by: by.name, text: opts.resolutionNote || text };
    stopMonitor(c, "case resolved");
  }
  const from = c.status;
  c.status = to;
  addEvent(c, to, `${from} → ${to}: ${text}`, by.name, opts.criterion ? { criterion: opts.criterion } : undefined);
  pushSnapshot();
  return c;
}

/** Walk through intermediate states (e.g. several bank events between two monitor checks). */
const REVERSAL_PATH: CaseStatus[] = ["REVERSAL_EXPECTED", "REVERSAL_INITIATED", "REVERSAL_PROCESSING", "REVERSAL_CREDIT_CONFIRMED"];
export function advanceAlongReversal(c: Case, target: CaseStatus, text: string) {
  const ti = REVERSAL_PATH.indexOf(target);
  let ci = REVERSAL_PATH.indexOf(c.status);
  if (ci === -1) { transition(c, TRANSITIONS[c.status].includes(target) ? target : "REVERSAL_EXPECTED", { role: "system", name: "system" }, text); ci = REVERSAL_PATH.indexOf(c.status); }
  while (ci < ti) {
    const next = TRANSITIONS[c.status].includes(target) ? target : REVERSAL_PATH[ci + 1];
    transition(c, next, { role: "system", name: "system" }, text);
    ci = REVERSAL_PATH.indexOf(c.status);
  }
}

// ---------------------------------------------------------------- references
export function nextRef(year = new Date().getFullYear()) {
  const prefix = `MYR-${year}-`;
  const max = db.cases.filter((c) => c.ref.startsWith(prefix)).reduce((m, c) => Math.max(m, parseInt(c.ref.slice(prefix.length), 10) || 0), 100);
  return `${prefix}${String(max + 1).padStart(5, "0")}`;
}

// ---------------------------------------------------------------- notifications (backend events only)
type Trigger = "COMPLAINT_REGISTERED" | "PENDING" | "REVERSAL_EXPECTED" | "REVERSAL_INITIATED" | "REVERSAL_CREDIT_CONFIRMED" | "DELAYED" | "MERCHANT_CREDIT_CONFIRMED" | "PAYMENT_SUCCESS" | "PAYMENT_FAILED_MERCHANT" | "CASE_UPDATED" | "ESCALATED";

export function notifyCase(c: Case, trigger: Trigger, extra: { note?: string } = {}) {
  const amt = c.amount ? inr(c.amount) : "";
  const rev = c.txnId ? reversalFor(c.txnId) : undefined;
  const T: Record<Trigger, [string, string]> = {
    COMPLAINT_REGISTERED: ["Complaint registered", c.kind.startsWith("MERCHANT") ? `Your merchant-side complaint has been registered. Your reference number is ${c.ref}. We will keep you updated.` : `Your complaint has been registered. Your reference number is ${c.ref}. We will keep you updated.`],
    PENDING: ["Payment still processing", `Your payment of ${amt} is still being processed. We are tracking the status. Please avoid making another payment until it is confirmed. Ref ${c.ref}.`],
    REVERSAL_EXPECTED: ["Payment failed — tracking reversal", `Your payment of ${amt} has failed, and the amount was debited. We are checking the reversal status and will notify you once the money is confirmed as credited back. Ref ${c.ref}.`],
    REVERSAL_INITIATED: ["Reversal initiated", `Your payment reversal has been initiated by the bank${rev ? ` (bank ref ${rev.ref})` : ""}. We will update you when the credit is confirmed. Ref ${c.ref}.`],
    REVERSAL_CREDIT_CONFIRMED: ["Money credited back", `Good news! Your ${amt} has been credited back to your bank account. You can check your bank statement for confirmation. Ref ${c.ref}.`],
    DELAYED: ["Taking longer than expected", `Your ${c.kind.startsWith("MERCHANT") ? "case" : "refund"} is taking longer than expected. Your case has been escalated for further investigation. Reference: ${c.ref}.`],
    MERCHANT_CREDIT_CONFIRMED: ["Payment credited", `Update on ${c.ref}: ${amt} (UTR ${c.utr}) is now credited in your merchant account.`],
    PAYMENT_SUCCESS: ["Payment completed", `Update on ${c.ref}: your payment of ${amt} is now SUCCESSFUL. No further action is needed.`],
    PAYMENT_FAILED_MERCHANT: ["Payment failed", `Update on ${c.ref}: the payment of ${amt} (UTR ${c.utr}) failed and will not reach your account. The customer's bank handles any reversal to them. You may request a fresh payment.`],
    CASE_UPDATED: ["Case updated", `Update on ${c.ref}: status is now ${c.status.replace(/_/g, " ").toLowerCase()}.${extra.note ? ` ${extra.note}` : ""}`],
    ESCALATED: ["Escalated to a specialist", `Your case ${c.ref} has been escalated to a specialist, who has all the details — you won't need to explain again.`],
  };
  const [title, message] = T[trigger];
  const party = c.merchantId
    ? { kind: "merchant" as const, id: c.merchantId, phone: db.merchants.find((m) => m.id === c.merchantId)?.phone }
    : { kind: "customer" as const, id: c.customerId!, phone: db.customers.find((x) => x.id === c.customerId)?.phone };
  if (!party.id) return;
  for (const channel of ["IN_APP", "SMS"] as const) {
    db.notifications.push({ id: uid("MSG"), to: party.phone || "", channel, recipient: { kind: party.kind, id: party.id }, title, message, sentAt: nowIso(), proactive: true, caseRef: c.ref, trigger, read: false, delivery: "SIMULATED" });
  }
  logEvent({ kind: "notification", tier: "AUTO", title: `🔔 ${title} → ${party.kind} ${party.id} (${c.ref})`, detail: message, action: `notify:${trigger}` });
  addEvent(c, "NOTIFIED", `Notified ${party.kind}: ${title}`, "system", { trigger });
}

// ---------------------------------------------------------------- monitors
export function startMonitor(c: Case, t: Transaction) {
  if (db.monitors.some((m) => m.caseId === c.id && m.active)) return;
  startScript(t);
  db.monitors.push({ id: uid("MON"), caseId: c.id, txnId: t.id, active: true, intervalSec: config.monitor.baseIntervalSec, nextCheckAt: nowIso(), attempts: 0, maxAttempts: config.monitor.maxAttempts, lastSnapshot: JSON.stringify(snapshotOf(t)), startedAt: nowIso() });
  addEvent(c, "MONITORING_STARTED", `Status monitoring started (${ADAPTER_MODE} payment adapter)`, "system");
}
export function stopMonitor(c: Case, reason: string) {
  for (const m of db.monitors) if (m.caseId === c.id && m.active) { m.active = false; m.stoppedReason = reason; }
}

// ---------------------------------------------------------------- escalation
export function escalateCase(c: Case, reason: string, by: string, priority: "P1" | "P2" | "P3" = "P2", opts: { notifyTrigger?: "DELAYED" | "ESCALATED" } = {}) {
  c.escalations.push({ at: nowIso(), by, reason, priority });
  if (c.status !== "ESCALATED" && TRANSITIONS[c.status].includes("ESCALATED")) transition(c, "ESCALATED", { role: by === "system" ? "system" : "myraa", name: by }, reason);
  else addEvent(c, "ESCALATION_NOTE", `Escalation: ${reason}`, by);
  c.nextAction = "Specialist to review the full case file and act";
  logEvent({ kind: "escalation", tier: "ESCALATE", rule: "R14", title: `🚨 ${priority} case escalation ${c.ref}: ${reason}`, detail: c.investigationSummary, approver: by });
  if (opts.notifyTrigger) notifyCase(c, opts.notifyTrigger);
  pushSnapshot();
  return c;
}

/** Overdue failed-debit case with no bank reversal → ask a human to approve a manual reversal request (R2). */
export function queueManualReversalApproval(c: Case, why: string) {
  if (!c.txnId || reversalFor(c.txnId)) return null;
  if (ops.approvals.some((a) => a.action === "manualReversalRequest" && a.args?.caseRef === c.ref && a.status !== "REJECTED")) return null;
  const t = db.transactions.find((x) => x.id === c.txnId)!;
  const approval = {
    id: uid("APR"), sessionId: "case", action: "manualReversalRequest", args: { caseRef: c.ref, utr: t.utr, customerId: c.customerId },
    amount: t.amount, reason: why, rule: "R2", context: `Manual reversal request ${inr(t.amount)} for ${c.customerName} (UTR ${t.utr}) — ${c.ref}`,
    customerName: c.customerName, txn: { utr: t.utr, amount: t.amount, status: `${t.senderStatus}${t.debited ? " · debited" : ""}`, payee: t.payeeName },
    transcriptSummary: c.investigationSummary, status: "PENDING" as const, createdAt: nowIso(),
  };
  ops.approvals.unshift(approval as any);
  addEvent(c, "APPROVAL_REQUESTED", "Manual reversal request sent to a human approver (Myraa cannot initiate refunds)", "system");
  logEvent({ kind: "approval", tier: "APPROVAL", rule: "R2", title: `Approval requested: ${approval.context}`, detail: why });
  return approval;
}

// ---------------------------------------------------------------- creation
interface By { kind: "merchant" | "customer" | "myraa" | "supervisor"; id?: string; name?: string; channel: "VOICE" | "DASHBOARD" | "SYSTEM" }

function baseCase(kind: CaseKind, category: string, key: string, by: By, extra: Partial<Case>): Case {
  const now = nowIso();
  const c: Case = {
    id: uid("CASE"), ref: nextRef(), kind, category, idempotencyKey: key, raisedBy: by,
    investigationSummary: "", status: "NEW", queue: "CUSTOMER_SUPPORT", nextAction: "",
    escalations: [], notes: [], evidenceIds: [], createdAt: now, updatedAt: now, demo: true, ...extra,
  };
  db.cases.push(c);
  addEvent(c, "CREATED", `Case created by ${by.name || by.kind} via ${by.channel}`, by.name || by.kind);
  return c;
}

function findOpenDuplicate(key: string) {
  return db.cases.find((c) => c.idempotencyKey === key && isOpen(c));
}

export function attachEvidence(c: Case, ids: string[] = []) {
  for (const id of ids) {
    const e = db.evidence.find((x) => x.id === id);
    if (!e || c.evidenceIds.includes(id)) continue;
    e.caseId = c.id; c.evidenceIds.push(id);
    addEvent(c, "EVIDENCE_ADDED", `Evidence attached: ${e.kind}${e.extracted?.utr ? ` (screenshot shows UTR ${e.extracted.utr} — unverified)` : ""}`, e.owner.kind);
  }
}

export interface MerchantComplaintInput { utr: string; amount?: number; txnTime?: string; category?: string; notes?: string; evidenceIds?: string[]; force?: boolean }

export function createMerchantComplaint(merchantId: string, input: MerchantComplaintInput, by: By) {
  const m = db.merchants.find((x) => x.id === merchantId);
  if (!m) return { status: "ERROR" as const, error: "Unknown merchant" };
  const verification = verifyIncomingPayment(merchantId, input.utr, input.amount);
  const utr = String(input.utr || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const t = lookupByUtr(utr);

  if (verification.result === "PAYMENT_CONFIRMED") {
    return { status: "NOT_REQUIRED" as const, verification, message: "The payment is confirmed in your merchant records, so no complaint is needed." };
  }
  if (verification.result === "FAILED") {
    return { status: "NOT_REQUIRED" as const, verification, message: "This payment failed on the switch and will not reach your account; there is nothing to recover on the merchant side." };
  }
  if (verification.result === "INSUFFICIENT_INFORMATION" && !input.force) {
    return { status: "NEED_MORE_INFO" as const, verification, message: verification.explanation };
  }

  // Idempotency + incident matching: one open merchant case per merchant+UTR.
  const key = `M:${merchantId}:${utr || "NOUTR"}:${verification.result === "INSUFFICIENT_INFORMATION" ? (input.amount || "") + (input.txnTime || "") : ""}`;
  const dup = findOpenDuplicate(key);
  if (dup) {
    attachEvidence(dup, input.evidenceIds);
    if (input.notes) { dup.notes.push({ at: nowIso(), by: by.name || "merchant", text: input.notes }); addEvent(dup, "NOTE", "Merchant added information", by.name || "merchant"); }
    addEvent(dup, "DUPLICATE_SUBMISSION", "Duplicate submission matched to this open case (no new ticket created)", by.name || "merchant");
    return { status: "DUPLICATE" as const, case: dup, verification: dup.verification, message: `You already have an open complaint for this payment: ${dup.ref}.` };
  }

  const kind: CaseKind = verification.result === "DISCREPANCY" ? "MERCHANT_DISCREPANCY" : verification.result === "PENDING" ? "MERCHANT_PENDING_PAYMENT" : "MERCHANT_MISSING_CREDIT";
  const tatKey = kind === "MERCHANT_PENDING_PAYMENT" ? "PENDING" : "MERCHANT_MISSING_CREDIT";
  const tat = tatPolicy(tatKey);
  const base = t ? new Date(t.timestamp).getTime() : Date.now();
  const c = baseCase(kind, input.category || (kind === "MERCHANT_DISCREPANCY" ? "Amount discrepancy" : kind === "MERCHANT_PENDING_PAYMENT" ? "Payment pending" : "Payment not credited"), key, by, {
    merchantId, merchantName: m.businessName, customerName: t?.payerName, utr: utr || undefined, txnId: t?.payeeMerchantId === merchantId ? t?.id : undefined,
    amount: t?.amount ?? input.amount, txnTime: t?.timestamp || input.txnTime, verification,
    queue: "MERCHANT_DISPUTES", tatPolicyKey: tatKey,
    expectedBy: tat?.expectedHours != null ? new Date(Date.now() + tat.expectedHours * 3600_000).toISOString() : undefined,
    escalateBy: tat ? new Date(Math.max(base, Date.now()) + tat.escalateAfterHours * 3600_000).toISOString() : undefined,
  });
  attachEvidence(c, input.evidenceIds);
  if (input.notes) c.notes.push({ at: nowIso(), by: by.name || "merchant", text: input.notes });
  transition(c, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
  for (const chk of verification.checks) addEvent(c, "CHECK", chk, "myraa");
  c.investigationSummary = `${m.businessName} reports ${input.amount ? inr(input.amount) : "a payment"} not received (UTR ${utr || "n/a"}). ${verification.explanation.replace(/\s*We can register YOUR OWN complaint.*$/, "")}`;

  if (kind === "MERCHANT_DISCREPANCY") {
    c.nextAction = "Supervisor to reconcile sender-side and merchant-side amounts with the settlement team";
    escalateCase(c, "Sender-side and merchant-side amounts disagree (policy R13)", "system", "P2");
  } else if (kind === "MERCHANT_PENDING_PAYMENT") {
    transition(c, "WAITING_FOR_BANK_INFORMATION", { role: "system", name: "system" }, "Waiting for the switch to finalise the payment");
    c.nextAction = "Monitoring the payment status; merchant will be notified on any verified change";
    if (t) startMonitor(c, t);
  } else if (verification.result === "INSUFFICIENT_INFORMATION") {
    transition(c, "WAITING_FOR_HUMAN_REVIEW", { role: "system", name: "system" }, "Registered with insufficient information — needs a human");
    c.nextAction = "Specialist to locate the payment using the merchant's details and evidence";
  } else {
    transition(c, "WAITING_FOR_BANK_INFORMATION", { role: "system", name: "system" }, "Merchant-side credit not found; raised with the settlement / bank reconciliation team");
    c.nextAction = "Bank reconciliation check of the beneficiary credit; merchant updated on every verified change";
    if (t) startMonitor(c, t);
  }
  notifyCase(c, "COMPLAINT_REGISTERED");
  return { status: "CREATED" as const, case: c, verification };
}

export function createCustomerComplaint(customerId: string, input: { utr: string; category?: string; notes?: string; evidenceIds?: string[] }, by: By) {
  const cu = db.customers.find((x) => x.id === customerId);
  if (!cu) return { status: "ERROR" as const, error: "Unknown customer" };
  const t = lookupByUtr(input.utr);
  if (!t || t.payerCustomerId !== customerId) return { status: "NEED_MORE_INFO" as const, message: "No transaction with this UTR was found on your account. Please check the reference number." };
  const info = classifyCustomerTxn(t);

  if (info.class === "FAILED_NO_DEBIT") return { status: "NOT_REQUIRED" as const, info, message: "This payment failed and no debit is recorded for it, so there is no money to return. You can safely try the payment again." };
  if (info.class === "SUCCESS") return { status: "NOT_REQUIRED" as const, info, message: "This payment was successful according to the available records. If the receiver says they did not get it, they can raise a merchant complaint, or we can register a general support case." };

  const key = `C:${customerId}:${t.utr}`;
  const dup = findOpenDuplicate(key);
  if (dup) {
    attachEvidence(dup, input.evidenceIds);
    addEvent(dup, "DUPLICATE_SUBMISSION", "Duplicate submission matched to this open case (no new ticket created)", cu.name);
    return { status: "DUPLICATE" as const, case: dup, info, message: `You already have an open case for this payment: ${dup.ref}.` };
  }
  const kind: CaseKind = info.class === "PENDING" ? "CUSTOMER_PENDING" : "CUSTOMER_FAILED_DEBIT";
  const c = baseCase(kind, input.category || (kind === "CUSTOMER_PENDING" ? "Payment pending" : "Failed payment, amount debited"), key, by, {
    customerId, customerName: cu.name, merchantName: t.payeeName, utr: t.utr, txnId: t.id, amount: t.amount, txnTime: t.timestamp,
    queue: "REVERSALS", tatPolicyKey: info.tatPolicyKey, expectedBy: info.expectedTimeline && "expectedBy" in info.expectedTimeline ? info.expectedTimeline.expectedBy : undefined, escalateBy: info.escalateBy,
  });
  attachEvidence(c, input.evidenceIds);
  if (input.notes) c.notes.push({ at: nowIso(), by: cu.name, text: input.notes });
  transition(c, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
  addEvent(c, "CHECK", `Switch record: ${t.senderStatus}${t.debited ? ", debited" : ""}; reversal: ${info.reversal ? `${info.reversal.ref} ${info.reversal.status}` : "none recorded"}`, "myraa");
  c.investigationSummary = `${cu.name}: ${inr(t.amount)} to ${t.payeeName} (UTR ${t.utr}) is ${info.class.replace(/_/g, " ").toLowerCase()}.`;

  if (kind === "CUSTOMER_PENDING") {
    transition(c, "WAITING_FOR_BANK_INFORMATION", { role: "system", name: "system" }, "Payment not final; monitoring started. No refund action is allowed while pending.");
    c.nextAction = "Monitor until the switch reports a final status";
    notifyCase(c, "PENDING");
  } else {
    const rev = reversalFor(t.id);
    if (rev) advanceAlongReversal(c, rev.status === "PROCESSING" ? "REVERSAL_PROCESSING" : rev.status === "CREDIT_CONFIRMED" ? "REVERSAL_CREDIT_CONFIRMED" : "REVERSAL_INITIATED", `Existing bank reversal ${rev.ref} found (${rev.status})`);
    else transition(c, "REVERSAL_EXPECTED", { role: "system", name: "system" }, "Failed with debit; no bank reversal recorded yet — tracking");
    c.reversalRef = rev?.ref;
    c.nextAction = rev ? "Track the bank's reversal until credit is confirmed" : "Wait for the bank's automatic reversal; escalate if the TAT policy deadline passes";
    notifyCase(c, rev ? "REVERSAL_INITIATED" : "REVERSAL_EXPECTED");
    if (info.overdue && !rev) {
      escalateCase(c, "Reversal not recorded within the configured TAT", "system", "P2", { notifyTrigger: "DELAYED" });
      c.overdueNotified = true;
      queueManualReversalApproval(c, "Failed debit past its TAT with no automatic reversal");
    }
  }
  startMonitor(c, t);
  notifyCase(c, "COMPLAINT_REGISTERED");
  return { status: "CREATED" as const, case: c, info };
}

/** General support / fraud cases (no money movement). */
export function createSupportCase(kind: "MERCHANT_SUPPORT" | "CUSTOMER_SUPPORT" | "FRAUD_REPORT", subject: { merchantId?: string; customerId?: string }, category: string, summary: string, by: By, utr?: string) {
  const key = `S:${subject.merchantId || subject.customerId}:${kind}:${category}:${utr || ""}`;
  const dup = findOpenDuplicate(key);
  if (dup) return { status: "DUPLICATE" as const, case: dup };
  const m = subject.merchantId ? db.merchants.find((x) => x.id === subject.merchantId) : undefined;
  const cu = subject.customerId ? db.customers.find((x) => x.id === subject.customerId) : undefined;
  const t = utr ? lookupByUtr(utr) : undefined;
  const c = baseCase(kind, category, key, by, {
    merchantId: m?.id, merchantName: m?.businessName, customerId: cu?.id, customerName: cu?.name, utr: t?.utr, txnId: t?.id, amount: t?.amount, txnTime: t?.timestamp,
    queue: kind === "FRAUD_REPORT" ? "FRAUD" : category.toLowerCase().includes("compliance") ? "COMPLIANCE" : m ? "MERCHANT_DISPUTES" : "CUSTOMER_SUPPORT",
    investigationSummary: summary,
  });
  transition(c, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
  if (kind === "FRAUD_REPORT") escalateCase(c, "Suspected fraud — human fraud team", "system", "P1");
  else { transition(c, "WAITING_FOR_HUMAN_REVIEW", { role: "system", name: "system" }, "Queued for specialist review"); c.nextAction = "Specialist review"; }
  notifyCase(c, "COMPLAINT_REGISTERED");
  return { status: "CREATED" as const, case: c };
}

// ---------------------------------------------------------------- human actions
export function addNote(c: Case, by: string, text: string, notifyParty = false) {
  c.notes.push({ at: nowIso(), by, text });
  addEvent(c, "NOTE", `Note added: ${text.slice(0, 120)}`, by);
  if (notifyParty) notifyCase(c, "CASE_UPDATED", { note: text });
  pushSnapshot();
}
export function assign(c: Case, to: string, by: string) {
  c.assignedTo = to;
  addEvent(c, "ASSIGNED", `Assigned to ${to}`, by);
  pushSnapshot();
}

// ---------------------------------------------------------------- views
export function caseView(c: Case) {
  const t = c.txnId ? db.transactions.find((x) => x.id === c.txnId) : c.utr ? lookupByUtr(c.utr) : undefined;
  const credit = t?.payeeMerchantId ? merchantCreditFor(t.payeeMerchantId, t.utr) : undefined;
  const rev = t ? reversalFor(t.id) : undefined;
  const mon = db.monitors.filter((m) => m.caseId === c.id).slice(-1)[0];
  return {
    ...c,
    allowedNext: TRANSITIONS[c.status],
    events: db.caseEvents.filter((e) => e.caseId === c.id).sort((a, b) => a.at.localeCompare(b.at)),
    evidence: db.evidence.filter((e) => c.evidenceIds.includes(e.id)).map((e) => ({ ...e, url: e.fileName ? `/api/evidence/${e.id}/file` : undefined })),
    senderSide: t ? senderSideView(t) : undefined,
    merchantSide: t?.payeeMerchantId ? (credit ? { found: true, amount: credit.amount, creditedAt: credit.creditedAt, settlementBatch: credit.settlementBatch } : { found: false }) : undefined,
    reversal: rev ? { ref: rev.ref, status: rev.status, initiatedBy: rev.initiatedBy, initiatedAt: rev.initiatedAt, confirmedAt: rev.confirmedAt } : undefined,
    monitor: mon ? { active: mon.active, attempts: mon.attempts, nextCheckAt: mon.nextCheckAt, intervalSec: mon.intervalSec, lastCheckedAt: mon.lastCheckedAt, stoppedReason: mon.stoppedReason } : undefined,
    simulation: t?.script ? { pendingSteps: t.script.filter((s) => !s.applied).map((s) => s.label), adapter: ADAPTER_MODE } : { pendingSteps: [], adapter: ADAPTER_MODE },
    overdue: !!c.escalateBy && isOpen(c) && Date.now() > new Date(c.escalateBy).getTime(),
  };
}

export function findCase(refOrId: string) {
  return db.cases.find((c) => c.ref === refOrId || c.id === refOrId);
}

// ---------------------------------------------------------------- seed (DEMO DATA)
export function seedCases() {
  const sys = { kind: "myraa" as const, name: "Myraa", channel: "VOICE" as const };
  const back = (c: Case, hours: number) => {
    const t = new Date(Date.now() - hours * 3600_000).toISOString();
    c.createdAt = t;
    for (const e of db.caseEvents.filter((x) => x.caseId === c.id)) e.at = t;
  };
  const silent = <T>(fn: () => T) => { const n0 = db.notifications.length; const r = fn(); db.notifications.splice(n0); return r; };

  // MYR-…-00101.. are history; next live ref continues after the last seeded one.
  // Historic: resolved missing-credit (late settlement) — gives a real average resolution time.
  const r1 = silent(() => createMerchantComplaint("M2002", { utr: "509800001234", amount: 3200 }, { kind: "merchant", id: "M2002", name: "Sunil Gupta", channel: "DASHBOARD" }));
  if (r1.status === "NOT_REQUIRED") {
    // The late credit already exists in the ledger today, so reconstruct the historic case explicitly.
    const t = lookupByUtr("509800001234")!;
    const c = baseCase("MERCHANT_MISSING_CREDIT", "Payment not credited", "M:M2002:509800001234:HIST", { kind: "merchant", id: "M2002", name: "Sunil Gupta", channel: "DASHBOARD" },
      { merchantId: "M2002", merchantName: "Gupta Medicals", customerName: t.payerName, utr: t.utr, txnId: t.id, amount: t.amount, txnTime: t.timestamp, queue: "MERCHANT_DISPUTES",
        investigationSummary: "Sender success, merchant credit missing at complaint time; credit arrived in a late settlement batch.", nextAction: "—" });
    transition(c, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(c, "WAITING_FOR_BANK_INFORMATION", { role: "system", name: "system" }, "Merchant-side credit not found at the time");
    transition(c, "RESOLVED", { role: "system", name: "system" }, "Credit found in merchant ledger (late settlement batch)", { criterion: "MERCHANT_CREDIT_CONFIRMED" });
    back(c, 94); c.resolution = { at: new Date(Date.now() - 46 * 3600_000).toISOString(), by: "system", text: "Credit confirmed in merchant ledger (batch …-LATE)" };
    c.updatedAt = c.resolution.at;
  }
  // Historic: failed without debit — closed with a verified criterion.
  {
    const t = lookupByUtr("612300008008")!;
    const c = baseCase("CUSTOMER_SUPPORT", "Recharge failed", "C:C1010:612300008008:HIST", { kind: "customer", id: "C1010", name: "Kavya Joshi", channel: "VOICE" },
      { customerId: "C1010", customerName: "Kavya Joshi", utr: t.utr, txnId: t.id, amount: t.amount, txnTime: t.timestamp, queue: "CUSTOMER_SUPPORT", investigationSummary: "Recharge failed; switch confirms NO debit, so nothing to reverse.", nextAction: "—" });
    transition(c, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(c, "RESOLVED", { role: "system", name: "system" }, "Switch confirms failed without debit", { criterion: "FINAL_STATUS_FAILED_NO_DEBIT" });
    transition(c, "CLOSED", { role: "system", name: "system" }, "Closed after confirmation");
    back(c, 1.8); c.resolution!.at = new Date(Date.now() - 1.7 * 3600_000).toISOString();
  }
  // Scenario 7: discrepancy, escalated to a supervisor.
  const d = silent(() => createMerchantComplaint("M2005", { utr: "612300007007", amount: 5000, notes: "Customer paid ₹5,000 for a speaker, only ₹500 shows in my settlement." }, { kind: "merchant", id: "M2005", name: "Neeraj Kapoor", channel: "VOICE" }));
  if (d.status === "CREATED") back(d.case, 22);
  // Compliance hold → human compliance review.
  const v = silent(() => createSupportCase("MERCHANT_SUPPORT", { merchantId: "M2004" }, "Settlement on compliance hold", "₹1,26,400 settlement held: KYC re-verification required (GST certificate mismatch).", sys));
  if (v.status === "CREATED") back(v.case, 18);
  // Scenario 6: reversal PROCESSING; simulated bank confirms soon → automatic notification.
  const s6 = silent(() => createCustomerComplaint("C1009", { utr: "612300006006" }, { kind: "customer", id: "C1009", name: "Arjun Reddy", channel: "VOICE" }));
  if (s6.status === "CREATED") back(s6.case, 19);
  // Scenario 5: reversal INITIATED ~30h ago, never credited → becomes overdue → escalated with DELAYED notice.
  const s5 = silent(() => createCustomerComplaint("C1008", { utr: "612300005005" }, { kind: "customer", id: "C1008", name: "Fatima Sheikh", channel: "VOICE" }));
  if (s5.status === "CREATED") back(s5.case, 29);

  // ---- Sample complaints for MER1001 & CUS2001
  {
    const c1 = baseCase("MERCHANT_PENDING_PAYMENT", "Amount not credited", "M:MER1001:UTRTEST250001:", { kind: "merchant", id: "MER1001", name: "Rahul Sharma", channel: "DASHBOARD" },
      { ref: "CMP1001", merchantId: "MER1001", merchantName: "Sharma General Store", customerId: "CUS2001", customerName: "Priya Verma",
        utr: "UTRTEST250001", txnId: "TXN1002", amount: 2500, txnTime: "2026-11-28T14:30:00+05:30", queue: "MERCHANT_DISPUTES",
        assignedTo: "Payment Investigation Team",
        investigationSummary: "Bank debit: Confirmed · Merchant credit: Not confirmed · Current action: Merchant-side reconciliation",
        nextAction: "Awaiting verification" });
    transition(c1, "INVESTIGATING", { role: "system", name: "system" }, "Merchant-side reconciliation in progress");
    c1.createdAt = "2026-11-28T14:35:00+05:30";
    c1.updatedAt = "2026-11-29T10:00:00+05:30";

    const c2 = baseCase("MERCHANT_MISSING_CREDIT", "Missing credit", "M:MER1001:UTRTEST485004:", { kind: "merchant", id: "MER1001", name: "Rahul Sharma", channel: "DASHBOARD" },
      { ref: "CMP1002", merchantId: "MER1001", merchantName: "Sharma General Store",
        utr: "UTRTEST485004", txnId: "TXN1004", amount: 4850, txnTime: "2026-11-29T13:30:00+05:30", queue: "MERCHANT_DISPUTES",
        investigationSummary: "TXN1004 (₹4,850) missing credit — open for bank reconciliation.",
        nextAction: "Bank reconciliation check" });
    transition(c2, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(c2, "WAITING_FOR_BANK_INFORMATION", { role: "system", name: "system" }, "Awaiting bank confirmation");
    c2.createdAt = "2026-11-29T13:35:00+05:30";
    c2.updatedAt = "2026-11-29T13:35:00+05:30";

    const c3 = baseCase("MERCHANT_MISSING_CREDIT", "Under investigation", "M:MER1001:UTRTEST750005:HIST", { kind: "merchant", id: "MER1001", name: "Rahul Sharma", channel: "DASHBOARD" },
      { ref: "CMP1003", merchantId: "MER1001", merchantName: "Sharma General Store",
        utr: "UTRTEST750005", txnId: "TXN1005", amount: 7500, txnTime: "2026-11-29T15:15:00+05:30", queue: "MERCHANT_DISPUTES",
        investigationSummary: "TXN1005 (₹7,500) closed after investigation.",
        nextAction: "—" });
    transition(c3, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(c3, "RESOLVED", { role: "supervisor", name: "Neha (Supervisor)" }, "Closed after review", { resolutionNote: "Closed per merchant reconciliation review" });
    transition(c3, "CLOSED", { role: "system", name: "system" }, "Closed");
    c3.createdAt = "2026-11-28T15:30:00+05:30";
    c3.updatedAt = "2026-11-28T18:00:00+05:30";

    const cu1 = baseCase("CUSTOMER_FAILED_DEBIT", "Failed payment, amount debited", "C:CUS2001:UTRTEST399900", { kind: "customer", id: "CUS2001", name: "Priya Verma", channel: "VOICE" },
      { ref: "CUSCMP001", customerId: "CUS2001", customerName: "Priya Verma", merchantName: "Flipkart Marketplace",
        utr: "UTRTEST399900", txnId: "CUST001", amount: 3999, txnTime: "2026-11-29T11:00:00+05:30", queue: "REVERSALS",
        investigationSummary: "CUST001 (₹3,999) failed with debit; reversal not initiated yet.",
        nextAction: "Monitor for bank automatic reversal" });
    transition(cu1, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(cu1, "REVERSAL_EXPECTED", { role: "system", name: "system" }, "Failed with debit; reversal not initiated yet");
    cu1.createdAt = "2026-11-29T11:10:00+05:30";
    cu1.updatedAt = "2026-11-29T11:10:00+05:30";

    const cu2 = baseCase("CUSTOMER_FAILED_DEBIT", "Failed payment, reversal initiated", "C:CUS2001:UTRTEST820000", { kind: "customer", id: "CUS2001", name: "Priya Verma", channel: "VOICE" },
      { ref: "CUSCMP002", customerId: "CUS2001", customerName: "Priya Verma", merchantName: "MakeMyTrip",
        utr: "UTRTEST820000", txnId: "CUST003", amount: 8200, txnTime: "2026-11-24T13:00:00+05:30", queue: "REVERSALS", reversalRef: "RVS-MMT-82000",
        investigationSummary: "CUST003 (₹8,200) reversal initiated; credit not confirmed yet.",
        nextAction: "Track bank reversal until credit confirmed" });
    transition(cu2, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(cu2, "REVERSAL_INITIATED", { role: "system", name: "system" }, "Reversal RVS-MMT-82000 initiated; credit not confirmed yet");
    cu2.createdAt = "2026-11-24T13:20:00+05:30";
    cu2.updatedAt = "2026-11-24T13:20:00+05:30";
  }

  db.caseEvents.sort((a, b) => a.at.localeCompare(b.at));
}
