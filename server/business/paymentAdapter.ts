/**
 * SIMULATED payment-switch / bank adapter.
 *
 * In production this module would wrap AUTHORISED transaction-status APIs, merchant-ledger
 * APIs and bank reversal webhooks. In the hackathon build there is no real bank, NPCI or
 * provider integration: every record is synthetic DEMO DATA and state changes come from
 *   (a) scripted progressions on demo transactions (relative to when monitoring starts), or
 *   (b) "simulate bank event" buttons on the supervisor console.
 * Nothing in here is ever reachable from the AI model directly — only via backend services.
 */
import { db, uid, Transaction, Reversal, ReversalStatus, MerchantCredit } from "./db";

export const ADAPTER_MODE = "SIMULATED" as const;

export const normUtr = (utr: string) => String(utr || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();

export function lookupByUtr(utr: string): Transaction | undefined {
  const u = normUtr(utr);
  return db.transactions.find((t) => normUtr(t.utr) === u);
}

export function merchantCreditFor(merchantId: string, utr: string): MerchantCredit | undefined {
  const u = normUtr(utr);
  return db.merchantCredits.find((c) => c.merchantId === merchantId && normUtr(c.utr) === u);
}

export function merchantLedger(merchantId: string, limit = 25) {
  return db.merchantCredits.filter((c) => c.merchantId === merchantId).sort((a, b) => b.creditedAt.localeCompare(a.creditedAt)).slice(0, limit);
}

export function reversalFor(txnId: string): Reversal | undefined {
  return db.reversals.find((r) => r.txnId === txnId);
}

/** Canonical, comparable snapshot of everything the monitor watches for a transaction. */
export function snapshotOf(t: Transaction) {
  const rev = reversalFor(t.id);
  const credit = t.payeeMerchantId ? merchantCreditFor(t.payeeMerchantId, t.utr) : undefined;
  return {
    senderStatus: t.senderStatus,
    debited: t.debited,
    reversalStatus: rev?.status || null,
    reversalRef: rev?.ref || null,
    merchantCredited: !!credit,
    merchantCreditAmount: credit?.amount ?? null,
  };
}
export type TxnSnapshot = ReturnType<typeof snapshotOf>;

// ---------------------------------------------------------------- mutations (bank side, simulated)
function setReversal(t: Transaction, status: ReversalStatus, initiatedBy: Reversal["initiatedBy"] = "BANK_AUTO") {
  const now = new Date().toISOString();
  let r = reversalFor(t.id);
  if (!r) {
    r = { id: uid("REV"), ref: `RVS-${t.utr.slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`, txnId: t.id, utr: t.utr, amount: t.amount, status, initiatedBy, initiatedAt: now, updatedAt: now, demo: true };
    db.reversals.push(r);
  } else {
    r.status = status; r.updatedAt = now;
  }
  if (status === "CREDIT_CONFIRMED") r.confirmedAt = now;
  return r;
}

function addMerchantCredit(t: Transaction, amount = t.amount) {
  if (!t.payeeMerchantId || merchantCreditFor(t.payeeMerchantId, t.utr)) return;
  const now = new Date().toISOString();
  db.merchantCredits.push({ id: uid("CR"), merchantId: t.payeeMerchantId, utr: t.utr, amount, payerVpa: t.payerVpa, creditedAt: now, settlementBatch: `STL-${now.slice(0, 10).replace(/-/g, "")}-LATE`, demo: true });
}

function apply(t: Transaction, set: NonNullable<Transaction["script"]>[number]["set"]) {
  if (set.senderStatus) t.senderStatus = set.senderStatus;
  if (set.debited !== undefined) t.debited = set.debited;
  if (set.reversal) setReversal(t, set.reversal);
  if (set.merchantCredit) addMerchantCredit(t);
  // A P2M that turns SUCCESS on the switch reaches the merchant ledger (normal path).
  if (set.senderStatus === "SUCCESS" && t.payeeMerchantId) addMerchantCredit(t);
}

/** Start the scripted clock for a txn (called when monitoring begins). */
export function startScript(t: Transaction) {
  if (t.script?.length && !t.scriptStartedAt) t.scriptStartedAt = new Date().toISOString();
}

/** Apply any scripted steps whose time has come. Returns labels of applied steps. */
export function advanceScripts(now = Date.now()): { txnId: string; label: string }[] {
  const out: { txnId: string; label: string }[] = [];
  for (const t of db.transactions) {
    if (!t.script || !t.scriptStartedAt) continue;
    const base = new Date(t.scriptStartedAt).getTime();
    for (const step of t.script) {
      if (step.applied || base + step.afterSec * 1000 > now) continue;
      apply(t, step.set);
      step.applied = true;
      out.push({ txnId: t.id, label: step.label });
    }
  }
  return out;
}

/** SIMULATION CONTROL (supervisor console): apply the next scripted step immediately. */
export function simulateNextStep(txnId: string) {
  const t = db.transactions.find((x) => x.id === txnId);
  if (!t) return { error: "not found" };
  const step = t.script?.find((s) => !s.applied);
  if (!step) return { error: "No further scripted bank events for this transaction" };
  if (!t.scriptStartedAt) t.scriptStartedAt = new Date().toISOString();
  apply(t, step.set); step.applied = true;
  return { ok: true, label: step.label };
}

/** SIMULATION CONTROL: explicit bank events for any transaction. */
export function simulateEvent(txnId: string, event: "MERCHANT_CREDIT_FOUND" | "SWITCH_SUCCESS" | "SWITCH_FAILED_DEBITED" | "REVERSAL_INITIATED" | "REVERSAL_PROCESSING" | "REVERSAL_CREDIT_CONFIRMED") {
  const t = db.transactions.find((x) => x.id === txnId);
  if (!t) return { error: "not found" };
  switch (event) {
    case "MERCHANT_CREDIT_FOUND": if (!t.payeeMerchantId) return { error: "Not a merchant payment" }; addMerchantCredit(t); break;
    case "SWITCH_SUCCESS": apply(t, { senderStatus: "SUCCESS" }); break;
    case "SWITCH_FAILED_DEBITED": apply(t, { senderStatus: "FAILED", debited: true }); break;
    case "REVERSAL_INITIATED": if (!(t.senderStatus === "FAILED" && t.debited)) return { error: "Reversal only applies to failed, debited transactions" }; setReversal(t, "INITIATED"); break;
    case "REVERSAL_PROCESSING": if (!reversalFor(t.id)) return { error: "No reversal exists yet" }; setReversal(t, "PROCESSING"); break;
    case "REVERSAL_CREDIT_CONFIRMED": if (!reversalFor(t.id)) return { error: "No reversal exists yet" }; setReversal(t, "CREDIT_CONFIRMED"); break;
  }
  return { ok: true, label: `SIMULATED bank event: ${event}` };
}

/**
 * Called ONLY after a human-approved manual reversal request has been filed with the bank
 * (via the bank portal automation). Records the bank's acknowledgement as an INITIATED reversal
 * and, in simulation, scripts its later progress.
 */
export function recordHumanApprovedReversal(t: Transaction) {
  const r = setReversal(t, "INITIATED", "HUMAN_APPROVED");
  r.initiatedBy = "HUMAN_APPROVED";
  const startAt = (Date.now() - new Date(t.scriptStartedAt || Date.now()).getTime()) / 1000;
  t.scriptStartedAt = t.scriptStartedAt || new Date().toISOString();
  t.script = [...(t.script || []),
    { afterSec: startAt + 40, label: "Bank: reversal PROCESSING", set: { reversal: "PROCESSING" } },
    { afterSec: startAt + 100, label: "Bank: reversal CREDIT CONFIRMED", set: { reversal: "CREDIT_CONFIRMED" } },
  ];
  return r;
}
