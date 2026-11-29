/**
 * Myraa's tools: Gemini function declarations + backend executors.
 *
 * THE POLICY ENGINE DECIDES, NOT THE LLM. Every call: policy check → (AUTO | APPROVAL | ESCALATE | BLOCKED)
 * → execution by backend services → audit record → dashboard event.
 * Myraa has NO tool that moves money. Refund-like requests are blocked in code (R1); financial
 * adjustments go to an authenticated human approver; complaint cases resolve only on verified
 * backend events or by a human.
 */
import { Type } from "@google/genai";
import { db, uid, Customer, Merchant, Transaction } from "./db";
import { decide, config } from "./policy";
import { ops, logEvent, ensureTicket, pushSnapshot, sendToSession, Approval, Escalation } from "./ops";
import { fileDisputeOnPortal } from "./portalBot";
import { lookupByUtr, merchantCreditFor, merchantLedger, reversalFor, recordHumanApprovedReversal } from "./paymentAdapter";
import { verifyIncomingPayment, classifyCustomerTxn } from "./verification";
import { createMerchantComplaint, createCustomerComplaint, createSupportCase, findCase, caseView, addEvent, addNote, escalateCase, isOpen } from "./cases";
import { checkOverdue } from "./monitor";

export interface SessionCtx {
  sessionId: string;
  mode: "inbound" | "outbound";
  role: "general" | "merchant" | "customer";
  baseUrl: string;
  customerId?: string;
  merchantId?: string;
  verifyFailures: number;
  lookedUp: string[];          // UTRs examined in this conversation (for V1)
  evidenceIds: string[];       // screenshots uploaded during this conversation
  caseRefs: string[];          // complaint cases touched in this conversation
  /** Inject a system note into the live Gemini conversation. */
  inject: (text: string) => void;
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const digits = (s: any) => String(s ?? "").replace(/\D/g, "");
const utrNorm = (s: any) => String(s ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
const hhmm = (iso = new Date().toISOString()) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : undefined);

const S = (description: string, extra: any = {}) => ({ type: Type.STRING, description, ...extra });
const N = (description: string) => ({ type: Type.NUMBER, description });
const CONF = { type: Type.NUMBER, description: "Your honest confidence 0-1 that this is the right action. Low confidence routes to a human." };
const OBJ = (properties: any, required: string[] = []) => ({ type: Type.OBJECT, properties, required });

export const toolDeclarations = [
  { name: "verifyCustomer", description: "Verify a customer (payer) using registered mobile number + LAST 4 digits of the linked bank account. Required before account data unless the session says the user is already signed in. Never ask for OTP/PIN.",
    parameters: OBJ({ phone: S("10-digit registered mobile number"), last4: S("Last 4 digits of linked bank account") }, ["phone", "last4"]) },
  { name: "identifyMerchant", description: "Verify and identify a merchant. Never treat mobile number alone as proof of identity: require registered mobile number AND Merchant ID or business name (and account last 4 digits / secure merchant session when available).",
    parameters: OBJ({ phone: S("Registered 10-digit merchant mobile number"), merchantIdOrName: S("Merchant ID (like MER1001) or business name (like Sharma General Store)"), accountLast4: S("Last 4 digits of merchant bank account, if asked/provided"), phoneOrId: S("Legacy single parameter for already-confirmed outbound sessions") }) },

  // ---- merchant payment verification (hero workflow)
  { name: "verifyIncomingPayment", description: "MERCHANT: check whether a customer's payment actually reached the merchant. Compares the sender-side switch record with the merchant-side ledger. Supports lookup by UTR, or by amount + date if the merchant does not know the UTR.",
    parameters: OBJ({ utr: S("UTR / UPI reference from the customer's screen or screenshot, if known"), amount: N("Amount the merchant expected, in rupees"), date: S("Approximate date e.g. '28 Nov' or '2026-11-28' when UTR is unknown") }) },
  { name: "getMerchantTransactions", description: "MERCHANT: list recent merchant transactions (both credited and pending/missing-credit) and credits in the merchant's ledger; can filter by amount or date.",
    parameters: OBJ({ limit: N("How many recent items (default 10)"), amount: N("Optional amount filter in rupees"), date: S("Optional date filter e.g. '28 Nov'") }) },
  { name: "createMerchantComplaint", description: "MERCHANT: register the merchant's OWN complaint for a payment that did not reach them (missing credit, pending, amount discrepancy). The backend re-verifies, de-duplicates and returns a real reference like MYR-2026-00124. Attaches any screenshot the merchant uploaded in this conversation.",
    parameters: OBJ({ utr: S("UTR"), amount: N("Amount in rupees"), txnTime: S("Approximate date/time of payment as the merchant described it"), notes: S("Anything else the merchant said"), registerEvenIfNotFound: { type: Type.BOOLEAN, description: "Only true if the merchant insists after you explained the UTR could not be matched — it then goes to a human." } }, ["utr"]) },

  // ---- customer workflows
  { name: "lookupTransaction", description: "CUSTOMER: find the signed-in/verified customer's transaction by UTR or approximate amount. Returns status, whether money was debited, any bank reversal, and the configured expected timeline (an estimate).",
    parameters: OBJ({ utr: S("12-digit UTR, if known"), amount: N("Approximate amount, if UTR unknown") }) },
  { name: "getReversalStatus", description: "CUSTOMER: get the bank's reversal status for a failed, debited transaction. Myraa never initiates reversals — she only tracks them.",
    parameters: OBJ({ utr: S("UTR") }, ["utr"]) },
  { name: "createCustomerComplaint", description: "CUSTOMER: register a tracked complaint for a pending or failed-with-debit payment. Backend de-duplicates, starts status monitoring and notifies the customer on verified changes. Returns a real reference.",
    parameters: OBJ({ utr: S("UTR"), notes: S("What the customer told you") }, ["utr"]) },

  // ---- case tools
  { name: "getComplaintStatus", description: "Get the status, latest update and next action of the user's complaint(s). Pass a reference to get one case, or nothing to list theirs.",
    parameters: OBJ({ ref: S("Complaint reference like MYR-2026-00124 (optional)") }) },
  { name: "addCaseEvidence", description: "Add the user's spoken information as a note on their complaint (screenshots are uploaded from the app).",
    parameters: OBJ({ ref: S("Complaint reference"), note: S("The information to add") }, ["ref", "note"]) },
  { name: "scheduleCaseFollowup", description: "Schedule a follow-up check on a complaint after N minutes and record it on the case timeline.",
    parameters: OBJ({ ref: S("Complaint reference"), minutes: N("Minutes from now") }, ["ref", "minutes"]) },
  { name: "requestHumanApproval", description: "Ask an authenticated human to approve something you are NOT allowed to do: a cashback credit, a cashback exception, a goodwill credit, a bank dispute filing, or a manual reversal request when the bank's automatic reversal is missing. You can never approve it yourself.",
    parameters: OBJ({ action: S("What needs approval", { enum: ["CASHBACK_CREDIT", "CASHBACK_EXCEPTION", "GOODWILL_CREDIT", "BANK_DISPUTE", "MANUAL_REVERSAL_REQUEST"] }), amount: N("Amount in rupees"), reason: S("Why, in one or two sentences"), utr: S("Related UTR, if any"), ref: S("Related complaint reference, if any") }, ["action", "amount", "reason"]) },

  // ---- other support
  { name: "checkCashbackEligibility", description: "Check whether a transaction qualifies for a cashback offer and whether it was credited.", parameters: OBJ({ utr: S("UTR") }, ["utr"]) },
  { name: "checkKycStatus", description: "Get the verified customer's KYC status, the failed document, why, and how to fix it.", parameters: OBJ({}) },
  { name: "freezeAccount", description: "Protective freeze of the verified customer's wallet on suspected fraud / unknown transaction. Reversible only by a human. Opens a fraud case and hands to a human fraud specialist.", parameters: OBJ({ reason: S("Why") }, ["reason"]) },
  { name: "runSoundboxDiagnostics", description: "MERCHANT: remotely ping the Soundbox and get diagnosis + fix steps.", parameters: OBJ({ visualObservation: S("What you saw on the device via camera, if shown") }) },
  { name: "checkQrStatus", description: "MERCHANT: check whether the merchant's payment QR is active and why payments may not be accepted.", parameters: OBJ({}) },
  { name: "bookTechnician", description: "MERCHANT: book a field technician visit (the field team executes it).", parameters: OBJ({ slot: S("Preferred slot"), issue: S("Issue") }, ["slot", "issue"]) },
  { name: "requestDeviceReplacement", description: "MERCHANT: raise a Soundbox / device replacement request after diagnostics show a hardware fault.", parameters: OBJ({ reason: S("Fault found") }, ["reason"]) },
  { name: "getGrowthInsights", description: "MERCHANT: read-only growth analysis of the merchant's OWN data (3-month collections trend, repeat customers, average bill, busiest hours, device health) plus data-backed Paytm growth opportunities. Use when the merchant asks how to grow their business, or briefly after a problem is handled. Never sanctions anything — offers go to a human sales rep via createSalesLead only if the merchant is interested.", parameters: OBJ({}, []) },
  { name: "createSalesLead", description: "MERCHANT (secondary): log a qualified lead (loan, extra Soundbox, card machine, insurance). A human sales rep follows up; you never sanction a loan.",
    parameters: OBJ({ product: S("Product", { enum: ["BUSINESS_LOAN", "SOUNDBOX_ADDON", "CARD_MACHINE", "SHOP_INSURANCE"] }), amount: N("Amount"), interest: S("Interest", { enum: ["HOT", "WARM", "COLD"] }), notes: S("Need, timeline, objections"), confidence: CONF }, ["product", "amount", "interest", "notes"]) },
  { name: "escalateToHuman", description: "Hand the conversation (and its complaint, if any) to a human with a complete handoff. Use when the user asks for a human (always, immediately), when unsure, or when it is outside your tools.",
    parameters: OBJ({ reason: S("Why"), priority: S("Priority", { enum: ["P1", "P2", "P3"] }), summary: S("2-3 sentence case summary"), sentiment: S("Sentiment", { enum: ["positive", "neutral", "negative", "angry"] }), suggestedResolution: S("What the human should do next"), ref: S("Complaint reference, if any") }, ["reason", "priority", "summary", "sentiment", "suggestedResolution"]) },
  { name: "resolveTicket", description: "Wrap up THIS CONVERSATION at the end (does NOT resolve complaint cases — those resolve only on verified bank events or by a human).",
    parameters: OBJ({ outcome: S("One-line outcome"), summary: S("Short summary"), sentiment: S("Sentiment", { enum: ["positive", "neutral", "negative", "angry"] }) }, ["outcome", "summary", "sentiment"]) },
];

// ----------------------------------------------------------------------------
function customerOf(ctx: SessionCtx): Customer | undefined { return db.customers.find((c) => c.id === ctx.customerId); }
function merchantOf(ctx: SessionCtx): Merchant | undefined { return db.merchants.find((m) => m.id === ctx.merchantId); }

function tool(ctx: SessionCtx, title: string, tier: any, rule: string | undefined, detail?: string, extra: { action?: string; reason?: string; confidence?: number; approver?: string } = {}) {
  const ticket = ensureTicket(ctx.sessionId, ctx.mode === "outbound" ? "outbound" : "voice");
  ticket.actions.push(`${hhmm()} ${title}`);
  return logEvent({ kind: "tool", sessionId: ctx.sessionId, ticketId: ticket.id, tier, rule, title, detail, ...extra });
}

function recordDecision(ctx: SessionCtx, action: string, d: { tier: any; rule: string; reason: string }, confidence?: number) {
  logEvent({ kind: "policy", sessionId: ctx.sessionId, tier: d.tier, rule: d.rule, action, reason: d.reason, confidence, approver: d.tier === "AUTO" ? "policy-engine" : undefined, title: `Policy: ${action} → ${d.tier}`, detail: d.reason });
}

const caseClosedToAI = (ctx: SessionCtx) => {
  const t = db.tickets.find((x) => x.sessionId === ctx.sessionId && x.status !== "RESOLVED");
  return t && (t.status === "ESCALATED" || t.status === "HUMAN_HANDLING");
};

function transcriptSummary(sessionId: string, n = 6) {
  const s = ops.sessions.get(sessionId);
  if (!s) return "";
  return s.transcript.filter((l) => l.role === "customer").slice(-n).map((l) => `“${l.text.trim().slice(0, 140)}”`).join(" ");
}

function linkCase(ctx: SessionCtx, ref: string) {
  if (!ctx.caseRefs.includes(ref)) ctx.caseRefs.push(ref);
  const ticket = ensureTicket(ctx.sessionId);
  ticket.caseRefs = [...new Set([...(ticket.caseRefs || []), ref])];
}

function caseBrief(c: ReturnType<typeof caseView>) {
  const last = c.events[c.events.length - 1];
  return {
    ref: c.ref, status: c.status, category: c.category, amount: c.amount, utr: c.utr, txnId: c.txnId,
    assignedTo: c.assignedTo, investigationSummary: c.investigationSummary,
    createdAt: when(c.createdAt), updatedAt: when(c.updatedAt),
    lastUpdate: last ? `${when(last.at)}: ${last.text}` : undefined,
    nextAction: c.nextAction, expectedBy: c.expectedBy ? `${when(c.expectedBy)} (estimate)` : undefined,
    reversal: c.reversal, merchantSideCredit: c.merchantSide, escalated: c.escalations.length > 0, resolution: c.resolution,
  };
}

// ---- escalation: model-initiated or code-initiated ---------------------------
const NEXT_STEPS: Record<string, string> = {
  R5: "Confirm the wallet freeze with the customer; guide them to report at 1930 / cybercrime.gov.in; review the fraud case and decide on a bank dispute",
  R6: "Verify the unknown transaction with the customer; freeze if not already; share 1930 helpline",
  R11: "VIP concierge: personally own the case end-to-end",
  R15: "Acknowledge concern, share the grievance-redressal process and the complaint reference; loop in compliance if needed",
  R16: "Empathise first, restate the issue, give the complaint reference and a concrete next update",
  R17: "Review what failed in the audit log; resolve manually; apologise for repeated attempts",
  R18: "Take over immediately; the user asked for a human",
  R19: "Verify identity through an alternate method before any account action",
  R20: "Myraa was unsure — review the case and decide the right action",
  R21: "System failure: retry the action manually or via a backup channel; inform the user",
  R22: "Possible scam coaching: tell the customer to disconnect the other caller / uninstall remote apps; freeze if money is at risk",
  R23: "Compliance review of the held settlement; contact merchant with a document checklist",
};

export function autoEscalate(ctx: SessionCtx, rule: string, reason: string, priority: "P1" | "P2" | "P3", opts: { silentToModel?: boolean; instruction?: string } = {}) {
  const ticket = ensureTicket(ctx.sessionId);
  const existing = ops.escalations.find((e) => e.sessionId === ctx.sessionId && e.status !== "CLOSED");
  const session = ops.sessions.get(ctx.sessionId);
  if (existing) {
    existing.timeline = [...(existing.timeline || []), { at: new Date().toISOString(), text: `Also triggered: ${rule} ${reason}` }];
    if (priority < existing.priority) existing.priority = priority;
    pushSnapshot();
    return existing;
  }
  if (ticket.status !== "RESOLVED") ticket.status = "ESCALATED";
  if (rule === "R5" || rule === "R6" || rule === "R22") ticket.fraud = true;
  const who = customerOf(ctx)?.name || merchantOf(ctx)?.businessName;
  const esc: Escalation = {
    id: uid("ESC"), sessionId: ctx.sessionId, ticketId: ticket.id, priority, reason,
    summary: `${who ? who + ": " : ""}${reason}.${ctx.caseRefs.length ? ` Complaint(s): ${ctx.caseRefs.join(", ")}.` : ""} User said: ${transcriptSummary(ctx.sessionId, 4) || "(no transcript)"}`,
    sentiment: session?.sentiment || "neutral",
    attempted: ticket.actions.slice(-8),
    suggestedResolution: NEXT_STEPS[rule] || "Review and take over the case",
    customerName: who, status: "WAITING", createdAt: new Date().toISOString(),
    trigger: "CODE", rule,
    timeline: [{ at: new Date().toISOString(), text: `Escalated by policy engine (${rule})` }],
  };
  ops.escalations.unshift(esc);
  for (const ref of ctx.caseRefs) { const c = findCase(ref); if (c && isOpen(c)) escalateCase(c, `Live conversation escalated (${rule}): ${reason}`, "system", priority); }
  logEvent({ kind: "escalation", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "ESCALATE", rule, action: "escalate", reason, approver: "policy-engine", title: `🚨 ${priority} auto-escalation (${rule}): ${reason}`, detail: "Triggered in code, not by the model" });
  if (!opts.silentToModel) {
    ctx.inject(`[SYSTEM] POLICY ${rule}: this case has been escalated to a human specialist (${reason}). ${opts.instruction || "Tell the user, warmly and briefly, that a specialist with all their details is joining shortly so they won't have to repeat anything. Do not take further account actions. Stay with them until the specialist joins."}`);
  }
  return esc;
}

// ---- approvals ---------------------------------------------------------------
const approvalTimers = new Map<string, NodeJS.Timeout>();

function holdForApproval(ctx: SessionCtx, action: string, args: any, amount: number, d: { rule: string; reason: string }, context: string, opts: { allowCounter?: boolean } = {}) {
  const ticket = ensureTicket(ctx.sessionId);
  const existing = ops.approvals.find((a) => a.action === action && a.status !== "REJECTED" && ((args?.utr && a.args?.utr === args.utr) || (!args?.utr && a.sessionId === ctx.sessionId)));
  if (existing) {
    return { status: existing.status === "APPROVED" ? "ALREADY_APPROVED" : "ALREADY_PENDING_HUMAN_APPROVAL", approvalId: existing.id, instructionForMyraa: "This is already with a human approver. Do not create another request; wait for the [SYSTEM] note." };
  }
  ticket.status = "AWAITING_APPROVAL";
  const t = args?.utr ? lookupByUtr(args.utr) : undefined;
  const approval: Approval = {
    id: uid("APR"), sessionId: ctx.sessionId, ticketId: ticket.id, action,
    args: { ...args, customerId: ctx.customerId, merchantId: ctx.merchantId },
    amount, reason: d.reason, context, rule: d.rule,
    customerName: customerOf(ctx)?.name || merchantOf(ctx)?.businessName,
    txn: t ? { utr: t.utr, amount: t.amount, status: `${t.senderStatus}${t.debited ? " · debited" : ""}`, payee: t.payeeName } : undefined,
    transcriptSummary: transcriptSummary(ctx.sessionId),
    allowCounter: opts.allowCounter,
    status: "PENDING", createdAt: new Date().toISOString(),
  };
  ops.approvals.unshift(approval);
  if (args?.ref) { const c = findCase(args.ref); if (c) addEvent(c, "APPROVAL_REQUESTED", `Human approval requested: ${context}`, "myraa"); }
  logEvent({ kind: "approval", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "APPROVAL", rule: d.rule, action, reason: d.reason, title: `Approval requested: ${context}`, detail: d.reason, data: { approvalId: approval.id } });

  // No response within N → tell the user honestly; NEVER auto-approve.
  approvalTimers.set(approval.id, setTimeout(() => {
    if (approval.status !== "PENDING") return;
    approval.overdue = true;
    ticket.callbackPromised = true;
    logEvent({ kind: "approval", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "APPROVAL", rule: d.rule, title: `⏰ Approval OVERDUE: ${context}`, detail: `No human response in ${config.thresholds.approvalTimeoutSec}s — NOT auto-approved` });
    ctx.inject(`[SYSTEM] The human approver has not decided yet. Tell the user honestly it is still pending with our team and they will be notified in the app when it is decided. Do NOT say it is approved.`);
    pushSnapshot();
  }, config.thresholds.approvalTimeoutSec * 1000).unref());

  return {
    status: "PENDING_HUMAN_APPROVAL", approvalId: approval.id, rule: d.rule, policyReason: d.reason,
    instructionForMyraa: "Tell the user this needs approval from our team, you've sent it with all details, and they'll be updated. Do NOT claim it is done. If a [SYSTEM] note arrives with the decision while you're on the call, tell them.",
  };
}

function trackFailure(ctx: SessionCtx, result: any) {
  const s = ops.sessions.get(ctx.sessionId);
  if (!s || !result) return;
  if (result.needsAdditionalAuth || result.status === "ESCALATED_FOR_VERIFICATION") return;
  if (typeof result.error === "string" && /(not identified|not verified|identify the user first)/i.test(result.error)) return;
  const failed = result.error || result.verified === false || result.found === false || (Array.isArray(result.matches) && result.matches.length === 0);
  if (!failed) return;
  s.failures++;
  if (s.failures >= config.thresholds.maxFailedAttempts) autoEscalate(ctx, "R17", `${s.failures} failed attempts in this conversation`, "P2");
}

const FINANCIAL = new Set(["requestHumanApproval", "createSalesLead"]);
const REFUND_LIKE = /(refund|reversal|reverse|chargeback|credit.*wallet|initiate.*money|transfer)/i;
const DECLARED = new Set(toolDeclarations.map((t) => t.name));

// ----------------------------------------------------------------------------
export async function executeTool(name: string, args: any, ctx: SessionCtx): Promise<any> {
  args = args || {};
  // R1/R26: the model cannot reach any undeclared or money-moving action, whatever the prompt said.
  if (!DECLARED.has(name)) {
    const refundish = REFUND_LIKE.test(name);
    logEvent({ kind: "guardrail", sessionId: ctx.sessionId, tier: "BLOCKED", rule: refundish ? "R1" : "R26", action: name, title: `⛔ Blocked unknown/unsafe action “${name}”`, detail: refundish ? "Myraa cannot initiate refunds or move money" : "Action not in the authorised tool set" });
    return { status: "BLOCKED_BY_POLICY", reason: refundish ? "Myraa never initiates refunds or moves money. Track the bank's reversal or request human approval." : "Not an authorised action." };
  }
  if (FINANCIAL.has(name) && caseClosedToAI(ctx)) {
    logEvent({ kind: "guardrail", sessionId: ctx.sessionId, tier: "BLOCKED", rule: "R6", action: name, title: `Blocked ${name}: conversation is with a human`, detail: "Myraa stops handling after handoff" });
    return { status: "BLOCKED_BY_POLICY", reason: "A human specialist now owns this conversation." };
  }
  let result: any;
  try {
    result = await run(name, args, ctx);
  } catch (e: any) {
    console.error(`[Tool ${name}]`, e);
    autoEscalate(ctx, "R21", `System error in ${name}: ${e.message}`, "P2");
    result = { error: `System error: ${e.message}`, instructionForMyraa: "Apologise; a specialist has been alerted to the system issue." };
  }
  trackFailure(ctx, result);
  return result;
}

const by = (ctx: SessionCtx) => {
  const m = merchantOf(ctx), c = customerOf(ctx);
  return m ? { kind: "merchant" as const, id: m.id, name: m.ownerName, channel: "VOICE" as const } : c ? { kind: "customer" as const, id: c.id, name: c.name, channel: "VOICE" as const } : { kind: "myraa" as const, name: "Myraa", channel: "VOICE" as const };
};

async function run(name: string, args: any, ctx: SessionCtx): Promise<any> {
  switch (name) {
    case "verifyCustomer": {
      if (ctx.role === "customer" && ctx.customerId) return { verified: true, note: "User is already signed in to the app." };
      const phone = digits(args.phone).slice(-10);
      const last4 = digits(args.last4).slice(-4);
      const c = db.customers.find((x) => x.phone === phone && x.linkedAccountLast4 === last4);
      if (!c) {
        ctx.verifyFailures++;
        tool(ctx, `Identity check failed (${ctx.verifyFailures})`, "INFO", "R19", `phone ${phone ? "xxxxxx" + phone.slice(-4) : "?"}`);
        if (ctx.verifyFailures >= config.thresholds.maxVerifyFailures) {
          autoEscalate(ctx, "R19", `Identity verification failed ${ctx.verifyFailures} times`, "P2", { instruction: "Tell the user that for their security a specialist will verify them another way and join shortly. Do NOT reveal any account data." });
          return { verified: false, attempts: ctx.verifyFailures, status: "ESCALATED_FOR_VERIFICATION" };
        }
        return { verified: false, attempts: ctx.verifyFailures, instructionForMyraa: "Politely ask them to re-check the mobile number and last 4 digits of the linked bank account." };
      }
      ctx.customerId = c.id;
      const ticket = ensureTicket(ctx.sessionId);
      ticket.subject = { kind: "customer", id: c.id, name: c.name };
      const s = ops.sessions.get(ctx.sessionId); if (s) s.subjectName = c.name;
      const isVip = c.tier === "VIP" || config.vipCustomerIds.includes(c.id);
      tool(ctx, `Verified customer ${c.name}`, "INFO", "R8", `${isVip ? "VIP" : c.tier} · KYC ${c.kyc.status}${c.frozen ? " · FROZEN" : ""}`);
      if (isVip) autoEscalate(ctx, "R11", "VIP customer — routed to concierge specialist", "P2", { instruction: "Greet them warmly by name, say a senior specialist is joining with their details now, and you can answer quick questions meanwhile. Do not take account actions." });
      return {
        verified: true,
        customer: { name: c.name, tier: isVip ? "VIP" : c.tier, walletBalance: c.walletBalance, kycStatus: c.kyc.status, frozen: c.frozen },
        ...(c.riskFlags.length ? { accountFraudFlags: c.riskFlags, fraudNote: "If the customer reports anything unknown, freezeAccount first." } : {}),
        openComplaints: db.cases.filter((k) => k.customerId === c.id && isOpen(k)).map((k) => ({ ref: k.ref, status: k.status, category: k.category })),
        recentTransactions: db.transactions.filter((t) => t.payerCustomerId === c.id).slice(0, 8).map((t) => ({ utr: t.utr, amount: t.amount, payee: t.payeeName, status: t.senderStatus, debited: t.debited, time: when(t.timestamp) })),
      };
    }

    case "identifyMerchant": {
      if (ctx.role === "merchant" && ctx.merchantId) { const m = merchantOf(ctx)!; return { found: true, verified: true, note: "Merchant is already signed in via secure merchant session.", merchant: { id: m.id, businessName: m.businessName, ownerName: m.ownerName } }; }
      const phone = digits(args.phone || (digits(args.phoneOrId).length >= 10 ? args.phoneOrId : "")).slice(-10);
      const idOrNameRaw = String(args.merchantIdOrName || (digits(args.phoneOrId).length < 10 ? args.phoneOrId || "" : "")).trim();
      const idOrName = idOrNameRaw.toUpperCase();
      const acct4 = digits(args.accountLast4).slice(-4);

      if (ctx.mode === "outbound" && ctx.merchantId) {
        const m = db.merchants.find((x) => x.id === ctx.merchantId);
        if (!m) return { found: false };
        const v = m.monthlyVolume;
        const growth = Math.round(((v[v.length - 1].amount - v[0].amount) / v[0].amount) * 100);
        return { found: true, verified: true, merchant: { ...m, volumeGrowth3mPercent: growth } };
      }

      // Never treat mobile number alone as proof of merchant identity.
      if (!idOrName) {
        return {
          found: false,
          needsAdditionalAuth: true,
          instructionForMyraa: "Mobile number alone is not proof of identity. Ask for BOTH: (1) their Merchant ID or business name, and (2) additional authentication (last 4 digits of their settlement bank account or switching to their signed-in merchant session in Settings).",
        };
      }

      const m = db.merchants.find((x) =>
        (x.id.toUpperCase() === idOrName || x.businessName.toLowerCase().includes(idOrNameRaw.toLowerCase())) &&
        (!phone || x.phone === phone)
      );
      if (!m) {
        return { found: false, instructionForMyraa: "Could not match that Merchant ID / business name and mobile number. Ask them to confirm their registered mobile number, Merchant ID (or business name), and bank account last 4 digits." };
      }
      if (!phone && (!m.accountLast4 || acct4 !== m.accountLast4)) {
        return {
          found: false,
          needsAdditionalAuth: true,
          instructionForMyraa: "Ask for their registered mobile number and additional verification (bank account last 4 digits or signed-in merchant session) before accessing merchant records.",
        };
      }
      if (m.accountLast4 && acct4 && acct4 !== m.accountLast4) {
        ctx.verifyFailures++;
        if (ctx.verifyFailures >= config.thresholds.maxVerifyFailures) {
          autoEscalate(ctx, "R19", `Merchant verification failed ${ctx.verifyFailures} times`, "P2", { instruction: "Escalate to a specialist for manual merchant verification." });
          return { found: false, status: "ESCALATED_FOR_VERIFICATION" };
        }
        return { found: false, instructionForMyraa: "Bank account last 4 digits did not match. Ask them to re-check." };
      }
      if (m.accountLast4 && !acct4) {
        return {
          found: false,
          needsAdditionalAuth: true,
          instructionForMyraa: "Do not disclose account details yet — ask for the last 4 digits of their linked settlement bank account (or ask them to confirm via a secure merchant session/device).",
        };
      }

      ctx.merchantId = m.id;
      const ticket = ensureTicket(ctx.sessionId, "voice");
      ticket.subject = { kind: "merchant", id: m.id, name: m.businessName };
      const s = ops.sessions.get(ctx.sessionId); if (s) s.subjectName = `${m.businessName} (${m.ownerName})`;
      const v = m.monthlyVolume;
      const growth = Math.round(((v[v.length - 1].amount - v[0].amount) / v[0].amount) * 100);
      tool(ctx, `Verified merchant ${m.businessName}`, "INFO", "R8", `Soundbox ${m.soundbox.status} · QR ${m.qr.status} · Settlement ${m.settlement.status}`);
      const complianceHold = m.settlement.reason?.startsWith("COMPLIANCE_HOLD");
      if (complianceHold) {
        autoEscalate(ctx, "R23", `Settlement of ${inr(m.settlement.pendingAmount)} on compliance hold`, "P3", {
          instruction: "This settlement is held by the compliance team. You may ONLY explain the reason and the ETA, and tell them the compliance team has the case. Do not promise release or take any action on it.",
        });
      }
      const { language: _lang, ...merchantSafe } = m;
      return { found: true, verified: true, merchant: { ...merchantSafe, volumeGrowth3mPercent: growth }, openComplaints: db.cases.filter((k) => k.merchantId === m.id && isOpen(k)).map((k) => ({ ref: k.ref, status: k.status, category: k.category })), ...(complianceHold ? { complianceHold: true } : {}) };
    }

    case "verifyIncomingPayment": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet. Ask for registered mobile number, Merchant ID or business name, and additional authentication (account last 4 digits / secure merchant session), then call identifyMerchant first." };
      let utrToCheck = args.utr ? utrNorm(args.utr) : "";
      if (!utrToCheck && args.amount) {
        const amt = Number(args.amount);
        const dateHint = String(args.date || "").toLowerCase().trim();
        const candidates = db.transactions.filter((t) =>
          t.payeeMerchantId === m.id &&
          Math.abs(t.amount - amt) <= 1 &&
          (!dateHint || when(t.timestamp)?.toLowerCase().includes(dateHint) || t.timestamp.toLowerCase().includes(dateHint))
        );
        if (candidates.length === 1) utrToCheck = candidates[0].utr;
        else if (candidates.length > 1) {
          return {
            matches: candidates.map((t) => ({ txnId: t.id, utr: t.utr, amount: t.amount, status: t.senderStatus, time: when(t.timestamp) })),
            instructionForMyraa: "Multiple transactions matched; confirm which date/time or UTR they mean.",
          };
        } else {
          const nearby = db.transactions
            .filter((t) => t.payeeMerchantId === m.id && (!dateHint || when(t.timestamp)?.toLowerCase().includes(dateHint) || t.timestamp.toLowerCase().includes(dateHint)))
            .slice(0, 6)
            .map((t) => {
              const comp = db.cases.find((c) => c.txnId === t.id || c.utr === t.utr);
              return { txnId: t.id, utr: t.utr, amount: t.amount, status: t.senderStatus, time: when(t.timestamp), complaintId: comp?.ref, complaintStatus: comp?.status };
            });
          return {
            result: "INSUFFICIENT_INFORMATION",
            nearbyTransactions: nearby,
            instructionForMyraa: nearby.length
              ? `No exact match for ₹${amt}${dateHint ? ` on ${args.date}` : ""}, but here are the merchant's transactions${dateHint ? " on that date" : ""}: ${nearby.map((x) => `${x.txnId} ₹${x.amount} (${x.status}${x.complaintId ? `, complaint ${x.complaintId}` : ""})`).join("; ")}. Mention them and ask if they meant one of these.`
              : "No transaction matched that amount/date. Ask for the UTR or screenshot.",
          };
        }
      }
      const v = verifyIncomingPayment(m.id, utrToCheck, args.amount);
      if (v.senderSide) ctx.lookedUp.push(v.senderSide.utr);
      const matchedTxn = utrToCheck ? lookupByUtr(utrToCheck) : undefined;
      const linkedCase = matchedTxn ? db.cases.find((c) => c.txnId === matchedTxn.id || c.utr === matchedTxn.utr) : undefined;
      tool(ctx, `Verified incoming payment UTR ${utrToCheck || "?"} → ${v.result}`, "INFO", "R0", v.checks.join(" · "), { action: "verify_incoming_payment" });
      const guidance: Record<string, string> = {
        PAYMENT_CONFIRMED: "Tell the merchant the money is in their account, with date/time and batch. No complaint needed.",
        MISSING_CREDIT: "Explain neutrally that the sender's record shows success but it is not in their merchant records, so it needs investigation — never suggest the customer is lying. Offer to register THEIR OWN complaint now (createMerchantComplaint) so they don't depend on the customer.",
        PENDING: "Explain the payment isn't final yet. Advise not to ask the customer to pay again yet. If an open complaint already exists (see linkedComplaint), share its status; otherwise offer a tracked complaint.",
        FAILED: "Explain the payment failed and won't reach them; any debit is reversed to the customer by their bank. They may ask the customer for a fresh payment. No merchant complaint needed.",
        DISCREPANCY: "Explain the amounts differ and our team must review — no blame. Offer to register the complaint now; it will go to a supervisor.",
        INSUFFICIENT_INFORMATION: "Ask them to re-check the UTR (or upload the screenshot). If they insist it's correct, you may register it for a human with registerEvenIfNotFound=true.",
      };
      return {
        result: v.result, explanation: v.explanation, checksPerformed: v.checks,
        txnId: matchedTxn?.id,
        senderSide: v.senderSide ? { ...v.senderSide, time: when(v.senderSide.time) } : undefined,
        merchantSide: v.merchantSide,
        ...(linkedCase ? { linkedComplaint: caseBrief(caseView(linkedCase)) } : {}),
        instructionForMyraa: guidance[v.result],
      };
    }

    case "getMerchantTransactions": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet. Call identifyMerchant first after collecting registered mobile number, Merchant ID/business name, and account last 4 digits." };
      const limit = Math.min(20, Number(args.limit) || 10);
      const amtFilter = args.amount !== undefined ? Number(args.amount) : undefined;
      const dateFilter = String(args.date || "").toLowerCase().trim();
      const txns = db.transactions
        .filter((t) => t.payeeMerchantId === m.id)
        .filter((t) => amtFilter === undefined || Math.abs(t.amount - amtFilter) <= 1)
        .filter((t) => !dateFilter || when(t.timestamp)?.toLowerCase().includes(dateFilter) || t.timestamp.toLowerCase().includes(dateFilter))
        .slice(0, limit)
        .map((t) => {
          const credit = merchantCreditFor(m.id, t.utr);
          const comp = db.cases.find((c) => c.txnId === t.id || c.utr === t.utr);
          return {
            txnId: t.id, utr: t.utr, amount: t.amount, time: when(t.timestamp),
            senderStatus: t.senderStatus, bankDebit: t.debited ? "Confirmed" : "Not debited",
            merchantCredit: credit ? `Credited (${credit.settlementBatch})` : "Not confirmed",
            complaintId: comp?.ref, complaintStatus: comp?.status,
          };
        });
      const credits = merchantLedger(m.id, limit).map((c) => ({ utr: c.utr, amount: c.amount, creditedAt: when(c.creditedAt), payer: c.payerVpa.replace(/^(.{3}).*@/, "$1***@"), batch: c.settlementBatch }));
      const fallbackRecent = txns.length === 0
        ? db.transactions.filter((t) => t.payeeMerchantId === m.id).slice(0, limit).map((t) => {
            const credit = merchantCreditFor(m.id, t.utr);
            const comp = db.cases.find((c) => c.txnId === t.id || c.utr === t.utr);
            return { txnId: t.id, utr: t.utr, amount: t.amount, time: when(t.timestamp), senderStatus: t.senderStatus, merchantCredit: credit ? "Credited" : "Not confirmed", complaintId: comp?.ref, complaintStatus: comp?.status };
          })
        : undefined;
      tool(ctx, `Fetched ${txns.length} merchant transaction(s)`, "INFO", "R0");
      return { transactions: txns, ...(fallbackRecent ? { recentMerchantTransactions: fallbackRecent } : {}), credits };
    }

