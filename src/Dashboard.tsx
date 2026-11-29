import { useEffect, useMemo, useRef, useState } from "react";
import { CaseDetail } from "./components/CaseDetail";
import { STATUS_STYLE, statusLabel } from "./lib/ui";
import { motion, AnimatePresence } from "motion/react";
import {
  Activity, CheckCircle2, Hourglass, AlertTriangle, Ban, Info, Radar, RotateCcw, ExternalLink, PhoneCall,
  UserRound, Sparkles, Send, Clock, IndianRupee, TrendingUp, ShieldCheck, Bot, MessageSquare, Gauge, Timer, Headphones,
  Database, Search, Lock, LogOut, Settings2, Unlock, ClipboardCheck, Flag, Cpu,
} from "lucide-react";

type Snapshot = any;
const inr = (n: number) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
const ago = (iso: string) => { const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000); return s < 60 ? `${Math.round(s)}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : `${(s / 3600).toFixed(1)}h ago`; };
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

const TIER: Record<string, { cls: string; Icon: any }> = {
  AUTO: { cls: "text-emerald-300", Icon: CheckCircle2 },
  APPROVAL: { cls: "text-amber-300", Icon: Hourglass },
  ESCALATE: { cls: "text-rose-300", Icon: AlertTriangle },
  BLOCKED: { cls: "text-fuchsia-300", Icon: Ban },
  INFO: { cls: "text-sky-300", Icon: Info },
};
const SENT: Record<string, string> = { positive: "bg-emerald-400", neutral: "bg-slate-400", negative: "bg-amber-400", angry: "bg-rose-500" };

export default function Dashboard() {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [scan, setScan] = useState<any[] | null>(null);
  const [tab, setTab] = useState<"tickets" | "customers" | "leads" | "messages" | "qa" | "policy">("tickets");
  const [queue, setQueue] = useState<"OPEN" | "MERCHANT" | "REVERSALS" | "ESCALATED" | "OVERDUE" | "REVIEW" | "ALL">("OPEN");
  const [caseRef, setCaseRef] = useState<string | null>(null);
  const [rules, setRules] = useState<any[]>([]);
  const [cfg, setCfg] = useState<any>(null);
  const [agentText, setAgentText] = useState<Record<string, string>>({});
  const [relayVoice, setRelayVoice] = useState(true);
  const [counter, setCounter] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [searchRes, setSearchRes] = useState<{ source: string; results: any[] } | null>(null);
  const [auth, setAuth] = useState<{ token: string; name: string } | null>(() => { try { return JSON.parse(localStorage.getItem("myraa_sup") || "null"); } catch { return null; } });
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stop = false;
    let wsUp = false;
    const pollSnap = () => fetch("/api/ops/snapshot").then((r) => (r.ok ? r.json() : null)).then((s) => { if (s && !stop) { setSnap(s); if (!wsUp) setConnected(true); } }).catch(() => {});
    const connect = () => {
      const wsBase = ((import.meta as any).env?.VITE_WS_URL || `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`).replace(/\/$/, "");
      const ws = new WebSocket(`${wsBase}/ops`);
      wsRef.current = ws;
      ws.onopen = () => { wsUp = true; setConnected(true); };
      ws.onclose = () => { wsUp = false; if (!stop) setTimeout(connect, 3000); };
      ws.onmessage = (e) => { const d = JSON.parse(e.data); if (d.type === "snapshot") setSnap(d.snapshot); };
    };
    pollSnap();
    connect();
    loadPolicy();
    const poll = setInterval(() => { if (!wsUp) void pollSnap(); else setSnap((s: any) => (s ? { ...s } : s)); }, 2500);
    return () => { stop = true; clearInterval(poll); wsRef.current?.close(); };
  }, []);

  const loadPolicy = () => {
    fetch("/api/ops/policy").then((r) => r.json()).then(setRules).catch(() => {});
    fetch("/api/ops/policy-config").then((r) => r.json()).then(setCfg).catch(() => {});
  };
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 3500); };

  const call = async (url: string, body: any = {}, method = "POST") => {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json", "x-supervisor-token": auth?.token || "" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { localStorage.removeItem("myraa_sup"); setAuth(null); flash("Please sign in as supervisor"); }
    if (r.status === 409) flash(`Already handled${j.by ? ` by ${j.by}` : ""}`);
    if (r.status === 400 && j.error) flash(j.error);
    return j;
  };

  const k = snap?.kpis || {};
  const pendingApprovals = (snap?.approvals || []).filter((a: any) => a.status === "PENDING");
  const openEsc = (snap?.escalations || []).filter((e: any) => e.status !== "CLOSED");
  const allCases = snap?.cases || [];
  const isOpenC = (c: any) => c.status !== "RESOLVED" && c.status !== "CLOSED";
  const QUEUES: Record<string, (c: any) => boolean> = {
    OPEN: isOpenC, MERCHANT: (c) => isOpenC(c) && c.kind.startsWith("MERCHANT"), REVERSALS: (c) => isOpenC(c) && (c.queue === "REVERSALS" || c.status.startsWith("REVERSAL")),
    ESCALATED: (c) => c.status === "ESCALATED", OVERDUE: (c) => c.overdue, REVIEW: (c) => c.status === "WAITING_FOR_HUMAN_REVIEW", ALL: () => true,
  };
  const queueCases = allCases.filter(QUEUES[queue]);
  const sessionCopilot = (sid: string) => (snap?.sessions || []).find((s: any) => s.sessionId === sid)?.copilot;
  const auditRows = searchRes ? searchRes.results : (snap?.audit || []);

  useEffect(() => {
    if (!q.trim()) { setSearchRes(null); return; }
    const t = setTimeout(() => fetch(`/api/ops/audit?q=${encodeURIComponent(q)}`).then((r) => r.json()).then(setSearchRes), 300);
    return () => clearTimeout(t);
  }, [q]);

  if (!auth) return <Login onDone={(a) => { localStorage.setItem("myraa_sup", JSON.stringify(a)); setAuth(a); }} />;

  return (
    <div className="min-h-screen bg-[#060914] text-slate-100 font-sans">
      <header className="sticky top-0 z-40 flex items-center justify-between px-6 py-3 border-b border-white/10 bg-[#060914]/90 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-400 flex items-center justify-center font-display font-bold">M</div>
          <div>
            <div className="font-display font-semibold">Myraa Ops Console</div>
            <div className="text-[10px] font-mono text-slate-500 tracking-wider">HUMAN + AI SUPPORT &amp; MERCHANT GROWTH DESK</div>
          </div>
          <span className={`ml-3 flex items-center gap-1.5 text-[10px] font-mono px-2 py-1 rounded-full border ${connected ? "border-emerald-400/30 text-emerald-300" : "border-rose-400/30 text-rose-300"}`}><span className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-emerald-400 animate-pulse" : "bg-rose-400"}`} />{connected ? "LIVE" : "RECONNECTING"}</span>
          {snap?.storage && <span title={snap.storage.error || (snap.storage.lastFlush ? `Last saved ${new Date(snap.storage.lastFlush).toLocaleTimeString()}` : "")} className={`flex items-center gap-1.5 text-[10px] font-mono px-2 py-1 rounded-full border ${snap.storage.mode === "supabase" && !snap.storage.error ? "border-emerald-400/30 text-emerald-300" : "border-amber-400/30 text-amber-300"}`}><Database size={10} />{snap.storage.mode === "supabase" ? (snap.storage.error ? "DB ERROR" : "SUPABASE") : "IN-MEMORY"}</span>}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={async () => { setBusy("scan"); const r = await call("/api/ops/scan"); setScan(r.results || []); setBusy(null); }} className="btn bg-indigo-500/20 border-indigo-400/40 text-indigo-100 hover:bg-indigo-500/30">
            <Radar size={14} className={busy === "scan" ? "animate-spin" : ""} /> Run proactive scan
          </button>
          <a href="/" target="_blank" className="btn"><Headphones size={14} /> Customer line</a>
          <a href="/legacy-portal/" target="_blank" className="btn"><ExternalLink size={14} /> Bank portal</a>
          <button onClick={async () => { if (confirm("Reset all demo data?")) { await call("/api/ops/reset"); setScan(null); } }} className="btn text-slate-400"><RotateCcw size={14} /> Reset</button>
          <span className="text-[11px] font-mono text-slate-400 ml-2 flex items-center gap-1"><UserRound size={12} />{auth.name}</span>
          <button title="Sign out" onClick={() => { localStorage.removeItem("myraa_sup"); setAuth(null); }} className="btn text-slate-500"><LogOut size={13} /></button>
        </div>
      </header>

      <AnimatePresence>{toast && <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-100 text-xs">{toast}</motion.div>}</AnimatePresence>

      {/* KPIs */}
      <section className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 px-6 pt-5">
        <Kpi Icon={Activity} label="Open cases" value={k.casesOpen ?? 0} sub={`${k.casesInvestigating ?? 0} investigating`} tone="sky" />
        <Kpi Icon={Clock} label="Overdue cases" value={k.casesOverdue ?? 0} sub="past TAT policy → escalated" tone={k.casesOverdue ? "rose" : "emerald"} />
        <Kpi Icon={RotateCcw} label="Reversals tracked" value={k.casesPendingReversal ?? 0} sub={`${inr(k.reversalsConfirmedAmount)} confirmed returned`} tone="indigo" />
        <Kpi Icon={Timer} label="Avg case resolution" value={k.avgCaseResolutionHours != null ? `${k.avgCaseResolutionHours}h` : "—"} sub={`${k.casesResolved ?? 0} resolved (demo records)`} tone="emerald" />
        <Kpi Icon={Radar} label="Active monitors" value={k.activeMonitors ?? 0} sub="simulated bank adapter" tone="violet" />
        <Kpi Icon={Gauge} label="Conversations by AI" value={`${k.autoResolutionRate ?? 0}%`} sub={`${k.autoResolved ?? 0} of ${k.ticketsTotal ?? 0} wrapped without a human`} tone="emerald" />
        <Kpi Icon={ShieldCheck} label="Guardrail blocks" value={k.guardrailBlocks ?? 0} sub="refund, OTP, policy" tone="fuchsia" />
        <Kpi Icon={AlertTriangle} label="With humans" value={(k.escalated ?? 0) + (k.casesEscalated ?? 0)} sub={`${k.pendingApprovals ?? 0} approvals pending`} tone="rose" />
      </section>

      <main className="grid grid-cols-1 xl:grid-cols-12 gap-4 p-6">
        {/* Case management */}
        <Panel className="xl:col-span-12" title="Complaint cases · case management" Icon={ClipboardCheck} count={queueCases.length}>
          <div className="flex gap-1 mb-3 flex-wrap">
            {([["OPEN", "All open"], ["MERCHANT", "Merchant complaints"], ["REVERSALS", "Reversals"], ["ESCALATED", "Escalated"], ["OVERDUE", "Overdue / delayed"], ["REVIEW", "Waiting human review"], ["ALL", "All"]] as const).map(([q, l]) => (
              <button key={q} onClick={() => setQueue(q)} className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer ${queue === q ? "bg-white/15 text-white" : "text-slate-400 hover:text-slate-200"}`}>{l} <span className="text-slate-500">{allCases.filter(QUEUES[q]).length}</span></button>
            ))}
          </div>
          {queueCases.length === 0 ? <Empty text="No cases in this queue." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr>{["Ref", "Raised by", "Party", "Issue", "Amount", "UTR", "Status", "Assigned", "Updated", "Next action"].map((h) => <th key={h} className="text-left font-mono text-[10px] uppercase tracking-wider text-slate-500 pb-2 pr-4">{h}</th>)}</tr></thead>
                <tbody>
                  {queueCases.map((c: any) => (
                    <tr key={c.ref} onClick={() => setCaseRef(c.ref)} className="border-t border-white/5 hover:bg-white/5 cursor-pointer">
                      <td className="py-2 pr-4 font-mono text-indigo-300">{c.ref}</td>
                      <td className="py-2 pr-4 text-slate-400">{c.raisedBy}</td>
                      <td className="py-2 pr-4 text-slate-200">{c.merchantName || c.customerName}{c.merchantName && c.customerName ? <span className="text-slate-500"> · payer {c.customerName}</span> : null}</td>
                      <td className="py-2 pr-4 text-slate-300">{c.category}</td>
                      <td className="py-2 pr-4 text-slate-200">{inr(c.amount)}</td>
                      <td className="py-2 pr-4 font-mono text-slate-400">{c.utr || "—"}</td>
                      <td className="py-2 pr-4"><span className={`px-2 py-0.5 rounded-full ring-1 text-[10px] ${STATUS_STYLE[c.status]}`}>{statusLabel(c.status)}</span>{c.overdue && <span className="ml-1 text-rose-400">overdue</span>}</td>
                      <td className="py-2 pr-4 text-slate-400">{c.assignedTo || "—"}</td>
                      <td className="py-2 pr-4 text-slate-500">{ago(c.updatedAt)}</td>
                      <td className="py-2 pr-4 text-slate-400 max-w-[260px] truncate" title={c.nextAction}>{c.nextAction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        {/* Live calls */}
        <Panel className="xl:col-span-4" title="Live conversations" Icon={PhoneCall} count={snap?.sessions?.length}>
          {(snap?.sessions || []).length === 0 && <Empty text="No live calls. Open the customer line and press call." />}
          <div className="space-y-3">
            {(snap?.sessions || []).map((s: any) => (
              <div key={s.sessionId} className="rounded-xl border border-white/10 bg-white/[0.03]">
                <div className="flex items-center justify-between px-3 py-2 border-b border-white/5">
                  <div className="text-sm font-medium flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${SENT[s.sentiment]} ${s.sentiment === "angry" ? "animate-ping" : ""}`} />
                    {s.subjectName || "Unverified caller"}
                    {s.mode === "outbound" && <Badge cls="bg-violet-500/20 text-violet-200">OUTBOUND</Badge>}
                    {s.humanJoined && <Badge cls="bg-rose-500/20 text-rose-200">HUMAN · MYRAA MUTED</Badge>}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">{s.sentiment} · {ago(s.startedAt)}</div>
                </div>
                <div className="max-h-64 overflow-y-auto px-3 py-2 space-y-1.5">
                  {s.transcript.filter((l: any) => l.text).slice(-14).map((l: any, i: number) => (
                    <div key={i} className="text-xs leading-snug">
                      <span className={`font-mono text-[10px] mr-1.5 ${l.role === "customer" ? "text-cyan-300" : l.role === "agent" ? "text-rose-300" : "text-indigo-300"}`}>{l.role === "myraa" ? "MYRAA" : l.role.toUpperCase()}</span>
                      <span className="text-slate-300">{l.text}</span>
                    </div>
                  ))}
                </div>
                {s.firedTriggers?.length > 0 && <div className="px-3 pb-2 flex flex-wrap gap-1">{s.firedTriggers.map((t: string) => <Badge key={t} cls="bg-rose-500/10 text-rose-300 border border-rose-400/20">trigger: {t}</Badge>)}</div>}
              </div>
            ))}
          </div>
        </Panel>

        {/* Approvals + escalations */}
        <div className="xl:col-span-4 space-y-4">
          <Panel title="Approval inbox" Icon={Hourglass} count={pendingApprovals.length} accent="amber">
            {pendingApprovals.length === 0 && <Empty text="Myraa pauses here when policy needs a human decision. Never auto-approved." />}
            <AnimatePresence>
              {pendingApprovals.map((a: any) => (
                <motion.div key={a.id} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className={`rounded-xl border p-3 mb-2 ${a.overdue ? "border-rose-400/50 bg-rose-500/[0.08]" : "border-amber-400/30 bg-amber-500/[0.07]"}`}>
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 mb-1">
                        <Badge cls="bg-amber-500/20 text-amber-200">{a.rule || "POLICY"}</Badge>
                        {a.overdue && <Badge cls="bg-rose-500/30 text-rose-100">OVERDUE · callback promised</Badge>}
                        {a.sessionId === "proactive" && <Badge cls="bg-indigo-500/20 text-indigo-200">no live call</Badge>}
                      </div>
                      <div className="text-sm font-medium text-amber-50">{a.context}</div>
                    </div>
                    <div className="text-lg font-display text-amber-200 shrink-0">{inr(a.amount)}</div>
                  </div>
                  <dl className="grid grid-cols-[88px_1fr] gap-x-2 gap-y-0.5 text-[11px] mt-2">
                    <dt className="text-slate-500">Customer</dt><dd className="text-slate-200">{a.customerName || "—"}</dd>
                    {a.txn && <><dt className="text-slate-500">Transaction</dt><dd className="text-slate-200 font-mono">UTR {a.txn.utr} · {inr(a.txn.amount)} · {a.txn.status} · {a.txn.payee}</dd></>}
                    <dt className="text-slate-500">Why paused</dt><dd className="text-amber-200/90">{a.reason}</dd>
                    {a.transcriptSummary && <><dt className="text-slate-500">Customer said</dt><dd className="text-slate-400 italic">{a.transcriptSummary.slice(0, 260)}</dd></>}
                  </dl>
                  <div className="text-[10px] font-mono text-slate-500 mt-1.5">{ago(a.createdAt)}</div>
                  {a.allowCounter && (
                    <input value={counter[a.id] || ""} onChange={(e) => setCounter((p) => ({ ...p, [a.id]: e.target.value.replace(/\D/g, "") }))} placeholder="Counter-offer amount (optional)" className="mt-2 w-full bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs outline-none" />
                  )}
                  <div className="flex gap-2 mt-3">
                    <button disabled={busy === a.id} onClick={async () => { setBusy(a.id); await call(`/api/ops/approvals/${a.id}`, { decision: "approve", counterAmount: counter[a.id] || undefined }); setBusy(null); }} className="btn flex-1 justify-center bg-emerald-500/80 border-emerald-400 text-white hover:bg-emerald-500">{busy === a.id ? "Executing…" : counter[a.id] ? `Counter ${inr(+counter[a.id])}` : "Approve"}</button>
                    <button onClick={() => { const note = prompt("Reason for rejection (Myraa will explain it to the customer):", "Needs bank confirmation first"); if (note !== null) call(`/api/ops/approvals/${a.id}`, { decision: "reject", note }); }} className="btn flex-1 justify-center">Reject</button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </Panel>

          <Panel title="Handoffs · human takeover" Icon={AlertTriangle} count={openEsc.length} accent="rose">
            {openEsc.length === 0 && <Empty text="Fraud, legal threats, VIPs, anger, failures and 'I want a human' land here — triggered in code." />}
            {openEsc.map((e: any) => {
              const copilot = sessionCopilot(e.sessionId) || e.copilot;
              return (
                <div key={e.id} className="rounded-xl border border-rose-400/30 bg-rose-500/[0.06] p-3 mb-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge cls="bg-rose-500/30 text-rose-100">{e.priority}</Badge>
                      {e.rule && <Badge cls="bg-white/10 text-slate-200">{e.rule}</Badge>}
                      <Badge cls={e.trigger === "CODE" ? "bg-cyan-500/20 text-cyan-200" : "bg-indigo-500/20 text-indigo-200"}>{e.trigger === "CODE" ? <><Cpu size={9} className="inline mr-0.5" />policy engine</> : <><Bot size={9} className="inline mr-0.5" />Myraa</>}</Badge>
                      <span className="text-sm font-medium ml-1">{e.customerName || "Customer"}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">{e.sentiment} · {ago(e.createdAt)}</span>
                  </div>
                  <div className="text-xs text-rose-100/90 mt-2"><b>Reason:</b> {e.reason}</div>
                  <div className="text-xs text-slate-300 mt-1">{e.summary}</div>
                  {e.attempted?.length > 0 && (
                    <div className="mt-2"><div className="text-[10px] font-mono text-slate-500 mb-0.5">WHAT MYRAA ALREADY DID</div>
                      <ul className="text-[11px] text-slate-400 list-disc pl-4 space-y-0.5">{e.attempted.slice(-6).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>
                  )}
                  <div className="text-xs text-emerald-200 mt-2"><b>Suggested next steps:</b> {e.suggestedResolution}</div>
                  {e.status === "WAITING" ? (
                    <button onClick={() => call(`/api/ops/escalations/${e.id}/take`)} className="btn w-full justify-center mt-3 bg-rose-500/80 border-rose-400 text-white hover:bg-rose-500"><UserRound size={14} /> Take over call</button>
                  ) : (
                    <div className="mt-3 space-y-2">
                      <div className="text-[10px] font-mono text-rose-200">HANDLED BY {e.takenBy?.toUpperCase()} · MYRAA IN COPILOT MODE</div>
                      <div className="rounded-lg border border-indigo-400/20 bg-indigo-500/5 p-2 space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-mono text-indigo-200"><span className="flex items-center gap-1"><Sparkles size={10} />COPILOT (auto-updates as the customer speaks)</span><button onClick={() => call("/api/ops/copilot", { sessionId: e.sessionId })} className="underline cursor-pointer">refresh</button></div>
                        {(copilot || []).map((c: string, i: number) => (
                          <button key={i} onClick={() => setAgentText((p) => ({ ...p, [e.sessionId]: c }))} className="w-full text-left text-[11px] px-2 py-1.5 rounded-md bg-indigo-500/10 text-indigo-100 hover:bg-indigo-500/20 cursor-pointer">{c}</button>
                        ))}
                        {!copilot && <div className="text-[11px] text-slate-500">Thinking…</div>}
                      </div>
                      <form onSubmit={async (ev) => { ev.preventDefault(); const t = agentText[e.sessionId]; if (!t) return; await call(`/api/ops/sessions/${e.sessionId}/agent-message`, { text: t, relay: relayVoice }); setAgentText((p) => ({ ...p, [e.sessionId]: "" })); }} className="space-y-1.5">
                        <div className="flex gap-2">
                          <input value={agentText[e.sessionId] || ""} onChange={(ev) => setAgentText((p) => ({ ...p, [e.sessionId]: ev.target.value }))} placeholder="Message the customer (Myraa reads aloud if enabled)" className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs outline-none" />
                          <button className="btn"><Send size={12} /></button>
                        </div>
                        <label className="flex items-center gap-1.5 text-[10px] text-slate-400 cursor-pointer select-none">
                          <input type="checkbox" checked={relayVoice} onChange={(ev) => setRelayVoice(ev.target.checked)} className="accent-indigo-400" />
                          Myraa reads my message aloud to user (e.g. “{auth?.name?.split(" ")[0] || "Supervisor"} ji keh/pooch rahi hain…”)
                        </label>
                      </form>
                      <button onClick={() => { const outcome = prompt("Outcome to record:", "Resolved by specialist"); if (outcome !== null) call(`/api/ops/escalations/${e.id}/close`, { outcome }); }} className="btn w-full justify-center text-slate-400">Close case (human only)</button>
                    </div>
                  )}
                  {e.timeline?.length > 0 && <div className="mt-2 text-[10px] font-mono text-slate-500 space-y-0.5">{e.timeline.slice(-4).map((t: any, i: number) => <div key={i}>{hhmm(t.at)} · {t.text}</div>)}</div>}
                </div>
              );
            })}
          </Panel>

          {scan && (
            <Panel title="Proactive scan results" Icon={Radar} count={scan.length} accent="indigo">
              {scan.length === 0 && <Empty text="Nothing needs attention right now." />}
              {scan.map((r, i) => (
                <div key={i} className="flex items-center justify-between gap-2 text-xs py-2 border-b border-white/5 last:border-0">
                  <div><div className={r.blocked ? "text-fuchsia-300" : "text-slate-200"}>{r.target}</div><div className="text-slate-400 text-[11px]">{r.action}</div></div>
                  {r.callUrl && <a href={r.callUrl} target="_blank" className="btn bg-violet-500/20 border-violet-400/40 text-violet-100 shrink-0"><PhoneCall size={12} /> Let Myraa call</a>}
                </div>
              ))}
            </Panel>
          )}
        </div>

        {/* Action stream */}
        <Panel className="xl:col-span-4" title="Decision log · audit" Icon={Activity} count={auditRows.length}>
          <div className="relative mb-2">
            <Search size={12} className="absolute left-2.5 top-2.5 text-slate-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search rule, ticket, UTR, approver…" className="w-full bg-white/5 border border-white/10 rounded-lg pl-7 pr-3 py-1.5 text-xs outline-none" />
            {searchRes && <span className="absolute right-2 top-2 text-[9px] font-mono text-slate-500">{searchRes.source}</span>}
          </div>
          <div className="max-h-[70vh] overflow-y-auto space-y-1 pr-1">
            {auditRows.map((e: any) => {
              const t = TIER[e.tier || "INFO"] || TIER.INFO;
              return (
                <div key={e.id} className="flex gap-2 py-1.5 border-b border-white/5">
                  <t.Icon size={13} className={`${t.cls} mt-0.5 shrink-0`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-slate-200 leading-snug">{e.title}</div>
                    {e.detail && <div className="text-[11px] text-slate-500 leading-snug">{e.detail}</div>}
                    {(e.approver || e.confidence !== undefined) && <div className="text-[10px] font-mono text-slate-600">{e.approver ? `by ${e.approver}` : ""}{e.confidence !== undefined && e.confidence !== null ? ` · confidence ${e.confidence}` : ""}</div>}
                  </div>
                  <div className="text-[9px] font-mono text-slate-600 shrink-0 text-right">{new Date(e.at).toLocaleTimeString()}<br />{e.rule || e.kind}</div>
                </div>
              );
            })}
            {auditRows.length === 0 && <Empty text={q ? "No matches." : "Every decision is recorded: action, rule, reason, confidence, time, approver."} />}
          </div>
        </Panel>

        {/* Tabs */}
        <Panel className="xl:col-span-12" title="Systems of record" Icon={MessageSquare}>
          <div className="flex gap-1 mb-3 flex-wrap">
            {(["tickets", "customers", "leads", "messages", "qa", "policy"] as const).map((t) => (
              <button key={t} onClick={() => { setTab(t); if (t === "policy") loadPolicy(); }} className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider cursor-pointer ${tab === t ? "bg-white/10 text-white" : "text-slate-500 hover:text-slate-300"}`}>{t === "tickets" ? "Conversations" : t === "qa" ? "QA sampling" : t === "policy" ? "Policy (live config)" : t}</button>
            ))}
          </div>
          {tab === "tickets" && (
            <Table head={["Ticket", "Subject", "Status", "Resolved by", "Outcome", "Impact", "Started"]} rows={(snap?.tickets || []).map((t: any) => [t.id, t.subject?.name || "—", <span className={t.fraud ? "text-rose-300" : ""}>{t.status}{t.fraud ? " · FRAUD" : ""}{t.callbackPromised ? " · callback" : ""}</span>, t.resolvedBy || "—", t.outcome || t.actions.slice(-1)[0] || "—", [t.impact.refunded && `${inr(t.impact.refunded)} refund`, t.impact.cashback && `${inr(t.impact.cashback)} credit`, t.impact.pipeline && `${inr(t.impact.pipeline)} pipeline`].filter(Boolean).join(" · ") || "—", ago(t.startedAt)])} />
          )}
          {tab === "customers" && (
            <Table head={["ID", "Name", "Phone", "Tier", "KYC", "Wallet", "Status", ""]} rows={(snap?.customers || []).map((c: any) => [c.id, c.name, `xxxxxx${c.phone.slice(-4)}`, cfg?.vipCustomerIds?.includes(c.id) ? "VIP" : c.tier, c.kyc, inr(c.walletBalance), c.frozen ? <span className="text-rose-300 flex items-center gap-1"><Lock size={11} />FROZEN</span> : "active", c.frozen ? <button onClick={() => { if (confirm(`Unfreeze ${c.name}'s wallet? (human-only action, logged)`)) call(`/api/ops/customers/${c.id}/unfreeze`); }} className="btn"><Unlock size={12} /> Unfreeze</button> : ""])} />
          )}
          {tab === "leads" && (
            <Table head={["Lead", "Merchant", "Product", "Amount", "Interest", "Owner", "Notes"]} rows={(snap?.leads || []).map((l: any) => [l.id, l.businessName, l.product, inr(l.amount), l.interest, "Sales rep (human)", l.notes])} />
          )}
          {tab === "messages" && (
            <Table head={["Channel", "To", "Message", "Trigger", "Case", "Sent"]} rows={(snap?.notifications || []).map((n: any) => [`${n.channel}${n.delivery === "SIMULATED" ? " (sim)" : ""}`, n.recipient ? `${n.recipient.kind} ${n.recipient.id}` : `xxxxxx${(n.to || "").slice(-4)}`, n.message, n.trigger || (n.proactive ? "PROACTIVE" : "confirmation"), n.caseRef || "—", ago(n.sentAt)])} />
          )}
          {tab === "qa" && (
            <div>
              <div className="flex items-center gap-3 mb-3">
                <button onClick={async () => { const r = await call("/api/ops/qa/sample", { n: 2 }); flash(r.sampled?.length ? `Sampled ${r.sampled.join(", ")}` : "No new auto-resolved tickets to sample"); }} className="btn"><ClipboardCheck size={13} /> Sample auto-resolved tickets</button>
                <span className="text-[11px] text-slate-500">A human reviews a random sample of tickets Myraa closed on her own.</span>
              </div>
              <Table head={["Ticket", "Outcome", "Summary", "Verdict", ""]} rows={(snap?.qa || []).map((r: any) => {
                const t = (snap?.tickets || []).find((x: any) => x.id === r.ticketId);
                return [r.ticketId, t?.outcome || "—", t?.summary || "—", r.verdict ? <span className={r.verdict === "OK" ? "text-emerald-300" : "text-rose-300"}>{r.verdict} · {r.reviewer}{r.note ? ` · ${r.note}` : ""}</span> : <span className="text-amber-300">pending review</span>,
                  !r.verdict ? <div className="flex gap-1"><button onClick={() => call(`/api/ops/qa/${r.ticketId}`, { verdict: "OK" })} className="btn"><CheckCircle2 size={12} />OK</button><button onClick={() => { const note = prompt("What was wrong?"); if (note) call(`/api/ops/qa/${r.ticketId}`, { verdict: "FLAGGED", note }); }} className="btn"><Flag size={12} />Flag</button></div> : ""];
              })} />
            </div>
          )}
          {tab === "policy" && <PolicyEditor cfg={cfg} rules={rules} onSave={async (patch: any) => { const r = await call("/api/ops/policy-config", patch, "PUT"); if (!r.error) { setCfg(r); loadPolicy(); flash("Policy updated live — applies to the next decision"); } }} />}
        </Panel>
      </main>
      {caseRef && auth && <CaseDetail refId={caseRef} as="supervisor" token={auth.token} onClose={() => setCaseRef(null)} />}
    </div>
  );
}

function PolicyEditor({ cfg, rules, onSave }: any) {
  const [draft, setDraft] = useState<any>(null);
  useEffect(() => { if (cfg) setDraft(JSON.parse(JSON.stringify(cfg))); }, [cfg]);
  const labels: Record<string, string> = useMemo(() => ({
    autoReversalMax: "Auto reversal limit (₹)", autoCashbackMax: "Auto cashback limit (₹)", autoGoodwillMax: "Auto goodwill limit (₹)", vipEscalateAbove: "VIP escalate above (₹)",
    minConfidence: "Min model confidence", approvalTimeoutSec: "Approval timeout (sec)", maxFailedAttempts: "Failures before escalation", maxVerifyFailures: "Verify failures before escalation",
    angryStreakToEscalate: "Angry turns before escalation", repeatRefundWindowDays: "Repeat-refund window (days)", tatAtRiskHours: "TAT 'at risk' when < (hours)",
  }), []);
  if (!draft) return <Empty text="Loading…" />;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div>
        <div className="flex items-center gap-2 text-xs font-mono text-slate-400 mb-2"><Settings2 size={13} />THRESHOLDS — owned by humans, stored in policy.config.json</div>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(draft.thresholds).map(([key, v]: any) => (
            <label key={key} className="text-[11px] text-slate-400">{labels[key] || key}
              <input type="number" step={key === "minConfidence" ? 0.05 : 1} value={v} onChange={(e) => setDraft({ ...draft, thresholds: { ...draft.thresholds, [key]: Number(e.target.value) } })} className="mt-0.5 w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-100 outline-none" />
            </label>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <label className="text-[11px] text-slate-400">VIP customer IDs<input value={draft.vipCustomerIds.join(", ")} onChange={(e) => setDraft({ ...draft, vipCustomerIds: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} className="mt-0.5 w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-100 outline-none" /></label>
          <label className="text-[11px] text-slate-400">DND phone numbers<input value={draft.dndPhones.join(", ")} onChange={(e) => setDraft({ ...draft, dndPhones: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} className="mt-0.5 w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-100 outline-none" /></label>
        </div>
        <div className="mt-3 space-y-2">
          {Object.entries(draft.keywords).map(([kind, list]: any) => (
            <label key={kind} className="block text-[11px] text-slate-400">Keywords · {kind}
              <input value={list.join(", ")} onChange={(e) => setDraft({ ...draft, keywords: { ...draft.keywords, [kind]: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) } })} className="mt-0.5 w-full bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-slate-100 outline-none" />
            </label>
          ))}
        </div>
        {draft.tat && (
          <div className="mt-4">
            <div className="text-xs font-mono text-slate-400 mb-1">TURNAROUND-TIME POLICY (estimates shown to users; escalation deadlines)</div>
            <table className="w-full text-[11px]">
              <thead><tr className="text-slate-500"><th className="text-left">Scenario</th><th>Expected (h)</th><th>Escalate after (h)</th></tr></thead>
              <tbody>
                {Object.entries(draft.tat).map(([key, v]: any) => (
                  <tr key={key} className="border-t border-white/5">
                    <td className="py-1 pr-2 text-slate-300" title={v.source}>{v.label}<div className="text-[9px] text-amber-300/80">{v.source}</div></td>
                    <td className="py-1 px-1"><input type="number" value={v.expectedHours ?? ""} placeholder="none" onChange={(e) => setDraft({ ...draft, tat: { ...draft.tat, [key]: { ...v, expectedHours: e.target.value === "" ? null : Number(e.target.value) } } })} className="w-20 bg-white/5 border border-white/10 rounded px-1.5 py-0.5 text-slate-100" /></td>
                    <td className="py-1 px-1"><input type="number" value={v.escalateAfterHours} onChange={(e) => setDraft({ ...draft, tat: { ...draft.tat, [key]: { ...v, escalateAfterHours: Number(e.target.value) } } })} className="w-20 bg-white/5 border border-white/10 rounded px-1.5 py-0.5 text-slate-100" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <button onClick={() => onSave({ tat: draft.tat, thresholds: draft.thresholds, vipCustomerIds: draft.vipCustomerIds, dndPhones: draft.dndPhones, keywords: draft.keywords })} className="btn mt-3 bg-emerald-500/80 border-emerald-400 text-white hover:bg-emerald-500">Save policy</button>
      </div>
      <div>
        <div className="text-xs font-mono text-slate-400 mb-2">RULE TABLE (generated from config)</div>
        <Table head={["Rule", "Tier", "Policy"]} rows={rules.map((p: any) => [p.id, <span className={(TIER[p.tier] || TIER.INFO).cls}>{p.tier}</span>, p.text])} />
      </div>
    </div>
  );
}

function Login({ onDone }: { onDone: (a: { token: string; name: string }) => void }) {
  const [name, setName] = useState("Neha (Supervisor)");
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  return (
    <div className="min-h-screen bg-[#060914] text-slate-100 flex items-center justify-center">
      <form onSubmit={async (e) => { e.preventDefault(); const r = await fetch("/api/ops/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, pin }) }); const j = await r.json(); if (r.ok) onDone(j); else setErr(j.error || "Sign-in failed"); }} className="w-80 rounded-2xl border border-white/10 bg-white/[0.03] p-6 space-y-3">
        <div className="flex items-center gap-2 font-display font-semibold"><Lock size={16} /> Supervisor sign-in</div>
        <p className="text-[11px] text-slate-500">Approvals, takeovers, unfreezes and policy changes come only from an authenticated human — never from the model.</p>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm outline-none" />
        <input value={pin} onChange={(e) => setPin(e.target.value)} type="password" placeholder="Supervisor PIN" className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm outline-none" />
        {err && <div className="text-xs text-rose-300">{err}</div>}
        <button className="btn w-full justify-center bg-indigo-500/80 border-indigo-400 text-white py-2">Sign in</button>
      </form>
    </div>
  );
}

function Badge({ children, cls = "" }: any) {
  return <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${cls}`}>{children}</span>;
}

function Kpi({ Icon, label, value, sub, tone }: any) {
  const tones: any = { emerald: "text-emerald-300", sky: "text-sky-300", indigo: "text-indigo-300", violet: "text-violet-300", amber: "text-amber-300", fuchsia: "text-fuchsia-300", rose: "text-rose-300" };
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-500"><Icon size={12} />{label}</div>
      <div className={`text-2xl font-display font-semibold mt-1 ${tones[tone]}`}>{value}</div>
      <div className="text-[10px] text-slate-500 mt-0.5">{sub}</div>
    </div>
  );
}

function Panel({ title, Icon, count, children, className = "", accent }: any) {
  const ac: any = { amber: "text-amber-300", rose: "text-rose-300", indigo: "text-indigo-300" };
  return (
    <section className={`rounded-2xl border border-white/10 bg-white/[0.02] p-4 ${className}`}>
      <div className="flex items-center justify-between mb-3">
        <div className={`flex items-center gap-2 text-xs font-mono uppercase tracking-widest ${ac[accent] || "text-slate-300"}`}><Icon size={14} />{title}</div>
        {count !== undefined && <span className="text-[10px] font-mono text-slate-500">{count}</span>}
      </div>
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="text-xs text-slate-500 py-4 text-center">{text}</div>;
}

function Table({ head, rows }: { head: string[]; rows: any[][] }) {
  if (!rows.length) return <Empty text="Nothing yet." />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead><tr>{head.map((h, i) => <th key={i} className="text-left font-mono text-[10px] uppercase tracking-wider text-slate-500 pb-2 pr-4">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-white/5">{r.map((c, j) => <td key={j} className="py-2 pr-4 text-slate-300 align-top">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
