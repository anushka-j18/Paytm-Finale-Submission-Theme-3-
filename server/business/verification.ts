/**
 * Payment verification — deterministic, backend-only.
 * A screenshot, a UTR or a sender-side SUCCESS is NEVER proof that the merchant received money:
 * only an entry in the merchant-side ledger counts (policy R27).
 */
import type { Verification, Transaction } from "./db";
import { lookupByUtr, merchantCreditFor, reversalFor } from "./paymentAdapter";
import { tatPolicy } from "./policy";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export function senderSideView(t: Transaction) {
  return { utr: t.utr, amount: t.amount, status: t.senderStatus, debited: t.debited, payer: t.payerName, payee: t.payeeName, time: t.timestamp };
}

/** MERCHANT: compare sender-side switch record with the merchant's own ledger. */
export function verifyIncomingPayment(merchantId: string, utr: string, claimedAmount?: number): Verification {
  const checks: string[] = [];
  const now = new Date().toISOString();
  const u = String(utr || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (u.length < 10) {
    return { result: "INSUFFICIENT_INFORMATION", checkedAt: now, checks: ["UTR missing or too short"], claimedAmount, explanation: "A 12-digit UTR / reference number is needed. It is on the customer's payment screen or bank SMS." };
  }
  const t = lookupByUtr(u);
  checks.push(`Looked up UTR ${u} in payment-switch records (simulated adapter)`);
  if (!t) {
    return { result: "INSUFFICIENT_INFORMATION", checkedAt: now, checks: [...checks, "No sender-side record found"], claimedAmount, explanation: "No payment with this UTR was found in the available records. Please re-check the digits from the screenshot. If it is correct, we can register the complaint for a human to investigate." };
  }
  if (t.payeeMerchantId !== merchantId) {
    return { result: "INSUFFICIENT_INFORMATION", checkedAt: now, checks: [...checks, "UTR is not addressed to this merchant account"], claimedAmount, explanation: "This UTR exists but the payment was not addressed to your merchant account (it went to a different beneficiary). Please check the UPI ID / QR the customer paid to." };
  }
  const senderSide = senderSideView(t);
  checks.push(`Sender side: ${t.senderStatus}${t.debited ? ", payer debited" : ", payer not debited"}, ${inr(t.amount)} at ${when(t.timestamp)}`);
  if (claimedAmount && Math.abs(claimedAmount - t.amount) > 0.5) checks.push(`Amount mentioned (${inr(claimedAmount)}) differs from the switch record (${inr(t.amount)})`);

  const credit = merchantCreditFor(merchantId, t.utr);
  checks.push(credit ? `Merchant ledger: credit of ${inr(credit.amount)} found (${credit.settlementBatch})` : "Merchant ledger: no matching credit for this UTR");
  const merchantSide = credit ? { found: true, amount: credit.amount, creditedAt: credit.creditedAt, settlementBatch: credit.settlementBatch } : { found: false };

  if (t.senderStatus === "PENDING") {
    return { result: "PENDING", checkedAt: now, senderSide, merchantSide, claimedAmount, checks,
      explanation: "The payment has not reached a final status yet. Please don't ask the customer to pay again until it is confirmed. We can monitor it and update you." };
  }
  if (t.senderStatus === "FAILED") {
    const rev = reversalFor(t.id);
    return { result: "FAILED", checkedAt: now, senderSide, merchantSide, claimedAmount, checks: [...checks, rev ? `Payer's bank reversal ${rev.ref}: ${rev.status}` : "No reversal recorded yet"],
      explanation: `This payment FAILED, so it will not reach your account.${t.debited ? " If the customer was debited, their bank handles the reversal to them." : " The customer was not debited."} You may request a fresh payment from the customer.` };
  }
  // sender SUCCESS
  if (credit && Math.abs(credit.amount - t.amount) > 0.5) {
    return { result: "DISCREPANCY", checkedAt: now, senderSide, merchantSide, claimedAmount, checks,
      explanation: `The sender's record shows ${inr(t.amount)} but your account received ${inr(credit.amount)}. This needs review by our team — it does not mean anyone did anything wrong.` };
  }
  if (credit) {
    return { result: "PAYMENT_CONFIRMED", checkedAt: now, senderSide, merchantSide, claimedAmount, checks,
      explanation: `Confirmed: ${inr(credit.amount)} reached your merchant account on ${when(credit.creditedAt)} (batch ${credit.settlementBatch}).` };
  }
  return { result: "MISSING_CREDIT", checkedAt: now, senderSide, merchantSide, claimedAmount, checks,
    explanation: "The sender's record shows the payment as successful, but no matching credit is in your merchant records. This discrepancy needs investigation — it does not mean the customer did anything wrong. We can register YOUR OWN complaint so you don't depend on the customer." };
}

export type CustomerTxnClass = "PENDING" | "FAILED_NO_DEBIT" | "FAILED_DEBIT_REVERSAL_EXISTS" | "FAILED_DEBIT_NO_REVERSAL" | "REVERSAL_CREDIT_CONFIRMED" | "SUCCESS";

/** CUSTOMER: classify a payer's transaction and attach the applicable TAT policy. */
export function classifyCustomerTxn(t: Transaction) {
  const rev = reversalFor(t.id);
  let cls: CustomerTxnClass;
  if (t.senderStatus === "PENDING") cls = "PENDING";
  else if (t.senderStatus === "FAILED" && !t.debited) cls = "FAILED_NO_DEBIT";
  else if (t.senderStatus === "FAILED" && rev?.status === "CREDIT_CONFIRMED") cls = "REVERSAL_CREDIT_CONFIRMED";
  else if (t.senderStatus === "FAILED" && rev) cls = "FAILED_DEBIT_REVERSAL_EXISTS";
  else if (t.senderStatus === "FAILED") cls = "FAILED_DEBIT_NO_REVERSAL";
  else cls = "SUCCESS";

  const tatKey = cls === "PENDING" ? "PENDING" : cls.startsWith("FAILED_DEBIT") ? `${t.type}_FAILED_DEBIT` : undefined;
  const tat = tatKey ? tatPolicy(tatKey) : null;
  const expectedBy = tat?.expectedHours != null ? new Date(new Date(t.timestamp).getTime() + tat.expectedHours * 3600_000).toISOString() : undefined;
  const escalateBy = tat ? new Date(new Date(t.timestamp).getTime() + tat.escalateAfterHours * 3600_000).toISOString() : undefined;
  const overdue = !!escalateBy && Date.now() > new Date(escalateBy).getTime() && cls !== "REVERSAL_CREDIT_CONFIRMED";
  return {
    class: cls,
    txn: senderSideView(t),
    reversal: rev ? { ref: rev.ref, status: rev.status, initiatedBy: rev.initiatedBy, initiatedAt: rev.initiatedAt, confirmedAt: rev.confirmedAt } : null,
    tatPolicyKey: tatKey,
    expectedTimeline: tat
      ? (tat.expectedHours != null
        ? { estimate: `about ${tat.expectedHours} hours from the transaction time`, expectedBy, isEstimate: true, policySource: tat.source }
        : { estimate: null, followUpInMinutes: tat.followUpMinutes, note: "No fixed timeline is configured for this state; we monitor it and follow up.", policySource: tat.source })
      : null,
    escalateBy, overdue,
  };
}
