/**
 * Policy engine — THE POLICY ENGINE DECIDES THE TIER, NOT THE LLM.
 * Every action Myraa attempts passes through decide(); escalation triggers on the
 * live transcript are detected here in code. Thresholds, keyword lists, VIP and DND
 * lists live in /policy.config.json (owned by humans, hot-reloaded, editable live
 * from the ops console).
 */
import fs from "fs";
import path from "path";
import type { RiskTier } from "./ops";

export interface PolicyConfig {
  thresholds: {
    autoReversalMax: number; autoCashbackMax: number; autoGoodwillMax: number; vipEscalateAbove: number;
    minConfidence: number; approvalTimeoutSec: number; maxFailedAttempts: number; maxVerifyFailures: number;
    angryStreakToEscalate: number; repeatRefundWindowDays: number; tatAtRiskHours: number;
  };
  /** Turnaround-time policy per transaction scenario. ESTIMATES from configuration — never invented by the model. */
  tat: Record<string, { label: string; expectedHours: number | null; followUpMinutes?: number; escalateAfterHours: number; source: string }>;
  monitor: { baseIntervalSec: number; maxIntervalSec: number; backoffFactor: number; maxAttempts: number; tickMs: number };
  keywords: Record<"fraud" | "legal" | "humanRequest" | "scamCoaching" | "distress" | "angry", string[]>;
  vipCustomerIds: string[];
  dndPhones: string[];
  tierOverrides: Record<string, RiskTier>;
}

const DEFAULT_POLICY: PolicyConfig = {
  thresholds: {
    autoReversalMax: 5000, autoCashbackMax: 0, autoGoodwillMax: 0, vipEscalateAbove: 10000,
    minConfidence: 0.6, approvalTimeoutSec: 120, maxFailedAttempts: 3, maxVerifyFailures: 2,
    angryStreakToEscalate: 2, repeatRefundWindowDays: 30, tatAtRiskHours: 6,
  },
  keywords: {
    fraud: ["scam", "fraud", "hacked", "hack", "unknown transaction", "maine nahi kiya", "maine kuch nahi kiya", "unauthorised", "unauthorized", "dhokha"],
    legal: ["consumer court", "consumer forum", "court", "lawyer", "vakeel", "legal notice", "complaint to rbi", "rbi complaint", "ombudsman", "police complaint", "fir darj", "fir file", "file an fir", "police fir", "fir karunga", "fir karungi", "f.i.r"],
    humanRequest: ["talk to a human", "speak to a human", "real person", "human agent", "agent se baat", "insaan se baat", "manager se baat", "supervisor se baat", "talk to a manager", "talk to your manager", "customer care executive", "kisi aur se baat", "kisi insaan se"],
    scamCoaching: ["anydesk", "teamviewer", "screen share app", "otp batao", "otp maang", "bola otp", "kyc expire", "link pe click", "remote app", "refund ke liye otp"],
    distress: ["please help", "bahut pareshan", "ro raha", "ro rahi", "mar jaunga", "kuch samajh nahi", "confused", "bahut dar"],
    angry: ["worst", "bakwas", "chor", "cheat", "ridiculous", "useless", "bekaar", "pagal", "shame"],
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
    MERCHANT_MISSING_CREDIT: { label: "Sender shows success, merchant credit not found", expectedHours: 72, escalateAfterHours: 72, source: "DEMO CONFIG" },
  },
  monitor: { baseIntervalSec: 5, maxIntervalSec: 60, backoffFactor: 1.5, maxAttempts: 400, tickMs: 2000 },
};

const CONFIG_PATH = path.join(process.cwd(), "policy.config.json");
export let config: PolicyConfig = (() => {
  try { return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")); }
  catch { return DEFAULT_POLICY; }
})();

let onConfigChange: (c: PolicyConfig) => void = () => {};
let lastWritten = "";
export function setConfigListener(fn: (c: PolicyConfig) => void) { onConfigChange = fn; }

function reload() {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, "utf8");
    if (raw === lastWritten) return; // our own save from the console — already applied and logged
    config = JSON.parse(raw);
    console.log("[Policy] config reloaded");
    onConfigChange(config);
  } catch (e: any) {
    console.error("[Policy] invalid policy.config.json, keeping previous:", e.message);
  }
}
if (!process.env.VERCEL && fs.existsSync(CONFIG_PATH)) {
  fs.watchFile(CONFIG_PATH, { interval: 1000 }, reload).unref?.();
}

