import { useEffect, useState } from "react";
import { Bell, Radar, CheckCircle2, Clock, XCircle, RotateCcw } from "lucide-react";
import { api, inr, when, ago, STATUS_STYLE, statusLabel } from "../lib/ui";
import { CaseDetail } from "../components/CaseDetail";
import { MyraaCallPanel } from "../components/MyraaCallPanel";

const CLASS: Record<string, { label: string; cls: string; Icon: any; hint: string }> = {
  SUCCESS: { label: "Successful", cls: "text-emerald-700 bg-emerald-50", Icon: CheckCircle2, hint: "" },
  PENDING: { label: "Processing", cls: "text-amber-800 bg-amber-50", Icon: Clock, hint: "Please don't pay again until it's confirmed." },
  FAILED_NO_DEBIT: { label: "Failed · not debited", cls: "text-slate-700 bg-slate-100", Icon: XCircle, hint: "No money left your account. You can retry." },
  FAILED_DEBIT_REVERSAL_EXISTS: { label: "Failed · reversal in progress", cls: "text-violet-700 bg-violet-50", Icon: RotateCcw, hint: "Your bank has started returning the money." },
  FAILED_DEBIT_NO_REVERSAL: { label: "Failed · debited", cls: "text-rose-700 bg-rose-50", Icon: XCircle, hint: "Track it — we'll follow up with the bank." },
  REVERSAL_CREDIT_CONFIRMED: { label: "Money returned", cls: "text-emerald-700 bg-emerald-50", Icon: CheckCircle2, hint: "Credited back to your account." },
};

