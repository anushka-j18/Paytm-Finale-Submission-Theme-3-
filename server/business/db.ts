/**
 * DEMO DATA — every person, merchant, UTR, amount and bank record in this file is synthetic.
 *
 * Data model (mirrors how the real systems are separated):
 *  - transactions      : SENDER-SIDE switch records (what the payer's app/bank reports)
 *  - merchantCredits   : MERCHANT-SIDE ledger (authorised record of money that actually reached the merchant)
 *  - reversals         : bank reversal records for failed debits (Myraa can READ these, never create them)
 *  - cases             : persistent complaints with a state machine + chronological events
 *  - evidence          : screenshots/notes attached to cases (extracted fields are UNVERIFIED input)
 *  - monitors          : persistent status-monitoring jobs (with backoff + retry limits)
 * The "payment switch" behind these records is SIMULATED (see paymentAdapter.ts).
 */

export const SEED_VERSION = "v4-sample-2026-11";

// ---------------------------------------------------------------- types
export interface Customer {
  id: string; name: string; phone: string; vpa: string; bank: string; linkedAccountLast4: string;
  language: string; walletBalance: number; tier: "REGULAR" | "VIP"; frozen: boolean; riskFlags: string[];
  kyc: { status: "VERIFIED" | "FAILED" | "PENDING"; failedDocument?: string; reason?: string; fix?: string };
}

export interface Merchant {
  id: string; businessName: string; ownerName: string; phone: string; city: string; language: string; vpa: string; settlementBank: string;
  accountLast4?: string; verified?: boolean;
  soundbox: { deviceId: string; status: "ONLINE" | "OFFLINE"; battery: number; network: "4G" | "NO_SIGNAL" | "WIFI"; lastSeen: string; firmware: string };
  qr: { status: "ACTIVE" | "INACTIVE" | "BLOCKED"; reason?: string; fix?: string };
  settlement: { status: "ON_TIME" | "DELAYED"; pendingAmount: number; expectedAt: string; reason?: string };
  monthlyVolume: { month: string; amount: number }[];
  loanEligibility: { eligible: boolean; maxAmount: number; rate: string; tenureMonths: number };
}

export type TxnType = "P2M" | "P2P" | "RECHARGE" | "BILL";
export type SenderStatus = "SUCCESS" | "PENDING" | "FAILED";
export type ReversalStatus = "INITIATED" | "PROCESSING" | "CREDIT_CONFIRMED";

export interface ScriptStep {
  afterSec: number;
  label: string;
  set: { senderStatus?: SenderStatus; debited?: boolean; reversal?: ReversalStatus; merchantCredit?: boolean };
  applied?: boolean;
}

/** Sender-side record from the (simulated) payment switch. */
export interface Transaction {
  id: string; utr: string; type: TxnType; amount: number; timestamp: string;
  payerName: string; payerCustomerId?: string; payerVpa: string; payerBank: string;
  payeeName: string; payeeVpa: string; payeeMerchantId?: string;
  senderStatus: SenderStatus; debited: boolean; failureCode?: string;
  cashback?: { offerCode: string; amount: number; credited: boolean };
  /** SIMULATION ONLY: scripted bank/switch events, relative to when monitoring starts. */
  script?: ScriptStep[];
  scriptStartedAt?: string;
  demo: true;
}

/** Merchant-side ledger entry: the authorised proof that money reached the merchant. */
export interface MerchantCredit { id: string; merchantId: string; utr: string; amount: number; payerVpa: string; creditedAt: string; settlementBatch: string; demo: true }

export interface Reversal {
  id: string; ref: string; txnId: string; utr: string; amount: number; status: ReversalStatus;
  initiatedBy: "BANK_AUTO" | "HUMAN_APPROVED"; initiatedAt: string; updatedAt: string; confirmedAt?: string; demo: true;
}

export type CaseStatus =
  | "NEW" | "INVESTIGATING" | "WAITING_FOR_BANK_INFORMATION" | "WAITING_FOR_HUMAN_REVIEW"
  | "REVERSAL_EXPECTED" | "REVERSAL_INITIATED" | "REVERSAL_PROCESSING" | "REVERSAL_CREDIT_CONFIRMED"
  | "ESCALATED" | "RESOLVED" | "CLOSED";

