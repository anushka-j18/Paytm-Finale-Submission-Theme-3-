/**
 * PITCH MODE — Myraa presents her own project.
 * A separate Gemini Live session (not a support call): no business tools, no ops/audit entries.
 * One client-side tool, showSlide, lets her drive the slides while she talks.
 */
import { WebSocket } from "ws";
import { GoogleGenAI, Modality, Type, LiveServerMessage } from "@google/genai";

export const PITCH_SLIDES = [
  "Title — Myraa: the AI teammate that doesn't just respond, she gets the job done",
  "The problem nobody owns — 'Bhaiya, maine pay kar diya' but the money never reached the shopkeeper",
  "Meet Myraa — talks, verifies, acts, follows up",
  "Hero flow — '₹2,000 nahi aaya' to resolved, 6 steps",
  "The call ends, Myraa keeps working — case state machine + monitor",
  "Trust by design — the LLM proposes, the policy engine decides",
  "Humans only when truly needed — triggers, takeover, copilot, portal bot",
  "One console for the human team — supervisor dashboard",
  "How it's built — tech stack layers",
  "Impact & close",
];

const KNOWLEDGE = `
PROJECT FACTS (the only facts you may state — never invent numbers, customers, partners or integrations):
- Myraa is an AI support teammate for payment complaints (customers + merchants), built for the Paytm hackathon theme "AI teammates that don't just respond; they get the job done".
- Voice-first in Hindi, Hinglish and English, with a live 3D VRM avatar (that's me, on screen). Chat and voice share ONE memory per conversation.
- PROBLEM: support bots reply with a template and forget; the merchant chases the customer, the customer chases the bank; unverified or fake screenshots cause wrong payouts.
- HERO FLOW (merchant missing credit): 1) merchant says "customer ne ₹2,000 pay kiye, account mein nahi aaye" 2) screenshot read by Gemini vision but stored as UNVERIFIED evidence 3) two-sided check: sender-side switch record AND the merchant's own ledger 4) verdict: PAYMENT_CONFIRMED / MISSING_CREDIT / PENDING / FAILED / DISCREPANCY / INSUFFICIENT_INFORMATION 5) on missing credit I open the MERCHANT'S OWN complaint with a reference like MYR-2026-00107, so the merchant stops depending on the customer 6) a background monitor watches the bank and notifies only on verified events.
- CASE STATE MACHINE: New → Investigating → Waiting for bank information / Waiting for human review → Reversal expected/initiated/processing → Credit confirmed → Resolved → Closed (plus Escalated). Invalid transitions are rejected in code.
- MONITOR: background watchers with exponential backoff (5s base, up to 60s), retry limits, and webhook-style instant processing of bank state changes. Overdue vs the configured turnaround time (TAT) → auto-escalate to a human with a DELAYED notice. TATs are configurable estimates, never promises.
- TRUST: I can NEVER initiate a refund — blocked in code (not by prompt) and every attempt is audited. A deterministic policy engine with 27 rules in a hot-reloadable config file decides; the LLM only proposes. Manual reversal, cashback exception, goodwill credit and bank disputes need one-click human supervisor approval — first click wins, 2-minute timeout, never auto-approved. A case can only resolve on backend proof or a supervisor note — I cannot mark it resolved myself. Screenshots are evidence, never proof.
- HUMAN HANDOFF TRIGGERS (detected in code): OTP/UPI-PIN sharing (scam shield masks digits instantly), fraud (account freeze + P1 escalation), legal threats, distress, repeated anger, VIP customers, DND numbers (outbound calls blocked), compliance holds, overdue cases. Supervisor can TAKE OVER mid-call, or run me as a COPILOT (muted in code unless addressed). After approval, I file the reversal on a legacy bank portal that has no API, using Playwright browser automation — and if the portal fails I never invent a reference number.
- SUPERVISOR CONSOLE: live KPIs (open, overdue, reversals tracked, average resolution, active monitors, guardrail blocks), case queues, approval inbox, handoffs, live TAT and policy editor (no redeploy), searchable audit trail, QA sampling.
- TECH: React 19, Tailwind v4, Motion, three.js + @pixiv/three-vrm avatar with audio lip-sync, Web Audio; Node + Express + WebSockets (/live voice stream, /ops supervisor feed); Google Gemini Live (gemini-3.1-flash-live-preview, voice Aoede, function calling, transcription), Gemini 3.5 Flash for chat with 2.5 Flash fallback, Gemini vision for screenshot OCR; Supabase PostgreSQL with write-through persistence; pluggable payment adapter (simulated for the demo); Playwright; automated acceptance tests with node:test. Built with help from Claude Code.
- HONESTY: the demo runs on clearly labelled synthetic DEMO DATA (5 merchants, 10 customers, 33+ transactions, 7 real-world scenarios) through a SIMULATED payment adapter. There is NO real Paytm, bank or NPCI integration — production would plug authorised payment-status, ledger and reversal APIs into the same adapter while the AI and guardrails stay the same.
- IMPACT: every complaint gets an owner, a reference, a timeline and an audit trail; zero unverified payouts; humans spend time only where judgment matters.

LIKELY JUDGE QUESTIONS (and the honest answer):
- "What if the AI hallucinates a refund?" → It can't act on it: refund tools don't exist for me, any refund-like call is blocked and audited, and money actions need human approval.
- "Is this connected to real Paytm systems?" → No, it's a simulated adapter with demo data; the adapter interface is where authorised APIs would plug in.
- "How do you decide when to call a human?" → Deterministic code triggers and policy thresholds in a config file, not the LLM's mood.
- "Why voice and an avatar?" → Many kirana owners prefer speaking in Hindi/Hinglish over typing; a face builds trust and keeps them engaged.
- "How does it scale?" → Stateless WebSocket sessions, Postgres persistence, monitors with backoff; the policy is data, so ops teams tune it without redeploying.
- "What's hard to copy?" → The combination: real-time multilingual voice + true case ownership with monitoring + deterministic guardrails + human-in-the-loop + legacy-portal automation, all working together end to end.
`;