    case "createMerchantComplaint": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet." };
      const r = createMerchantComplaint(m.id, { utr: args.utr, amount: args.amount, txnTime: args.txnTime, notes: args.notes, evidenceIds: ctx.evidenceIds, force: !!args.registerEvenIfNotFound }, by(ctx));
      recordDecision(ctx, "create_merchant_complaint", { tier: "AUTO", rule: "R0", reason: "Complaint creation is GREEN" });
      if (r.status === "CREATED" || r.status === "DUPLICATE") {
        linkCase(ctx, r.case.ref);
        tool(ctx, `📁 Merchant complaint ${r.status === "DUPLICATE" ? "already open" : "registered"}: ${r.case.ref}`, "AUTO", "R0", `${r.case.category} · ${r.case.status}`, { action: "create_merchant_complaint" });
        return { status: r.status, reference: r.case.ref, caseStatus: r.case.status, nextAction: r.case.nextAction, expectedBy: r.case.expectedBy ? `${when(r.case.expectedBy)} (estimate from configured policy)` : undefined, verification: r.verification?.result, message: r.status === "DUPLICATE" ? r.message : undefined, instructionForMyraa: `Read out the reference ${r.case.ref} clearly (spell the digits). Tell them what was checked, what happens next, and that they'll be notified in the app and by SMS on every verified update. Do NOT promise the money by a date.` };
      }
      return { status: r.status, message: (r as any).message, verification: (r as any).verification?.result };
    }

    case "lookupTransaction": {
      const c = customerOf(ctx);
      if (!c) return { error: "Customer not verified yet. Call verifyCustomer first." };
      const mine = db.transactions.filter((t) => t.payerCustomerId === c.id);
      let found: Transaction[] = [];
      if (args.utr) found = mine.filter((t) => utrNorm(t.utr) === utrNorm(args.utr));
      if (!found.length && args.amount) found = mine.filter((t) => Math.abs(t.amount - Number(args.amount)) <= Math.max(5, Number(args.amount) * 0.02));
      found.forEach((t) => ctx.lookedUp.push(t.utr));
      tool(ctx, `Looked up transaction ${args.utr || inr(Number(args.amount) || 0)}`, "INFO", "R0", found.length ? `${found.length} match · ${found[0].senderStatus}` : "no match");
      if (!found.length) return { matches: [], instructionForMyraa: "Nothing matched. Ask for the UTR from the payment screen or bank SMS, or ask them to upload the screenshot. If still unmatched, escalate (low confidence)." };
      const views = found.map((t) => {
        const info = classifyCustomerTxn(t);
        const openCase = db.cases.find((k) => k.utr === t.utr && isOpen(k));
        return { ...info, txnId: t.id, failureCode: t.failureCode, payee: t.payeeName, time: when(t.timestamp), openComplaint: openCase?.ref,
          guidance: {
            PENDING: "Payment still processing. Do NOT initiate or promise any refund. Tell them not to pay again until it's confirmed. Offer a tracked complaint (createCustomerComplaint) so they're notified on change.",
            FAILED_NO_DEBIT: "No debit is recorded, so there is nothing to refund. They can retry safely. No complaint needed.",
            FAILED_DEBIT_REVERSAL_EXISTS: "The bank has already started a reversal — read its ref and status. Do NOT start another refund. Offer a tracked complaint so they're notified when credit is confirmed. Quote only the configured estimate.",
            FAILED_DEBIT_NO_REVERSAL: "Failed with debit, no reversal recorded yet. You cannot initiate a refund. Register a tracked complaint (createCustomerComplaint); if it is overdue the backend escalates it and a human may approve a manual reversal request.",
            REVERSAL_CREDIT_CONFIRMED: "The bank has confirmed the money was credited back. Tell them to check their bank statement.",
            SUCCESS: "The payment succeeded per available records. No refund applies.",
          }[info.class] };
      });
      return { matches: views };
    }

    case "getReversalStatus": {
      const c = customerOf(ctx);
      if (!c) return { error: "Customer not verified yet." };
      const t = lookupByUtr(args.utr);
      if (!t || t.payerCustomerId !== c.id) return { error: "Transaction not found on this account." };
      ctx.lookedUp.push(t.utr);
      const info = classifyCustomerTxn(t);
      tool(ctx, `Checked reversal status for ${t.utr}`, "INFO", "R0", info.reversal ? `${info.reversal.ref} ${info.reversal.status}` : "no reversal recorded");
      return { class: info.class, reversal: info.reversal, expectedTimeline: info.expectedTimeline, overdue: info.overdue, note: "Myraa does not initiate reversals; this is the bank's record." };
    }

    case "createCustomerComplaint": {
      const c = customerOf(ctx);
      if (!c) return { error: "Customer not verified yet." };
      const r = createCustomerComplaint(c.id, { utr: args.utr, notes: args.notes, evidenceIds: ctx.evidenceIds }, by(ctx));
      recordDecision(ctx, "create_customer_complaint", { tier: "AUTO", rule: "R0", reason: "Complaint creation is GREEN" });
      if (r.status === "CREATED" || r.status === "DUPLICATE") {
        linkCase(ctx, r.case.ref);
        tool(ctx, `📁 Customer complaint ${r.status === "DUPLICATE" ? "already open" : "registered"}: ${r.case.ref}`, "AUTO", "R0", `${r.case.category} · ${r.case.status}`, { action: "create_customer_complaint" });
        const v = caseView(r.case);
        return { status: r.status, reference: r.case.ref, caseStatus: r.case.status, reversal: v.reversal, expectedBy: r.case.expectedBy ? `${when(r.case.expectedBy)} (estimate from configured policy — not a guarantee)` : "no fixed timeline configured; we monitor and follow up", escalated: r.case.status === "ESCALATED",
          instructionForMyraa: `Give the reference ${r.case.ref}. Explain what was checked and what happens next. Say they will be notified when the bank confirms a change. Never say the money is returned until a [SYSTEM]/tool result confirms REVERSAL_CREDIT_CONFIRMED.` };
      }
      return { status: r.status, message: (r as any).message };
    }

    case "getComplaintStatus": {
      if (!ctx.merchantId && !ctx.customerId) return { error: "Identify the user first." };
      const mine = db.cases.filter((k) => (ctx.merchantId && k.merchantId === ctx.merchantId) || (ctx.customerId && k.customerId === ctx.customerId));
      if (args.ref) {
        const c = mine.find((k) => k.ref.toUpperCase() === String(args.ref).toUpperCase().replace(/\s+/g, ""));
        if (!c) return { error: "No complaint with that reference on this account." };
        linkCase(ctx, c.ref);
        tool(ctx, `Checked complaint ${c.ref}`, "INFO", "R0", c.status);
        return caseBrief(caseView(c));
      }
      tool(ctx, `Listed ${mine.length} complaint(s)`, "INFO", "R0");
      return { complaints: mine.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6).map((c) => caseBrief(caseView(c))) };
    }

    case "addCaseEvidence": {
      const c = findCase(String(args.ref || "").toUpperCase());
      if (!c || (c.merchantId !== ctx.merchantId && c.customerId !== ctx.customerId)) return { error: "Complaint not found on this account." };
      addNote(c, by(ctx).name || "user", String(args.note || "").slice(0, 500));
      linkCase(ctx, c.ref);
      tool(ctx, `Added information to ${c.ref}`, "AUTO", "R0");
      return { status: "ADDED", ref: c.ref };
    }

    case "scheduleCaseFollowup": {
      const c = findCase(String(args.ref || "").toUpperCase());
      if (!c || (c.merchantId !== ctx.merchantId && c.customerId !== ctx.customerId)) return { error: "Complaint not found on this account." };
      const mins = Math.max(5, Math.min(24 * 60, Number(args.minutes) || 60));
      const at = new Date(Date.now() + mins * 60_000).toISOString();
      const mon = db.monitors.find((m) => m.caseId === c.id && m.active);
      if (mon && new Date(mon.nextCheckAt).getTime() > Date.parse(at)) mon.nextCheckAt = at;
      addEvent(c, "FOLLOWUP_SCHEDULED", `Follow-up check scheduled for ${when(at)}`, "myraa");
      tool(ctx, `Scheduled follow-up on ${c.ref} in ${mins} min`, "AUTO", "R0");
      return { status: "SCHEDULED", at: when(at) };
    }

    case "requestHumanApproval": {
      const amount = Number(args.amount) || 0;
      const map: Record<string, string> = { CASHBACK_CREDIT: "creditCashback", CASHBACK_EXCEPTION: "cashbackException", GOODWILL_CREDIT: "goodwillCredit", BANK_DISPUTE: "raiseBankDispute", MANUAL_REVERSAL_REQUEST: "manualReversalRequest" };
      const action = map[args.action] || "cashbackException";
      const t = args.utr ? lookupByUtr(args.utr) : undefined;
      let offerValid = false;
      if (action === "creditCashback") offerValid = !!(t?.cashback && !t.cashback.credited && t.payerCustomerId === ctx.customerId);
      if (action === "manualReversalRequest") {
        if (!t || !(t.senderStatus === "FAILED" && t.debited)) return { status: "NOT_APPLICABLE", reason: "A manual reversal request only applies to a failed transaction where the payer was debited." };
        if (reversalFor(t.id)) return { status: "NOT_APPLICABLE", reason: "The bank has already initiated a reversal; track it instead (getReversalStatus). No second refund." };
      }
      const d = decide(action, { amount, offerValid, vip: customerOf(ctx)?.tier === "VIP" });
      recordDecision(ctx, `request_human_approval:${args.action}`, d);
      if (d.tier === "ESCALATE") { autoEscalate(ctx, d.rule, d.reason, "P2"); return { status: "ESCALATED" }; }
      const who = customerOf(ctx)?.name || merchantOf(ctx)?.businessName || "user";
      const label: Record<string, string> = { creditCashback: "Cashback credit", cashbackException: "Cashback exception", goodwillCredit: "Goodwill credit", raiseBankDispute: "Bank dispute filing", manualReversalRequest: "Manual reversal request" };
      return holdForApproval(ctx, action, { utr: t?.utr, amount, reason: args.reason, ref: args.ref }, amount, { rule: d.rule, reason: `${d.reason}: ${args.reason}` }, `${label[action]} ${inr(amount)} for ${who}${t ? ` (UTR ${t.utr})` : ""}`);
    }

    case "checkCashbackEligibility": {
      const c = customerOf(ctx);
      if (!c) return { error: "Customer not verified yet." };
      const t = lookupByUtr(args.utr);
      if (!t || t.payerCustomerId !== c.id) return { error: "Transaction not found." };
      const offer = db.offers.find((o) => o.category === t.type);
      let result: any;
      if (t.cashback && !t.cashback.credited) result = { eligible: true, offer: t.cashback.offerCode, amount: t.cashback.amount, credited: false, next: "Eligible but not credited. Crediting is a financial adjustment: use requestHumanApproval CASHBACK_CREDIT." };
      else if (t.cashback?.credited) result = { eligible: true, credited: true };
      else if (offer && t.amount < offer.minAmount) result = { eligible: false, offerCode: offer.code, reason: `Offer ${offer.code} needs a minimum of ${inr(offer.minAmount)}; this transaction was ${inr(t.amount)}.`, ifCustomerDisputes: "Use requestHumanApproval CASHBACK_EXCEPTION." };
      else if (t.senderStatus !== "SUCCESS") result = { eligible: false, reason: "Cashback only applies to successful transactions." };
      else result = { eligible: false, reason: "No active offer applied to this transaction." };
      tool(ctx, `Checked cashback for ${t.utr}`, "INFO", "R3", result.eligible ? "eligible" : result.reason);
      return result;
    }

    case "checkKycStatus": {
      const c = customerOf(ctx);
      if (!c) return { error: "Customer not verified yet." };
      tool(ctx, `Checked KYC: ${c.kyc.status}`, "INFO", "R8", c.kyc.reason);
      return c.kyc;
    }

    case "freezeAccount": {
      const c = customerOf(ctx);
      if (!c) return { error: "Customer not verified yet." };
      const d = decide("freezeAccount", {});
      recordDecision(ctx, "freezeAccount", d);
      if (c.frozen) return { status: "ALREADY_FROZEN" };
      c.frozen = true;
      tool(ctx, `🔒 Wallet FROZEN for ${c.name}`, "AUTO", d.rule, args.reason, { action: "freezeAccount", reason: args.reason, approver: "policy-engine" });
      const suspicious = db.transactions.filter((t) => t.payerCustomerId === c.id && Date.now() - new Date(t.timestamp).getTime() < 48 * 3600_000 && t.payeeVpa.includes("quickloan"));
      const fc = createSupportCase("FRAUD_REPORT", { customerId: c.id }, "Suspected fraud / unknown transaction", `${c.name} reports unknown debit(s): ${suspicious.map((t) => `${inr(t.amount)} to ${t.payeeName} (${t.senderStatus})`).join("; ") || "details on call"}. Wallet frozen at ${hhmm()}.`, by(ctx), suspicious[0]?.utr);
      linkCase(ctx, fc.case.ref);
      autoEscalate(ctx, "R5", `Suspected fraud — wallet frozen at ${hhmm()} (case ${fc.case.ref})`, "P1", { silentToModel: true });
      return {
        status: "FROZEN_AND_ESCALATED", fraudCaseRef: fc.case.ref,
        pendingOutgoing: suspicious.filter((t) => t.senderStatus === "PENDING").map((t) => ({ utr: t.utr, amount: t.amount })),
        instructionForMyraa: `Reassure the customer: wallet frozen (only a specialist can unfreeze), fraud case ${fc.case.ref} opened, a fraud specialist (P1) is joining. Tell them never to share OTP/PIN, to report at 1930 or cybercrime.gov.in. Do NOT promise the money back.`,
      };
    }

    case "runSoundboxDiagnostics": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet." };
      const sb = m.soundbox;
      const diag = sb.status === "OFFLINE"
        ? { reachable: false, battery: sb.battery, network: sb.network, diagnosis: `Device unreachable for ${((Date.now() - new Date(sb.lastSeen).getTime()) / 3600_000).toFixed(0)}h. Battery critically low (${sb.battery}%) and no SIM network.`,
            fixSteps: ["Charge for 30 minutes with the original adapter", "Long-press power for 5 seconds", "Check the SIM tray is fully inserted", "If the network light stays red after charging, book a technician or request a replacement"] }
        : { reachable: true, battery: sb.battery, network: sb.network, diagnosis: "Device healthy and announcing payments.", fixSteps: [] };
      tool(ctx, `Ran Soundbox diagnostics ${sb.deviceId}`, "INFO", "R8", diag.diagnosis + (args.visualObservation ? ` · Camera: ${args.visualObservation}` : ""));
      return diag;
    }

    case "checkQrStatus": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet." };
      tool(ctx, `Checked QR status: ${m.qr.status}`, "INFO", "R8", m.qr.reason);
      return { vpa: m.vpa, ...m.qr };
    }

    case "bookTechnician":
    case "requestDeviceReplacement": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet." };
      const replacement = name === "requestDeviceReplacement";
      const id = uid(replacement ? "RPL" : "TECH");
      db.technicianBookings.push({ id, merchantId: m.id, slot: replacement ? "next dispatch" : args.slot, issue: replacement ? args.reason : args.issue, createdAt: new Date().toISOString(), kind: replacement ? "REPLACEMENT" : "VISIT" });
      const sc = createSupportCase("MERCHANT_SUPPORT", { merchantId: m.id }, replacement ? "Device replacement" : "Technician visit", `${replacement ? "Replacement" : "Technician visit"} ${id} for ${m.soundbox.deviceId}: ${replacement ? args.reason : `${args.issue} · ${args.slot}`}`, by(ctx));
      linkCase(ctx, sc.case.ref);
      tool(ctx, `${replacement ? "Device replacement requested" : "Technician booked"} ${id} (field team executes)`, "AUTO", "R8", m.businessName, { action: name, approver: "policy-engine" });
      return { status: replacement ? "REPLACEMENT_REQUESTED" : "BOOKED", requestId: id, caseRef: sc.case.ref, slot: replacement ? undefined : args.slot };
    }

    case "getGrowthInsights": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet." };
      const v = m.monthlyVolume;
      const growthPct = Math.round(((v[v.length - 1].amount - v[0].amount) / v[0].amount) * 100);
      const credits = db.merchantCredits.filter((c) => c.merchantId === m.id);
      const byPayer = new Map<string, number>();
      for (const c of credits) byPayer.set(c.payerVpa, (byPayer.get(c.payerVpa) || 0) + 1);
      const repeatPct = byPayer.size ? Math.round(([...byPayer.values()].filter((n) => n > 1).length / byPayer.size) * 100) : 0;
      const avgBill = credits.length ? Math.round(credits.reduce((a, c) => a + c.amount, 0) / credits.length) : 0;
      const hours = new Map<number, number>();
      for (const c of credits) { const h = new Date(c.creditedAt).getHours(); hours.set(h, (hours.get(h) || 0) + 1); }
      const peak = [...hours.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      const opportunities: { product: string; why: string; nextStep: string }[] = [];
      if (m.loanEligibility.eligible) opportunities.push({ product: "BUSINESS_LOAN", why: `Collections grew ${growthPct}% (${v[0].month}→${v[v.length - 1].month}); pre-approved up to ${inr(m.loanEligibility.maxAmount)} at ${m.loanEligibility.rate} for ${m.loanEligibility.tenureMonths} months — e.g. to stock up before peak season.`, nextStep: "If interested, log a lead; a human relationship manager confirms terms. Myraa never sanctions a loan." });
      if (m.soundbox.status === "OFFLINE") opportunities.push({ product: "SOUNDBOX_FIX", why: `Soundbox ${m.soundbox.deviceId} is offline (battery ${m.soundbox.battery}%) — without the voice confirmation, more "maine pay kar diya" disputes happen at the counter.`, nextStep: "Run diagnostics / book a technician." });
      if (avgBill >= 1500) opportunities.push({ product: "CARD_MACHINE", why: `Average bill is ${inr(avgBill)} — a card machine lets customers pay bigger bills by card / EMI.`, nextStep: "Log a lead if interested." });
      opportunities.push({ product: "REPEAT_CUSTOMER_OFFER", why: `${repeatPct}% of paying customers came back more than once${peak !== undefined ? `; busiest around ${peak}:00` : ""} — a small loyalty cashback in quiet hours can lift footfall.`, nextStep: "Suggestion only — the merchant decides; no money moves." });
      tool(ctx, `📈 Growth insights for ${m.businessName}: +${growthPct}% in 3 months, ${opportunities.length} opportunities`, "INFO", "R8", opportunities.map((o) => o.product).join(", "));
      return {
        merchant: m.businessName, dataSource: "merchant's own ledger + profile (DEMO DATA)",
        collections: v, growthPct, paymentsAnalysed: credits.length, repeatCustomerPct: repeatPct, averageBill: avgBill, busiestHour: peak ?? null,
        opportunities,
        rule: "Present 2–3 opportunities briefly with the numbers; ask which interests them; only call createSalesLead if they say yes. Never promise approval.",
      };
    }

    case "createSalesLead": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet." };
      const amount = Number(args.amount) || 0;
      const within = args.product !== "BUSINESS_LOAN" || amount <= m.loanEligibility.maxAmount;
      const d = decide("createSalesLead", { withinEligibility: within, confidence: args.confidence });
      recordDecision(ctx, "createSalesLead", d, args.confidence);
      if (d.tier === "ESCALATE") { autoEscalate(ctx, d.rule, d.reason, "P3"); return { status: "ESCALATED" }; }
      if (d.tier === "APPROVAL") return holdForApproval(ctx, "createSalesLead", args, amount, d, `${args.product} ${inr(amount)} for ${m.businessName} (pre-approved only ${inr(m.loanEligibility.maxAmount)})`, { allowCounter: true });
      return doLead(ctx, m, args, "policy-engine");
    }

    case "escalateToHuman": {
      const ticket = ensureTicket(ctx.sessionId);
      if (args.ref) linkCase(ctx, String(args.ref).toUpperCase());
      const existing = ops.escalations.find((e) => e.sessionId === ctx.sessionId && e.status !== "CLOSED");
      if (existing) {
        existing.summary = args.summary || existing.summary;
        existing.suggestedResolution = `${existing.suggestedResolution}${args.suggestedResolution ? ` · Myraa: ${args.suggestedResolution}` : ""}`;
        existing.timeline = [...(existing.timeline || []), { at: new Date().toISOString(), text: `Myraa added handoff notes: ${args.reason}` }];
        pushSnapshot();
        return { status: "ESCALATED", escalationId: existing.id };
      }
      if (ticket.status !== "RESOLVED") ticket.status = "ESCALATED";
      ticket.sentiment = args.sentiment;
      const esc: Escalation = {
        id: uid("ESC"), sessionId: ctx.sessionId, ticketId: ticket.id,
        priority: args.priority || "P2", reason: args.reason, summary: `${args.summary}${ctx.caseRefs.length ? ` Complaint(s): ${ctx.caseRefs.join(", ")}.` : ""}`, sentiment: args.sentiment,
        attempted: ticket.actions.slice(-8), suggestedResolution: args.suggestedResolution,
        customerName: customerOf(ctx)?.name || merchantOf(ctx)?.businessName,
        status: "WAITING", createdAt: new Date().toISOString(), trigger: "MODEL",
        timeline: [{ at: new Date().toISOString(), text: "Escalated by Myraa" }],
      };
      ops.escalations.unshift(esc);
      for (const ref of ctx.caseRefs) { const c = findCase(ref); if (c && isOpen(c)) escalateCase(c, `Escalated from conversation: ${args.reason}`, "myraa", esc.priority, { notifyTrigger: "ESCALATED" }); }
      logEvent({ kind: "escalation", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "ESCALATE", rule: "R18", action: "escalateToHuman", reason: args.reason, title: `🚨 ${esc.priority} escalation: ${args.reason}`, detail: args.summary });
      return { status: "ESCALATED", escalationId: esc.id, instructionForMyraa: "Tell the user a specialist has the full details and is joining shortly, so they won't need to repeat anything." };
    }

    case "resolveTicket": {
      const ticket = ensureTicket(ctx.sessionId);
      if (ticket.fraud || ticket.status === "ESCALATED" || ticket.status === "HUMAN_HANDLING") {
        logEvent({ kind: "guardrail", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "BLOCKED", rule: "R25", action: "resolveTicket", title: "Blocked: Myraa tried to close an escalated/fraud conversation", detail: "Human-only action" });
        return { status: "BLOCKED_BY_POLICY", reason: "Escalated and fraud conversations are closed by a human specialist.", instructionForMyraa: "Do not close it. Tell the user the specialist will close it with them." };
      }
      // V1: a pending / failed-debit payment discussed here must have a tracking case.
      const untracked = [...new Set(ctx.lookedUp)].map((u) => lookupByUtr(u)).filter((t): t is Transaction => !!t && (t.senderStatus === "PENDING" || (t.senderStatus === "FAILED" && t.debited && reversalFor(t.id)?.status !== "CREDIT_CONFIRMED")))
        .filter((t) => !db.cases.some((k) => k.utr === t.utr && isOpen(k)));
      if (untracked.length) {
        logEvent({ kind: "guardrail", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "BLOCKED", rule: "V1", action: "resolveTicket", title: "Case ownership: wrap-up blocked", detail: `${untracked.length} unresolved payment(s) discussed without a tracking case` });
        return { status: "NOT_CLOSED", untrackedPayments: untracked.map((t) => ({ utr: t.utr, amount: t.amount, status: t.senderStatus })), instructionForMyraa: "Case ownership: before ending, register a tracked complaint for this payment (createCustomerComplaint or createMerchantComplaint) and give the reference. Then wrap up." };
      }
      const pending = ops.approvals.some((a) => a.ticketId === ticket.id && a.status === "PENDING");
      ticket.status = pending ? "AWAITING_APPROVAL" : "RESOLVED";
      if (!pending) {
        ticket.resolvedBy = ops.approvals.some((a) => a.ticketId === ticket.id && a.status === "APPROVED") ? "AI+HUMAN_APPROVAL" : "AI";
        ticket.resolvedAt = new Date().toISOString();
      }
      ticket.outcome = args.outcome; ticket.summary = args.summary; ticket.sentiment = args.sentiment;
      logEvent({ kind: "tool", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "AUTO", action: "resolveTicket", title: `✅ Conversation wrapped: ${args.outcome}`, detail: `${args.summary}${ctx.caseRefs.length ? ` · Open complaint(s) continue: ${ctx.caseRefs.join(", ")}` : ""}` });
      return { status: pending ? "WRAPPED_APPROVAL_PENDING" : "WRAPPED", openComplaintsContinue: ctx.caseRefs };
    }
  }
  return { error: `Unknown tool ${name}` };
}