export default function CustomerApp() {
  const [accounts, setAccounts] = useState<any>(null);
  const [cid, setCid] = useState(() => localStorage.getItem("myraa_customer") || "C1001");
  const [ov, setOv] = useState<any>(null);
  const [openRef, setOpenRef] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ref?: string } | null>(null);
  const [showBell, setShowBell] = useState(false);

  const load = () => api(`/api/customer/${cid}/overview`).then((r) => r.ok && setOv(r.data));
  useEffect(() => { api("/api/demo/accounts").then((r) => setAccounts(r.data)); }, []);
  useEffect(() => { localStorage.setItem("myraa_customer", cid); setOv(null); setMsg(null); load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [cid]);

  const track = async (utr: string) => {
    const r = await api(`/api/customer/${cid}/complaints`, { utr });
    if (r.data.case) { setMsg({ text: r.data.status === "DUPLICATE" ? "You already have an open case for this payment" : "Case registered — we'll notify you on every verified update", ref: r.data.case.ref }); load(); }
    else setMsg({ text: r.data.message || "Could not register" });
  };
  const unread = (ov?.notifications || []).filter((n: any) => !n.read).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3"><div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white flex items-center justify-center font-display font-bold">M</div><div className="font-display font-semibold">Myraa <span className="text-slate-400 font-normal">Paytm Support</span></div></div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-[10px] font-mono px-2 py-1 rounded bg-amber-100 text-amber-800">DEMO DATA</span>
            <select aria-label="Demo customer" value={cid} onChange={(e) => setCid(e.target.value)} className="text-sm rounded-lg ring-1 ring-slate-300 px-2 py-1.5 bg-white">{(accounts?.customers || []).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <div className="relative">
              <button aria-label="Notifications" onClick={() => { setShowBell(!showBell); if (!showBell && unread) api("/api/notifications/read", { kind: "customer", id: cid }); }} className="relative p-2 rounded-lg hover:bg-slate-100 cursor-pointer"><Bell size={18} />{unread > 0 && <span className="absolute -top-0.5 -right-0.5 text-[10px] min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white flex items-center justify-center">{unread}</span>}</button>
              {showBell && <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto bg-white rounded-xl shadow-xl ring-1 ring-slate-200 p-2 z-50">{(ov?.notifications || []).length === 0 ? <div className="text-sm text-slate-500 p-3">No notifications yet.</div> : ov.notifications.map((n: any) => <button key={n.id} onClick={() => { if (n.caseRef) setOpenRef(n.caseRef); setShowBell(false); }} className="w-full text-left p-2 rounded-lg hover:bg-slate-50 cursor-pointer"><div className="text-sm font-medium">{n.title}</div><div className="text-xs text-slate-600">{n.message}</div><div className="text-[10px] text-slate-400">{ago(n.sentAt)}</div></button>)}</div>}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-6 min-w-0">
          {ov?.customer?.frozen && <div className="rounded-xl bg-rose-50 ring-1 ring-rose-200 p-3 text-sm text-rose-800">Your wallet is frozen for your safety. A fraud specialist is handling it. Never share OTP or UPI PIN with anyone.</div>}
          {msg && <div className="rounded-xl bg-emerald-50 ring-1 ring-emerald-200 p-4"><div className="text-sm text-emerald-800">{msg.text}</div>{msg.ref && <button onClick={() => setOpenRef(msg.ref!)} className="text-2xl font-display font-bold text-emerald-900 mt-1 cursor-pointer">{msg.ref}</button>}</div>}

          <section className="bg-white rounded-2xl ring-1 ring-slate-200">
            <div className="px-5 py-4 border-b border-slate-100"><h2 className="font-display font-semibold">Your recent payments</h2><p className="text-xs text-slate-500">Status comes from the payment records — Myraa never starts a refund herself; she tracks your bank's reversal and escalates if it's late.</p></div>
            <div className="divide-y divide-slate-100">
              {(ov?.transactions || []).map((t: any) => {
                const k = CLASS[t.class]; const I = k.Icon;
                const tracked = (ov.cases || []).find((c: any) => c.utr === t.txn.utr && !["RESOLVED", "CLOSED"].includes(c.status));
                const trackable = ["PENDING", "FAILED_DEBIT_REVERSAL_EXISTS", "FAILED_DEBIT_NO_REVERSAL"].includes(t.class);
                return (
                  <div key={t.txn.utr} className="px-5 py-3 flex items-center gap-3 flex-wrap">
                    <div className="flex-1 min-w-[180px]"><div className="text-sm font-medium">{t.payee}</div><div className="text-xs text-slate-500 font-mono">UTR {t.txn.utr} · {when(t.txn.time)}</div></div>
                    <div className="text-sm font-semibold w-20 text-right">{inr(t.txn.amount)}</div>
                    <div className="w-56"><span className={`text-xs px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${k.cls}`}><I size={12} />{k.label}</span>{k.hint && <div className="text-[11px] text-slate-500 mt-0.5">{k.hint}{t.reversal ? ` (${t.reversal.ref})` : ""}</div>}{t.expectedTimeline?.estimate && <div className="text-[11px] text-slate-500">Estimate: {t.expectedTimeline.estimate}</div>}</div>
                    <div className="w-36 text-right">{tracked ? <button onClick={() => setOpenRef(tracked.ref)} className="text-xs text-indigo-700 font-mono cursor-pointer">{tracked.ref}</button> : trackable ? <button onClick={() => track(t.txn.utr)} className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 text-white cursor-pointer inline-flex items-center gap-1"><Radar size={12} />Track this payment</button> : null}</div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-white rounded-2xl ring-1 ring-slate-200">
            <div className="px-5 py-4 border-b border-slate-100"><h2 className="font-display font-semibold">Your cases</h2></div>
            {(ov?.cases || []).length === 0 ? <div className="p-5 text-sm text-slate-500">No cases.</div> : ov.cases.map((c: any) => (
              <button key={c.ref} onClick={() => setOpenRef(c.ref)} className="w-full text-left px-5 py-3 border-t border-slate-100 hover:bg-slate-50 cursor-pointer flex items-center gap-3 flex-wrap">
                <span className="font-mono text-xs font-semibold text-indigo-700 w-32">{c.ref}</span>
                <span className="text-sm flex-1 min-w-[160px]">{c.category} · {inr(c.amount)}</span>
                <span className={`text-[11px] px-2 py-0.5 rounded-full ring-1 ${STATUS_STYLE[c.status]}`}>{statusLabel(c.status)}</span>
                <span className="text-xs text-slate-500 w-full sm:w-auto">{ago(c.updatedAt)} · {c.lastUpdate}</span>
              </button>
            ))}
          </section>
        </div>
        <aside className="space-y-3 lg:sticky lg:top-20 self-start">
          <MyraaCallPanel role="customer" accountId={cid} onActivity={load} />
          <p className="text-[11px] text-slate-500 px-1">Myraa will never ask for your OTP or UPI PIN.</p>
        </aside>
      </main>
      {openRef && <CaseDetail refId={openRef} as={`customer:${cid}`} onClose={() => { setOpenRef(null); load(); }} />}
    </div>
  );
}
