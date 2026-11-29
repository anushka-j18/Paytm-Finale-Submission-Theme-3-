import { useEffect, useState } from "react";
import { X, FileImage, Upload, ShieldAlert, Clock, CheckCircle2, ArrowRight, UserRound, Landmark, Store, FlaskConical, Send } from "lucide-react";
import { api, inr, when, ago, readImage, STATUS_STYLE, statusLabel } from "../lib/ui";

/**
 * Case detail used by merchants, customers (read + add evidence) and supervisors (full actions).
 * as = "merchant:M2001" | "customer:C1001" | "supervisor"
 */
export function CaseDetail({ refId, as, token, onClose }: { refId: string; as: string; token?: string; onClose: () => void }) {
  const [c, setC] = useState<any>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [nextStatus, setNextStatus] = useState("");
  const [resolution, setResolution] = useState("");
  const sup = as === "supervisor";

  const load = async () => {
    const r = sup ? await api(`/api/ops/cases/${refId}`, undefined, { token }) : await api(`/api/cases/${refId}?as=${encodeURIComponent(as)}`);
    if (r.ok) { setC(r.data); setErr(""); } else setErr(r.data?.error || "Could not load case");
  };
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [refId]);

  const act = async (path: string, body: any, label: string) => {
    setBusy(label); setErr("");
    const r = await api(`/api/ops/cases/${refId}/${path}`, body, { token });
    setBusy("");
    if (!r.ok) setErr(r.data?.error || "Action failed"); else setC({ ...c, ...r.data });
    return r.ok;
  };

  const upload = async (f?: File) => {
    if (!f) return;
    setBusy("upload");
    const img = await readImage(f);
    const r = await api(`/api/cases/${refId}/evidence`, { as, base64: img.base64, mime: img.mime, note: "Additional evidence" });
    setBusy("");
    if (r.ok) setC(r.data); else setErr(r.data?.error || "Upload failed");
  };

  return (
    <div className="fixed inset-0 z-[200] bg-slate-900/40 backdrop-blur-sm flex justify-end" onClick={onClose}>
      <aside className="w-full max-w-2xl h-full bg-white text-slate-800 shadow-2xl overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <header className="sticky top-0 bg-white/95 backdrop-blur border-b border-slate-200 px-6 py-4 flex items-start justify-between z-10">
          <div>
            <div className="text-xs font-medium text-slate-500">Complaint reference</div>
            <div className="text-2xl font-display font-semibold tracking-tight">{refId}</div>
            {c && <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span className={`text-xs px-2 py-0.5 rounded-full ring-1 ${STATUS_STYLE[c.status]}`}>{statusLabel(c.status)}</span>
              <span className="text-xs text-slate-500">{c.category}</span>
              {c.overdue && <span className="text-xs px-2 py-0.5 rounded-full bg-rose-600 text-white">Overdue</span>}
              {c.demo && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono">DEMO DATA</span>}
            </div>}
          </div>
          <button onClick={onClose} aria-label="Close" className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer"><X size={18} /></button>
        </header>

        {err && <div className="mx-6 mt-4 text-sm text-rose-700 bg-rose-50 ring-1 ring-rose-200 rounded-lg px-3 py-2">{err}</div>}
        {!c ? <div className="p-6 text-sm text-slate-500">Loading…</div> : (
          <div className="p-6 space-y-6">
            {/* next action */}
            <section className="rounded-xl bg-slate-50 ring-1 ring-slate-200 p-4">
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1"><ArrowRight size={12} /> What happens next</div>
              <div className="text-sm font-medium mt-1">{c.nextAction || "—"}</div>
              <div className="text-xs text-slate-500 mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {c.expectedBy && <span><Clock size={11} className="inline mr-1" />Expected update by {when(c.expectedBy)} <em>(estimate from configured policy)</em></span>}
                {c.monitor && <span>Monitoring: {c.monitor.active ? `active · checked ${ago(c.monitor.lastCheckedAt)}` : `stopped (${c.monitor.stoppedReason})`}</span>}
                {c.assignedTo && <span>Assigned to {c.assignedTo}</span>}
              </div>
              {c.resolution && <div className="mt-2 text-sm text-emerald-700"><CheckCircle2 size={14} className="inline mr-1" />Resolved {when(c.resolution.at)} by {c.resolution.by}: {c.resolution.text}</div>}
            </section>

            {/* verification */}
            <section>
              <h3 className="text-sm font-semibold mb-2">What was checked</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="rounded-xl ring-1 ring-slate-200 p-3">
                  <div className="text-xs text-slate-500 flex items-center gap-1"><Landmark size={12} /> Sender side (payment switch)</div>
                  {c.senderSide ? <dl className="text-sm mt-1 space-y-0.5">
                    <div><b>{inr(c.senderSide.amount)}</b> · {c.senderSide.status}{c.senderSide.debited ? " · debited" : " · not debited"}</div>
                    <div className="text-slate-600">{c.senderSide.payer} → {c.senderSide.payee}</div>
                    <div className="text-slate-500 font-mono text-xs">UTR {c.senderSide.utr} · {when(c.senderSide.time)}</div>
                  </dl> : <div className="text-sm text-slate-500 mt-1">No matching record</div>}
                </div>
                {c.merchantSide && <div className={`rounded-xl ring-1 p-3 ${c.merchantSide.found ? "ring-emerald-200 bg-emerald-50/50" : "ring-rose-200 bg-rose-50/50"}`}>
                  <div className="text-xs text-slate-500 flex items-center gap-1"><Store size={12} /> Merchant side (ledger)</div>
                  {c.merchantSide.found ? <div className="text-sm mt-1"><b>{inr(c.merchantSide.amount)}</b> credited {when(c.merchantSide.creditedAt)}<div className="text-xs text-slate-500 font-mono">{c.merchantSide.settlementBatch}</div></div>
                    : <div className="text-sm mt-1 font-medium text-rose-700">No matching credit found</div>}
                </div>}
                {c.reversal && <div className="rounded-xl ring-1 ring-violet-200 bg-violet-50/50 p-3">
                  <div className="text-xs text-slate-500">Bank reversal (tracked, never initiated by Myraa)</div>
                  <div className="text-sm mt-1"><b>{c.reversal.status.replace(/_/g, " ")}</b> · {c.reversal.ref}</div>
                  <div className="text-xs text-slate-500">{c.reversal.initiatedBy === "HUMAN_APPROVED" ? "Requested after human approval" : "Bank automatic"} · {when(c.reversal.initiatedAt)}{c.reversal.confirmedAt ? ` · credited ${when(c.reversal.confirmedAt)}` : ""}</div>
                </div>}
              </div>
              {c.verification?.checks?.length > 0 && <ul className="mt-2 text-xs text-slate-600 list-disc pl-5 space-y-0.5">{c.verification.checks.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul>}
              {c.investigationSummary && <p className="mt-2 text-sm text-slate-700"><b>Summary:</b> {c.investigationSummary}</p>}
            </section>

            {/* evidence */}
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold">Evidence</h3>
                {!sup && <label className="text-xs px-3 py-1.5 rounded-lg ring-1 ring-slate-300 hover:bg-slate-50 cursor-pointer flex items-center gap-1"><Upload size={12} />{busy === "upload" ? "Uploading…" : "Add screenshot"}<input type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} /></label>}
              </div>
              {c.evidence.length === 0 ? <div className="text-sm text-slate-500">No evidence yet.</div> : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {c.evidence.map((e: any) => (
                    <figure key={e.id} className="rounded-xl ring-1 ring-slate-200 overflow-hidden">
                      {e.url ? <a href={e.url} target="_blank"><img src={e.url} alt="Payment screenshot" className="w-full h-28 object-cover" /></a> : <div className="h-28 flex items-center justify-center bg-slate-50"><FileImage className="text-slate-400" /></div>}
                      <figcaption className="p-2 text-[11px] text-slate-600">
                        {e.extracted?.utr ? <>Shows UTR {e.extracted.utr}{e.extracted.amount ? ` · ${inr(e.extracted.amount)}` : ""}{e.extracted.status ? ` · “${e.extracted.status}”` : ""}<div className="text-amber-700">Unverified — cross-checked with records</div></> : e.note || e.kind}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </section>

            {/* timeline */}
            <section>
              <h3 className="text-sm font-semibold mb-2">Investigation timeline</h3>
              <ol className="relative border-l border-slate-200 ml-2 space-y-3">
                {c.events.map((e: any) => (
                  <li key={e.id} className="ml-4">
                    <span className={`absolute -left-1.5 w-3 h-3 rounded-full ring-2 ring-white ${e.type === "ESCALATED" ? "bg-rose-500" : e.type === "NOTIFIED" ? "bg-sky-400" : e.type === "BANK_UPDATE" ? "bg-violet-500" : e.type === "RESOLVED" || e.type === "REVERSAL_CREDIT_CONFIRMED" ? "bg-emerald-500" : "bg-slate-400"}`} />
                    <div className="text-sm">{e.text}</div>
                    <div className="text-[11px] text-slate-500">{when(e.at)} · {e.by}</div>
                  </li>
                ))}
              </ol>
            </section>

            {(c.notes.length > 0 || c.escalations.length > 0) && (
              <section className="grid sm:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-semibold mb-2">Notes</h3>
                  {c.notes.length === 0 ? <div className="text-sm text-slate-500">—</div> : c.notes.map((n: any, i: number) => <div key={i} className="text-sm mb-2"><div>{n.text}</div><div className="text-[11px] text-slate-500">{n.by} · {when(n.at)}</div></div>)}
                </div>
                <div>
                  <h3 className="text-sm font-semibold mb-2 flex items-center gap-1"><ShieldAlert size={14} /> Escalation history</h3>
                  {c.escalations.length === 0 ? <div className="text-sm text-slate-500">—</div> : c.escalations.map((x: any, i: number) => <div key={i} className="text-sm mb-2"><span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 mr-1">{x.priority}</span>{x.reason}<div className="text-[11px] text-slate-500">{x.by} · {when(x.at)}</div></div>)}
                </div>
              </section>
            )}

            {/* supervisor actions */}
            {sup && (
              <section className="rounded-xl ring-1 ring-indigo-200 bg-indigo-50/40 p-4 space-y-4">
                <h3 className="text-sm font-semibold flex items-center gap-1"><UserRound size={14} /> Supervisor actions</h3>
                <div className="flex gap-2 flex-wrap">
                  <button disabled={!!busy} onClick={() => act("assign", {}, "assign")} className="text-xs px-3 py-1.5 rounded-lg bg-white ring-1 ring-slate-300 hover:bg-slate-50 cursor-pointer">Assign to me</button>
                  <button disabled={!!busy} onClick={() => act("escalate", { reason: "Escalated for senior review" }, "esc")} className="text-xs px-3 py-1.5 rounded-lg bg-white ring-1 ring-rose-300 text-rose-700 hover:bg-rose-50 cursor-pointer">Escalate</button>
                  {c.utr && <button disabled={!!busy} onClick={() => act("file-with-bank", {}, "bank")} className="text-xs px-3 py-1.5 rounded-lg bg-white ring-1 ring-slate-300 hover:bg-slate-50 cursor-pointer">{busy === "bank" ? "Filing on bank portal…" : "File with bank (portal)"}</button>}
                </div>
                <div>
                  <label className="text-xs text-slate-600">Add note</label>
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="w-full mt-1 text-sm rounded-lg ring-1 ring-slate-300 px-3 py-2 outline-none focus:ring-indigo-400" placeholder="e.g. Raised with settlement team, bank reference …" />
                  <div className="flex items-center justify-between mt-1">
                    <label className="text-xs text-slate-600 flex items-center gap-1"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Notify the {c.merchantId ? "merchant" : "customer"}</label>
                    <button disabled={!note.trim() || !!busy} onClick={async () => { if (await act("note", { text: note, notifyParty: notify }, "note")) setNote(""); }} className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 text-white disabled:opacity-40 cursor-pointer flex items-center gap-1"><Send size={12} />Save note</button>
                  </div>
                </div>
                <div>
                  <label className="text-xs text-slate-600">Update status (only valid transitions)</label>
                  <div className="flex gap-2 mt-1">
                    <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className="text-sm rounded-lg ring-1 ring-slate-300 px-2 py-1.5 bg-white flex-1">
                      <option value="">Choose…</option>
                      {c.allowedNext.map((s: string) => <option key={s} value={s}>{statusLabel(s)}</option>)}
                    </select>
                    <button disabled={!nextStatus || !!busy || (nextStatus === "RESOLVED" && !resolution.trim())} onClick={async () => { if (await act("status", { status: nextStatus, note: `Status set by supervisor`, resolutionNote: resolution }, "status")) { setNextStatus(""); setResolution(""); } }} className="text-xs px-3 py-1.5 rounded-lg bg-indigo-600 text-white disabled:opacity-40 cursor-pointer">Update</button>
                  </div>
                  {nextStatus === "RESOLVED" && <input value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="Resolution (required) — what was verified and done" className="w-full mt-2 text-sm rounded-lg ring-1 ring-slate-300 px-3 py-1.5" />}
                </div>
                {c.txnId && (
                  <div className="rounded-lg bg-amber-50 ring-1 ring-amber-200 p-3">
                    <div className="text-xs font-semibold text-amber-800 flex items-center gap-1"><FlaskConical size={12} /> Simulated bank events (DEMO — no real bank is connected)</div>
                    <div className="flex gap-1.5 flex-wrap mt-2">
                      {c.simulation?.pendingSteps?.length > 0 && <button onClick={() => act("simulate", { event: "NEXT" }, "sim")} className="text-[11px] px-2 py-1 rounded bg-amber-600 text-white cursor-pointer">Next: {c.simulation.pendingSteps[0]}</button>}
                      {(c.merchantId ? ["MERCHANT_CREDIT_FOUND", "SWITCH_FAILED_DEBITED"] : ["SWITCH_SUCCESS", "SWITCH_FAILED_DEBITED", "REVERSAL_INITIATED", "REVERSAL_PROCESSING", "REVERSAL_CREDIT_CONFIRMED"]).map((ev) => (
                        <button key={ev} onClick={() => act("simulate", { event: ev }, "sim")} className="text-[11px] px-2 py-1 rounded bg-white ring-1 ring-amber-300 text-amber-800 cursor-pointer">{ev.replace(/_/g, " ").toLowerCase()}</button>
                      ))}
                    </div>
                    <div className="text-[11px] text-amber-700 mt-1">These change the mock bank record; the monitor detects the change and updates the case and notifications — exactly like a real webhook would.</div>
                  </div>
                )}
                {c.conversations?.length > 0 && <div className="text-xs text-slate-600"><b>Linked conversations:</b> {c.conversations.map((v: any) => `${v.id} (${(v.actions || []).length} steps)`).join(", ")}</div>}
              </section>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