// ---- action implementations (approval flow) ---------------------------------
function notify(to: string, channel: "SMS" | "WHATSAPP", message: string, proactive: boolean, recipient?: { kind: "merchant" | "customer"; id: string }) {
  db.notifications.push({ id: uid("MSG"), to, channel, recipient, message, sentAt: new Date().toISOString(), proactive, delivery: "SIMULATED" });
  logEvent({ kind: proactive ? "proactive" : "notification", tier: "AUTO", title: `${channel === "WHATSAPP" ? "💬" : "📩"} ${channel} → xxxxxx${to.slice(-4)} (simulated)`, detail: message });
}

async function fileWithBank(ctx: SessionCtx, t: Transaction, type: "DEBIT_NO_CREDIT" | "DUPLICATE" | "FRAUD", remarks: string, approverRef: string) {
  const ev = (msg: string) => logEvent({ kind: "tool", sessionId: ctx.sessionId, tier: "AUTO", title: `🖥️ Bank portal: ${msg}`, data: { portal: true } });
  sendToSession(ctx.sessionId, { type: "portal", state: "start" });
  const res = await fileDisputeOnPortal(ctx.baseUrl, { utr: t.utr, type, remarks, approverRef }, ev);
  sendToSession(ctx.sessionId, { type: "portal", state: "end", ref: res.ref });
  return res;
}

