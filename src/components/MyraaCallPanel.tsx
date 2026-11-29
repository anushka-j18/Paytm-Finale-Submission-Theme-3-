import { useEffect, useRef, useState } from "react";
import { Phone, PhoneOff, Send, Loader2, Mic, Volume2, CheckCircle2, Hourglass, AlertTriangle, Ban, Info } from "lucide-react";
import { MyraaAudioSession, LiveState } from "../lib/audio";
import { MyraaCoreVisualizer } from "./MyraaCoreVisualizer";

type Line = { role: "user" | "myraa" | "agent" | "action"; text: string; tier?: string };
const TIER_ICON: Record<string, any> = { AUTO: CheckCircle2, APPROVAL: Hourglass, ESCALATE: AlertTriangle, BLOCKED: Ban, INFO: Info };

/** Voice + chat panel with Myraa for a signed-in merchant or customer. */
export function MyraaCallPanel({ role, accountId, onSession, onActivity }: { role: "merchant" | "customer"; accountId: string; onSession?: (id: string | null) => void; onActivity?: () => void }) {
  const [state, setState] = useState<LiveState>("disconnected");
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [charState, setCharState] = useState<"idle" | "thinking" | "talking">("idle");
  const [err, setErr] = useState("");
  const sRef = useRef<MyraaAudioSession | null>(null);
  const lastRole = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const s = new MyraaAudioSession({
      onStateChange: (st) => { setState(st); setCharState(st === "speaking" ? "talking" : "idle"); if (st === "disconnected") onSession?.(null); },
      onTranscription: (r, t) => {
        const role2 = r === "user" ? "user" : "myraa";
        setLines((p) => {
          const last = p[p.length - 1];
          if (last && last.role === role2 && lastRole.current === role2) return [...p.slice(0, -1), { ...last, text: last.text + t }];
          return [...p, { role: role2, text: t.trimStart() }];
        });
        lastRole.current = role2;
        if (r === "user") setCharState("thinking");
      },
      onToolCall: (_n, _a, cb) => cb({ error: "client tools disabled" }),
      onError: (e) => setErr(e),
      onEvent: (d) => {
        if (d.type === "session") onSession?.(d.sessionId);
        if (d.type === "action" && d.event?.kind !== "system") { setLines((p) => [...p, { role: "action", text: d.event.title, tier: d.event.tier }]); lastRole.current = "action"; onActivity?.(); }
        if (d.type === "agent_message") { setLines((p) => [...p, { role: "agent", text: d.text }]); lastRole.current = "agent"; }
      },
    });
    s.query = `?role=${role}&${role}=${accountId}`;
    sRef.current = s;
    return () => s.disconnect();
  }, [role, accountId]);

  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [lines]);  // scroll only the panel, never the page

  const live = state !== "disconnected";
  const send = () => {
    const t = text.trim();
    if (!t || !sRef.current || !live) return;
    sRef.current.sendText(t);
    setLines((p) => [...p, { role: "user", text: t }]); lastRole.current = null;
    setText("");
  };

  return (
    <div className="rounded-2xl bg-[#0b1024] text-slate-100 overflow-hidden ring-1 ring-slate-800 flex flex-col">
      <div className="relative h-56">
        <div className="absolute inset-0"><MyraaCoreVisualizer session={sRef.current} state={state} themeColor="celestial" characterState={charState} isWidgetMode /></div>
        <div className="absolute top-3 left-3 text-xs font-medium flex items-center gap-1.5 bg-black/40 px-2 py-1 rounded-full">
          <span className={`w-1.5 h-1.5 rounded-full ${live ? "bg-emerald-400 animate-pulse" : "bg-slate-500"}`} />
          {state === "connecting" ? "Connecting…" : state === "speaking" ? "Myraa is speaking" : state === "listening" ? "Listening" : "Talk to Myraa"}
        </div>
        <button onClick={async () => { setErr(""); if (!sRef.current) return; if (live) sRef.current.disconnect(); else { setLines([]); await sRef.current.connect(); } }}
          aria-label={live ? "End call" : "Start call"}
          className={`absolute bottom-3 right-3 w-12 h-12 rounded-full flex items-center justify-center shadow-lg cursor-pointer ${live ? "bg-rose-500 hover:bg-rose-600" : "bg-emerald-500 hover:bg-emerald-400"}`}>
          {state === "connecting" ? <Loader2 className="animate-spin" size={20} /> : live ? <PhoneOff size={20} /> : <Phone size={20} />}
        </button>
        {live && <div className="absolute bottom-4 left-3 text-[11px] text-slate-300 flex items-center gap-1">{state === "speaking" ? <Volume2 size={12} /> : <Mic size={12} />} Hindi · Hinglish · English</div>}
      </div>
      <div ref={listRef} className="flex-1 min-h-[180px] max-h-[300px] overflow-y-auto px-3 py-2 space-y-1.5 bg-[#0d1330] text-sm">
        {lines.length === 0 && <div className="text-xs text-slate-400 py-4 text-center">Press call and say e.g. “Customer ne ₹2,000 pay kiye, lekin mere account mein paise nahi aaye.” You can also type below.</div>}
        {lines.map((l, i) => {
          if (l.role === "action") { const I = TIER_ICON[l.tier || "INFO"] || Info; return <div key={i} className="text-[11px] text-indigo-200 flex items-start gap-1.5 px-1"><I size={12} className="mt-0.5 shrink-0" />{l.text}</div>; }
          return <div key={i} className={`flex ${l.role === "user" ? "justify-end" : "justify-start"}`}><div className={`max-w-[85%] px-3 py-1.5 rounded-2xl ${l.role === "user" ? "bg-indigo-500/80" : l.role === "agent" ? "bg-rose-500/20 ring-1 ring-rose-400/30" : "bg-white/10"}`}>{l.role === "agent" && <span className="text-[10px] text-rose-300 block">Specialist</span>}{l.text}</div></div>;
        })}
      </div>
      {err && <div className="text-xs text-rose-300 px-3 py-1 bg-rose-500/10">{err}</div>}
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 p-2 border-t border-slate-800">
        <input value={text} onChange={(e) => setText(e.target.value)} disabled={!live} placeholder={live ? "Type a message…" : "Start the call to chat"} className="flex-1 bg-white/5 rounded-full px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-indigo-400 disabled:opacity-50" />
        <button disabled={!live || !text.trim()} aria-label="Send" className="p-2 rounded-full bg-indigo-500 disabled:opacity-40 cursor-pointer"><Send size={14} /></button>
      </form>
    </div>
  );
}
