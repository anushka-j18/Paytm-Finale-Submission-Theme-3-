import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Plus, MessageSquare, ChevronDown, Mic, ArrowUp, Wand2, Brain, Settings, HelpCircle, Zap, Store, UserRound, Sparkles,
  PhoneOff, Camera, Monitor, X, Trash2, Menu, LayoutDashboard, CheckCircle2, Hourglass, AlertTriangle, Ban, Info, Loader2, Keyboard, Volume2, ExternalLink, Languages,
} from "lucide-react";
import { MyraaAudioSession, LiveState } from "../lib/audio";
import { MyraaCoreVisualizer, MyraaEmotion } from "../components/MyraaCoreVisualizer";
import { MyraaPortrait } from "../components/MyraaPortrait";
import { CaseDetail } from "../components/CaseDetail";
import { api, readImage, ago } from "../lib/ui";

type Msg = { id: string; role: "user" | "myraa" | "agent" | "action" | "system"; text: string; at: string; channel: "chat" | "voice"; tier?: string; caseRef?: string; evidenceUrl?: string; evidenceUrls?: string[]; agentName?: string; pending?: boolean };
const normTxt = (s: string) => s.replace(/\s+/g, " ").trim();
type StagedPhoto = { id: string; preview: string; base64: string; mime: string };
type Conv = { id: string; title: string; updatedAt: string; persona: { role: "general" | "merchant" | "customer"; accountId?: string }; messages: Msg[]; chatSessionId?: string; humanJoined?: boolean; language?: string };
type ConvLite = { id: string; title: string; updatedAt: string; persona: Conv["persona"]; count: number; hasVoice: boolean };

const LANG_OPTIONS = [
  { label: "Auto", lang: "", bcp47: "en-IN" },
  { label: "English", lang: "English", bcp47: "en-IN" },
  { label: "हिन्दी / Hinglish", lang: "Hindi", bcp47: "hi-IN" },
  { label: "मराठी", lang: "Marathi", bcp47: "mr-IN" },
  { label: "ગુજરાતી", lang: "Gujarati", bcp47: "gu-IN" },
  { label: "தமிழ்", lang: "Tamil", bcp47: "ta-IN" },
  { label: "తెలుగు", lang: "Telugu", bcp47: "te-IN" },
  { label: "বাংলা", lang: "Bengali", bcp47: "bn-IN" },
  { label: "ಕನ್ನಡ", lang: "Kannada", bcp47: "kn-IN" },
  { label: "മലയാളം", lang: "Malayalam", bcp47: "ml-IN" },
  { label: "ਪੰਜਾਬੀ", lang: "Punjabi", bcp47: "pa-IN" },
];

const TIER_ICON: Record<string, any> = { AUTO: CheckCircle2, APPROVAL: Hourglass, ESCALATE: AlertTriangle, BLOCKED: Ban, INFO: Info };
const TIER_TONE: Record<string, string> = { AUTO: "text-emerald-700", APPROVAL: "text-amber-700", ESCALATE: "text-rose-700", BLOCKED: "text-fuchsia-700", INFO: "text-blue-700" };
const USER_BUBBLE = "linear-gradient(135deg, #1d4ed8 0%, #2563eb 45%, #3b82f6 75%, #38bdf8 100%)";

/** Myraa logo mark — a cluster of blue petals and dots. */
export function MyraaMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <defs><linearGradient id="mm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1d4ed8" /><stop offset="1" stopColor="#38bdf8" /></linearGradient></defs>
      <ellipse cx="13" cy="11" rx="6.5" ry="9" transform="rotate(-28 13 11)" fill="url(#mm)" />
      <ellipse cx="24" cy="13" rx="4.6" ry="6.6" transform="rotate(20 24 13)" fill="url(#mm)" opacity=".85" />
      <ellipse cx="12" cy="27" rx="5.6" ry="4" transform="rotate(-20 12 27)" fill="url(#mm)" opacity=".9" />
      <circle cx="28" cy="25" r="3" fill="#3b82f6" /><circle cx="22" cy="32" r="2.4" fill="#60a5fa" /><circle cx="33" cy="17" r="2" fill="#93c5fd" /><circle cx="31" cy="32" r="1.6" fill="#93c5fd" />
    </svg>
  );
}

const SUGGEST: Record<string, string[]> = {
  merchant: ["Customer ne ₹2,000 pay kiye, lekin mere account mein paise nahi aaye. UTR 509812345601", "Yash Sethi ka ₹100 aaya kya? UTR 509812345602", "Meri complaints ka status batao", "Mera Soundbox bol nahi raha"],
  customer: ["Mera ₹2,000 ka payment pending hai, UTR 412345678901", "Croma ka ₹15,000 fail hua, paise nahi aaye — UTR 412399887766", "Mere cases ka update kya hai?", "Mera Jio recharge ka cashback nahi aaya"],
  general: ["I'm a shopkeeper — a customer's payment didn't reach me", "Mera payment fail ho gaya par paise kat gaye", "Mere account se ₹9999 kat gaye, maine kuch nahi kiya!", "What can you do for me?"],
};

/** tiny markdown: **bold**, bullet lists, line breaks, clickable complaint refs */
function RichText({ text, onRef }: { text: string; onRef: (r: string) => void }) {
  const inline = (s: string, k: string) => s.split(/(\*\*[^*]+\*\*|MYR-\d{4}-\d{5})/g).map((part, i) => {
    if (/^MYR-\d{4}-\d{5}$/.test(part)) return <button key={k + i} onClick={() => onRef(part)} className="font-mono font-semibold underline decoration-dotted underline-offset-4 hover:opacity-80 cursor-pointer">{part}</button>;
    if (/^\*\*[^*]+\*\*$/.test(part)) { const inner = part.slice(2, -2); return /^MYR-\d{4}-\d{5}$/.test(inner) ? <button key={k + i} onClick={() => onRef(inner)} className="font-mono font-semibold underline decoration-dotted underline-offset-4 cursor-pointer">{inner}</button> : <strong key={k + i} className="font-semibold">{inner}</strong>; }
    return <span key={k + i}>{part}</span>;
  });
  const blocks: any[] = []; let list: string[] = [];
  const flush = () => { if (list.length) { blocks.push(<ul key={"u" + blocks.length} className="list-disc pl-5 my-1.5 space-y-1">{list.map((li, i) => <li key={i}>{inline(li, "l" + i)}</li>)}</ul>); list = []; } };
  text.split("\n").forEach((line, i) => {
    const m = line.match(/^\s*[*\-•]\s+(.*)/);
    if (m) list.push(m[1]);
    else { flush(); if (line.trim()) blocks.push(<p key={"p" + i} className="my-1 first:mt-0 last:mb-0">{inline(line, "p" + i)}</p>); }
  });
  flush();
  return <>{blocks}</>;
}

function Avatar({ size = 36 }: { size?: number }) {
  return <img src="/myraa-avatar.png" alt="Myraa" width={size} height={size} className="rounded-full object-cover ring-2 ring-white shadow-[0_6px_20px_rgba(37,99,235,0.25)] bg-blue-100" style={{ width: size, height: size }} />;
}