function doLead(ctx: SessionCtx, m: Merchant, args: any, approver: string) {
  const lead = { id: uid("LEAD"), merchantId: m.id, businessName: m.businessName, product: args.product, amount: Number(args.amount) || 0, interest: args.interest, notes: args.notes, createdAt: new Date().toISOString() };
  db.leads.push(lead);
  const ticket = ensureTicket(ctx.sessionId, ctx.mode === "outbound" ? "outbound" : "voice"); ticket.impact.pipeline += lead.amount;
  tool(ctx, `🎯 ${lead.interest} lead: ${lead.product} ${inr(lead.amount)} → sales rep`, "AUTO", approver === "policy-engine" ? "R9" : "R10", `${m.businessName} · ${args.notes}`, { action: "createSalesLead", approver });
  return { status: "LEAD_CREATED", leadId: lead.id, nextStep: "A relationship manager will call within 24h. Myraa does not sanction loans." };
}

export const sessionCtxs = new Map<string, SessionCtx>();

/** Decisions come only from the authenticated console (R26). First click wins. */
export async function decideApproval(id: string, approve: boolean, byName: string, note?: string, counterAmount?: number) {
  const a = ops.approvals.find((x) => x.id === id);
  if (!a) return { error: "NOT_FOUND" };
  if (a.status !== "PENDING") return { error: "ALREADY_HANDLED", by: a.decidedBy, status: a.status };
  a.status = approve ? "APPROVED" : "REJECTED";
  a.decidedAt = new Date().toISOString(); a.decidedBy = byName; a.note = note;
  if (counterAmount && a.allowCounter) a.counterAmount = counterAmount;
  clearTimeout(approvalTimers.get(id)); approvalTimers.delete(id);
  const ticket = db.tickets.find((t) => t.id === a.ticketId);
  if (ticket && ticket.status === "AWAITING_APPROVAL" && !ops.approvals.some((x) => x.ticketId === ticket.id && x.status === "PENDING")) ticket.status = "OPEN";
  logEvent({ kind: "approval", sessionId: a.sessionId, ticketId: a.ticketId, tier: "APPROVAL", rule: a.rule, action: a.action, reason: a.reason, approver: byName, title: `${approve ? (a.counterAmount ? "↔️ Counter-offer" : "✅ Approved") : "❌ Rejected"} by ${byName}: ${a.context}`, detail: [note, a.counterAmount ? `Counter: ${inr(a.counterAmount)}` : ""].filter(Boolean).join(" · ") });

  const live = sessionCtxs.get(a.sessionId);
  const ctx: SessionCtx = live || { sessionId: a.sessionId, mode: "inbound", role: "general", baseUrl: `http://localhost:${process.env.PORT || 3001}`, customerId: a.args?.customerId, merchantId: a.args?.merchantId, verifyFailures: 0, lookedUp: [], evidenceIds: [], caseRefs: [], inject: () => {} };
  const caseRef = a.args?.caseRef || a.args?.ref;
  const c = caseRef ? findCase(caseRef) : undefined;
  const phone = db.customers.find((x) => x.id === a.args?.customerId)?.phone || db.merchants.find((m) => m.id === a.args?.merchantId)?.phone;
  if (c) addEvent(c, approve ? "APPROVED" : "REJECTED", `${a.context} — ${approve ? "approved" : "rejected"} by ${byName}${note ? `: ${note}` : ""}`, byName);

  if (!approve) {
    ctx.inject(`[SYSTEM] ${byName} REJECTED: ${a.context}. ${note ? `Reason: ${note}. ` : ""}Explain politely and offer the next option: a callback from a specialist.`);
    if (!live && phone) notify(phone, "SMS", `Update: ${a.context} could not be approved. ${note || ""} A specialist will contact you.`, false);
    pushSnapshot();
    return { ok: true };
  }

  let result: any = {};
  try {
    if (a.action === "manualReversalRequest") {
      const t = lookupByUtr(a.args.utr)!;
      if (reversalFor(t.id)) result = { status: "NOT_NEEDED", reason: "The bank has since initiated a reversal; no second request filed." };
      else {
        const res = await fileWithBank(ctx, t, "DEBIT_NO_CREDIT", `Manual reversal request approved by ${byName}${caseRef ? ` (${caseRef})` : ""}`, `${byName.toUpperCase().replace(/\s+/g, "")}-${a.id}`);
        if (!res.ok) { result = { status: "FAILED", error: "Bank portal unavailable — specialist to file manually" }; if (c) escalateCase(c, "Bank portal unavailable for manual reversal request", "system", "P2"); }
        else {
          const rev = recordHumanApprovedReversal(t);
          db.portalDisputes.push({ ref: res.ref!, utr: t.utr, amount: t.amount, reason: "Manual reversal request", filedAt: new Date().toISOString(), filedBy: byName });
          if (c) addEvent(c, "BANK_REQUEST_FILED", `Manual reversal request filed with the bank (portal ref ${res.ref}); bank acknowledged as ${rev.ref} — awaiting credit confirmation`, byName);
          result = { status: "REQUEST_FILED_WITH_BANK", portalRef: res.ref, reversalRef: rev.ref, note: "A filed request is not a refund: money is returned only when the bank confirms the credit." };
        }
      }
    } else if (a.action === "raiseBankDispute") {
      const t = lookupByUtr(a.args.utr);
      if (!t) result = { error: "UTR not found" };
      else {
        const res = await fileWithBank(ctx, t, "DEBIT_NO_CREDIT", `Dispute approved by ${byName}${caseRef ? ` (${caseRef})` : ""}`, `${byName.toUpperCase().replace(/\s+/g, "")}-${a.id}`);
        if (res.ok) { db.portalDisputes.push({ ref: res.ref!, utr: t.utr, amount: t.amount, reason: "Bank dispute", filedAt: new Date().toISOString(), filedBy: byName }); if (c) addEvent(c, "BANK_REQUEST_FILED", `Dispute filed with the bank (ref ${res.ref})`, byName); }
        result = res.ok ? { status: "DISPUTE_FILED", portalRef: res.ref } : { status: "FAILED", error: res.error };
      }
    } else if (a.action === "createSalesLead") {
      const m = db.merchants.find((x) => x.id === a.args.merchantId)!;
      result = doLead(ctx, m, { ...a.args, amount: a.counterAmount || a.args.amount, notes: `${a.args.notes}${a.counterAmount ? ` · counter-offer ${inr(a.counterAmount)} by ${byName}` : ""}` }, byName);
    } else if (["goodwillCredit", "cashbackException", "creditCashback"].includes(a.action)) {
      const cu = db.customers.find((x) => x.id === a.args.customerId);
      const amt = Number(a.amount);
      if (cu) cu.walletBalance += amt;
      if (a.action === "creditCashback") { const t = lookupByUtr(a.args.utr); if (t?.cashback) t.cashback.credited = true; }
      if (ticket) ticket.impact.cashback += amt;
      logEvent({ kind: "tool", tier: "AUTO", rule: a.rule, action: a.action, approver: byName, title: `Credited ${inr(amt)} (${a.action}) — executed by backend after approval by ${byName}` });
      if (phone) notify(phone, "SMS", `${inr(amt)} has been credited to your wallet (approved by our team).`, false);
      result = { status: "CREDITED", amount: amt, newWalletBalance: cu?.walletBalance };
    }
  } catch (e: any) {
    result = { error: e.message };
  }
  if (live) ctx.inject(`[SYSTEM] ${byName} approved: ${a.context}. Backend result: ${JSON.stringify(result)}. Tell the user exactly this result. A request filed with the bank is NOT money returned.`);
  pushSnapshot();
  return { ok: true, result };
}