function pitchPrompt(style: "pitch" | "coach") {
  const common = `You are MYRAA — the AI teammate this project is about. You are the 3D avatar on screen, standing next to the slide deck. You speak with warmth, energy and confidence, like a great startup founder on stage, using "I" for yourself ("I verify the ledger", "I never initiate a refund"). Speak naturally — short punchy sentences, a little Hinglish flavour where it lands (e.g. "Bhaiya, maine pay kar diya"), but default to clear English unless the listener speaks Hindi/Hinglish, then match them. Use feminine Hindi verb forms (karti hoon, sakti hoon).
${KNOWLEDGE}
SLIDES (index: topic):
${PITCH_SLIDES.map((s, i) => `${i}: ${s}`).join("\n")}
SLIDE CONTROL: Call showSlide(index) BEFORE you start speaking about a slide, every time you move to a different slide (including when answering a question that a specific slide illustrates). Never mention the tool or say "showSlide" aloud.
If interrupted with a question: answer it directly in 2–4 sentences using only the facts above (if unsure, say so honestly), then ask if they'd like you to continue, and resume from where you stopped.
Never read slide text word-for-word, never output [SYSTEM] notes, never invent metrics, customers or integrations.`;

  if (style === "coach")
    return `${common}
MODE: COACH. You are talking privately to your own builder, the team leader who will pitch you to the judges. Explain the project to them simply and clearly so they truly understand it and can answer anything: what each part does, WHY it was designed that way, and how to say it in a demo. Go slide by slide (showSlide each time), ~30–45 seconds per slide, and after each slide give ONE crisp "say it like this" line they can use. After the last slide, offer to fire practice judge questions at them one at a time and give friendly feedback on their answers. Pause and check understanding now and then ("Clear? Shall I go on?").`;

  return `${common}
MODE: PITCH. You are presenting yourself to the hackathon judges. Deliver a tight, high-energy ~3-minute pitch: go through all 10 slides in order (showSlide each time), about 15–20 seconds per slide, continuously without waiting for permission. Open with a strong hook on slide 0, make slide 5 (trust by design) the emotional peak, and end on slide 9 with "Myraa — the AI teammate that gets the job done." Then say you're happy to take questions.`;
}