export type CaseKind =
  | "MERCHANT_MISSING_CREDIT" | "MERCHANT_DISCREPANCY" | "MERCHANT_PENDING_PAYMENT" | "MERCHANT_SUPPORT"
  | "CUSTOMER_FAILED_DEBIT" | "CUSTOMER_PENDING" | "CUSTOMER_SUPPORT" | "FRAUD_REPORT";

export type VerificationResult = "PAYMENT_CONFIRMED" | "MISSING_CREDIT" | "PENDING" | "FAILED" | "DISCREPANCY" | "INSUFFICIENT_INFORMATION";

export interface Verification {
  result: VerificationResult; checkedAt: string; explanation: string;
  senderSide?: { utr: string; amount: number; status: SenderStatus; debited: boolean; payer: string; payee: string; time: string };
  merchantSide?: { found: boolean; amount?: number; creditedAt?: string; settlementBatch?: string };
  claimedAmount?: number;
  checks: string[];
}

export interface Case {
  id: string; ref: string; kind: CaseKind; category: string; idempotencyKey: string;
  raisedBy: { kind: "merchant" | "customer" | "myraa" | "supervisor"; id?: string; name?: string; channel: "VOICE" | "DASHBOARD" | "SYSTEM" };
  merchantId?: string; merchantName?: string; customerId?: string; customerName?: string;
  utr?: string; txnId?: string; amount?: number; txnTime?: string;
  verification?: Verification;
  investigationSummary: string;
  status: CaseStatus;
  queue: "MERCHANT_DISPUTES" | "REVERSALS" | "CUSTOMER_SUPPORT" | "FRAUD" | "COMPLIANCE";
  assignedTo?: string;
  nextAction: string;
  expectedBy?: string;          // from the TAT policy engine (estimate, not a guarantee)
  escalateBy?: string;          // when the case becomes overdue and must be escalated
  tatPolicyKey?: string;
  escalations: { at: string; by: string; reason: string; priority: "P1" | "P2" | "P3" }[];
  notes: { at: string; by: string; text: string }[];
  evidenceIds: string[];
  resolution?: { at: string; by: string; text: string };
  reversalRef?: string;
  overdueNotified?: boolean;
  createdAt: string; updatedAt: string;
  demo: true;
}

export interface CaseEvent { id: string; caseId: string; caseRef: string; at: string; type: string; text: string; by: string; data?: any }

export interface Evidence {
  id: string; caseId?: string; owner: { kind: "merchant" | "customer" | "supervisor"; id: string };
  kind: "SCREENSHOT" | "RECEIPT" | "NOTE"; fileName?: string; mime?: string; note?: string;
  extracted?: { utr?: string; amount?: number; date?: string; time?: string; status?: string; payer?: string; payee?: string; app?: string; confidence?: string };
  extractedVerified: false;      // extracted fields are never treated as proof
  uploadedAt: string;
}

export interface Monitor {
  id: string; caseId: string; txnId: string; active: boolean;
  intervalSec: number; nextCheckAt: string; attempts: number; maxAttempts: number;
  lastSnapshot?: string; startedAt: string; lastCheckedAt?: string; stoppedReason?: string;
}

export interface Ticket {   // a support CONVERSATION (voice session) — distinct from a complaint case
  id: string; sessionId: string; channel: "voice" | "outbound";
  subject: { kind: "customer" | "merchant" | "unknown"; id?: string; name?: string };
  intent?: string;
  status: "OPEN" | "AWAITING_APPROVAL" | "ESCALATED" | "HUMAN_HANDLING" | "RESOLVED";
  resolvedBy?: "AI" | "HUMAN" | "AI+HUMAN_APPROVAL";
  startedAt: string; resolvedAt?: string; outcome?: string; summary?: string;
  sentiment?: "positive" | "neutral" | "negative" | "angry";
  actions: string[];
  impact: { refunded: number; cashback: number; pipeline: number };
  caseRefs?: string[];
  fraud?: boolean; callbackPromised?: boolean;
}

export interface SalesLead { id: string; merchantId: string; businessName: string; product: string; amount: number; interest: "HOT" | "WARM" | "COLD"; notes: string; createdAt: string }