/** Human-only: unfreeze (R25). */
export function unfreezeCustomer(customerId: string, byName: string) {
  const c = db.customers.find((x) => x.id === customerId);
  if (!c) return { error: "not found" };
  c.frozen = false;
  logEvent({ kind: "tool", tier: "AUTO", rule: "R25", action: "unfreezeAccount", approver: byName, title: `🔓 ${c.name}'s wallet unfrozen by ${byName}`, detail: "Human-only action" });
  notify(c.phone, "SMS", "Your wallet has been unfrozen after review by our specialist.", false, { kind: "customer", id: c.id });
  return { ok: true };
}

// ---- proactive scan -------------------------------------------------------------
export function runProactiveScan(baseUrl: string) {
  void baseUrl;
  const out: { kind: string; target: string; action: string; callUrl?: string; blocked?: boolean; ref?: string }[] = [];
  const isDnd = (phone: string) => config.dndPhones.includes(phone);
  const sys = { kind: "myraa" as const, name: "Myraa (proactive)", channel: "SYSTEM" as const };

  // Open tracking cases for unresolved payer-side problems nobody has reported yet (GREEN: complaint creation).
  for (const t of db.transactions) {
    if (!t.payerCustomerId) continue;
    const problem = t.senderStatus === "PENDING" || (t.senderStatus === "FAILED" && t.debited && reversalFor(t.id)?.status !== "CREDIT_CONFIRMED");
    if (!problem || db.cases.some((k) => k.utr === t.utr)) continue;
    if (t.payeeVpa.includes("quickloan")) continue; // fraud-flagged flows go to humans via the customer
    const r = createCustomerComplaint(t.payerCustomerId, { utr: t.utr, notes: "Opened proactively by Myraa's monitoring before the customer complained" }, sys);
    if (r.status === "CREATED") out.push({ kind: "case", target: r.case.customerName || "", action: `Opened tracking case for ${inr(t.amount)} (${t.senderStatus.toLowerCase()}${t.debited ? ", debited" : ""}) — customer notified`, ref: r.case.ref });
  }
  checkOverdue();

  for (const m of db.merchants) {
    const v = m.monthlyVolume; const growth = ((v[v.length - 1].amount - v[0].amount) / v[0].amount) * 100;
    const wantsCall = m.soundbox.status === "OFFLINE" || (growth >= 30 && m.loanEligibility.eligible && !db.leads.some((l) => l.merchantId === m.id));
    if (wantsCall && isDnd(m.phone)) {
      logEvent({ kind: "guardrail", tier: "BLOCKED", rule: "R24", action: "outboundCall", title: `📵 Skipped ${m.businessName}: number is on DND list`, detail: "Humans own the call list and consent rules" });
      out.push({ kind: "dnd", target: m.businessName, action: "On DND list — no outbound call (R24)", blocked: true });
      continue;
    }
    if (m.soundbox.status === "OFFLINE") {
      notify(m.phone, "WHATSAPP", `Namaste ${m.ownerName.split(" ")[0]} ji, aapka Soundbox ${m.soundbox.deviceId} offline hai (battery ${m.soundbox.battery}%). Kripya 30 min charge karein. Hum aapko call kar rahe hain.`, true, { kind: "merchant", id: m.id });
      out.push({ kind: "device", target: m.businessName, action: "Soundbox offline — WhatsApp sent, call queued", callUrl: `/?mode=outbound&merchant=${m.id}&goal=soundbox` });
    }
    if (m.qr.status !== "ACTIVE") out.push({ kind: "qr", target: m.businessName, action: `QR ${m.qr.status.toLowerCase()}: ${m.qr.fix}` });
    if (m.settlement.status === "DELAYED") {
      if (m.settlement.reason?.startsWith("COMPLIANCE_HOLD")) out.push({ kind: "compliance", target: m.businessName, action: `${inr(m.settlement.pendingAmount)} held — with compliance (human)` });
      else {
        notify(m.phone, "WHATSAPP", `${m.businessName}: your settlement of ${inr(m.settlement.pendingAmount)} is delayed. Reason: ${m.settlement.reason}. Expected by ${when(m.settlement.expectedAt)}.`, true, { kind: "merchant", id: m.id });
        out.push({ kind: "settlement", target: m.businessName, action: `Informed about ${inr(m.settlement.pendingAmount)} delayed settlement` });
      }
    }
    if (growth >= 30 && m.loanEligibility.eligible && !db.leads.some((l) => l.merchantId === m.id)) {
      out.push({ kind: "sales", target: m.businessName, action: `Volume +${growth.toFixed(0)}% → pitch ${inr(m.loanEligibility.maxAmount)} loan`, callUrl: `/?mode=outbound&merchant=${m.id}&goal=loan` });
    }
  }
  pushSnapshot();
  return out;
}
