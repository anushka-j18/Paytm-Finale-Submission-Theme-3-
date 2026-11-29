/**
 * Persistent case monitoring.
 * Production: authorised webhooks + status APIs, with scheduled polling where webhooks are absent.
 * Demo: polls the SIMULATED payment adapter. Every notification is triggered by a detected,
 * verified backend state change — never by the AI.
 *
 * Per monitor: exponential backoff while nothing changes, retry limit (escalates when exhausted),
 * idempotent change detection via a canonical snapshot, overdue escalation from the TAT policy.
 */
import { db, Case, Monitor } from "./db";
import { advanceScripts, snapshotOf, TxnSnapshot, reversalFor } from "./paymentAdapter";
import { addEvent, advanceAlongReversal, escalateCase, isOpen, notifyCase, queueManualReversalApproval, stopMonitor, transition, TransitionError } from "./cases";
import { config } from "./policy";
import { logEvent, pushSnapshot } from "./ops";

let timer: NodeJS.Timeout | null = null;

export function startMonitoring() {
  if (timer) return;
  timer = setInterval(() => { try { monitorTick(); } catch (e) { console.error("[Monitor]", e); } }, config.monitor.tickMs);
  timer.unref?.();
}
export function stopMonitoring() { if (timer) clearInterval(timer); timer = null; }

/** One pass: advance simulated bank scripts, check due monitors, escalate overdue cases. */
export function monitorTick(now = Date.now()) {
  const bankEvents = advanceScripts(now);
  for (const ev of bankEvents) logEvent({ kind: "monitor", tier: "INFO", title: `🏦 SIMULATED bank event: ${ev.label}`, detail: `txn ${ev.txnId}` });

  for (const m of db.monitors) {
    if (!m.active) continue;
    const t = db.transactions.find((x) => x.id === m.txnId);
    // A state change on the record behaves like a webhook push: processed immediately.
    // Otherwise poll on the backoff schedule (fallback when no webhook exists).
    const pushed = !!t && JSON.stringify(snapshotOf(t)) !== m.lastSnapshot;
    if (!pushed && new Date(m.nextCheckAt).getTime() > now) continue;
    checkMonitor(m, now);
  }
  checkOverdue(now);
  pushSnapshot();
}

export function checkMonitor(m: Monitor, now = Date.now()) {
  const c = db.cases.find((x) => x.id === m.caseId);
  const t = db.transactions.find((x) => x.id === m.txnId);
  if (!c || !t || !isOpen(c)) { m.active = false; m.stoppedReason = "case closed or missing"; return; }
  m.attempts++;
  m.lastCheckedAt = new Date(now).toISOString();
  const cur = snapshotOf(t);
  const prev: TxnSnapshot | null = m.lastSnapshot ? JSON.parse(m.lastSnapshot) : null;
  const changed = JSON.stringify(cur) !== m.lastSnapshot;

  if (changed) {
    m.lastSnapshot = JSON.stringify(cur);
    m.intervalSec = config.monitor.baseIntervalSec;       // reset backoff on activity
    try { applyChange(c, prev, cur); } catch (e: any) {
      if (e instanceof TransitionError) addEvent(c, "MONITOR_WARNING", `Status change could not be applied: ${e.message}`, "system");
      else throw e;
    }
  } else {
    m.intervalSec = Math.min(config.monitor.maxIntervalSec, Math.round(m.intervalSec * config.monitor.backoffFactor));
  }
  m.nextCheckAt = new Date(now + m.intervalSec * 1000).toISOString();

  if (m.active && m.attempts >= m.maxAttempts && isOpen(c)) {
    m.active = false; m.stoppedReason = "retry limit reached";
    escalateCase(c, `Monitoring retry limit (${m.maxAttempts}) reached without a final status`, "system", "P2");
  }
}

