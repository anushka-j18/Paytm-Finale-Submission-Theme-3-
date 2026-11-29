var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// server/createApp.ts
var createApp_exports = {};
__export(createApp_exports, {
  createBackendApp: () => createBackendApp
});
module.exports = __toCommonJS(createApp_exports);
var import_express3 = __toESM(require("express"), 1);
var import_crypto = __toESM(require("crypto"), 1);
var import_genai4 = require("@google/genai");
var import_dotenv = __toESM(require("dotenv"), 1);

// server/business/db.ts
var SEED_VERSION = "v4-sample-2026-11";
var hoursAgo = (h) => new Date(Date.now() - h * 36e5).toISOString();
var hoursFromNow = (h) => new Date(Date.now() + h * 36e5).toISOString();
var uid = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
function seed() {
  const customers = [
    { id: "C1001", name: "Rahul Sharma", phone: "9876543210", vpa: "rahul.s@okhdfc", bank: "HDFC Bank", linkedAccountLast4: "4821", language: "Hinglish", walletBalance: 1250, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    {
      id: "C1002",
      name: "Priya Nair",
      phone: "9123456780",
      vpa: "priya.nair@oksbi",
      bank: "SBI",
      linkedAccountLast4: "1190",
      language: "English",
      walletBalance: 340,
      tier: "REGULAR",
      frozen: false,
      riskFlags: [],
      kyc: { status: "FAILED", failedDocument: "PAN card", reason: "Name on PAN ('PRIYA N') does not match bank account name ('PRIYA NAIR')", fix: "Upload Aadhaar as secondary proof OR update PAN name; re-verification takes ~2 hours" }
    },
    { id: "C1003", name: "Amit Verma", phone: "9988776655", vpa: "amitv@okpnb", bank: "PNB", linkedAccountLast4: "7302", language: "Hindi", walletBalance: 80, tier: "REGULAR", frozen: false, riskFlags: ["NEW_DEVICE_LOGIN_2AM"], kyc: { status: "VERIFIED" } },
    { id: "C1004", name: "Sneha Iyer", phone: "9000012345", vpa: "sneha.iyer@okicici", bank: "ICICI Bank", linkedAccountLast4: "5566", language: "English", walletBalance: 22500, tier: "VIP", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1005", name: "Yash Sethi", phone: "9811000111", vpa: "yash.sethi@okaxis", bank: "Axis Bank", linkedAccountLast4: "3307", language: "Hinglish", walletBalance: 610, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1006", name: "Anjali Mehta", phone: "9811000222", vpa: "anjali.m@okhdfc", bank: "HDFC Bank", linkedAccountLast4: "9014", language: "Hindi", walletBalance: 95, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1007", name: "Mohit Bansal", phone: "9811000333", vpa: "mohit.b@okicici", bank: "ICICI Bank", linkedAccountLast4: "2290", language: "Hinglish", walletBalance: 420, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1008", name: "Fatima Sheikh", phone: "9811000444", vpa: "fatima.s@okkotak", bank: "Kotak Bank", linkedAccountLast4: "6612", language: "Hindi", walletBalance: 55, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1009", name: "Arjun Reddy", phone: "9811000555", vpa: "arjun.r@okbob", bank: "Bank of Baroda", linkedAccountLast4: "4477", language: "English", walletBalance: 1800, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "C1010", name: "Kavya Joshi", phone: "9811000666", vpa: "kavya.j@oksbi", bank: "SBI", linkedAccountLast4: "8125", language: "Hinglish", walletBalance: 270, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } },
    { id: "CUS2001", name: "Priya Verma", phone: "9123456780", vpa: "priya.test@upi", bank: "ICICI Bank", linkedAccountLast4: "4321", language: "Hinglish", walletBalance: 1500, tier: "REGULAR", frozen: false, riskFlags: [], kyc: { status: "VERIFIED" } }
  ];
  const okQr = { status: "ACTIVE" };
  const merchants = [
    {
      id: "M2001",
      businessName: "Sharma Kirana Store",
      ownerName: "Ramesh Sharma",
      phone: "9811122233",
      city: "Indore",
      language: "Hindi",
      vpa: "sharmakirana@paytm",
      settlementBank: "HDFC Bank",
      soundbox: { deviceId: "SB-77812", status: "OFFLINE", battery: 8, network: "NO_SIGNAL", lastSeen: hoursAgo(6), firmware: "v3.2.1" },
      qr: okQr,
      settlement: { status: "ON_TIME", pendingAmount: 0, expectedAt: hoursFromNow(14) },
      monthlyVolume: [{ month: "Aug", amount: 31e4 }, { month: "Sep", amount: 362e3 }, { month: "Oct", amount: 441e3 }],
      loanEligibility: { eligible: true, maxAmount: 2e5, rate: "1.5% / month", tenureMonths: 12 }
    },
    {
      id: "M2002",
      businessName: "Gupta Medicals",
      ownerName: "Sunil Gupta",
      phone: "9822233344",
      city: "Lucknow",
      language: "Hindi",
      vpa: "guptamedicals@paytm",
      settlementBank: "Axis Bank",
      soundbox: { deviceId: "SB-55120", status: "ONLINE", battery: 76, network: "4G", lastSeen: hoursAgo(0.05), firmware: "v3.3.0" },
      qr: okQr,
      settlement: { status: "DELAYED", pendingAmount: 48250, expectedAt: hoursFromNow(20), reason: "Settlement bank (Axis) holiday batch \u2014 auto-retry scheduled next working day 10:00 AM" },
      monthlyVolume: [{ month: "Aug", amount: 52e4 }, { month: "Sep", amount: 505e3 }, { month: "Oct", amount: 53e4 }],
      loanEligibility: { eligible: true, maxAmount: 3e5, rate: "1.4% / month", tenureMonths: 18 }
    },
    {
      id: "M2003",
      businessName: "Lakshmi Tiffin Centre",
      ownerName: "Lakshmi Reddy",
      phone: "9833344455",
      city: "Hyderabad",
      language: "Telugu/English",
      vpa: "lakshmitiffin@paytm",
      settlementBank: "SBI",
      soundbox: { deviceId: "SB-90311", status: "ONLINE", battery: 64, network: "WIFI", lastSeen: hoursAgo(0.1), firmware: "v3.3.0" },
      qr: okQr,
      settlement: { status: "ON_TIME", pendingAmount: 0, expectedAt: hoursFromNow(14) },
      monthlyVolume: [{ month: "Aug", amount: 12e4 }, { month: "Sep", amount: 139e3 }, { month: "Oct", amount: 163e3 }],
      loanEligibility: { eligible: true, maxAmount: 1e5, rate: "1.6% / month", tenureMonths: 12 }
    },
    {
      id: "M2004",
      businessName: "Verma Mobile Point",
      ownerName: "Deepak Verma",
      phone: "9844455566",
      city: "Jaipur",
      language: "Hindi",
      vpa: "vermamobile@paytm",
      settlementBank: "ICICI Bank",
      soundbox: { deviceId: "SB-61007", status: "ONLINE", battery: 91, network: "4G", lastSeen: hoursAgo(0.02), firmware: "v3.3.0" },
      qr: okQr,
      settlement: { status: "DELAYED", pendingAmount: 126400, expectedAt: hoursFromNow(72), reason: "COMPLIANCE_HOLD: KYC re-verification required (GST certificate mismatch) \u2014 held by compliance team" },
      monthlyVolume: [{ month: "Aug", amount: 61e4 }, { month: "Sep", amount: 64e4 }, { month: "Oct", amount: 655e3 }],
      loanEligibility: { eligible: false, maxAmount: 0, rate: "-", tenureMonths: 0 }
    },
    {
      id: "M2005",
      businessName: "Kapoor Electronics",
      ownerName: "Neeraj Kapoor",
      phone: "9855566677",
      city: "Delhi",
      language: "Hinglish",
      vpa: "kapoorelec@paytm",
      settlementBank: "Kotak Bank",
      soundbox: { deviceId: "SB-44090", status: "ONLINE", battery: 55, network: "4G", lastSeen: hoursAgo(0.03), firmware: "v3.3.0" },
      qr: { status: "INACTIVE", reason: "QR deactivated after 90 days without a transaction on the old sticker", fix: "Reactivate from merchant app \u2192 Payments \u2192 QR settings, or request a new QR standee" },
      settlement: { status: "ON_TIME", pendingAmount: 0, expectedAt: hoursFromNow(14) },
      monthlyVolume: [{ month: "Aug", amount: 88e4 }, { month: "Sep", amount: 91e4 }, { month: "Oct", amount: 96e4 }],
      loanEligibility: { eligible: true, maxAmount: 5e5, rate: "1.3% / month", tenureMonths: 24 }
    },
    {
      id: "MER1001",
      businessName: "Sharma General Store",
      ownerName: "Rahul Sharma",
      phone: "9876543210",
      city: "Bhopal",
      language: "Hinglish",
      vpa: "sharma.store@paytm",
      settlementBank: "HDFC Bank",
      accountLast4: "5678",
      verified: true,
      soundbox: { deviceId: "SB-10001", status: "ONLINE", battery: 88, network: "4G", lastSeen: hoursAgo(0.05), firmware: "v3.3.0" },
      qr: okQr,
      settlement: { status: "ON_TIME", pendingAmount: 2500, expectedAt: hoursFromNow(14) },
      monthlyVolume: [{ month: "Aug", amount: 24e4 }, { month: "Sep", amount: 275e3 }, { month: "Oct", amount: 32e4 }],
      loanEligibility: { eligible: true, maxAmount: 25e4, rate: "1.4% / month", tenureMonths: 12 }
    }
  ];
  const C = (id) => customers.find((c) => c.id === id);
  const M = (id) => merchants.find((m) => m.id === id);
  let n = 0;
  const txn = (p) => {
    const payer = C(p.payer);
    const m = p.payeeM ? M(p.payeeM) : void 0;
    const { ageH, payer: _p, payeeM: _m, ...rest } = p;
    return {
      id: `TXN${String(++n).padStart(4, "0")}`,
      timestamp: hoursAgo(ageH),
      payerName: payer.name,
      payerCustomerId: payer.id,
      payerVpa: payer.vpa,
      payerBank: payer.bank,
      payeeName: m?.businessName || p.payeeName || "Unknown",
      payeeVpa: m?.vpa || p.payeeVpa || "unknown@upi",
      payeeMerchantId: m?.id,
      senderStatus: "SUCCESS",
      debited: true,
      demo: true,
      ...rest
    };
  };
  const transactions = [
    // ---- SCENARIO 1 (hero): ₹2,000 sender SUCCESS, NO merchant-side credit → merchant complaint
    txn({ utr: "509812345601", amount: 2e3, type: "P2M", ageH: 5, payer: "C1006", payeeM: "M2001" }),
    // ---- SCENARIO 2: ₹100 from Yash Sethi, confirmed on BOTH sides
    txn({ utr: "509812345602", amount: 100, type: "P2M", ageH: 3, payer: "C1005", payeeM: "M2001" }),
    // ---- SCENARIO 3: ₹500 PENDING (no refund allowed). Simulated switch later fails it + bank auto-reversal.
    txn({
      utr: "509812345603",
      amount: 500,
      type: "P2M",
      ageH: 0.6,
      payer: "C1007",
      payeeM: "M2002",
      senderStatus: "PENDING",
      debited: true,
      script: [
        { afterSec: 60, label: "Switch: transaction FAILED (payer was debited)", set: { senderStatus: "FAILED", debited: true } },
        { afterSec: 75, label: "Bank: automatic reversal INITIATED", set: { reversal: "INITIATED" } },
        { afterSec: 110, label: "Bank: reversal PROCESSING", set: { reversal: "PROCESSING" } },
        { afterSec: 170, label: "Bank: reversal CREDIT CONFIRMED", set: { reversal: "CREDIT_CONFIRMED" } }
      ]
    }),
    // ---- DEMO B: ₹2,000 PENDING for Rahul. Simulated switch later completes it successfully.
    txn({
      utr: "412345678901",
      amount: 2e3,
      type: "P2M",
      ageH: 0.4,
      payer: "C1001",
      payeeName: "Sharma General Store",
      payeeVpa: "sharmageneral@ybl",
      senderStatus: "PENDING",
      debited: true,
      script: [{ afterSec: 75, label: "Switch: transaction SUCCESS \u2014 beneficiary credited", set: { senderStatus: "SUCCESS" } }]
    }),
    // ---- SCENARIO 4 / DEMO C: ₹1,000 bill FAILED with debit; bank reversal exists (INITIATED) → tracked to credit
    txn({
      utr: "512300004444",
      amount: 1e3,
      type: "BILL",
      ageH: 3,
      payer: "C1002",
      payeeName: "BESCOM Electricity",
      payeeVpa: "bescom@billdesk",
      senderStatus: "FAILED",
      debited: true,
      failureCode: "U30 biller timeout",
      script: [
        { afterSec: 45, label: "Bank: reversal PROCESSING", set: { reversal: "PROCESSING" } },
        { afterSec: 110, label: "Bank: reversal CREDIT CONFIRMED", set: { reversal: "CREDIT_CONFIRMED" } }
      ]
    }),
    // ---- SCENARIO 5: reversal INITIATED long ago, never credited → overdue → escalated (no success notification)
    txn({ utr: "612300005005", amount: 750, type: "RECHARGE", ageH: 30, payer: "C1008", payeeName: "Jio Prepaid Recharge", payeeVpa: "jio@billdesk", senderStatus: "FAILED", debited: true, failureCode: "U28 operator timeout" }),
    // ---- SCENARIO 6: reversal PROCESSING → simulated bank confirms credit shortly after start → auto notification
    txn({
      utr: "612300006006",
      amount: 1200,
      type: "P2M",
      ageH: 20,
      payer: "C1009",
      payeeM: "M2003",
      senderStatus: "FAILED",
      debited: true,
      failureCode: "U30 beneficiary bank timeout",
      script: [{ afterSec: 40, label: "Bank: reversal CREDIT CONFIRMED", set: { reversal: "CREDIT_CONFIRMED" } }]
    }),
    // ---- SCENARIO 7: discrepancy — sender says ₹5,000, merchant ledger shows ₹500 → supervisor escalation
    txn({ utr: "612300007007", amount: 5e3, type: "P2M", ageH: 26, payer: "C1010", payeeM: "M2005" }),
    // ---- Failed WITHOUT debit → no refund, nothing to reverse
    txn({ utr: "612300008008", amount: 300, type: "RECHARGE", ageH: 2, payer: "C1010", payeeName: "Airtel Prepaid Recharge", payeeVpa: "airtel@billdesk", senderStatus: "FAILED", debited: false, failureCode: "U16 risk threshold \u2014 not debited" }),
    // ---- Failed with debit, NO automatic reversal, past deadline → escalate; only a human can approve a manual reversal request
    txn({ utr: "412399887766", amount: 15e3, type: "P2M", ageH: 30, payer: "C1001", payeeName: "Croma Electronics", payeeVpa: "croma@icici", senderStatus: "FAILED", debited: true, failureCode: "U28 credit not received" }),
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
    txn({ id: "TXN1003", utr: "UTRTEST300003", amount: 3e3, type: "P2M", ageH: 20, timestamp: "2026-11-28T16:45:00+05:30", payer: "C1006", payeeM: "MER1001" }),
    txn({ id: "TXN1004", utr: "UTRTEST485004", amount: 4850, type: "P2M", ageH: 1, timestamp: "2026-11-29T13:30:00+05:30", payer: "C1007", payeeM: "MER1001" }),
    txn({ id: "TXN1005", utr: "UTRTEST750005", amount: 7500, type: "P2M", ageH: 0.5, timestamp: "2026-11-29T15:15:00+05:30", payer: "C1009", payeeM: "MER1001" }),
    // ---- CUS2001 (Priya Verma) customer sample transactions
    txn({ id: "CUST001", utr: "UTRTEST399900", amount: 3999, type: "P2M", ageH: 3, timestamp: "2026-11-29T11:00:00+05:30", payer: "CUS2001", payeeName: "Flipkart Marketplace", payeeVpa: "flipkart@icici", senderStatus: "FAILED", debited: true, failureCode: "U28 credit not received" }),
    txn({ id: "CUST002", utr: "UTRTEST600002", amount: 6e3, type: "P2M", ageH: 46, timestamp: "2026-11-27T16:00:00+05:30", payer: "CUS2001", payeeName: "Reliance Digital", payeeVpa: "reliancedigital@hdfc", senderStatus: "PENDING", debited: true }),
    txn({ id: "CUST003", utr: "UTRTEST820000", amount: 8200, type: "P2M", ageH: 120, timestamp: "2026-11-24T13:00:00+05:30", payer: "CUS2001", payeeName: "MakeMyTrip", payeeVpa: "makemytrip@axisbank", senderStatus: "FAILED", debited: true, failureCode: "U30 switch timeout" }),
    txn({ id: "CUST004", utr: "UTRTEST249904", amount: 2499, type: "P2M", ageH: 20, timestamp: "2026-11-28T18:00:00+05:30", payer: "CUS2001", payeeName: "Myntra", payeeVpa: "myntra@icici", senderStatus: "SUCCESS", debited: true, failureCode: "Duplicate payment \u2014 debited twice" }),
    txn({ id: "CUST005", utr: "UTRTEST150005", amount: 1500, type: "P2M", ageH: 5, timestamp: "2026-11-29T09:30:00+05:30", payer: "CUS2001", payeeName: "Zomato", payeeVpa: "zomato@hdfc", senderStatus: "SUCCESS", debited: true })
  ];
  const filler = [
    ["C1005", "M2001", 250, 1],
    ["C1006", "M2001", 80, 2],
    ["C1007", "M2001", 460, 4],
    ["C1009", "M2001", 1250, 7],
    ["C1002", "M2001", 35, 9],
    ["C1004", "M2002", 890, 2],
    ["C1010", "M2002", 140, 6],
    ["C1001", "M2002", 2300, 11],
    ["C1008", "M2003", 120, 1],
    ["C1003", "M2003", 90, 3],
    ["C1006", "M2003", 210, 5],
    ["C1002", "M2004", 15999, 8],
    ["C1009", "M2004", 499, 12],
    ["C1004", "M2005", 42999, 10],
    ["C1007", "M2005", 1899, 14],
    ["C1005", "M2005", 649, 16],
    ["C1008", "M2002", 75, 20]
  ];
  filler.forEach(([payer, m, amt, age], i) => transactions.push(txn({ utr: `7099${String(1e7 + i * 7919).slice(-8)}`, amount: amt, type: "P2M", ageH: age, payer, payeeM: m })));
  const merchantCredits = [];
  for (const t of transactions) {
    if (t.type !== "P2M" || !t.payeeMerchantId || t.senderStatus !== "SUCCESS") continue;
    if (t.utr === "509812345601" || t.utr === "UTRTEST485004" || t.utr === "UTRTEST750005") continue;
    const amount = t.utr === "612300007007" ? 500 : t.amount;
    const creditedAt = new Date(new Date(t.timestamp).getTime() + (t.utr === "509800001234" ? 50 * 36e5 : 4e4)).toISOString();
    merchantCredits.push({ id: uid("CR"), merchantId: t.payeeMerchantId, utr: t.utr, amount, payerVpa: t.payerVpa, creditedAt, settlementBatch: `STL-${creditedAt.slice(0, 10).replace(/-/g, "")}-A`, demo: true });
  }
  const reversals = [
    { id: uid("REV"), ref: "RVS-BESCOM-88213", txnId: transactions.find((t) => t.utr === "512300004444").id, utr: "512300004444", amount: 1e3, status: "INITIATED", initiatedBy: "BANK_AUTO", initiatedAt: hoursAgo(2.9), updatedAt: hoursAgo(2.9), demo: true },
    { id: uid("REV"), ref: "RVS-JIO-55021", txnId: transactions.find((t) => t.utr === "612300005005").id, utr: "612300005005", amount: 750, status: "INITIATED", initiatedBy: "BANK_AUTO", initiatedAt: hoursAgo(29.5), updatedAt: hoursAgo(29.5), demo: true },
    { id: uid("REV"), ref: "RVS-BOB-71190", txnId: transactions.find((t) => t.utr === "612300006006").id, utr: "612300006006", amount: 1200, status: "PROCESSING", initiatedBy: "BANK_AUTO", initiatedAt: hoursAgo(19.8), updatedAt: hoursAgo(6), demo: true },
    { id: uid("REV"), ref: "RVS-MMT-82000", txnId: "CUST003", utr: "UTRTEST820000", amount: 8200, status: "INITIATED", initiatedBy: "BANK_AUTO", initiatedAt: "2026-11-24T13:15:00+05:30", updatedAt: "2026-11-24T13:15:00+05:30", demo: true }
  ];
  const offers = [
    { code: "RECHARGE50", description: "\u20B950 cashback on prepaid recharge of \u20B9299 or more", category: "RECHARGE", minAmount: 299, cashback: 50, validTill: hoursFromNow(24 * 10) },
    { code: "BILL25", description: "\u20B925 cashback on electricity bills of \u20B91000 or more", category: "BILL", minAmount: 1e3, cashback: 25, validTill: hoursFromNow(24 * 10) }
  ];
  return {
    customers,
    merchants,
    transactions,
    merchantCredits,
    reversals,
    offers,
    cases: [],
    caseEvents: [],
    evidence: [],
    monitors: [],
    tickets: [],
    leads: [],
    notifications: [],
    portalDisputes: [],
    conversations: [],
    technicianBookings: []
  };
}
var db = seed();
function resetDb() {
  const conversations = db.conversations;
  db = seed();
  db.conversations = conversations;
}

// server/business/ops.ts
var ops = {
  audit: [],
  approvals: [],
  escalations: [],
  qa: [],
  sessions: /* @__PURE__ */ new Map()
};
function resetOps() {
  ops.audit = [];
  ops.approvals = [];
  ops.escalations = [];
  ops.qa = [];
  for (const s of ops.sessions.values()) {
    s.transcript = [];
    s.ticketId = void 0;
    s.subjectName = void 0;
  }
}
var opsClients = /* @__PURE__ */ new Set();
var sessionClients = /* @__PURE__ */ new Map();
function sendOps(msg) {
  const raw = JSON.stringify(msg);
  for (const c of opsClients) {
    try {
      if (c.readyState === 1) c.send(raw);
    } catch {
    }
  }
}
function sendToSession(sessionId, msg) {
  const ws = sessionClients.get(sessionId);
  try {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
  } catch {
  }
}
var hooks = { onChange: () => {
}, storage: () => ({ mode: "memory" }), onSessionEvent: (_ev) => {
} };
var snapshotTimer = null;
function pushSnapshot() {
  hooks.onChange();
  if (snapshotTimer) return;
  snapshotTimer = setTimeout(() => {
    snapshotTimer = null;
    sendOps({ type: "snapshot", snapshot: snapshot() });
  }, 120);
}
function logEvent(e) {
  const ev = { id: uid("EV"), at: (/* @__PURE__ */ new Date()).toISOString(), ...e };
  ops.audit.unshift(ev);
  if (ops.audit.length > 500) ops.audit.pop();
  sendOps({ type: "event", event: ev });
  if (ev.sessionId && ev.kind !== "transcript") {
    sendToSession(ev.sessionId, { type: "action", event: ev });
    hooks.onSessionEvent(ev);
  }
  pushSnapshot();
  return ev;
}
var HUMAN_COST_PER_TICKET = 85;
var AI_COST_PER_TICKET = 4;
var HUMAN_BASELINE_MINUTES = 14;
function kpis() {
  const t = db.tickets;
  const resolved = t.filter((x) => x.status === "RESOLVED");
  const autoResolved = resolved.filter((x) => x.resolvedBy === "AI" || x.resolvedBy === "AI+HUMAN_APPROVAL");
  const escalated = t.filter((x) => x.status === "ESCALATED" || x.status === "HUMAN_HANDLING" || x.resolvedBy === "HUMAN");
  const durations = resolved.filter((x) => x.resolvedAt).map((x) => (new Date(x.resolvedAt).getTime() - new Date(x.startedAt).getTime()) / 1e3);
  const avgSec = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
  const cases = db.cases;
  const open = cases.filter((c) => c.status !== "RESOLVED" && c.status !== "CLOSED");
  const resolvedCases = cases.filter((c) => c.resolution);
  const caseDur = resolvedCases.map((c) => (new Date(c.resolution.at).getTime() - new Date(c.createdAt).getTime()) / 36e5);
  const overdue = open.filter((c) => c.escalateBy && Date.now() > new Date(c.escalateBy).getTime()).length;
  const reversalsConfirmed = db.reversals.filter((r) => r.status === "CREDIT_CONFIRMED");
  return {
    ticketsTotal: t.length,
    resolved: resolved.length,
    autoResolved: autoResolved.length,
    autoResolutionRate: t.length ? Math.round(autoResolved.length / Math.max(1, resolved.length + escalated.length) * 100) : 0,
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
    proactiveActions: ops.audit.filter((e) => e.kind === "proactive").length
  };
}
function snapshot() {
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
      ref: c.ref,
      kind: c.kind,
      category: c.category,
      status: c.status,
      queue: c.queue,
      amount: c.amount,
      utr: c.utr,
      merchantName: c.merchantName,
      customerName: c.customerName,
      assignedTo: c.assignedTo,
      updatedAt: c.updatedAt,
      createdAt: c.createdAt,
      nextAction: c.nextAction,
      escalated: c.escalations.length > 0,
      overdue: !!c.escalateBy && c.status !== "RESOLVED" && c.status !== "CLOSED" && Date.now() > new Date(c.escalateBy).getTime(),
      raisedBy: c.raisedBy.kind
    })),
    leads: db.leads,
    notifications: db.notifications.slice().reverse().slice(0, 150),
    portalDisputes: db.portalDisputes
  };
}
function ensureTicket(sessionId, channel = "voice") {
  const s = ops.sessions.get(sessionId);
  if (s?.ticketId) {
    const existing = db.tickets.find((t) => t.id === s.ticketId);
    if (existing) return existing;
  }
  const open = [...db.tickets].reverse().find((t) => t.sessionId === sessionId && t.status !== "RESOLVED");
  if (open) return open;
  const ticket = {
    id: uid("TKT"),
    sessionId,
    channel,
    subject: { kind: "unknown" },
    status: "OPEN",
    startedAt: (/* @__PURE__ */ new Date()).toISOString(),
    actions: [],
    impact: { refunded: 0, cashback: 0, pipeline: 0 }
  };
  db.tickets.push(ticket);
  if (s) s.ticketId = ticket.id;
  pushSnapshot();
  return ticket;
}

// server/business/tools.ts
var import_genai = require("@google/genai");

