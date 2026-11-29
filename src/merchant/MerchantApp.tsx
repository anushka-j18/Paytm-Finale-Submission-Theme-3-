import { useEffect, useState } from "react";
import { Bell, Search, Upload, ShieldCheck, FileWarning, CheckCircle2, Loader2, Store, Landmark, X, Camera } from "lucide-react";
import { api, inr, when, ago, readImage, STATUS_STYLE, statusLabel, RESULT_STYLE } from "../lib/ui";
import { CaseDetail } from "../components/CaseDetail";
import { MyraaCallPanel } from "../components/MyraaCallPanel";

export default function MerchantApp() {
  const [accounts, setAccounts] = useState<any>(null);
  const [mid, setMid] = useState(() => localStorage.getItem("myraa_merchant") || "M2001");
  const [ov, setOv] = useState<any>(null);
  const [openRef, setOpenRef] = useState<string | null>(null);
  const [showBell, setShowBell] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);

  // check-a-payment form
  const [utr, setUtr] = useState("");
  const [amount, setAmount] = useState("");
  const [txnTime, setTxnTime] = useState("");
  const [notes, setNotes] = useState("");
  const [shot, setShot] = useState<{ preview: string; evidenceId?: string; extracted?: any; reading?: boolean } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [created, setCreated] = useState<any>(null);
  const [formErr, setFormErr] = useState("");

  const load = () => api(`/api/merchant/${mid}/overview`).then((r) => r.ok && setOv(r.data));
  useEffect(() => { api("/api/demo/accounts").then((r) => setAccounts(r.data)); }, []);
  useEffect(() => { localStorage.setItem("myraa_merchant", mid); setOv(null); resetForm(); load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [mid]);

  const resetForm = () => { setUtr(""); setAmount(""); setTxnTime(""); setNotes(""); setShot(null); setResult(null); setCreated(null); setFormErr(""); };

  const onScreenshot = async (f?: File) => {
    if (!f) return;
    const img = await readImage(f);
    setShot({ preview: img.preview, reading: true });
    const r = await api("/api/evidence", { ownerKind: "merchant", ownerId: mid, base64: img.base64, mime: img.mime, note: "Customer payment screenshot", sessionId });
    if (!r.ok) { setFormErr(r.data?.error || "Upload failed"); setShot(null); return; }
    const x = r.data.extracted;
    setShot({ preview: img.preview, evidenceId: r.data.evidence.id, extracted: x, reading: false });
    if (x?.utr && !utr) setUtr(x.utr);
    if (x?.amount && !amount) setAmount(String(x.amount));
    if ((x?.date || x?.time) && !txnTime) setTxnTime([x.date, x.time].filter(Boolean).join(" "));
  };

  const verify = async () => {
    setFormErr(""); setCreated(null); setVerifying(true);
    const r = await api(`/api/merchant/${mid}/verify`, { utr, amount: amount ? Number(amount) : undefined });
    setVerifying(false);
    setResult(r.data);
  };

  const register = async (force = false) => {
    setFormErr("");
    const r = await api(`/api/merchant/${mid}/complaints`, { utr, amount: amount ? Number(amount) : undefined, txnTime, notes, evidenceIds: shot?.evidenceId ? [shot.evidenceId] : [], force });
    if (r.data.case) { setCreated(r.data); load(); } else setFormErr(r.data.message || r.data.error || "Could not register");
  };

  const unread = (ov?.notifications || []).filter((n: any) => !n.read).length;
  const s = ov?.stats;
  const canRegister = result && ["MISSING_CREDIT", "PENDING", "DISCREPANCY"].includes(result.result);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white flex items-center justify-center font-display font-bold">M</div>
            <div className="min-w-0">
              <div className="font-display font-semibold leading-tight">Myraa <span className="hidden sm:inline text-slate-400 font-normal">Paytm for Business</span></div>
              <div className="hidden sm:block text-[11px] text-slate-500 truncate">From payment confusion to verified resolution</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-[10px] font-mono px-2 py-1 rounded bg-amber-100 text-amber-800">DEMO DATA · simulated bank</span>
            <select aria-label="Demo merchant" value={mid} onChange={(e) => setMid(e.target.value)} className="text-sm rounded-lg ring-1 ring-slate-300 px-2 py-1.5 bg-white max-w-[160px] sm:max-w-[220px]">
              {(accounts?.merchants || []).map((m: any) => <option key={m.id} value={m.id}>{m.name} ({m.city})</option>)}
            </select>
            <div className="relative">
              <button aria-label="Notifications" onClick={() => { setShowBell(!showBell); if (!showBell && unread) api("/api/notifications/read", { kind: "merchant", id: mid }); }} className="relative p-2 rounded-lg hover:bg-slate-100 cursor-pointer">
                <Bell size={18} />{unread > 0 && <span className="absolute -top-0.5 -right-0.5 text-[10px] min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white flex items-center justify-center">{unread}</span>}
              </button>
              {showBell && (
                <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto bg-white rounded-xl shadow-xl ring-1 ring-slate-200 p-2 z-50">
                  {(ov?.notifications || []).length === 0 ? <div className="text-sm text-slate-500 p-3">No notifications yet.</div> : ov.notifications.map((n: any) => (
                    <button key={n.id} onClick={() => { if (n.caseRef) setOpenRef(n.caseRef); setShowBell(false); }} className="w-full text-left p-2 rounded-lg hover:bg-slate-50 cursor-pointer">
                      <div className="text-sm font-medium">{n.title}</div><div className="text-xs text-slate-600">{n.message}</div><div className="text-[10px] text-slate-400 mt-0.5">{ago(n.sentAt)}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-[1fr_380px] gap-6">
        <div className="space-y-6 min-w-0">
          {ov?.merchant && (
            <div className="flex items-center gap-2 text-sm text-slate-600 flex-wrap">
              <Store size={16} /> <b className="text-slate-900">{ov.merchant.businessName}</b> · {ov.merchant.ownerName} · <span className="font-mono text-xs">{ov.merchant.vpa}</span> · settles to {ov.merchant.settlementBank}
              {ov.merchant.qr !== "ACTIVE" && <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">QR {ov.merchant.qr.toLowerCase()}</span>}
            </div>
          )}

          {/* overview */}
          <section className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3" aria-label="Overview">
            {[["Total complaints", s?.total], ["Open", s?.open], ["Under investigation", s?.investigating], ["Pending reversals", s?.pendingReversals], ["Delayed", s?.delayed], ["Resolved", s?.resolved], ["Avg resolution", s?.avgResolutionHours != null ? `${s.avgResolutionHours}h` : "—"]].map(([k, v]) => (
              <div key={k as string} className="bg-white rounded-xl ring-1 ring-slate-200 px-3 py-2.5">
                <div className="text-[11px] text-slate-500">{k}</div>
                <div className={`text-xl font-display font-semibold ${k === "Delayed" && Number(v) > 0 ? "text-rose-600" : ""}`}>{v ?? "—"}</div>
              </div>
            ))}
          </section>

          {/* check a payment */}
          <section className="bg-white rounded-2xl ring-1 ring-slate-200 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-lg flex items-center gap-2"><Search size={18} /> Check a customer payment</h2>
              {(result || utr) && <button onClick={resetForm} className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer">Clear</button>}
            </div>
            <p className="text-sm text-slate-500 mt-1">Customer says they paid but you don't see the money? Enter the UTR or upload their screenshot. We check <b>your own merchant records</b> — a screenshot alone is never treated as proof.</p>

            <div className="grid sm:grid-cols-[1fr_auto] gap-4 mt-4">
              <div className="grid sm:grid-cols-3 gap-3">
                <label className="text-xs text-slate-600 sm:col-span-1">UTR / UPI reference
                  <input value={utr} onChange={(e) => setUtr(e.target.value.replace(/\D/g, "").slice(0, 16))} inputMode="numeric" placeholder="12 digits" className="w-full mt-1 rounded-lg ring-1 ring-slate-300 px-3 py-2 text-sm font-mono outline-none focus:ring-indigo-500" />
                </label>
                <label className="text-xs text-slate-600">Amount (₹)
                  <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder="2000" className="w-full mt-1 rounded-lg ring-1 ring-slate-300 px-3 py-2 text-sm outline-none focus:ring-indigo-500" />
                </label>
                <label className="text-xs text-slate-600">Date & time (approx.)
                  <input value={txnTime} onChange={(e) => setTxnTime(e.target.value)} placeholder="today 2 pm" className="w-full mt-1 rounded-lg ring-1 ring-slate-300 px-3 py-2 text-sm outline-none focus:ring-indigo-500" />
                </label>
                <label className="text-xs text-slate-600 sm:col-span-3">Notes (optional)
                  <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Customer Yash paid at the counter" className="w-full mt-1 rounded-lg ring-1 ring-slate-300 px-3 py-2 text-sm outline-none focus:ring-indigo-500" />
                </label>
              </div>
              <div className="w-full sm:w-40">
                {shot ? (
                  <div className="relative rounded-xl overflow-hidden ring-1 ring-slate-200">
                    <img src={shot.preview} alt="Uploaded payment screenshot" className="w-full h-36 object-cover" />
                    <button aria-label="Remove screenshot" onClick={() => setShot(null)} className="absolute top-1 right-1 p-1 rounded bg-white/90 cursor-pointer"><X size={12} /></button>
                    <div className="text-[10px] px-2 py-1 bg-white">{shot.reading ? <span className="flex items-center gap-1"><Loader2 size={10} className="animate-spin" />Reading screenshot…</span> : shot.extracted?.utr ? <span className="text-amber-700">Read UTR {shot.extracted.utr} — unverified</span> : "Could not read details"}</div>
                  </div>
                ) : (
                  <label className="h-36 rounded-xl border-2 border-dashed border-slate-300 hover:border-indigo-400 flex flex-col items-center justify-center text-xs text-slate-500 cursor-pointer text-center px-2">
                    <Upload size={18} className="mb-1" /> Upload payment screenshot <span className="text-[10px] mt-1 flex items-center gap-1"><Camera size={10} />or take a photo</span>
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onScreenshot(e.target.files?.[0])} />
                  </label>
                )}
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button disabled={utr.length < 10 || verifying} onClick={verify} className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium disabled:opacity-40 cursor-pointer flex items-center gap-2">
                {verifying ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />} Verify payment
              </button>
              {formErr && <span className="text-sm text-rose-600">{formErr}</span>}
            </div>

            {result && !created && (
              <div className="mt-5 rounded-xl ring-1 ring-slate-200 p-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-sm font-semibold px-2.5 py-1 rounded-full ring-1 ${RESULT_STYLE[result.result]?.cls}`}>{RESULT_STYLE[result.result]?.label}</span>
                  <span className="text-xs text-slate-500">checked {when(result.checkedAt)}</span>
                </div>
                <p className="text-sm mt-2">{result.explanation}</p>
                {result.senderSide && (
                  <div className="grid sm:grid-cols-2 gap-3 mt-3">
                    <div className="rounded-lg bg-slate-50 p-3 text-sm"><div className="text-xs text-slate-500 flex items-center gap-1"><Landmark size={12} />Customer's payment (switch)</div><b>{inr(result.senderSide.amount)}</b> · {result.senderSide.status} · {result.senderSide.payer}<div className="text-xs text-slate-500">{when(result.senderSide.time)}</div></div>
                    <div className={`rounded-lg p-3 text-sm ${result.merchantSide?.found ? "bg-emerald-50" : "bg-rose-50"}`}><div className="text-xs text-slate-500 flex items-center gap-1"><Store size={12} />Your merchant account</div>{result.merchantSide?.found ? <><b>{inr(result.merchantSide.amount)}</b> credited {when(result.merchantSide.creditedAt)}</> : <b className="text-rose-700">Not credited</b>}</div>
                  </div>
                )}
                <details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer">What we checked</summary><ul className="list-disc pl-5 mt-1">{result.checks.map((c: string, i: number) => <li key={i}>{c}</li>)}</ul></details>
                {canRegister && (
                  <button onClick={() => register(false)} className="mt-4 w-full sm:w-auto px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer flex items-center justify-center gap-2"><FileWarning size={16} /> Register Merchant Complaint</button>
                )}
                {result.result === "INSUFFICIENT_INFORMATION" && utr.length >= 10 && (
                  <button onClick={() => register(true)} className="mt-4 px-4 py-2 rounded-lg ring-1 ring-slate-300 text-sm cursor-pointer">The UTR is correct — register for a specialist to investigate</button>
                )}
              </div>
            )}

            {created && (
              <div className="mt-5 rounded-xl bg-emerald-50 ring-1 ring-emerald-200 p-5">
                <div className="text-sm text-emerald-800 flex items-center gap-1"><CheckCircle2 size={16} /> {created.status === "DUPLICATE" ? "You already have an open complaint for this payment" : "Your merchant-side complaint is registered"}</div>
                <div className="text-xs text-emerald-700 mt-2">Your reference number</div>
                <div className="text-3xl font-display font-bold tracking-tight text-emerald-900">{created.case.ref}</div>
                <div className="text-sm mt-2 text-slate-700"><b>Status:</b> {statusLabel(created.case.status)} · <b>Next:</b> {created.case.nextAction}</div>
                {created.case.expectedBy && <div className="text-xs text-slate-600 mt-1">Expected update by {when(created.case.expectedBy)} (estimate)</div>}
                <button onClick={() => setOpenRef(created.case.ref)} className="mt-3 text-sm px-3 py-1.5 rounded-lg bg-white ring-1 ring-emerald-300 cursor-pointer">View case timeline</button>
              </div>
            )}
          </section>

          {/* complaints */}
          <section className="bg-white rounded-2xl ring-1 ring-slate-200">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between"><h2 className="font-display font-semibold">Your complaints</h2><span className="text-xs text-slate-500">updates live</span></div>
            {!ov ? <div className="p-5 text-sm text-slate-500">Loading…</div> : ov.cases.length === 0 ? <div className="p-5 text-sm text-slate-500">No complaints yet.</div> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">{["Ticket", "UTR", "Amount", "Date", "Issue", "Status", "Last update", "Next action"].map((h) => <th key={h} className="px-4 py-2 font-medium">{h}</th>)}</tr></thead>
                  <tbody>
                    {ov.cases.map((c: any) => (
                      <tr key={c.ref} onClick={() => setOpenRef(c.ref)} className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer">
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold text-indigo-700 whitespace-nowrap">{c.ref}</td>
                        <td className="px-4 py-2.5 font-mono text-xs">{c.utr || "—"}</td>
                        <td className="px-4 py-2.5">{inr(c.amount)}</td>
                        <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">{when(c.txnTime || c.createdAt)}</td>
                        <td className="px-4 py-2.5 text-xs">{c.category}</td>
                        <td className="px-4 py-2.5"><span className={`text-[11px] px-2 py-0.5 rounded-full ring-1 whitespace-nowrap ${STATUS_STYLE[c.status]}`}>{statusLabel(c.status)}</span>{c.overdue && <span className="ml-1 text-[10px] text-rose-600">delayed</span>}</td>
                        <td className="px-4 py-2.5 text-xs text-slate-600 max-w-[220px] truncate" title={c.lastUpdate}>{ago(c.updatedAt)} · {c.lastUpdate}</td>
                        <td className="px-4 py-2.5 text-xs text-slate-600 max-w-[220px] truncate" title={c.nextAction}>{c.nextAction}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white rounded-2xl ring-1 ring-slate-200 p-5">
            <h2 className="font-display font-semibold">Recent credits in your account</h2>
            <p className="text-xs text-slate-500">Your merchant ledger — the only record that proves money reached you.</p>
            <div className="mt-3 divide-y divide-slate-100">
              {(ov?.recentCredits || []).map((c: any) => <div key={c.id} className="py-2 flex justify-between text-sm"><span className="font-mono text-xs text-slate-600">{c.utr}</span><span>{inr(c.amount)}</span><span className="text-xs text-slate-500">{when(c.creditedAt)}</span></div>)}
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 self-start">
          <MyraaCallPanel role="merchant" accountId={mid} onSession={setSessionId} onActivity={load} />
          <p className="text-[11px] text-slate-500 px-1">Myraa checks your records, registers <b>your own</b> complaint, tracks it and tells you only what the bank confirms. She never moves money. Screenshots you upload while talking are shared with her automatically.</p>
        </aside>
      </main>

      {openRef && <CaseDetail refId={openRef} as={`merchant:${mid}`} onClose={() => { setOpenRef(null); load(); }} />}
    </div>
  );
}