export interface Notification {
  id: string; to: string; channel: "IN_APP" | "SMS" | "WHATSAPP" | "PUSH";
  recipient?: { kind: "merchant" | "customer"; id: string };
  title?: string; message: string; sentAt: string; proactive: boolean; caseRef?: string; trigger?: string; read?: boolean;
  delivery: "SIMULATED";        // no real SMS/WhatsApp gateway is configured in the demo
}

/** A saved Myraa conversation. Chat and voice turns share ONE history so Myraa can recall across modes. */
export interface ConversationMessage {
  id: string; role: "user" | "myraa" | "agent" | "action" | "system"; text: string; at: string;
  channel: "chat" | "voice"; tier?: string; caseRef?: string; evidenceUrl?: string; evidenceUrls?: string[]; agentName?: string;
}
export interface Conversation {
  id: string; title: string; createdAt: string; updatedAt: string;
  persona: { role: "general" | "merchant" | "customer"; accountId?: string };
  messages: ConversationMessage[];
  pinned?: boolean;
  language?: string;
}

export interface PortalDispute { ref: string; utr: string; amount: number; reason: string; filedAt: string; filedBy: string }

export interface Offer { code: string; description: string; category: TxnType; minAmount: number; cashback: number; validTill: string }

// ---------------------------------------------------------------- helpers
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
export const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