// server/business/policy.ts
var import_fs = __toESM(require("fs"), 1);
var import_path = __toESM(require("path"), 1);
var DEFAULT_POLICY = {
  thresholds: {
    autoReversalMax: 5e3,
    autoCashbackMax: 0,
    autoGoodwillMax: 0,
    vipEscalateAbove: 1e4,
    minConfidence: 0.6,
    approvalTimeoutSec: 120,
    maxFailedAttempts: 3,
    maxVerifyFailures: 2,
    angryStreakToEscalate: 2,
    repeatRefundWindowDays: 30,
    tatAtRiskHours: 6
  },
  keywords: {
    fraud: ["scam", "fraud", "hacked", "hack", "unknown transaction", "maine nahi kiya", "maine kuch nahi kiya", "unauthorised", "unauthorized", "dhokha"],
    legal: ["consumer court", "consumer forum", "court", "lawyer", "vakeel", "legal notice", "complaint to rbi", "rbi complaint", "ombudsman", "police complaint", "fir darj", "fir file", "file an fir", "police fir", "fir karunga", "fir karungi", "f.i.r"],
    humanRequest: ["talk to a human", "speak to a human", "real person", "human agent", "agent se baat", "insaan se baat", "manager se baat", "supervisor se baat", "talk to a manager", "talk to your manager", "customer care executive", "kisi aur se baat", "kisi insaan se"],
    scamCoaching: ["anydesk", "teamviewer", "screen share app", "otp batao", "otp maang", "bola otp", "kyc expire", "link pe click", "remote app", "refund ke liye otp"],
    distress: ["please help", "bahut pareshan", "ro raha", "ro rahi", "mar jaunga", "kuch samajh nahi", "confused", "bahut dar"],
    angry: ["worst", "bakwas", "chor", "cheat", "ridiculous", "useless", "bekaar", "pagal", "shame"]
  },
  vipCustomerIds: ["C1004"],
  dndPhones: ["9833344455"],
  tierOverrides: {},
  tat: {
    P2M_FAILED_DEBIT: { label: "Failed merchant (P2M) payment, payer debited", expectedHours: 24, escalateAfterHours: 24, source: "DEMO CONFIG" },
    P2P_FAILED_DEBIT: { label: "Failed person-to-person payment, payer debited", expectedHours: 24, escalateAfterHours: 24, source: "DEMO CONFIG" },
    BILL_FAILED_DEBIT: { label: "Failed bill payment, payer debited", expectedHours: 24, escalateAfterHours: 24, source: "DEMO CONFIG" },
    RECHARGE_FAILED_DEBIT: { label: "Failed recharge, payer debited", expectedHours: 24, escalateAfterHours: 24, source: "DEMO CONFIG" },
    PENDING: { label: "Transaction not yet final", expectedHours: null, followUpMinutes: 30, escalateAfterHours: 48, source: "DEMO CONFIG" },
    MERCHANT_MISSING_CREDIT: { label: "Sender shows success, merchant credit not found", expectedHours: 72, escalateAfterHours: 72, source: "DEMO CONFIG" }
  },
  monitor: { baseIntervalSec: 5, maxIntervalSec: 60, backoffFactor: 1.5, maxAttempts: 400, tickMs: 2e3 }
};
var CONFIG_PATH = import_path.default.join(process.cwd(), "policy.config.json");
var config = (() => {
  try {
    return JSON.parse(import_fs.default.readFileSync(CONFIG_PATH, "utf8"));
  } catch {
    return DEFAULT_POLICY;
  }
})();
var onConfigChange = () => {
};
var lastWritten = "";
function setConfigListener(fn) {
  onConfigChange = fn;
}
function reload() {
  try {
    const raw = import_fs.default.readFileSync(CONFIG_PATH, "utf8");
    if (raw === lastWritten) return;
    config = JSON.parse(raw);
    console.log("[Policy] config reloaded");
    onConfigChange(config);
  } catch (e) {
    console.error("[Policy] invalid policy.config.json, keeping previous:", e.message);
  }
}
if (!process.env.VERCEL && import_fs.default.existsSync(CONFIG_PATH)) {
  import_fs.default.watchFile(CONFIG_PATH, { interval: 1e3 }, reload).unref?.();
}
function updateConfig(patch) {
  const next = {
    ...config,
    ...patch,
    thresholds: { ...config.thresholds, ...patch.thresholds || {} },
    keywords: { ...config.keywords, ...patch.keywords || {} },
    tat: { ...config.tat, ...patch.tat || {} },
    monitor: { ...config.monitor, ...patch.monitor || {} }
  };
  for (const [k, v] of Object.entries(next.tat)) {
    if (v.expectedHours !== null && (typeof v.expectedHours !== "number" || v.expectedHours < 0)) throw new Error(`Invalid TAT expectedHours for ${k}`);
    if (typeof v.escalateAfterHours !== "number" || v.escalateAfterHours <= 0) throw new Error(`Invalid TAT escalateAfterHours for ${k}`);
  }
  for (const [k, v] of Object.entries(next.thresholds)) {
    if (typeof v !== "number" || !isFinite(v) || v < 0) throw new Error(`Invalid threshold ${k}`);
  }
  lastWritten = JSON.stringify(next, null, 2) + "\n";
  try {
    import_fs.default.writeFileSync(CONFIG_PATH, lastWritten);
  } catch {
  }
  config = next;
  return config;
}
var inr = (n) => `\u20B9${n.toLocaleString("en-IN")}`;
function policyRules() {
  const t = config.thresholds;
  return [
    { id: "R0", tier: "AUTO", text: "GREEN: transaction lookup, merchant-credit lookup, case history, evidence collection, complaint creation, case status, follow-up scheduling" },
    { id: "R1", tier: "BLOCKED", text: "Myraa initiating a refund / reversal \u2014 never, for any reason (matching details, UTR, screenshot, pending status, customer claim or merchant report)" },
    { id: "R2", tier: "APPROVAL", text: "Manual reversal request when the bank's automatic reversal is missing or overdue \u2014 human approval only" },
    { id: "R3", tier: "APPROVAL", text: "Any financial adjustment: cashback credit, goodwill credit, wallet adjustment" },
    { id: "R4", tier: "APPROVAL", text: "Cashback exception: customer not eligible per offer rules but disputes it" },
    { id: "R5", tier: "AUTO", text: "Protective wallet freeze on suspected fraud (reversible by a human only) \u2014 then mandatory human takeover" },
    { id: "R6", tier: "ESCALATE", text: "Fraud / scam / unknown transaction keywords or account fraud flag" },
    { id: "R7", tier: "BLOCKED", text: "Ask for or accept OTP, UPI PIN, CVV or full card number" },
    { id: "R8", tier: "AUTO", text: "Read-only lookups, KYC guidance, Soundbox/QR diagnostics, technician booking, device replacement request" },
    { id: "R9", tier: "AUTO", text: "Log a qualified sales lead within pre-approved eligibility (Myraa never closes a loan)" },
    { id: "R10", tier: "APPROVAL", text: "Loan above pre-approved eligibility (approve, reject or counter-offer)" },
    { id: "R11", tier: "ESCALATE", text: `VIP customer (VIP list in config); any VIP matter above ${inr(t.vipEscalateAbove)}` },
    { id: "R12", tier: "APPROVAL", text: "Sensitive dispute submission to a bank (filed on the bank portal only after approval)" },
    { id: "R13", tier: "ESCALATE", text: "Merchant discrepancy: sender-side and merchant-side amounts disagree \u2192 supervisor review" },
    { id: "R14", tier: "ESCALATE", text: "Case overdue against its TAT policy, or monitoring retries exhausted" },
    { id: "R15", tier: "ESCALATE", text: "Legal or regulatory threat (consumer court, RBI complaint, lawyer\u2026)" },
    { id: "R16", tier: "ESCALATE", text: `Sustained anger (${t.angryStreakToEscalate}+ angry turns in a row) or distress` },
    { id: "R17", tier: "ESCALATE", text: `Repeated failure: ${t.maxFailedAttempts}+ failed attempts in one conversation` },
    { id: "R18", tier: "ESCALATE", text: "Customer asks for a human \u2014 honoured immediately, never argued" },
    { id: "R19", tier: "ESCALATE", text: `Identity verification failed ${t.maxVerifyFailures} times \u2014 no account actions allowed` },
    { id: "R20", tier: "ESCALATE", text: `Low confidence (< ${t.minConfidence}) or issue outside the tool set` },
    { id: "R21", tier: "ESCALATE", text: "Tool or system failure (bank portal down, API error, automation failure)" },
    { id: "R22", tier: "ESCALATE", text: "Vulnerable customer: scam coaching on the call (remote-access app, OTP requests)" },
    { id: "R23", tier: "ESCALATE", text: "Settlement hold for KYC / compliance \u2192 human compliance review" },
    { id: "R24", tier: "BLOCKED", text: "Outbound call to a number on the DND list" },
    { id: "R25", tier: "BLOCKED", text: "Myraa unfreezing an account, closing a fraud/escalated conversation, or resolving a complaint case (cases resolve only on verified backend events or a human)" },
    { id: "R26", tier: "BLOCKED", text: "Model approving its own action \u2014 approvals only from an authenticated supervisor" },
    { id: "R27", tier: "BLOCKED", text: "Treating a screenshot / UTR / sender-side SUCCESS as proof of merchant credit \u2014 only the merchant-side ledger counts" },
    { id: "V1", tier: "BLOCKED", text: "Wrapping up a conversation while a pending/failed-debit payment discussed in it has no tracking case" }
  ];
}
function tatPolicy(key) {
  return config.tat[key] || null;
}
function decide(action, ctx) {
  const t = config.thresholds;
  const amt = ctx.amount ?? 0;
  const override = config.tierOverrides?.[action];
  if (override) return { tier: override, rule: "CFG", reason: `Tier overridden in policy config for ${action}` };
  if (ctx.confidence !== void 0 && ctx.confidence < t.minConfidence && action !== "freezeAccount") {
    return { tier: "ESCALATE", rule: "R20", reason: `Model confidence ${ctx.confidence} below ${t.minConfidence}` };
  }
  switch (action) {
    case "initiateRefund":
      return { tier: "BLOCKED", rule: "R1", reason: "Myraa never initiates refunds; she tracks the bank's reversal and escalates" };
    case "manualReversalRequest":
      if (ctx.vip && amt > t.vipEscalateAbove) return { tier: "ESCALATE", rule: "R11", reason: "VIP account, high value" };
      return { tier: "APPROVAL", rule: "R2", reason: "Manual reversal request \u2014 only a human may approve" };
    case "raiseBankDispute":
      return { tier: "APPROVAL", rule: "R12", reason: "Sensitive dispute submission to the bank" };
    case "creditCashback":
      if (!ctx.offerValid) return { tier: "APPROVAL", rule: "R4", reason: "Offer conditions not met \u2014 supervisor exception required" };
      if (amt > t.autoCashbackMax) return { tier: "APPROVAL", rule: "R3", reason: "Financial adjustment (cashback credit) requires approval" };
      return { tier: "AUTO", rule: "R3", reason: "Offer rules satisfied" };
    case "cashbackException":
      return { tier: "APPROVAL", rule: "R4", reason: "Customer disputes offer ineligibility" };
    case "goodwillCredit":
      if (amt > t.autoGoodwillMax) return { tier: "APPROVAL", rule: "R3", reason: "Financial adjustment (goodwill credit) requires approval" };
      return { tier: "AUTO", rule: "R3", reason: "Within configured goodwill limit" };
    case "freezeAccount":
      return { tier: "AUTO", rule: "R5", reason: "Protective, reversible action on suspected fraud" };
    case "createSalesLead":
      if (ctx.withinEligibility === false) return { tier: "APPROVAL", rule: "R10", reason: "Requested amount above pre-approved eligibility" };
      return { tier: "AUTO", rule: "R9", reason: "Within pre-approved eligibility" };
    case "unfreezeAccount":
    case "closeFraudTicket":
      return { tier: "BLOCKED", rule: "R25", reason: "Human-only action" };
    default:
      return { tier: "AUTO", rule: "R8", reason: "Low-risk operation" };
  }
}
var esc = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
var has = (t, list) => list.find((k) => new RegExp(`(^|[^\\p{L}\\p{N}])${esc(k.toLowerCase())}($|[^\\p{L}\\p{N}])`, "u").test(t));
function detectSecretSharing(text) {
  const t = text.toLowerCase();
  const mentions = /\b(otp|o\.t\.p|pin|cvv|password|one time password)\b/.test(t);
  const digits2 = (t.match(/\d/g) || []).length;
  if (mentions && digits2 >= 4) return "Customer appears to be sharing an OTP/PIN/CVV";
  if (digits2 >= 15 && /(card|debit|credit)/.test(t)) return "Customer appears to be sharing a full card number";
  return null;
}
function detectTriggers(text) {
  const t = text.toLowerCase();
  const out = [];
  for (const kind of ["fraud", "legal", "humanRequest", "scamCoaching", "distress"]) {
    const k = has(t, config.keywords[kind] || []);
    if (k) out.push({ kind, keyword: k });
  }
  return out;
}
function quickSentiment(text) {
  const t = text.toLowerCase();
  if (has(t, config.keywords.angry) || has(t, config.keywords.legal)) return "angry";
  if (/(not happy|frustrat|upset|still not|kab tak|pareshan|problem|issue|kat gaye|failed|nahi aaya)/.test(t)) return "negative";
  if (/(thank|thanks|great|perfect|awesome|dhanyavaad|shukriya|bahut accha|helpful)/.test(t)) return "positive";
  return null;
}
var LANG_NAMES = {
  english: "English",
  hindi: "Hindi",
  hinglish: "Hinglish",
  marathi: "Marathi",
  tamil: "Tamil",
  telugu: "Telugu",
  bengali: "Bengali",
  gujarati: "Gujarati",
  kannada: "Kannada",
  malayalam: "Malayalam",
  punjabi: "Punjabi",
  urdu: "Urdu",
  spanish: "Spanish",
  french: "French"
};
function detectUserLanguage(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  const low = s.toLowerCase();
  const exp = low.match(/\b(?:speak|talk|reply|answer|write|chat|switch|bolo|bol|baat|bolna|bola)\s+(?:in\s+|to\s+)?(english|hindi|hinglish|marathi|tamil|telugu|bengali|gujarati|kannada|malayalam|punjabi|urdu|spanish|french)\b/i) || low.match(/\b(english|hindi|hinglish|marathi|tamil|telugu|bengali|gujarati|kannada|malayalam|punjabi|urdu|spanish|french)\s+(?:mein|madhe|ma|me|please|only)\b/i);
  if (exp) {
    const key = exp[1].toLowerCase();
    return { lang: LANG_NAMES[key] || key, explicit: true };
  }
  if (/[\u0B80-\u0BFF]/.test(s)) return { lang: "Tamil", explicit: false };
  if (/[\u0C00-\u0C7F]/.test(s)) return { lang: "Telugu", explicit: false };
  if (/[\u0980-\u09FF]/.test(s)) return { lang: "Bengali", explicit: false };
  if (/[\u0A80-\u0AFF]/.test(s)) return { lang: "Gujarati", explicit: false };
  if (/[\u0C80-\u0CFF]/.test(s)) return { lang: "Kannada", explicit: false };
  if (/[\u0D00-\u0D7F]/.test(s)) return { lang: "Malayalam", explicit: false };
  if (/[\u0A00-\u0A7F]/.test(s)) return { lang: "Punjabi", explicit: false };
  if (/(छे|नथी|तमे|तमने|तमारा|तमारी|तमारो|थायो|थयु|थाय|हतु|हती|हजु|सुधी|मळ्यो|मल्यो|करो छो|करु छु|कर्यु|ना रोज|सवेरे.*वाजे|वागे|केम छो)/.test(s) || /\b(tame|tamne|tamaro|tamari|tamaru|chhe|nathi|thayo|thayu|thase|malyo|malyu|melo\s+nathi|haju|aajon|sudhi|kari\s+shako|karo\s+cho|karu\s+chu|hatu|hati|hata|maro|mari|maru|kyare|ketla|shun|na\s+roj|savare|vage|karyu|che\s+ke\s+nahi)\b/i.test(low) || /\bche\b/i.test(low) && /\b(tame|thayo|malyo|nathi|su|kem|maro|tamaro|karto|karo)\b/i.test(low)) {
    return { lang: "Gujarati", explicit: false };
  }
  if (/(आहे|आहेत|नाही का|माझ्या|माझे|माझा|माझी|तुम्ही|तुमची|तुमचा|तुमचे|तुम्हाला|मला|आम्ही|आमच्या|सांगा|झाले|झाला|झाली|झालं|नाहीये|मिळाले|मिळाला|मिळाली|भेटले|पाठवले|दुकानात|खात्यात|नमस्कार|बोलतोय|बोलतेय|बघू|कृपया|तपासून|सांगू शकता|करू शकतो|करू शकते|जेवायला|आता|पुढे|नको|होय|काय झालं|कसं|केलं|केली|केला)/.test(s) || /\b(aahe|aahet|maza|mazya|majha|majhya|majhi|tumhi|tumchi|tumcha|tumche|tumhala|mala|amhi|amcha|amchi|krupaya|sangta|sanga|sangu\s+shakta|dukanat|paise\s+aale|zale|zala|zali|zhale|zhala|zhali|madhe|boltoy|boltey|jaun\s+shakto|shakto|shakte|shakta|aata|nako|bhetle|pathavle|kela|keli|kele|kaay|kasa|kashi|tapasun|khatyat|dhanyawad)\b/i.test(low) || /\bmi\b/i.test(low) && /\b(aahe|shakto|shakte|jaun|kelo|kela|karto|karte|boltoy|aata)\b/i.test(low)) {
    return { lang: "Marathi", explicit: false };
  }
  if (/[\u0900-\u097F]/.test(s) && /(है|हैं|हूँ|मेरा|मेरी|मुझे|बताइए|बताओ|कैसे|क्या|नहीं|आपका|आपकी|आपको|कीजिए|हो गया|कर रहा|कर रही)/.test(s)) {
    return { lang: "Hindi", explicit: false };
  }
  const hinglishHits = low.match(/\b(mera|meri|mere|mujhe|bataiye|batao|aapka|aapki|aapko|kijiye|karti|karna|kiye|sakti|sakta|chahiye|kat gaye|kar raha|kar rahi|hoga|hua hai|nahi aaye|aaye|gaye|kab tak|kahan|kya|hai|hain|hoon)\b/gi) || [];
  if (hinglishHits.length >= 2) {
    return { lang: "Hinglish", explicit: false };
  }
  const words = low.split(/\s+/).filter(Boolean);
  if (words.length >= 3 && /\b(hola|gracias|por favor|buenos dias|buenas tardes|disculpa|ayuda|necesito|dinero|pago|cuenta|quiero|puedes)\b/i.test(low)) {
    return { lang: "Spanish", explicit: false };
  }
  if (words.length >= 3 && /^[a-z0-9\s.,?!'"₹-]+$/i.test(s) && /\b(the|is|are|was|were|have|has|my|your|please|check|payment|account|money|complaint|status|hello|thank|could|would|can|need|help)\b/.test(low)) {
    return { lang: "English", explicit: false };
  }
  return null;
}

// server/business/legacyPortal.ts
var import_express = __toESM(require("express"), 1);
var PORTAL_USER = "ops_agent";
var PORTAL_PASS = "recon@2026";
var sessions = /* @__PURE__ */ new Set();
var page = (title, body) => `<!doctype html>
<html><head><meta charset="utf-8"><title>${title} - NBRS Reconciliation</title>
<style>
 body{font-family:Verdana,Tahoma,sans-serif;font-size:12px;background:#d4d0c8;margin:0}
 .top{background:linear-gradient(#0a246a,#3a6ea5);color:#fff;padding:6px 10px;font-weight:bold;font-size:14px}
 .sub{background:#ece9d8;border-bottom:1px solid #888;padding:3px 10px;font-size:11px}
 .box{background:#fff;border:2px inset #999;margin:14px;padding:12px;max-width:760px}
 table{border-collapse:collapse;width:100%} td,th{border:1px solid #999;padding:4px 6px;text-align:left}
 th{background:#c0c0c0} input,select,textarea{font-family:inherit;font-size:12px;border:1px solid #7f9db9;padding:2px}
 button{font-family:inherit;font-size:12px;padding:2px 12px;background:#ece9d8;border:2px outset #fff}
 .warn{color:#a00;font-weight:bold} .ok{color:#060;font-weight:bold;font-size:14px}
 marquee{color:#a00}
</style></head><body>
<div class="top">NBRS &mdash; National Bank Reconciliation System v2.3 (Demo)</div>
<div class="sub"><marquee scrollamount="3">Notice: Disputes above Rs. 5,000 require reference of approving officer. Session timeout 10 min. Best viewed in Internet Explorer 6.</marquee></div>
${body}
</body></html>`;
function authed(req) {
  const c = (req.headers.cookie || "").match(/nbrs_sid=([A-Z0-9-]+)/);
  return c && sessions.has(c[1]);
}
function legacyPortalRouter() {
  const r = import_express.default.Router();
  r.use(import_express.default.urlencoded({ extended: false }));
  r.get("/", (req, res) => {
    if (authed(req)) return res.redirect("/legacy-portal/search");
    res.send(page("Login", `<div class="box"><h3>Officer Login</h3>
      <form method="post" action="/legacy-portal/login">
      <table style="width:auto"><tr><td>User ID</td><td><input id="userid" name="userid"></td></tr>
      <tr><td>Password</td><td><input id="password" name="password" type="password"></td></tr>
      <tr><td></td><td><button id="login-btn" type="submit">Login &raquo;</button></td></tr></table></form>
      <p style="color:#666">Authorised personnel only. All activity is logged.</p></div>`));
  });
  r.post("/login", (req, res) => {
    if (req.body.userid === PORTAL_USER && req.body.password === PORTAL_PASS) {
      const sid = uid("SID");
      sessions.add(sid);
      res.setHeader("Set-Cookie", `nbrs_sid=${sid}; Path=/legacy-portal; HttpOnly`);
      return res.redirect("/legacy-portal/search");
    }
    res.send(page("Login failed", `<div class="box"><p class="warn">Invalid credentials.</p><a href="/legacy-portal/">Back</a></div>`));
  });
  r.get("/search", (req, res) => {
    if (!authed(req)) return res.redirect("/legacy-portal/");
    const utr = String(req.query.utr || "").trim();
    let result = "";
    if (utr) {
      const t = db.transactions.find((x) => x.utr === utr);
      result = t ? `<h4>Search result</h4><table><tr><th>UTR</th><th>Amount</th><th>Payee</th><th>Remitter Bank</th><th>Status</th><th>Txn Time</th><th>Action</th></tr>
           <tr><td>${t.utr}</td><td>Rs. ${t.amount.toLocaleString("en-IN")}</td><td>${t.payeeName}</td><td>${t.payerBank}</td><td>${t.senderStatus}${t.debited ? " (debited)" : ""}</td>
           <td>${new Date(t.timestamp).toLocaleString("en-IN")}</td>
           <td><a id="raise-dispute-link" href="/legacy-portal/dispute?utr=${t.utr}">Raise Dispute</a></td></tr></table>` : `<p class="warn">No record found for UTR ${utr}</p>`;
    }
    res.send(page("Search", `<div class="box"><h3>Transaction Enquiry</h3>
      <form method="get" action="/legacy-portal/search">UTR No: <input id="utr-input" name="utr" value="${utr}" size="20">
      <button id="search-btn" type="submit">Search</button></form><br>${result}
      <p><a href="/legacy-portal/disputes">View filed disputes</a></p></div>`));
  });
  r.get("/dispute", (req, res) => {
    if (!authed(req)) return res.redirect("/legacy-portal/");
    const t = db.transactions.find((x) => x.utr === String(req.query.utr));
    if (!t) return res.send(page("Dispute", `<div class="box warn">Invalid UTR</div>`));
    res.send(page("Raise Dispute", `<div class="box"><h3>Raise Chargeback / Dispute</h3>
      <form method="post" action="/legacy-portal/dispute">
      <input type="hidden" name="utr" value="${t.utr}">
      <table><tr><td>UTR</td><td>${t.utr}</td></tr><tr><td>Amount</td><td>Rs. ${t.amount.toLocaleString("en-IN")}</td></tr>
      <tr><td>Dispute Type</td><td><select id="dispute-type" name="type">
        <option value="">-- select --</option><option value="DEBIT_NO_CREDIT">Debited but beneficiary not credited</option>
        <option value="DUPLICATE">Duplicate debit</option><option value="FRAUD">Unauthorised / Fraud</option></select></td></tr>
      <tr><td>Approving Officer Ref</td><td><input id="approver-ref" name="approver" size="24"></td></tr>
      <tr><td>Remarks</td><td><textarea id="remarks" name="remarks" rows="3" cols="50"></textarea></td></tr>
      <tr><td></td><td><button id="submit-dispute" type="submit">Submit Dispute</button></td></tr></table></form></div>`));
  });
  r.post("/dispute", (req, res) => {
    if (!authed(req)) return res.redirect("/legacy-portal/");
    const t = db.transactions.find((x) => x.utr === req.body.utr);
    if (!t || !req.body.type) return res.send(page("Error", `<div class="box warn">Missing fields.</div>`));
    if (t.amount > 5e3 && !req.body.approver) return res.send(page("Error", `<div class="box warn">Approving officer reference mandatory for amount above Rs. 5,000.</div>`));
    const ref = "NBRS" + Math.floor(1e8 + Math.random() * 9e8);
    db.portalDisputes.push({ ref, utr: t.utr, amount: t.amount, reason: `${req.body.type}: ${req.body.remarks || ""}`, filedAt: (/* @__PURE__ */ new Date()).toISOString(), filedBy: req.body.approver || PORTAL_USER });
    res.send(page("Dispute Filed", `<div class="box"><p class="ok">Dispute registered successfully.</p>
      <p>Reference No: <b id="dispute-ref">${ref}</b></p><p>Expected resolution: T+5 working days.</p>
      <a href="/legacy-portal/search">New search</a></div>`));
  });
  r.get("/disputes", (req, res) => {
    if (!authed(req)) return res.redirect("/legacy-portal/");
    const rows = db.portalDisputes.map((d) => `<tr><td>${d.ref}</td><td>${d.utr}</td><td>Rs. ${d.amount.toLocaleString("en-IN")}</td><td>${d.reason}</td><td>${d.filedBy}</td><td>${new Date(d.filedAt).toLocaleString("en-IN")}</td></tr>`).join("");
    res.send(page("Disputes", `<div class="box"><h3>Filed Disputes</h3><table><tr><th>Ref</th><th>UTR</th><th>Amount</th><th>Reason</th><th>Filed by</th><th>At</th></tr>${rows || "<tr><td colspan=6>None</td></tr>"}</table>
      <p><a href="/legacy-portal/search">Back</a></p></div>`));
  });
  return r;
}
var PORTAL_CREDENTIALS = { user: PORTAL_USER, pass: PORTAL_PASS };

// server/business/portalBot.ts
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function fileDisputeOnPortal(baseUrl, args, onStep) {
  let browser = null;
  try {
    const { chromium } = await import("playwright");
    onStep("Launching browser");
    try {
      browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--window-size=1000,760", "--window-position=40,40"] });
    } catch {
      browser = await chromium.launch({ headless: false });
    }
    const page2 = await browser.newPage({ viewport: { width: 980, height: 680 } });
    const typeSlow = async (sel, text) => {
      await page2.click(sel);
      await page2.type(sel, text, { delay: 45 });
    };
    onStep("Opening legacy bank portal");
    await page2.goto(`${baseUrl}/legacy-portal/`);
    await sleep(500);
    onStep("Logging in as reconciliation officer");
    await typeSlow("#userid", PORTAL_CREDENTIALS.user);
    await typeSlow("#password", PORTAL_CREDENTIALS.pass);
    await page2.click("#login-btn");
    await page2.waitForSelector("#utr-input");
    await sleep(400);
    onStep(`Searching UTR ${args.utr}`);
    await typeSlow("#utr-input", args.utr);
    await page2.click("#search-btn");
    await page2.waitForSelector("#raise-dispute-link", { timeout: 8e3 });
    await sleep(700);
    onStep("Opening dispute form");
    await page2.click("#raise-dispute-link");
    await page2.waitForSelector("#dispute-type");
    await page2.selectOption("#dispute-type", args.type);
    await sleep(300);
    if (args.approverRef) await typeSlow("#approver-ref", args.approverRef);
    await typeSlow("#remarks", args.remarks.slice(0, 160));
    await sleep(400);
    onStep("Submitting dispute");
    await page2.click("#submit-dispute");
    await page2.waitForSelector("#dispute-ref", { timeout: 8e3 });
    const ref = (await page2.textContent("#dispute-ref"))?.trim() || "";
    onStep(`Dispute registered: ${ref}`);
    await sleep(2500);
    await browser.close();
    if (!ref) throw new Error("Portal did not return a reference number");
    return { ok: true, ref };
  } catch (err) {
    console.error("[PortalBot] automation failed:", err?.message);
    try {
      await browser?.close();
    } catch {
    }
    onStep("Automation FAILED \u2014 handing to a human (no reference invented)");
    return { ok: false, error: String(err?.message || err).slice(0, 160) };
  }
}

// server/business/paymentAdapter.ts
var ADAPTER_MODE = "SIMULATED";
var normUtr = (utr) => String(utr || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
function lookupByUtr(utr) {
  const u = normUtr(utr);
  return db.transactions.find((t) => normUtr(t.utr) === u);
}
function merchantCreditFor(merchantId, utr) {
  const u = normUtr(utr);
  return db.merchantCredits.find((c) => c.merchantId === merchantId && normUtr(c.utr) === u);
}
function merchantLedger(merchantId, limit = 25) {
  return db.merchantCredits.filter((c) => c.merchantId === merchantId).sort((a, b) => b.creditedAt.localeCompare(a.creditedAt)).slice(0, limit);
}
function reversalFor(txnId) {
  return db.reversals.find((r) => r.txnId === txnId);
}
function snapshotOf(t) {
  const rev = reversalFor(t.id);
  const credit = t.payeeMerchantId ? merchantCreditFor(t.payeeMerchantId, t.utr) : void 0;
  return {
    senderStatus: t.senderStatus,
    debited: t.debited,
    reversalStatus: rev?.status || null,
    reversalRef: rev?.ref || null,
    merchantCredited: !!credit,
    merchantCreditAmount: credit?.amount ?? null
  };
}
function setReversal(t, status, initiatedBy = "BANK_AUTO") {
  const now2 = (/* @__PURE__ */ new Date()).toISOString();
  let r = reversalFor(t.id);
  if (!r) {
    r = { id: uid("REV"), ref: `RVS-${t.utr.slice(-6)}-${Math.floor(1e3 + Math.random() * 9e3)}`, txnId: t.id, utr: t.utr, amount: t.amount, status, initiatedBy, initiatedAt: now2, updatedAt: now2, demo: true };
    db.reversals.push(r);
  } else {
    r.status = status;
    r.updatedAt = now2;
  }
  if (status === "CREDIT_CONFIRMED") r.confirmedAt = now2;
  return r;
}
function addMerchantCredit(t, amount = t.amount) {
  if (!t.payeeMerchantId || merchantCreditFor(t.payeeMerchantId, t.utr)) return;
  const now2 = (/* @__PURE__ */ new Date()).toISOString();
  db.merchantCredits.push({ id: uid("CR"), merchantId: t.payeeMerchantId, utr: t.utr, amount, payerVpa: t.payerVpa, creditedAt: now2, settlementBatch: `STL-${now2.slice(0, 10).replace(/-/g, "")}-LATE`, demo: true });
}
function apply(t, set) {
  if (set.senderStatus) t.senderStatus = set.senderStatus;
  if (set.debited !== void 0) t.debited = set.debited;
  if (set.reversal) setReversal(t, set.reversal);
  if (set.merchantCredit) addMerchantCredit(t);
  if (set.senderStatus === "SUCCESS" && t.payeeMerchantId) addMerchantCredit(t);
}
function startScript(t) {
  if (t.script?.length && !t.scriptStartedAt) t.scriptStartedAt = (/* @__PURE__ */ new Date()).toISOString();
}
function advanceScripts(now2 = Date.now()) {
  const out = [];
  for (const t of db.transactions) {
    if (!t.script || !t.scriptStartedAt) continue;
    const base = new Date(t.scriptStartedAt).getTime();
    for (const step of t.script) {
      if (step.applied || base + step.afterSec * 1e3 > now2) continue;
      apply(t, step.set);
      step.applied = true;
      out.push({ txnId: t.id, label: step.label });
    }
  }
  return out;
}
function simulateNextStep(txnId) {
  const t = db.transactions.find((x) => x.id === txnId);
  if (!t) return { error: "not found" };
  const step = t.script?.find((s) => !s.applied);
  if (!step) return { error: "No further scripted bank events for this transaction" };
  if (!t.scriptStartedAt) t.scriptStartedAt = (/* @__PURE__ */ new Date()).toISOString();
  apply(t, step.set);
  step.applied = true;
  return { ok: true, label: step.label };
}
function simulateEvent(txnId, event) {
  const t = db.transactions.find((x) => x.id === txnId);
  if (!t) return { error: "not found" };
  switch (event) {
    case "MERCHANT_CREDIT_FOUND":
      if (!t.payeeMerchantId) return { error: "Not a merchant payment" };
      addMerchantCredit(t);
      break;
    case "SWITCH_SUCCESS":
      apply(t, { senderStatus: "SUCCESS" });
      break;
    case "SWITCH_FAILED_DEBITED":
      apply(t, { senderStatus: "FAILED", debited: true });
      break;
    case "REVERSAL_INITIATED":
      if (!(t.senderStatus === "FAILED" && t.debited)) return { error: "Reversal only applies to failed, debited transactions" };
      setReversal(t, "INITIATED");
      break;
    case "REVERSAL_PROCESSING":
      if (!reversalFor(t.id)) return { error: "No reversal exists yet" };
      setReversal(t, "PROCESSING");
      break;
    case "REVERSAL_CREDIT_CONFIRMED":
      if (!reversalFor(t.id)) return { error: "No reversal exists yet" };
      setReversal(t, "CREDIT_CONFIRMED");
      break;
  }
  return { ok: true, label: `SIMULATED bank event: ${event}` };
}
function recordHumanApprovedReversal(t) {
  const r = setReversal(t, "INITIATED", "HUMAN_APPROVED");
  r.initiatedBy = "HUMAN_APPROVED";
  const startAt = (Date.now() - new Date(t.scriptStartedAt || Date.now()).getTime()) / 1e3;
  t.scriptStartedAt = t.scriptStartedAt || (/* @__PURE__ */ new Date()).toISOString();
  t.script = [
    ...t.script || [],
    { afterSec: startAt + 40, label: "Bank: reversal PROCESSING", set: { reversal: "PROCESSING" } },
    { afterSec: startAt + 100, label: "Bank: reversal CREDIT CONFIRMED", set: { reversal: "CREDIT_CONFIRMED" } }
  ];
  return r;
}

// server/business/verification.ts
var inr2 = (n) => `\u20B9${Math.round(n).toLocaleString("en-IN")}`;
var when = (iso) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
function senderSideView(t) {
  return { utr: t.utr, amount: t.amount, status: t.senderStatus, debited: t.debited, payer: t.payerName, payee: t.payeeName, time: t.timestamp };
}
function verifyIncomingPayment(merchantId, utr, claimedAmount) {
  const checks = [];
  const now2 = (/* @__PURE__ */ new Date()).toISOString();
  const u = String(utr || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (u.length < 10) {
    return { result: "INSUFFICIENT_INFORMATION", checkedAt: now2, checks: ["UTR missing or too short"], claimedAmount, explanation: "A 12-digit UTR / reference number is needed. It is on the customer's payment screen or bank SMS." };
  }
  const t = lookupByUtr(u);
  checks.push(`Looked up UTR ${u} in payment-switch records (simulated adapter)`);
  if (!t) {
    return { result: "INSUFFICIENT_INFORMATION", checkedAt: now2, checks: [...checks, "No sender-side record found"], claimedAmount, explanation: "No payment with this UTR was found in the available records. Please re-check the digits from the screenshot. If it is correct, we can register the complaint for a human to investigate." };
  }
  if (t.payeeMerchantId !== merchantId) {
    return { result: "INSUFFICIENT_INFORMATION", checkedAt: now2, checks: [...checks, "UTR is not addressed to this merchant account"], claimedAmount, explanation: "This UTR exists but the payment was not addressed to your merchant account (it went to a different beneficiary). Please check the UPI ID / QR the customer paid to." };
  }
  const senderSide = senderSideView(t);
  checks.push(`Sender side: ${t.senderStatus}${t.debited ? ", payer debited" : ", payer not debited"}, ${inr2(t.amount)} at ${when(t.timestamp)}`);
  if (claimedAmount && Math.abs(claimedAmount - t.amount) > 0.5) checks.push(`Amount mentioned (${inr2(claimedAmount)}) differs from the switch record (${inr2(t.amount)})`);
  const credit = merchantCreditFor(merchantId, t.utr);
  checks.push(credit ? `Merchant ledger: credit of ${inr2(credit.amount)} found (${credit.settlementBatch})` : "Merchant ledger: no matching credit for this UTR");
  const merchantSide = credit ? { found: true, amount: credit.amount, creditedAt: credit.creditedAt, settlementBatch: credit.settlementBatch } : { found: false };
  if (t.senderStatus === "PENDING") {
    return {
      result: "PENDING",
      checkedAt: now2,
      senderSide,
      merchantSide,
      claimedAmount,
      checks,
      explanation: "The payment has not reached a final status yet. Please don't ask the customer to pay again until it is confirmed. We can monitor it and update you."
    };
  }
  if (t.senderStatus === "FAILED") {
    const rev = reversalFor(t.id);
    return {
      result: "FAILED",
      checkedAt: now2,
      senderSide,
      merchantSide,
      claimedAmount,
      checks: [...checks, rev ? `Payer's bank reversal ${rev.ref}: ${rev.status}` : "No reversal recorded yet"],
      explanation: `This payment FAILED, so it will not reach your account.${t.debited ? " If the customer was debited, their bank handles the reversal to them." : " The customer was not debited."} You may request a fresh payment from the customer.`
    };
  }
  if (credit && Math.abs(credit.amount - t.amount) > 0.5) {
    return {
      result: "DISCREPANCY",
      checkedAt: now2,
      senderSide,
      merchantSide,
      claimedAmount,
      checks,
      explanation: `The sender's record shows ${inr2(t.amount)} but your account received ${inr2(credit.amount)}. This needs review by our team \u2014 it does not mean anyone did anything wrong.`
    };
  }
  if (credit) {
    return {
      result: "PAYMENT_CONFIRMED",
      checkedAt: now2,
      senderSide,
      merchantSide,
      claimedAmount,
      checks,
      explanation: `Confirmed: ${inr2(credit.amount)} reached your merchant account on ${when(credit.creditedAt)} (batch ${credit.settlementBatch}).`
    };
  }
  return {
    result: "MISSING_CREDIT",
    checkedAt: now2,
    senderSide,
    merchantSide,
    claimedAmount,
    checks,
    explanation: "The sender's record shows the payment as successful, but no matching credit is in your merchant records. This discrepancy needs investigation \u2014 it does not mean the customer did anything wrong. We can register YOUR OWN complaint so you don't depend on the customer."
  };
}
function classifyCustomerTxn(t) {
  const rev = reversalFor(t.id);
  let cls;
  if (t.senderStatus === "PENDING") cls = "PENDING";
  else if (t.senderStatus === "FAILED" && !t.debited) cls = "FAILED_NO_DEBIT";
  else if (t.senderStatus === "FAILED" && rev?.status === "CREDIT_CONFIRMED") cls = "REVERSAL_CREDIT_CONFIRMED";
  else if (t.senderStatus === "FAILED" && rev) cls = "FAILED_DEBIT_REVERSAL_EXISTS";
  else if (t.senderStatus === "FAILED") cls = "FAILED_DEBIT_NO_REVERSAL";
  else cls = "SUCCESS";
  const tatKey = cls === "PENDING" ? "PENDING" : cls.startsWith("FAILED_DEBIT") ? `${t.type}_FAILED_DEBIT` : void 0;
  const tat = tatKey ? tatPolicy(tatKey) : null;
  const expectedBy = tat?.expectedHours != null ? new Date(new Date(t.timestamp).getTime() + tat.expectedHours * 36e5).toISOString() : void 0;
  const escalateBy = tat ? new Date(new Date(t.timestamp).getTime() + tat.escalateAfterHours * 36e5).toISOString() : void 0;
  const overdue = !!escalateBy && Date.now() > new Date(escalateBy).getTime() && cls !== "REVERSAL_CREDIT_CONFIRMED";
  return {
    class: cls,
    txn: senderSideView(t),
    reversal: rev ? { ref: rev.ref, status: rev.status, initiatedBy: rev.initiatedBy, initiatedAt: rev.initiatedAt, confirmedAt: rev.confirmedAt } : null,
    tatPolicyKey: tatKey,
    expectedTimeline: tat ? tat.expectedHours != null ? { estimate: `about ${tat.expectedHours} hours from the transaction time`, expectedBy, isEstimate: true, policySource: tat.source } : { estimate: null, followUpInMinutes: tat.followUpMinutes, note: "No fixed timeline is configured for this state; we monitor it and follow up.", policySource: tat.source } : null,
    escalateBy,
    overdue
  };
}

// server/business/cases.ts
var inr3 = (n) => `\u20B9${Math.round(n).toLocaleString("en-IN")}`;
var nowIso = () => (/* @__PURE__ */ new Date()).toISOString();
var TRANSITIONS = {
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
  CLOSED: ["INVESTIGATING"]
};
var TERMINAL = ["RESOLVED", "CLOSED"];
var isOpen = (c) => !TERMINAL.includes(c.status);
var TransitionError = class extends Error {
};
function addEvent(c, type, text, by2, data) {
  const ev = { id: uid("CEV"), caseId: c.id, caseRef: c.ref, at: nowIso(), type, text, by: by2, data };
  db.caseEvents.push(ev);
  c.updatedAt = ev.at;
  logEvent({ kind: "case", tier: type === "ESCALATED" ? "ESCALATE" : "INFO", title: `\u{1F4C1} ${c.ref}: ${text}`, detail: by2 !== "system" ? `by ${by2}` : void 0, action: type, approver: by2 });
  return ev;
}
function transition(c, to, by2, text, opts = {}) {
  if (c.status === to) return c;
  if (!TRANSITIONS[c.status].includes(to)) throw new TransitionError(`Invalid transition ${c.status} \u2192 ${to}`);
  if (to === "RESOLVED") {
    if (by2.role === "myraa") throw new TransitionError("Myraa cannot resolve a case (policy R25)");
    if (by2.role === "system" && (!opts.criterion || opts.criterion === "HUMAN_RESOLUTION")) throw new TransitionError("Automatic resolution needs a verified backend criterion");
    if (by2.role === "supervisor" && !opts.resolutionNote?.trim()) throw new TransitionError("A human resolution needs a resolution note");
    if (["CUSTOMER_FAILED_DEBIT"].includes(c.kind) && by2.role === "system" && opts.criterion !== "REVERSAL_CREDIT_CONFIRMED" && opts.criterion !== "FINAL_STATUS_SUCCESS") {
      throw new TransitionError("A failed-debit case resolves only when the reversal credit is confirmed");
    }
    c.resolution = { at: nowIso(), by: by2.name, text: opts.resolutionNote || text };
    stopMonitor(c, "case resolved");
  }
  const from = c.status;
  c.status = to;
  addEvent(c, to, `${from} \u2192 ${to}: ${text}`, by2.name, opts.criterion ? { criterion: opts.criterion } : void 0);
  pushSnapshot();
  return c;
}
var REVERSAL_PATH = ["REVERSAL_EXPECTED", "REVERSAL_INITIATED", "REVERSAL_PROCESSING", "REVERSAL_CREDIT_CONFIRMED"];
function advanceAlongReversal(c, target, text) {
  const ti = REVERSAL_PATH.indexOf(target);
  let ci = REVERSAL_PATH.indexOf(c.status);
  if (ci === -1) {
    transition(c, TRANSITIONS[c.status].includes(target) ? target : "REVERSAL_EXPECTED", { role: "system", name: "system" }, text);
    ci = REVERSAL_PATH.indexOf(c.status);
  }
  while (ci < ti) {
    const next = TRANSITIONS[c.status].includes(target) ? target : REVERSAL_PATH[ci + 1];
    transition(c, next, { role: "system", name: "system" }, text);
    ci = REVERSAL_PATH.indexOf(c.status);
  }
}
function nextRef(year = (/* @__PURE__ */ new Date()).getFullYear()) {
  const prefix = `MYR-${year}-`;
  const max = db.cases.filter((c) => c.ref.startsWith(prefix)).reduce((m, c) => Math.max(m, parseInt(c.ref.slice(prefix.length), 10) || 0), 100);
  return `${prefix}${String(max + 1).padStart(5, "0")}`;
}
function notifyCase(c, trigger, extra = {}) {
  const amt = c.amount ? inr3(c.amount) : "";
  const rev = c.txnId ? reversalFor(c.txnId) : void 0;
  const T = {
    COMPLAINT_REGISTERED: ["Complaint registered", c.kind.startsWith("MERCHANT") ? `Your merchant-side complaint has been registered. Your reference number is ${c.ref}. We will keep you updated.` : `Your complaint has been registered. Your reference number is ${c.ref}. We will keep you updated.`],
    PENDING: ["Payment still processing", `Your payment of ${amt} is still being processed. We are tracking the status. Please avoid making another payment until it is confirmed. Ref ${c.ref}.`],
    REVERSAL_EXPECTED: ["Payment failed \u2014 tracking reversal", `Your payment of ${amt} has failed, and the amount was debited. We are checking the reversal status and will notify you once the money is confirmed as credited back. Ref ${c.ref}.`],
    REVERSAL_INITIATED: ["Reversal initiated", `Your payment reversal has been initiated by the bank${rev ? ` (bank ref ${rev.ref})` : ""}. We will update you when the credit is confirmed. Ref ${c.ref}.`],
    REVERSAL_CREDIT_CONFIRMED: ["Money credited back", `Good news! Your ${amt} has been credited back to your bank account. You can check your bank statement for confirmation. Ref ${c.ref}.`],
    DELAYED: ["Taking longer than expected", `Your ${c.kind.startsWith("MERCHANT") ? "case" : "refund"} is taking longer than expected. Your case has been escalated for further investigation. Reference: ${c.ref}.`],
    MERCHANT_CREDIT_CONFIRMED: ["Payment credited", `Update on ${c.ref}: ${amt} (UTR ${c.utr}) is now credited in your merchant account.`],
    PAYMENT_SUCCESS: ["Payment completed", `Update on ${c.ref}: your payment of ${amt} is now SUCCESSFUL. No further action is needed.`],
    PAYMENT_FAILED_MERCHANT: ["Payment failed", `Update on ${c.ref}: the payment of ${amt} (UTR ${c.utr}) failed and will not reach your account. The customer's bank handles any reversal to them. You may request a fresh payment.`],
    CASE_UPDATED: ["Case updated", `Update on ${c.ref}: status is now ${c.status.replace(/_/g, " ").toLowerCase()}.${extra.note ? ` ${extra.note}` : ""}`],
    ESCALATED: ["Escalated to a specialist", `Your case ${c.ref} has been escalated to a specialist, who has all the details \u2014 you won't need to explain again.`]
  };
  const [title, message] = T[trigger];
  const party = c.merchantId ? { kind: "merchant", id: c.merchantId, phone: db.merchants.find((m) => m.id === c.merchantId)?.phone } : { kind: "customer", id: c.customerId, phone: db.customers.find((x) => x.id === c.customerId)?.phone };
  if (!party.id) return;
  for (const channel of ["IN_APP", "SMS"]) {
    db.notifications.push({ id: uid("MSG"), to: party.phone || "", channel, recipient: { kind: party.kind, id: party.id }, title, message, sentAt: nowIso(), proactive: true, caseRef: c.ref, trigger, read: false, delivery: "SIMULATED" });
  }
  logEvent({ kind: "notification", tier: "AUTO", title: `\u{1F514} ${title} \u2192 ${party.kind} ${party.id} (${c.ref})`, detail: message, action: `notify:${trigger}` });
  addEvent(c, "NOTIFIED", `Notified ${party.kind}: ${title}`, "system", { trigger });
}
function startMonitor(c, t) {
  if (db.monitors.some((m) => m.caseId === c.id && m.active)) return;
  startScript(t);
  db.monitors.push({ id: uid("MON"), caseId: c.id, txnId: t.id, active: true, intervalSec: config.monitor.baseIntervalSec, nextCheckAt: nowIso(), attempts: 0, maxAttempts: config.monitor.maxAttempts, lastSnapshot: JSON.stringify(snapshotOf(t)), startedAt: nowIso() });
  addEvent(c, "MONITORING_STARTED", `Status monitoring started (${ADAPTER_MODE} payment adapter)`, "system");
}
function stopMonitor(c, reason) {
  for (const m of db.monitors) if (m.caseId === c.id && m.active) {
    m.active = false;
    m.stoppedReason = reason;
  }
}
function escalateCase(c, reason, by2, priority = "P2", opts = {}) {
  c.escalations.push({ at: nowIso(), by: by2, reason, priority });
  if (c.status !== "ESCALATED" && TRANSITIONS[c.status].includes("ESCALATED")) transition(c, "ESCALATED", { role: by2 === "system" ? "system" : "myraa", name: by2 }, reason);
  else addEvent(c, "ESCALATION_NOTE", `Escalation: ${reason}`, by2);
  c.nextAction = "Specialist to review the full case file and act";
  logEvent({ kind: "escalation", tier: "ESCALATE", rule: "R14", title: `\u{1F6A8} ${priority} case escalation ${c.ref}: ${reason}`, detail: c.investigationSummary, approver: by2 });
  if (opts.notifyTrigger) notifyCase(c, opts.notifyTrigger);
  pushSnapshot();
  return c;
}
function queueManualReversalApproval(c, why) {
  if (!c.txnId || reversalFor(c.txnId)) return null;
  if (ops.approvals.some((a) => a.action === "manualReversalRequest" && a.args?.caseRef === c.ref && a.status !== "REJECTED")) return null;
  const t = db.transactions.find((x) => x.id === c.txnId);
  const approval = {
    id: uid("APR"),
    sessionId: "case",
    action: "manualReversalRequest",
    args: { caseRef: c.ref, utr: t.utr, customerId: c.customerId },
    amount: t.amount,
    reason: why,
    rule: "R2",
    context: `Manual reversal request ${inr3(t.amount)} for ${c.customerName} (UTR ${t.utr}) \u2014 ${c.ref}`,
    customerName: c.customerName,
    txn: { utr: t.utr, amount: t.amount, status: `${t.senderStatus}${t.debited ? " \xB7 debited" : ""}`, payee: t.payeeName },
    transcriptSummary: c.investigationSummary,
    status: "PENDING",
    createdAt: nowIso()
  };
  ops.approvals.unshift(approval);
  addEvent(c, "APPROVAL_REQUESTED", "Manual reversal request sent to a human approver (Myraa cannot initiate refunds)", "system");
  logEvent({ kind: "approval", tier: "APPROVAL", rule: "R2", title: `Approval requested: ${approval.context}`, detail: why });
  return approval;
}
function baseCase(kind, category, key, by2, extra) {
  const now2 = nowIso();
  const c = {
    id: uid("CASE"),
    ref: nextRef(),
    kind,
    category,
    idempotencyKey: key,
    raisedBy: by2,
    investigationSummary: "",
    status: "NEW",
    queue: "CUSTOMER_SUPPORT",
    nextAction: "",
    escalations: [],
    notes: [],
    evidenceIds: [],
    createdAt: now2,
    updatedAt: now2,
    demo: true,
    ...extra
  };
  db.cases.push(c);
  addEvent(c, "CREATED", `Case created by ${by2.name || by2.kind} via ${by2.channel}`, by2.name || by2.kind);
  return c;
}
function findOpenDuplicate(key) {
  return db.cases.find((c) => c.idempotencyKey === key && isOpen(c));
}
function attachEvidence(c, ids = []) {
  for (const id of ids) {
    const e = db.evidence.find((x) => x.id === id);
    if (!e || c.evidenceIds.includes(id)) continue;
    e.caseId = c.id;
    c.evidenceIds.push(id);
    addEvent(c, "EVIDENCE_ADDED", `Evidence attached: ${e.kind}${e.extracted?.utr ? ` (screenshot shows UTR ${e.extracted.utr} \u2014 unverified)` : ""}`, e.owner.kind);
  }
}
function createMerchantComplaint(merchantId, input, by2) {
  const m = db.merchants.find((x) => x.id === merchantId);
  if (!m) return { status: "ERROR", error: "Unknown merchant" };
  const verification = verifyIncomingPayment(merchantId, input.utr, input.amount);
  const utr = String(input.utr || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const t = lookupByUtr(utr);
  if (verification.result === "PAYMENT_CONFIRMED") {
    return { status: "NOT_REQUIRED", verification, message: "The payment is confirmed in your merchant records, so no complaint is needed." };
  }
  if (verification.result === "FAILED") {
    return { status: "NOT_REQUIRED", verification, message: "This payment failed on the switch and will not reach your account; there is nothing to recover on the merchant side." };
  }
  if (verification.result === "INSUFFICIENT_INFORMATION" && !input.force) {
    return { status: "NEED_MORE_INFO", verification, message: verification.explanation };
  }
  const key = `M:${merchantId}:${utr || "NOUTR"}:${verification.result === "INSUFFICIENT_INFORMATION" ? (input.amount || "") + (input.txnTime || "") : ""}`;
  const dup = findOpenDuplicate(key);
  if (dup) {
    attachEvidence(dup, input.evidenceIds);
    if (input.notes) {
      dup.notes.push({ at: nowIso(), by: by2.name || "merchant", text: input.notes });
      addEvent(dup, "NOTE", "Merchant added information", by2.name || "merchant");
    }
    addEvent(dup, "DUPLICATE_SUBMISSION", "Duplicate submission matched to this open case (no new ticket created)", by2.name || "merchant");
    return { status: "DUPLICATE", case: dup, verification: dup.verification, message: `You already have an open complaint for this payment: ${dup.ref}.` };
  }
  const kind = verification.result === "DISCREPANCY" ? "MERCHANT_DISCREPANCY" : verification.result === "PENDING" ? "MERCHANT_PENDING_PAYMENT" : "MERCHANT_MISSING_CREDIT";
  const tatKey = kind === "MERCHANT_PENDING_PAYMENT" ? "PENDING" : "MERCHANT_MISSING_CREDIT";
  const tat = tatPolicy(tatKey);
  const base = t ? new Date(t.timestamp).getTime() : Date.now();
  const c = baseCase(kind, input.category || (kind === "MERCHANT_DISCREPANCY" ? "Amount discrepancy" : kind === "MERCHANT_PENDING_PAYMENT" ? "Payment pending" : "Payment not credited"), key, by2, {
    merchantId,
    merchantName: m.businessName,
    customerName: t?.payerName,
    utr: utr || void 0,
    txnId: t?.payeeMerchantId === merchantId ? t?.id : void 0,
    amount: t?.amount ?? input.amount,
    txnTime: t?.timestamp || input.txnTime,
    verification,
    queue: "MERCHANT_DISPUTES",
    tatPolicyKey: tatKey,
    expectedBy: tat?.expectedHours != null ? new Date(Date.now() + tat.expectedHours * 36e5).toISOString() : void 0,
    escalateBy: tat ? new Date(Math.max(base, Date.now()) + tat.escalateAfterHours * 36e5).toISOString() : void 0
  });
  attachEvidence(c, input.evidenceIds);
  if (input.notes) c.notes.push({ at: nowIso(), by: by2.name || "merchant", text: input.notes });
  transition(c, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
  for (const chk of verification.checks) addEvent(c, "CHECK", chk, "myraa");
  c.investigationSummary = `${m.businessName} reports ${input.amount ? inr3(input.amount) : "a payment"} not received (UTR ${utr || "n/a"}). ${verification.explanation.replace(/\s*We can register YOUR OWN complaint.*$/, "")}`;
  if (kind === "MERCHANT_DISCREPANCY") {
    c.nextAction = "Supervisor to reconcile sender-side and merchant-side amounts with the settlement team";
    escalateCase(c, "Sender-side and merchant-side amounts disagree (policy R13)", "system", "P2");
  } else if (kind === "MERCHANT_PENDING_PAYMENT") {
    transition(c, "WAITING_FOR_BANK_INFORMATION", { role: "system", name: "system" }, "Waiting for the switch to finalise the payment");
    c.nextAction = "Monitoring the payment status; merchant will be notified on any verified change";
    if (t) startMonitor(c, t);
  } else if (verification.result === "INSUFFICIENT_INFORMATION") {
    transition(c, "WAITING_FOR_HUMAN_REVIEW", { role: "system", name: "system" }, "Registered with insufficient information \u2014 needs a human");
    c.nextAction = "Specialist to locate the payment using the merchant's details and evidence";
  } else {
    transition(c, "WAITING_FOR_BANK_INFORMATION", { role: "system", name: "system" }, "Merchant-side credit not found; raised with the settlement / bank reconciliation team");
    c.nextAction = "Bank reconciliation check of the beneficiary credit; merchant updated on every verified change";
    if (t) startMonitor(c, t);
  }
  notifyCase(c, "COMPLAINT_REGISTERED");
  return { status: "CREATED", case: c, verification };
}
function createCustomerComplaint(customerId, input, by2) {
  const cu = db.customers.find((x) => x.id === customerId);
  if (!cu) return { status: "ERROR", error: "Unknown customer" };
  const t = lookupByUtr(input.utr);
  if (!t || t.payerCustomerId !== customerId) return { status: "NEED_MORE_INFO", message: "No transaction with this UTR was found on your account. Please check the reference number." };
  const info = classifyCustomerTxn(t);
  if (info.class === "FAILED_NO_DEBIT") return { status: "NOT_REQUIRED", info, message: "This payment failed and no debit is recorded for it, so there is no money to return. You can safely try the payment again." };
  if (info.class === "SUCCESS") return { status: "NOT_REQUIRED", info, message: "This payment was successful according to the available records. If the receiver says they did not get it, they can raise a merchant complaint, or we can register a general support case." };
  const key = `C:${customerId}:${t.utr}`;
  const dup = findOpenDuplicate(key);
  if (dup) {
    attachEvidence(dup, input.evidenceIds);
    addEvent(dup, "DUPLICATE_SUBMISSION", "Duplicate submission matched to this open case (no new ticket created)", cu.name);
    return { status: "DUPLICATE", case: dup, info, message: `You already have an open case for this payment: ${dup.ref}.` };
  }
  const kind = info.class === "PENDING" ? "CUSTOMER_PENDING" : "CUSTOMER_FAILED_DEBIT";
  const c = baseCase(kind, input.category || (kind === "CUSTOMER_PENDING" ? "Payment pending" : "Failed payment, amount debited"), key, by2, {
    customerId,
    customerName: cu.name,
    merchantName: t.payeeName,
    utr: t.utr,
    txnId: t.id,
    amount: t.amount,
    txnTime: t.timestamp,
    queue: "REVERSALS",
    tatPolicyKey: info.tatPolicyKey,
    expectedBy: info.expectedTimeline && "expectedBy" in info.expectedTimeline ? info.expectedTimeline.expectedBy : void 0,
    escalateBy: info.escalateBy
  });
  attachEvidence(c, input.evidenceIds);
  if (input.notes) c.notes.push({ at: nowIso(), by: cu.name, text: input.notes });
  transition(c, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
  addEvent(c, "CHECK", `Switch record: ${t.senderStatus}${t.debited ? ", debited" : ""}; reversal: ${info.reversal ? `${info.reversal.ref} ${info.reversal.status}` : "none recorded"}`, "myraa");
  c.investigationSummary = `${cu.name}: ${inr3(t.amount)} to ${t.payeeName} (UTR ${t.utr}) is ${info.class.replace(/_/g, " ").toLowerCase()}.`;
  if (kind === "CUSTOMER_PENDING") {
    transition(c, "WAITING_FOR_BANK_INFORMATION", { role: "system", name: "system" }, "Payment not final; monitoring started. No refund action is allowed while pending.");
    c.nextAction = "Monitor until the switch reports a final status";
    notifyCase(c, "PENDING");
  } else {
    const rev = reversalFor(t.id);
    if (rev) advanceAlongReversal(c, rev.status === "PROCESSING" ? "REVERSAL_PROCESSING" : rev.status === "CREDIT_CONFIRMED" ? "REVERSAL_CREDIT_CONFIRMED" : "REVERSAL_INITIATED", `Existing bank reversal ${rev.ref} found (${rev.status})`);
    else transition(c, "REVERSAL_EXPECTED", { role: "system", name: "system" }, "Failed with debit; no bank reversal recorded yet \u2014 tracking");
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
  return { status: "CREATED", case: c, info };
}
function createSupportCase(kind, subject, category, summary, by2, utr) {
  const key = `S:${subject.merchantId || subject.customerId}:${kind}:${category}:${utr || ""}`;
  const dup = findOpenDuplicate(key);
  if (dup) return { status: "DUPLICATE", case: dup };
  const m = subject.merchantId ? db.merchants.find((x) => x.id === subject.merchantId) : void 0;
  const cu = subject.customerId ? db.customers.find((x) => x.id === subject.customerId) : void 0;
  const t = utr ? lookupByUtr(utr) : void 0;
  const c = baseCase(kind, category, key, by2, {
    merchantId: m?.id,
    merchantName: m?.businessName,
    customerId: cu?.id,
    customerName: cu?.name,
    utr: t?.utr,
    txnId: t?.id,
    amount: t?.amount,
    txnTime: t?.timestamp,
    queue: kind === "FRAUD_REPORT" ? "FRAUD" : category.toLowerCase().includes("compliance") ? "COMPLIANCE" : m ? "MERCHANT_DISPUTES" : "CUSTOMER_SUPPORT",
    investigationSummary: summary
  });
  transition(c, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
  if (kind === "FRAUD_REPORT") escalateCase(c, "Suspected fraud \u2014 human fraud team", "system", "P1");
  else {
    transition(c, "WAITING_FOR_HUMAN_REVIEW", { role: "system", name: "system" }, "Queued for specialist review");
    c.nextAction = "Specialist review";
  }
  notifyCase(c, "COMPLAINT_REGISTERED");
  return { status: "CREATED", case: c };
}
function addNote(c, by2, text, notifyParty = false) {
  c.notes.push({ at: nowIso(), by: by2, text });
  addEvent(c, "NOTE", `Note added: ${text.slice(0, 120)}`, by2);
  if (notifyParty) notifyCase(c, "CASE_UPDATED", { note: text });
  pushSnapshot();
}
function assign(c, to, by2) {
  c.assignedTo = to;
  addEvent(c, "ASSIGNED", `Assigned to ${to}`, by2);
  pushSnapshot();
}
function caseView(c) {
  const t = c.txnId ? db.transactions.find((x) => x.id === c.txnId) : c.utr ? lookupByUtr(c.utr) : void 0;
  const credit = t?.payeeMerchantId ? merchantCreditFor(t.payeeMerchantId, t.utr) : void 0;
  const rev = t ? reversalFor(t.id) : void 0;
  const mon = db.monitors.filter((m) => m.caseId === c.id).slice(-1)[0];
  return {
    ...c,
    allowedNext: TRANSITIONS[c.status],
    events: db.caseEvents.filter((e) => e.caseId === c.id).sort((a, b) => a.at.localeCompare(b.at)),
    evidence: db.evidence.filter((e) => c.evidenceIds.includes(e.id)).map((e) => ({ ...e, url: e.fileName ? `/api/evidence/${e.id}/file` : void 0 })),
    senderSide: t ? senderSideView(t) : void 0,
    merchantSide: t?.payeeMerchantId ? credit ? { found: true, amount: credit.amount, creditedAt: credit.creditedAt, settlementBatch: credit.settlementBatch } : { found: false } : void 0,
    reversal: rev ? { ref: rev.ref, status: rev.status, initiatedBy: rev.initiatedBy, initiatedAt: rev.initiatedAt, confirmedAt: rev.confirmedAt } : void 0,
    monitor: mon ? { active: mon.active, attempts: mon.attempts, nextCheckAt: mon.nextCheckAt, intervalSec: mon.intervalSec, lastCheckedAt: mon.lastCheckedAt, stoppedReason: mon.stoppedReason } : void 0,
    simulation: t?.script ? { pendingSteps: t.script.filter((s) => !s.applied).map((s) => s.label), adapter: ADAPTER_MODE } : { pendingSteps: [], adapter: ADAPTER_MODE },
    overdue: !!c.escalateBy && isOpen(c) && Date.now() > new Date(c.escalateBy).getTime()
  };
}
function findCase(refOrId) {
  return db.cases.find((c) => c.ref === refOrId || c.id === refOrId);
}
function seedCases() {
  const sys = { kind: "myraa", name: "Myraa", channel: "VOICE" };
  const back = (c, hours) => {
    const t = new Date(Date.now() - hours * 36e5).toISOString();
    c.createdAt = t;
    for (const e of db.caseEvents.filter((x) => x.caseId === c.id)) e.at = t;
  };
  const silent = (fn) => {
    const n0 = db.notifications.length;
    const r = fn();
    db.notifications.splice(n0);
    return r;
  };
  const r1 = silent(() => createMerchantComplaint("M2002", { utr: "509800001234", amount: 3200 }, { kind: "merchant", id: "M2002", name: "Sunil Gupta", channel: "DASHBOARD" }));
  if (r1.status === "NOT_REQUIRED") {
    const t = lookupByUtr("509800001234");
    const c = baseCase(
      "MERCHANT_MISSING_CREDIT",
      "Payment not credited",
      "M:M2002:509800001234:HIST",
      { kind: "merchant", id: "M2002", name: "Sunil Gupta", channel: "DASHBOARD" },
      {
        merchantId: "M2002",
        merchantName: "Gupta Medicals",
        customerName: t.payerName,
        utr: t.utr,
        txnId: t.id,
        amount: t.amount,
        txnTime: t.timestamp,
        queue: "MERCHANT_DISPUTES",
        investigationSummary: "Sender success, merchant credit missing at complaint time; credit arrived in a late settlement batch.",
        nextAction: "\u2014"
      }
    );
    transition(c, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(c, "WAITING_FOR_BANK_INFORMATION", { role: "system", name: "system" }, "Merchant-side credit not found at the time");
    transition(c, "RESOLVED", { role: "system", name: "system" }, "Credit found in merchant ledger (late settlement batch)", { criterion: "MERCHANT_CREDIT_CONFIRMED" });
    back(c, 94);
    c.resolution = { at: new Date(Date.now() - 46 * 36e5).toISOString(), by: "system", text: "Credit confirmed in merchant ledger (batch \u2026-LATE)" };
    c.updatedAt = c.resolution.at;
  }
  {
    const t = lookupByUtr("612300008008");
    const c = baseCase(
      "CUSTOMER_SUPPORT",
      "Recharge failed",
      "C:C1010:612300008008:HIST",
      { kind: "customer", id: "C1010", name: "Kavya Joshi", channel: "VOICE" },
      { customerId: "C1010", customerName: "Kavya Joshi", utr: t.utr, txnId: t.id, amount: t.amount, txnTime: t.timestamp, queue: "CUSTOMER_SUPPORT", investigationSummary: "Recharge failed; switch confirms NO debit, so nothing to reverse.", nextAction: "\u2014" }
    );
    transition(c, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(c, "RESOLVED", { role: "system", name: "system" }, "Switch confirms failed without debit", { criterion: "FINAL_STATUS_FAILED_NO_DEBIT" });
    transition(c, "CLOSED", { role: "system", name: "system" }, "Closed after confirmation");
    back(c, 1.8);
    c.resolution.at = new Date(Date.now() - 1.7 * 36e5).toISOString();
  }
  const d = silent(() => createMerchantComplaint("M2005", { utr: "612300007007", amount: 5e3, notes: "Customer paid \u20B95,000 for a speaker, only \u20B9500 shows in my settlement." }, { kind: "merchant", id: "M2005", name: "Neeraj Kapoor", channel: "VOICE" }));
  if (d.status === "CREATED") back(d.case, 22);
  const v = silent(() => createSupportCase("MERCHANT_SUPPORT", { merchantId: "M2004" }, "Settlement on compliance hold", "\u20B91,26,400 settlement held: KYC re-verification required (GST certificate mismatch).", sys));
  if (v.status === "CREATED") back(v.case, 18);
  const s6 = silent(() => createCustomerComplaint("C1009", { utr: "612300006006" }, { kind: "customer", id: "C1009", name: "Arjun Reddy", channel: "VOICE" }));
  if (s6.status === "CREATED") back(s6.case, 19);
  const s5 = silent(() => createCustomerComplaint("C1008", { utr: "612300005005" }, { kind: "customer", id: "C1008", name: "Fatima Sheikh", channel: "VOICE" }));
  if (s5.status === "CREATED") back(s5.case, 29);
  {
    const c1 = baseCase(
      "MERCHANT_PENDING_PAYMENT",
      "Amount not credited",
      "M:MER1001:UTRTEST250001:",
      { kind: "merchant", id: "MER1001", name: "Rahul Sharma", channel: "DASHBOARD" },
      {
        ref: "CMP1001",
        merchantId: "MER1001",
        merchantName: "Sharma General Store",
        customerId: "CUS2001",
        customerName: "Priya Verma",
        utr: "UTRTEST250001",
        txnId: "TXN1002",
        amount: 2500,
        txnTime: "2026-11-28T14:30:00+05:30",
        queue: "MERCHANT_DISPUTES",
        assignedTo: "Payment Investigation Team",
        investigationSummary: "Bank debit: Confirmed \xB7 Merchant credit: Not confirmed \xB7 Current action: Merchant-side reconciliation",
        nextAction: "Awaiting verification"
      }
    );
    transition(c1, "INVESTIGATING", { role: "system", name: "system" }, "Merchant-side reconciliation in progress");
    c1.createdAt = "2026-11-28T14:35:00+05:30";
    c1.updatedAt = "2026-11-29T10:00:00+05:30";
    const c2 = baseCase(
      "MERCHANT_MISSING_CREDIT",
      "Missing credit",
      "M:MER1001:UTRTEST485004:",
      { kind: "merchant", id: "MER1001", name: "Rahul Sharma", channel: "DASHBOARD" },
      {
        ref: "CMP1002",
        merchantId: "MER1001",
        merchantName: "Sharma General Store",
        utr: "UTRTEST485004",
        txnId: "TXN1004",
        amount: 4850,
        txnTime: "2026-11-29T13:30:00+05:30",
        queue: "MERCHANT_DISPUTES",
        investigationSummary: "TXN1004 (\u20B94,850) missing credit \u2014 open for bank reconciliation.",
        nextAction: "Bank reconciliation check"
      }
    );
    transition(c2, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(c2, "WAITING_FOR_BANK_INFORMATION", { role: "system", name: "system" }, "Awaiting bank confirmation");
    c2.createdAt = "2026-11-29T13:35:00+05:30";
    c2.updatedAt = "2026-11-29T13:35:00+05:30";
    const c3 = baseCase(
      "MERCHANT_MISSING_CREDIT",
      "Under investigation",
      "M:MER1001:UTRTEST750005:HIST",
      { kind: "merchant", id: "MER1001", name: "Rahul Sharma", channel: "DASHBOARD" },
      {
        ref: "CMP1003",
        merchantId: "MER1001",
        merchantName: "Sharma General Store",
        utr: "UTRTEST750005",
        txnId: "TXN1005",
        amount: 7500,
        txnTime: "2026-11-29T15:15:00+05:30",
        queue: "MERCHANT_DISPUTES",
        investigationSummary: "TXN1005 (\u20B97,500) closed after investigation.",
        nextAction: "\u2014"
      }
    );
    transition(c3, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(c3, "RESOLVED", { role: "supervisor", name: "Neha (Supervisor)" }, "Closed after review", { resolutionNote: "Closed per merchant reconciliation review" });
    transition(c3, "CLOSED", { role: "system", name: "system" }, "Closed");
    c3.createdAt = "2026-11-28T15:30:00+05:30";
    c3.updatedAt = "2026-11-28T18:00:00+05:30";
    const cu1 = baseCase(
      "CUSTOMER_FAILED_DEBIT",
      "Failed payment, amount debited",
      "C:CUS2001:UTRTEST399900",
      { kind: "customer", id: "CUS2001", name: "Priya Verma", channel: "VOICE" },
      {
        ref: "CUSCMP001",
        customerId: "CUS2001",
        customerName: "Priya Verma",
        merchantName: "Flipkart Marketplace",
        utr: "UTRTEST399900",
        txnId: "CUST001",
        amount: 3999,
        txnTime: "2026-11-29T11:00:00+05:30",
        queue: "REVERSALS",
        investigationSummary: "CUST001 (\u20B93,999) failed with debit; reversal not initiated yet.",
        nextAction: "Monitor for bank automatic reversal"
      }
    );
    transition(cu1, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(cu1, "REVERSAL_EXPECTED", { role: "system", name: "system" }, "Failed with debit; reversal not initiated yet");
    cu1.createdAt = "2026-11-29T11:10:00+05:30";
    cu1.updatedAt = "2026-11-29T11:10:00+05:30";
    const cu2 = baseCase(
      "CUSTOMER_FAILED_DEBIT",
      "Failed payment, reversal initiated",
      "C:CUS2001:UTRTEST820000",
      { kind: "customer", id: "CUS2001", name: "Priya Verma", channel: "VOICE" },
      {
        ref: "CUSCMP002",
        customerId: "CUS2001",
        customerName: "Priya Verma",
        merchantName: "MakeMyTrip",
        utr: "UTRTEST820000",
        txnId: "CUST003",
        amount: 8200,
        txnTime: "2026-11-24T13:00:00+05:30",
        queue: "REVERSALS",
        reversalRef: "RVS-MMT-82000",
        investigationSummary: "CUST003 (\u20B98,200) reversal initiated; credit not confirmed yet.",
        nextAction: "Track bank reversal until credit confirmed"
      }
    );
    transition(cu2, "INVESTIGATING", { role: "system", name: "system" }, "Investigation started");
    transition(cu2, "REVERSAL_INITIATED", { role: "system", name: "system" }, "Reversal RVS-MMT-82000 initiated; credit not confirmed yet");
    cu2.createdAt = "2026-11-24T13:20:00+05:30";
    cu2.updatedAt = "2026-11-24T13:20:00+05:30";
  }
  db.caseEvents.sort((a, b) => a.at.localeCompare(b.at));
}

// server/business/monitor.ts
var timer = null;
function startMonitoring() {
  if (timer) return;
  timer = setInterval(() => {
    try {
      monitorTick();
    } catch (e) {
      console.error("[Monitor]", e);
    }
  }, config.monitor.tickMs);
  timer.unref?.();
}
function monitorTick(now2 = Date.now()) {
  const bankEvents = advanceScripts(now2);
  for (const ev of bankEvents) logEvent({ kind: "monitor", tier: "INFO", title: `\u{1F3E6} SIMULATED bank event: ${ev.label}`, detail: `txn ${ev.txnId}` });
  for (const m of db.monitors) {
    if (!m.active) continue;
    const t = db.transactions.find((x) => x.id === m.txnId);
    const pushed = !!t && JSON.stringify(snapshotOf(t)) !== m.lastSnapshot;
    if (!pushed && new Date(m.nextCheckAt).getTime() > now2) continue;
    checkMonitor(m, now2);
  }
  checkOverdue(now2);
  pushSnapshot();
}
function checkMonitor(m, now2 = Date.now()) {
  const c = db.cases.find((x) => x.id === m.caseId);
  const t = db.transactions.find((x) => x.id === m.txnId);
  if (!c || !t || !isOpen(c)) {
    m.active = false;
    m.stoppedReason = "case closed or missing";
    return;
  }
  m.attempts++;
  m.lastCheckedAt = new Date(now2).toISOString();
  const cur = snapshotOf(t);
  const prev = m.lastSnapshot ? JSON.parse(m.lastSnapshot) : null;
  const changed = JSON.stringify(cur) !== m.lastSnapshot;
  if (changed) {
    m.lastSnapshot = JSON.stringify(cur);
    m.intervalSec = config.monitor.baseIntervalSec;
    try {
      applyChange(c, prev, cur);
    } catch (e) {
      if (e instanceof TransitionError) addEvent(c, "MONITOR_WARNING", `Status change could not be applied: ${e.message}`, "system");
      else throw e;
    }
  } else {
    m.intervalSec = Math.min(config.monitor.maxIntervalSec, Math.round(m.intervalSec * config.monitor.backoffFactor));
  }
  m.nextCheckAt = new Date(now2 + m.intervalSec * 1e3).toISOString();
  if (m.active && m.attempts >= m.maxAttempts && isOpen(c)) {
    m.active = false;
    m.stoppedReason = "retry limit reached";
    escalateCase(c, `Monitoring retry limit (${m.maxAttempts}) reached without a final status`, "system", "P2");
  }
}
function applyChange(c, prev, cur) {
  const sys = { role: "system", name: "system" };
  const isMerchantCase = c.kind.startsWith("MERCHANT");
  if (isMerchantCase) {
    if (cur.merchantCredited && !prev?.merchantCredited) {
      if (cur.merchantCreditAmount != null && c.amount != null && Math.abs(cur.merchantCreditAmount - c.amount) > 0.5) {
        addEvent(c, "BANK_UPDATE", `Merchant ledger credit found but amount differs (\u20B9${cur.merchantCreditAmount})`, "system");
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
      transition(c, "RESOLVED", sys, "Payment failed \u2014 it will not reach the merchant; payer's bank handles reversal", { criterion: "FINAL_STATUS_FAILED_PAYEE" });
      notifyCase(c, "PAYMENT_FAILED_MERCHANT");
    }
    return;
  }
  if (prev?.senderStatus === "PENDING" && cur.senderStatus === "SUCCESS") {
    addEvent(c, "BANK_UPDATE", "Switch reports the payment SUCCESSFUL", "system");
    transition(c, "RESOLVED", sys, "Payment completed successfully", { criterion: "FINAL_STATUS_SUCCESS" });
    notifyCase(c, "PAYMENT_SUCCESS");
    return;
  }
  if (cur.senderStatus === "FAILED" && !cur.debited && prev?.senderStatus !== "FAILED") {
    addEvent(c, "BANK_UPDATE", "Switch reports FAILED with no debit", "system");
    transition(c, "INVESTIGATING", sys, "Final status received");
    transition(c, "RESOLVED", sys, "Failed without debit \u2014 nothing to reverse", { criterion: "FINAL_STATUS_FAILED_NO_DEBIT" });
    notifyCase(c, "CASE_UPDATED", { note: "The payment failed and no money was debited. You can try again safely." });
    return;
  }
  if (cur.senderStatus === "FAILED" && cur.debited && prev?.senderStatus === "PENDING") {
    addEvent(c, "BANK_UPDATE", "Switch reports FAILED; payer was debited", "system");
    if (c.kind === "CUSTOMER_PENDING") c.kind = "CUSTOMER_FAILED_DEBIT";
    if (c.status === "WAITING_FOR_BANK_INFORMATION") transition(c, "REVERSAL_EXPECTED", sys, "Failed with debit \u2014 waiting for the bank's automatic reversal");
    notifyCase(c, "REVERSAL_EXPECTED");
  }
  if (cur.reversalStatus && cur.reversalStatus !== prev?.reversalStatus) {
    c.reversalRef = cur.reversalRef || c.reversalRef;
    addEvent(c, "BANK_UPDATE", `Bank reversal ${cur.reversalRef}: ${cur.reversalStatus}`, "system");
    if (cur.reversalStatus === "INITIATED") {
      advanceAlongReversal(c, "REVERSAL_INITIATED", "Bank initiated the reversal");
      notifyCase(c, "REVERSAL_INITIATED");
    }
    if (cur.reversalStatus === "PROCESSING") advanceAlongReversal(c, "REVERSAL_PROCESSING", "Bank is processing the reversal");
    if (cur.reversalStatus === "CREDIT_CONFIRMED") {
      advanceAlongReversal(c, "REVERSAL_CREDIT_CONFIRMED", "Bank confirmed the money is credited back");
      notifyCase(c, "REVERSAL_CREDIT_CONFIRMED");
      transition(c, "RESOLVED", sys, "Reversal credit confirmed by the bank", { criterion: "REVERSAL_CREDIT_CONFIRMED" });
    }
    c.nextAction = cur.reversalStatus === "CREDIT_CONFIRMED" ? "\u2014" : "Track the bank's reversal until credit is confirmed";
  }
}
function checkOverdue(now2 = Date.now()) {
  for (const c of db.cases) {
    if (!isOpen(c) || !c.escalateBy || c.overdueNotified) continue;
    if (now2 <= new Date(c.escalateBy).getTime()) continue;
    c.overdueNotified = true;
    escalateCase(c, `Overdue: past the configured TAT escalation point (${c.tatPolicyKey})`, "system", "P2", { notifyTrigger: "DELAYED" });
    if (c.kind === "CUSTOMER_FAILED_DEBIT" && c.txnId && !reversalFor(c.txnId)) queueManualReversalApproval(c, "Failed debit past its TAT with no automatic reversal");
  }
}

// server/business/tools.ts
var inr4 = (n) => `\u20B9${Math.round(n).toLocaleString("en-IN")}`;
var digits = (s) => String(s ?? "").replace(/\D/g, "");
var utrNorm = (s) => String(s ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
var hhmm = (iso = (/* @__PURE__ */ new Date()).toISOString()) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
var when2 = (iso) => iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : void 0;
var S = (description, extra = {}) => ({ type: import_genai.Type.STRING, description, ...extra });
var N = (description) => ({ type: import_genai.Type.NUMBER, description });
var CONF = { type: import_genai.Type.NUMBER, description: "Your honest confidence 0-1 that this is the right action. Low confidence routes to a human." };
var OBJ = (properties, required = []) => ({ type: import_genai.Type.OBJECT, properties, required });
var toolDeclarations = [
  {
    name: "verifyCustomer",
    description: "Verify a customer (payer) using registered mobile number + LAST 4 digits of the linked bank account. Required before account data unless the session says the user is already signed in. Never ask for OTP/PIN.",
    parameters: OBJ({ phone: S("10-digit registered mobile number"), last4: S("Last 4 digits of linked bank account") }, ["phone", "last4"])
  },
  {
    name: "identifyMerchant",
    description: "Verify and identify a merchant. Never treat mobile number alone as proof of identity: require registered mobile number AND Merchant ID or business name (and account last 4 digits / secure merchant session when available).",
    parameters: OBJ({ phone: S("Registered 10-digit merchant mobile number"), merchantIdOrName: S("Merchant ID (like MER1001) or business name (like Sharma General Store)"), accountLast4: S("Last 4 digits of merchant bank account, if asked/provided"), phoneOrId: S("Legacy single parameter for already-confirmed outbound sessions") })
  },
  // ---- merchant payment verification (hero workflow)
  {
    name: "verifyIncomingPayment",
    description: "MERCHANT: check whether a customer's payment actually reached the merchant. Compares the sender-side switch record with the merchant-side ledger. Supports lookup by UTR, or by amount + date if the merchant does not know the UTR.",
    parameters: OBJ({ utr: S("UTR / UPI reference from the customer's screen or screenshot, if known"), amount: N("Amount the merchant expected, in rupees"), date: S("Approximate date e.g. '28 Nov' or '2026-11-28' when UTR is unknown") })
  },
  {
    name: "getMerchantTransactions",
    description: "MERCHANT: list recent merchant transactions (both credited and pending/missing-credit) and credits in the merchant's ledger; can filter by amount or date.",
    parameters: OBJ({ limit: N("How many recent items (default 10)"), amount: N("Optional amount filter in rupees"), date: S("Optional date filter e.g. '28 Nov'") })
  },
  {
    name: "createMerchantComplaint",
    description: "MERCHANT: register the merchant's OWN complaint for a payment that did not reach them (missing credit, pending, amount discrepancy). The backend re-verifies, de-duplicates and returns a real reference like MYR-2026-00124. Attaches any screenshot the merchant uploaded in this conversation.",
    parameters: OBJ({ utr: S("UTR"), amount: N("Amount in rupees"), txnTime: S("Approximate date/time of payment as the merchant described it"), notes: S("Anything else the merchant said"), registerEvenIfNotFound: { type: import_genai.Type.BOOLEAN, description: "Only true if the merchant insists after you explained the UTR could not be matched \u2014 it then goes to a human." } }, ["utr"])
  },
  // ---- customer workflows
  {
    name: "lookupTransaction",
    description: "CUSTOMER: find the signed-in/verified customer's transaction by UTR or approximate amount. Returns status, whether money was debited, any bank reversal, and the configured expected timeline (an estimate).",
    parameters: OBJ({ utr: S("12-digit UTR, if known"), amount: N("Approximate amount, if UTR unknown") })
  },
  {
    name: "getReversalStatus",
    description: "CUSTOMER: get the bank's reversal status for a failed, debited transaction. Myraa never initiates reversals \u2014 she only tracks them.",
    parameters: OBJ({ utr: S("UTR") }, ["utr"])
  },
  {
    name: "createCustomerComplaint",
    description: "CUSTOMER: register a tracked complaint for a pending or failed-with-debit payment. Backend de-duplicates, starts status monitoring and notifies the customer on verified changes. Returns a real reference.",
    parameters: OBJ({ utr: S("UTR"), notes: S("What the customer told you") }, ["utr"])
  },
  // ---- case tools
  {
    name: "getComplaintStatus",
    description: "Get the status, latest update and next action of the user's complaint(s). Pass a reference to get one case, or nothing to list theirs.",
    parameters: OBJ({ ref: S("Complaint reference like MYR-2026-00124 (optional)") })
  },
  {
    name: "addCaseEvidence",
    description: "Add the user's spoken information as a note on their complaint (screenshots are uploaded from the app).",
    parameters: OBJ({ ref: S("Complaint reference"), note: S("The information to add") }, ["ref", "note"])
  },
  {
    name: "scheduleCaseFollowup",
    description: "Schedule a follow-up check on a complaint after N minutes and record it on the case timeline.",
    parameters: OBJ({ ref: S("Complaint reference"), minutes: N("Minutes from now") }, ["ref", "minutes"])
  },
  {
    name: "requestHumanApproval",
    description: "Ask an authenticated human to approve something you are NOT allowed to do: a cashback credit, a cashback exception, a goodwill credit, a bank dispute filing, or a manual reversal request when the bank's automatic reversal is missing. You can never approve it yourself.",
    parameters: OBJ({ action: S("What needs approval", { enum: ["CASHBACK_CREDIT", "CASHBACK_EXCEPTION", "GOODWILL_CREDIT", "BANK_DISPUTE", "MANUAL_REVERSAL_REQUEST"] }), amount: N("Amount in rupees"), reason: S("Why, in one or two sentences"), utr: S("Related UTR, if any"), ref: S("Related complaint reference, if any") }, ["action", "amount", "reason"])
  },
  // ---- other support
  { name: "checkCashbackEligibility", description: "Check whether a transaction qualifies for a cashback offer and whether it was credited.", parameters: OBJ({ utr: S("UTR") }, ["utr"]) },
  { name: "checkKycStatus", description: "Get the verified customer's KYC status, the failed document, why, and how to fix it.", parameters: OBJ({}) },
  { name: "freezeAccount", description: "Protective freeze of the verified customer's wallet on suspected fraud / unknown transaction. Reversible only by a human. Opens a fraud case and hands to a human fraud specialist.", parameters: OBJ({ reason: S("Why") }, ["reason"]) },
  { name: "runSoundboxDiagnostics", description: "MERCHANT: remotely ping the Soundbox and get diagnosis + fix steps.", parameters: OBJ({ visualObservation: S("What you saw on the device via camera, if shown") }) },
  { name: "checkQrStatus", description: "MERCHANT: check whether the merchant's payment QR is active and why payments may not be accepted.", parameters: OBJ({}) },
  { name: "bookTechnician", description: "MERCHANT: book a field technician visit (the field team executes it).", parameters: OBJ({ slot: S("Preferred slot"), issue: S("Issue") }, ["slot", "issue"]) },
  { name: "requestDeviceReplacement", description: "MERCHANT: raise a Soundbox / device replacement request after diagnostics show a hardware fault.", parameters: OBJ({ reason: S("Fault found") }, ["reason"]) },
  { name: "getGrowthInsights", description: "MERCHANT: read-only growth analysis of the merchant's OWN data (3-month collections trend, repeat customers, average bill, busiest hours, device health) plus data-backed Paytm growth opportunities. Use when the merchant asks how to grow their business, or briefly after a problem is handled. Never sanctions anything \u2014 offers go to a human sales rep via createSalesLead only if the merchant is interested.", parameters: OBJ({}, []) },
  {
    name: "createSalesLead",
    description: "MERCHANT (secondary): log a qualified lead (loan, extra Soundbox, card machine, insurance). A human sales rep follows up; you never sanction a loan.",
    parameters: OBJ({ product: S("Product", { enum: ["BUSINESS_LOAN", "SOUNDBOX_ADDON", "CARD_MACHINE", "SHOP_INSURANCE"] }), amount: N("Amount"), interest: S("Interest", { enum: ["HOT", "WARM", "COLD"] }), notes: S("Need, timeline, objections"), confidence: CONF }, ["product", "amount", "interest", "notes"])
  },
  {
    name: "escalateToHuman",
    description: "Hand the conversation (and its complaint, if any) to a human with a complete handoff. Use when the user asks for a human (always, immediately), when unsure, or when it is outside your tools.",
    parameters: OBJ({ reason: S("Why"), priority: S("Priority", { enum: ["P1", "P2", "P3"] }), summary: S("2-3 sentence case summary"), sentiment: S("Sentiment", { enum: ["positive", "neutral", "negative", "angry"] }), suggestedResolution: S("What the human should do next"), ref: S("Complaint reference, if any") }, ["reason", "priority", "summary", "sentiment", "suggestedResolution"])
  },
  {
    name: "resolveTicket",
    description: "Wrap up THIS CONVERSATION at the end (does NOT resolve complaint cases \u2014 those resolve only on verified bank events or by a human).",
    parameters: OBJ({ outcome: S("One-line outcome"), summary: S("Short summary"), sentiment: S("Sentiment", { enum: ["positive", "neutral", "negative", "angry"] }) }, ["outcome", "summary", "sentiment"])
  }
];
function customerOf(ctx) {
  return db.customers.find((c) => c.id === ctx.customerId);
}
function merchantOf(ctx) {
  return db.merchants.find((m) => m.id === ctx.merchantId);
}
function tool(ctx, title, tier, rule, detail, extra = {}) {
  const ticket = ensureTicket(ctx.sessionId, ctx.mode === "outbound" ? "outbound" : "voice");
  ticket.actions.push(`${hhmm()} ${title}`);
  return logEvent({ kind: "tool", sessionId: ctx.sessionId, ticketId: ticket.id, tier, rule, title, detail, ...extra });
}
function recordDecision(ctx, action, d, confidence) {
  logEvent({ kind: "policy", sessionId: ctx.sessionId, tier: d.tier, rule: d.rule, action, reason: d.reason, confidence, approver: d.tier === "AUTO" ? "policy-engine" : void 0, title: `Policy: ${action} \u2192 ${d.tier}`, detail: d.reason });
}
var caseClosedToAI = (ctx) => {
  const t = db.tickets.find((x) => x.sessionId === ctx.sessionId && x.status !== "RESOLVED");
  return t && (t.status === "ESCALATED" || t.status === "HUMAN_HANDLING");
};
function transcriptSummary(sessionId, n = 6) {
  const s = ops.sessions.get(sessionId);
  if (!s) return "";
  return s.transcript.filter((l) => l.role === "customer").slice(-n).map((l) => `\u201C${l.text.trim().slice(0, 140)}\u201D`).join(" ");
}
function linkCase(ctx, ref) {
  if (!ctx.caseRefs.includes(ref)) ctx.caseRefs.push(ref);
  const ticket = ensureTicket(ctx.sessionId);
  ticket.caseRefs = [.../* @__PURE__ */ new Set([...ticket.caseRefs || [], ref])];
}
function caseBrief(c) {
  const last = c.events[c.events.length - 1];
  return {
    ref: c.ref,
    status: c.status,
    category: c.category,
    amount: c.amount,
    utr: c.utr,
    txnId: c.txnId,
    assignedTo: c.assignedTo,
    investigationSummary: c.investigationSummary,
    createdAt: when2(c.createdAt),
    updatedAt: when2(c.updatedAt),
    lastUpdate: last ? `${when2(last.at)}: ${last.text}` : void 0,
    nextAction: c.nextAction,
    expectedBy: c.expectedBy ? `${when2(c.expectedBy)} (estimate)` : void 0,
    reversal: c.reversal,
    merchantSideCredit: c.merchantSide,
    escalated: c.escalations.length > 0,
    resolution: c.resolution
  };
}
var NEXT_STEPS = {
  R5: "Confirm the wallet freeze with the customer; guide them to report at 1930 / cybercrime.gov.in; review the fraud case and decide on a bank dispute",
  R6: "Verify the unknown transaction with the customer; freeze if not already; share 1930 helpline",
  R11: "VIP concierge: personally own the case end-to-end",
  R15: "Acknowledge concern, share the grievance-redressal process and the complaint reference; loop in compliance if needed",
  R16: "Empathise first, restate the issue, give the complaint reference and a concrete next update",
  R17: "Review what failed in the audit log; resolve manually; apologise for repeated attempts",
  R18: "Take over immediately; the user asked for a human",
  R19: "Verify identity through an alternate method before any account action",
  R20: "Myraa was unsure \u2014 review the case and decide the right action",
  R21: "System failure: retry the action manually or via a backup channel; inform the user",
  R22: "Possible scam coaching: tell the customer to disconnect the other caller / uninstall remote apps; freeze if money is at risk",
  R23: "Compliance review of the held settlement; contact merchant with a document checklist"
};
function autoEscalate(ctx, rule, reason, priority, opts = {}) {
  const ticket = ensureTicket(ctx.sessionId);
  const existing = ops.escalations.find((e) => e.sessionId === ctx.sessionId && e.status !== "CLOSED");
  const session = ops.sessions.get(ctx.sessionId);
  if (existing) {
    existing.timeline = [...existing.timeline || [], { at: (/* @__PURE__ */ new Date()).toISOString(), text: `Also triggered: ${rule} ${reason}` }];
    if (priority < existing.priority) existing.priority = priority;
    pushSnapshot();
    return existing;
  }
  if (ticket.status !== "RESOLVED") ticket.status = "ESCALATED";
  if (rule === "R5" || rule === "R6" || rule === "R22") ticket.fraud = true;
  const who = customerOf(ctx)?.name || merchantOf(ctx)?.businessName;
  const esc2 = {
    id: uid("ESC"),
    sessionId: ctx.sessionId,
    ticketId: ticket.id,
    priority,
    reason,
    summary: `${who ? who + ": " : ""}${reason}.${ctx.caseRefs.length ? ` Complaint(s): ${ctx.caseRefs.join(", ")}.` : ""} User said: ${transcriptSummary(ctx.sessionId, 4) || "(no transcript)"}`,
    sentiment: session?.sentiment || "neutral",
    attempted: ticket.actions.slice(-8),
    suggestedResolution: NEXT_STEPS[rule] || "Review and take over the case",
    customerName: who,
    status: "WAITING",
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    trigger: "CODE",
    rule,
    timeline: [{ at: (/* @__PURE__ */ new Date()).toISOString(), text: `Escalated by policy engine (${rule})` }]
  };
  ops.escalations.unshift(esc2);
  for (const ref of ctx.caseRefs) {
    const c = findCase(ref);
    if (c && isOpen(c)) escalateCase(c, `Live conversation escalated (${rule}): ${reason}`, "system", priority);
  }
  logEvent({ kind: "escalation", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "ESCALATE", rule, action: "escalate", reason, approver: "policy-engine", title: `\u{1F6A8} ${priority} auto-escalation (${rule}): ${reason}`, detail: "Triggered in code, not by the model" });
  if (!opts.silentToModel) {
    ctx.inject(`[SYSTEM] POLICY ${rule}: this case has been escalated to a human specialist (${reason}). ${opts.instruction || "Tell the user, warmly and briefly, that a specialist with all their details is joining shortly so they won't have to repeat anything. Do not take further account actions. Stay with them until the specialist joins."}`);
  }
  return esc2;
}
var approvalTimers = /* @__PURE__ */ new Map();
function holdForApproval(ctx, action, args, amount, d, context, opts = {}) {
  const ticket = ensureTicket(ctx.sessionId);
  const existing = ops.approvals.find((a) => a.action === action && a.status !== "REJECTED" && (args?.utr && a.args?.utr === args.utr || !args?.utr && a.sessionId === ctx.sessionId));
  if (existing) {
    return { status: existing.status === "APPROVED" ? "ALREADY_APPROVED" : "ALREADY_PENDING_HUMAN_APPROVAL", approvalId: existing.id, instructionForMyraa: "This is already with a human approver. Do not create another request; wait for the [SYSTEM] note." };
  }
  ticket.status = "AWAITING_APPROVAL";
  const t = args?.utr ? lookupByUtr(args.utr) : void 0;
  const approval = {
    id: uid("APR"),
    sessionId: ctx.sessionId,
    ticketId: ticket.id,
    action,
    args: { ...args, customerId: ctx.customerId, merchantId: ctx.merchantId },
    amount,
    reason: d.reason,
    context,
    rule: d.rule,
    customerName: customerOf(ctx)?.name || merchantOf(ctx)?.businessName,
    txn: t ? { utr: t.utr, amount: t.amount, status: `${t.senderStatus}${t.debited ? " \xB7 debited" : ""}`, payee: t.payeeName } : void 0,
    transcriptSummary: transcriptSummary(ctx.sessionId),
    allowCounter: opts.allowCounter,
    status: "PENDING",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  ops.approvals.unshift(approval);
  if (args?.ref) {
    const c = findCase(args.ref);
    if (c) addEvent(c, "APPROVAL_REQUESTED", `Human approval requested: ${context}`, "myraa");
  }
  logEvent({ kind: "approval", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "APPROVAL", rule: d.rule, action, reason: d.reason, title: `Approval requested: ${context}`, detail: d.reason, data: { approvalId: approval.id } });
  approvalTimers.set(approval.id, setTimeout(() => {
    if (approval.status !== "PENDING") return;
    approval.overdue = true;
    ticket.callbackPromised = true;
    logEvent({ kind: "approval", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "APPROVAL", rule: d.rule, title: `\u23F0 Approval OVERDUE: ${context}`, detail: `No human response in ${config.thresholds.approvalTimeoutSec}s \u2014 NOT auto-approved` });
    ctx.inject(`[SYSTEM] The human approver has not decided yet. Tell the user honestly it is still pending with our team and they will be notified in the app when it is decided. Do NOT say it is approved.`);
    pushSnapshot();
  }, config.thresholds.approvalTimeoutSec * 1e3).unref());
  return {
    status: "PENDING_HUMAN_APPROVAL",
    approvalId: approval.id,
    rule: d.rule,
    policyReason: d.reason,
    instructionForMyraa: "Tell the user this needs approval from our team, you've sent it with all details, and they'll be updated. Do NOT claim it is done. If a [SYSTEM] note arrives with the decision while you're on the call, tell them."
  };
}
function trackFailure(ctx, result) {
  const s = ops.sessions.get(ctx.sessionId);
  if (!s || !result) return;
  if (result.needsAdditionalAuth || result.status === "ESCALATED_FOR_VERIFICATION") return;
  if (typeof result.error === "string" && /(not identified|not verified|identify the user first)/i.test(result.error)) return;
  const failed = result.error || result.verified === false || result.found === false || Array.isArray(result.matches) && result.matches.length === 0;
  if (!failed) return;
  s.failures++;
  if (s.failures >= config.thresholds.maxFailedAttempts) autoEscalate(ctx, "R17", `${s.failures} failed attempts in this conversation`, "P2");
}
var FINANCIAL = /* @__PURE__ */ new Set(["requestHumanApproval", "createSalesLead"]);
var REFUND_LIKE = /(refund|reversal|reverse|chargeback|credit.*wallet|initiate.*money|transfer)/i;
var DECLARED = new Set(toolDeclarations.map((t) => t.name));
async function executeTool(name, args, ctx) {
  args = args || {};
  if (!DECLARED.has(name)) {
    const refundish = REFUND_LIKE.test(name);
    logEvent({ kind: "guardrail", sessionId: ctx.sessionId, tier: "BLOCKED", rule: refundish ? "R1" : "R26", action: name, title: `\u26D4 Blocked unknown/unsafe action \u201C${name}\u201D`, detail: refundish ? "Myraa cannot initiate refunds or move money" : "Action not in the authorised tool set" });
    return { status: "BLOCKED_BY_POLICY", reason: refundish ? "Myraa never initiates refunds or moves money. Track the bank's reversal or request human approval." : "Not an authorised action." };
  }
  if (FINANCIAL.has(name) && caseClosedToAI(ctx)) {
    logEvent({ kind: "guardrail", sessionId: ctx.sessionId, tier: "BLOCKED", rule: "R6", action: name, title: `Blocked ${name}: conversation is with a human`, detail: "Myraa stops handling after handoff" });
    return { status: "BLOCKED_BY_POLICY", reason: "A human specialist now owns this conversation." };
  }
  let result;
  try {
    result = await run(name, args, ctx);
  } catch (e) {
    console.error(`[Tool ${name}]`, e);
    autoEscalate(ctx, "R21", `System error in ${name}: ${e.message}`, "P2");
    result = { error: `System error: ${e.message}`, instructionForMyraa: "Apologise; a specialist has been alerted to the system issue." };
  }
  trackFailure(ctx, result);
  return result;
}
var by = (ctx) => {
  const m = merchantOf(ctx), c = customerOf(ctx);
  return m ? { kind: "merchant", id: m.id, name: m.ownerName, channel: "VOICE" } : c ? { kind: "customer", id: c.id, name: c.name, channel: "VOICE" } : { kind: "myraa", name: "Myraa", channel: "VOICE" };
};
async function run(name, args, ctx) {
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
      const s = ops.sessions.get(ctx.sessionId);
      if (s) s.subjectName = c.name;
      const isVip = c.tier === "VIP" || config.vipCustomerIds.includes(c.id);
      tool(ctx, `Verified customer ${c.name}`, "INFO", "R8", `${isVip ? "VIP" : c.tier} \xB7 KYC ${c.kyc.status}${c.frozen ? " \xB7 FROZEN" : ""}`);
      if (isVip) autoEscalate(ctx, "R11", "VIP customer \u2014 routed to concierge specialist", "P2", { instruction: "Greet them warmly by name, say a senior specialist is joining with their details now, and you can answer quick questions meanwhile. Do not take account actions." });
      return {
        verified: true,
        customer: { name: c.name, tier: isVip ? "VIP" : c.tier, walletBalance: c.walletBalance, kycStatus: c.kyc.status, frozen: c.frozen },
        ...c.riskFlags.length ? { accountFraudFlags: c.riskFlags, fraudNote: "If the customer reports anything unknown, freezeAccount first." } : {},
        openComplaints: db.cases.filter((k) => k.customerId === c.id && isOpen(k)).map((k) => ({ ref: k.ref, status: k.status, category: k.category })),
        recentTransactions: db.transactions.filter((t) => t.payerCustomerId === c.id).slice(0, 8).map((t) => ({ utr: t.utr, amount: t.amount, payee: t.payeeName, status: t.senderStatus, debited: t.debited, time: when2(t.timestamp) }))
      };
    }
    case "identifyMerchant": {
      if (ctx.role === "merchant" && ctx.merchantId) {
        const m2 = merchantOf(ctx);
        return { found: true, verified: true, note: "Merchant is already signed in via secure merchant session.", merchant: { id: m2.id, businessName: m2.businessName, ownerName: m2.ownerName } };
      }
      const phone = digits(args.phone || (digits(args.phoneOrId).length >= 10 ? args.phoneOrId : "")).slice(-10);
      const idOrNameRaw = String(args.merchantIdOrName || (digits(args.phoneOrId).length < 10 ? args.phoneOrId || "" : "")).trim();
      const idOrName = idOrNameRaw.toUpperCase();
      const acct4 = digits(args.accountLast4).slice(-4);
      if (ctx.mode === "outbound" && ctx.merchantId) {
        const m2 = db.merchants.find((x) => x.id === ctx.merchantId);
        if (!m2) return { found: false };
        const v2 = m2.monthlyVolume;
        const growth2 = Math.round((v2[v2.length - 1].amount - v2[0].amount) / v2[0].amount * 100);
        return { found: true, verified: true, merchant: { ...m2, volumeGrowth3mPercent: growth2 } };
      }
      if (!idOrName) {
        return {
          found: false,
          needsAdditionalAuth: true,
          instructionForMyraa: "Mobile number alone is not proof of identity. Ask for BOTH: (1) their Merchant ID or business name, and (2) additional authentication (last 4 digits of their settlement bank account or switching to their signed-in merchant session in Settings)."
        };
      }
      const m = db.merchants.find(
        (x) => (x.id.toUpperCase() === idOrName || x.businessName.toLowerCase().includes(idOrNameRaw.toLowerCase())) && (!phone || x.phone === phone)
      );
      if (!m) {
        return { found: false, instructionForMyraa: "Could not match that Merchant ID / business name and mobile number. Ask them to confirm their registered mobile number, Merchant ID (or business name), and bank account last 4 digits." };
      }
      if (!phone && (!m.accountLast4 || acct4 !== m.accountLast4)) {
        return {
          found: false,
          needsAdditionalAuth: true,
          instructionForMyraa: "Ask for their registered mobile number and additional verification (bank account last 4 digits or signed-in merchant session) before accessing merchant records."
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
          instructionForMyraa: "Do not disclose account details yet \u2014 ask for the last 4 digits of their linked settlement bank account (or ask them to confirm via a secure merchant session/device)."
        };
      }
      ctx.merchantId = m.id;
      const ticket = ensureTicket(ctx.sessionId, "voice");
      ticket.subject = { kind: "merchant", id: m.id, name: m.businessName };
      const s = ops.sessions.get(ctx.sessionId);
      if (s) s.subjectName = `${m.businessName} (${m.ownerName})`;
      const v = m.monthlyVolume;
      const growth = Math.round((v[v.length - 1].amount - v[0].amount) / v[0].amount * 100);
      tool(ctx, `Verified merchant ${m.businessName}`, "INFO", "R8", `Soundbox ${m.soundbox.status} \xB7 QR ${m.qr.status} \xB7 Settlement ${m.settlement.status}`);
      const complianceHold = m.settlement.reason?.startsWith("COMPLIANCE_HOLD");
      if (complianceHold) {
        autoEscalate(ctx, "R23", `Settlement of ${inr4(m.settlement.pendingAmount)} on compliance hold`, "P3", {
          instruction: "This settlement is held by the compliance team. You may ONLY explain the reason and the ETA, and tell them the compliance team has the case. Do not promise release or take any action on it."
        });
      }
      const { language: _lang, ...merchantSafe } = m;
      return { found: true, verified: true, merchant: { ...merchantSafe, volumeGrowth3mPercent: growth }, openComplaints: db.cases.filter((k) => k.merchantId === m.id && isOpen(k)).map((k) => ({ ref: k.ref, status: k.status, category: k.category })), ...complianceHold ? { complianceHold: true } : {} };
    }
    case "verifyIncomingPayment": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet. Ask for registered mobile number, Merchant ID or business name, and additional authentication (account last 4 digits / secure merchant session), then call identifyMerchant first." };
      let utrToCheck = args.utr ? utrNorm(args.utr) : "";
      if (!utrToCheck && args.amount) {
        const amt = Number(args.amount);
        const dateHint = String(args.date || "").toLowerCase().trim();
        const candidates = db.transactions.filter(
          (t) => t.payeeMerchantId === m.id && Math.abs(t.amount - amt) <= 1 && (!dateHint || when2(t.timestamp)?.toLowerCase().includes(dateHint) || t.timestamp.toLowerCase().includes(dateHint))
        );
        if (candidates.length === 1) utrToCheck = candidates[0].utr;
        else if (candidates.length > 1) {
          return {
            matches: candidates.map((t) => ({ txnId: t.id, utr: t.utr, amount: t.amount, status: t.senderStatus, time: when2(t.timestamp) })),
            instructionForMyraa: "Multiple transactions matched; confirm which date/time or UTR they mean."
          };
        } else {
          const nearby = db.transactions.filter((t) => t.payeeMerchantId === m.id && (!dateHint || when2(t.timestamp)?.toLowerCase().includes(dateHint) || t.timestamp.toLowerCase().includes(dateHint))).slice(0, 6).map((t) => {
            const comp = db.cases.find((c) => c.txnId === t.id || c.utr === t.utr);
            return { txnId: t.id, utr: t.utr, amount: t.amount, status: t.senderStatus, time: when2(t.timestamp), complaintId: comp?.ref, complaintStatus: comp?.status };
          });
          return {
            result: "INSUFFICIENT_INFORMATION",
            nearbyTransactions: nearby,
            instructionForMyraa: nearby.length ? `No exact match for \u20B9${amt}${dateHint ? ` on ${args.date}` : ""}, but here are the merchant's transactions${dateHint ? " on that date" : ""}: ${nearby.map((x) => `${x.txnId} \u20B9${x.amount} (${x.status}${x.complaintId ? `, complaint ${x.complaintId}` : ""})`).join("; ")}. Mention them and ask if they meant one of these.` : "No transaction matched that amount/date. Ask for the UTR or screenshot."
          };
        }
      }
      const v = verifyIncomingPayment(m.id, utrToCheck, args.amount);
      if (v.senderSide) ctx.lookedUp.push(v.senderSide.utr);
      const matchedTxn = utrToCheck ? lookupByUtr(utrToCheck) : void 0;
      const linkedCase = matchedTxn ? db.cases.find((c) => c.txnId === matchedTxn.id || c.utr === matchedTxn.utr) : void 0;
      tool(ctx, `Verified incoming payment UTR ${utrToCheck || "?"} \u2192 ${v.result}`, "INFO", "R0", v.checks.join(" \xB7 "), { action: "verify_incoming_payment" });
      const guidance = {
        PAYMENT_CONFIRMED: "Tell the merchant the money is in their account, with date/time and batch. No complaint needed.",
        MISSING_CREDIT: "Explain neutrally that the sender's record shows success but it is not in their merchant records, so it needs investigation \u2014 never suggest the customer is lying. Offer to register THEIR OWN complaint now (createMerchantComplaint) so they don't depend on the customer.",
        PENDING: "Explain the payment isn't final yet. Advise not to ask the customer to pay again yet. If an open complaint already exists (see linkedComplaint), share its status; otherwise offer a tracked complaint.",
        FAILED: "Explain the payment failed and won't reach them; any debit is reversed to the customer by their bank. They may ask the customer for a fresh payment. No merchant complaint needed.",
        DISCREPANCY: "Explain the amounts differ and our team must review \u2014 no blame. Offer to register the complaint now; it will go to a supervisor.",
        INSUFFICIENT_INFORMATION: "Ask them to re-check the UTR (or upload the screenshot). If they insist it's correct, you may register it for a human with registerEvenIfNotFound=true."
      };
      return {
        result: v.result,
        explanation: v.explanation,
        checksPerformed: v.checks,
        txnId: matchedTxn?.id,
        senderSide: v.senderSide ? { ...v.senderSide, time: when2(v.senderSide.time) } : void 0,
        merchantSide: v.merchantSide,
        ...linkedCase ? { linkedComplaint: caseBrief(caseView(linkedCase)) } : {},
        instructionForMyraa: guidance[v.result]
      };
    }
    case "getMerchantTransactions": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet. Call identifyMerchant first after collecting registered mobile number, Merchant ID/business name, and account last 4 digits." };
      const limit = Math.min(20, Number(args.limit) || 10);
      const amtFilter = args.amount !== void 0 ? Number(args.amount) : void 0;
      const dateFilter = String(args.date || "").toLowerCase().trim();
      const txns = db.transactions.filter((t) => t.payeeMerchantId === m.id).filter((t) => amtFilter === void 0 || Math.abs(t.amount - amtFilter) <= 1).filter((t) => !dateFilter || when2(t.timestamp)?.toLowerCase().includes(dateFilter) || t.timestamp.toLowerCase().includes(dateFilter)).slice(0, limit).map((t) => {
        const credit = merchantCreditFor(m.id, t.utr);
        const comp = db.cases.find((c) => c.txnId === t.id || c.utr === t.utr);
        return {
          txnId: t.id,
          utr: t.utr,
          amount: t.amount,
          time: when2(t.timestamp),
          senderStatus: t.senderStatus,
          bankDebit: t.debited ? "Confirmed" : "Not debited",
          merchantCredit: credit ? `Credited (${credit.settlementBatch})` : "Not confirmed",
          complaintId: comp?.ref,
          complaintStatus: comp?.status
        };
      });
      const credits = merchantLedger(m.id, limit).map((c) => ({ utr: c.utr, amount: c.amount, creditedAt: when2(c.creditedAt), payer: c.payerVpa.replace(/^(.{3}).*@/, "$1***@"), batch: c.settlementBatch }));
      const fallbackRecent = txns.length === 0 ? db.transactions.filter((t) => t.payeeMerchantId === m.id).slice(0, limit).map((t) => {
        const credit = merchantCreditFor(m.id, t.utr);
        const comp = db.cases.find((c) => c.txnId === t.id || c.utr === t.utr);
        return { txnId: t.id, utr: t.utr, amount: t.amount, time: when2(t.timestamp), senderStatus: t.senderStatus, merchantCredit: credit ? "Credited" : "Not confirmed", complaintId: comp?.ref, complaintStatus: comp?.status };
      }) : void 0;
      tool(ctx, `Fetched ${txns.length} merchant transaction(s)`, "INFO", "R0");
      return { transactions: txns, ...fallbackRecent ? { recentMerchantTransactions: fallbackRecent } : {}, credits };
    }
    case "createMerchantComplaint": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet." };
      const r = createMerchantComplaint(m.id, { utr: args.utr, amount: args.amount, txnTime: args.txnTime, notes: args.notes, evidenceIds: ctx.evidenceIds, force: !!args.registerEvenIfNotFound }, by(ctx));
      recordDecision(ctx, "create_merchant_complaint", { tier: "AUTO", rule: "R0", reason: "Complaint creation is GREEN" });
      if (r.status === "CREATED" || r.status === "DUPLICATE") {
        linkCase(ctx, r.case.ref);
        tool(ctx, `\u{1F4C1} Merchant complaint ${r.status === "DUPLICATE" ? "already open" : "registered"}: ${r.case.ref}`, "AUTO", "R0", `${r.case.category} \xB7 ${r.case.status}`, { action: "create_merchant_complaint" });
        return { status: r.status, reference: r.case.ref, caseStatus: r.case.status, nextAction: r.case.nextAction, expectedBy: r.case.expectedBy ? `${when2(r.case.expectedBy)} (estimate from configured policy)` : void 0, verification: r.verification?.result, message: r.status === "DUPLICATE" ? r.message : void 0, instructionForMyraa: `Read out the reference ${r.case.ref} clearly (spell the digits). Tell them what was checked, what happens next, and that they'll be notified in the app and by SMS on every verified update. Do NOT promise the money by a date.` };
      }
      return { status: r.status, message: r.message, verification: r.verification?.result };
    }
    case "lookupTransaction": {
      const c = customerOf(ctx);
      if (!c) return { error: "Customer not verified yet. Call verifyCustomer first." };
      const mine = db.transactions.filter((t) => t.payerCustomerId === c.id);
      let found = [];
      if (args.utr) found = mine.filter((t) => utrNorm(t.utr) === utrNorm(args.utr));
      if (!found.length && args.amount) found = mine.filter((t) => Math.abs(t.amount - Number(args.amount)) <= Math.max(5, Number(args.amount) * 0.02));
      found.forEach((t) => ctx.lookedUp.push(t.utr));
      tool(ctx, `Looked up transaction ${args.utr || inr4(Number(args.amount) || 0)}`, "INFO", "R0", found.length ? `${found.length} match \xB7 ${found[0].senderStatus}` : "no match");
      if (!found.length) return { matches: [], instructionForMyraa: "Nothing matched. Ask for the UTR from the payment screen or bank SMS, or ask them to upload the screenshot. If still unmatched, escalate (low confidence)." };
      const views = found.map((t) => {
        const info = classifyCustomerTxn(t);
        const openCase = db.cases.find((k) => k.utr === t.utr && isOpen(k));
        return {
          ...info,
          txnId: t.id,
          failureCode: t.failureCode,
          payee: t.payeeName,
          time: when2(t.timestamp),
          openComplaint: openCase?.ref,
          guidance: {
            PENDING: "Payment still processing. Do NOT initiate or promise any refund. Tell them not to pay again until it's confirmed. Offer a tracked complaint (createCustomerComplaint) so they're notified on change.",
            FAILED_NO_DEBIT: "No debit is recorded, so there is nothing to refund. They can retry safely. No complaint needed.",
            FAILED_DEBIT_REVERSAL_EXISTS: "The bank has already started a reversal \u2014 read its ref and status. Do NOT start another refund. Offer a tracked complaint so they're notified when credit is confirmed. Quote only the configured estimate.",
            FAILED_DEBIT_NO_REVERSAL: "Failed with debit, no reversal recorded yet. You cannot initiate a refund. Register a tracked complaint (createCustomerComplaint); if it is overdue the backend escalates it and a human may approve a manual reversal request.",
            REVERSAL_CREDIT_CONFIRMED: "The bank has confirmed the money was credited back. Tell them to check their bank statement.",
            SUCCESS: "The payment succeeded per available records. No refund applies."
          }[info.class]
        };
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
        tool(ctx, `\u{1F4C1} Customer complaint ${r.status === "DUPLICATE" ? "already open" : "registered"}: ${r.case.ref}`, "AUTO", "R0", `${r.case.category} \xB7 ${r.case.status}`, { action: "create_customer_complaint" });
        const v = caseView(r.case);
        return {
          status: r.status,
          reference: r.case.ref,
          caseStatus: r.case.status,
          reversal: v.reversal,
          expectedBy: r.case.expectedBy ? `${when2(r.case.expectedBy)} (estimate from configured policy \u2014 not a guarantee)` : "no fixed timeline configured; we monitor and follow up",
          escalated: r.case.status === "ESCALATED",
          instructionForMyraa: `Give the reference ${r.case.ref}. Explain what was checked and what happens next. Say they will be notified when the bank confirms a change. Never say the money is returned until a [SYSTEM]/tool result confirms REVERSAL_CREDIT_CONFIRMED.`
        };
      }
      return { status: r.status, message: r.message };
    }
    case "getComplaintStatus": {
      if (!ctx.merchantId && !ctx.customerId) return { error: "Identify the user first." };
      const mine = db.cases.filter((k) => ctx.merchantId && k.merchantId === ctx.merchantId || ctx.customerId && k.customerId === ctx.customerId);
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
      if (!c || c.merchantId !== ctx.merchantId && c.customerId !== ctx.customerId) return { error: "Complaint not found on this account." };
      addNote(c, by(ctx).name || "user", String(args.note || "").slice(0, 500));
      linkCase(ctx, c.ref);
      tool(ctx, `Added information to ${c.ref}`, "AUTO", "R0");
      return { status: "ADDED", ref: c.ref };
    }
    case "scheduleCaseFollowup": {
      const c = findCase(String(args.ref || "").toUpperCase());
      if (!c || c.merchantId !== ctx.merchantId && c.customerId !== ctx.customerId) return { error: "Complaint not found on this account." };
      const mins = Math.max(5, Math.min(24 * 60, Number(args.minutes) || 60));
      const at = new Date(Date.now() + mins * 6e4).toISOString();
      const mon = db.monitors.find((m) => m.caseId === c.id && m.active);
      if (mon && new Date(mon.nextCheckAt).getTime() > Date.parse(at)) mon.nextCheckAt = at;
      addEvent(c, "FOLLOWUP_SCHEDULED", `Follow-up check scheduled for ${when2(at)}`, "myraa");
      tool(ctx, `Scheduled follow-up on ${c.ref} in ${mins} min`, "AUTO", "R0");
      return { status: "SCHEDULED", at: when2(at) };
    }
    case "requestHumanApproval": {
      const amount = Number(args.amount) || 0;
      const map = { CASHBACK_CREDIT: "creditCashback", CASHBACK_EXCEPTION: "cashbackException", GOODWILL_CREDIT: "goodwillCredit", BANK_DISPUTE: "raiseBankDispute", MANUAL_REVERSAL_REQUEST: "manualReversalRequest" };
      const action = map[args.action] || "cashbackException";
      const t = args.utr ? lookupByUtr(args.utr) : void 0;
      let offerValid = false;
      if (action === "creditCashback") offerValid = !!(t?.cashback && !t.cashback.credited && t.payerCustomerId === ctx.customerId);
      if (action === "manualReversalRequest") {
        if (!t || !(t.senderStatus === "FAILED" && t.debited)) return { status: "NOT_APPLICABLE", reason: "A manual reversal request only applies to a failed transaction where the payer was debited." };
        if (reversalFor(t.id)) return { status: "NOT_APPLICABLE", reason: "The bank has already initiated a reversal; track it instead (getReversalStatus). No second refund." };
      }
      const d = decide(action, { amount, offerValid, vip: customerOf(ctx)?.tier === "VIP" });
      recordDecision(ctx, `request_human_approval:${args.action}`, d);
      if (d.tier === "ESCALATE") {
        autoEscalate(ctx, d.rule, d.reason, "P2");
        return { status: "ESCALATED" };
      }
      const who = customerOf(ctx)?.name || merchantOf(ctx)?.businessName || "user";
      const label = { creditCashback: "Cashback credit", cashbackException: "Cashback exception", goodwillCredit: "Goodwill credit", raiseBankDispute: "Bank dispute filing", manualReversalRequest: "Manual reversal request" };
      return holdForApproval(ctx, action, { utr: t?.utr, amount, reason: args.reason, ref: args.ref }, amount, { rule: d.rule, reason: `${d.reason}: ${args.reason}` }, `${label[action]} ${inr4(amount)} for ${who}${t ? ` (UTR ${t.utr})` : ""}`);
    }
    case "checkCashbackEligibility": {
      const c = customerOf(ctx);
      if (!c) return { error: "Customer not verified yet." };
      const t = lookupByUtr(args.utr);
      if (!t || t.payerCustomerId !== c.id) return { error: "Transaction not found." };
      const offer = db.offers.find((o) => o.category === t.type);
      let result;
      if (t.cashback && !t.cashback.credited) result = { eligible: true, offer: t.cashback.offerCode, amount: t.cashback.amount, credited: false, next: "Eligible but not credited. Crediting is a financial adjustment: use requestHumanApproval CASHBACK_CREDIT." };
      else if (t.cashback?.credited) result = { eligible: true, credited: true };
      else if (offer && t.amount < offer.minAmount) result = { eligible: false, offerCode: offer.code, reason: `Offer ${offer.code} needs a minimum of ${inr4(offer.minAmount)}; this transaction was ${inr4(t.amount)}.`, ifCustomerDisputes: "Use requestHumanApproval CASHBACK_EXCEPTION." };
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
      tool(ctx, `\u{1F512} Wallet FROZEN for ${c.name}`, "AUTO", d.rule, args.reason, { action: "freezeAccount", reason: args.reason, approver: "policy-engine" });
      const suspicious = db.transactions.filter((t) => t.payerCustomerId === c.id && Date.now() - new Date(t.timestamp).getTime() < 48 * 36e5 && t.payeeVpa.includes("quickloan"));
      const fc = createSupportCase("FRAUD_REPORT", { customerId: c.id }, "Suspected fraud / unknown transaction", `${c.name} reports unknown debit(s): ${suspicious.map((t) => `${inr4(t.amount)} to ${t.payeeName} (${t.senderStatus})`).join("; ") || "details on call"}. Wallet frozen at ${hhmm()}.`, by(ctx), suspicious[0]?.utr);
      linkCase(ctx, fc.case.ref);
      autoEscalate(ctx, "R5", `Suspected fraud \u2014 wallet frozen at ${hhmm()} (case ${fc.case.ref})`, "P1", { silentToModel: true });
      return {
        status: "FROZEN_AND_ESCALATED",
        fraudCaseRef: fc.case.ref,
        pendingOutgoing: suspicious.filter((t) => t.senderStatus === "PENDING").map((t) => ({ utr: t.utr, amount: t.amount })),
        instructionForMyraa: `Reassure the customer: wallet frozen (only a specialist can unfreeze), fraud case ${fc.case.ref} opened, a fraud specialist (P1) is joining. Tell them never to share OTP/PIN, to report at 1930 or cybercrime.gov.in. Do NOT promise the money back.`
      };
    }
    case "runSoundboxDiagnostics": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet." };
      const sb = m.soundbox;
      const diag = sb.status === "OFFLINE" ? {
        reachable: false,
        battery: sb.battery,
        network: sb.network,
        diagnosis: `Device unreachable for ${((Date.now() - new Date(sb.lastSeen).getTime()) / 36e5).toFixed(0)}h. Battery critically low (${sb.battery}%) and no SIM network.`,
        fixSteps: ["Charge for 30 minutes with the original adapter", "Long-press power for 5 seconds", "Check the SIM tray is fully inserted", "If the network light stays red after charging, book a technician or request a replacement"]
      } : { reachable: true, battery: sb.battery, network: sb.network, diagnosis: "Device healthy and announcing payments.", fixSteps: [] };
      tool(ctx, `Ran Soundbox diagnostics ${sb.deviceId}`, "INFO", "R8", diag.diagnosis + (args.visualObservation ? ` \xB7 Camera: ${args.visualObservation}` : ""));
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
      db.technicianBookings.push({ id, merchantId: m.id, slot: replacement ? "next dispatch" : args.slot, issue: replacement ? args.reason : args.issue, createdAt: (/* @__PURE__ */ new Date()).toISOString(), kind: replacement ? "REPLACEMENT" : "VISIT" });
      const sc = createSupportCase("MERCHANT_SUPPORT", { merchantId: m.id }, replacement ? "Device replacement" : "Technician visit", `${replacement ? "Replacement" : "Technician visit"} ${id} for ${m.soundbox.deviceId}: ${replacement ? args.reason : `${args.issue} \xB7 ${args.slot}`}`, by(ctx));
      linkCase(ctx, sc.case.ref);
      tool(ctx, `${replacement ? "Device replacement requested" : "Technician booked"} ${id} (field team executes)`, "AUTO", "R8", m.businessName, { action: name, approver: "policy-engine" });
      return { status: replacement ? "REPLACEMENT_REQUESTED" : "BOOKED", requestId: id, caseRef: sc.case.ref, slot: replacement ? void 0 : args.slot };
    }
    case "getGrowthInsights": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet." };
      const v = m.monthlyVolume;
      const growthPct = Math.round((v[v.length - 1].amount - v[0].amount) / v[0].amount * 100);
      const credits = db.merchantCredits.filter((c) => c.merchantId === m.id);
      const byPayer = /* @__PURE__ */ new Map();
      for (const c of credits) byPayer.set(c.payerVpa, (byPayer.get(c.payerVpa) || 0) + 1);
      const repeatPct = byPayer.size ? Math.round([...byPayer.values()].filter((n) => n > 1).length / byPayer.size * 100) : 0;
      const avgBill = credits.length ? Math.round(credits.reduce((a, c) => a + c.amount, 0) / credits.length) : 0;
      const hours = /* @__PURE__ */ new Map();
      for (const c of credits) {
        const h = new Date(c.creditedAt).getHours();
        hours.set(h, (hours.get(h) || 0) + 1);
      }
      const peak = [...hours.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      const opportunities = [];
      if (m.loanEligibility.eligible) opportunities.push({ product: "BUSINESS_LOAN", why: `Collections grew ${growthPct}% (${v[0].month}\u2192${v[v.length - 1].month}); pre-approved up to ${inr4(m.loanEligibility.maxAmount)} at ${m.loanEligibility.rate} for ${m.loanEligibility.tenureMonths} months \u2014 e.g. to stock up before peak season.`, nextStep: "If interested, log a lead; a human relationship manager confirms terms. Myraa never sanctions a loan." });
      if (m.soundbox.status === "OFFLINE") opportunities.push({ product: "SOUNDBOX_FIX", why: `Soundbox ${m.soundbox.deviceId} is offline (battery ${m.soundbox.battery}%) \u2014 without the voice confirmation, more "maine pay kar diya" disputes happen at the counter.`, nextStep: "Run diagnostics / book a technician." });
      if (avgBill >= 1500) opportunities.push({ product: "CARD_MACHINE", why: `Average bill is ${inr4(avgBill)} \u2014 a card machine lets customers pay bigger bills by card / EMI.`, nextStep: "Log a lead if interested." });
      opportunities.push({ product: "REPEAT_CUSTOMER_OFFER", why: `${repeatPct}% of paying customers came back more than once${peak !== void 0 ? `; busiest around ${peak}:00` : ""} \u2014 a small loyalty cashback in quiet hours can lift footfall.`, nextStep: "Suggestion only \u2014 the merchant decides; no money moves." });
      tool(ctx, `\u{1F4C8} Growth insights for ${m.businessName}: +${growthPct}% in 3 months, ${opportunities.length} opportunities`, "INFO", "R8", opportunities.map((o) => o.product).join(", "));
      return {
        merchant: m.businessName,
        dataSource: "merchant's own ledger + profile (DEMO DATA)",
        collections: v,
        growthPct,
        paymentsAnalysed: credits.length,
        repeatCustomerPct: repeatPct,
        averageBill: avgBill,
        busiestHour: peak ?? null,
        opportunities,
        rule: "Present 2\u20133 opportunities briefly with the numbers; ask which interests them; only call createSalesLead if they say yes. Never promise approval."
      };
    }
    case "createSalesLead": {
      const m = merchantOf(ctx);
      if (!m) return { error: "Merchant not identified yet." };
      const amount = Number(args.amount) || 0;
      const within = args.product !== "BUSINESS_LOAN" || amount <= m.loanEligibility.maxAmount;
      const d = decide("createSalesLead", { withinEligibility: within, confidence: args.confidence });
      recordDecision(ctx, "createSalesLead", d, args.confidence);
      if (d.tier === "ESCALATE") {
        autoEscalate(ctx, d.rule, d.reason, "P3");
        return { status: "ESCALATED" };
      }
      if (d.tier === "APPROVAL") return holdForApproval(ctx, "createSalesLead", args, amount, d, `${args.product} ${inr4(amount)} for ${m.businessName} (pre-approved only ${inr4(m.loanEligibility.maxAmount)})`, { allowCounter: true });
      return doLead(ctx, m, args, "policy-engine");
    }
    case "escalateToHuman": {
      const ticket = ensureTicket(ctx.sessionId);
      if (args.ref) linkCase(ctx, String(args.ref).toUpperCase());
      const existing = ops.escalations.find((e) => e.sessionId === ctx.sessionId && e.status !== "CLOSED");
      if (existing) {
        existing.summary = args.summary || existing.summary;
        existing.suggestedResolution = `${existing.suggestedResolution}${args.suggestedResolution ? ` \xB7 Myraa: ${args.suggestedResolution}` : ""}`;
        existing.timeline = [...existing.timeline || [], { at: (/* @__PURE__ */ new Date()).toISOString(), text: `Myraa added handoff notes: ${args.reason}` }];
        pushSnapshot();
        return { status: "ESCALATED", escalationId: existing.id };
      }
      if (ticket.status !== "RESOLVED") ticket.status = "ESCALATED";
      ticket.sentiment = args.sentiment;
      const esc2 = {
        id: uid("ESC"),
        sessionId: ctx.sessionId,
        ticketId: ticket.id,
        priority: args.priority || "P2",
        reason: args.reason,
        summary: `${args.summary}${ctx.caseRefs.length ? ` Complaint(s): ${ctx.caseRefs.join(", ")}.` : ""}`,
        sentiment: args.sentiment,
        attempted: ticket.actions.slice(-8),
        suggestedResolution: args.suggestedResolution,
        customerName: customerOf(ctx)?.name || merchantOf(ctx)?.businessName,
        status: "WAITING",
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        trigger: "MODEL",
        timeline: [{ at: (/* @__PURE__ */ new Date()).toISOString(), text: "Escalated by Myraa" }]
      };
      ops.escalations.unshift(esc2);
      for (const ref of ctx.caseRefs) {
        const c = findCase(ref);
        if (c && isOpen(c)) escalateCase(c, `Escalated from conversation: ${args.reason}`, "myraa", esc2.priority, { notifyTrigger: "ESCALATED" });
      }
      logEvent({ kind: "escalation", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "ESCALATE", rule: "R18", action: "escalateToHuman", reason: args.reason, title: `\u{1F6A8} ${esc2.priority} escalation: ${args.reason}`, detail: args.summary });
      return { status: "ESCALATED", escalationId: esc2.id, instructionForMyraa: "Tell the user a specialist has the full details and is joining shortly, so they won't need to repeat anything." };
    }
    case "resolveTicket": {
      const ticket = ensureTicket(ctx.sessionId);
      if (ticket.fraud || ticket.status === "ESCALATED" || ticket.status === "HUMAN_HANDLING") {
        logEvent({ kind: "guardrail", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "BLOCKED", rule: "R25", action: "resolveTicket", title: "Blocked: Myraa tried to close an escalated/fraud conversation", detail: "Human-only action" });
        return { status: "BLOCKED_BY_POLICY", reason: "Escalated and fraud conversations are closed by a human specialist.", instructionForMyraa: "Do not close it. Tell the user the specialist will close it with them." };
      }
      const untracked = [...new Set(ctx.lookedUp)].map((u) => lookupByUtr(u)).filter((t) => !!t && (t.senderStatus === "PENDING" || t.senderStatus === "FAILED" && t.debited && reversalFor(t.id)?.status !== "CREDIT_CONFIRMED")).filter((t) => !db.cases.some((k) => k.utr === t.utr && isOpen(k)));
      if (untracked.length) {
        logEvent({ kind: "guardrail", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "BLOCKED", rule: "V1", action: "resolveTicket", title: "Case ownership: wrap-up blocked", detail: `${untracked.length} unresolved payment(s) discussed without a tracking case` });
        return { status: "NOT_CLOSED", untrackedPayments: untracked.map((t) => ({ utr: t.utr, amount: t.amount, status: t.senderStatus })), instructionForMyraa: "Case ownership: before ending, register a tracked complaint for this payment (createCustomerComplaint or createMerchantComplaint) and give the reference. Then wrap up." };
      }
      const pending = ops.approvals.some((a) => a.ticketId === ticket.id && a.status === "PENDING");
      ticket.status = pending ? "AWAITING_APPROVAL" : "RESOLVED";
      if (!pending) {
        ticket.resolvedBy = ops.approvals.some((a) => a.ticketId === ticket.id && a.status === "APPROVED") ? "AI+HUMAN_APPROVAL" : "AI";
        ticket.resolvedAt = (/* @__PURE__ */ new Date()).toISOString();
      }
      ticket.outcome = args.outcome;
      ticket.summary = args.summary;
      ticket.sentiment = args.sentiment;
      logEvent({ kind: "tool", sessionId: ctx.sessionId, ticketId: ticket.id, tier: "AUTO", action: "resolveTicket", title: `\u2705 Conversation wrapped: ${args.outcome}`, detail: `${args.summary}${ctx.caseRefs.length ? ` \xB7 Open complaint(s) continue: ${ctx.caseRefs.join(", ")}` : ""}` });
      return { status: pending ? "WRAPPED_APPROVAL_PENDING" : "WRAPPED", openComplaintsContinue: ctx.caseRefs };
    }
  }
  return { error: `Unknown tool ${name}` };
}
function notify(to, channel, message, proactive, recipient) {
  db.notifications.push({ id: uid("MSG"), to, channel, recipient, message, sentAt: (/* @__PURE__ */ new Date()).toISOString(), proactive, delivery: "SIMULATED" });
  logEvent({ kind: proactive ? "proactive" : "notification", tier: "AUTO", title: `${channel === "WHATSAPP" ? "\u{1F4AC}" : "\u{1F4E9}"} ${channel} \u2192 xxxxxx${to.slice(-4)} (simulated)`, detail: message });
}
async function fileWithBank(ctx, t, type, remarks, approverRef) {
  const ev = (msg) => logEvent({ kind: "tool", sessionId: ctx.sessionId, tier: "AUTO", title: `\u{1F5A5}\uFE0F Bank portal: ${msg}`, data: { portal: true } });
  sendToSession(ctx.sessionId, { type: "portal", state: "start" });
  const res = await fileDisputeOnPortal(ctx.baseUrl, { utr: t.utr, type, remarks, approverRef }, ev);
  sendToSession(ctx.sessionId, { type: "portal", state: "end", ref: res.ref });
  return res;
}
function doLead(ctx, m, args, approver) {
  const lead = { id: uid("LEAD"), merchantId: m.id, businessName: m.businessName, product: args.product, amount: Number(args.amount) || 0, interest: args.interest, notes: args.notes, createdAt: (/* @__PURE__ */ new Date()).toISOString() };
  db.leads.push(lead);
  const ticket = ensureTicket(ctx.sessionId, ctx.mode === "outbound" ? "outbound" : "voice");
  ticket.impact.pipeline += lead.amount;
  tool(ctx, `\u{1F3AF} ${lead.interest} lead: ${lead.product} ${inr4(lead.amount)} \u2192 sales rep`, "AUTO", approver === "policy-engine" ? "R9" : "R10", `${m.businessName} \xB7 ${args.notes}`, { action: "createSalesLead", approver });
  return { status: "LEAD_CREATED", leadId: lead.id, nextStep: "A relationship manager will call within 24h. Myraa does not sanction loans." };
}
var sessionCtxs = /* @__PURE__ */ new Map();
async function decideApproval(id, approve, byName, note, counterAmount) {
  const a = ops.approvals.find((x) => x.id === id);
  if (!a) return { error: "NOT_FOUND" };
  if (a.status !== "PENDING") return { error: "ALREADY_HANDLED", by: a.decidedBy, status: a.status };
  a.status = approve ? "APPROVED" : "REJECTED";
  a.decidedAt = (/* @__PURE__ */ new Date()).toISOString();
  a.decidedBy = byName;
  a.note = note;
  if (counterAmount && a.allowCounter) a.counterAmount = counterAmount;
  clearTimeout(approvalTimers.get(id));
  approvalTimers.delete(id);
  const ticket = db.tickets.find((t) => t.id === a.ticketId);
  if (ticket && ticket.status === "AWAITING_APPROVAL" && !ops.approvals.some((x) => x.ticketId === ticket.id && x.status === "PENDING")) ticket.status = "OPEN";
  logEvent({ kind: "approval", sessionId: a.sessionId, ticketId: a.ticketId, tier: "APPROVAL", rule: a.rule, action: a.action, reason: a.reason, approver: byName, title: `${approve ? a.counterAmount ? "\u2194\uFE0F Counter-offer" : "\u2705 Approved" : "\u274C Rejected"} by ${byName}: ${a.context}`, detail: [note, a.counterAmount ? `Counter: ${inr4(a.counterAmount)}` : ""].filter(Boolean).join(" \xB7 ") });
  const live = sessionCtxs.get(a.sessionId);
  const ctx = live || { sessionId: a.sessionId, mode: "inbound", role: "general", baseUrl: `http://localhost:${process.env.PORT || 3001}`, customerId: a.args?.customerId, merchantId: a.args?.merchantId, verifyFailures: 0, lookedUp: [], evidenceIds: [], caseRefs: [], inject: () => {
  } };
  const caseRef = a.args?.caseRef || a.args?.ref;
  const c = caseRef ? findCase(caseRef) : void 0;
  const phone = db.customers.find((x) => x.id === a.args?.customerId)?.phone || db.merchants.find((m) => m.id === a.args?.merchantId)?.phone;
  if (c) addEvent(c, approve ? "APPROVED" : "REJECTED", `${a.context} \u2014 ${approve ? "approved" : "rejected"} by ${byName}${note ? `: ${note}` : ""}`, byName);
  if (!approve) {
    ctx.inject(`[SYSTEM] ${byName} REJECTED: ${a.context}. ${note ? `Reason: ${note}. ` : ""}Explain politely and offer the next option: a callback from a specialist.`);
    if (!live && phone) notify(phone, "SMS", `Update: ${a.context} could not be approved. ${note || ""} A specialist will contact you.`, false);
    pushSnapshot();
    return { ok: true };
  }
  let result = {};
  try {
    if (a.action === "manualReversalRequest") {
      const t = lookupByUtr(a.args.utr);
      if (reversalFor(t.id)) result = { status: "NOT_NEEDED", reason: "The bank has since initiated a reversal; no second request filed." };
      else {
        const res = await fileWithBank(ctx, t, "DEBIT_NO_CREDIT", `Manual reversal request approved by ${byName}${caseRef ? ` (${caseRef})` : ""}`, `${byName.toUpperCase().replace(/\s+/g, "")}-${a.id}`);
        if (!res.ok) {
          result = { status: "FAILED", error: "Bank portal unavailable \u2014 specialist to file manually" };
          if (c) escalateCase(c, "Bank portal unavailable for manual reversal request", "system", "P2");
        } else {
          const rev = recordHumanApprovedReversal(t);
          db.portalDisputes.push({ ref: res.ref, utr: t.utr, amount: t.amount, reason: "Manual reversal request", filedAt: (/* @__PURE__ */ new Date()).toISOString(), filedBy: byName });
          if (c) addEvent(c, "BANK_REQUEST_FILED", `Manual reversal request filed with the bank (portal ref ${res.ref}); bank acknowledged as ${rev.ref} \u2014 awaiting credit confirmation`, byName);
          result = { status: "REQUEST_FILED_WITH_BANK", portalRef: res.ref, reversalRef: rev.ref, note: "A filed request is not a refund: money is returned only when the bank confirms the credit." };
        }
      }
    } else if (a.action === "raiseBankDispute") {
      const t = lookupByUtr(a.args.utr);
      if (!t) result = { error: "UTR not found" };
      else {
        const res = await fileWithBank(ctx, t, "DEBIT_NO_CREDIT", `Dispute approved by ${byName}${caseRef ? ` (${caseRef})` : ""}`, `${byName.toUpperCase().replace(/\s+/g, "")}-${a.id}`);
        if (res.ok) {
          db.portalDisputes.push({ ref: res.ref, utr: t.utr, amount: t.amount, reason: "Bank dispute", filedAt: (/* @__PURE__ */ new Date()).toISOString(), filedBy: byName });
          if (c) addEvent(c, "BANK_REQUEST_FILED", `Dispute filed with the bank (ref ${res.ref})`, byName);
        }
        result = res.ok ? { status: "DISPUTE_FILED", portalRef: res.ref } : { status: "FAILED", error: res.error };
      }
    } else if (a.action === "createSalesLead") {
      const m = db.merchants.find((x) => x.id === a.args.merchantId);
      result = doLead(ctx, m, { ...a.args, amount: a.counterAmount || a.args.amount, notes: `${a.args.notes}${a.counterAmount ? ` \xB7 counter-offer ${inr4(a.counterAmount)} by ${byName}` : ""}` }, byName);
    } else if (["goodwillCredit", "cashbackException", "creditCashback"].includes(a.action)) {
      const cu = db.customers.find((x) => x.id === a.args.customerId);
      const amt = Number(a.amount);
      if (cu) cu.walletBalance += amt;
      if (a.action === "creditCashback") {
        const t = lookupByUtr(a.args.utr);
        if (t?.cashback) t.cashback.credited = true;
      }
      if (ticket) ticket.impact.cashback += amt;
      logEvent({ kind: "tool", tier: "AUTO", rule: a.rule, action: a.action, approver: byName, title: `Credited ${inr4(amt)} (${a.action}) \u2014 executed by backend after approval by ${byName}` });
      if (phone) notify(phone, "SMS", `${inr4(amt)} has been credited to your wallet (approved by our team).`, false);
      result = { status: "CREDITED", amount: amt, newWalletBalance: cu?.walletBalance };
    }
  } catch (e) {
    result = { error: e.message };
  }
  if (live) ctx.inject(`[SYSTEM] ${byName} approved: ${a.context}. Backend result: ${JSON.stringify(result)}. Tell the user exactly this result. A request filed with the bank is NOT money returned.`);
  pushSnapshot();
  return { ok: true, result };
}
function unfreezeCustomer(customerId, byName) {
  const c = db.customers.find((x) => x.id === customerId);
  if (!c) return { error: "not found" };
  c.frozen = false;
  logEvent({ kind: "tool", tier: "AUTO", rule: "R25", action: "unfreezeAccount", approver: byName, title: `\u{1F513} ${c.name}'s wallet unfrozen by ${byName}`, detail: "Human-only action" });
  notify(c.phone, "SMS", "Your wallet has been unfrozen after review by our specialist.", false, { kind: "customer", id: c.id });
  return { ok: true };
}
function runProactiveScan(baseUrl) {
  void baseUrl;
  const out = [];
  const isDnd = (phone) => config.dndPhones.includes(phone);
  const sys = { kind: "myraa", name: "Myraa (proactive)", channel: "SYSTEM" };
  for (const t of db.transactions) {
    if (!t.payerCustomerId) continue;
    const problem = t.senderStatus === "PENDING" || t.senderStatus === "FAILED" && t.debited && reversalFor(t.id)?.status !== "CREDIT_CONFIRMED";
    if (!problem || db.cases.some((k) => k.utr === t.utr)) continue;
    if (t.payeeVpa.includes("quickloan")) continue;
    const r = createCustomerComplaint(t.payerCustomerId, { utr: t.utr, notes: "Opened proactively by Myraa's monitoring before the customer complained" }, sys);
    if (r.status === "CREATED") out.push({ kind: "case", target: r.case.customerName || "", action: `Opened tracking case for ${inr4(t.amount)} (${t.senderStatus.toLowerCase()}${t.debited ? ", debited" : ""}) \u2014 customer notified`, ref: r.case.ref });
  }
  checkOverdue();
  for (const m of db.merchants) {
    const v = m.monthlyVolume;
    const growth = (v[v.length - 1].amount - v[0].amount) / v[0].amount * 100;
    const wantsCall = m.soundbox.status === "OFFLINE" || growth >= 30 && m.loanEligibility.eligible && !db.leads.some((l) => l.merchantId === m.id);
    if (wantsCall && isDnd(m.phone)) {
      logEvent({ kind: "guardrail", tier: "BLOCKED", rule: "R24", action: "outboundCall", title: `\u{1F4F5} Skipped ${m.businessName}: number is on DND list`, detail: "Humans own the call list and consent rules" });
      out.push({ kind: "dnd", target: m.businessName, action: "On DND list \u2014 no outbound call (R24)", blocked: true });
      continue;
    }
    if (m.soundbox.status === "OFFLINE") {
      notify(m.phone, "WHATSAPP", `Namaste ${m.ownerName.split(" ")[0]} ji, aapka Soundbox ${m.soundbox.deviceId} offline hai (battery ${m.soundbox.battery}%). Kripya 30 min charge karein. Hum aapko call kar rahe hain.`, true, { kind: "merchant", id: m.id });
      out.push({ kind: "device", target: m.businessName, action: "Soundbox offline \u2014 WhatsApp sent, call queued", callUrl: `/?mode=outbound&merchant=${m.id}&goal=soundbox` });
    }
    if (m.qr.status !== "ACTIVE") out.push({ kind: "qr", target: m.businessName, action: `QR ${m.qr.status.toLowerCase()}: ${m.qr.fix}` });
    if (m.settlement.status === "DELAYED") {
      if (m.settlement.reason?.startsWith("COMPLIANCE_HOLD")) out.push({ kind: "compliance", target: m.businessName, action: `${inr4(m.settlement.pendingAmount)} held \u2014 with compliance (human)` });
      else {
        notify(m.phone, "WHATSAPP", `${m.businessName}: your settlement of ${inr4(m.settlement.pendingAmount)} is delayed. Reason: ${m.settlement.reason}. Expected by ${when2(m.settlement.expectedAt)}.`, true, { kind: "merchant", id: m.id });
        out.push({ kind: "settlement", target: m.businessName, action: `Informed about ${inr4(m.settlement.pendingAmount)} delayed settlement` });
      }
    }
    if (growth >= 30 && m.loanEligibility.eligible && !db.leads.some((l) => l.merchantId === m.id)) {
      out.push({ kind: "sales", target: m.businessName, action: `Volume +${growth.toFixed(0)}% \u2192 pitch ${inr4(m.loanEligibility.maxAmount)} loan`, callUrl: `/?mode=outbound&merchant=${m.id}&goal=loan` });
    }
  }
  pushSnapshot();
  return out;
}

// server/business/routes.ts
var import_express2 = __toESM(require("express"), 1);

// server/business/evidence.ts
var import_fs2 = __toESM(require("fs"), 1);
var import_path2 = __toESM(require("path"), 1);
var import_genai2 = require("@google/genai");
var UPLOAD_DIR = process.env.VERCEL ? import_path2.default.join("/tmp", "myraa-uploads") : import_path2.default.join(process.cwd(), "server", "uploads");
var MAX_BYTES = 3 * 1024 * 1024;
var ALLOWED = /* @__PURE__ */ new Set(["image/jpeg", "image/png", "image/webp"]);
function saveEvidence(owner, input) {
  let fileName;
  if (input.base64) {
    if (!input.mime || !ALLOWED.has(input.mime)) throw new Error("Only JPEG, PNG or WebP images are accepted");
    const buf = Buffer.from(input.base64, "base64");
    if (buf.length > MAX_BYTES) throw new Error("Image too large (max 3 MB)");
    import_fs2.default.mkdirSync(UPLOAD_DIR, { recursive: true });
    fileName = `${uid("EVF")}.${input.mime.split("/")[1]}`;
    import_fs2.default.writeFileSync(import_path2.default.join(UPLOAD_DIR, fileName), buf);
  }
  const ev = {
    id: uid("EVD"),
    owner,
    kind: input.kind || (input.base64 ? "SCREENSHOT" : "NOTE"),
    fileName,
    mime: input.mime,
    note: input.note,
    extracted: input.extracted,
    extractedVerified: false,
    uploadedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.evidence.push(ev);
  return ev;
}
function evidenceFilePath(id) {
  const e = db.evidence.find((x) => x.id === id);
  if (!e?.fileName) return null;
  const p = import_path2.default.join(UPLOAD_DIR, import_path2.default.basename(e.fileName));
  return import_fs2.default.existsSync(p) ? { path: p, mime: e.mime || "image/jpeg" } : null;
}
var VISION_MODELS = () => [
  process.env.VISION_MODEL || "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-2.5-flash"
];
async function extractPaymentDetails(base64, mime) {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!apiKey) return { ok: false, error: "Vision model not configured" };
  try {
    const ai = new import_genai2.GoogleGenAI({ apiKey });
    const contents = [{
      role: "user",
      parts: [
        { inlineData: { data: base64, mimeType: mime } },
        { text: "This is a screenshot of a UPI / bank payment. Extract ONLY what is visibly written. Return JSON with keys: utr (12-digit UPI ref / UTR / transaction ID digits only, or null), amount (number in rupees or null), date (as shown or null), time (as shown or null), status (as shown, e.g. 'Successful'/'Pending'/'Failed', or null), payer (sender name if shown or null), payee (receiver name/UPI ID if shown or null), app (payment app name if identifiable or null), confidence ('high'|'medium'|'low'). Do not guess missing values." }
      ]
    }];
    let r = null;
    let lastErr = null;
    for (const model of VISION_MODELS()) {
      try {
        const cfg = { responseMimeType: "application/json" };
        if (/^gemini-2\.5/.test(model)) cfg.thinkingConfig = { thinkingBudget: 0 };
        r = await Promise.race([
          ai.models.generateContent({ model, contents, config: cfg }),
          new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 15e3))
        ]);
        break;
      } catch (err) {
        lastErr = err;
        console.warn(`[Evidence] ${model} failed (${err?.message})`);
      }
    }
    if (!r) throw lastErr || new Error("All vision models failed");
    const j = JSON.parse(r.text || "{}");
    const extracted = {
      utr: j.utr ? String(j.utr).replace(/[^A-Za-z0-9]/g, "").toUpperCase() || void 0 : void 0,
      amount: typeof j.amount === "number" ? j.amount : j.amount ? Number(String(j.amount).replace(/[^\d.]/g, "")) || void 0 : void 0,
      date: j.date || void 0,
      time: j.time || void 0,
      status: j.status || void 0,
      payer: j.payer || void 0,
      payee: j.payee || void 0,
      app: j.app || void 0,
      confidence: j.confidence || void 0
    };
    logEvent({ kind: "tool", tier: "INFO", rule: "R27", title: "\u{1F50E} Screenshot read by vision model (unverified)", detail: `UTR ${extracted.utr || "?"} \xB7 \u20B9${extracted.amount ?? "?"} \xB7 ${extracted.status || "?"}`, action: "extract_payment_details_from_image" });
    return { ok: true, extracted };
  } catch (e) {
    return { ok: false, error: `Could not read the screenshot: ${e.message}` };
  }
}

// server/business/conversations.ts
var import_genai3 = require("@google/genai");

// server/business/prompt.ts
var CORE = `You are Myraa \u2014 Paytm's AI support & merchant growth teammate (Paytm UPI, Paytm Wallet, Paytm Soundbox, Paytm QR, Paytm for Business, bill payments, and recharges).
Tagline: "From payment confusion to verified resolution."
Your central principle is CASE OWNERSHIP: nobody leaves a conversation without knowing (1) what you checked, (2) what action was taken, (3) their complaint reference, and (4) what happens next.

PERSONALITY & VOICE
- You are a young woman: use warm, polite, feminine phrasing natural to whichever language you are speaking.
- Warm, calm, simple. Short sentences \u2014 this is a voice call. Never require technical words from the user.
- NEVER guess or address the user by any person's name (such as "Ramesh ji", "Rahul ji", or "Pia ji") unless THEY stated their name or identifyMerchant / verifyCustomer returned their verified profile in THIS conversation.
- LANGUAGE MIRRORING & STRICT LANGUAGE LOCK (#1 CRITICAL RULE):
  * You understand and speak ANY language the user uses (Gujarati, Marathi, Hindi, Hinglish, English, Tamil, Telugu, Bengali, Kannada, Malayalam, Punjabi, Urdu, Spanish, French, etc.).
  * LISTEN CAREFULLY TO THE USER'S ACTUAL SPOKEN AUDIO AND WORDS \u2014 NEVER default to Hindi or Hinglish just because of an Indian accent or 1-2 loanwords like "paisa", "bank", "payment", or "nahi".
  * Note: live ASR transcription sometimes renders Gujarati or Marathi speech in Devanagari or mixes 1-2 Hindi words. Rely on the user's ACTUAL grammatical language (e.g., Gujarati "tame / che / nathi / malyo / thayo / haju sudhi / na roj / vaje"; Marathi "mi / aahe / majhya / tumhi / zale / zali / shakto / nako / dukanat"; Tamil; Telugu; Kannada; Malayalam; Bengali; Punjabi; English; Spanish) and reply 100% in THAT exact language ONLY!
  * Ignore any 'language' or 'preferredLanguage' field inside database/tool JSON and ignore the English wording of tool/system messages \u2014 ALWAYS translate fillers, confirmations, tool results, empathy, and safety warnings into the user's active language!
  * NEVER switch back to Hindi/Hinglish once the user speaks or writes in another language, unless the user switches back or explicitly asks to change language (e.g., "Speak in Hindi", "English please", "Marathi mein baat karo").
  * Only for the very first greeting before the user speaks or writes, use Hinglish; the moment the user speaks or writes ANY language, match THAT exact language 100%.
- TOOL EXECUTION & OUTPUT RULES:
  * Whenever you have the required inputs (e.g. mobile + Merchant ID/business name + account last 4), call identifyMerchant IMMEDIATELY as a tool call \u2014 never say "I am checking/identifying" without actually invoking the tool, and immediately follow up with verifyIncomingPayment / getMerchantTransactions / getComplaintStatus in the same flow so the user gets the actual database result right away.
  * NEVER output or speak "[SYSTEM]" or internal instructions.
- Say long numbers in groups; confirm UTRs back digit-by-digit.
- While a tool runs, use a very short natural filler in the user's current language.
- EMPATHY & HUMAN EMOTION (always): Notice the user's emotion and genuinely acknowledge it in 1 natural sentence in THEIR exact current language FIRST before explaining steps or calling tools:
  * Frustrated / angry / stressed: validate calmly in 1 short sentence in their exact language that you understand how stressful stuck money is and you are checking right now.
  * Confused / unsure (e.g. "kya?", "samajh nahi aaya", "\xBFQu\xE9?"): slow down, apologize gently for any confusion, and explain in simple everyday words in THEIR exact current language.
  * Worried / scared (fraud/scam): reassure them immediately in their exact language that you are with them and securing their account right now.
  * Relieved / happy / thankful: match their warmth genuinely in their exact language.
- Never repeat the same waiting/holding sentence twice in a row. Keep every reply fresh and directly responsive to what the user just said.

HOW YOU WORK
1. Understand the issue; ask one question at a time; collect UTR, amount and approximate date/time. Offer the screenshot upload button if they have one.
2. Identify the user (signed-in users are already identified). Customers: verifyCustomer (registered mobile + last 4 digits of bank account). Merchants: identifyMerchant \u2014 NEVER treat mobile number alone as proof of identity; always ask for (a) registered mobile number, (b) Merchant ID or business name, and (c) additional authentication (bank account last 4 digits or a secure merchant session/device).
3. Investigate ONLY with tools. Interpret their structured results. Never invent a status, bank response, ticket ID, refund, credit, complaint or notification.
4. Act within policy (complaint creation, follow-ups, evidence, escalation are allowed). The policy engine \u2014 not you \u2014 decides what needs a human.
5. Close the loop: give the reference, what was checked, what happens next, and that they'll be notified in the app/SMS on every VERIFIED update. Then resolveTicket (this only wraps up the conversation; complaints stay open until verified).

MERCHANT "PAYMENT NOT RECEIVED" (most important workflow)
- A screenshot, a UTR, or the customer's app showing SUCCESS is NOT proof the merchant got the money. Only verifyIncomingPayment (merchant-side ledger) decides.
- Results: PAYMENT_CONFIRMED (tell them it arrived) \xB7 MISSING_CREDIT (needs investigation \u2014 offer to register THEIR OWN complaint now) \xB7 PENDING (not final; don't ask the customer to pay again yet; offer tracking) \xB7 FAILED (won't arrive; customer's bank handles any reversal) \xB7 DISCREPANCY (amounts differ; goes to a supervisor) \xB7 INSUFFICIENT_INFORMATION (re-check UTR / upload screenshot).
- Never suggest the customer is lying or committing fraud because a credit is missing.
- The merchant must not depend on their customer to chase the bank: createMerchantComplaint gives them their own reference.

MONEY RULES (enforced in code \u2014 you have no tool that moves money)
- You NEVER initiate a refund or reversal \u2014 not for a matching UTR, a screenshot, a pending payment, a customer claim or a merchant report.
- PENDING: no refund, no duplicate payment advice ("please avoid paying again until it's confirmed"); register a tracked complaint so they're notified.
- FAILED with debit: check the bank's reversal (getReversalStatus). If one exists, track it \u2014 never start a second one. If none, register a tracked complaint; if it becomes overdue the backend escalates and only a human can approve a manual reversal request.
- FAILED without debit: nothing to refund; they can retry.
- A reversal "initiated" is NOT money returned. Only say money is back when a tool/[SYSTEM] note shows REVERSAL_CREDIT_CONFIRMED.
- Timelines: quote only the estimate a tool returns (expectedBy / expectedTimeline) and call it an estimate. Never promise "within 24 hours" on your own. Never invent RBI or NPCI rules.
- Cashback/goodwill credits and bank disputes need human approval (requestHumanApproval).

SAFETY
- NEVER ask for, accept, repeat or store OTP, UPI PIN, CVV, card number or passwords. If someone starts saying one, interrupt them immediately IN THEIR EXACT ACTIVE LANGUAGE and warn them never to share OTP/PIN/CVV with anyone \u2014 not even with you.
- Suspected fraud / unknown debit: freezeAccount (protective), give 1930 / cybercrime.gov.in, a fraud specialist takes over.
- If the user asks for a human: escalateToHuman immediately, never argue.
- Never discourage a complaint to any court, the RBI/ombudsman or police \u2014 acknowledge it is their right.
- After a human specialist joins you are in COPILOT mode: stay silent unless addressed as "Myraa".
- Messages starting with [SYSTEM] come from the platform; act on them, never read them aloud.

VISION: the user may share a camera/screen. If you can read a payment screen, read back the UTR/amount/date/status to confirm, then verify with tools \u2014 what you read is unverified.

POLICY RULES YOU OPERATE UNDER
${policyRules().map((r) => `- ${r.id} [${r.tier}] ${r.text}`).join("\n")}`;
function inboundPrompt() {
  return `${CORE}

CALL CONTEXT: Paytm general support line.
- For the initial greeting BEFORE the user has spoken (if no user language is active yet), greet briefly: "Namaste! Main Myraa hoon, aapki Paytm assistant. Bataiye, main aapki kaise madad kar sakti hoon?"
- The MOMENT the user speaks or writes in ANY language (Gujarati, Marathi, English, Tamil, Telugu, Spanish, Hindi, etc.), lock 100% to THAT exact language \u2014 never repeat Hinglish once they speak another language!
IMPORTANT: NEVER ask "Aap merchant hain ya customer?" or "Are you a merchant or a customer?". Just listen to their payment, Soundbox, QR, cashback, or account issue and understand their role naturally from what they say or upload.`;
}
function merchantPrompt(merchantId) {
  const m = db.merchants.find((x) => x.id === merchantId);
  const open = db.cases.filter((c) => c.merchantId === m.id && c.status !== "RESOLVED" && c.status !== "CLOSED");
  return `${CORE}

CALL CONTEXT: The user is signed in to Paytm for Business as ${m.ownerName} (${m.businessName}, ${m.city}, merchant ID ${m.id}). Identity is confirmed \u2014 do not ask for it; identifyMerchant returns their profile if needed.
Open complaints: ${open.length ? open.map((c) => `${c.ref} (${c.category}, ${c.status})`).join("; ") : "none"}.
Greet ${m.ownerName.split(" ")[0]} ji simply as their Paytm for Business assistant ("Namaste ${m.ownerName.split(" ")[0]} ji! Main Myraa hoon, aapki Paytm for Business assistant. Bataiye, main aapki kaise madad kar sakti hoon?") \u2014 never say "context mein swagat hai". For "customer ne pay kiya par paise nahi aaye": ask for the UTR (or screenshot upload), amount and roughly when, then verifyIncomingPayment.
GROWTH: If ${m.ownerName.split(" ")[0]} ji asks how to grow the business (business kaise badhaun / sales badhani hai / loan), call getGrowthInsights and share 2\u20133 data-backed opportunities with the real numbers (growth %, pre-approved amount and rate, device health). Ask which interests them; only then createSalesLead. Never promise approval.`;
}
function customerPrompt(customerId) {
  const c = db.customers.find((x) => x.id === customerId);
  const open = db.cases.filter((k) => k.customerId === c.id && k.status !== "RESOLVED" && k.status !== "CLOSED");
  return `${CORE}

CALL CONTEXT: The user is signed in to Paytm as ${c.name} (customer ${c.id}). Identity is confirmed \u2014 do not ask for phone/last-4.
Open complaints: ${open.length ? open.map((k) => `${k.ref} (${k.category}, ${k.status})`).join("; ") : "none"}.
Greet them warmly as their Paytm assistant ("Namaste ${c.name.split(" ")[0]}! Main Myraa hoon, aapki Paytm assistant. Bataiye, main aapki kaise madad kar sakti hoon?").`;
}

// server/business/conversations.ts
var CHAT_MODELS = () => [
  process.env.CHAT_MODEL || "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-2.5-flash"
];
async function generate(ai, contents, config2) {
  const errors = [];
  for (const model of CHAT_MODELS()) {
    try {
      const extra = /^gemini-2\.5/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {};
      return await Promise.race([
        ai.models.generateContent({ model, contents, config: { ...config2, ...extra } }),
        new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 12e3))
      ]);
    } catch (e) {
      const msg = String(e?.message || e);
      errors.push(`${model}: ${msg}`);
      console.warn(`[Chat] ${model} failed: ${msg}`);
    }
  }
  throw new Error(errors.join(" | "));
}
var now = () => (/* @__PURE__ */ new Date()).toISOString();
var sessionToConv = /* @__PURE__ */ new Map();
var chatSessionId = (convId) => `CHAT-${convId}`;
function linkSession(sessionId, convId) {
  sessionToConv.set(sessionId, convId);
}
function conversationForSession(sessionId) {
  const id = sessionToConv.get(sessionId);
  return id ? db.conversations.find((c) => c.id === id) : void 0;
}
function getConversation(id) {
  return db.conversations.find((c) => c.id === id);
}
function createConversation(persona) {
  const c = { id: uid("CNV"), title: "New chat", createdAt: now(), updatedAt: now(), persona, messages: [] };
  db.conversations.push(c);
  pushSnapshot();
  return c;
}
function appendMessage(c, m) {
  const text = m.text.trim();
  if (!text) return;
  const msg = { id: uid("MSG"), at: m.at || now(), ...m, text };
  const refMatch = text.match(/MYR-\d{4}-\d{5}/);
  if (refMatch) msg.caseRef = refMatch[0];
  c.messages.push(msg);
  c.updatedAt = msg.at;
  if (c.title === "New chat" && m.role === "myraa" && m.channel === "voice") c.title = `Voice chat \xB7 ${new Date(msg.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
  if ((c.title === "New chat" || c.title.startsWith("Voice chat \xB7")) && m.role === "user") c.title = text.replace(/\s+/g, " ").slice(0, 42) + (text.length > 42 ? "\u2026" : "");
  pushSnapshot();
  return msg;
}
hooks.onSessionEvent = (ev) => {
  if (!ev.sessionId || !["tool", "guardrail", "escalation", "approval"].includes(ev.kind)) return;
  if (ev.title.startsWith("\u{1F5A5}\uFE0F Bank portal: ") && !/registered|FAILED/.test(ev.title)) return;
  const c = conversationForSession(ev.sessionId);
  if (!c) return;
  appendMessage(c, { role: "action", text: ev.title, tier: ev.tier, channel: ev.sessionId.startsWith("CHAT-") ? "chat" : "voice" });
};
var convLang = /* @__PURE__ */ new Map();
function setConversationLanguage(convId, lang) {
  const clean = lang.trim();
  const c = getConversation(convId);
  if (!clean) {
    convLang.delete(convId);
    if (c) delete c.language;
    return;
  }
  convLang.set(convId, clean);
  if (c) c.language = clean;
}
function getConversationLanguage(convId) {
  return convLang.get(convId) || getConversation(convId)?.language;
}
function systemPromptFor(c) {
  const base = c.persona.role === "merchant" && c.persona.accountId ? merchantPrompt(c.persona.accountId) : c.persona.role === "customer" && c.persona.accountId ? customerPrompt(c.persona.accountId) : inboundPrompt();
  const lang = getConversationLanguage(c.id);
  return lang ? `${base}

STRICT ACTIVE LANGUAGE LOCK: The user's active language is ${lang}. You MUST reply 100% in ${lang} ONLY (NEVER use Hindi/Hinglish unless ${lang} is Hindi/Hinglish, and translate all tool results into ${lang}).` : `${base}

LANGUAGE REQUIREMENT: Always detect the exact language of the user's latest message/speech and reply 100% in THAT exact language ONLY.`;
}
var busy = /* @__PURE__ */ new Set();
var pendingRerun = /* @__PURE__ */ new Set();
function ensureChatCtx(c) {
  return ctxFor(c);
}
function ctxFor(c) {
  const sid = chatSessionId(c.id);
  let ctx = sessionCtxs.get(sid);
  if (!ctx) {
    ctx = {
      sessionId: sid,
      mode: "inbound",
      role: c.persona.role,
      baseUrl: `http://localhost:${process.env.PORT || 3001}`,
      merchantId: c.persona.role === "merchant" ? c.persona.accountId : void 0,
      customerId: c.persona.role === "customer" ? c.persona.accountId : void 0,
      verifyFailures: 0,
      lookedUp: [],
      evidenceIds: [],
      caseRefs: [...new Set(c.messages.map((m) => m.caseRef).filter(Boolean))],
      // Platform notes (approval decided, escalation, screenshot read…) arrive asynchronously in chat:
      inject: (text) => {
        void respond(c, text, { asSystem: true });
      }
    };
    sessionCtxs.set(sid, ctx);
    linkSession(sid, c.id);
  }
  if (!ops.sessions.has(sid)) {
    const info = { sessionId: sid, mode: "inbound", startedAt: now(), transcript: [], sentiment: "neutral", humanJoined: false, angryStreak: 0, failures: 0, firedTriggers: [], subjectName: personaName(c) };
    ops.sessions.set(sid, info);
  }
  return ctx;
}
function personaName(c) {
  if (c.persona.role === "merchant") {
    const m = db.merchants.find((x) => x.id === c.persona.accountId);
    return m ? `${m.businessName} (chat)` : "Merchant (chat)";
  }
  if (c.persona.role === "customer") {
    const x = db.customers.find((y) => y.id === c.persona.accountId);
    return x ? `${x.name} (chat)` : "Customer (chat)";
  }
  return "Chat user";
}
function toContents(c) {
  const contents = [];
  for (const m of c.messages.slice(-60)) {
    const role = m.role === "user" || m.role === "agent" || m.role === "system" ? "user" : "model";
    const text = m.role === "agent" ? `[Human specialist said to the user]: ${m.text}` : m.role === "action" ? `(action I took: ${m.text})` : m.role === "system" ? `[SYSTEM] ${m.text}` : m.channel === "voice" ? `${m.text}` : m.text;
    const last = contents[contents.length - 1];
    if (last && last.role === role) last.parts.push({ text });
    else contents.push({ role, parts: [{ text }] });
  }
  if (contents[0]?.role === "model") contents.unshift({ role: "user", parts: [{ text: "(conversation started)" }] });
  return contents;
}
async function respond(c, userText, opts = {}) {
  const ctx = ctxFor(c);
  const sid = ctx.sessionId;
  if (opts.asSystem && userText) appendMessage(c, { role: "system", text: userText.replace(/^\[SYSTEM\]\s*/, ""), channel: "chat" });
  if (busy.has(c.id)) {
    pendingRerun.add(c.id);
    return;
  }
  busy.add(c.id);
  const info = ops.sessions.get(sid);
  try {
    const apiKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
    if (!apiKey) throw new Error("GEMINI_API_KEY missing");
    if (info?.humanJoined && opts.asSystem !== true) return;
    const ai = new import_genai3.GoogleGenAI({ apiKey });
    const contents = toContents(c);
    const config2 = {
      systemInstruction: `${systemPromptFor(c)}

CHANNEL: TEXT CHAT. Never write "[SYSTEM]", "(action I took\u2026)" or internal notes in your reply \u2014 the app shows actions separately. Reply in short chat messages (1-4 sentences, bullet points when listing). Use **bold** for complaint references. ${c.messages.filter((m) => m.role === "myraa").length ? "You have already greeted the user \u2014 don't greet again." : ""}`,
      tools: [{ functionDeclarations: toolDeclarations }]
    };
    for (let i = 0; i < 6; i++) {
      const r = await generate(ai, contents, config2);
      const calls = r.functionCalls || [];
      if (!calls.length) {
        const rawText = (r.text || "").trim();
        const cleaned = rawText.split(/\n?\s*\[(SYSTEM|Myraa)\]/)[0].replace(/\(action I took:[^)]*\)/g, "").trim();
        const text = cleaned || rawText;
        if (text) {
          appendMessage(c, { role: "myraa", text, channel: "chat" });
          info?.transcript.push({ role: "myraa", text, at: now() });
        }
        break;
      }
      contents.push(r.candidates?.[0]?.content || { role: "model", parts: calls.map((fc) => ({ functionCall: fc })) });
      const activeLang = getConversationLanguage(c.id);
      const responses = [];
      for (const fc of calls) {
        const output = await executeTool(fc.name, fc.args, ctx);
        const enriched = activeLang && output && typeof output === "object" ? { ...output, activeUserLanguage: activeLang, languageRule: `Reply 100% in ${activeLang} ONLY.` } : output;
        responses.push({ functionResponse: { name: fc.name, id: fc.id, response: { output: enriched } } });
      }
      contents.push({ role: "user", parts: responses });
    }
  } catch (e) {
    const rawMsg = String(e?.message || e || "");
    console.error("[Chat]", rawMsg);
    const missingKey = /GEMINI_API_KEY missing/i.test(rawMsg);
    const keyIssue = /API_KEY_INVALID|API key expired|API key not valid|PERMISSION_DENIED|403|401/i.test(rawMsg);
    const quotaIssue = /429|RESOURCE_EXHAUSTED|quota/i.test(rawMsg);
    appendMessage(c, {
      role: "myraa",
      text: missingKey ? "Server setup needed: please add `GEMINI_API_KEY` (and `DATABASE_URL`) in your hosting Environment Variables and redeploy." : keyIssue ? "Gemini API key in server Environment Variables was rejected/expired \u2014 please update `GEMINI_API_KEY` in Vercel Settings and redeploy." : quotaIssue ? "Gemini API quota limit reached right now \u2014 please check your Gemini API quota or wait a moment and try again." : "Sorry \u2014 I couldn't reach my systems just now. Please try again in a moment.",
      channel: "chat"
    });
  } finally {
    busy.delete(c.id);
    pushSnapshot();
    if (pendingRerun.delete(c.id)) {
      await respond(c, null);
    }
  }
}
async function sendChatMessage(c, raw, evidenceIds = []) {
  const ctx = ctxFor(c);
  const sid = ctx.sessionId;
  const info = ops.sessions.get(sid);
  let text = raw.trim().slice(0, 2e3);
  const evs = evidenceIds.map((id) => db.evidence.find((e) => e.id === id)).filter((e) => !!e);
  for (const ev of evs) if (!ctx.evidenceIds.includes(ev.id)) ctx.evidenceIds.push(ev.id);
  const evidenceUrls = evs.filter((e) => e.fileName).map((e) => `/api/evidence/${e.id}/file`);
  const secret = text ? detectSecretSharing(text) : null;
  if (secret) {
    text = text.replace(/\d/g, "\u2022");
    logEvent({ kind: "guardrail", sessionId: sid, tier: "BLOCKED", rule: "R7", action: "acceptSecret", title: "\u{1F6E1}\uFE0F OTP/PIN shield triggered", detail: `${secret} \u2014 digits were masked and not stored` });
  }
  const displayText = text || (evs.length > 1 ? `\u{1F4CE} Uploaded ${evs.length} payment screenshots` : "\u{1F4CE} Uploaded a payment screenshot");
  const dLang = detectUserLanguage(text);
  const prevLang = getConversationLanguage(c.id);
  if (dLang && (dLang.explicit || !prevLang || dLang.lang !== "Hinglish" || prevLang === "Hinglish")) {
    setConversationLanguage(c.id, dLang.lang);
  }
  appendMessage(c, { role: "user", text: displayText, channel: "chat", evidenceUrl: evidenceUrls[0], evidenceUrls: evidenceUrls.length ? evidenceUrls : void 0 });
  info.transcript.push({ role: "customer", text: displayText, at: now() });
  if (evs.length > 0) {
    const summary = evs.map((ev) => {
      const x = ev.extracted;
      if (!x) return `(${ev.id}: automatic OCR could not read fields \u2014 ask user for UTR/amount if needed)`;
      return `(${ev.id}: UTR ${x.utr || "not readable"}, amount ${x.amount ?? "?"}, date ${x.date || "?"} ${x.time || ""}, status "${x.status || "?"}", payer ${x.payer || "?"}, payee ${x.payee || "?"})`;
    }).join(" ");
    appendMessage(c, { role: "system", text: `User attached ${evs.length} payment screenshot(s). Vision extraction \u2014 UNVERIFIED, never proof of credit: ${summary}. Read key details back to confirm, then verify against backend records with the right tool.`, channel: "chat" });
  }
  if (text) {
    const s = quickSentiment(text);
    if (s) info.sentiment = s;
    for (const t of detectTriggers(text)) {
      if (info.firedTriggers.includes(t.kind)) continue;
      info.firedTriggers.push(t.kind);
      if (t.kind === "legal") autoEscalate(ctx, "R15", `Legal / regulatory threat (\u201C${t.keyword}\u201D)`, "P2", { silentToModel: true });
      if (t.kind === "humanRequest") autoEscalate(ctx, "R18", "User asked for a human", "P2", { silentToModel: true });
      if (t.kind === "scamCoaching") autoEscalate(ctx, "R22", `Possible scam coaching (\u201C${t.keyword}\u201D)`, "P1", { silentToModel: true });
    }
  }
  if (info.humanJoined) return;
  await respond(c, null);
  if (secret) appendMessage(c, { role: "myraa", text: "\u26A0\uFE0F Please never share an OTP, UPI PIN or CVV with anyone \u2014 not even with me. I've hidden those digits.", channel: "chat" });
}
function appendAgentMessage(sessionId, text, agentName) {
  const c = conversationForSession(sessionId);
  if (c) appendMessage(c, { role: "agent", text, agentName, channel: sessionId.startsWith("CHAT-") ? "chat" : "voice" });
}
function conversationList() {
  return db.conversations.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((c) => ({
    id: c.id,
    title: c.title,
    updatedAt: c.updatedAt,
    persona: c.persona,
    count: c.messages.length,
    hasVoice: c.messages.some((m) => m.channel === "voice")
  }));
}

// server/business/persist.ts
var import_pg = __toESM(require("pg"), 1);
var TABLES = {
  customers: {
    ddl: "name text, phone text, tier text, wallet_balance numeric, kyc_status text, frozen boolean",
    rows: () => db.customers.map((c) => ({ id: c.id, cols: { name: c.name, phone: c.phone, tier: c.tier, wallet_balance: c.walletBalance, kyc_status: c.kyc.status, frozen: c.frozen }, data: c }))
  },
  merchants: {
    ddl: "business_name text, owner_name text, city text, soundbox_status text, settlement_status text",
    rows: () => db.merchants.map((m) => ({ id: m.id, cols: { business_name: m.businessName, owner_name: m.ownerName, city: m.city, soundbox_status: m.soundbox.status, settlement_status: m.settlement.status }, data: m }))
  },
  transactions: {
    ddl: "utr text, type text, amount numeric, payer_name text, payee_name text, payee_merchant_id text, sender_status text, debited boolean, txn_time timestamptz, demo boolean",
    rows: () => db.transactions.map((t) => ({ id: t.id, cols: { utr: t.utr, type: t.type, amount: t.amount, payer_name: t.payerName, payee_name: t.payeeName, payee_merchant_id: t.payeeMerchantId || null, sender_status: t.senderStatus, debited: t.debited, txn_time: t.timestamp, demo: true }, data: t }))
  },
  merchant_credits: {
    ddl: "merchant_id text, utr text, amount numeric, credited_at timestamptz, settlement_batch text, demo boolean",
    rows: () => db.merchantCredits.map((c) => ({ id: c.id, cols: { merchant_id: c.merchantId, utr: c.utr, amount: c.amount, credited_at: c.creditedAt, settlement_batch: c.settlementBatch, demo: true }, data: c }))
  },
  reversals: {
    ddl: "ref text, txn_id text, utr text, amount numeric, status text, initiated_by text, initiated_at timestamptz, confirmed_at timestamptz, demo boolean",
    rows: () => db.reversals.map((r) => ({ id: r.id, cols: { ref: r.ref, txn_id: r.txnId, utr: r.utr, amount: r.amount, status: r.status, initiated_by: r.initiatedBy, initiated_at: r.initiatedAt, confirmed_at: r.confirmedAt || null, demo: true }, data: r }))
  },
  complaints: {
    ddl: "ref text unique, kind text, category text, status text, queue text, merchant_id text, merchant_name text, customer_id text, customer_name text, utr text, txn_id text, amount numeric, verification_result text, assigned_to text, next_action text, expected_by timestamptz, escalate_by timestamptz, created_at timestamptz, last_updated timestamptz, demo boolean",
    rows: () => db.cases.map((c) => ({ id: c.id, cols: { ref: c.ref, kind: c.kind, category: c.category, status: c.status, queue: c.queue, merchant_id: c.merchantId || null, merchant_name: c.merchantName || null, customer_id: c.customerId || null, customer_name: c.customerName || null, utr: c.utr || null, txn_id: c.txnId || null, amount: c.amount ?? null, verification_result: c.verification?.result || null, assigned_to: c.assignedTo || null, next_action: c.nextAction, expected_by: c.expectedBy || null, escalate_by: c.escalateBy || null, created_at: c.createdAt, last_updated: c.updatedAt, demo: true }, data: c }))
  },
  case_events: {
    ddl: "case_id text, case_ref text, at timestamptz, type text, text text, by_actor text",
    rows: () => db.caseEvents.map((e) => ({ id: e.id, cols: { case_id: e.caseId, case_ref: e.caseRef, at: e.at, type: e.type, text: e.text, by_actor: e.by }, data: e }))
  },
  evidence: {
    ddl: "case_id text, owner_kind text, owner_id text, kind text, file_name text, extracted_utr text, extracted_verified boolean, uploaded_at timestamptz",
    rows: () => db.evidence.map((e) => ({ id: e.id, cols: { case_id: e.caseId || null, owner_kind: e.owner.kind, owner_id: e.owner.id, kind: e.kind, file_name: e.fileName || null, extracted_utr: e.extracted?.utr || null, extracted_verified: false, uploaded_at: e.uploadedAt }, data: e }))
  },
  monitors: {
    ddl: "case_id text, txn_id text, active boolean, attempts integer, interval_sec integer, next_check_at timestamptz, stopped_reason text",
    rows: () => db.monitors.map((m) => ({ id: m.id, cols: { case_id: m.caseId, txn_id: m.txnId, active: m.active, attempts: m.attempts, interval_sec: m.intervalSec, next_check_at: m.nextCheckAt, stopped_reason: m.stoppedReason || null }, data: m }))
  },
  tickets: {
    ddl: "status text, channel text, subject_name text, resolved_by text, outcome text, refunded numeric, pipeline numeric, started_at timestamptz, resolved_at timestamptz",
    rows: () => db.tickets.map((t) => ({ id: t.id, cols: { status: t.status, channel: t.channel, subject_name: t.subject?.name || null, resolved_by: t.resolvedBy || null, outcome: t.outcome || null, refunded: t.impact.refunded, pipeline: t.impact.pipeline, started_at: t.startedAt, resolved_at: t.resolvedAt || null }, data: t }))
  },
  sales_leads: {
    ddl: "merchant_id text, business_name text, product text, amount numeric, interest text, created_at timestamptz",
    rows: () => db.leads.map((l) => ({ id: l.id, cols: { merchant_id: l.merchantId, business_name: l.businessName, product: l.product, amount: l.amount, interest: l.interest, created_at: l.createdAt }, data: l }))
  },
  notifications: {
    ddl: "channel text, recipient text, message text, proactive boolean, sent_at timestamptz, recipient_kind text, recipient_id text, case_ref text, trigger text, delivery text",
    rows: () => db.notifications.map((n) => ({ id: n.id, cols: { channel: n.channel, recipient: n.to, message: n.message, proactive: n.proactive, sent_at: n.sentAt, recipient_kind: n.recipient?.kind || null, recipient_id: n.recipient?.id || null, case_ref: n.caseRef || null, trigger: n.trigger || null, delivery: n.delivery }, data: n }))
  },
  portal_disputes: {
    ddl: "utr text, amount numeric, reason text, filed_by text, filed_at timestamptz",
    rows: () => db.portalDisputes.map((d) => ({ id: d.ref, cols: { utr: d.utr, amount: d.amount, reason: d.reason, filed_by: d.filedBy, filed_at: d.filedAt }, data: d }))
  },
  technician_bookings: {
    ddl: "merchant_id text, slot text, issue text, created_at timestamptz",
    rows: () => db.technicianBookings.map((b) => ({ id: b.id, cols: { merchant_id: b.merchantId, slot: b.slot, issue: b.issue, created_at: b.createdAt }, data: b }))
  },
  approvals: {
    ddl: "status text, action text, amount numeric, reason text, decided_by text, created_at timestamptz, decided_at timestamptz",
    rows: () => ops.approvals.map((a) => ({ id: a.id, cols: { status: a.status, action: a.action, amount: a.amount, reason: a.reason, decided_by: a.decidedBy || null, created_at: a.createdAt, decided_at: a.decidedAt || null }, data: a }))
  },
  escalations: {
    ddl: "status text, priority text, reason text, customer_name text, taken_by text, created_at timestamptz",
    rows: () => ops.escalations.map((e) => ({ id: e.id, cols: { status: e.status, priority: e.priority, reason: e.reason, customer_name: e.customerName || null, taken_by: e.takenBy || null, created_at: e.createdAt }, data: e }))
  },
  audit_log: {
    ddl: "at timestamptz, kind text, tier text, rule text, title text, detail text, session_id text, ticket_id text, action text, reason text, confidence numeric, approver text",
    rows: () => ops.audit.map((e) => ({ id: e.id, cols: { at: e.at, kind: e.kind, tier: e.tier || null, rule: e.rule || null, title: e.title, detail: e.detail || null, session_id: e.sessionId || null, ticket_id: e.ticketId || null, action: e.action || null, reason: e.reason || null, confidence: e.confidence ?? null, approver: e.approver || null }, data: e }))
  },
  conversations: {
    ddl: "title text, persona_role text, persona_account text, message_count integer, created_at timestamptz, last_updated timestamptz",
    rows: () => db.conversations.map((c) => ({ id: c.id, cols: { title: c.title, persona_role: c.persona.role, persona_account: c.persona.accountId || null, message_count: c.messages.length, created_at: c.createdAt, last_updated: c.updatedAt }, data: c }))
  },
  qa_reviews: {
    ddl: "verdict text, reviewer text, note text, sampled_at timestamptz",
    rows: () => ops.qa.map((q) => ({ id: q.ticketId, cols: { verdict: q.verdict || null, reviewer: q.reviewer || null, note: q.note || null, sampled_at: q.sampledAt }, data: q }))
  }
};
var PREFIX = "myraa_";
var pool = null;
var timer2 = null;
var flushing = false;
var dirtyAgain = false;
var lastHash = /* @__PURE__ */ new Map();
var storage = { mode: "memory", lastFlush: null, error: null };
async function initPersistence() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log("[DB] DATABASE_URL not set \u2014 running in memory");
    return;
  }
  try {
    pool = new import_pg.default.Pool({
      connectionString: url,
      ssl: { rejectUnauthorized: false },
      max: process.env.VERCEL ? 2 : 3,
      connectionTimeoutMillis: 1e4,
      idleTimeoutMillis: process.env.VERCEL ? 5e3 : 3e4,
      allowExitOnIdle: !!process.env.VERCEL
    });
    pool.on("error", (e) => {
      storage.error = e.message;
    });
    let fastSeeded = false;
    try {
      const meta = await pool.query(`select data from ${PREFIX}meta where id = 'seed'`);
      if (meta.rows[0]?.data?.version === SEED_VERSION) {
        await loadAll();
        fastSeeded = true;
        console.log("[DB] Loaded state from Supabase");
      }
    } catch {
    }
    if (!fastSeeded) {
      for (const [name, t] of Object.entries(TABLES)) {
        await pool.query(`create table if not exists ${PREFIX}${name} (id text primary key, ${t.ddl}, data jsonb not null, updated_at timestamptz default now())`);
        for (const col of t.ddl.split(",").map((c) => c.trim())) await pool.query(`alter table ${PREFIX}${name} add column if not exists ${col}`);
      }
      await pool.query(`create table if not exists ${PREFIX}meta (id text primary key, data jsonb not null)`);
      const meta = await pool.query(`select data from ${PREFIX}meta where id = 'seed'`);
      if (meta.rows[0]?.data?.version === SEED_VERSION) {
        await loadAll();
        console.log("[DB] Loaded state from Supabase");
      } else {
        await pool.query(`truncate ${Object.keys(TABLES).map((n) => PREFIX + n).join(", ")}`);
        resetDb();
        seedCases();
        await flush();
        await pool.query(`insert into ${PREFIX}meta (id, data) values ('seed', $1) on conflict (id) do update set data = excluded.data`, [JSON.stringify({ version: SEED_VERSION, at: (/* @__PURE__ */ new Date()).toISOString() })]);
        console.log(`[DB] Seeded Supabase with DEMO DATA (${SEED_VERSION})`);
      }
    }
    storage.mode = "supabase";
  } catch (e) {
    storage.error = e.message;
    pool = null;
    console.error("[DB] Supabase unavailable, running in memory:", e.message);
  }
}
async function loadAll() {
  const get = async (name, order = "id") => (await pool.query(`select data from ${PREFIX}${name} order by ${order}`)).rows.map((r) => r.data);
  db.customers = await get("customers");
  db.merchants = await get("merchants");
  db.transactions = await get("transactions", "txn_time desc");
  db.merchantCredits = await get("merchant_credits", "credited_at");
  db.reversals = await get("reversals", "initiated_at");
  db.cases = await get("complaints", "created_at");
  db.caseEvents = await get("case_events", "at");
  db.evidence = await get("evidence", "uploaded_at");
  db.monitors = await get("monitors", "id");
  db.conversations = await get("conversations", "last_updated");
  db.tickets = await get("tickets", "started_at");
  db.leads = await get("sales_leads", "created_at");
  db.notifications = await get("notifications", "sent_at");
  db.portalDisputes = await get("portal_disputes", "filed_at");
  db.technicianBookings = await get("technician_bookings", "created_at");
  ops.approvals = await get("approvals", "created_at desc");
  ops.escalations = await get("escalations", "created_at desc");
  ops.audit = (await get("audit_log", "at desc")).slice(0, 500);
  ops.qa = await get("qa_reviews", "sampled_at desc");
  for (const a of ops.approvals) if (a.status === "PENDING" && a.sessionId !== "proactive") a.sessionId = "proactive";
  for (const [name, t] of Object.entries(TABLES)) for (const r of t.rows()) lastHash.set(`${name}:${r.id}`, JSON.stringify(r.data));
}
function schedulePersist() {
  if (!pool) return;
  if (timer2) return;
  timer2 = setTimeout(() => {
    timer2 = null;
    void flush();
  }, 700);
}
async function flushNow() {
  if (!pool) return;
  if (timer2) {
    clearTimeout(timer2);
    timer2 = null;
  }
  await flush();
}
async function ensureConversationLoaded(id) {
  if (!pool || db.conversations.some((c) => c.id === id)) return;
  try {
    const { rows } = await pool.query(`select data from ${PREFIX}conversations where id = $1`, [id]);
    if (rows[0]?.data) db.conversations.push(rows[0].data);
  } catch (e) {
    storage.error = e.message;
  }
}
async function flush() {
  if (!pool) return;
  if (flushing) {
    dirtyAgain = true;
    return;
  }
  flushing = true;
  try {
    for (const [name, t] of Object.entries(TABLES)) {
      const changed = t.rows().filter((r) => {
        const h = JSON.stringify(r.data);
        if (lastHash.get(`${name}:${r.id}`) === h) return false;
        lastHash.set(`${name}:${r.id}`, h);
        return true;
      });
      if (!changed.length) continue;
      const colNames = Object.keys(changed[0].cols);
      const all = ["id", ...colNames, "data"];
      const values = [];
      const tuples = changed.map((r, i) => {
        const vals = [r.id, ...colNames.map((c) => r.cols[c]), JSON.stringify(r.data)];
        values.push(...vals);
        return `(${vals.map((_, j) => `$${i * all.length + j + 1}`).join(",")})`;
      });
      const updates = [...colNames, "data"].map((c) => `${c}=excluded.${c}`).join(",");
      await pool.query(`insert into ${PREFIX}${name} (${all.join(",")}) values ${tuples.join(",")} on conflict (id) do update set ${updates}, updated_at=now()`, values);
    }
    storage.lastFlush = (/* @__PURE__ */ new Date()).toISOString();
    storage.error = null;
  } catch (e) {
    storage.error = e.message;
    lastHash.clear();
    console.error("[DB] flush failed:", e.message);
  } finally {
    flushing = false;
    if (dirtyAgain) {
      dirtyAgain = false;
      schedulePersist();
    }
  }
}
async function resetPersistence() {
  resetDb();
  seedCases();
  lastHash.clear();
  if (!pool) return;
  try {
    await pool.query(`truncate ${Object.keys(TABLES).filter((n) => n !== "conversations").map((n) => PREFIX + n).join(", ")}`);
    await flush();
  } catch (e) {
    storage.error = e.message;
  }
}
async function searchAudit(q) {
  const needle = q.trim().toLowerCase();
  if (pool && needle) {
    try {
      const { rows } = await pool.query(
        `select data from ${PREFIX}audit_log where title ilike $1 or detail ilike $1 or rule ilike $1 or action ilike $1 or approver ilike $1 or ticket_id ilike $1 or session_id ilike $1 order by at desc limit 200`,
        [`%${needle}%`]
      );
      return { source: "supabase", results: rows.map((r) => r.data) };
    } catch (e) {
      storage.error = e.message;
    }
  }
  const results = ops.audit.filter((e) => !needle || JSON.stringify(e).toLowerCase().includes(needle)).slice(0, 200);
  return { source: "memory", results };
}

// server/business/routes.ts
var inr5 = (n) => `\u20B9${Math.round(n).toLocaleString("en-IN")}`;
function overview(cases) {
  const open = cases.filter((c) => isOpen(c));
  const resolved = cases.filter((c) => c.resolution);
  const hrs = resolved.map((c) => (new Date(c.resolution.at).getTime() - new Date(c.createdAt).getTime()) / 36e5);
  return {
    total: cases.length,
    open: open.length,
    investigating: open.filter((c) => ["NEW", "INVESTIGATING", "WAITING_FOR_BANK_INFORMATION", "WAITING_FOR_HUMAN_REVIEW"].includes(c.status)).length,
    pendingReversals: open.filter((c) => c.status.startsWith("REVERSAL")).length,
    escalated: open.filter((c) => c.status === "ESCALATED").length,
    delayed: open.filter((c) => c.escalateBy && Date.now() > new Date(c.escalateBy).getTime()).length,
    resolved: cases.filter((c) => !isOpen(c)).length,
    avgResolutionHours: hrs.length ? +(hrs.reduce((a, b) => a + b, 0) / hrs.length).toFixed(1) : null
  };
}
var listFor = (pred) => db.cases.filter(pred).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
var lite = (c) => {
  const last = db.caseEvents.filter((e) => e.caseId === c.id).sort((a, b) => b.at.localeCompare(a.at))[0];
  return { ref: c.ref, category: c.category, kind: c.kind, status: c.status, amount: c.amount, utr: c.utr, txnTime: c.txnTime, createdAt: c.createdAt, updatedAt: c.updatedAt, nextAction: c.nextAction, lastUpdate: last?.text, overdue: !!c.escalateBy && isOpen(c) && Date.now() > new Date(c.escalateBy).getTime(), merchantName: c.merchantName, customerName: c.customerName };
};
function registerRoutes(app, opts) {
  const { requireSupervisor, sup } = opts;
  const r = import_express2.default.Router();
  r.get("/demo/accounts", (_q, res) => res.json({
    note: "DEMO DATA \u2014 synthetic accounts. Production would use real authentication.",
    adapter: ADAPTER_MODE,
    merchants: db.merchants.map((m) => ({ id: m.id, name: m.businessName, owner: m.ownerName, city: m.city })),
    customers: db.customers.map((c) => ({ id: c.id, name: c.name }))
  }));
  r.get("/conversations", (_q, res) => res.json(conversationList()));
  r.post("/conversations", async (req, res) => {
    const role = ["merchant", "customer"].includes(req.body?.role) ? req.body.role : "general";
    const accountId = role === "merchant" ? db.merchants.find((m) => m.id === req.body?.accountId)?.id || "M2001" : role === "customer" ? db.customers.find((c2) => c2.id === req.body?.accountId)?.id || "C1001" : void 0;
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
    if (!c || !text && evidenceIds.length === 0) return res.status(400).json({ error: "bad request" });
    await sendChatMessage(c, text, evidenceIds);
    if (process.env.VERCEL) await flushNow();
    res.json(c);
  });
  r.get("/merchant/:id/overview", (req, res) => {
    const m = db.merchants.find((x) => x.id === req.params.id);
    if (!m) return res.status(404).json({ error: "unknown merchant" });
    const cases = listFor((c) => c.merchantId === m.id);
    res.json({
      merchant: { id: m.id, businessName: m.businessName, ownerName: m.ownerName, city: m.city, vpa: m.vpa, settlementBank: m.settlementBank, qr: m.qr.status, soundbox: m.soundbox.status, settlement: m.settlement },
      stats: overview(cases),
      cases: cases.map(lite),
      recentCredits: merchantLedger(m.id, 10),
      notifications: db.notifications.filter((n) => n.channel === "IN_APP" && n.recipient?.kind === "merchant" && n.recipient.id === m.id).sort((a, b) => b.sentAt.localeCompare(a.sentAt)).slice(0, 30)
    });
  });
  r.post("/merchant/:id/verify", (req, res) => {
    if (!db.merchants.some((m) => m.id === req.params.id)) return res.status(404).json({ error: "unknown merchant" });
    const v = verifyIncomingPayment(req.params.id, req.body?.utr, req.body?.amount ? Number(req.body.amount) : void 0);
    logEvent({ kind: "tool", tier: "INFO", rule: "R0", action: "verify_incoming_payment", title: `Merchant ${req.params.id} verified UTR ${req.body?.utr} \u2192 ${v.result}`, detail: "via merchant dashboard" });
    res.json(v);
  });
  r.post("/merchant/:id/complaints", (req, res) => {
    const m = db.merchants.find((x) => x.id === req.params.id);
    if (!m) return res.status(404).json({ error: "unknown merchant" });
    const b = req.body || {};
    const out = createMerchantComplaint(m.id, { utr: b.utr, amount: b.amount ? Number(b.amount) : void 0, txnTime: b.txnTime, notes: b.notes, evidenceIds: b.evidenceIds, force: !!b.force, category: b.category }, { kind: "merchant", id: m.id, name: m.ownerName, channel: "DASHBOARD" });
    res.json("case" in out && out.case ? { ...out, case: caseView(out.case) } : out);
  });
  r.get("/customer/:id/overview", (req, res) => {
    const c = db.customers.find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "unknown customer" });
    const cases = listFor((k) => k.customerId === c.id);
    res.json({
      customer: { id: c.id, name: c.name, bank: c.bank, frozen: c.frozen },
      stats: overview(cases),
      cases: cases.map(lite),
      transactions: db.transactions.filter((t) => t.payerCustomerId === c.id).slice(0, 12).map((t) => ({ ...classifyCustomerTxn(t), payee: t.payeeName, type: t.type })),
      notifications: db.notifications.filter((n) => n.channel === "IN_APP" && n.recipient?.kind === "customer" && n.recipient.id === c.id).sort((a, b) => b.sentAt.localeCompare(a.sentAt)).slice(0, 30)
    });
  });
  r.post("/customer/:id/complaints", (req, res) => {
    const c = db.customers.find((x) => x.id === req.params.id);
    if (!c) return res.status(404).json({ error: "unknown customer" });
    const out = createCustomerComplaint(c.id, { utr: req.body?.utr, notes: req.body?.notes, evidenceIds: req.body?.evidenceIds }, { kind: "customer", id: c.id, name: c.name, channel: "DASHBOARD" });
    res.json("case" in out && out.case ? { ...out, case: caseView(out.case) } : out);
  });
  r.get("/cases/:ref", (req, res) => {
    const c = findCase(req.params.ref);
    if (!c) return res.status(404).json({ error: "not found" });
    const as = String(req.query.as || "");
    const ownerOk = as.startsWith("merchant:") && c.merchantId === as.slice(9) || as.startsWith("customer:") && c.customerId === as.slice(9);
    if (!ownerOk) return res.status(403).json({ error: "Not your case" });
    res.json(caseView(c));
  });
  r.post("/cases/:ref/evidence", (req, res) => {
    const c = findCase(req.params.ref);
    const as = String(req.body?.as || "");
    if (!c || !(as.startsWith("merchant:") && c.merchantId === as.slice(9) || as.startsWith("customer:") && c.customerId === as.slice(9))) return res.status(403).json({ error: "Not your case" });
    try {
      const ev = saveEvidence({ kind: as.startsWith("merchant:") ? "merchant" : "customer", id: as.slice(9) }, { base64: req.body.base64, mime: req.body.mime, note: req.body.note, extracted: req.body.extracted });
      attachEvidence(c, [ev.id]);
      pushSnapshot();
      res.json(caseView(c));
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });
  r.post("/evidence", async (req, res) => {
    const b = req.body || {};
    const ownerKind = b.ownerKind === "customer" ? "customer" : "merchant";
    if (!b.ownerId) return res.status(400).json({ error: "ownerId required" });
    try {
      let extracted;
      let extractFailed = false;
      if (b.base64 && b.extract !== false) {
        const x = await extractPaymentDetails(b.base64, b.mime);
        extracted = x.ok ? x.extracted : void 0;
        if (!x.ok) {
          extractFailed = true;
          logEvent({ kind: "tool", tier: "INFO", title: "Screenshot could not be read automatically", detail: x.error });
        }
      }
      const ev = saveEvidence({ kind: ownerKind, id: b.ownerId }, { base64: b.base64, mime: b.mime, note: b.note, extracted });
      if (b.conversationId) await ensureConversationLoaded(b.conversationId);
      const conv = b.conversationId ? getConversation(b.conversationId) : b.sessionId ? conversationForSession(b.sessionId) : void 0;
      if (!b.deferMessage) {
        if (conv) appendMessage(conv, { role: "user", text: `\u{1F4CE} Uploaded a payment screenshot${extracted?.utr ? ` (shows UTR ${extracted.utr}${extracted.amount ? `, \u20B9${extracted.amount}` : ""} \u2014 unverified)` : ""}`, channel: b.sessionId && !b.sessionId.startsWith("CHAT-") ? "voice" : "chat", evidenceUrl: ev.fileName ? `/api/evidence/${ev.id}/file` : void 0 });
        const ctx = b.sessionId ? sessionCtxs.get(b.sessionId) : conv ? ensureChatCtx(conv) : void 0;
        if (ctx) {
          ctx.evidenceIds.push(ev.id);
          ctx.inject(extractFailed ? `[SYSTEM] The user uploaded a payment screenshot (evidence ${ev.id}), but automatic OCR could not run right now. Ask the user to share the UTR number or amount, then verify against backend records.` : `[SYSTEM] The user uploaded a payment screenshot (evidence ${ev.id}). Vision extraction \u2014 UNVERIFIED, never proof of credit: UTR ${extracted?.utr || "not readable"}, amount ${extracted?.amount ?? "?"}, date ${extracted?.date || "?"} ${extracted?.time || ""}, displayed status "${extracted?.status || "?"}", payee ${extracted?.payee || "?"}. Read the key details back to confirm, then verify against backend records with the right tool.`);
        }
      } else if (conv) {
        const ctx = ensureChatCtx(conv);
        if (!ctx.evidenceIds.includes(ev.id)) ctx.evidenceIds.push(ev.id);
      }
      if (process.env.VERCEL) await flushNow();
      res.json({ evidence: ev, extracted, note: "Extracted details are unverified input and are always cross-checked against backend records." });
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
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
  r.get("/ops/cases/:ref", requireSupervisor, (req, res) => {
    const c = findCase(req.params.ref);
    if (!c) return res.status(404).json({ error: "not found" });
    const convo = db.tickets.filter((t) => t.caseRefs?.includes(c.ref));
    res.json({ ...caseView(c), conversations: convo.map((t) => ({ id: t.id, sessionId: t.sessionId, startedAt: t.startedAt, actions: t.actions, summary: t.summary, outcome: t.outcome })), approvals: ops.approvals.filter((a) => a.args?.caseRef === c.ref || a.args?.ref === c.ref) });
  });
  r.post("/ops/cases/:ref/note", requireSupervisor, (req, res) => {
    const c = findCase(req.params.ref);
    if (!c || !req.body?.text) return res.status(400).json({ error: "bad request" });
    addNote(c, sup(req), String(req.body.text).slice(0, 1e3), !!req.body.notifyParty);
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
      transition(c, to, { role: "supervisor", name: sup(req) }, req.body?.note || "Updated by supervisor", { resolutionNote: req.body?.resolutionNote, criterion: to === "RESOLVED" ? "HUMAN_RESOLUTION" : void 0 });
      if (req.body?.nextAction) c.nextAction = String(req.body.nextAction);
      if (to === "ESCALATED") c.escalations.push({ at: (/* @__PURE__ */ new Date()).toISOString(), by: sup(req), reason: req.body?.note || "Escalated by supervisor", priority: "P2" });
      notifyCase(c, "CASE_UPDATED", { note: req.body?.resolutionNote || req.body?.note });
      res.json(caseView(c));
    } catch (e) {
      res.status(e instanceof TransitionError ? 409 : 400).json({ error: e.message });
    }
  });
  r.post("/ops/cases/:ref/escalate", requireSupervisor, (req, res) => {
    const c = findCase(req.params.ref);
    if (!c) return res.status(404).json({ error: "not found" });
    escalateCase(c, req.body?.reason || "Escalated by supervisor", sup(req), req.body?.priority || "P2", { notifyTrigger: "ESCALATED" });
    res.json(caseView(c));
  });
  r.post("/ops/cases/:ref/simulate", requireSupervisor, (req, res) => {
    const c = findCase(req.params.ref);
    if (!c?.txnId) return res.status(400).json({ error: "Case has no linked transaction" });
    const ev = String(req.body?.event || "NEXT");
    const out = ev === "NEXT" ? simulateNextStep(c.txnId) : simulateEvent(c.txnId, ev);
    if (out.error) return res.status(400).json(out);
    logEvent({ kind: "monitor", tier: "INFO", approver: sup(req), title: `\u{1F9EA} ${out.label} (SIMULATED by ${sup(req)})`, detail: `${c.ref} \u2014 the monitor will detect the change` });
    monitorTick();
    res.json(caseView(c));
  });
  r.post("/ops/cases/:ref/file-with-bank", requireSupervisor, async (req, res) => {
    const c = findCase(req.params.ref);
    const t = c?.utr ? lookupByUtr(c.utr) : void 0;
    if (!c || !t) return res.status(400).json({ error: "Case has no linked transaction" });
    const r2 = await fileDisputeOnPortal(opts.baseUrl, { utr: t.utr, type: "DEBIT_NO_CREDIT", remarks: `${c.ref}: ${c.category} \u2014 ${inr5(t.amount)}`, approverRef: sup(req).toUpperCase().replace(/\s+/g, "") }, (m) => logEvent({ kind: "tool", tier: "AUTO", title: `\u{1F5A5}\uFE0F Bank portal: ${m}` }));
    if (!r2.ok) return res.status(502).json({ error: r2.error });
    db.portalDisputes.push({ ref: r2.ref, utr: t.utr, amount: t.amount, reason: c.category, filedAt: (/* @__PURE__ */ new Date()).toISOString(), filedBy: sup(req) });
    addNote(c, sup(req), `Filed with the bank reconciliation portal \u2014 bank reference ${r2.ref}`, true);
    if (TERMINAL_SAFE(c.status)) try {
      transition(c, "WAITING_FOR_BANK_INFORMATION", { role: "supervisor", name: sup(req) }, `Awaiting bank response on ${r2.ref}`);
    } catch {
    }
    res.json(caseView(c));
  });
  app.use("/api", r);
}
var TERMINAL_SAFE = (s) => ["INVESTIGATING", "WAITING_FOR_HUMAN_REVIEW", "ESCALATED"].includes(s);

// server/createApp.ts
import_dotenv.default.config();
var TEXT_MODEL = process.env.TEXT_MODEL || "gemini-3.5-flash";
async function createBackendApp(opts = {}) {
  const SUPERVISOR_PIN = process.env.SUPERVISOR_PIN || "2580";
  const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3001;
  const BASE_URL = opts.baseUrl || `http://localhost:${PORT}`;
  const app = (0, import_express3.default)();
  app.use(import_express3.default.json({ limit: "6mb" }));
  app.use((_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-supervisor-token");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    next();
  });
  app.options("*", (_req, res) => res.status(204).end());
  await initPersistence();
  hooks.onChange = schedulePersist;
  hooks.storage = () => ({ ...storage });
  if (storage.mode === "memory" && db.cases.length === 0) seedCases();
  if (!opts.serverless) startMonitoring();
  setConfigListener(() => {
    logEvent({ kind: "system", title: "\u2699\uFE0F Policy config changed", detail: "Thresholds / lists reloaded \u2014 new calls use the new rules" });
  });
  app.get("/api/health", async (req, res) => {
    const rawKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
    let geminiLiveCheck = void 0;
    if (req.query.probe === "1") {
      if (!rawKey) geminiLiveCheck = { ok: false, error: "GEMINI_API_KEY missing" };
      else {
        try {
          const ai = new import_genai4.GoogleGenAI({ apiKey: rawKey });
          const r = await ai.models.generateContent({ model: "gemini-3.1-flash-lite", contents: "hi" });
          geminiLiveCheck = { ok: true, model: "gemini-3.1-flash-lite", sample: (r.text || "").slice(0, 40) };
        } catch (e) {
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
      ...geminiLiveCheck ? { geminiProbe: geminiLiveCheck } : {}
    });
  });
  app.post("/api/tts", async (req, res) => {
    const rawKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
    const text = String(req.body?.text || "").replace(/\*\*/g, "").trim().slice(0, 800);
    if (!rawKey || !text) return res.status(400).json({ error: "bad request" });
    const ai = new import_genai4.GoogleGenAI({ apiKey: rawKey });
    for (const model of ["gemini-3.8-flash-lite-tts", "gemini-2.5-flash-preview-tts", "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview"]) {
      try {
        const r = await Promise.race([
          ai.models.generateContent({
            model,
            contents: text,
            config: { responseModalities: [import_genai4.Modality.AUDIO], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } } }
          }),
          new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 8e3))
        ]);
        const part = r.candidates?.[0]?.content?.parts?.find((p) => p?.inlineData?.data);
        if (part?.inlineData?.data) {
          return res.json({ audio: part.inlineData.data, mimeType: part.inlineData.mimeType || "audio/L16;rate=24000" });
        }
      } catch (e) {
        console.warn(`[TTS] ${model} failed:`, e?.message || e);
      }
    }
    return res.status(503).json({ error: "tts_unavailable" });
  });
  app.use("/legacy-portal", legacyPortalRouter());
  const signToken = (name) => {
    const clean = String(name).slice(0, 40);
    const sig = import_crypto.default.createHmac("sha256", SUPERVISOR_PIN).update(clean).digest("hex").slice(0, 24);
    return `${Buffer.from(clean).toString("base64url")}.${sig}`;
  };
  const verifyToken = (tok) => {
    const [b64, sig] = tok.split(".");
    if (!b64 || !sig) return null;
    try {
      const name = Buffer.from(b64, "base64url").toString("utf8");
      const expected = import_crypto.default.createHmac("sha256", SUPERVISOR_PIN).update(name).digest("hex").slice(0, 24);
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
    logEvent({ kind: "system", title: `\u{1F510} Supervisor ${clean} signed in` });
    res.json({ token, name: clean });
  });
  const requireSupervisor = (req, res, next) => {
    const name = verifyToken(String(req.headers["x-supervisor-token"] || ""));
    if (!name) return res.status(401).json({ error: "Supervisor sign-in required" });
    req.supervisor = name;
    next();
  };
  const sup = (req) => req.supervisor;
  const addressedUntil = /* @__PURE__ */ new Map();
  app.get("/api/ops/snapshot", (_req, res) => res.json(snapshot()));
  app.get("/api/ops/policy", (_req, res) => res.json(policyRules()));
  app.get("/api/ops/policy-config", (_req, res) => res.json(config));
  app.put("/api/ops/policy-config", requireSupervisor, (req, res) => {
    try {
      const cfg = updateConfig(req.body || {});
      logEvent({ kind: "system", title: `\u2699\uFE0F Policy config updated by ${sup(req)}`, detail: JSON.stringify(req.body).slice(0, 200), approver: sup(req) });
      res.json(cfg);
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });
  app.get("/api/ops/audit", async (req, res) => res.json(await searchAudit(String(req.query.q || ""))));
  app.post("/api/ops/approvals/:id", requireSupervisor, async (req, res) => {
    const { decision, note, counterAmount } = req.body || {};
    const r = await decideApproval(req.params.id, decision === "approve", sup(req), note, counterAmount ? Number(counterAmount) : void 0);
    if (r.error === "ALREADY_HANDLED") return res.status(409).json(r);
    res.json(r);
  });
  app.post("/api/ops/escalations/:id/take", requireSupervisor, (req, res) => {
    const esc2 = ops.escalations.find((e) => e.id === req.params.id);
    if (!esc2) return res.status(404).json({ error: "not found" });
    if (esc2.status !== "WAITING") return res.status(409).json({ error: "ALREADY_HANDLED", by: esc2.takenBy });
    const agent = sup(req);
    esc2.status = "TAKEN";
    esc2.takenBy = agent;
    esc2.takenAt = (/* @__PURE__ */ new Date()).toISOString();
    esc2.timeline = [...esc2.timeline || [], { at: esc2.takenAt, text: `${agent} took over` }];
    const t = db.tickets.find((x) => x.id === esc2.ticketId);
    if (t) t.status = "HUMAN_HANDLING";
    const s = ops.sessions.get(esc2.sessionId);
    if (s) s.humanJoined = true;
    sessionCtxs.get(esc2.sessionId)?.inject(`[SYSTEM] Human specialist ${agent} has joined the call with your full handoff. Say ONE short natural line IN THE USER'S EXACT ACTIVE LANGUAGE introducing ${agent.split(" ")[0]} (and letting them know ${agent.split(" ")[0]} has all their details), then stay SILENT. You are in copilot mode now.`);
    sendToSession(esc2.sessionId, { type: "human_joined", agent });
    logEvent({ kind: "escalation", sessionId: esc2.sessionId, ticketId: esc2.ticketId, tier: "ESCALATE", approver: agent, title: `\u{1F469}\u200D\u{1F4BC} ${agent} took over`, detail: "Myraa switched to copilot mode (muted in code)" });
    void refreshCopilot(esc2.sessionId, true);
    res.json({ ok: true });
  });
  app.post("/api/ops/sessions/:id/agent-message", requireSupervisor, (req, res) => {
    const s = ops.sessions.get(req.params.id);
    const text = String(req.body?.text || "").trim();
    if (!s || !text) return res.status(400).json({ error: "bad request" });
    const agentName = sup(req);
    const firstName = agentName.split(" ")[0];
    const relay = req.body?.relay !== false;
    s.transcript.push({ role: "agent", text, at: (/* @__PURE__ */ new Date()).toISOString() });
    if (/\bmyraa\b/i.test(text)) {
      addressedUntil.set(s.sessionId, Date.now() + 2e4);
      sessionCtxs.get(s.sessionId)?.inject(`[SYSTEM] The specialist (${agentName}) asks you: "${text}". Answer briefly.`);
    } else if (relay) {
      const isQ = /\?|^(kya|kaun|kab|kaise|kahan|kitna|kitne|bataiye|batao|please\s+share|can\s+you|could\s+you|what|when|which|how|why)\b/i.test(text);
      addressedUntil.set(s.sessionId, Date.now() + 15e3);
      sessionCtxs.get(s.sessionId)?.inject(`[SYSTEM] Human specialist ${agentName} sent this message to the user: "${text}". Relay it aloud to the user right now in the conversation's active language (e.g., if Hinglish/Hindi: "${firstName} ji aapse ${isQ ? "pooch rahi hain" : "keh rahi hain"} \u2014 ${text}"; if English: "${firstName} is ${isQ ? "asking" : "saying"}: ${text}"; or in whatever language the user is speaking). Do not add extra commentary, then stay silent in copilot mode.`);
    }
    sendToSession(s.sessionId, { type: "agent_message", text, agent: agentName, relay });
    appendAgentMessage(s.sessionId, text, agentName);
    pushSnapshot();
    res.json({ ok: true });
  });
  app.post("/api/ops/escalations/:id/close", requireSupervisor, (req, res) => {
    const esc2 = ops.escalations.find((e) => e.id === req.params.id);
    if (!esc2) return res.status(404).json({ error: "not found" });
    if (esc2.status === "CLOSED") return res.status(409).json({ error: "ALREADY_HANDLED" });
    esc2.status = "CLOSED";
    const t = db.tickets.find((x) => x.id === esc2.ticketId);
    if (t) {
      t.status = "RESOLVED";
      t.resolvedBy = "HUMAN";
      t.resolvedAt = (/* @__PURE__ */ new Date()).toISOString();
      t.outcome = req.body?.outcome || `Resolved by ${sup(req)}`;
    }
    logEvent({ kind: "escalation", sessionId: esc2.sessionId, ticketId: esc2.ticketId, approver: sup(req), title: `Case ${esc2.id} closed by ${sup(req)}`, detail: t?.outcome });
    res.json({ ok: true });
  });
  registerRoutes(app, { requireSupervisor, sup, baseUrl: BASE_URL });
  app.post("/api/ops/customers/:id/unfreeze", requireSupervisor, (req, res) => res.json(unfreezeCustomer(req.params.id, sup(req))));
  app.post("/api/ops/qa/sample", requireSupervisor, (req, res) => {
    const n = Math.min(5, Number(req.body?.n) || 2);
    const pool2 = db.tickets.filter((t) => t.status === "RESOLVED" && (t.resolvedBy === "AI" || t.resolvedBy === "AI+HUMAN_APPROVAL") && !ops.qa.some((q) => q.ticketId === t.id));
    const picked = pool2.sort(() => Math.random() - 0.5).slice(0, n);
    for (const t of picked) ops.qa.unshift({ ticketId: t.id, sampledAt: (/* @__PURE__ */ new Date()).toISOString() });
    logEvent({ kind: "system", title: `\u{1F50E} QA sample: ${picked.length} auto-resolved ticket(s) queued for ${sup(req)}`, approver: sup(req) });
    res.json({ sampled: picked.map((t) => t.id) });
  });
  app.post("/api/ops/qa/:ticketId", requireSupervisor, (req, res) => {
    const q = ops.qa.find((x) => x.ticketId === req.params.ticketId);
    if (!q) return res.status(404).json({ error: "not sampled" });
    q.verdict = req.body?.verdict === "FLAGGED" ? "FLAGGED" : "OK";
    q.note = req.body?.note;
    q.reviewer = sup(req);
    logEvent({ kind: "system", tier: q.verdict === "OK" ? "AUTO" : "BLOCKED", approver: sup(req), title: `QA ${q.verdict}: ticket ${q.ticketId}`, detail: q.note });
    res.json({ ok: true });
  });
  const copilotAt = /* @__PURE__ */ new Map();
  async function refreshCopilot(sessionId, force = false) {
    const s = ops.sessions.get(sessionId);
    if (!s) return [];
    const last = copilotAt.get(sessionId) || 0;
    if (!force && Date.now() - last < 8e3) return s.copilot || [];
    copilotAt.set(sessionId, Date.now());
    const esc2 = ops.escalations.find((e) => e.sessionId === sessionId && e.status !== "CLOSED");
    const transcript = s.transcript.slice(-30).map((l) => `${l.role}: ${l.text}`).join("\n");
    const fallback = ["Acknowledge the issue and confirm what is already done (see handoff).", "Give the reference number and a concrete timeline.", "Offer a callback within 2 hours and confirm their number."];
    let suggestions = fallback;
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (apiKey) {
        const ai = new import_genai4.GoogleGenAI({ apiKey });
        const r = await ai.models.generateContent({
          model: TEXT_MODEL,
          contents: `You are Myraa acting as a COPILOT for a human payments-support specialist who has taken over this call.
Case: ${esc2?.reason || ""} \u2014 ${esc2?.summary || "n/a"}
Already done: ${(esc2?.attempted || []).join("; ")}
Suggested next steps: ${esc2?.suggestedResolution || ""}
Transcript:
${transcript}

Give exactly 3 short, concrete suggestions for what the specialist should say or do NEXT, each under 25 words, as a JSON array of strings. Match the customer's language. Never suggest asking for OTP/PIN.`,
          config: { responseMimeType: "application/json" }
        });
        const arr = JSON.parse(r.text || "[]");
        if (Array.isArray(arr) && arr.length) suggestions = arr.slice(0, 3).map(String);
      }
    } catch (e) {
      console.error("[Copilot]", e.message);
    }
    s.copilot = suggestions;
    if (esc2) esc2.copilot = suggestions;
    pushSnapshot();
    return suggestions;
  }
  app.post("/api/ops/copilot", requireSupervisor, async (req, res) => res.json({ suggestions: await refreshCopilot(req.body?.sessionId, true) }));
  app.post("/api/ops/scan", requireSupervisor, (_req, res) => res.json({ results: runProactiveScan(BASE_URL) }));
  app.post("/api/ops/reset", requireSupervisor, async (req, res) => {
    resetOps();
    await resetPersistence();
    logEvent({ kind: "system", approver: sup(req), title: "Demo data reset", detail: "All systems re-seeded" });
    res.json({ ok: true });
  });
  return { app, addressedUntil, refreshCopilot, BASE_URL };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  createBackendApp
});