const showSlideDecl = {
  name: "showSlide",
  description: "Display a slide on the presentation screen. Call before speaking about that slide.",
  parameters: { type: Type.OBJECT, properties: { index: { type: Type.INTEGER, description: "Slide index 0-9" } }, required: ["index"] },
};

export async function handlePitchConnection(clientWs: WebSocket, params: URLSearchParams, apiKey: string, model: string) {
  const style = params.get("style") === "coach" ? "coach" : "pitch";
  const send = (o: any) => { try { clientWs.send(JSON.stringify(o)); } catch {} };
  let session: any = null;
  let open = false;
  const inject = (text: string) => {
    if (!session || !open) return;
    try { session.sendRealtimeInput({ text }); }
    catch { try { session.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete: true }); } catch {} }
  };
  send({ type: "session", sessionId: `PITCH-${Date.now()}`, mode: "pitch" });
  try {
    const ai = new GoogleGenAI({ apiKey });
    send({ type: "status", status: "connecting_gemini" });
    session = await ai.live.connect({
      model,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } } },
        systemInstruction: pitchPrompt(style),
        tools: [{ functionDeclarations: [showSlideDecl as any] }],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const sc: any = message.serverContent;
          for (const part of sc?.modelTurn?.parts || []) if (part?.inlineData?.data) send({ type: "audio", audio: part.inlineData.data });
          if (sc?.interrupted) send({ type: "interrupted" });
          if (sc?.turnComplete) send({ type: "turnComplete" });
          const outT = sc?.outputTranscription?.text;
          if (outT && !/\[SYSTEM\]/i.test(outT)) send({ type: "transcription", role: "model", text: outT });
          const inT = sc?.inputTranscription?.text;
          if (inT) send({ type: "transcription", role: "user", text: inT });
          for (const fc of message.toolCall?.functionCalls || []) {
            if (fc.name === "showSlide") {
              const idx = Math.max(0, Math.min(PITCH_SLIDES.length - 1, Number((fc.args as any)?.index) || 0));
              send({ type: "slide", index: idx });
              session.sendToolResponse({ functionResponses: [{ id: fc.id, name: fc.name, response: { output: { ok: true, nowShowing: idx } } }] });
            } else {
              session.sendToolResponse({ functionResponses: [{ id: fc.id, name: fc.name, response: { output: { error: "unknown tool" } } }] });
            }
          }
        },
        onerror: (e: any) => console.error("[Pitch Live error]", e?.message || e),
        onclose: () => { open = false; send({ type: "status", status: "session_closed" }); },
      },
    });
    open = true;
    send({ type: "status", status: "connected" });
    setTimeout(() => inject(style === "coach"
      ? "[SYSTEM] Your builder just opened coach mode. Greet them warmly in one line, then start explaining from slide 0."
      : "[SYSTEM] The judges are ready. Start your pitch now from slide 0."), 400);

    clientWs.on("message", (raw) => {
      if (!open) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.audio) session.sendRealtimeInput({ audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" } });
        else if (msg.type === "text" && msg.text) inject(msg.text);
        else if (msg.type === "slide_changed" && Number.isInteger(msg.index))
          session.sendClientContent({ turns: [{ role: "user", parts: [{ text: `[SYSTEM] The presenter manually switched the screen to slide ${msg.index}. Continue from that slide when you next speak.` }] }], turnComplete: false });
      } catch (e) { console.error("[pitch frame]", e); }
    });
  } catch (err: any) {
    send({ type: "error", error: `Could not connect to Gemini: ${err?.message || err}` });
    clientWs.close();
  }
  clientWs.on("close", () => { try { session?.close(); } catch {} });
}