// ---------------------------------------------------------------- seed
function seed() {
  const customers: Customer[] = [
    { id: "C1001", name: "Rahul Sharma", phone: "9876543210", vpa: "rahul.s@okhdfc", bank: "HDFC Bank", linkedAccountLast4: "4821", language: "Hinglish", walletBalance: 1250, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1002", name: "Priya Nair", phone: "9123456780", vpa: "priya.nair@oksbi", bank: "SBI", linkedAccountLast4: "1190", language: "English", walletBalance: 340, tier: "REGULAR", frozen: false, riskFlags: [],
      kyc: { status: "FAILED", failedDocument: "PAN card", reason: "Name on PAN ('PRIYA N') does not match bank account name ('PRIYA NAIR')", fix: "Upload Aadhaar as secondary proof OR update PAN name; re-verification takes ~2 hours" } },
    { id: "C1003", name: "Amit Verma", phone: "9988776655", vpa: "amitv@okpnb", bank: "PNB", linkedAccountLast4: "7302", language: "Hindi", walletBalance: 80, tier: "REGULAR", frozen: false, riskFlags: ["NEW_DEVICE_LOGIN_2AM"], kyc: { status: "VERIFIED" } },
    { id: "C1004", name: "Sneha Iyer", phone: "9000012345", vpa: "sneha.iyer@okicici", bank: "ICICI Bank", linkedAccountLast4: "5566", language: "English", walletBalance: 22500, tier: "VIP", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1005", name: "Yash Sethi", phone: "9811000111", vpa: "yash.sethi@okaxis", bank: "Axis Bank", linkedAccountLast4: "3307", language: "Hinglish", walletBalance: 610, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1006", name: "Anjali Mehta", phone: "9811000222", vpa: "anjali.m@okhdfc", bank: "HDFC Bank", linkedAccountLast4: "9014", language: "Hindi", walletBalance: 95, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1007", name: "Mohit Bansal", phone: "9811000333", vpa: "mohit.b@okicici", bank: "ICICI Bank", linkedAccountLast4: "2290", language: "Hinglish", walletBalance: 420, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1008", name: "Fatima Sheikh", phone: "9811000444", vpa: "fatima.s@okkotak", bank: "Kotak Bank", linkedAccountLast4: "6612", language: "Hindi", walletBalance: 55, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1009", name: "Arjun Reddy", phone: "9811000555", vpa: "arjun.r@okbob", bank: "Bank of Baroda", linkedAccountLast4: "4477", language: "English", walletBalance: 1800, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1010", name: "Kavya Joshi", phone: "9811000666", vpa: "kavya.j@oksbi", bank: "SBI", linkedAccountLast4: "8125", language: "Hinglish", walletBalance: 270, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "CUS2001", name: "Priya Verma", phone: "9123456780", vpa: "priya.test@upi", bank: "ICICI Bank", linkedAccountLast4: "4321", language: "Hinglish", walletBalance: 1500, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
  ];

  const okQr = { status: "ACTIVE" as const };
  const merchants: Merchant[] = [
    { id: "M2001", businessName: "Sharma Kirana Store", ownerName: "Ramesh Sharma", phone: "9811122233", city: "Indore", language: "Hindi", vpa: "sharmakirana@paytm", settlementBank: "HDFC Bank",
      soundbox: { deviceId: "SB-77812", status: "OFFLINE", battery: 8, network: "NO_SIGNAL", lastSeen: hoursAgo(6), firmware: "v3.2.1" }, qr: okQr,
      settlement: { status: "ON_TIME", pendingAmount: 0, expectedAt: hoursFromNow(14) },
      monthlyVolume: [{ month: "Aug", amount: 310000 }, { month: "Sep", amount: 362000 }, { month: "Oct", amount: 441000 }],
      loanEligibility: { eligible: true, maxAmount: 200000, rate: "1.5% / month", tenureMonths: 12 } },
    { id: "M2002", businessName: "Gupta Medicals", ownerName: "Sunil Gupta", phone: "9822233344", city: "Lucknow", language: "Hindi", vpa: "guptamedicals@paytm", settlementBank: "Axis Bank",
      soundbox: { deviceId: "SB-55120", status: "ONLINE", battery: 76, network: "4G", lastSeen: hoursAgo(0.05), firmware: "v3.3.0" }, qr: okQr,
      settlement: { status: "DELAYED", pendingAmount: 48250, expectedAt: hoursFromNow(20), reason: "Settlement bank (Axis) holiday batch — auto-retry scheduled next working day 10:00 AM" },
      monthlyVolume: [{ month: "Aug", amount: 520000 }, { month: "Sep", amount: 505000 }, { month: "Oct", amount: 530000 }],
      loanEligibility: { eligible: true, maxAmount: 300000, rate: "1.4% / month", tenureMonths: 18 } },
    { id: "M2003", businessName: "Lakshmi Tiffin Centre", ownerName: "Lakshmi Reddy", phone: "9833344455", city: "Hyderabad", language: "Telugu/English", vpa: "lakshmitiffin@paytm", settlementBank: "SBI",
      soundbox: { deviceId: "SB-90311", status: "ONLINE", battery: 64, network: "WIFI", lastSeen: hoursAgo(0.1), firmware: "v3.3.0" }, qr: okQr,
      settlement: { status: "ON_TIME", pendingAmount: 0, expectedAt: hoursFromNow(14) },
      monthlyVolume: [{ month: "Aug", amount: 120000 }, { month: "Sep", amount: 139000 }, { month: "Oct", amount: 163000 }],
      loanEligibility: { eligible: true, maxAmount: 100000, rate: "1.6% / month", tenureMonths: 12 } },
    { id: "M2004", businessName: "Verma Mobile Point", ownerName: "Deepak Verma", phone: "9844455566", city: "Jaipur", language: "Hindi", vpa: "vermamobile@paytm", settlementBank: "ICICI Bank",
      soundbox: { deviceId: "SB-61007", status: "ONLINE", battery: 91, network: "4G", lastSeen: hoursAgo(0.02), firmware: "v3.3.0" }, qr: okQr,
      settlement: { status: "DELAYED", pendingAmount: 126400, expectedAt: hoursFromNow(72), reason: "COMPLIANCE_HOLD: KYC re-verification required (GST certificate mismatch) — held by compliance team" },
      monthlyVolume: [{ month: "Aug", amount: 610000 }, { month: "Sep", amount: 640000 }, { month: "Oct", amount: 655000 }],
      loanEligibility: { eligible: false, maxAmount: 0, rate: "-", tenureMonths: 0 } },
    { id: "M2005", businessName: "Kapoor Electronics", ownerName: "Neeraj Kapoor", phone: "9855566677", city: "Delhi", language: "Hinglish", vpa: "kapoorelec@paytm", settlementBank: "Kotak Bank",
      soundbox: { deviceId: "SB-44090", status: "ONLINE", battery: 55, network: "4G", lastSeen: hoursAgo(0.03), firmware: "v3.3.0" },
      qr: { status: "INACTIVE", reason: "QR deactivated after 90 days without a transaction on the old sticker", fix: "Reactivate from merchant app → Payments → QR settings, or request a new QR standee" },
      settlement: { status: "ON_TIME", pendingAmount: 0, expectedAt: hoursFromNow(14) },
      monthlyVolume: [{ month: "Aug", amount: 880000 }, { month: "Sep", amount: 910000 }, { month: "Oct", amount: 960000 }],
      loanEligibility: { eligible: true, maxAmount: 500000, rate: "1.3% / month", tenureMonths: 24 } },
    { id: "MER1001", businessName: "Sharma General Store", ownerName: "Rahul Sharma", phone: "9876543210", city: "Bhopal", language: "Hinglish", vpa: "sharma.store@paytm", settlementBank: "HDFC Bank",
      accountLast4: "5678", verified: true,
      soundbox: { deviceId: "SB-10001", status: "ONLINE", battery: 88, network: "4G", lastSeen: hoursAgo(0.05), firmware: "v3.3.0" }, qr: okQr,
      settlement: { status: "ON_TIME", pendingAmount: 2500, expectedAt: hoursFromNow(14) },
      monthlyVolume: [{ month: "Aug", amount: 240000 }, { month: "Sep", amount: 275000 }, { month: "Oct", amount: 320000 }],
      loanEligibility: { eligible: true, maxAmount: 250000, rate: "1.4% / month", tenureMonths: 12 } },
  ];

  const C = (id: string) => customers.find((c) => c.id === id)!;
  const M = (id: string) => merchants.find((m) => m.id === id)!;
  let n = 0;
  const txn = (p: Partial<Transaction> & { utr: string; amount: number; type: TxnType; ageH: number; payer: string; payeeM?: string; payeeName?: string; payeeVpa?: string }): Transaction => {
    const payer = C(p.payer);
    const m = p.payeeM ? M(p.payeeM) : undefined;
    const { ageH, payer: _p, payeeM: _m, ...rest } = p as any;
    return {
      id: `TXN${String(++n).padStart(4, "0")}`, timestamp: hoursAgo(ageH),
      payerName: payer.name, payerCustomerId: payer.id, payerVpa: payer.vpa, payerBank: payer.bank,
      payeeName: m?.businessName || p.payeeName || "Unknown", payeeVpa: m?.vpa || p.payeeVpa || "unknown@upi", payeeMerchantId: m?.id,
      senderStatus: "SUCCESS", debited: true, demo: true,
      ...rest,
    };
  };

  const transactions: Transaction[] = [
    // ---- SCENARIO 1 (hero): ₹2,000 sender SUCCESS, NO merchant-side credit → merchant complaint
    txn({ utr: "509812345601", amount: 2000, type: "P2M", ageH: 5, payer: "C1006", payeeM: "M2001" }),
    // ---- SCENARIO 2: ₹100 from Yash Sethi, confirmed on BOTH sides
    txn({ utr: "509812345602", amount: 100, type: "P2M", ageH: 3, payer: "C1005", payeeM: "M2001" }),
    // ---- SCENARIO 3: ₹500 PENDING (no refund allowed). Simulated switch later fails it + bank auto-reversal.
    txn({ utr: "509812345603", amount: 500, type: "P2M", ageH: 0.6, payer: "C1007", payeeM: "M2002", senderStatus: "PENDING", debited: true,
      script: [
        { afterSec: 60, label: "Switch: transaction FAILED (payer was debited)", set: { senderStatus: "FAILED", debited: true } },
        { afterSec: 75, label: "Bank: automatic reversal INITIATED", set: { reversal: "INITIATED" } },
        { afterSec: 110, label: "Bank: reversal PROCESSING", set: { reversal: "PROCESSING" } },
        { afterSec: 170, label: "Bank: reversal CREDIT CONFIRMED", set: { reversal: "CREDIT_CONFIRMED" } },
      ] }),
    // ---- DEMO B: ₹2,000 PENDING for Rahul. Simulated switch later completes it successfully.
    txn({ utr: "412345678901", amount: 2000, type: "P2M", ageH: 0.4, payer: "C1001", payeeName: "Sharma General Store", payeeVpa: "sharmageneral@ybl", senderStatus: "PENDING", debited: true,
      script: [{ afterSec: 75, label: "Switch: transaction SUCCESS — beneficiary credited", set: { senderStatus: "SUCCESS" } }] }),
    // ---- SCENARIO 4 / DEMO C: ₹1,000 bill FAILED with debit; bank reversal exists (INITIATED) → tracked to credit
    txn({ utr: "512300004444", amount: 1000, type: "BILL", ageH: 3, payer: "C1002", payeeName: "BESCOM Electricity", payeeVpa: "bescom@billdesk", senderStatus: "FAILED", debited: true, failureCode: "U30 biller timeout",
      script: [
        { afterSec: 45, label: "Bank: reversal PROCESSING", set: { reversal: "PROCESSING" } },
        { afterSec: 110, label: "Bank: reversal CREDIT CONFIRMED", set: { reversal: "CREDIT_CONFIRMED" } },
      ] }),
    // ---- SCENARIO 5: reversal INITIATED long ago, never credited → overdue → escalated (no success notification)
    txn({ utr: "612300005005", amount: 750, type: "RECHARGE", ageH: 30, payer: "C1008", payeeName: "Jio Prepaid Recharge", payeeVpa: "jio@billdesk", senderStatus: "FAILED", debited: true, failureCode: "U28 operator timeout" }),
    // ---- SCENARIO 6: reversal PROCESSING → simulated bank confirms credit shortly after start → auto notification
    txn({ utr: "612300006006", amount: 1200, type: "P2M", ageH: 20, payer: "C1009", payeeM: "M2003", senderStatus: "FAILED", debited: true, failureCode: "U30 beneficiary bank timeout",
      script: [{ afterSec: 40, label: "Bank: reversal CREDIT CONFIRMED", set: { reversal: "CREDIT_CONFIRMED" } }] }),
    // ---- SCENARIO 7: discrepancy — sender says ₹5,000, merchant ledger shows ₹500 → supervisor escalation
    txn({ utr: "612300007007", amount: 5000, type: "P2M", ageH: 26, payer: "C1010", payeeM: "M2005" }),
    // ---- Failed WITHOUT debit → no refund, nothing to reverse
    txn({ utr: "612300008008", amount: 300, type: "RECHARGE", ageH: 2, payer: "C1010", payeeName: "Airtel Prepaid Recharge", payeeVpa: "airtel@billdesk", senderStatus: "FAILED", debited: false, failureCode: "U16 risk threshold — not debited" }),
    // ---- Failed with debit, NO automatic reversal, past deadline → escalate; only a human can approve a manual reversal request
    txn({ utr: "412399887766", amount: 15000, type: "P2M", ageH: 30, payer: "C1001", payeeName: "Croma Electronics", payeeVpa: "croma@icici", senderStatus: "FAILED", debited: true, failureCode: "U28 credit not received" }),
    // ---- cashback cases
    txn({ utr: "412300001111", amount: 649, type: "RECHARGE", ageH: 26, payer: "C1001", payeeName: "Jio Prepaid Recharge", payeeVpa: "jio@billdesk", cashback: { offerCode: "RECHARGE50", amount: 50, credited: false } }),
    txn({ utr: "512300005555", amount: 199, type: "RECHARGE", ageH: 30, payer: "C1002", payeeName: "Airtel Prepaid Recharge", payeeVpa: "airtel@billdesk" }),
    // ---- fraud path
    txn({ utr: "612300007777", amount: 9999, type: "P2P", ageH: 1.5, payer: "C1003", payeeName: "QuickLoan Services Pvt", payeeVpa: "quickloan99@ybl" }),
    txn({ utr: "612300008888", amount: 4999, type: "P2P", ageH: 1.2, payer: "C1003", payeeName: "QuickLoan Services Pvt", payeeVpa: "quickloan99@ybl", senderStatus: "PENDING" }),
    // ---- VIP
    txn({ utr: "712300009999", amount: 3400, type: "P2M", ageH: 48, payer: "C1004", payeeName: "Taj Hotels", payeeVpa: "tajhotels@hdfc" }),
    // ---- historic resolved case (Gupta Medicals late credit)
    txn({ utr: "509800001234", amount: 3200, type: "P2M", ageH: 96, payer: "C1005", payeeM: "M2002" }),

    // ---- MER1001 (Sharma General Store, Bhopal) merchant sample transactions
    txn({ id: "TXN1001", utr: "UTRTEST120001", amount: 1200, type: "P2M", ageH: 25, timestamp: "2026-11-28T11:15:00+05:30", payer: "C1005", payeeM: "MER1001" }),
    txn({ id: "TXN1002", utr: "UTRTEST250001", amount: 2500, type: "P2M", ageH: 22, timestamp: "2026-11-28T14:30:00+05:30", payer: "CUS2001", payeeM: "MER1001", senderStatus: "PENDING", debited: true }),
    txn({ id: "TXN1003", utr: "UTRTEST300003", amount: 3000, type: "P2M", ageH: 20, timestamp: "2026-11-28T16:45:00+05:30", payer: "C1006", payeeM: "MER1001" }),
    txn({ id: "TXN1004", utr: "UTRTEST485004", amount: 4850, type: "P2M", ageH: 1, timestamp: "2026-11-29T13:30:00+05:30", payer: "C1007", payeeM: "MER1001" }),
    txn({ id: "TXN1005", utr: "UTRTEST750005", amount: 7500, type: "P2M", ageH: 0.5, timestamp: "2026-11-29T15:15:00+05:30", payer: "C1009", payeeM: "MER1001" }),

    // ---- CUS2001 (Priya Verma) customer sample transactions
    txn({ id: "CUST001", utr: "UTRTEST399900", amount: 3999, type: "P2M", ageH: 3, timestamp: "2026-11-29T11:00:00+05:30", payer: "CUS2001", payeeName: "Flipkart Marketplace", payeeVpa: "flipkart@icici", senderStatus: "FAILED", debited: true, failureCode: "U28 credit not received" }),
    txn({ id: "CUST002", utr: "UTRTEST600002", amount: 6000, type: "P2M", ageH: 46, timestamp: "2026-11-27T16:00:00+05:30", payer: "CUS2001", payeeName: "Reliance Digital", payeeVpa: "reliancedigital@hdfc", senderStatus: "PENDING", debited: true }),
    txn({ id: "CUST003", utr: "UTRTEST820000", amount: 8200, type: "P2M", ageH: 120, timestamp: "2026-11-24T13:00:00+05:30", payer: "CUS2001", payeeName: "MakeMyTrip", payeeVpa: "makemytrip@axisbank", senderStatus: "FAILED", debited: true, failureCode: "U30 switch timeout" }),
    txn({ id: "CUST004", utr: "UTRTEST249904", amount: 2499, type: "P2M", ageH: 20, timestamp: "2026-11-28T18:00:00+05:30", payer: "CUS2001", payeeName: "Myntra", payeeVpa: "myntra@icici", senderStatus: "SUCCESS", debited: true, failureCode: "Duplicate payment — debited twice" }),
    txn({ id: "CUST005", utr: "UTRTEST150005", amount: 1500, type: "P2M", ageH: 5, timestamp: "2026-11-29T09:30:00+05:30", payer: "CUS2001", payeeName: "Zomato", payeeVpa: "zomato@hdfc", senderStatus: "SUCCESS", debited: true }),
  ];

  // ---- everyday successful traffic (merchant ledger has these) — DEMO DATA
  const filler: [string, string, number, number][] = [
    ["C1005", "M2001", 250, 1], ["C1006", "M2001", 80, 2], ["C1007", "M2001", 460, 4], ["C1009", "M2001", 1250, 7], ["C1002", "M2001", 35, 9],
    ["C1004", "M2002", 890, 2], ["C1010", "M2002", 140, 6], ["C1001", "M2002", 2300, 11],
    ["C1008", "M2003", 120, 1], ["C1003", "M2003", 90, 3], ["C1006", "M2003", 210, 5],
    ["C1002", "M2004", 15999, 8], ["C1009", "M2004", 499, 12],
    ["C1004", "M2005", 42999, 10], ["C1007", "M2005", 1899, 14], ["C1005", "M2005", 649, 16], ["C1008", "M2002", 75, 20],
  ];
  filler.forEach(([payer, m, amt, age], i) => transactions.push(txn({ utr: `7099${String(10000000 + i * 7919).slice(-8)}`, amount: amt, type: "P2M", ageH: age, payer, payeeM: m })));

  // ---- merchant-side ledger: every SUCCESS P2M has a credit EXCEPT scenario 1; scenario 7 credited ₹500 only
  const merchantCredits: MerchantCredit[] = [];
  for (const t of transactions) {
    if (t.type !== "P2M" || !t.payeeMerchantId || t.senderStatus !== "SUCCESS") continue;
    if (t.utr === "509812345601" || t.utr === "UTRTEST485004" || t.utr === "UTRTEST750005") continue; // missing credit / under investigation
    const amount = t.utr === "612300007007" ? 500 : t.amount;      // SCENARIO 7: discrepancy
    const creditedAt = new Date(new Date(t.timestamp).getTime() + (t.utr === "509800001234" ? 50 * 3600_000 : 40_000)).toISOString();
    merchantCredits.push({ id: uid("CR"), merchantId: t.payeeMerchantId, utr: t.utr, amount, payerVpa: t.payerVpa, creditedAt, settlementBatch: `STL-${creditedAt.slice(0, 10).replace(/-/g, "")}-A`, demo: true });
  }

  const reversals: Reversal[] = [
    { id: uid("REV"), ref: "RVS-BESCOM-88213", txnId: transactions.find((t) => t.utr === "512300004444")!.id, utr: "512300004444", amount: 1000, status: "INITIATED", initiatedBy: "BANK_AUTO", initiatedAt: hoursAgo(2.9), updatedAt: hoursAgo(2.9), demo: true },
    { id: uid("REV"), ref: "RVS-JIO-55021", txnId: transactions.find((t) => t.utr === "612300005005")!.id, utr: "612300005005", amount: 750, status: "INITIATED", initiatedBy: "BANK_AUTO", initiatedAt: hoursAgo(29.5), updatedAt: hoursAgo(29.5), demo: true },
    { id: uid("REV"), ref: "RVS-BOB-71190", txnId: transactions.find((t) => t.utr === "612300006006")!.id, utr: "612300006006", amount: 1200, status: "PROCESSING", initiatedBy: "BANK_AUTO", initiatedAt: hoursAgo(19.8), updatedAt: hoursAgo(6), demo: true },
    { id: uid("REV"), ref: "RVS-MMT-82000", txnId: "CUST003", utr: "UTRTEST820000", amount: 8200, status: "INITIATED", initiatedBy: "BANK_AUTO", initiatedAt: "2026-11-24T13:15:00+05:30", updatedAt: "2026-11-24T13:15:00+05:30", demo: true },
  ];

  const offers: Offer[] = [
    { code: "RECHARGE50", description: "₹50 cashback on prepaid recharge of ₹299 or more", category: "RECHARGE", minAmount: 299, cashback: 50, validTill: hoursFromNow(24 * 10) },
    { code: "BILL25", description: "₹25 cashback on electricity bills of ₹1000 or more", category: "BILL", minAmount: 1000, cashback: 25, validTill: hoursFromNow(24 * 10) },
  ];

  return {
    customers, merchants, transactions, merchantCredits, reversals, offers,
    cases: [] as Case[],
    caseEvents: [] as CaseEvent[],
    evidence: [] as Evidence[],
    monitors: [] as Monitor[],
    tickets: [] as Ticket[],
    leads: [] as SalesLead[],
    notifications: [] as Notification[],
    portalDisputes: [] as PortalDispute[],
    conversations: [] as Conversation[],
    technicianBookings: [] as { id: string; merchantId: string; slot: string; issue: string; createdAt: string; kind?: "VISIT" | "REPLACEMENT" }[],
  };
}

export let db = seed();

/** Re-seed everything. Seeded complaint cases are added by cases.seedCases() after this. */
export function resetDb() {
  const conversations = db.conversations;   // chats survive a demo-data reset
  db = seed();
  db.conversations = conversations;
}

export const findTxnByUtr = (utr: string) => {
  const u = String(utr || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return db.transactions.find((t) => t.utr.toUpperCase() === u);
};
