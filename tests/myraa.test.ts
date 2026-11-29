/**
 * Myraa backend acceptance tests (node:test). Run: npm test
 * Covers: transaction matching, merchant credit verification, duplicate prevention, case state
 * transitions, policy enforcement, reversal tracking, notification triggers, escalation, reset.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { db, resetDb } from "../server/business/db";
import { resetOps, ops } from "../server/business/ops";
import { verifyIncomingPayment } from "../server/business/verification";
import { createMerchantComplaint, createCustomerComplaint, seedCases, transition, TransitionError, findCase } from "../server/business/cases";
import { monitorTick } from "../server/business/monitor";
import { simulateEvent, lookupByUtr, reversalFor } from "../server/business/paymentAdapter";
import { decide } from "../server/business/policy";
import { executeTool, SessionCtx } from "../server/business/tools";
import { saveEvidence } from "../server/business/evidence";

const M = { kind: "merchant" as const, id: "M2001", name: "Ramesh Sharma", channel: "DASHBOARD" as const };
const ctx = (over: Partial<SessionCtx> = {}): SessionCtx => ({ sessionId: "TEST", mode: "inbound", role: "general", baseUrl: "http://localhost:0", verifyFailures: 0, lookedUp: [], evidenceIds: [], caseRefs: [], inject: () => {}, ...over });
const notes = (trigger: string, ref?: string) => db.notifications.filter((n) => n.trigger === trigger && (!ref || n.caseRef === ref));

beforeEach(() => { resetDb(); resetOps(); });

// ---------------------------------------------------------------- matching & verification
test("merchant verification: missing credit when sender SUCCESS but no ledger entry (scenario 1)", () => {
  const v = verifyIncomingPayment("M2001", "509812345601", 2000);
  assert.equal(v.result, "MISSING_CREDIT");
  assert.equal(v.senderSide?.status, "SUCCESS");
  assert.equal(v.merchantSide?.found, false);
});
test("merchant verification: confirmed on both sides (scenario 2, ₹100 Yash Sethi)", () => {
  const v = verifyIncomingPayment("M2001", "509812345602", 100);
  assert.equal(v.result, "PAYMENT_CONFIRMED");
  assert.equal(v.senderSide?.payer, "Yash Sethi");
});
test("merchant verification: pending, discrepancy, wrong payee, unknown and short UTR", () => {
  assert.equal(verifyIncomingPayment("M2002", "509812345603").result, "PENDING");
  assert.equal(verifyIncomingPayment("M2005", "612300007007").result, "DISCREPANCY");
  assert.equal(verifyIncomingPayment("M2002", "509812345601").result, "INSUFFICIENT_INFORMATION"); // not this merchant's payment
  assert.equal(verifyIncomingPayment("M2001", "999999999999").result, "INSUFFICIENT_INFORMATION");
  assert.equal(verifyIncomingPayment("M2001", "1234").result, "INSUFFICIENT_INFORMATION");
});
test("a screenshot claiming SUCCESS is never accepted as proof of credit", () => {
  const ev = saveEvidence({ kind: "merchant", id: "M2001" }, { note: "screenshot", extracted: { utr: "509812345601", amount: 2000, status: "Successful" } });
  const r = createMerchantComplaint("M2001", { utr: "509812345601", amount: 2000, evidenceIds: [ev.id] }, M);
  assert.equal(r.status, "CREATED");
  assert.equal(r.status === "CREATED" && r.case.verification?.result, "MISSING_CREDIT");
  assert.equal(ev.extractedVerified, false);
});

// ---------------------------------------------------------------- complaints
test("merchant complaint: persisted, unique dynamic reference, events + notification", () => {
  const a = createMerchantComplaint("M2001", { utr: "509812345601", amount: 2000 }, M);
  assert.equal(a.status, "CREATED");
  const c = (a as any).case;
  assert.match(c.ref, /^MYR-\d{4}-\d{5}$/);
  assert.ok(db.cases.includes(c));
  assert.equal(c.status, "WAITING_FOR_BANK_INFORMATION");
  assert.ok(db.caseEvents.filter((e) => e.caseId === c.id).length >= 3);
  assert.equal(notes("COMPLAINT_REGISTERED", c.ref).length, 2); // in-app + SMS (simulated)
  const b = createCustomerComplaint("C1001", { utr: "412345678901" }, { kind: "customer", id: "C1001", name: "Rahul", channel: "VOICE" });
  assert.notEqual((b as any).case.ref, c.ref);
});
test("duplicate submissions return the existing open case", () => {
  const a: any = createMerchantComplaint("M2001", { utr: "509812345601", amount: 2000 }, M);
  const b: any = createMerchantComplaint("M2001", { utr: "509812345601", amount: 2000 }, M);
  assert.equal(b.status, "DUPLICATE");
  assert.equal(b.case.ref, a.case.ref);
  assert.equal(db.cases.filter((c) => c.utr === "509812345601").length, 1);
});
test("no complaint for a confirmed or failed payment", () => {
  assert.equal(createMerchantComplaint("M2001", { utr: "509812345602" }, M).status, "NOT_REQUIRED");
});
test("insufficient information needs more info unless the merchant insists (goes to a human)", () => {
  assert.equal(createMerchantComplaint("M2001", { utr: "999999999999", amount: 450 }, M).status, "NEED_MORE_INFO");
  const r: any = createMerchantComplaint("M2001", { utr: "999999999999", amount: 450, force: true }, M);
  assert.equal(r.case.status, "WAITING_FOR_HUMAN_REVIEW");
});
test("discrepancy is escalated to a supervisor (scenario 7)", () => {
  const r: any = createMerchantComplaint("M2005", { utr: "612300007007", amount: 5000 }, { ...M, id: "M2005" });
  assert.equal(r.case.status, "ESCALATED");
  assert.equal(r.case.escalations.length, 1);
});

// ---------------------------------------------------------------- state machine
test("state machine rejects invalid transitions and unauthorised resolution", () => {
  const r: any = createMerchantComplaint("M2001", { utr: "509812345601", amount: 2000 }, M);
  const c = r.case;
  assert.throws(() => transition(c, "REVERSAL_CREDIT_CONFIRMED", { role: "system", name: "system" }, "x"), TransitionError);
  assert.throws(() => transition(c, "RESOLVED", { role: "myraa", name: "Myraa" }, "x"), TransitionError);
  assert.throws(() => transition(c, "RESOLVED", { role: "system", name: "system" }, "x"), TransitionError);
  assert.throws(() => transition(c, "RESOLVED", { role: "supervisor", name: "Neha" }, "x"), TransitionError);
  transition(c, "RESOLVED", { role: "supervisor", name: "Neha" }, "x", { resolutionNote: "Bank confirmed late credit" });
  assert.equal(c.status, "RESOLVED");
  assert.equal(c.resolution.by, "Neha");
});

// ---------------------------------------------------------------- policy
test("policy: refunds blocked, adjustments and disputes need approval", () => {
  assert.equal(decide("initiateRefund", { amount: 10 }).tier, "BLOCKED");
  assert.equal(decide("manualReversalRequest", { amount: 100 }).tier, "APPROVAL");
  assert.equal(decide("creditCashback", { amount: 50, offerValid: true }).tier, "APPROVAL");
  assert.equal(decide("raiseBankDispute", {}).tier, "APPROVAL");
  assert.equal(decide("freezeAccount", {}).tier, "AUTO");
});
test("the AI cannot call a refund action even if it tries (blocked in code, audited)", async () => {
  const before = db.reversals.length;
  const out = await executeTool("initiateRefund", { utr: "412399887766" }, ctx({ customerId: "C1001" }));
  assert.equal(out.status, "BLOCKED_BY_POLICY");
  assert.equal(db.reversals.length, before);
  assert.ok(ops.audit.some((e) => e.kind === "guardrail" && e.rule === "R1"));
});
test("manual reversal request goes to a human and is refused when the bank already reversed", async () => {
  const c = ctx({ customerId: "C1002", role: "customer" });
  const dup = await executeTool("requestHumanApproval", { action: "MANUAL_REVERSAL_REQUEST", amount: 1000, reason: "test", utr: "512300004444" }, c);
  assert.equal(dup.status, "NOT_APPLICABLE");
  const ok = await executeTool("requestHumanApproval", { action: "MANUAL_REVERSAL_REQUEST", amount: 15000, reason: "overdue", utr: "412399887766" }, ctx({ customerId: "C1001", role: "customer" }));
  assert.equal(ok.status, "PENDING_HUMAN_APPROVAL");
  assert.equal(reversalFor(lookupByUtr("412399887766")!.id), undefined);
});

// ---------------------------------------------------------------- reversal tracking & notifications
test("pending payment never triggers a refund; customer gets the PENDING notice", () => {
  const r: any = createCustomerComplaint("C1001", { utr: "412345678901" }, { kind: "customer", id: "C1001", name: "Rahul", channel: "VOICE" });
  assert.equal(r.case.status, "WAITING_FOR_BANK_INFORMATION");
  assert.equal(reversalFor(r.case.txnId), undefined);
  assert.equal(notes("PENDING", r.case.ref).length, 2);
});
test("failed without debit never creates a refund or a case", () => {
  const before = db.reversals.length;
  const r = createCustomerComplaint("C1010", { utr: "612300008008" }, { kind: "customer", id: "C1010", name: "Kavya", channel: "VOICE" });
  assert.equal(r.status, "NOT_REQUIRED");
  assert.equal(db.reversals.length, before);
});
test("failed with debit tracks the EXISTING reversal (no second refund); success notice only on confirmed credit", () => {
  const before = db.reversals.length;
  const r: any = createCustomerComplaint("C1002", { utr: "512300004444" }, { kind: "customer", id: "C1002", name: "Priya", channel: "VOICE" });
  const c = r.case;
  assert.equal(c.status, "REVERSAL_INITIATED");
  assert.equal(db.reversals.length, before);
  assert.equal(notes("REVERSAL_CREDIT_CONFIRMED", c.ref).length, 0);
  simulateEvent(c.txnId, "REVERSAL_PROCESSING"); monitorTick();
  assert.equal(c.status, "REVERSAL_PROCESSING");
  assert.equal(notes("REVERSAL_CREDIT_CONFIRMED", c.ref).length, 0);
  simulateEvent(c.txnId, "REVERSAL_CREDIT_CONFIRMED"); monitorTick();
  assert.equal(c.status, "RESOLVED");
  assert.equal(notes("REVERSAL_CREDIT_CONFIRMED", c.ref).length, 2);
  assert.ok(db.caseEvents.some((e) => e.caseId === c.id && e.type === "REVERSAL_CREDIT_CONFIRMED"));
});
test("pending → failed with debit → bank reversal → credit, driven only by detected state changes", () => {
  const r: any = createCustomerComplaint("C1007", { utr: "509812345603" }, { kind: "customer", id: "C1007", name: "Mohit", channel: "VOICE" });
  const c = r.case;
  simulateEvent(c.txnId, "SWITCH_FAILED_DEBITED"); monitorTick();
  assert.equal(c.status, "REVERSAL_EXPECTED");
  simulateEvent(c.txnId, "REVERSAL_INITIATED"); monitorTick();
  assert.equal(c.status, "REVERSAL_INITIATED");
  assert.equal(notes("REVERSAL_INITIATED", c.ref).length, 2);
  simulateEvent(c.txnId, "REVERSAL_CREDIT_CONFIRMED"); monitorTick();
  assert.equal(c.status, "RESOLVED");
});
test("merchant missing-credit case resolves only when the merchant ledger shows the credit", () => {
  const r: any = createMerchantComplaint("M2001", { utr: "509812345601", amount: 2000 }, M);
  monitorTick();
  assert.equal(r.case.status, "WAITING_FOR_BANK_INFORMATION");
  simulateEvent(r.case.txnId, "MERCHANT_CREDIT_FOUND"); monitorTick();
  assert.equal(r.case.status, "RESOLVED");
  assert.equal(notes("MERCHANT_CREDIT_CONFIRMED", r.case.ref).length, 2);
});

// ---------------------------------------------------------------- escalation & monitoring
test("overdue cases are escalated once with a DELAYED notice (scenario 5)", () => {
  const r: any = createCustomerComplaint("C1008", { utr: "612300005005" }, { kind: "customer", id: "C1008", name: "Fatima", channel: "VOICE" });
  monitorTick(); monitorTick();
  assert.equal(r.case.status, "ESCALATED");
  assert.equal(notes("DELAYED", r.case.ref).length, 2);
});
test("overdue failed debit with no bank reversal → escalated + human approval queued, no refund", () => {
  const r: any = createCustomerComplaint("C1001", { utr: "412399887766" }, { kind: "customer", id: "C1001", name: "Rahul", channel: "VOICE" });
  assert.equal(r.case.status, "ESCALATED");
  assert.ok(ops.approvals.some((a) => a.action === "manualReversalRequest" && a.args.caseRef === r.case.ref && a.status === "PENDING"));
  assert.equal(reversalFor(r.case.txnId), undefined);
});
test("monitor backs off while nothing changes and escalates when retries are exhausted", () => {
  const r: any = createMerchantComplaint("M2001", { utr: "509812345601", amount: 2000 }, M);
  const mon = db.monitors.find((m) => m.caseId === r.case.id)!;
  const first = mon.intervalSec;
  monitorTick(Date.now() + 10_000); monitorTick(Date.now() + 60_000);
  assert.ok(mon.intervalSec > first);
  mon.maxAttempts = mon.attempts + 1;
  monitorTick(Date.now() + 3_600_000);
  assert.equal(mon.active, false);
  assert.equal(r.case.status, "ESCALATED");
});

// ---------------------------------------------------------------- audit + reset
test("audit records are created for decisions", async () => {
  await executeTool("verifyIncomingPayment", { utr: "509812345601", amount: 2000 }, ctx({ merchantId: "M2001", role: "merchant" }));
  assert.ok(ops.audit.some((e) => e.action === "verify_incoming_payment"));
});
test("demo reset re-seeds cases and bank state", () => {
  seedCases();
  const n = db.cases.length;
  assert.ok(n >= 5, `expected ≥5 seeded cases, got ${n}`);
  assert.ok(db.merchants.length >= 5 && db.customers.length >= 10 && db.transactions.length >= 30);
  assert.ok(db.transactions.every((t) => t.demo === true));
  simulateEvent(lookupByUtr("512300004444")!.id, "REVERSAL_CREDIT_CONFIRMED");
  resetDb(); resetOps(); seedCases();
  assert.equal(db.cases.length, n);
  assert.equal(reversalFor(lookupByUtr("512300004444")!.id)?.status, "INITIATED");
  assert.ok(findCase(db.cases[0].ref));
});

test("sample merchant MER1001 & customer CUS2001 data, multi-factor merchant auth, and amount+date lookup", async () => {
  seedCases();
  const mctx = ctx();
  // Pre-auth calls & needsAdditionalAuth must NOT trigger R17 false escalation
  await executeTool("verifyIncomingPayment", { amount: 2500, date: "28 Nov" }, mctx);
  await executeTool("getMerchantTransactions", { amount: 2500, date: "28 Nov" }, mctx);
  const phoneOnly = await executeTool("identifyMerchant", { phone: "9876543210" }, mctx);
  assert.equal(phoneOnly.found, false);
  assert.equal(phoneOnly.needsAdditionalAuth, true);
  assert.equal(ops.escalations.length, 0);

  // Mobile + Merchant ID + account last 4 succeeds
  const fullAuth = await executeTool("identifyMerchant", { phone: "9876543210", merchantIdOrName: "MER1001", accountLast4: "5678" }, mctx);
  assert.equal(fullAuth.found, true);
  assert.equal(fullAuth.merchant.businessName, "Sharma General Store");

  // Find ₹2,500 TXN1002 on 28 Nov without knowing UTR
  const noUtr = await executeTool("verifyIncomingPayment", { amount: 2500, date: "28 Nov" }, mctx);
  assert.equal(noUtr.txnId, "TXN1002");
  assert.equal(noUtr.result, "PENDING");
  assert.equal(noUtr.linkedComplaint?.ref, "CMP1001");
  assert.equal(noUtr.linkedComplaint?.assignedTo, "Payment Investigation Team");

  // Seeded complaints CMP1001..1003 & CUSCMP001..002 exist
  assert.equal(findCase("CMP1001")?.status, "INVESTIGATING");
  assert.equal(findCase("CMP1002")?.status, "WAITING_FOR_BANK_INFORMATION");
  assert.equal(findCase("CMP1003")?.status, "CLOSED");
  assert.equal(findCase("CUSCMP001")?.utr, "UTRTEST399900");
  assert.equal(findCase("CUSCMP002")?.utr, "UTRTEST820000");

  // Customer CUS2001 verifies with 9123456780 + 4321 (without colliding with C1002's 1190)
  const cctx = ctx();
  const cv = await executeTool("verifyCustomer", { phone: "9123456780", last4: "4321" }, cctx);
  assert.equal(cv.verified, true);
  assert.equal(cv.customer.name, "Priya Verma");
  const custLook = await executeTool("lookupTransaction", { utr: "UTRTEST249904" }, cctx);
  assert.equal(custLook.matches?.[0]?.txnId, "CUST004");
  assert.match(custLook.matches?.[0]?.failureCode || "", /Duplicate/i);
});

test("detectUserLanguage locks Gujarati, Marathi, English, Hinglish, and explicit language switches", async () => {
  const { detectUserLanguage } = await import("../server/business/policy");

  const gujMixed = detectUserLanguage("Sara bank account mein se paisa debit ho hi gaya hai. Maine aajon sudhi refund melo nathi. Tame jara kari shako ke refund initiate thayo che ke nahi?");
  assert.equal(gujMixed?.lang, "Gujarati");

  const gujDeva = detectUserLanguage("99906 पेमेंट 30 दिसंबर 2026 ना रोज सवेरे लालबाग 10:45 वाजे करणी होती ट्रांजैक्शन");
  assert.equal(gujDeva?.lang, "Gujarati");

  const mrDeva = detectUserLanguage("मी राहुल शर्मा बोलतोय");
  assert.equal(mrDeva?.lang, "Marathi");

  const mrRoman1 = detectUserLanguage("ho mi aata jevan jaun shakto ka?");
  assert.equal(mrRoman1?.lang, "Marathi");

  const mrRoman2 = detectUserLanguage("Dandut Namaskar, Maza dukanat kal hi ka grahak ne Rs 2,000 cha UPI pathavle hote");
  assert.equal(mrRoman2?.lang, "Marathi");

  const mrSwitch = detectUserLanguage("Marathi mein baat karo");
  assert.equal(mrSwitch?.lang, "Marathi");
  assert.equal(mrSwitch?.explicit, true);

  const hiMsg = detectUserLanguage("Mera paisa kab tak aayega, please check kijiye");
  assert.equal(hiMsg?.lang, "Hinglish");

  const enMsg = detectUserLanguage("Please check my pending payment status now");
  assert.equal(enMsg?.lang, "English");

  const enSwitch = detectUserLanguage("Speak in English please");
  assert.equal(enSwitch?.lang, "English");
  assert.equal(enSwitch?.explicit, true);
});
