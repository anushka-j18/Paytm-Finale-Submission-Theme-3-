export const inr = (n?: number | null) => (n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`);
export const when = (iso?: string) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
export const ago = (iso?: string) => {
  if (!iso) return "—";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  return s < 60 ? `${Math.round(s)}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86400 ? `${(s / 3600).toFixed(1)}h ago` : `${Math.round(s / 86400)}d ago`;
};

export async function api<T = any>(url: string, body?: any, opts: { method?: string; token?: string } = {}): Promise<{ ok: boolean; status: number; data: T }> {
  const r = await fetch(url, {
    method: opts.method || (body !== undefined ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", ...(opts.token ? { "x-supervisor-token": opts.token } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data };
}

/** Downscale an image file in the browser before upload (privacy + size). */
export function readImage(file: File, max = 1280): Promise<{ base64: string; mime: string; preview: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const preview = c.toDataURL("image/jpeg", 0.82);
      URL.revokeObjectURL(url);
      resolve({ base64: preview.split(",")[1], mime: "image/jpeg", preview });
    };
    img.onerror = reject;
    img.src = url;
  });
}

export const STATUS_STYLE: Record<string, string> = {
  NEW: "bg-slate-100 text-slate-700 ring-slate-300",
  INVESTIGATING: "bg-blue-50 text-blue-700 ring-blue-200",
  WAITING_FOR_BANK_INFORMATION: "bg-amber-50 text-amber-800 ring-amber-200",
  WAITING_FOR_HUMAN_REVIEW: "bg-orange-50 text-orange-800 ring-orange-200",
  REVERSAL_EXPECTED: "bg-violet-50 text-violet-700 ring-violet-200",
  REVERSAL_INITIATED: "bg-violet-50 text-violet-700 ring-violet-200",
  REVERSAL_PROCESSING: "bg-violet-50 text-violet-700 ring-violet-200",
  REVERSAL_CREDIT_CONFIRMED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  ESCALATED: "bg-rose-50 text-rose-700 ring-rose-200",
  RESOLVED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  CLOSED: "bg-slate-100 text-slate-500 ring-slate-200",
};
export const statusLabel = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (x) => x.toUpperCase());

export const RESULT_STYLE: Record<string, { cls: string; label: string }> = {
  PAYMENT_CONFIRMED: { cls: "bg-emerald-50 text-emerald-800 ring-emerald-200", label: "Payment confirmed" },
  MISSING_CREDIT: { cls: "bg-rose-50 text-rose-800 ring-rose-200", label: "Credit not found" },
  PENDING: { cls: "bg-amber-50 text-amber-800 ring-amber-200", label: "Pending" },
  FAILED: { cls: "bg-slate-100 text-slate-700 ring-slate-300", label: "Payment failed" },
  DISCREPANCY: { cls: "bg-orange-50 text-orange-800 ring-orange-200", label: "Amount discrepancy" },
  INSUFFICIENT_INFORMATION: { cls: "bg-slate-100 text-slate-700 ring-slate-300", label: "Need more information" },
};
