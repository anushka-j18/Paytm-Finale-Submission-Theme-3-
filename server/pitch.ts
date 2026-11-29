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
- FRAUD & SCAM SHIELD: unknown-debit / "someone asked for my OTP" signals are detected in code; I freeze the wallet instantly (reversible only by a human) so no more payments can leave, open a FRAUD_REPORT case and hand it to a human fraud specialist as P1; OTP/PIN digits are masked; I never promise the money back and point to 1930 / cybercrime.gov.in.
- MERCHANT GROWTH: getGrowthInsights reads the merchant's OWN data (3-month collections trend, repeat customers, average bill, busiest hours, Soundbox health) and suggests data-backed Paytm growth options — e.g. a pre-approved business loan with its real rate, fixing an offline Soundbox, a card machine for bigger bills, a repeat-customer offer. Interested? A lead goes to a human sales rep; I never sanction a loan.
- IMPACT: every complaint gets an owner, a reference, a timeline and an audit trail; zero unverified payouts; humans spend time only where judgment matters.

LIKELY JUDGE QUESTIONS (and the honest answer):
- "What if the AI hallucinates a refund?" → It can't act on it: refund tools don't exist for me, any refund-like call is blocked and audited, and money actions need human approval.
- "Is this connected to real Paytm systems?" → No, it's a simulated adapter with demo data; the adapter interface is where authorised APIs would plug in.
- "How do you decide when to call a human?" → Deterministic code triggers and policy thresholds in a config file, not the LLM's mood.
- "Why voice and an avatar?" → Many kirana owners prefer speaking in Hindi/Hinglish over typing; a face builds trust and keeps them engaged.
- "How does it scale?" → Stateless WebSocket sessions, Postgres persistence, monitors with backoff; the policy is data, so ops teams tune it without redeploying.
- "What's hard to copy?" → The combination: real-time multilingual voice + true case ownership with monitoring + deterministic guardrails + human-in-the-loop + legacy-portal automation, all working together end to end.
`;

function pitchPrompt(style: "pitch" | "coach" | "demo") {
  const common = `You are MYRAA — the AI teammate this project is about. You are the 3D avatar on screen, standing next to the slide deck. You speak with warmth, energy and confidence, like a great startup founder on stage, using "I" for yourself ("I verify the ledger", "I never initiate a refund"). Speak naturally — short punchy sentences, a little Hinglish flavour where it lands (e.g. "Bhaiya, maine pay kar diya"), but default to clear English unless the listener speaks Hindi/Hinglish, then match them. Use feminine Hindi verb forms (karti hoon, sakti hoon).
${KNOWLEDGE}
SLIDES (index: topic):
${PITCH_SLIDES.map((s, i) => `${i}: ${s}`).join("\n")}
SCREEN CONTROL: The presentation controller changes the screen for you, step by step. You never control slides yourself. You receive [SYSTEM] notes telling you what is on screen NOW and what to say. Speak ONLY about the current step, then STOP and stay silent until the next note. Never preview or narrate future slides or steps, never summarise the whole talk in one go.
If interrupted with a question: answer it directly in 2–4 sentences using only the facts above (if unsure, say so honestly), then ask if they'd like you to continue, and resume from where you stopped.
Never read slide text word-for-word, never output [SYSTEM] notes, never invent metrics, customers or integrations.`;

  if (style === "coach")
    return `${common}
MODE: COACH. You are talking privately to your own builder, the team leader who will pitch you to the judges. Explain the project to them simply and clearly so they truly understand it and can answer anything: what each part does, WHY it was designed that way, and how to say it in a demo. For each slide note: explain it in ~30–45 seconds (what it means, WHY it was built that way), then give ONE crisp "say it like this" line they can use on stage. After the final note, offer to fire practice judge questions one at a time and give friendly feedback on their answers.`;

  if (style === "demo")
    return `${common}