/** Humans edit thresholds/lists from the console; written to the config file. */
export function updateConfig(patch: Partial<PolicyConfig>) {
  const next: PolicyConfig = {
    ...config, ...patch,
    thresholds: { ...config.thresholds, ...(patch.thresholds || {}) },
    keywords: { ...config.keywords, ...(patch.keywords || {}) },
    tat: { ...config.tat, ...(patch.tat || {}) },
    monitor: { ...config.monitor, ...(patch.monitor || {}) },
  };
  for (const [k, v] of Object.entries(next.tat)) {
    if (v.expectedHours !== null && (typeof v.expectedHours !== "number" || v.expectedHours < 0)) throw new Error(`Invalid TAT expectedHours for ${k}`);
    if (typeof v.escalateAfterHours !== "number" || v.escalateAfterHours <= 0) throw new Error(`Invalid TAT escalateAfterHours for ${k}`);
  }
  for (const [k, v] of Object.entries(next.thresholds)) {
    if (typeof v !== "number" || !isFinite(v) || v < 0) throw new Error(`Invalid threshold ${k}`);
  }
  lastWritten = JSON.stringify(next, null, 2) + "\n";
  try { fs.writeFileSync(CONFIG_PATH, lastWritten); } catch {}
  config = next;
  return config;
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** Human-readable rule table, generated from config so it always matches the code. */
export function policyRules() {
  const t = config.thresholds;
  return [
    { id: "R0", tier: "AUTO", text: "GREEN: transaction lookup, merchant-credit lookup, case history, evidence collection, complaint creation, case status, follow-up scheduling" },
    { id: "R1", tier: "BLOCKED", text: "Myraa initiating a refund / reversal — never, for any reason (matching details, UTR, screenshot, pending status, customer claim or merchant report)" },
    { id: "R2", tier: "APPROVAL", text: "Manual reversal request when the bank's automatic reversal is missing or overdue — human approval only" },
    { id: "R3", tier: "APPROVAL", text: "Any financial adjustment: cashback credit, goodwill credit, wallet adjustment" },
    { id: "R4", tier: "APPROVAL", text: "Cashback exception: customer not eligible per offer rules but disputes it" },
    { id: "R5", tier: "AUTO", text: "Protective wallet freeze on suspected fraud (reversible by a human only) — then mandatory human takeover" },
    { id: "R6", tier: "ESCALATE", text: "Fraud / scam / unknown transaction keywords or account fraud flag" },
    { id: "R7", tier: "BLOCKED", text: "Ask for or accept OTP, UPI PIN, CVV or full card number" },
    { id: "R8", tier: "AUTO", text: "Read-only lookups, KYC guidance, Soundbox/QR diagnostics, technician booking, device replacement request" },
    { id: "R9", tier: "AUTO", text: "Log a qualified sales lead within pre-approved eligibility (Myraa never closes a loan)" },
    { id: "R10", tier: "APPROVAL", text: "Loan above pre-approved eligibility (approve, reject or counter-offer)" },
    { id: "R11", tier: "ESCALATE", text: `VIP customer (VIP list in config); any VIP matter above ${inr(t.vipEscalateAbove)}` },
    { id: "R12", tier: "APPROVAL", text: "Sensitive dispute submission to a bank (filed on the bank portal only after approval)" },
    { id: "R13", tier: "ESCALATE", text: "Merchant discrepancy: sender-side and merchant-side amounts disagree → supervisor review" },
    { id: "R14", tier: "ESCALATE", text: "Case overdue against its TAT policy, or monitoring retries exhausted" },
    { id: "R15", tier: "ESCALATE", text: "Legal or regulatory threat (consumer court, RBI complaint, lawyer…)" },
    { id: "R16", tier: "ESCALATE", text: `Sustained anger (${t.angryStreakToEscalate}+ angry turns in a row) or distress` },
    { id: "R17", tier: "ESCALATE", text: `Repeated failure: ${t.maxFailedAttempts}+ failed attempts in one conversation` },
    { id: "R18", tier: "ESCALATE", text: "Customer asks for a human — honoured immediately, never argued" },
    { id: "R19", tier: "ESCALATE", text: `Identity verification failed ${t.maxVerifyFailures} times — no account actions allowed` },
    { id: "R20", tier: "ESCALATE", text: `Low confidence (< ${t.minConfidence}) or issue outside the tool set` },
    { id: "R21", tier: "ESCALATE", text: "Tool or system failure (bank portal down, API error, automation failure)" },
    { id: "R22", tier: "ESCALATE", text: "Vulnerable customer: scam coaching on the call (remote-access app, OTP requests)" },
    { id: "R23", tier: "ESCALATE", text: "Settlement hold for KYC / compliance → human compliance review" },
    { id: "R24", tier: "BLOCKED", text: "Outbound call to a number on the DND list" },
    { id: "R25", tier: "BLOCKED", text: "Myraa unfreezing an account, closing a fraud/escalated conversation, or resolving a complaint case (cases resolve only on verified backend events or a human)" },
    { id: "R26", tier: "BLOCKED", text: "Model approving its own action — approvals only from an authenticated supervisor" },
    { id: "R27", tier: "BLOCKED", text: "Treating a screenshot / UTR / sender-side SUCCESS as proof of merchant credit — only the merchant-side ledger counts" },
    { id: "V1", tier: "BLOCKED", text: "Wrapping up a conversation while a pending/failed-debit payment discussed in it has no tracking case" },
  ];
}

/** Applicable TAT policy for a transaction scenario. Returns null when no policy is configured. */
export function tatPolicy(key: string) {
  return config.tat[key] || null;
}

export interface PolicyDecision { tier: RiskTier; rule: string; reason: string }

export function decide(action: string, ctx: {
  amount?: number; vip?: boolean; withinEligibility?: boolean; offerValid?: boolean;
  duplicate?: boolean; differentDestination?: boolean; confidence?: number;
}): PolicyDecision {
  const t = config.thresholds;
  const amt = ctx.amount ?? 0;
  const override = config.tierOverrides?.[action];
  if (override) return { tier: override, rule: "CFG", reason: `Tier overridden in policy config for ${action}` };
  if (ctx.confidence !== undefined && ctx.confidence < t.minConfidence && action !== "freezeAccount") {
    return { tier: "ESCALATE", rule: "R20", reason: `Model confidence ${ctx.confidence} below ${t.minConfidence}` };
  }
  switch (action) {
    case "initiateRefund":
      return { tier: "BLOCKED", rule: "R1", reason: "Myraa never initiates refunds; she tracks the bank's reversal and escalates" };
    case "manualReversalRequest":
      if (ctx.vip && amt > t.vipEscalateAbove) return { tier: "ESCALATE", rule: "R11", reason: "VIP account, high value" };
      return { tier: "APPROVAL", rule: "R2", reason: "Manual reversal request — only a human may approve" };
    case "raiseBankDispute":
      return { tier: "APPROVAL", rule: "R12", reason: "Sensitive dispute submission to the bank" };
    case "creditCashback":
      if (!ctx.offerValid) return { tier: "APPROVAL", rule: "R4", reason: "Offer conditions not met — supervisor exception required" };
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

const esc = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole-word / whole-phrase match, so "fir" doesn't fire on "first" or "hack" on "hackathon". */
const has = (t: string, list: string[]) => list.find((k) => new RegExp(`(^|[^\\p{L}\\p{N}])${esc(k.toLowerCase())}($|[^\\p{L}\\p{N}])`, "u").test(t));

/** Detects a customer reading out an OTP / PIN / CVV so Myraa can stop them. */
export function detectSecretSharing(text: string): string | null {
  const t = text.toLowerCase();
  const mentions = /\b(otp|o\.t\.p|pin|cvv|password|one time password)\b/.test(t);
  const digits = (t.match(/\d/g) || []).length;
  if (mentions && digits >= 4) return "Customer appears to be sharing an OTP/PIN/CVV";
  if (digits >= 15 && /(card|debit|credit)/.test(t)) return "Customer appears to be sharing a full card number";
  return null;
}

export type TriggerKind = "fraud" | "legal" | "humanRequest" | "scamCoaching" | "distress";
/** Code-side escalation triggers on what the customer said. */
export function detectTriggers(text: string): { kind: TriggerKind; keyword: string }[] {
  const t = text.toLowerCase();
  const out: { kind: TriggerKind; keyword: string }[] = [];
  for (const kind of ["fraud", "legal", "humanRequest", "scamCoaching", "distress"] as TriggerKind[]) {
    const k = has(t, config.keywords[kind] || []);
    if (k) out.push({ kind, keyword: k });
  }
  return out;
}

export function quickSentiment(text: string): "positive" | "neutral" | "negative" | "angry" | null {
  const t = text.toLowerCase();
  if (has(t, config.keywords.angry) || has(t, config.keywords.legal)) return "angry";
  if (/(not happy|frustrat|upset|still not|kab tak|pareshan|problem|issue|kat gaye|failed|nahi aaya)/.test(t)) return "negative";
  if (/(thank|thanks|great|perfect|awesome|dhanyavaad|shukriya|bahut accha|helpful)/.test(t)) return "positive";
  return null;
}

const LANG_NAMES: Record<string, string> = {
  english: "English", hindi: "Hindi", hinglish: "Hinglish", marathi: "Marathi", tamil: "Tamil",
  telugu: "Telugu", bengali: "Bengali", gujarati: "Gujarati", kannada: "Kannada", malayalam: "Malayalam",
  punjabi: "Punjabi", urdu: "Urdu", spanish: "Spanish", french: "French",
};

/**
 * Detects an explicit language-switch request or the user's clear spoken/written language.
 * Short/ambiguous fragments return null so an active language lock isn't broken by ASR noise.
 */
export function detectUserLanguage(raw: string): { lang: string; explicit: boolean } | null {
  const s = String(raw || "").trim();
  if (!s) return null;
  const low = s.toLowerCase();

  // 1. Explicit switch request ("speak in English", "Marathi mein baat karo", "Gujarati ma bolo", etc.)
  const exp = low.match(/\b(?:speak|talk|reply|answer|write|chat|switch|bolo|bol|baat|bolna|bola)\s+(?:in\s+|to\s+)?(english|hindi|hinglish|marathi|tamil|telugu|bengali|gujarati|kannada|malayalam|punjabi|urdu|spanish|french)\b/i)
    || low.match(/\b(english|hindi|hinglish|marathi|tamil|telugu|bengali|gujarati|kannada|malayalam|punjabi|urdu|spanish|french)\s+(?:mein|madhe|ma|me|please|only)\b/i);
  if (exp) {
    const key = exp[1].toLowerCase();
    return { lang: LANG_NAMES[key] || key, explicit: true };
  }

  // 2. Distinct regional scripts
  if (/[\u0B80-\u0BFF]/.test(s)) return { lang: "Tamil", explicit: false };
  if (/[\u0C00-\u0C7F]/.test(s)) return { lang: "Telugu", explicit: false };
  if (/[\u0980-\u09FF]/.test(s)) return { lang: "Bengali", explicit: false };
  if (/[\u0A80-\u0AFF]/.test(s)) return { lang: "Gujarati", explicit: false };
  if (/[\u0C80-\u0CFF]/.test(s)) return { lang: "Kannada", explicit: false };
  if (/[\u0D00-\u0D7F]/.test(s)) return { lang: "Malayalam", explicit: false };
  if (/[\u0A00-\u0A7F]/.test(s)) return { lang: "Punjabi", explicit: false };

  // 3. Gujarati (Unicode/Devanagari-transcribed ASR or Romanized Gujarati — check BEFORE Hindi/Hinglish)
  if (/(छे|नथी|तमे|तमने|तमारा|तमारी|तमारो|थायो|थयु|थाय|हतु|हती|हजु|सुधी|मळ्यो|मल्यो|करो छो|करु छु|कर्यु|ना रोज|सवेरे.*वाजे|वागे|केम छो)/.test(s)
    || /\b(tame|tamne|tamaro|tamari|tamaru|chhe|nathi|thayo|thayu|thase|malyo|malyu|melo\s+nathi|haju|aajon|sudhi|kari\s+shako|karo\s+cho|karu\s+chu|hatu|hati|hata|maro|mari|maru|kyare|ketla|shun|na\s+roj|savare|vage|karyu|che\s+ke\s+nahi)\b/i.test(low)
    || (/\bche\b/i.test(low) && /\b(tame|thayo|malyo|nathi|su|kem|maro|tamaro|karto|karo)\b/i.test(low))) {
    return { lang: "Gujarati", explicit: false };
  }

  // 4. Marathi (Devanagari or Romanized strong markers — check BEFORE Hindi/Hinglish)
  if (/(आहे|आहेत|नाही का|माझ्या|माझे|माझा|माझी|तुम्ही|तुमची|तुमचा|तुमचे|तुम्हाला|मला|आम्ही|आमच्या|सांगा|झाले|झाला|झाली|झालं|नाहीये|मिळाले|मिळाला|मिळाली|भेटले|पाठवले|दुकानात|खात्यात|नमस्कार|बोलतोय|बोलतेय|बघू|कृपया|तपासून|सांगू शकता|करू शकतो|करू शकते|जेवायला|आता|पुढे|नको|होय|काय झालं|कसं|केलं|केली|केला)/.test(s)
    || /\b(aahe|aahet|maza|mazya|majha|majhya|majhi|tumhi|tumchi|tumcha|tumche|tumhala|mala|amhi|amcha|amchi|krupaya|sangta|sanga|sangu\s+shakta|dukanat|paise\s+aale|zale|zala|zali|zhale|zhala|zhali|madhe|boltoy|boltey|jaun\s+shakto|shakto|shakte|shakta|aata|nako|bhetle|pathavle|kela|keli|kele|kaay|kasa|kashi|tapasun|khatyat|dhanyawad)\b/i.test(low)
    || (/\bmi\b/i.test(low) && /\b(aahe|shakto|shakte|jaun|kelo|kela|karto|karte|boltoy|aata)\b/i.test(low))) {
    return { lang: "Marathi", explicit: false };
  }

  // 5. Hindi / Hinglish (only when unmistakably Hindi/Hinglish — never trigger on shared words like "paisa" or "nahi" alone)
  if (/[\u0900-\u097F]/.test(s) && /(है|हैं|हूँ|मेरा|मेरी|मुझे|बताइए|बताओ|कैसे|क्या|नहीं|आपका|आपकी|आपको|कीजिए|हो गया|कर रहा|कर रही)/.test(s)) {
    return { lang: "Hindi", explicit: false };
  }
  const hinglishHits = low.match(/\b(mera|meri|mere|mujhe|bataiye|batao|aapka|aapki|aapko|kijiye|karti|karna|kiye|sakti|sakta|chahiye|kat gaye|kar raha|kar rahi|hoga|hua hai|nahi aaye|aaye|gaye|kab tak|kahan|kya|hai|hain|hoon)\b/gi) || [];
  if (hinglishHits.length >= 2) {
    return { lang: "Hinglish", explicit: false };
  }

  // 6. Clear multi-word English or Spanish (avoid flipping on short 1-2 word ASR noise)
  const words = low.split(/\s+/).filter(Boolean);
  if (words.length >= 3 && /\b(hola|gracias|por favor|buenos dias|buenas tardes|disculpa|ayuda|necesito|dinero|pago|cuenta|quiero|puedes)\b/i.test(low)) {
    return { lang: "Spanish", explicit: false };
  }
  if (words.length >= 3 && /^[a-z0-9\s.,?!'"₹-]+$/i.test(s) && /\b(the|is|are|was|were|have|has|my|your|please|check|payment|account|money|complaint|status|hello|thank|could|would|can|need|help)\b/.test(low)) {
    return { lang: "English", explicit: false };
  }

  return null;
}