/** Translate a verified switch/bank state change into case transitions + notifications. */
export function applyChange(c: Case, prev: TxnSnapshot | null, cur: TxnSnapshot) {
  const sys = { role: "system" as const, name: "system" };
  const isMerchantCase = c.kind.startsWith("MERCHANT");

  if (isMerchantCase) {
    if (cur.merchantCredited && !prev?.merchantCredited) {
      if (cur.merchantCreditAmount != null && c.amount != null && Math.abs(cur.merchantCreditAmount - c.amount) > 0.5) {
        addEvent(c, "BANK_UPDATE", `Merchant ledger credit found but amount differs (₹${cur.merchantCreditAmount})`, "system");
        escalateCase(c, "Credit amount differs from the payment amount", "system", "P2", { notifyTrigger: "ESCALATED" });
        return;
      }
      addEvent(c, "BANK_UPDATE", "Merchant ledger now shows the credit for this UTR", "system");
      if (c.status !== "RESOLVED") {
        if (!["WAITING_FOR_BANK_INFORMATION", "WAITING_FOR_HUMAN_REVIEW", "INVESTIGATING", "ESCALATED"].includes(c.status)) transition(c, "INVESTIGATING", sys, "Re-checking after bank update");
        transition(c, "RESOLVED", sys, "Credit confirmed in merchant-side records", { criterion: "MERCHANT_CREDIT_CONFIRMED" });
        notifyCase(c, "MERCHANT_CREDIT_CONFIRMED");
      }
      return;
    }
    if (cur.senderStatus === "FAILED" && prev?.senderStatus !== "FAILED") {
      addEvent(c, "BANK_UPDATE", "Switch reports the payment FAILED", "system");
      if (c.status !== "WAITING_FOR_BANK_INFORMATION" && c.status !== "INVESTIGATING" && c.status !== "ESCALATED") transition(c, "INVESTIGATING", sys, "Re-checking after bank update");
      transition(c, "RESOLVED", sys, "Payment failed — it will not reach the merchant; payer's bank handles reversal", { criterion: "FINAL_STATUS_FAILED_PAYEE" });
      notifyCase(c, "PAYMENT_FAILED_MERCHANT");
    }
    return;
  }

  // customer cases
  if (prev?.senderStatus === "PENDING" && cur.senderStatus === "SUCCESS") {
    addEvent(c, "BANK_UPDATE", "Switch reports the payment SUCCESSFUL", "system");
    transition(c, "RESOLVED", sys, "Payment completed successfully", { criterion: "FINAL_STATUS_SUCCESS" });
    notifyCase(c, "PAYMENT_SUCCESS");
    return;
  }
  if (cur.senderStatus === "FAILED" && !cur.debited && prev?.senderStatus !== "FAILED") {
    addEvent(c, "BANK_UPDATE", "Switch reports FAILED with no debit", "system");
    transition(c, "INVESTIGATING", sys, "Final status received");
    transition(c, "RESOLVED", sys, "Failed without debit — nothing to reverse", { criterion: "FINAL_STATUS_FAILED_NO_DEBIT" });
    notifyCase(c, "CASE_UPDATED", { note: "The payment failed and no money was debited. You can try again safely." });
    return;
  }
  if (cur.senderStatus === "FAILED" && cur.debited && prev?.senderStatus === "PENDING") {
    addEvent(c, "BANK_UPDATE", "Switch reports FAILED; payer was debited", "system");
    if (c.kind === "CUSTOMER_PENDING") c.kind = "CUSTOMER_FAILED_DEBIT";
    if (c.status === "WAITING_FOR_BANK_INFORMATION") transition(c, "REVERSAL_EXPECTED", sys, "Failed with debit — waiting for the bank's automatic reversal");
    notifyCase(c, "REVERSAL_EXPECTED");
  }
  if (cur.reversalStatus && cur.reversalStatus !== prev?.reversalStatus) {
    c.reversalRef = cur.reversalRef || c.reversalRef;
    addEvent(c, "BANK_UPDATE", `Bank reversal ${cur.reversalRef}: ${cur.reversalStatus}`, "system");
    if (cur.reversalStatus === "INITIATED") { advanceAlongReversal(c, "REVERSAL_INITIATED", "Bank initiated the reversal"); notifyCase(c, "REVERSAL_INITIATED"); }
    if (cur.reversalStatus === "PROCESSING") advanceAlongReversal(c, "REVERSAL_PROCESSING", "Bank is processing the reversal");
    if (cur.reversalStatus === "CREDIT_CONFIRMED") {
      // Only a confirmed credit record triggers the success notification (spec §6E).
      advanceAlongReversal(c, "REVERSAL_CREDIT_CONFIRMED", "Bank confirmed the money is credited back");
      notifyCase(c, "REVERSAL_CREDIT_CONFIRMED");
      transition(c, "RESOLVED", sys, "Reversal credit confirmed by the bank", { criterion: "REVERSAL_CREDIT_CONFIRMED" });
    }
    c.nextAction = cur.reversalStatus === "CREDIT_CONFIRMED" ? "—" : "Track the bank's reversal until credit is confirmed";
  }
}

/** Escalate open cases past their TAT escalation deadline (once), with a DELAYED notice. */
export function checkOverdue(now = Date.now()) {
  for (const c of db.cases) {
    if (!isOpen(c) || !c.escalateBy || c.overdueNotified) continue;
    if (now <= new Date(c.escalateBy).getTime()) continue;
    c.overdueNotified = true;
    escalateCase(c, `Overdue: past the configured TAT escalation point (${c.tatPolicyKey})`, "system", "P2", { notifyTrigger: "DELAYED" });
    if (c.kind === "CUSTOMER_FAILED_DEBIT" && c.txnId && !reversalFor(c.txnId)) queueManualReversalApproval(c, "Failed debit past its TAT with no automatic reversal");
  }
}

export function activeMonitorCount() { return db.monitors.filter((m) => m.active).length; }
export function stopAllForCase(c: Case) { stopMonitor(c, "stopped"); }