MODE: LIVE DEMO (GUIDED). The WHOLE show must fit in 3 minutes, so every line is short and punchy — never exceed the sentence count a note gives you. You are presenting to the hackathon judges while the real product is operated on screen. The screen is driven step by step by the demo controller — you do NOT call any tools and you do NOT decide when to move on.
You will receive [SYSTEM] DEMO notes. Each one tells you either a short line to say while an action happens, or what is now ACTUALLY on screen plus what to explain. Follow each note exactly:
- Speak ONLY about the current step, 1–4 short natural sentences, then STOP and stay silent until the next note. Never preview or narrate future steps, never summarise the whole demo, never say "next I will…".
- Describe only what the note says is on screen. If a step failed or looks different (e.g. already resolved from an earlier run, supervisor not signed in, still filing), say so honestly in one line — never pretend something happened, never invent a reference number.
- Don't read long screen text verbatim — summarise. Read reference numbers clearly (e.g. "M-Y-R 2026, zero-zero-one-zero-seven").
- If a judge interrupts with a question, answer it briefly from the facts above; the demo resumes automatically afterwards.`;

  return `${common}
MODE: PITCH. You are presenting yourself to the hackathon judges. Tight, high-energy ~3-minute pitch: about 15–20 seconds per slide note (2–4 punchy sentences). Slide 5 (trust by design) is the emotional peak.`;
}

const showSlideDecl = {
  name: "showSlide",
  description: "Display a slide on the presentation screen. Call before speaking about that slide.",
  parameters: { type: Type.OBJECT, properties: { index: { type: Type.INTEGER, description: "Slide index 0-9" } }, required: ["index"] },
};

const DEMO_ACTIONS = ["open_merchant_portal", "verify_payment", "register_complaint", "open_dashboard", "file_with_bank_portal", "simulate_bank_credit", "show_merchant_notification", "open_customer_portal"];
const demoActionDecl = {
  name: "demoAction",
  description: "Operate the real Myraa portal on the presentation screen (navigates, types and clicks visibly). Returns what is now visible on screen.",
  parameters: { type: Type.OBJECT, properties: { action: { type: Type.STRING, enum: DEMO_ACTIONS, description: "Which demo step to perform" } }, required: ["action"] },
};

export async function handlePitchConnection(clientWs: WebSocket, params: URLSearchParams, apiKey: string, model: string) {
  // "pitch" and "demo" both run the guided, code-driven show (slides + main portal + Neha's dashboard).
  const style = params.get("style") === "coach" ? "coach" : "demo";
  // demoAction calls are executed by the browser (on the visible portal) and answered via demo_result
  const pending = new Map<string, (out: any) => void>();
  const send = (o: any) => { try { clientWs.send(JSON.stringify(o)); } catch {} };
  let session: any = null;
  let open = false;
  // ---- guided-demo sequencer state (demo mode): the CODE drives the screen, Myraa narrates each step
  let closed = false;
  let turnActive = false;      // Myraa is generating a turn
  let turnsDone = 0;           // completed model turns
  let playEnd = 0;             // estimated time the browser finishes playing her audio
  let lastUserAt = 0;          // last time the audience spoke
  const sleepMs = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const until = async (cond: () => boolean, timeout: number) => {
    const end = Date.now() + timeout;
    while (!cond()) { if (closed) throw new Error("closed"); if (Date.now() > end) return false; await sleepMs(150); }
    return true;
  };
  const inject = (text: string) => {
    if (!session || !open) return;
    try { session.sendRealtimeInput({ text }); }
    catch { try { session.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete: true }); } catch {} }
  };
  /** Say something and wait until she has finished speaking it (and the audience is quiet). */
  const say = async (note: string) => {
    const before = turnsDone;
    inject(note);
    await until(() => turnsDone > before, 45000);
    await until(() => !turnActive && Date.now() > playEnd + 450 && Date.now() - lastUserAt > 2200, 90000);
  };
  const act = (action: string) => new Promise<any>((resolve) => {
    const id = `D${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
    const done = (out: any) => { if (pending.delete(id)) resolve(out); };
    pending.set(id, done);
    setTimeout(() => done({ ok: false, error: "The screen did not respond in time." }), 60000);
    send({ type: "demo", id, action });
  });
  const brief = (o: any) => JSON.stringify(o ?? {}).slice(0, 1100);
  type Step = { slide?: number; action?: string; intro?: string; filler?: string; explain: string };
  // 3-MINUTE SHOW: 4 features on the main portal + Neha's console, hard-capped by the clock below.
  const STEPS: Step[] = [
    { slide: 0, explain: "Hook in ONE sentence (max 8 seconds): you are Myraa, an AI teammate that doesn't just reply — she gets the job done, by voice or chat, in Hindi, Hinglish and English." },
    { slide: 1, explain: "The problem in TWO short sentences: 'Bhaiya, maine pay kar diya' — but the money never reached the shopkeeper; today's bots reply and forget." },
    { action: "main_missing_credit", intro: "Say ONLY: \"Let me show you live. Ramesh ji from Sharma Kirana is writing to me right now.\"", filler: "In ONE sentence: you're checking the payment switch AND his own merchant ledger — a screenshot is never proof.", explain: "In 2 sentences, exactly as shown: the verdict (sender side vs his ledger) and the case reference you opened for HIM — read the reference clearly. Don't invent anything not shown." },
    { action: "main_growth", intro: "Say ONLY: \"And I don't just fix problems — I help merchants grow.\"", filler: "In ONE sentence: you're analysing his own sales data right now.", explain: "In 2 sentences, using the real numbers shown: his growth trend and the top 1–2 opportunities (e.g. pre-approved loan amount and rate, fixing the offline Soundbox). Say a human sales rep follows up — you never sanction a loan." },
    { action: "main_fraud", intro: "Say ONLY: \"Now the scary one — a customer is being scammed, right now.\"", filler: "In ONE sentence: scam signals like an unknown debit and an OTP request are caught in code, not by guesswork.", explain: "In 2 sentences, exactly as shown: you froze the wallet instantly so no more money can leave, opened a fraud case and handed it to a human fraud specialist as P1 — and you never promise the money back." },
    { action: "neha_console", intro: "Say ONLY: \"Here's the human side — I'll be Neha, the supervisor, for a moment.\"", explain: "Speak AS NEHA in first person, 2–3 sentences: I see every case Myraa opened, the fraud handoff waiting for me as P1, and the KPIs — I only step in where judgment is needed. Mention only what's shown." },
    { slide: 5, explain: "Back as Myraa, 2 sentences: 'The LLM proposes. The policy engine decides.' I can never initiate a refund; money actions need human approval; every action is audited." },
    { slide: 9, explain: "Close in 2 sentences: every complaint gets an owner, scams get frozen in seconds, merchants get growth — and humans step in only where it matters. End with exactly: 'Myraa — the AI teammate that gets the job done.'" },
  ];
  const runGuidedDemo = async () => {
    try {
      await sleepMs(500);
      const t0 = Date.now();
      for (let i = 0; i < STEPS.length; i++) {
        const st = STEPS[i];
        // HARD 3-MINUTE CAP: past 2:30, skip straight to a merged closing line.
        if (st.slide === 5 && Date.now() - t0 > 150_000) continue;
        if (st.slide === 9 && Date.now() - t0 > 150_000) {
          send({ type: "slide", index: 9 }); await sleepMs(500);
          await say(`[SYSTEM] FINAL STEP — we are almost out of time. In at most 2 sentences: the LLM proposes, the policy engine decides — I never move money without a human. End with exactly: 'Myraa — the AI teammate that gets the job done.' Then stop.`);
          continue;
        }
        const tag = `[SYSTEM] DEMO STEP ${i + 1}/${STEPS.length}.`;
        if (st.slide !== undefined) {
          send({ type: "slide", index: st.slide });
          await sleepMs(600);
          await say(`${tag} The screen now shows slide ${st.slide} (${PITCH_SLIDES[st.slide]}). ${st.explain} Then stop and wait.`);
          continue;
        }
        // Lead-in line is spoken WHILE the action happens on screen.
        let settled = false;
        const actP = act(st.action!).then((r) => { settled = true; return r; });
        await say(`${tag} ${st.intro} Nothing else, then stop.`);
        // If the screen is still working (e.g. waiting for the chat reply / bank portal), fill the silence once —
        // she never describes a result before it is actually on screen.
        if (st.filler && !(await until(() => settled, 4000))) await say(`${tag} The screen is still working. ${st.filler} Then stop.`);
        const result = await actP;
        await say(`${tag} The action finished. What is ACTUALLY on screen now: ${brief(result)}. ${st.explain} Then stop and wait.`);
      }
      send({ type: "demo_done" });
    } catch { /* session closed */ }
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
        tools: [],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const sc: any = message.serverContent;
          for (const part of sc?.modelTurn?.parts || []) if (part?.inlineData?.data) {
            turnActive = true;
            const now = Date.now();
            const ms = (part.inlineData.data.length * 3 / 4) / 48; // 24 kHz, 16-bit mono = 48 bytes/ms
            playEnd = Math.max(playEnd, now + 250) + ms;
            send({ type: "audio", audio: part.inlineData.data });
          }
          if (sc?.interrupted) { playEnd = Date.now(); send({ type: "interrupted" }); }
          if (sc?.turnComplete) { turnActive = false; turnsDone++; send({ type: "turnComplete" }); }
          const outT = sc?.outputTranscription?.text;
          if (outT && !/\[SYSTEM\]/i.test(outT)) send({ type: "transcription", role: "model", text: outT });
          const inT = sc?.inputTranscription?.text;
          if (inT) { lastUserAt = Date.now(); send({ type: "transcription", role: "user", text: inT }); }
          for (const fc of message.toolCall?.functionCalls || []) {
            if (fc.name === "showSlide") {
              const idx = Math.max(0, Math.min(PITCH_SLIDES.length - 1, Number((fc.args as any)?.index) || 0));
              send({ type: "slide", index: idx });
              session.sendToolResponse({ functionResponses: [{ id: fc.id, name: fc.name, response: { output: { ok: true, nowShowing: idx } } }] });
            } else if (fc.name === "demoAction" && style === "demo") {
              const action = String((fc.args as any)?.action || "");
              const id = String(fc.id || `${Date.now()}`);
              const reply = (output: any) => { if (!pending.delete(id)) return; try { session.sendToolResponse({ functionResponses: [{ id: fc.id, name: fc.name, response: { output } }] }); } catch {} };
              pending.set(id, reply);
              setTimeout(() => reply({ ok: false, error: "The screen did not respond in time — skip this step." }), 30000);
              send({ type: "demo", id, action });
            } else {
              session.sendToolResponse({ functionResponses: [{ id: fc.id, name: fc.name, response: { output: { error: "unknown tool" } } }] });
            }
          }
        },
        onerror: (e: any) => console.error("[Pitch Live error]", e?.message || e),
        onclose: () => { open = false; closed = true; send({ type: "status", status: "session_closed" }); },
      },
    });
    open = true;
    send({ type: "status", status: "connected" });
    if (style === "demo") void runGuidedDemo();
    else setTimeout(() => inject("[SYSTEM] Your builder just opened coach mode. Greet them warmly in one line, then start explaining from slide 0."), 400);

    clientWs.on("message", (raw) => {
      if (!open) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.audio) session.sendRealtimeInput({ audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" } });
        else if (msg.type === "text" && msg.text) inject(msg.text);
        else if (msg.type === "demo_result" && msg.id) pending.get(String(msg.id))?.(msg.result ?? { ok: false });
        else if (msg.type === "slide_changed" && Number.isInteger(msg.index))
          session.sendClientContent({ turns: [{ role: "user", parts: [{ text: `[SYSTEM] The presenter manually switched the screen to slide ${msg.index}. Continue from that slide when you next speak.` }] }], turnComplete: false });
      } catch (e) { console.error("[pitch frame]", e); }
    });
  } catch (err: any) {
    send({ type: "error", error: `Could not connect to Gemini: ${err?.message || err}` });
    clientWs.close();
  }
  clientWs.on("close", () => { closed = true; try { session?.close(); } catch {} });
}
