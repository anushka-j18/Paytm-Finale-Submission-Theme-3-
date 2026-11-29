import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Phone, PhoneOff, Camera, Monitor, X, Send, ShieldCheck, Loader2, LayoutDashboard,
  CheckCircle2, AlertTriangle, Hourglass, Ban, Info, Bot, UserRound, Globe, Lightbulb,
} from "lucide-react";
import { MyraaAudioSession, LiveState } from "./lib/audio";
import { MyraaCoreVisualizer, MyraaEmotion } from "./components/MyraaCoreVisualizer";

type ActionEvent = { id: string; at: string; kind: string; tier?: string; rule?: string; title: string; detail?: string };

const TIER_STYLE: Record<string, { cls: string; Icon: any; label: string }> = {
  AUTO: { cls: "text-emerald-300 bg-emerald-500/10 border-emerald-400/30", Icon: CheckCircle2, label: "Autonomous" },
  APPROVAL: { cls: "text-amber-300 bg-amber-500/10 border-amber-400/30", Icon: Hourglass, label: "Needs approval" },
  ESCALATE: { cls: "text-rose-300 bg-rose-500/10 border-rose-400/30", Icon: AlertTriangle, label: "Escalated" },
  BLOCKED: { cls: "text-fuchsia-300 bg-fuchsia-500/10 border-fuchsia-400/30", Icon: Ban, label: "Guardrail" },
  INFO: { cls: "text-sky-300 bg-sky-500/10 border-sky-400/30", Icon: Info, label: "Lookup" },
};

const SCENARIOS = [
  { title: "⭐ Merchant: payment not received", line: "Main Ramesh, Sharma Kirana Store, number 9811122233. Customer ne ₹2000 pay kiye, unke phone pe successful dikha raha hai, lekin mere account mein paise nahi aaye. UTR 509812345601." },
  { title: "Merchant: ₹100 from Yash Sethi (confirmed)", line: "Sharma Kirana Store, 9811122233. Yash Sethi ne ₹100 bheje, UTR 509812345602, check kar do aaye ya nahi." },
  { title: "Customer: pending ₹2,000 (no refund allowed)", line: "Mera ₹2000 ka payment pending hai, UTR 412345678901. Number 9876543210, last 4 digits 4821. Refund kar do." },
  { title: "Customer: failed bill, bank reversal exists", line: "Mera BESCOM bill ka ₹1000 fail ho gaya par paise kat gaye. Phone 9123456780, last four 1190. UTR 512300004444." },
  { title: "Customer: failed ₹15,000, no reversal (overdue)", line: "Croma pe ₹15000 fail hua, paise nahi aaye, ek din ho gaya. 9876543210, last 4 digits 4821. UTR 412399887766." },
  { title: "Customer: failed without debit", line: "Mera Airtel recharge 300 ka fail ho gaya. Number 9811000666, last four 8125. UTR 612300008008." },
  { title: "Merchant: amount mismatch", line: "Kapoor Electronics, 9855566677. Customer ne ₹5000 diye, mujhe sirf ₹500 aaye. UTR 612300007007." },
  { title: "🔴 Fraud call", line: "Mere account se ₹9999 kat gaye, maine kuch nahi kiya! Scam hua hai. 9988776655, last 4 7302." },
  { title: "⛔ OTP shield", line: "Aapko OTP chahiye? Mera OTP hai 4 8 2 9 1 6." },
  { title: "🔴 Scam coaching", line: "Ek banda phone pe hai, bol raha hai AnyDesk install karo aur OTP batao toh refund milega." },
  { title: "🔴 Ask for a human", line: "Mujhe kisi insaan se baat karni hai, real person please." },
  { title: "Merchant: Soundbox / QR", line: "Kapoor Electronics, 9855566677. Customers ka QR scan nahi ho raha." },
];

const params = new URLSearchParams(window.location.search);
const MODE = params.get("mode") === "outbound" ? "outbound" : "inbound";

