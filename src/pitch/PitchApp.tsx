import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Mic, MicOff, Presentation, GraduationCap, ChevronLeft, ChevronRight, Loader2, Send,
  MessageSquareOff, Repeat, ImageOff, ShieldCheck, Zap, BellRing, Image as ImageIcon, Database, SearchCheck,
  FileCheck, Radar, RefreshCw, Lock, Headset, Users, Bot, Gauge, Inbox, SlidersHorizontal, ScrollText,
  MonitorSmartphone, RadioTower, Sparkles, Plug, Check, MonitorPlay, RotateCcw, Globe,
} from "lucide-react";
import { MyraaAudioSession, type LiveState } from "../lib/audio";
import { makeDriver } from "./portalDriver";
import { makeStageDriver } from "./stageDriver";
import { MyraaCoreVisualizer, type MyraaEmotion } from "../components/MyraaCoreVisualizer";

// ---------------------------------------------------------------- slide building blocks
const H = ({ children, sub }: { children: ReactNode; sub?: string }) => (
  <div className="mb-6">
    <h2 className="text-[clamp(22px,2.6vw,40px)] font-display font-bold text-ink leading-tight">{children}</h2>
    {sub && <p className="text-slate-500 mt-1 text-[clamp(12px,1.1vw,17px)]">{sub}</p>}
  </div>
);
const Ic = ({ I, tone = "blue" }: { I: any; tone?: "blue" | "rose" }) => (
  <div className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center ${tone === "rose" ? "bg-rose-100 text-rose-600" : "bg-blue-100 text-blue-600"}`}><I size={20} /></div>
);
const stagger = (i: number) => ({ initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.12 + i * 0.08, type: "spring" as const, stiffness: 160, damping: 20 } });
const Shot = ({ src, alt, className = "" }: { src: string; alt: string; className?: string }) => (
  <img src={src} alt={alt} className={`rounded-2xl ring-1 ring-blue-100 shadow-[0_18px_50px_-20px_rgba(29,78,216,.45)] bg-white ${className}`} />
);

const SLIDES: { dark?: boolean; body: ReactNode }[] = [
  { dark: true, body: (
    <div className="h-full flex flex-col justify-center">
      <motion.div {...stagger(0)} className="text-sky-300 font-semibold tracking-[0.3em] text-sm mb-3">PAYTM HACKATHON 2026</motion.div>
      <motion.h1 {...stagger(1)} className="text-[clamp(48px,7vw,110px)] font-display font-bold text-white leading-none tracking-wide">MYRAA</motion.h1>
      <motion.p {...stagger(2)} className="text-[clamp(18px,2vw,30px)] text-blue-100 mt-4 max-w-[80%]">The AI teammate that doesn't just respond — <span className="text-sky-300 font-semibold">she gets the job done.</span></motion.p>
      <motion.p {...stagger(3)} className="text-blue-200/80 mt-4 max-w-[70%] text-[clamp(13px,1.2vw,17px)]">Voice-first payment-complaint resolution in Hindi, Hinglish & English. She owns every case until the money is actually back — and calls a human only when it truly matters.</motion.p>
      <motion.div {...stagger(4)} className="flex flex-wrap gap-2 mt-7">{["Missing-credit cases", "Fraud freeze", "Merchant growth", "Gemini Live voice", "Human-in-the-loop"].map((c) => <span key={c} className="px-3.5 py-1.5 rounded-full text-sm text-white bg-white/10 ring-1 ring-sky-300/50 backdrop-blur">{c}</span>)}</motion.div>
    </div>) },
  { body: (
    <div>
      <H>The problem nobody owns</H>
      <motion.div {...stagger(0)} className="text-[clamp(24px,3vw,46px)] font-display font-bold text-blue-600">“Bhaiya, maine pay kar diya…”</motion.div>
      <motion.div {...stagger(1)} className="text-ink text-[clamp(14px,1.4vw,21px)] mb-8">— but the money never reached the shopkeeper's account.</motion.div>
      <div className="grid grid-cols-3 gap-4">
        {[[MessageSquareOff, "Bots reply, then forget", "A template answer closes the chat. No owner, no follow-up, no timeline."], [Repeat, "Everyone chases everyone", "Merchant chases customer, customer chases bank. The small shop loses money and time."], [ImageOff, "Screenshots get trusted", "Fake or misread screenshots lead to wrong payouts — real money lost."]].map(([I, t, d], i) => (
          <motion.div key={i} {...stagger(i + 2)} className="glass-strong rounded-2xl p-5"><Ic I={I} tone="rose" /><div className="font-display font-bold text-ink mt-3 text-lg">{t as string}</div><div className="text-slate-500 text-sm mt-1">{d as string}</div></motion.div>
        ))}
      </div>
    </div>) },
  { body: (
    <div className="grid grid-cols-[1fr_1.15fr] gap-6 items-center h-full">
      <div>
        <H sub="Live 3D face · Hindi, Hinglish & English · owns each case end-to-end">Meet Myraa — a teammate, not a chatbot</H>
        {[[Mic, "Talks", "Real-time voice or chat, in the merchant's own language."], [ShieldCheck, "Verifies", "Bank record AND merchant ledger — never a screenshot."], [Zap, "Acts", "Opens cases, files approved reversals on legacy portals."], [BellRing, "Follows up", "Monitors the bank after the call; notifies only on verified events."]].map(([I, t, d], i) => (
          <motion.div key={i} {...stagger(i)} className="flex gap-3 mb-4"><Ic I={I} /><div><div className="font-display font-bold text-ink">{t as string}</div><div className="text-slate-500 text-sm">{d as string}</div></div></motion.div>
        ))}
      </div>
      <motion.div {...stagger(4)}><Shot src="/pitch/voice.png" alt="Myraa live voice call" className="w-full" /></motion.div>
    </div>) },
  { body: (
    <div>
      <H sub="Merchant missing-credit — fully automated, end-to-end">Hero flow: “₹2,000 nahi aaya” → resolved</H>
      <div className="relative grid grid-cols-6 gap-3">
        <div className="absolute left-[8%] right-[8%] top-7 border-t-2 border-dashed border-blue-300" />
        {[[Mic, "Merchant speaks", "“₹2,000 account mein nahi aaye”"], [ImageIcon, "Screenshot read", "Stored as UNVERIFIED evidence"], [Database, "Two-sided check", "Sender record + merchant ledger"], [SearchCheck, "Clear verdict", "Confirmed · Missing · Pending · Failed"], [FileCheck, "Own case opened", "MYR-2026-00107"], [Radar, "Monitored", "Notified only on verified events"]].map(([I, t, d], i) => (
          <motion.div key={i} {...stagger(i)} className="relative text-center">
            <div className={`mx-auto w-14 h-14 rounded-full flex items-center justify-center ring-2 ring-blue-500 shadow-lg ${i === 4 ? "bg-blue-600 text-white" : "bg-white text-blue-600"}`}><I size={22} /></div>
            <div className="text-sky-500 text-xs font-bold mt-2">{i + 1}</div>
            <div className="font-display font-bold text-ink text-sm">{t as string}</div>
            <div className="text-slate-500 text-xs mt-1">{d as string}</div>
          </motion.div>
        ))}
      </div>
      <div className="grid grid-cols-[1.2fr_1fr] gap-5 mt-8 items-center">
        <motion.div {...stagger(6)}><Shot src="/pitch/case.png" alt="Merchant complaint MYR-2026-00107" className="w-full" /></motion.div>
        <motion.div {...stagger(7)} className="rounded-2xl bg-[#0b1530] p-5 text-white"><div className="text-sky-300 font-bold text-sm">The shift</div><div className="mt-1 text-[clamp(13px,1.2vw,18px)]">From “please ask your customer” to “I've opened <b>YOUR</b> complaint and I'm watching the bank for you.”</div></motion.div>
      </div>
    </div>) },
  { body: (
    <div>
      <H sub="A strict case state machine, driven only by verified bank events">The call ends. Myraa keeps working.</H>
      <div className="flex items-center gap-1.5 flex-wrap">
        {["New", "Investigating", "Reversal initiated", "Processing", "Credit confirmed", "Resolved"].map((s, i, a) => (
          <motion.div key={s} {...stagger(i)} className="flex items-center gap-1.5">
            <span className={`px-4 py-2.5 rounded-full text-sm font-bold shadow ${i === a.length - 1 ? "bg-emerald-600 text-white" : "bg-blue-50 text-ink ring-1 ring-blue-200"}`}>{s}</span>
            {i < a.length - 1 && <ChevronRight className="text-blue-500" size={18} />}
          </motion.div>
        ))}
      </div>
      <motion.div {...stagger(6)} className="inline-block mt-4 px-4 py-2 rounded-full bg-rose-50 ring-1 ring-rose-200 text-rose-600 text-sm font-bold">Overdue vs TAT? → Auto-escalate to a human</motion.div>
      <div className="grid grid-cols-[1fr_1.2fr] gap-6 mt-6 items-start">
        <div>{[[RefreshCw, "Background monitor", "Exponential backoff; bank changes processed instantly."], [BellRing, "Verified notifications only", "In-app + SMS when the bank confirms — never on a guess."], [Lock, "No self-closing", "Resolves only on backend proof or a supervisor note."]].map(([I, t, d], i) => (
          <motion.div key={i} {...stagger(i + 7)} className="flex gap-3 mb-3"><Ic I={I} /><div><div className="font-display font-bold text-ink">{t as string}</div><div className="text-slate-500 text-sm">{d as string}</div></div></motion.div>
        ))}</div>
        <motion.div {...stagger(10)}><Shot src="/pitch/queue.png" alt="Live case queue" className="w-full" /></motion.div>
      </div>
    </div>) },
  { dark: true, body: (
    <div className="h-full flex flex-col justify-center">
      <motion.div {...stagger(0)} className="text-sky-300 font-bold">Trust by design</motion.div>
      <motion.h2 {...stagger(1)} className="text-[clamp(26px,3.4vw,52px)] font-display font-bold text-white leading-tight">The LLM proposes.<br />The policy engine decides.</motion.h2>
      <div className="grid grid-cols-4 gap-4 mt-8">
        {[["0", "refunds Myraa can initiate", "Blocked in code & audited"], ["27", "deterministic rules", "Live-editable config"], ["1-click", "human approval for money", "Never auto-approved"], ["100%", "backend-proven closures", "Ledger or bank must confirm"]].map(([n, t, d], i) => (
          <motion.div key={i} {...stagger(i + 2)} className="rounded-2xl bg-white/8 ring-1 ring-blue-400/40 p-5 backdrop-blur">
            <div className="text-sky-300 font-display font-bold text-[clamp(30px,3.6vw,56px)] leading-none">{n}</div>
            <div className="text-white font-bold mt-3">{t}</div><div className="text-blue-200/80 text-sm mt-1">{d}</div>
          </motion.div>
        ))}
      </div>
      <motion.p {...stagger(7)} className="italic text-blue-100 mt-6">Screenshots are evidence, never proof.</motion.p>
    </div>) },
  { body: (
    <div>
      <H sub="Hand-off triggers fire in code — instantly, with the full case context">Humans only when they're truly needed</H>
      <div className="grid grid-cols-[1fr_1.1fr] gap-6">
        <div className="grid grid-cols-3 gap-2.5 content-start">
          {[["OTP / PIN shield", "rose"], ["Fraud", "rose"], ["Legal threat", "rose"], ["Distress", "amber"], ["Repeated anger", "amber"], ["VIP customer", "blue"], ["DND number", "blue"], ["Compliance hold", "blue"], ["Overdue vs TAT", "amber"]].map(([t, c], i) => (
            <motion.span key={t} {...stagger(i)} className={`text-center px-2 py-2.5 rounded-full text-xs font-bold bg-white shadow ring-1 ${c === "rose" ? "text-rose-600 ring-rose-300" : c === "amber" ? "text-amber-700 ring-amber-300" : "text-blue-600 ring-blue-300"}`}>{t}</motion.span>
          ))}
          <div className="col-span-3 text-slate-500 italic text-sm mt-2">Everything else? Myraa handles it end-to-end.</div>
        </div>
        <div className="space-y-3">{[[Headset, "Takeover", "A supervisor takes the live call; Myraa steps back."], [Users, "Copilot", "Myraa is muted in code; speaks only when addressed."], [Bot, "Portal bot", "After approval, files the reversal on a legacy bank portal with no API."]].map(([I, t, d], i) => (
          <motion.div key={i} {...stagger(i + 9)} className="glass-strong rounded-2xl p-4 flex gap-3"><Ic I={I} /><div><div className="font-display font-bold text-ink">{t as string}</div><div className="text-slate-500 text-sm">{d as string}</div></div></motion.div>
        ))}</div>
      </div>
    </div>) },
  { body: (
    <div className="grid grid-cols-[1.5fr_1fr] gap-6 items-start">
      <div><H sub="Queues · KPIs · approvals · takeover · TAT & policy editor · audit · QA">One console for the human team</H><motion.div {...stagger(0)}><Shot src="/pitch/console.png" alt="Supervisor console" className="w-full" /></motion.div></div>
      <div className="pt-24 space-y-4">{[[Gauge, "Live KPIs", "Open & overdue cases, reversals, guardrail blocks."], [Inbox, "Approval inbox", "First click wins, 2-min timeout."], [SlidersHorizontal, "Edit rules live", "Change TATs and thresholds — no redeploy."], [ScrollText, "Full audit trail", "Every decision and approver, searchable."]].map(([I, t, d], i) => (
        <motion.div key={i} {...stagger(i + 1)} className="flex gap-3"><Ic I={I} /><div><div className="font-display font-bold text-ink">{t as string}</div><div className="text-slate-500 text-sm">{d as string}</div></div></motion.div>
      ))}</div>
    </div>) },
  { body: (
    <div>
      <H sub="Real-time voice AI on top of a deterministic, auditable backend">How it's built</H>
      <div className="space-y-2.5">
        {[[MonitorSmartphone, "Experience", "React 19 · Tailwind v4 · Motion · three.js + VRM avatar with lip-sync"], [RadioTower, "Realtime", "WebSockets — live voice stream + supervisor ops feed"], [Sparkles, "AI", "Gemini Live (voice + tools) · Gemini Flash chat · Gemini Vision OCR"], [ShieldCheck, "Control", "Policy engine (27 rules) · case state machine · bank monitor"], [Database, "Data", "Supabase PostgreSQL — cases, events, evidence, audit"], [Plug, "Systems", "Pluggable payment adapter (simulated) · Playwright portal bot"]].map(([I, t, d], i) => (
          <motion.div key={i} {...stagger(i)} className={`flex items-center gap-4 rounded-xl px-4 py-3 shadow ${i === 3 ? "bg-[#0b1530] text-white" : "glass-strong text-ink"}`}>
            <I size={20} className={i === 3 ? "text-sky-300" : "text-blue-600"} /><span className={`w-28 font-display font-bold ${i === 3 ? "text-sky-300" : "text-blue-600"}`}>{t as string}</span><span className="text-sm">{d as string}</span>
          </motion.div>
        ))}
      </div>
    </div>) },
  { dark: true, body: (
    <div className="h-full flex flex-col justify-center">
      <motion.div {...stagger(0)} className="text-sky-300 font-bold mb-4">Impact</motion.div>
      {[["Every complaint has an owner", "A reference, a timeline, a monitor and an audit trail."], ["Scams frozen in seconds", "Unknown debit or OTP request → wallet frozen, P1 to a human fraud specialist."], ["Merchants grow with their own data", "Growth insights + pre-approved Paytm offers, followed up by a human."], ["Zero unverified payouts", "Money moves only on backend proof + human approval."]].map(([t, d], i) => (
        <motion.div key={i} {...stagger(i + 1)} className="flex gap-3 mb-4"><div className="w-9 h-9 rounded-full bg-blue-900 text-sky-300 flex items-center justify-center shrink-0"><Check size={18} /></div><div><div className="text-white font-display font-bold text-xl">{t}</div><div className="text-blue-200/80 text-sm">{d}</div></div></motion.div>
      ))}
      <motion.div {...stagger(5)} className="text-white font-display font-bold text-[clamp(20px,2.4vw,36px)] mt-6">Myraa — the AI teammate that gets the job done.</motion.div>
      <motion.div {...stagger(6)} className="text-blue-300/60 text-xs mt-4">Demo runs on clearly labelled synthetic DEMO DATA via a simulated payment adapter. No real bank / NPCI integration is claimed.</motion.div>
    </div>) },
];

// ---------------------------------------------------------------- page
export default function PitchApp() {
  const [slide, setSlide] = useState(0);
  const [style, setStyle] = useState<"pitch" | "coach" | "demo" | null>(null);
  const [view, setView] = useState<"slides" | "portal">("slides");
  const [portalPath, setPortalPath] = useState("/merchant");
  const [scale, setScale] = useState(0.7);
  const [doing, setDoing] = useState("");
  const [note, setNote] = useState("");
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const driverRef = useRef<(action: string) => Promise<any>>(null as any);
  if (!driverRef.current) {
    const host = { frame: () => frameRef.current, onNavigate: (p: string) => { setPortalPath(p); setView("portal"); } };
    const portal = makeDriver(host), stage = makeStageDriver(host);
    driverRef.current = (a: string) => (stage.has(a) ? stage.run(a) : portal(a));
  }
  // Neha's console needs a VALID supervisor session (a stale token in localStorage = "Supervisor sign-in required").
  const [supOk, setSupOk] = useState<boolean | null>(null);
  const [pin, setPin] = useState("");
  const checkSup = async () => {
    let tok = ""; try { tok = JSON.parse(localStorage.getItem("myraa_sup") || "null")?.token || ""; } catch {}
    if (!tok) { setSupOk(false); return false; }
    const r = await fetch("/api/ops/cases/MYR-0000-00000", { headers: { "x-supervisor-token": tok } }).catch(() => null);
    const ok = !!r && r.status !== 401;
    if (!ok) localStorage.removeItem("myraa_sup");
    setSupOk(ok); return ok;
  };
  useEffect(() => { void checkSup(); }, []);
  const unlock = async () => {
    const r = await fetch("/api/ops/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Neha (Supervisor)", pin }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.token) { setNote(j.error || "Wrong PIN"); return; }
    localStorage.setItem("myraa_sup", JSON.stringify(j)); setPin(""); setSupOk(true); setNote("Neha's console unlocked — ready.");
  };
  useEffect(() => {
    const el = boxRef.current; if (!el) return;
    const ro = new ResizeObserver(() => setScale(el.clientWidth / 1440));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const ACTION_LABEL: Record<string, string> = {
    open_merchant_portal: "Opening the merchant portal", verify_payment: "Typing UTR & verifying the payment", register_complaint: "Registering the merchant's complaint",
    open_dashboard: "Opening the supervisor console", file_with_bank_portal: "Filing on the legacy bank portal (Chrome window)", simulate_bank_credit: "Simulated bank event → monitor", show_merchant_notification: "Checking the merchant's notifications", open_customer_portal: "Opening the customer app",
    main_portal_open: "Opening Myraa's main portal", main_chat_report: "Ramesh ji is typing his complaint…", main_chat_confirm: "Ramesh ji confirms — registering the case",
    neha_sign_in: "Neha (supervisor) signing in", neha_open_case: "Neha opens the case", neha_file_with_bank: "Neha approves → filing on the legacy bank portal (Chrome)", neha_simulate_bank_credit: "Simulated bank confirmation → monitor", neha_audit_log: "Neha checks the audit trail",
  };
  const resetDemo = async () => {
    let tok = ""; try { tok = JSON.parse(localStorage.getItem("myraa_sup") || "null")?.token || ""; } catch {}
    if (!tok) { setNote("Sign in once at /dashboard (supervisor PIN) to reset demo data."); return; }
    if (!confirm("Reset all demo cases to the starting state? (Chats are kept.)")) return;
    const r = await fetch("/api/ops/reset", { method: "POST", headers: { "Content-Type": "application/json", "x-supervisor-token": tok } });
    setNote(r.ok ? "Demo data reset — ready for a fresh live run." : "Reset failed — sign in again at /dashboard.");
  };
  const [vState, setVState] = useState<LiveState>("disconnected");
  const [caption, setCaption] = useState<{ role: "user" | "model"; text: string } | null>(null);
  const [emotion, setEmotion] = useState<MyraaEmotion>("idle");
  const [err, setErr] = useState("");
  const [typed, setTyped] = useState("");
  const sessionRef = useRef<MyraaAudioSession | null>(null);
  const lastRole = useRef<"user" | "model" | null>(null);

  const go = (i: number, tellMyraa = false) => {
    const n = Math.max(0, Math.min(SLIDES.length - 1, i));
    setSlide(n); setView("slides");
    if (tellMyraa) sessionRef.current?.sendJson({ type: "slide_changed", index: n });
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight") go(slide + 1, true);
      if (e.key === "ArrowLeft") go(slide - 1, true);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [slide]);
  useEffect(() => () => sessionRef.current?.disconnect(), []);

  const start = async (st: "pitch" | "coach" | "demo") => {
    setErr("");
    if (st !== "coach" && !(await checkSup())) { setNote("Enter the supervisor PIN once so Myraa can run Neha's console."); return; }
    sessionRef.current?.disconnect();
    const s = new MyraaAudioSession({
      onStateChange: (x) => { setVState(x); if (x === "listening") setEmotion("idle"); },
      onTranscription: (role, t) => {
        setCaption((c) => ({ role, text: lastRole.current === role && c ? c.text + t : t.trimStart() }));
        if (role === "model") setEmotion(/great|amazing|zabardast|badhai|done/i.test(t) ? "happy" : "idle");
        lastRole.current = role;
      },
      onToolCall: (_n, _a, cb) => cb({ error: "client tools disabled" }),
      onError: (e) => { setErr(e); setStyle(null); },
      onEvent: (d) => {
        if (d.type === "slide" && Number.isInteger(d.index)) { setSlide(d.index); setView("slides"); }
        if (d.type === "demo" && d.id) {
          setDoing(ACTION_LABEL[d.action] || d.action); setView("portal");
          driverRef.current(d.action).then((result) => { setDoing(""); sessionRef.current?.sendJson({ type: "demo_result", id: d.id, result }); });
        }
        if (d.type === "turnComplete" || d.type === "interrupted") lastRole.current = null;
      },
    });
    s.primeAudio();
    s.query = `?mode=pitch&style=${st}`;
    sessionRef.current = s;
    setStyle(st); setSlide(0); setView("slides"); setCaption(null); setNote("");
    await s.connect();
  };
  const stop = () => { sessionRef.current?.disconnect(); sessionRef.current = null; setStyle(null); setVState("disconnected"); setCaption(null); };
  const ask = () => { const t = typed.trim(); if (!t || !sessionRef.current) return; sessionRef.current.sendText(t); setCaption({ role: "user", text: t }); lastRole.current = null; setTyped(""); };

  const S = SLIDES[slide];
  const live = !!style;
  const label = vState === "connecting" ? "Connecting…" : vState === "speaking" ? (style === "coach" ? "Myraa is explaining" : "Myraa is pitching") : vState === "listening" ? "Listening — interrupt anytime" : "Ready";

  return (
    <div className="h-screen w-screen overflow-hidden relative bg-gradient-to-b from-white via-[#eef4ff] to-[#dbe8ff] text-ink flex">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute bottom-[-30%] left-[10%] w-[900px] h-[700px] rounded-full bg-[#2563eb]/35 blur-[140px] blob" />
        <div className="absolute top-[-20%] right-[-10%] w-[620px] h-[620px] rounded-full bg-[#38bdf8]/35 blur-[130px] blob" style={{ animationDelay: "-8s" }} />
      </div>

      {/* slides */}
      <div className="relative flex-1 min-w-0 flex flex-col p-6 pr-3">
        <div className="flex items-center justify-between mb-4">
          <a href="/" className="font-display font-bold text-xl">MY<span className="text-blue-600 font-normal">.raa</span> <span className="text-slate-400 font-normal text-sm ml-2">Pitch stage</span></a>
          <div className="flex items-center gap-1.5">{SLIDES.map((_, i) => <button key={i} aria-label={`Slide ${i + 1}`} onClick={() => go(i, true)} className={`h-2 rounded-full transition-all cursor-pointer ${i === slide ? "w-7 bg-blue-600" : "w-2 bg-blue-200 hover:bg-blue-300"}`} />)}</div>
        </div>
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div ref={boxRef} className="w-full max-h-full aspect-video relative">
            {/* live portal (kept mounted so it stays warm between steps) */}
            <div className={`absolute inset-0 rounded-3xl overflow-hidden bg-white ring-1 ring-blue-200 shadow-[0_30px_80px_-30px_rgba(29,78,216,.55)] transition-all duration-500 ${view === "portal" ? "opacity-100 scale-100 z-20" : "opacity-0 scale-95 pointer-events-none z-0"}`}>
              <div className="h-9 flex items-center gap-2 px-3 bg-slate-100 border-b border-slate-200 text-xs text-slate-500">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-400" /><span className="w-2.5 h-2.5 rounded-full bg-amber-400" /><span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span className="ml-3 flex items-center gap-1.5 bg-white rounded-md px-2.5 py-0.5 ring-1 ring-slate-200"><Globe size={11} />localhost{portalPath}</span>
                <span className="ml-auto flex items-center gap-1.5 text-rose-600 font-bold"><span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />LIVE PORTAL</span>
              </div>
              <iframe ref={frameRef} title="Live Myraa portal" src="about:blank" style={{ width: 1440, height: `calc((100% - 36px) / ${scale})`, transform: `scale(${scale})`, transformOrigin: "0 0" }} className="border-0 block" />
              <AnimatePresence>{doing && (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="absolute bottom-4 left-1/2 -translate-x-1/2 btn-blue text-white text-sm font-semibold rounded-full px-4 py-2 shadow-xl flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" />Myraa: {doing}…
                </motion.div>)}
              </AnimatePresence>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={slide} initial={{ opacity: 0, x: 40, scale: 0.98 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -40, scale: 0.98 }} transition={{ duration: 0.35, ease: "easeOut" }}
                className={`absolute inset-0 rounded-3xl p-[4%] overflow-hidden shadow-[0_30px_80px_-30px_rgba(29,78,216,.55)] ${S.dark ? "bg-[radial-gradient(ellipse_at_80%_40%,#2563eb_0%,#0b1530_60%)]" : "glass-strong"}`}>
                {S.body}
                <div className={`absolute bottom-3 right-5 text-xs ${S.dark ? "text-blue-300/60" : "text-slate-400"}`}>{slide + 1} / {SLIDES.length}</div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        <div className="flex items-center justify-center gap-3 mt-4">
          <button aria-label="Previous slide" onClick={() => go(slide - 1, true)} className="glass rounded-full p-2.5 cursor-pointer hover:scale-105 transition"><ChevronLeft size={18} /></button>
          <button aria-label="Next slide" onClick={() => go(slide + 1, true)} className="glass rounded-full p-2.5 cursor-pointer hover:scale-105 transition"><ChevronRight size={18} /></button>
        </div>
      </div>

      {/* Myraa */}
      <div className="relative w-[34%] max-w-[520px] min-w-[340px] flex flex-col p-6 pl-3">
        <div className="relative flex-1 min-h-0 rounded-3xl overflow-hidden glass">
          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-blue-500/30 to-transparent" />
          <div className="absolute inset-0">
            <MyraaCoreVisualizer session={sessionRef.current} state={vState} themeColor="celestial" activeEmotion={emotion} characterState={vState === "speaking" ? "talking" : "idle"} stage={{ position: [0, 0.42, 3.4], fov: 30, target: [0, 0.4, 0] }} />
          </div>
          <div className="absolute top-3 left-3 glass-strong rounded-full px-3 py-1.5 text-xs flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${vState === "speaking" ? "bg-blue-600" : vState === "listening" ? "bg-emerald-500 animate-pulse" : "bg-slate-300"}`} />{live ? label : "Myraa · AI presenter"}
          </div>
          <AnimatePresence>{caption?.text && (
            <motion.div key={caption.role} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className={`absolute z-20 left-3 right-3 bottom-3 max-h-[34%] overflow-hidden rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-xl backdrop-blur-md ${caption.role === "model" ? "bg-gradient-to-br from-[#1d4ed8]/95 to-[#0ea5e9]/90 text-white" : "bg-white/95 text-ink ring-1 ring-blue-100"}`}>
              <div className="text-[10px] uppercase tracking-wider opacity-70 mb-0.5">{caption.role === "model" ? "Myraa" : "You"}</div>{caption.text.length > 260 ? "…" + caption.text.slice(-260).replace(/^\S*\s/, "") : caption.text}
            </motion.div>)}
          </AnimatePresence>
        </div>

        <div className="mt-4 space-y-2.5">
          {!live ? (
            <>
              {supOk === false && (
                <div className="glass-strong rounded-2xl p-2 pl-4 flex items-center gap-2">
                  <span className="text-xs text-slate-600 whitespace-nowrap">Supervisor PIN</span>
                  <input value={pin} onChange={(e) => setPin(e.target.value)} onKeyDown={(e) => e.key === "Enter" && unlock()} type="password" aria-label="Supervisor PIN" placeholder="••••" className="flex-1 min-w-0 bg-white/80 rounded-xl px-3 py-2 text-sm outline-none ring-1 ring-blue-100 focus:ring-blue-400" />
                  <button onClick={unlock} disabled={!pin} className="btn-blue text-white text-xs font-semibold rounded-xl px-3 py-2 cursor-pointer disabled:opacity-40">Unlock Neha's console</button>
                </div>
              )}
              <button onClick={() => start("demo")} className="shine btn-blue w-full rounded-2xl py-3.5 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"><MonitorPlay size={18} />Myraa, pitch to the judges — live</button>
              <button onClick={() => start("coach")} className="glass-strong w-full rounded-2xl py-3.5 font-semibold flex items-center justify-center gap-2 cursor-pointer hover:bg-white transition"><GraduationCap size={18} className="text-blue-600" />Explain the project to me (coach mode)</button>
              <p className="text-xs text-slate-500 text-center">She drives the slides and the portal herself. Speak any time to interrupt.</p>
              <div className="flex items-center justify-center gap-3 text-xs">
                <button onClick={resetDemo} className="text-slate-500 hover:text-blue-600 flex items-center gap-1 cursor-pointer"><RotateCcw size={12} />Reset demo data</button>
              </div>
              {note && <div className="text-xs text-center text-blue-700">{note}</div>}
            </>
          ) : (
            <>
              <div className="glass-strong rounded-2xl flex items-center gap-2 p-1.5 pl-4">
                <input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ask()} placeholder="Or type a question for Myraa…" className="flex-1 bg-transparent outline-none text-sm" />
                <button aria-label="Ask" onClick={ask} className="btn-blue rounded-xl p-2 text-white cursor-pointer"><Send size={16} /></button>
              </div>
              <button onClick={stop} className="w-full rounded-2xl py-3 font-semibold flex items-center justify-center gap-2 cursor-pointer bg-rose-50 text-rose-600 ring-1 ring-rose-200 hover:bg-rose-100 transition">
                {vState === "connecting" ? <Loader2 size={16} className="animate-spin" /> : vState === "listening" ? <Mic size={16} /> : <MicOff size={16} />}End session
              </button>
            </>
          )}
          {err && <div className="text-xs text-rose-600 text-center">{err}</div>}
        </div>
      </div>
    </div>
  );
}
