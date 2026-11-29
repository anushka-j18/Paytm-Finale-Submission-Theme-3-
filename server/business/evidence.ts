/**
 * Evidence: payment screenshots / receipts / notes.
 * Extracted fields are UNVERIFIED input (extractedVerified: false) and are always cross-checked
 * against backend records. Images are stored locally (server/uploads), downscaled by the client,
 * and nothing beyond the image and the extracted payment fields is retained.
 */
import fs from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { db, uid, Evidence } from "./db";
import { logEvent } from "./ops";

const UPLOAD_DIR = process.env.VERCEL
  ? path.join("/tmp", "myraa-uploads")
  : path.join(process.cwd(), "server", "uploads");
const MAX_BYTES = 3 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

export function saveEvidence(owner: Evidence["owner"], input: { base64?: string; mime?: string; note?: string; kind?: Evidence["kind"]; extracted?: Evidence["extracted"] }) {
  let fileName: string | undefined;
  if (input.base64) {
    if (!input.mime || !ALLOWED.has(input.mime)) throw new Error("Only JPEG, PNG or WebP images are accepted");
    const buf = Buffer.from(input.base64, "base64");
    if (buf.length > MAX_BYTES) throw new Error("Image too large (max 3 MB)");
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    fileName = `${uid("EVF")}.${input.mime.split("/")[1]}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, fileName), buf);
  }
  const ev: Evidence = {
    id: uid("EVD"), owner, kind: input.kind || (input.base64 ? "SCREENSHOT" : "NOTE"), fileName, mime: input.mime, note: input.note,
    extracted: input.extracted, extractedVerified: false, uploadedAt: new Date().toISOString(),
  };
  db.evidence.push(ev);
  return ev;
}

export function evidenceFilePath(id: string) {
  const e = db.evidence.find((x) => x.id === id);
  if (!e?.fileName) return null;
  const p = path.join(UPLOAD_DIR, path.basename(e.fileName));
  return fs.existsSync(p) ? { path: p, mime: e.mime || "image/jpeg" } : null;
}

const VISION_MODELS = () => [
  process.env.VISION_MODEL || "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
];

/** Vision extraction with Gemini (with timeout + fallback models). Returns UNVERIFIED fields. */
export async function extractPaymentDetails(base64: string, mime: string): Promise<{ ok: boolean; extracted?: Evidence["extracted"]; error?: string }> {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim().replace(/^["']|["']$/g, "");
  if (!apiKey) return { ok: false, error: "Vision model not configured" };
  try {
    const ai = new GoogleGenAI({ apiKey });
    const contents = [{
      role: "user",
      parts: [
        { inlineData: { data: base64, mimeType: mime } },
        { text: "This is a screenshot of a UPI / bank payment. Extract ONLY what is visibly written. Return JSON with keys: utr (12-digit UPI ref / UTR / transaction ID digits only, or null), amount (number in rupees or null), date (as shown or null), time (as shown or null), status (as shown, e.g. 'Successful'/'Pending'/'Failed', or null), payer (sender name if shown or null), payee (receiver name/UPI ID if shown or null), app (payment app name if identifiable or null), confidence ('high'|'medium'|'low'). Do not guess missing values." },
      ],
    }];
    let r: any = null;
    let lastErr: any = null;
    for (const model of VISION_MODELS()) {
      try {
        const cfg: any = { responseMimeType: "application/json" };
        if (/^gemini-2\.5/.test(model)) cfg.thinkingConfig = { thinkingBudget: 0 };
        r = await Promise.race([
          ai.models.generateContent({ model, contents, config: cfg }),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 15000)),
        ]);
        break;
      } catch (err: any) {
        lastErr = err;
        console.warn(`[Evidence] ${model} failed (${err?.message})`);
      }
    }
    if (!r) throw lastErr || new Error("All vision models failed");
    const j = JSON.parse(r.text || "{}");
    const extracted: Evidence["extracted"] = {
      utr: j.utr ? String(j.utr).replace(/[^A-Za-z0-9]/g, "").toUpperCase() || undefined : undefined,
      amount: typeof j.amount === "number" ? j.amount : j.amount ? Number(String(j.amount).replace(/[^\d.]/g, "")) || undefined : undefined,
      date: j.date || undefined, time: j.time || undefined, status: j.status || undefined,
      payer: j.payer || undefined, payee: j.payee || undefined, app: j.app || undefined, confidence: j.confidence || undefined,
    };
    logEvent({ kind: "tool", tier: "INFO", rule: "R27", title: "🔎 Screenshot read by vision model (unverified)", detail: `UTR ${extracted.utr || "?"} · ₹${extracted.amount ?? "?"} · ${extracted.status || "?"}`, action: "extract_payment_details_from_image" });
    return { ok: true, extracted };
  } catch (e: any) {
    return { ok: false, error: `Could not read the screenshot: ${e.message}` };
  }
}