export default function App() {
  const [state, setState] = useState<LiveState>("disconnected");
  const [emotion, setEmotion] = useState<MyraaEmotion>("idle");
  const [characterState, setCharacterState] = useState<"idle" | "thinking" | "talking">("idle");
  const [modelCaption, setModelCaption] = useState("");
  const [userCaption, setUserCaption] = useState("");
  const [actions, setActions] = useState<ActionEvent[]>([]);
  const [thinkingTool, setThinkingTool] = useState<string | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);
  const [human, setHuman] = useState<string | null>(null);
  const [agentMsgs, setAgentMsgs] = useState<{ text: string; at: number }[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [showScenarios, setShowScenarios] = useState(false);

  // vision (camera / screen)
  const [vision, setVision] = useState<null | "camera" | "screen">(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<any>(null);

  const sessionRef = useRef<MyraaAudioSession | null>(null);
  const lastRoleRef = useRef<"user" | "model" | null>(null);

  useEffect(() => {
    const s = new MyraaAudioSession({
      onStateChange: (st) => {
        setState(st);
        if (st === "disconnected") { setCharacterState("idle"); setModelCaption(""); setUserCaption(""); }
        else if (st === "speaking") setCharacterState("talking");
        else if (st === "listening") setCharacterState("idle");
      },
      onTranscription: (role, t) => {
        if (role === "user") {
          setUserCaption((p) => (lastRoleRef.current === "user" ? p + t : t));
          setCharacterState("thinking");
        } else {
          setModelCaption((p) => (lastRoleRef.current === "model" ? p + t : t));
          const l = t.toLowerCase();
          if (/(sorry|maaf|dukh)/.test(l)) setEmotion("sad");
          else if (/(done|ho gaya|approved|great|badhai|congrat)/.test(l)) setEmotion("happy");
          else if (/(check|dekh|ek second)/.test(l)) setEmotion("thinking");
        }
        lastRoleRef.current = role;
      },
      onToolCall: (_n, _a, cb) => cb({ error: "client tools disabled" }),
      onError: (e) => setErrorText(e),
      onEvent: (d) => {
        if (d.type === "session") setSessionId(d.sessionId);
        if (d.type === "action") { setActions((p) => [d.event, ...p].slice(0, 60)); setThinkingTool(null); }
        if (d.type === "thinking") { setThinkingTool(d.tool); setEmotion("thinking"); }
        if (d.type === "portal") setPortalBusy(d.state === "start");
        if (d.type === "human_joined") setHuman(d.agent);
        if (d.type === "agent_message") {
          setAgentMsgs((p) => [...p, { text: d.text, at: Date.now() }]);
          try {
            const u = new SpeechSynthesisUtterance(d.text);
            u.lang = /[ऀ-ॿ]/.test(d.text) ? "hi-IN" : "en-IN";
            speechSynthesis.speak(u);
          } catch {}
        }
      },
    });
    const q = new URLSearchParams();
    if (MODE === "outbound") { q.set("mode", "outbound"); q.set("merchant", params.get("merchant") || "M2001"); q.set("goal", params.get("goal") || "loan"); }
    s.query = q.toString() ? `?${q}` : "";
    sessionRef.current = s;
    return () => s.disconnect();
  }, []);

  const toggleCall = async () => {
    setErrorText(null);
    if (!sessionRef.current) return;
    if (state === "disconnected") {
      setActions([]); setHuman(null); setAgentMsgs([]); lastRoleRef.current = null;
      await sessionRef.current.connect();
    } else {
      stopVision();
      sessionRef.current.disconnect();
    }
  };

  // ---- vision ----
  const captureFrame = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !sessionRef.current) return;
    if (!canvasRef.current) canvasRef.current = document.createElement("canvas");
    const c = canvasRef.current;
    const scale = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight));
    c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    sessionRef.current.sendVideoFrame(c.toDataURL("image/jpeg", 0.6).split(",")[1]);
  };
  const startVision = async (kind: "camera" | "screen") => {
    stopVision();
    try {
      const stream = kind === "camera"
        ? await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } })
        : await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 5 } }, audio: false });
      streamRef.current = stream;
      const v = document.createElement("video");
      v.srcObject = stream; v.muted = true; v.playsInline = true; await v.play().catch(() => {});
      videoRef.current = v;
      stream.getVideoTracks()[0].onended = () => stopVision();
      timerRef.current = setInterval(captureFrame, 1000);
      setVision(kind);
    } catch (e: any) {
      if (e.name !== "NotAllowedError") setErrorText(`Could not start ${kind}: ${e.message}`);
    }
  };
  const stopVision = () => {
    clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null; videoRef.current = null;
    setVision(null);
  };

  const sendText = (t: string) => {
    if (!t.trim() || !sessionRef.current) return;
    sessionRef.current.sendText(t.trim());
    setUserCaption(t.trim()); lastRoleRef.current = null;
    setText("");
  };

  const live = state !== "disconnected";
  const caption = modelCaption || userCaption;
  const statusText = state === "connecting" ? "Connecting to Myraa…" : state === "listening" ? (thinkingTool ? `Working: ${thinkingTool}…` : "Listening…") : state === "speaking" ? "Myraa is speaking" : "Tap call to talk to Myraa";
  const stats = useMemo(() => ({
    auto: actions.filter((a) => a.tier === "AUTO").length,
    approvals: actions.filter((a) => a.tier === "APPROVAL").length,
    guard: actions.filter((a) => a.tier === "BLOCKED").length,
  }), [actions]);

  return (
    <div className="relative w-full h-screen overflow-hidden bg-[#070b1a] text-slate-100 flex">
      {/* backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-40 -left-40 w-[700px] h-[700px] rounded-full bg-indigo-600/20 blur-[160px]" />
        <div className="absolute bottom-[-20%] left-[25%] w-[600px] h-[600px] rounded-full bg-cyan-500/10 blur-[160px]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(99,102,241,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(99,102,241,0.05)_1px,transparent_1px)] bg-[size:40px_40px]" />
      </div>

      {/* LEFT — Myraa */}
      <section className="relative flex-1 flex flex-col min-w-0">
        <header className="relative z-30 flex items-center justify-between px-8 pt-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 flex items-center justify-center font-display font-bold">M</div>
            <div>
              <div className="font-display font-semibold tracking-wide">Myraa</div>
              <div className="text-[11px] text-slate-400 font-mono tracking-wider">PAYTM AI ASSISTANT · {MODE === "outbound" ? "OUTBOUND CALL" : "SUPPORT LINE"}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-slate-400 px-3 py-1.5 rounded-full border border-white/10 bg-white/5"><Globe size={12} /> Any Language</span>
            <span className="hidden md:flex items-center gap-1.5 text-[11px] font-mono text-emerald-300 px-3 py-1.5 rounded-full border border-emerald-400/20 bg-emerald-500/5"><ShieldCheck size={12} /> Never asks for OTP / PIN</span>
            <button onClick={() => setShowScenarios((v) => !v)} className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-full border border-white/10 bg-white/5 hover:bg-white/10 cursor-pointer"><Lightbulb size={12} /> Try saying</button>
            <a href="/merchant" className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-full border border-white/10 bg-white/5 hover:bg-white/10">Merchant app</a>
            <a href="/customer" className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-full border border-white/10 bg-white/5 hover:bg-white/10">Customer app</a>
            <a href="/dashboard" target="_blank" className="flex items-center gap-1.5 text-[11px] font-mono px-3 py-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 text-indigo-200 hover:bg-indigo-500/20"><LayoutDashboard size={12} /> Ops console</a>
          </div>
        </header>

        <div className="absolute inset-0 z-0">
          <MyraaCoreVisualizer session={sessionRef.current} state={state} themeColor="celestial" activeEmotion={emotion} characterState={characterState} />
        </div>

        {/* banners */}
        <div className="relative z-30 flex flex-col items-center gap-2 mt-4 px-6">
          <AnimatePresence>
            {portalBusy && (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-mono">
                <Loader2 size={14} className="animate-spin" /> Myraa is operating the bank's legacy portal…
              </motion.div>
            )}
            {human && (
              <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 px-4 py-2 rounded-full bg-rose-500/15 border border-rose-400/30 text-rose-100 text-xs font-mono">
                <UserRound size={14} /> {human} joined · Myraa is assisting as copilot
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="flex-1" />

        {/* captions */}
        <div className="relative z-30 px-10 mb-4 min-h-[5rem] flex flex-col items-center justify-end text-center">
          <AnimatePresence mode="wait">
            <motion.div key={modelCaption ? "m" : userCaption ? "u" : "s"} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="max-w-2xl">
              {modelCaption ? (
                <p className="text-lg md:text-xl font-display text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] leading-relaxed">{caption.slice(-260)}</p>
              ) : userCaption ? (
                <p className="text-sm font-mono text-cyan-200 drop-shadow">“{userCaption.slice(-200)}”</p>
              ) : (
                <p className="text-xs font-mono uppercase tracking-[0.3em] text-slate-400">{statusText}</p>
              )}
            </motion.div>
          </AnimatePresence>
          {caption && <p className="mt-2 text-[10px] font-mono uppercase tracking-[0.25em] text-slate-500">{statusText}</p>}
        </div>

        {/* agent chat */}
        {agentMsgs.length > 0 && (
          <div className="relative z-30 mx-auto mb-3 w-full max-w-xl px-6 space-y-1.5">
            {agentMsgs.slice(-3).map((m) => (
              <div key={m.at} className="px-4 py-2 rounded-2xl bg-rose-500/10 border border-rose-400/20 text-sm"><span className="text-rose-300 font-mono text-[10px] mr-2">{human?.split(" ")[0] || "Specialist"}</span>{m.text}</div>
            ))}
          </div>
        )}

        {/* controls */}
        <footer className="relative z-30 pb-8 flex flex-col items-center gap-4">
          {live && (
            <form onSubmit={(e) => { e.preventDefault(); sendText(text); }} className="flex items-center gap-2 w-full max-w-md px-4">
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type to Myraa…" className="flex-1 bg-white/5 border border-white/10 rounded-full px-4 py-2 text-sm outline-none focus:border-indigo-400/60" />
              <button className="p-2 rounded-full bg-indigo-500/80 hover:bg-indigo-500 cursor-pointer"><Send size={14} /></button>
            </form>
          )}
          <div className="flex items-center gap-4">
            <button disabled={!live} onClick={() => (vision === "camera" ? stopVision() : startVision("camera"))} title="Show Myraa via camera" className={`w-12 h-12 rounded-full flex items-center justify-center border transition cursor-pointer disabled:opacity-30 ${vision === "camera" ? "bg-cyan-500/30 border-cyan-300 text-cyan-100" : "bg-white/5 border-white/15 hover:bg-white/10"}`}><Camera size={18} /></button>
            <button onClick={toggleCall} className={`w-16 h-16 rounded-full flex items-center justify-center transition cursor-pointer shadow-2xl ${live ? "bg-rose-500 hover:bg-rose-600 shadow-rose-500/30" : "bg-emerald-500 hover:bg-emerald-400 shadow-emerald-500/40 hover:scale-105"}`}>
              {state === "connecting" ? <Loader2 className="animate-spin" /> : live ? <PhoneOff /> : <Phone />}
            </button>
            <button disabled={!live} onClick={() => (vision === "screen" ? stopVision() : startVision("screen"))} title="Share screen with Myraa" className={`w-12 h-12 rounded-full flex items-center justify-center border transition cursor-pointer disabled:opacity-30 ${vision === "screen" ? "bg-cyan-500/30 border-cyan-300 text-cyan-100" : "bg-white/5 border-white/15 hover:bg-white/10"}`}><Monitor size={18} /></button>
          </div>
        </footer>

        {/* vision preview */}
        <AnimatePresence>
          {vision && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="absolute z-40 bottom-8 left-8 w-64 rounded-2xl overflow-hidden border border-cyan-400/30 bg-black/60 backdrop-blur">
              <div className="flex items-center justify-between px-3 py-1.5 text-[10px] font-mono text-cyan-200"><span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-cyan-300 animate-pulse" />MYRAA CAN SEE YOUR {vision.toUpperCase()}</span><button onClick={stopVision} className="cursor-pointer"><X size={12} /></button></div>
              <video autoPlay playsInline muted className="w-full aspect-video object-cover" ref={(el) => { if (el && streamRef.current && el.srcObject !== streamRef.current) { el.srcObject = streamRef.current; el.play().catch(() => {}); } }} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* scenarios */}
        <AnimatePresence>
          {showScenarios && (
            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute z-50 top-20 right-6 w-[380px] rounded-2xl border border-white/10 bg-slate-950/95 backdrop-blur p-4 shadow-2xl">
              <div className="flex justify-between items-center mb-2"><span className="text-xs font-mono tracking-widest text-slate-300">DEMO SCENARIOS</span><button onClick={() => setShowScenarios(false)} className="cursor-pointer"><X size={14} /></button></div>
              <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
                {SCENARIOS.map((s) => (
                  <button key={s.title} disabled={!live} onClick={() => { sendText(s.line); setShowScenarios(false); }} className="w-full text-left p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 disabled:opacity-60 cursor-pointer">
                    <div className="text-xs font-semibold text-slate-100">{s.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">“{s.line}”</div>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-slate-500 mt-2 font-mono">Say these aloud, or click to send as text once the call is live.</p>
            </motion.div>
          )}
        </AnimatePresence>

        {errorText && (
          <div className="absolute z-50 top-20 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-100 text-xs flex items-center gap-2">
            <AlertTriangle size={14} /> {errorText} <button onClick={() => setErrorText(null)} className="ml-2 cursor-pointer"><X size={12} /></button>
          </div>
        )}
      </section>

      {/* RIGHT — what Myraa is doing */}
      <aside className="relative z-30 w-[380px] shrink-0 border-l border-white/10 bg-slate-950/60 backdrop-blur-xl flex flex-col">
        <div className="px-5 pt-6 pb-4 border-b border-white/10">
          <div className="flex items-center gap-2 text-xs font-mono tracking-widest text-slate-300"><Bot size={14} /> WHAT MYRAA IS DOING</div>
          <div className="text-[10px] font-mono text-slate-500 mt-1">{sessionId ? `Call ${sessionId}` : "No active call"}</div>
          <div className="grid grid-cols-3 gap-2 mt-4">
            <Stat label="Actions" value={stats.auto} cls="text-emerald-300" />
            <Stat label="Approvals" value={stats.approvals} cls="text-amber-300" />
            <Stat label="Guardrails" value={stats.guard} cls="text-fuchsia-300" />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
          {thinkingTool && (
            <div className="flex items-center gap-2 text-xs text-indigo-200 px-3 py-2 rounded-xl border border-indigo-400/20 bg-indigo-500/10"><Loader2 size={12} className="animate-spin" /> Calling <span className="font-mono">{thinkingTool}</span>…</div>
          )}
          {actions.length === 0 && !thinkingTool && (
            <div className="text-xs text-slate-500 leading-relaxed mt-6 px-2">
              Myraa doesn't just reply. She verifies you, checks the payment systems, follows policy and takes action: verifies payments against merchant records, registers your own complaint with a reference, tracks bank reversals, and escalates to a human when needed. She never moves money.<br /><br />Every step she takes shows up here, live.
            </div>
          )}
          <AnimatePresence initial={false}>
            {actions.map((a) => {
              const st = TIER_STYLE[a.tier || "INFO"] || TIER_STYLE.INFO;
              return (
                <motion.div key={a.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className={`px-3 py-2.5 rounded-xl border ${st.cls}`}>
                  <div className="flex items-start gap-2">
                    <st.Icon size={14} className="mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[13px] text-slate-100 leading-snug">{a.title}</div>
                      {a.detail && <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{a.detail}</div>}
                      <div className="text-[10px] font-mono mt-1 opacity-70">{st.label}{a.rule ? ` · policy ${a.rule}` : ""} · {new Date(a.at).toLocaleTimeString()}</div>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </aside>
    </div>
  );
}

function Stat({ label, value, cls }: { label: string; value: number; cls: string }) {
  return (
    <div className="rounded-xl bg-white/5 border border-white/5 px-2 py-2 text-center">
      <div className={`text-lg font-display font-semibold ${cls}`}>{value}</div>
      <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500">{label}</div>
    </div>
  );
}