/** Fanned / stacked photo cards preview matching the +N photo card stack style. */
function PhotoStack({ urls, compact = false, onOpen }: { urls: string[]; compact?: boolean; onOpen?: (index: number) => void }) {
  if (!urls.length) return null;
  const w = compact ? 74 : 108;
  const h = compact ? 92 : 136;
  const shown = urls.slice(0, 3);
  const extra = urls.length - 3;

  if (shown.length === 1) {
    return (
      <button type="button" onClick={() => onOpen?.(0)} className="relative block overflow-hidden rounded-2xl ring-2 ring-white shadow-[0_10px_24px_rgba(30,64,175,0.25)] cursor-pointer group" style={{ width: compact ? 84 : 140, height: compact ? 96 : 168 }}>
        <img src={shown[0]} alt="Attachment" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
      </button>
    );
  }

  // Order for 2 cards: [left (-6deg), right (+6deg, front)]
  // Order for 3+ cards: [left (-9deg), right (+9deg), center (0deg, front)]
  const cards = shown.length === 2
    ? [
        { url: shown[0], idx: 0, style: { transform: `translateX(${compact ? -14 : -22}px) translateY(3px) rotate(-7deg) scale(0.94)`, zIndex: 1 } },
        { url: shown[1], idx: 1, style: { transform: `translateX(${compact ? 14 : 22}px) rotate(6deg)`, zIndex: 2 } },
      ]
    : [
        { url: shown[0], idx: 0, style: { transform: `translateX(${compact ? -32 : -48}px) translateY(6px) rotate(-9deg) scale(0.9)`, zIndex: 1 } },
        { url: shown[2], idx: 2, style: { transform: `translateX(${compact ? 32 : 48}px) translateY(6px) rotate(9deg) scale(0.9)`, zIndex: 2 } },
        { url: shown[1], idx: 1, style: { transform: "translateY(0px) rotate(0deg) scale(1)", zIndex: 3 } },
      ];

  const boxW = shown.length === 2 ? (compact ? 116 : 168) : (compact ? 156 : 224);
  const boxH = h + (compact ? 12 : 16);

  return (
    <div className="relative flex items-center justify-center select-none" style={{ width: boxW, height: boxH }}>
      {cards.map((c) => (
        <button key={c.idx} type="button" onClick={() => onOpen?.(c.idx)} style={{ width: w, height: h, ...c.style }}
          className="absolute rounded-2xl overflow-hidden shadow-[0_10px_24px_rgba(30,64,175,0.25)] ring-2 ring-white bg-white cursor-pointer hover:brightness-105 transition-all">
          <img src={c.url} alt={`Attachment ${c.idx + 1}`} className="w-full h-full object-cover" />
          {extra > 0 && c.style.zIndex === 3 && (
            <span className="absolute left-1/2 -translate-x-1/2 bottom-2 px-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-md text-white text-[11px] font-medium whitespace-nowrap ring-1 ring-white/20">
              +{extra} photo
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export default function ChatApp() {
  const [convs, setConvs] = useState<ConvLite[]>([]);
  const [activeId, setActiveId] = useState<string | null>(() => localStorage.getItem("myraa_conv"));
  const [conv, setConv] = useState<Conv | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [accounts, setAccounts] = useState<any>(null);
  const [persona, setPersona] = useState<{ role: Conv["persona"]["role"]; accountId?: string }>(() => { try { return JSON.parse(localStorage.getItem("myraa_persona") || "") } catch { return { role: "general" } } });
  const [menu, setMenu] = useState<null | "mode" | "wand" | "brain" | "settings" | "help">(null);
  const [caseRef, setCaseRef] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [staged, setStaged] = useState<StagedPhoto[]>([]);
  const [gallery, setGallery] = useState<{ urls: string[]; index: number } | null>(null);
  const [err, setErr] = useState("");

  // voice & live language
  const [voice, setVoice] = useState(false);
  const [vState, setVState] = useState<LiveState>("disconnected");
  const [caption, setCaption] = useState<{ role: "user" | "model"; text: string } | null>(null);
  const [liveUserText, setLiveUserText] = useState("");
  const [liveModelText, setLiveModelText] = useState("");
  const [langChoice, setLangChoice] = useState<string>(() => localStorage.getItem("myraa_lang") || "");
  const [detectedLang, setDetectedLang] = useState<string>("");
  const [charState, setCharState] = useState<"idle" | "thinking" | "talking">("idle");
  const [emotion, setEmotion] = useState<MyraaEmotion>("idle");
  const [voiceSessionId, setVoiceSessionId] = useState<string | null>(null);
  const [vision, setVision] = useState<null | "camera" | "screen">(null);
  const [voiceText, setVoiceText] = useState("");
  const sessionRef = useRef<MyraaAudioSession | null>(null);
  const lastRole = useRef<string | null>(null);
  const liveUserRef = useRef("");
  const liveModelRef = useRef("");
  const clientSpeechActiveRef = useRef(false);
  const userMsgCountRef = useRef(0);
  const modelMsgCountRef = useRef(0);
  const msgsRef = useRef<Msg[]>([]);
  const langChoiceRef = useRef(langChoice);
  useEffect(() => { langChoiceRef.current = langChoice; }, [langChoice]);
  const voiceRef = useRef(false);
  useEffect(() => { voiceRef.current = voice; }, [voice]);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const frameTimer = useRef<any>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const barsRef = useRef<HTMLDivElement | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const voiceListRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  // ---------------- data
  const loadList = () => api<ConvLite[]>("/api/conversations").then((r) => r.ok && setConvs(r.data));
  const loadConv = (id = activeId) => id ? api<Conv>(`/api/conversations/${id}`).then((r) => {
    if (r.ok) {
      setConv((prev) => (prev && prev.id === id && prev.messages.some((m) => m.pending) && sendingRef.current ? prev : r.data));
      msgsRef.current = r.data.messages || [];
      if (r.data.language && !langChoiceRef.current) setDetectedLang(r.data.language);
      const uCount = (r.data.messages || []).filter((m) => m.role === "user").length;
      const mCount = (r.data.messages || []).filter((m) => m.role === "myraa").length;
      if (liveUserRef.current && uCount > userMsgCountRef.current) {
        liveUserRef.current = "";
        setLiveUserText("");
        clientSpeechActiveRef.current = false;
      }
      if (liveModelRef.current && mCount > modelMsgCountRef.current) {
        liveModelRef.current = "";
        setLiveModelText("");
      }
    } else if (r.status === 404) { setActiveId(null); setConv(null); }
  }) : Promise.resolve();
  const sendingRef = useRef(false);
  useEffect(() => { sendingRef.current = sending; }, [sending]);

  const selectLanguage = (langName: string) => {
    setLangChoice(langName);
    localStorage.setItem("myraa_lang", langName);
    if (!langName) setDetectedLang("");
    const opt = LANG_OPTIONS.find((o) => o.lang === langName) || LANG_OPTIONS[0];
    sessionRef.current?.setLanguage(opt.bcp47, opt.lang);
    if (activeId) void api(`/api/conversations/${activeId}`, { language: langName }, { method: "PATCH" });
  };

  useEffect(() => {
    api("/api/demo/accounts").then((r) => setAccounts(r.data));
    loadList().then(() => {});
    const t = setInterval(loadList, 5000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (activeId) localStorage.setItem("myraa_conv", activeId); else localStorage.removeItem("myraa_conv");
    setConv(null); loadConv(activeId);
    const t = setInterval(() => loadConv(activeId), 2000);
    return () => clearInterval(t);
  }, [activeId]);
  useEffect(() => { localStorage.setItem("myraa_persona", JSON.stringify(persona)); }, [persona]);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [conv?.messages.length, sending, caption?.text]);
  useEffect(() => { const el = voiceListRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [conv?.messages.length, liveUserText, liveModelText]);

  const newChat = async (p = persona) => {
    const empty = convs.find((c) => c.count === 0 && c.persona.role === p.role && c.persona.accountId === p.accountId);
    if (empty) { setActiveId(empty.id); setSidebarOpen(false); return (await api<Conv>(`/api/conversations/${empty.id}`)).data; }
    const r = await api<Conv>("/api/conversations", { role: p.role, accountId: p.accountId, language: langChoice || undefined });
    if (r.ok && r.data?.id) { setActiveId(r.data.id); setConv({ ...r.data }); loadList(); setSidebarOpen(false); return r.data; }
    setErr((r.data as any)?.error || `Could not reach backend (HTTP ${r.status}).`);
    return null;
  };
  const ensureConv = async () => conv || (activeId ? (await api<Conv>(`/api/conversations/${activeId}`)).data : null) || (await newChat());

  const uploadStaged = async (c: Conv, photos: StagedPhoto[], deferMessage: boolean, sessionId?: string) => {
    const ownerKind = c.persona.role === "customer" ? "customer" : "merchant";
    const ownerId = c.persona.accountId || "GENERAL";
    const evidenceIds: string[] = [];
    for (const img of photos) {
      const r = await api("/api/evidence", { ownerKind, ownerId, base64: img.base64, mime: img.mime, conversationId: c.id, sessionId, deferMessage, note: "Payment screenshot" });
      if (!r.ok) throw new Error(r.data?.error || "Upload failed");
      if (r.data?.evidence?.id) evidenceIds.push(r.data.evidence.id);
    }
    return evidenceIds;
  };

  const send = async (raw?: string) => {
    const t = (raw ?? text).trim();
    const photos = raw === undefined ? staged : [];
    if ((!t && photos.length === 0) || sending || uploading) return;
    setErr(""); setMenu(null);

    if (voice && sessionRef.current) {
      setText("");
      if (photos.length) setStaged([]);
      if (taRef.current) taRef.current.style.height = "auto";
      if (photos.length) {
        const c = await ensureConv();
        if (c) {
          setUploading(true);
          try { await uploadStaged(c, photos, false, voiceSessionId || undefined); }
          catch (e: any) { setErr(e?.message || "Upload failed"); }
          finally { setUploading(false); loadConv(c.id); }
        }
      }
      if (t) sessionRef.current.sendText(t);
      return;
    }

    const c = await ensureConv();
    if (!c) return;
    setText("");
    if (photos.length) setStaged([]);
    if (taRef.current) taRef.current.style.height = "auto";
    const displayText = t || (photos.length > 1 ? `📎 Uploaded ${photos.length} payment screenshots` : "📎 Uploaded a payment screenshot");
    const pendingUrls = photos.map((p) => p.preview);
    setSending(true);
    setConv((prev) => ({
      ...(prev || c),
      messages: [...((prev || c).messages || []), { id: "tmp" + Date.now(), role: "user", text: displayText, at: new Date().toISOString(), channel: "chat", evidenceUrl: pendingUrls[0], evidenceUrls: pendingUrls.length ? pendingUrls : undefined, pending: true }],
    }));

    try {
      let evidenceIds: string[] = [];
      if (photos.length) {
        setUploading(true);
        evidenceIds = await uploadStaged(c, photos, true);
        setUploading(false);
      }
      const r = await api<Conv>(`/api/conversations/${c.id}/messages`, { text: t, evidenceIds });
      if (r.ok && r.data?.messages) setConv(r.data);
      else setErr((r.data as any)?.error || `Message failed (HTTP ${r.status}) — please try again.`);
    } catch (e: any) {
      setErr(e?.message || "Upload failed — please try again.");
      await loadConv(c.id);
    } finally {
      setUploading(false);
      setSending(false);
    }
    loadList();
  };

  const remove = async (id: string) => { await api(`/api/conversations/${id}`, undefined, { method: "DELETE" }); if (id === activeId) { setActiveId(null); setConv(null); } loadList(); };

  const stageFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr("");
    try {
      const added: StagedPhoto[] = [];
      for (const f of Array.from(files)) {
        const img = await readImage(f);
        added.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ...img });
      }
      setStaged((prev) => [...prev, ...added]);
    } catch {
      setErr("Could not read image file — please attach a PNG, JPEG, or WebP screenshot.");
    }
  };

  // ---------------- voice mode
  const startVoice = async () => {
    setErr(""); setMenu(null);
    let convId = activeId;
    sessionRef.current?.disconnect();
    const s = new MyraaAudioSession({
      onStateChange: (st) => { setVState(st); setCharState(st === "speaking" ? "talking" : st === "listening" ? "idle" : "idle"); if (st === "listening") setEmotion("idle"); },
      onUserLiveText: (t) => {
        clientSpeechActiveRef.current = true;
        if (!liveUserRef.current) userMsgCountRef.current = msgsRef.current.filter((m) => m.role === "user").length;
        liveUserRef.current = t;
        setLiveUserText(t);
        setCaption({ role: "user", text: t });
        lastRole.current = "user";
        setCharState("thinking");
        const low = t.toLowerCase();
        if (/(sorry|tension|pareshan|problem|kat gaye|scam|fraud|worst|angry)/.test(low)) setEmotion("sad");
        else if (/(que|kya|samajh nahi|confused)/.test(low)) setEmotion("confused");
        else if (/(thanks|shukriya|great|awesome|dhanyavaad|dhanyawad|aabhar)/.test(low)) setEmotion("happy");
        else setEmotion("thinking");
      },
      onFallbackTurn: async (spokenText) => {
        const cid = convId || (await ensureConv())?.id;
        if (!cid) return null;
        convId = cid;
        const r = await api<Conv>(`/api/conversations/${cid}/messages`, { text: spokenText });
        if (!r.ok) return null;
        setConv(r.data);
        msgsRef.current = r.data.messages || [];
        liveUserRef.current = "";
        setLiveUserText("");
        clientSpeechActiveRef.current = false;
        const myraaMsgs = (r.data.messages || []).filter((m) => m.role === "myraa");
        const reply = myraaMsgs[myraaMsgs.length - 1]?.text || "";
        return reply ? { reply, lang: r.data.language } : null;
      },
      onTranscription: (role, t) => {
        if (role === "user") {
          if (clientSpeechActiveRef.current) return;
          if (!liveUserRef.current) userMsgCountRef.current = msgsRef.current.filter((m) => m.role === "user").length;
          const next = lastRole.current === "user" ? liveUserRef.current + t : t.trimStart();
          liveUserRef.current = next;
          setLiveUserText(next);
          setCaption({ role: "user", text: next });
        } else {
          if (!liveModelRef.current) {
            modelMsgCountRef.current = msgsRef.current.filter((m) => m.role === "myraa").length;
            sessionRef.current?.resetSpeechTurn();
          }
          const next = lastRole.current === "model" ? liveModelRef.current + t : t.trimStart();
          liveModelRef.current = next;
          setLiveModelText(next);
          setCaption({ role: "model", text: next });
        }
        const low = t.toLowerCase();
        if (role === "user") {
          setCharState("thinking");
          if (/(sorry|tension|pareshan|problem|kat gaye|scam|fraud|worst|angry)/.test(low)) setEmotion("sad");
          else if (/(que|kya|samajh nahi|confused)/.test(low)) setEmotion("confused");
          else if (/(thanks|shukriya|great|awesome)/.test(low)) setEmotion("happy");
          else setEmotion("thinking");
        } else {
          if (/(sorry|maaf|dukh|samajh sakti|chinta mat)/.test(low)) setEmotion("sad");
          else if (/(ho gaya|confirmed|credited|badhai|great)/.test(low)) setEmotion("happy");
          else if (/(check|ek second|jaanch)/.test(low)) setEmotion("thinking");
        }
        lastRole.current = role;
      },
      onToolCall: (_n, _a, cb) => cb({ error: "client tools disabled" }),
      onError: (e) => setErr(e),
      onEvent: (d) => {
        if (d.type === "session") setVoiceSessionId(d.sessionId);
        if (d.type === "lang_detected" && !langChoiceRef.current && d.lang) setDetectedLang(d.lang);
        if (d.type === "transcription_replace" && d.text) {
          if (liveUserRef.current) {
            liveUserRef.current = d.text;
            setLiveUserText(d.text);
          }
          setCaption((p) => (p?.role === "user" ? { role: "user", text: d.text } : p));
          loadConv(convId);
        }
        if (d.type === "turnComplete" || d.type === "interrupted") {
          lastRole.current = null;
          clientSpeechActiveRef.current = false;
          sessionRef.current?.resetSpeechTurn();
          loadConv(convId);
        }
        if (d.type === "action" || d.type === "conv_sync") loadConv(convId);
        if (d.type === "agent_message") {
          loadConv(convId);
          if (!voiceRef.current && d.relay !== false && d.text) {
            try {
              const first = (d.agent || "Supervisor").split(" ")[0];
              const isQ = /\?|^(kya|kaun|kab|kaise|kahan|kitna|bataiye|batao)/i.test(d.text);
              const u = new SpeechSynthesisUtterance(`${first} ji aapse ${isQ ? "pooch rahi hain" : "keh rahi hain"}: ${d.text}`);
              u.lang = /[ऀ-ॿ]/.test(d.text) ? "hi-IN" : "en-IN";
              speechSynthesis.speak(u);
            } catch {}
          }
        }
      },
    });
    // Unlock AudioContexts synchronously inside the click gesture before awaiting ensureConv()
    s.primeAudio();
    const activeOpt = LANG_OPTIONS.find((o) => o.lang === (langChoice || detectedLang)) || LANG_OPTIONS[0];
    s.setLanguage(activeOpt.bcp47, langChoice);
    sessionRef.current = s;
    liveUserRef.current = ""; liveModelRef.current = ""; clientSpeechActiveRef.current = false;
    setCaption(null); setLiveUserText(""); setLiveModelText(""); lastRole.current = null;
    setVoice(true);
    const c = await ensureConv();
    if (!c) { setVoice(false); return; }
    convId = c.id;
    msgsRef.current = c.messages || [];
    userMsgCountRef.current = msgsRef.current.filter((m) => m.role === "user").length;
    modelMsgCountRef.current = msgsRef.current.filter((m) => m.role === "myraa").length;
    const initL = langChoice || c.language || "";
    s.query = `?conv=${c.id}${initL ? `&lang=${encodeURIComponent(initL)}` : ""}`;
    await s.connect();
  };
  const endVoice = () => {
    stopVision();
    sessionRef.current?.disconnect();
    sessionRef.current = null;
    liveUserRef.current = ""; liveModelRef.current = ""; clientSpeechActiveRef.current = false;
    setVoice(false); setVState("disconnected"); setCaption(null); setLiveUserText(""); setLiveModelText(""); setVoiceSessionId(null);
    setTimeout(() => { loadConv(); loadList(); }, 600);
  };
  useEffect(() => () => sessionRef.current?.disconnect(), []);

  // audio-reactive glow
  useEffect(() => {
    if (!voice) return;
    let raf = 0; const buf = new Uint8Array(128);
    const tick = () => {
      const s = sessionRef.current; let lvl = 0;
      const an = s?.outputAnalyser && vState === "speaking" ? s.outputAnalyser : s?.inputAnalyser;
      if (an) { an.getByteFrequencyData(buf); lvl = buf.reduce((a, b) => a + b, 0) / buf.length / 255; }
      if (glowRef.current) { glowRef.current.style.transform = `scale(${1 + lvl * 0.9})`; glowRef.current.style.opacity = String(0.45 + lvl * 1.2); }
      const bars = barsRef.current?.children;
      if (bars) {
        const t = performance.now() / 1000;
        for (let i = 0; i < bars.length; i++) {
          const mid = Math.abs(i - (bars.length - 1) / 2) / (bars.length / 2);          // 0 centre → 1 edge
          const bin = buf[Math.min(buf.length - 1, 2 + Math.floor((1 - mid) * 40))] / 255;
          const idle = 0.12 + 0.06 * Math.sin(t * 2.2 + i * 0.6);
          const h = Math.max(idle, bin * (1.15 - mid * 0.55));
          (bars[i] as HTMLElement).style.transform = `scaleY(${Math.min(1, h).toFixed(3)})`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [voice, vState]);

  const captureFrame = () => {
    const v = videoRef.current; if (!v || !v.videoWidth || !sessionRef.current) return;
    const c = document.createElement("canvas"); const sc = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight));
    c.width = v.videoWidth * sc; c.height = v.videoHeight * sc; c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    sessionRef.current.sendVideoFrame(c.toDataURL("image/jpeg", 0.6).split(",")[1]);
  };
  const startVision = async (kind: "camera" | "screen") => {
    stopVision();
    try {
      const stream = kind === "camera" ? await navigator.mediaDevices.getUserMedia({ video: true }) : await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 5 } } });
      streamRef.current = stream; const v = document.createElement("video"); v.srcObject = stream; v.muted = true; await v.play().catch(() => {}); videoRef.current = v;
      stream.getVideoTracks()[0].onended = stopVision; frameTimer.current = setInterval(captureFrame, 1000); setVision(kind);
    } catch (e: any) { if (e.name !== "NotAllowedError") setErr(e.message); }
  };
  const stopVision = () => { clearInterval(frameTimer.current); streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; videoRef.current = null; setVision(null); };

  // ---------------- derived
  const personaLabel = (p?: Conv["persona"]) => {
    if (!p) return "";
    if (p.role === "merchant") return accounts?.merchants?.find((m: any) => m.id === p.accountId)?.name || "Merchant";
    if (p.role === "customer") return accounts?.customers?.find((c: any) => c.id === p.accountId)?.name || "Paytm User";
    return "Paytm Support";
  };
  const asParam = conv?.persona.role === "merchant" ? `merchant:${conv.persona.accountId}` : conv?.persona.role === "customer" ? `customer:${conv.persona.accountId}` : null;
  const msgs = conv?.messages || [];
  const refs = useMemo(() => [...new Set(msgs.map((m) => m.caseRef).filter(Boolean) as string[])], [msgs]);
  const actionsCount = msgs.filter((m) => m.role === "action").length;
  const role = conv?.persona.role || persona.role;
  const vLabel = vState === "connecting" ? "Connecting…" : vState === "speaking" ? "Myraa is speaking" : vState === "listening" ? "Listening…" : "Ready";

  // ---------------- UI
  const Sidebar = (
    <aside className="h-full w-[300px] xl:w-[320px] shrink-0 flex flex-col glass !rounded-none !border-y-0 !border-l-0">
      <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="px-7 pt-8 pb-6 flex items-center gap-2.5 select-none">
        <motion.div whileHover={{ rotate: 18, scale: 1.08 }}><MyraaMark size={40} /></motion.div>
        <div className="flex items-end gap-0.5">
          <span className="font-figtree font-black text-[38px] leading-none tracking-tight text-ink">MY</span>
          <span className="font-figtree font-light text-[28px] leading-none mb-[1px] bg-gradient-to-r from-blue-700 to-sky-500 bg-clip-text text-transparent">.raa</span>
        </div>
      </motion.div>
      <div className="px-5">
        <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} onClick={() => newChat()} className="shine btn-blue w-full h-12 rounded-full flex items-center justify-center gap-2 text-[15px] font-semibold text-white cursor-pointer">
          <Plus size={18} /> New Chat
        </motion.button>
      </div>
      <nav className="mt-6 flex-1 overflow-y-auto myraa-scroll px-3 space-y-0.5" aria-label="Chats">
        <AnimatePresence initial={false}>
          {convs.filter((c) => c.count > 0 || c.id === activeId).map((c, i) => (
            <motion.div key={c.id} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0, transition: { delay: Math.min(i, 8) * 0.03 } }} exit={{ opacity: 0, x: -12 }}
              className={`group flex items-center gap-3 px-4 py-3 rounded-2xl cursor-pointer transition-colors ${c.id === activeId ? "bg-white/75 shadow-[0_6px_24px_rgba(30,64,175,0.10)] ring-1 ring-white" : "hover:bg-white/45"}`}
              onClick={() => { setActiveId(c.id); setSidebarOpen(false); }}>
              <MessageSquare size={18} className={`shrink-0 ${c.id === activeId ? "text-blue-600" : "text-slate-500"}`} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] text-ink font-medium">{c.title}</div>
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5">{c.persona.role === "merchant" ? <Store size={10} /> : c.persona.role === "customer" ? <UserRound size={10} /> : <Sparkles size={10} />}{personaLabel(c.persona)} · {ago(c.updatedAt)}{c.hasVoice && <Volume2 size={10} />}</div>
              </div>
              <button aria-label="Delete chat" onClick={(e) => { e.stopPropagation(); if (confirm("Delete this chat?")) remove(c.id); }} className="opacity-0 group-hover:opacity-100 p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"><Trash2 size={14} /></button>
            </motion.div>
          ))}
        </AnimatePresence>
        {convs.length === 0 && <div className="px-4 py-3 text-sm text-slate-500">No chats yet</div>}
        <div className="pt-4 mt-3 border-t border-white/70 space-y-0.5">
          {[["/merchant", "Paytm for Business", Store], ["/customer", "Paytm Support", UserRound], ["/dashboard", "Supervisor console", LayoutDashboard]].map(([href, label, I]: any) => (
            <a key={href} href={href} className="flex items-center gap-3 px-4 py-2.5 rounded-2xl text-[15px] text-slate-500 hover:text-blue-700 hover:bg-white/50 transition-colors"><I size={17} />{label}</a>
          ))}
        </div>
      </nav>
      <div className="p-5 flex gap-2">
        {[[Brain, msgs.length, "Messages Myraa remembers in this chat"], [Zap, actionsCount, "Actions Myraa took in this chat"], [MessageSquare, convs.length, "Saved chats"]].map(([I, v, t]: any, i) => (
          <motion.div key={i} title={t} whileHover={{ y: -2 }} className="flex-1 h-11 rounded-full glass flex items-center justify-center gap-2.5 text-ink"><I size={16} className="text-blue-600" /><span className="text-[15px] font-medium tabular-nums">{v}</span></motion.div>
        ))}
      </div>
    </aside>
  );

  return (
    <div className="font-figtree h-screen w-full overflow-hidden flex text-ink" style={{ background: "linear-gradient(180deg, #fbfcff 0%, #f1f5fe 40%, #e3ecfd 100%)" }}>
      {/* ambient blue light (glass needs colour behind it) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute bottom-[-30%] left-[18%] w-[900px] h-[700px] rounded-full bg-[#2563eb]/55 blur-[140px] blob" />
        <div className="absolute bottom-[-10%] right-[-8%] w-[620px] h-[620px] rounded-full bg-[#38bdf8]/45 blur-[130px] blob" style={{ animationDelay: "-8s" }} />
        <div className="absolute top-[22%] left-[-12%] w-[520px] h-[520px] rounded-full bg-[#6366f1]/25 blur-[120px] blob" style={{ animationDelay: "-14s" }} />
        <div className="absolute top-[-18%] right-[18%] w-[640px] h-[420px] rounded-full bg-white/90 blur-[100px]" />
      </div>

      <div className="hidden md:flex relative z-10">{Sidebar}</div>
      <AnimatePresence>{sidebarOpen && (
        <motion.div className="md:hidden fixed inset-0 z-50 flex" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div initial={{ x: -320 }} animate={{ x: 0 }} exit={{ x: -320 }} transition={{ type: "spring", damping: 28, stiffness: 260 }} className="h-full">{Sidebar}</motion.div>
          <div className="flex-1 bg-slate-900/20 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
        </motion.div>
      )}</AnimatePresence>

      {/* main */}
      <main className="relative z-10 flex-1 min-w-0 flex flex-col">
        <header className="h-20 shrink-0 px-6 md:px-8 flex items-center gap-3">
          <button className="md:hidden p-2 rounded-xl hover:bg-white/60 cursor-pointer" onClick={() => setSidebarOpen(true)} aria-label="Open chats"><Menu size={20} /></button>
          <div className="relative">
            <button onClick={() => setMenu(menu === "mode" ? null : "mode")} className="flex items-center gap-2 text-[22px] font-medium text-ink hover:text-blue-700 transition-colors cursor-pointer">
              {voice ? "Voice" : "Chat"} <motion.span animate={{ rotate: menu === "mode" ? 180 : 0 }}><ChevronDown size={22} /></motion.span>
            </button>
            <AnimatePresence>{menu === "mode" && (
              <motion.div initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} className="absolute left-0 mt-2 w-72 rounded-3xl glass-strong p-2 z-40 text-ink">
                <button onClick={() => { setMenu(null); if (voice) endVoice(); }} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-blue-50 text-left cursor-pointer"><MessageSquare size={16} className="text-blue-600" /> Chat <span className="ml-auto text-[11px] text-slate-400">type</span></button>
                <button onClick={() => (voice ? setMenu(null) : startVoice())} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-blue-50 text-left cursor-pointer"><Mic size={16} className="text-blue-600" /> Voice call <span className="ml-auto text-[11px] text-slate-400">same memory</span></button>
                <div className="h-px bg-slate-200/70 my-2" />
                <a href="/classic" className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-blue-50 text-sm text-slate-600"><ExternalLink size={14} /> Classic voice screen</a>
              </motion.div>
            )}</AnimatePresence>
          </div>
          {conv && <span className="hidden sm:inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-full glass text-slate-700 [&>svg]:text-blue-600">{conv.persona.role === "merchant" ? <Store size={12} /> : conv.persona.role === "customer" ? <UserRound size={12} /> : <Sparkles size={12} />}Talking as {personaLabel(conv.persona)}</span>}
          <label className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-full glass text-slate-700 cursor-pointer">
            <Languages size={13} className="text-blue-600 shrink-0" />
            <select aria-label="Language" value={langChoice} onChange={(e) => selectLanguage(e.target.value)} className="bg-transparent outline-none text-[12px] font-medium text-ink cursor-pointer">
              {LANG_OPTIONS.map((o) => <option key={o.label} value={o.lang}>{o.lang === "" && detectedLang ? `Auto (${detectedLang})` : o.label}</option>)}
            </select>
          </label>
          {conv?.humanJoined && <span className="text-[12px] px-3 py-1.5 rounded-full bg-rose-50 ring-1 ring-rose-200 text-rose-700">A specialist has joined</span>}
          <div className="xl:hidden ml-auto"><Avatar size={36} /></div>
        </header>

        {/* messages */}
        <div ref={listRef} className="flex-1 overflow-y-auto myraa-scroll">
          <div className="max-w-[760px] mx-auto px-5 md:px-8 xl:pr-[300px] 2xl:pr-0 pb-36 pt-1 xl:ml-[max(2rem,calc((100%-1180px)/2))]">
            {msgs.length === 0 && !sending ? (
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="pt-1">
                <div className="inline-flex items-center gap-1.5 text-[12px] px-3 py-1 rounded-full glass text-blue-700 mb-3"><MyraaMark size={14} /> Myraa AI</div>
                <div className="text-[32px] md:text-[42px] font-bold leading-[1.08] tracking-tight text-ink">Namaste! <span className="bg-gradient-to-r from-blue-700 via-blue-500 to-sky-400 bg-clip-text text-transparent">Main Myraa hoon.</span></div>
                <div className="text-[16px] text-slate-600 mt-2 max-w-lg">Payment ki koi bhi problem — I'll check the records, register your complaint and keep you updated. Type, or tap the mic to talk.</div>
                <div className="mt-5 grid sm:grid-cols-2 gap-2.5 max-w-2xl">
                  {SUGGEST[role].map((s, i) => (
                    <motion.button key={s} initial={{ opacity: 0, y: 18, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1, transition: { delay: 0.12 + i * 0.07, type: "spring", damping: 20 } }} whileHover={{ y: -4 }} whileTap={{ scale: 0.98 }} onClick={() => send(s)}
                      className="group shine relative text-left p-4 min-h-[104px] rounded-[24px] glass cursor-pointer hover:bg-white/60 transition-colors">
                      <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-white/70 text-blue-700 ring-1 ring-white"><MyraaMark size={12} /> Myraa AI</span>
                      <div className="mt-3 pr-10 text-[14.5px] font-medium leading-snug text-ink">{s}</div>
                      <span className="absolute right-4 bottom-4 w-9 h-9 rounded-full glass flex items-center justify-center text-blue-700 group-hover:translate-x-0.5 transition-transform"><ArrowUp size={16} className="rotate-90" /></span>
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            ) : (
              <div className="space-y-5">
                <AnimatePresence initial={false}>
                  {msgs.map((m, i) => {
                    const prev = msgs[i - 1];
                    if (m.role === "action") {
                      const I = TIER_ICON[m.tier || "INFO"] || Info;
                      return <motion.div key={m.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="pl-[52px] -mt-2"><span className={`inline-flex items-center gap-2 text-[12.5px] font-medium px-3 py-1.5 rounded-full glass ${TIER_TONE[m.tier || "INFO"]}`}><I size={13} />{m.text.replace(/^[^\w₹(]+/, "")}</span></motion.div>;
                    }
                    if (m.role === "system") return <motion.div key={m.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center text-[12px] text-slate-500 italic">{m.text.slice(0, 160)}</motion.div>;
                    const mine = m.role === "user";
                    const prevSpeaker = msgs.slice(0, i).reverse().find((x) => x.role !== "action" && x.role !== "system");
                    const showAvatar = !mine && !(prevSpeaker && prevSpeaker.role === m.role);
                    const urls = m.evidenceUrls?.length ? m.evidenceUrls : m.evidenceUrl ? [m.evidenceUrl] : [];
                    const hidePlaceholderText = urls.length > 0 && /^📎 Uploaded\b/.test(m.text);
                    return (
                      <motion.div key={m.id} layout="position" initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", damping: 24, stiffness: 300 }} className={`flex items-start gap-4 ${mine ? "justify-end" : ""}`}>
                        {!mine && <div className="w-9 shrink-0 pt-1">{showAvatar && (m.role === "agent" ? <div className="w-9 h-9 rounded-full bg-rose-100 text-rose-600 ring-2 ring-white flex items-center justify-center"><UserRound size={18} /></div> : <Avatar />)}</div>}
                        {hidePlaceholderText ? (
                          <div className="flex flex-col items-end" style={mine && m.pending ? { opacity: 0.75 } : undefined}>
                            <PhotoStack urls={urls} onOpen={(index) => setGallery({ urls, index })} />
                            {m.channel === "voice" && <div className="mt-1 text-[11px] flex items-center gap-1 text-slate-400"><Mic size={11} /> via voice</div>}
                          </div>
                        ) : (
                          <div className={`max-w-[85%] md:max-w-[480px] px-6 py-4 text-[15.5px] leading-relaxed ${mine ? "rounded-[28px] rounded-br-lg text-white shadow-[0_14px_40px_rgba(37,99,235,0.35)]" : m.role === "agent" ? "rounded-[28px] rounded-tl-lg bg-rose-50/85 backdrop-blur-xl ring-1 ring-rose-200 text-ink" : "rounded-[28px] rounded-tl-lg glass-strong text-ink"}`} style={mine ? { background: USER_BUBBLE, opacity: m.pending ? 0.75 : 1 } : undefined}>
                            {m.role === "agent" && <div className="text-[11px] font-medium text-rose-600 mb-1">{m.agentName || "Supervisor"}</div>}
                            {m.role === "myraa" && showAvatar && <div className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-100 mb-2"><MyraaMark size={12} /> Myraa AI</div>}
                            {urls.length > 0 && (
                              <div className="mb-3 flex justify-center">
                                <PhotoStack urls={urls} onOpen={(index) => setGallery({ urls, index })} />
                              </div>
                            )}
                            <RichText text={m.text} onRef={(r) => asParam ? setCaseRef(r) : undefined} />
                            {m.channel === "voice" && <div className={`mt-1.5 text-[11px] flex items-center gap-1 ${mine ? "text-white/70" : "text-slate-400"}`}><Mic size={11} /> via voice</div>}
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
                {sending && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-4">
                    <div className="w-9 pt-1"><Avatar /></div>
                    <div className="rounded-[28px] rounded-tl-lg glass-strong px-6 py-5 flex gap-1.5">{[0, 1, 2].map((d) => <span key={d} className="w-2 h-2 rounded-full bg-gradient-to-br from-blue-600 to-sky-400" style={{ animation: `myraa-dot 1.2s ${d * 0.15}s infinite` }} />)}</div>
                  </motion.div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* composer */}
        <div className="absolute bottom-0 inset-x-0 pb-6 px-4 md:px-8 pointer-events-none">
          <div className="max-w-[810px] mx-auto xl:mr-[max(300px,calc((100%-810px)/2))] 2xl:mx-auto pointer-events-auto">
            {err && <div className="mb-2 text-sm text-rose-700 bg-rose-50/90 backdrop-blur ring-1 ring-rose-200 rounded-2xl px-3 py-2 flex justify-between">{err}<button onClick={() => setErr("")} className="cursor-pointer"><X size={14} /></button></div>}
            <motion.div layout className="rounded-[34px] glass-strong p-1.5">
              <div className="rounded-[28px] bg-white/70 ring-1 ring-white shadow-inner">
              <AnimatePresence>
                {staged.length > 0 && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="px-6 pt-4 pb-2 flex items-start">
                    <div className="relative inline-flex">
                      <PhotoStack compact urls={staged.map((s) => s.preview)} onOpen={(index) => setGallery({ urls: staged.map((s) => s.preview), index })} />
                      <button type="button" aria-label="Remove attached photos" onClick={() => setStaged([])} className="absolute -top-2 -right-2 z-20 w-6 h-6 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center shadow-md cursor-pointer">
                        <X size={12} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <textarea ref={taRef} value={text} onChange={(e) => { setText(e.target.value); e.target.style.height = "auto"; e.target.style.height = Math.min(160, e.target.scrollHeight) + "px"; }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                rows={2} placeholder="Ask anything..." aria-label="Message Myraa"
                className="w-full resize-none bg-transparent outline-none px-6 pt-4 text-[16px] text-ink placeholder:text-slate-400" />
              <div className="flex items-center gap-2 px-4 pb-3">
                <button aria-label="Attach payment screenshot" disabled={uploading || sending} onClick={() => fileRef.current?.click()} className="w-11 h-11 rounded-full flex items-center justify-center text-blue-700 bg-blue-50 hover:bg-blue-100 ring-1 ring-blue-100 cursor-pointer disabled:opacity-50 transition-colors">{uploading ? <Loader2 size={20} className="animate-spin" /> : <Plus size={22} />}</button>
                <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { stageFiles(e.target.files); e.target.value = ""; }} />
                <span className="text-[12px] text-slate-400 hidden sm:inline">Attach a payment screenshot</span>
                <div className="ml-auto flex items-center gap-2">
                  <motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }} aria-label="Start voice call" onClick={startVoice} className="relative w-11 h-11 rounded-full flex items-center justify-center text-blue-700 bg-blue-50 hover:bg-blue-100 ring-1 ring-blue-100 cursor-pointer"><span className="absolute inset-0 rounded-full ring-2 ring-blue-400/40 ring-pulse" /><Mic size={20} /></motion.button>
                  <motion.button whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.9 }} aria-label="Send" disabled={(!text.trim() && staged.length === 0) || sending || uploading} onClick={() => send()} className="w-12 h-12 rounded-full btn-blue text-white flex items-center justify-center disabled:opacity-40 disabled:shadow-none cursor-pointer">{sending ? <Loader2 size={18} className="animate-spin" /> : <ArrowUp size={20} />}</motion.button>
                </div>
              </div>
              </div>
            </motion.div>
          </div>
        </div>
      </main>

      {/* right: portrait + tool rail */}
      <section className="hidden xl:block absolute right-0 top-0 w-[320px] h-full z-10 pointer-events-none">
        <div className="pt-10 flex flex-col items-center pointer-events-auto">
          <div className="relative w-[230px] h-[260px] myraa-float">
            <div className="absolute inset-[-30px] rounded-full bg-[radial-gradient(circle,rgba(147,197,253,0.75),rgba(191,219,254,0.35)_45%,rgba(255,255,255,0)_70%)] myraa-breathe" />
            {!voice && <div className="absolute inset-0 [mask-image:radial-gradient(ellipse_70%_75%_at_50%_45%,#000_60%,transparent_100%)]"><MyraaPortrait characterState={sending ? "thinking" : "idle"} /></div>}
          </div>
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-center mt-1">
            <div className="text-[30px] font-semibold text-ink tracking-wide">Myraa</div>
            <div className="text-[16px] text-slate-500">Paytm AI Assistant</div>
            <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] px-3 py-1 rounded-full glass text-emerald-700"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Online · Any Language</div>
          </motion.div>
        </div>
        <div className="absolute right-8 top-[46%] pointer-events-auto">
          <div className="w-[74px] py-5 rounded-[40px] glass flex flex-col items-center gap-4 text-blue-700">
            {[["wand", Wand2, "Suggestions"], ["brain", Brain, "What Myraa remembers"]].map(([k, I, t]: any) => (
              <motion.button key={k} whileHover={{ scale: 1.12, rotate: k === "wand" ? -8 : 0 }} whileTap={{ scale: 0.9 }} title={t} aria-label={t} onClick={() => setMenu(menu === k ? null : k)} className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${menu === k ? "bg-white shadow-[0_6px_18px_rgba(37,99,235,0.25)]" : "hover:bg-white/60"}`}><I size={24} strokeWidth={1.6} /></motion.button>
            ))}
            <div className="w-9 h-px bg-blue-200" />
            <motion.button whileHover={{ rotate: 60 }} whileTap={{ scale: 0.9 }} title="Settings" aria-label="Settings" onClick={() => setMenu(menu === "settings" ? null : "settings")} className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${menu === "settings" ? "bg-white shadow-[0_6px_18px_rgba(37,99,235,0.25)]" : "hover:bg-white/60"}`}><Settings size={24} strokeWidth={1.6} /></motion.button>
          </div>
          <AnimatePresence>
            {menu && menu !== "mode" && menu !== "help" && (
              <motion.div initial={{ opacity: 0, x: 10, scale: 0.97 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: 10 }} className="absolute right-[92px] top-1/2 -translate-y-1/2 w-80 rounded-[28px] glass-strong p-5 text-[14px] text-ink">
                <button onClick={() => setMenu(null)} className="absolute top-3 right-3 p-1 rounded-lg hover:bg-blue-50 text-slate-500 cursor-pointer" aria-label="Close"><X size={14} /></button>
                {menu === "wand" && <>
                  <div className="font-semibold mb-3 flex items-center gap-2"><Wand2 size={16} /> Try asking</div>
                  <div className="space-y-2">{SUGGEST[role].map((s) => <button key={s} onClick={() => send(s)} className="w-full text-left px-3 py-2.5 rounded-2xl bg-white/70 hover:bg-blue-50 ring-1 ring-white text-[13px] text-slate-700 cursor-pointer transition-colors">{s}</button>)}</div>
                </>}
                {menu === "brain" && <>
                  <div className="font-semibold mb-1 flex items-center gap-2"><Brain size={16} /> What Myraa remembers</div>
                  <p className="text-[12px] text-slate-500 mb-3">Chat and voice share one memory. She recalls this conversation (and your recent chats) when you follow up.</p>
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    <div className="rounded-2xl bg-white/70 ring-1 ring-white p-3"><div className="text-[22px] font-semibold text-blue-700">{msgs.filter((m) => m.channel === "chat" && m.role !== "action").length}</div><div className="text-[11px] text-slate-500">chat messages</div></div>
                    <div className="rounded-2xl bg-white/70 ring-1 ring-white p-3"><div className="text-[22px] font-semibold text-blue-700">{msgs.filter((m) => m.channel === "voice" && m.role !== "action").length}</div><div className="text-[11px] text-slate-500">voice lines</div></div>
                  </div>
                  {refs.length > 0 && <div className="mb-3"><div className="text-[11px] text-slate-500 mb-1">Complaint references</div><div className="flex flex-wrap gap-1.5">{refs.map((r) => <button key={r} onClick={() => asParam && setCaseRef(r)} className="font-mono text-[12px] px-2 py-1 rounded-full bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer">{r}</button>)}</div></div>}
                  <div className="text-[11px] text-slate-500 mb-1">Recent topics</div>
                  <ul className="space-y-1 text-[12.5px] text-slate-700">{msgs.filter((m) => m.role === "user").slice(-3).map((m) => <li key={m.id} className="truncate">“{m.text}”</li>)}{!msgs.some((m) => m.role === "user") && <li className="text-slate-400">Nothing yet</li>}</ul>
                </>}
                {menu === "settings" && <>
                  <div className="font-semibold mb-1 flex items-center gap-2"><Settings size={16} /> New chats talk as</div>
                  <p className="text-[12px] text-slate-500 mb-3">Demo accounts (synthetic data). Myraa uses the signed-in account's records.</p>
                  <select value={`${persona.role}:${persona.accountId || ""}`} onChange={(e) => { const [r, a] = e.target.value.split(":"); setPersona({ role: r as any, accountId: a || undefined }); }} className="w-full bg-white/80 rounded-2xl px-3 py-2.5 outline-none ring-1 ring-blue-100 focus:ring-blue-400 text-ink">
                    <option value="general:">Paytm Support (General)</option>
                    <optgroup label="Merchants">{(accounts?.merchants || []).map((m: any) => <option key={m.id} value={`merchant:${m.id}`}>{m.name} — {m.owner}</option>)}</optgroup>
                    <optgroup label="Customers">{(accounts?.customers || []).map((c: any) => <option key={c.id} value={`customer:${c.id}`}>{c.name}</option>)}</optgroup>
                  </select>
                  <button onClick={() => { setMenu(null); newChat(); }} className="shine mt-3 w-full h-10 rounded-full btn-blue text-white font-semibold cursor-pointer">Start a new chat as this account</button>
                </>}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* help */}
      <motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }} onClick={() => setMenu(menu === "help" ? null : "help")} aria-label="Help" className="fixed bottom-6 right-6 z-20 w-16 h-16 rounded-full btn-blue text-white flex items-center justify-center cursor-pointer"><HelpCircle size={22} /></motion.button>
      <AnimatePresence>{menu === "help" && (
        <motion.div initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }} className="fixed bottom-24 right-6 z-30 w-[360px] rounded-[28px] glass-strong p-5 text-[14px] text-slate-700">
          <div className="font-semibold text-[16px] mb-2 text-ink flex items-center gap-2"><MyraaMark size={20} /> How Myraa helps</div>
          <ul className="space-y-2 text-[13px] list-disc pl-5">
            <li>Type or tap <Mic size={12} className="inline" /> to talk — both are saved in the <b>same chat</b>, so she remembers either way.</li>
            <li>She checks real (demo) records, registers <b>your own complaint</b> with a reference, and updates you only on verified changes.</li>
            <li>Attach a payment screenshot with <b>+</b>. She reads it, but never treats it as proof.</li>
            <li>She never moves money and never asks for OTP / UPI PIN.</li>
          </ul>
          <div className="mt-3 text-[11px] text-slate-400">All data here is synthetic DEMO DATA; the bank is simulated.</div>
        </motion.div>
      )}</AnimatePresence>

      {/* ============ VOICE MODE: full-body Myraa ============ */}
      <AnimatePresence>
        {voice && (
          <motion.div className="fixed inset-0 z-[60] overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.35 } }}
            style={{ background: "linear-gradient(180deg, #fbfcff 0%, #e6efff 26%, #93c5fd 55%, #3b82f6 78%, #1d4ed8 100%)" }}>
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              <div className="absolute top-[-12%] left-[20%] w-[760px] h-[460px] rounded-full bg-white/80 blur-[110px]" />
              <div className="absolute bottom-[-20%] left-[5%] w-[700px] h-[640px] rounded-full bg-[#1d4ed8]/60 blur-[140px] blob" />
              <div className="absolute bottom-[0%] right-[18%] w-[560px] h-[560px] rounded-full bg-[#22d3ee]/35 blur-[130px] blob" style={{ animationDelay: "-9s" }} />
            </div>

            {/* top bar */}
            <div className="absolute top-0 inset-x-0 h-20 px-6 md:px-10 flex items-center justify-between z-20">
              <div className="flex items-center gap-2 select-none"><MyraaMark size={32} /><span className="font-black text-[26px] leading-none text-ink">MY</span><span className="font-light text-[20px] leading-none -ml-1.5 bg-gradient-to-r from-blue-700 to-sky-500 bg-clip-text text-transparent">.raa</span></div>
              <div className="flex items-center gap-2 text-[13px] px-4 py-2 rounded-full glass text-ink">
                <span className={`w-2 h-2 rounded-full ${vState === "speaking" ? "bg-blue-600" : vState === "listening" ? "bg-emerald-500 animate-pulse" : "bg-amber-400 animate-pulse"}`} />{vLabel}
                <span className="text-slate-500 max-w-[200px] truncate">· {conv?.title || "New chat"}</span>
              </div>
              <div className="flex items-center gap-2">
                <label className="hidden sm:inline-flex items-center gap-1.5 text-[12.5px] px-3 py-1.5 rounded-full glass text-ink cursor-pointer">
                  <Languages size={13} className="text-blue-600 shrink-0" />
                  <select aria-label="Voice language" value={langChoice} onChange={(e) => selectLanguage(e.target.value)} className="bg-transparent outline-none text-[12.5px] font-medium text-ink cursor-pointer">
                    {LANG_OPTIONS.map((o) => <option key={o.label} value={o.lang}>{o.lang === "" && detectedLang ? `Auto (${detectedLang})` : o.label}</option>)}
                  </select>
                </label>
                <button onClick={endVoice} className="text-[13px] px-4 py-2 rounded-full glass text-ink hover:bg-white/70 cursor-pointer flex items-center gap-2"><Keyboard size={14} className="text-blue-600" /> Back to chat</button>
              </div>
            </div>

            {/* full body */}
            <motion.div className="absolute inset-0 flex items-end justify-center lg:pr-[380px]" initial={{ y: 90, scale: 0.92, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 22, stiffness: 120, delay: 0.1 }}>
              <div ref={glowRef} className="absolute left-1/2 lg:left-[calc(50%-190px)] top-[42%] -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.75),rgba(191,219,254,0.35)_40%,rgba(255,255,255,0)_68%)] transition-[transform,opacity] duration-100" />
              <div className="relative w-full h-full max-w-[900px]">
                <MyraaCoreVisualizer session={sessionRef.current} state={vState} themeColor="celestial" activeEmotion={emotion} characterState={charState} stage={{ position: [0, 0.42, 3.7], fov: 30, target: [0, 0.4, 0] }} />
              </div>
            </motion.div>

            {/* caption */}
            <div className="absolute bottom-[226px] inset-x-0 lg:pr-[380px] flex justify-center px-6 z-20 pointer-events-none">
              <AnimatePresence mode="wait">
                {caption && (
                  <motion.div key={caption.role + caption.text.slice(0, 12)} initial={{ opacity: 0, y: 10, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0 }} className={`max-w-xl text-center leading-snug px-5 py-2.5 rounded-3xl glass-blue ${caption.role === "user" ? "text-white/95 italic text-[15px]" : "text-white text-[16px] md:text-[18px] font-medium"}`}>
                    {(() => { const lim = caption.role === "user" ? 150 : 200; const t = caption.text.trim(); const cut = t.length > lim ? "…" + t.slice(t.indexOf(" ", t.length - lim) + 1) : t; return caption.role === "user" ? <>“{cut}”<span className="inline-block w-1.5 h-4 ml-1 align-middle bg-white/80 animate-pulse rounded-sm" /></> : cut; })()}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* controls */}
            {/* audio-reactive waveform */}
            <div className="absolute bottom-[168px] inset-x-0 lg:pr-[380px] flex justify-center z-20 pointer-events-none">
              <div ref={barsRef} className="flex items-center gap-[5px] h-12">
                {Array.from({ length: 33 }).map((_, i) => (
                  <span key={i} className={`block rounded-full bg-white origin-center transition-transform duration-75 ${i === 16 ? "w-[3px] h-12 opacity-100" : "w-[3px] h-10 opacity-80"}`} style={{ transform: "scaleY(0.15)" }} />
                ))}
              </div>
            </div>

            <div className="absolute bottom-14 inset-x-0 lg:pr-[380px] flex items-center justify-center gap-8 z-20">
              <motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }} onClick={() => (vision === "camera" ? stopVision() : startVision("camera"))} aria-label="Show camera" className={`w-14 h-14 rounded-full flex items-center justify-center cursor-pointer ${vision === "camera" ? "bg-white text-blue-700 shadow-xl" : "glass-blue text-white"}`}><Camera size={20} /></motion.button>
              <div className="relative">
                <span className="absolute inset-0 rounded-full bg-white/40 ring-pulse" />
                <span className="absolute inset-0 rounded-full bg-white/30 ring-pulse" style={{ animationDelay: "1.2s" }} />
                <span className="absolute -inset-3 rounded-full ring-1 ring-white/50" />
                <span className="absolute -inset-6 rounded-full ring-1 ring-white/25" />
                <motion.button whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.92 }} onClick={vState === "disconnected" ? startVoice : endVoice} aria-label={vState === "disconnected" ? "Reconnect call" : "End call"}
                  className="relative w-[96px] h-[96px] rounded-full flex items-center justify-center text-white cursor-pointer shadow-[0_18px_50px_rgba(29,78,216,0.55)]"
                  style={{ background: vState === "disconnected" ? "radial-gradient(circle at 35% 30%, #fca5a5 0%, #ef4444 45%, #b91c1c 85%)" : "radial-gradient(circle at 35% 30%, #93c5fd 0%, #3b82f6 35%, #1d4ed8 75%, #1e3a8a 100%)" }}>
                  {vState === "connecting" ? <Loader2 className="animate-spin" size={30} /> : vState === "speaking" ? <Volume2 size={32} /> : <Mic size={32} />}
                </motion.button>
              </div>
              <motion.button whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }} onClick={() => (vision === "screen" ? stopVision() : startVision("screen"))} aria-label="Share screen" className={`w-14 h-14 rounded-full flex items-center justify-center cursor-pointer ${vision === "screen" ? "bg-white text-blue-700 shadow-xl" : "glass-blue text-white"}`}><Monitor size={20} /></motion.button>
            </div>
            <div className="absolute bottom-3 inset-x-0 lg:pr-[380px] flex justify-center z-20">
              <motion.button whileHover={{ y: -2 }} onClick={endVoice} className="text-[13px] px-5 py-1.5 rounded-full glass-blue text-white cursor-pointer flex items-center gap-1.5"><PhoneOff size={13} /> Tap to finish up</motion.button>
            </div>

            {/* transcript (shared memory) */}
            <motion.aside initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="hidden lg:flex absolute right-6 top-24 bottom-6 w-[360px] flex-col rounded-[32px] glass-strong z-20 text-ink">
              <div className="px-5 pt-5 pb-3 border-b border-blue-100/70"><div className="font-semibold flex items-center gap-2"><MyraaMark size={18} /> Conversation</div><div className="text-[12px] text-slate-500">Same memory as your chat — earlier messages included</div></div>
              <div ref={voiceListRef} className="flex-1 overflow-y-auto myraa-scroll px-4 py-3 space-y-2.5">
                {msgs.slice(-30).map((m) => m.role === "action"
                  ? <div key={m.id} className={`text-[11.5px] flex items-center gap-1.5 ${TIER_TONE[m.tier || "INFO"]}`}>{(() => { const I = TIER_ICON[m.tier || "INFO"] || Info; return <I size={12} />; })()}{m.text.replace(/^[^\w₹(]+/, "")}</div>
                  : <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : ""}`}><div className={`max-w-[88%] px-3.5 py-2 rounded-2xl text-[13.5px] leading-snug ${m.role === "user" ? "text-white rounded-br-md" : m.role === "agent" ? "bg-rose-50 ring-1 ring-rose-200" : m.role === "system" ? "text-slate-400 italic text-[12px]" : "bg-white/80 ring-1 ring-white rounded-tl-md"}`} style={m.role === "user" ? { background: USER_BUBBLE } : undefined}>{m.role === "agent" && <div className="text-[10px] font-semibold text-rose-600 mb-0.5">{m.agentName || "Supervisor"}</div>}<RichText text={m.text} onRef={(r) => asParam && setCaseRef(r)} />{m.channel === "chat" && m.role !== "system" && <div className={`text-[10px] mt-0.5 ${m.role === "user" ? "text-white/60" : "text-slate-400"}`}>typed</div>}</div></div>)}
                {liveUserText.trim() && (
                  <div className="flex justify-end">
                    <div className="max-w-[88%] px-3.5 py-2 rounded-2xl text-[13.5px] leading-snug text-white rounded-br-md" style={{ background: USER_BUBBLE }}>
                      {liveUserText.trim()}
                      <span className="inline-block w-1.5 h-3.5 ml-1 align-middle animate-pulse rounded-sm bg-white/85" />
                    </div>
                  </div>
                )}
                {liveModelText.trim() && (
                  <div className="flex">
                    <div className="max-w-[88%] px-3.5 py-2 rounded-2xl text-[13.5px] leading-snug bg-white/80 ring-1 ring-white rounded-tl-md">
                      {liveModelText.trim()}
                      <span className="inline-block w-1.5 h-3.5 ml-1 align-middle animate-pulse rounded-sm bg-blue-500/75" />
                    </div>
                  </div>
                )}
              </div>
              {staged.length > 0 && (
                <div className="px-4 py-2.5 border-t border-blue-100/70 flex items-center">
                  <div className="relative inline-flex">
                    <PhotoStack compact urls={staged.map((s) => s.preview)} onOpen={(index) => setGallery({ urls: staged.map((s) => s.preview), index })} />
                    <button type="button" aria-label="Remove attached photos" onClick={() => setStaged([])} className="absolute -top-2 -right-2 z-20 w-5 h-5 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white flex items-center justify-center shadow cursor-pointer">
                      <X size={11} />
                    </button>
                  </div>
                </div>
              )}
              <form onSubmit={async (e) => {
                e.preventDefault();
                const vt = voiceText.trim();
                const photos = staged;
                if ((!vt && photos.length === 0) || uploading) return;
                setVoiceText("");
                if (photos.length) {
                  setStaged([]);
                  const c = await ensureConv();
                  if (c) {
                    setUploading(true);
                    try { await uploadStaged(c, photos, false, voiceSessionId || undefined); }
                    catch (err: any) { setErr(err?.message || "Upload failed"); }
                    finally { setUploading(false); loadConv(c.id); }
                  }
                }
                if (vt && sessionRef.current) sessionRef.current.sendText(vt);
              }} className="p-3 flex gap-2 border-t border-blue-100/70">
                <input value={voiceText} onChange={(e) => setVoiceText(e.target.value)} placeholder="Ask anything…" className="flex-1 bg-white/80 rounded-full px-4 py-2 text-[13px] text-ink outline-none ring-1 ring-blue-100 focus:ring-blue-400 placeholder:text-slate-400" />
                <button aria-label="Send" disabled={(!voiceText.trim() && staged.length === 0) || uploading} className="w-9 h-9 rounded-full flex items-center justify-center text-white btn-blue disabled:opacity-40 cursor-pointer">{uploading ? <Loader2 size={15} className="animate-spin" /> : <ArrowUp size={16} />}</button>
                <button type="button" aria-label="Attach screenshot" disabled={uploading} onClick={() => fileRef.current?.click()} className="w-9 h-9 rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-100 flex items-center justify-center cursor-pointer disabled:opacity-40"><Plus size={16} /></button>
              </form>
            </motion.aside>

            {vision && <div className="absolute left-6 bottom-28 w-56 rounded-2xl overflow-hidden glass z-20"><div className="text-[10px] px-2 py-1 text-slate-700">Myraa can see your {vision}</div><video autoPlay muted playsInline className="w-full aspect-video object-cover" ref={(el) => { if (el && streamRef.current && el.srcObject !== streamRef.current) { el.srcObject = streamRef.current; el.play().catch(() => {}); } }} /></div>}
            {err && <div className="absolute top-24 left-1/2 -translate-x-1/2 z-30 text-sm bg-rose-50 text-rose-700 ring-1 ring-rose-200 rounded-2xl px-3 py-2">{err}</div>}
          </motion.div>
        )}
      </AnimatePresence>

      {caseRef && asParam && <CaseDetail refId={caseRef} as={asParam} onClose={() => setCaseRef(null)} />}

      <AnimatePresence>
        {gallery && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setGallery(null)} className="fixed inset-0 z-[80] bg-[#0b1530]/75 backdrop-blur-xl flex flex-col items-center justify-center p-6">
            <button aria-label="Close preview" onClick={() => setGallery(null)} className="absolute top-6 right-6 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"><X size={18} /></button>
            <img src={gallery.urls[gallery.index]} alt="Screenshot preview" onClick={(e) => e.stopPropagation()} className="max-h-[75vh] max-w-[90vw] rounded-2xl shadow-2xl object-contain" />
            {gallery.urls.length > 1 && (
              <div onClick={(e) => e.stopPropagation()} className="mt-4 flex items-center gap-2 overflow-x-auto max-w-[90vw] py-1">
                {gallery.urls.map((u, i) => (
                  <button key={i} onClick={() => setGallery({ ...gallery, index: i })} className={`w-14 h-14 rounded-xl overflow-hidden shrink-0 ring-2 cursor-pointer ${i === gallery.index ? "ring-white" : "ring-white/20 opacity-60 hover:opacity-100"}`}>
                    <img src={u} alt={`Thumb ${i + 1}`} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
