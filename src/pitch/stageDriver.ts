/**
 * Guided-demo actions for the MAIN PORTAL (the Myraa chat app at "/") and the SUPERVISOR
 * DASHBOARD operated "as Neha". Runs inside the pitch-stage iframe (same origin): every step
 * types / clicks on the real UI and returns what is actually on screen.
 *
 * Supervisor sign-in uses the presenter's own existing session (token in localStorage). The PIN
 * is never stored in this bundle: the login form is shown and the name typed for the audience,
 * then the presenter's already-authenticated session is restored.
 */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const DEMO = { merchant: "M2001", customer: "C1003", utr: "509812345601" };
const MSG1 = "Namaste Myraa, main Ramesh, Sharma Kirana Store se. Ek customer ne ₹2,000 pay kiya tha, UTR 509812345601, par mere account mein paisa nahi aaya.";
const MSG2 = "Haan, please meri complaint register kar do.";
const MSG_MISSING = "Namaste Myraa! Ek customer ne ₹2,000 pay kiya, UTR 509812345601, par mere account mein nahi aaya. Check karke meri complaint register kar do.";
const MSG_GROWTH = "Shukriya Myraa! Aur ek baat — mera business aur kaise badhaun?";
const MSG_FRAUD = "Myraa help! Mere account se ₹9,999 QuickLoan ko chale gaye, maine nahi bheje. Abhi kisi ne call karke OTP maanga tha!";

export type StageHost = { frame: () => HTMLIFrameElement | null; onNavigate: (path: string) => void };

async function waitFor<T>(fn: () => T | null | undefined | false, timeout = 10000, every = 200): Promise<T | null> {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { const v = fn(); if (v) return v as T; } catch {}
    await sleep(every);
  }
  return null;
}

export function makeStageDriver(h: StageHost) {
  const doc = () => h.frame()?.contentDocument || null;
  const win = () => h.frame()?.contentWindow as (Window & typeof globalThis) | null;
  const body = () => doc()?.body?.innerText || "";
  const text = (el: Element | null | undefined, n = 700) => ((el as HTMLElement)?.innerText || "").replace(/\n{2,}/g, "\n").trim().slice(0, n);
  const button = (re: RegExp) => Array.from(doc()?.querySelectorAll("button") || []).find((b) => re.test((b as HTMLElement).innerText) && !(b as HTMLButtonElement).disabled) as HTMLButtonElement | undefined;
  let caseRef = "";
  let convId = "";

  /** Scroll only inside the iframe (never the stage page) so the element is centred, then glow it. */
  const reveal = (el: HTMLElement | null | undefined) => {
    if (!el) return;
    let p: HTMLElement | null = el.parentElement;
    while (p) {
      const cs = win()!.getComputedStyle(p);
      if (/(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 4) {
        const r = el.getBoundingClientRect(), pr = p.getBoundingClientRect();
        p.scrollTo({ top: p.scrollTop + (r.top - pr.top) - p.clientHeight / 2 + r.height / 2, behavior: "smooth" });
        break;
      }
      p = p.parentElement;
    }
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > (win()!.innerHeight || 900)) win()!.scrollTo({ top: win()!.scrollY + r.top - 200, behavior: "smooth" });
    const prev = { outline: el.style.outline, boxShadow: el.style.boxShadow, transition: el.style.transition };
    el.style.transition = "box-shadow .25s, outline .25s";
    el.style.outline = "3px solid #3b82f6";
    el.style.boxShadow = "0 0 0 8px rgba(59,130,246,.25), 0 0 40px rgba(59,130,246,.45)";
    setTimeout(() => Object.assign(el.style, prev), 2800);
  };
  const go = async (path: string, ready: RegExp) => {
    const f = h.frame(); if (!f) throw new Error("screen not ready");
    h.onNavigate(path);
    await new Promise<void>((res) => { const t = setTimeout(res, 8000); f.onload = () => { clearTimeout(t); res(); }; f.src = `${path}${path.includes("?") ? "&" : "?"}t=${Date.now()}`; });
    await waitFor(() => ready.test(body()), 15000);
    await sleep(600);
  };
  const typeInto = async (el: HTMLInputElement | HTMLTextAreaElement, value: string, perChar = 28) => {
    reveal(el); el.focus();
    const proto = el instanceof win()!.HTMLTextAreaElement ? win()!.HTMLTextAreaElement.prototype : win()!.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
    setter.call(el, ""); el.dispatchEvent(new (win()!.Event)("input", { bubbles: true }));
    for (let i = 1; i <= value.length; i++) {
      setter.call(el, value.slice(0, i));
      el.dispatchEvent(new (win()!.Event)("input", { bubbles: true }));
      await sleep(perChar);
    }
    await sleep(250);
  };
  const click = async (b: HTMLElement) => { reveal(b); await sleep(500); b.click(); };
  const supSession = () => { try { return JSON.parse(localStorage.getItem("myraa_sup") || "null"); } catch { return null; } };

  // ------------------------------------------------------------------ main portal (chat app)
  let persona: { role: "merchant" | "customer"; accountId: string } = { role: "merchant", accountId: DEMO.merchant };
  const latestConv = async () => {
    const list = await fetch("/api/conversations").then((r) => r.json()).catch(() => []);
    const c = (Array.isArray(list) ? list : []).find((x: any) => x.persona?.role === persona.role && x.persona?.accountId === persona.accountId);
    return c ? fetch(`/api/conversations/${c.id}`).then((r) => r.json()).catch(() => null) : null;
  };
  const lastMyraaReply = (conv: any, afterCount: number) => {
    const msgs = (conv?.messages || []).slice(afterCount);
    const replies = msgs.filter((m: any) => m.role === "myraa").map((m: any) => m.text);
    const actions = msgs.filter((m: any) => m.role === "action").map((m: any) => m.text);
    return { reply: replies.join("\n").slice(0, 900), actionsMyraaTook: actions.slice(-6) };
  };
  const chatSend = async (message: string) => {
    const ta = await waitFor(() => doc()?.querySelector('textarea[aria-label="Message Myraa"]') as HTMLTextAreaElement, 8000);
    if (!ta) return { ok: false, error: "Chat box not found on screen" };
    const before = convId ? ((await fetch(`/api/conversations/${convId}`).then((r) => r.json()).catch(() => null))?.messages || []).length : 0;
    await typeInto(ta, message, 16);
    const send = await waitFor(() => doc()?.querySelector('button[aria-label="Send"]:not([disabled])') as HTMLButtonElement, 4000);
    if (!send) return { ok: false, error: "Send button not available" };
    await click(send);
    // wait for Myraa's reply to land in the conversation
    let conv: any = null;
    const end = Date.now() + 45000;
    while (Date.now() < end) {
      await sleep(1200);
      conv = await latestConv();
      if (conv) convId = conv.id;
      const msgs = conv?.messages || [];
      const tail = msgs.slice(before);
      if (tail.some((m: any) => m.role === "myraa") && !doc()?.querySelector('button[aria-label="Send"] .animate-spin')) break;
    }
    await sleep(800);
    const bubbles = Array.from(doc()?.querySelectorAll("main div, section div") || []).filter((d) => /Myraa AI/.test((d as HTMLElement).innerText) && (d as HTMLElement).innerText.length < 1600);
    reveal((bubbles[bubbles.length - 1] as HTMLElement) || null);
    const r = lastMyraaReply(conv, before);
    const ref = (r.reply + " " + r.actionsMyraaTook.join(" ")).match(/MYR-\d{4}-\d{5}/)?.[0] || JSON.stringify(conv?.messages?.slice(before) || []).match(/MYR-\d{4}-\d{5}/)?.[0];
    if (ref) caseRef = ref;
    return r.reply ? { ok: true, myraaRepliedInChat: r.reply, actionsMyraaTook: r.actionsMyraaTook, caseReference: ref || null } : { ok: false, error: "Myraa's chat reply did not arrive in time" };
  };

  const openChatAs = async (p: typeof persona) => {
    persona = p; convId = "";
    localStorage.setItem("myraa_persona", JSON.stringify(p));
    await go("/", /New Chat/);
    const nc = await waitFor(() => button(/New Chat/));
    if (nc) { await click(nc); await sleep(1200); }
    const c = await latestConv(); if (c) convId = c.id;
  };

  const actions: Record<string, () => Promise<any>> = {
    // ---- 3-minute show: one chat per feature on the MAIN portal
    async main_missing_credit() {
      await openChatAs({ role: "merchant", accountId: DEMO.merchant });
      const r = await chatSend(MSG_MISSING);
      return { ...r, chattingAs: "Ramesh Sharma, Sharma Kirana Store (merchant)", merchantTyped: MSG_MISSING };
    },
    async main_growth() {
      if (persona.role !== "merchant" || !doc()?.querySelector('textarea[aria-label="Message Myraa"]')) await openChatAs({ role: "merchant", accountId: DEMO.merchant });
      const r = await chatSend(MSG_GROWTH);
      return { ...r, merchantTyped: MSG_GROWTH };
    },
    async main_fraud() {
      await openChatAs({ role: "customer", accountId: DEMO.customer });
      const r = await chatSend(MSG_FRAUD);
      return { ...r, chattingAs: "Amit Verma (Paytm user)", customerTyped: MSG_FRAUD };
    },
    async neha_console() {
      const s = await actions.neha_sign_in();
      if (!s.ok) return s;
      await sleep(1800);
      const handoffs = Array.from(doc()?.querySelectorAll("div") || []).filter((d) => /HANDOFFS/i.test((d as HTMLElement).innerText.slice(0, 40))).pop() as HTMLElement;
      reveal(handoffs); await sleep(2600);
      const cases = Array.from(doc()?.querySelectorAll("div") || []).filter((d) => /COMPLAINT CASES/i.test((d as HTMLElement).innerText.slice(0, 40))).pop() as HTMLElement;
      reveal(cases);
      return { ok: true, signedInAs: "Neha (Supervisor)", kpis: s.kpisOnScreen, handoffsOnScreen: text(handoffs, 500), casesOnScreen: text(cases, 600) };
    },
    async main_portal_open() {
      localStorage.setItem("myraa_persona", JSON.stringify({ role: "merchant", accountId: DEMO.merchant }));
      await go("/", /New Chat/);
      const nc = await waitFor(() => button(/New Chat/));
      if (nc) { await click(nc); await sleep(1500); }
      const c = await latestConv(); if (c) convId = c.id;
      reveal(doc()?.querySelector('textarea[aria-label="Message Myraa"]') as HTMLElement);
      return { ok: true, screen: "Myraa's main portal (chat) — signed in as merchant Sharma Kirana Store (Ramesh Sharma). New chat open, composer ready. Hindi · Hinglish · English.", note: "Voice call is also available from here; chat and voice share one memory." };
    },
    async main_chat_report() {
      if (!doc()?.querySelector('textarea[aria-label="Message Myraa"]')) await actions.main_portal_open();
      const r = await chatSend(MSG1);
      return { ...r, merchantTyped: MSG1 };
    },
    async main_chat_confirm() {
      const r = await chatSend(MSG2);
      return { ...r, merchantTyped: MSG2 };
    },

    // ---------------------------------------------------------------- dashboard as Neha
    async neha_sign_in() {
      const sup = supSession();
      if (!sup?.token) { await go("/dashboard", /Supervisor sign-in|COMPLAINT CASES/i); return { ok: false, error: "The presenter has not signed in on this browser yet, so Neha's console stays locked. Describe the console verbally." }; }
      localStorage.removeItem("myraa_sup");
      await go("/dashboard", /Supervisor sign-in/i);
      const nameIn = doc()?.querySelector('input[placeholder="Your name"]') as HTMLInputElement | null;
      const pinIn = doc()?.querySelector('input[type="password"]') as HTMLInputElement | null;
      if (nameIn) await typeInto(nameIn, "Neha (Supervisor)", 45);
      if (pinIn) await typeInto(pinIn, "••••", 160);
      const sb = button(/Sign in/); if (sb) reveal(sb);
      await sleep(700);
      localStorage.setItem("myraa_sup", JSON.stringify({ ...sup, name: "Neha (Supervisor)" }));
      await go("/dashboard", /COMPLAINT CASES/i);
      const kpis = Array.from(doc()?.querySelectorAll("div") || []).find((d) => /OPEN CASES/i.test((d as HTMLElement).innerText) && /GUARDRAIL/i.test((d as HTMLElement).innerText) && (d as HTMLElement).innerText.length < 900) as HTMLElement;
      reveal(kpis);
      return { ok: true, signedInAs: "Neha (Supervisor) — a human; only she can approve money actions", kpisOnScreen: text(kpis, 600) };
    },
    async neha_open_case() {
      if (!/COMPLAINT CASES/i.test(body())) { const s = await actions.neha_sign_in(); if (!s.ok) return s; }
      if (!caseRef) {
        const ov = await fetch(`/api/merchant/${DEMO.merchant}/overview`).then((r) => r.json()).catch(() => null);
        caseRef = (ov?.cases || []).find((c: any) => c.utr === DEMO.utr && !["RESOLVED", "CLOSED"].includes(c.status))?.ref || "";
      }
      const row = await waitFor(() => Array.from(doc()!.querySelectorAll("tr")).find((tr) => caseRef ? (tr as HTMLElement).innerText.includes(caseRef) : (tr as HTMLElement).innerText.includes(DEMO.utr)) as HTMLElement, 8000);
      if (!row) return { ok: false, error: `Case ${caseRef || "for UTR " + DEMO.utr} is not in the open queue` };
      reveal(row); await sleep(900);
      row.click();
      const panel = await waitFor(() => button(/File with bank|Assign to me/)?.closest("div.fixed") as HTMLElement, 8000);
      await sleep(900);
      const tl = panel ? Array.from(panel.querySelectorAll("div, section")).find((d) => /timeline/i.test((d as HTMLElement).innerText.slice(0, 40))) as HTMLElement : null;
      reveal(tl || panel);
      return { ok: true, caseOpened: caseRef || null, caseOnScreen: text(panel, 900) };
    },
    async neha_file_with_bank() {
      let b = button(/File with bank \(portal\)/);
      if (!b) { const o = await actions.neha_open_case(); if (!o.ok) return o; b = button(/File with bank \(portal\)/); }
      if (!b) return { ok: false, error: "File-with-bank button not available for this case" };
      await click(b);
      const done = await waitFor(() => !/Filing on bank portal/i.test(body()) && /bank reference|portal/i.test(body()), 24000, 500);
      const ack = body().match(/bank reference ([A-Z0-9-]{6,})/i)?.[1];
      if (!done) return { ok: true, status: "STILL_FILING", note: "The bank-portal bot is still working in the Chrome window; the acknowledgement will appear in the case timeline. Do not state a reference yet." };
      return ack ? { ok: true, filedOnLegacyBankPortal: true, bankAcknowledgement: ack, approvedBy: "Neha (Supervisor)" } : { ok: false, error: "Portal filing did not return an acknowledgement — no reference invented." };
    },
    async neha_simulate_bank_credit() {
      let b = button(/^Next:/) || button(/merchant credit found/i);
      if (!b) { const o = await actions.neha_open_case(); if (!o.ok) return o; b = button(/^Next:/) || button(/merchant credit found/i); }
      if (!b) return { ok: false, error: "No simulated bank event available (the case may already be resolved)." };
      const label = (b as HTMLElement).innerText;
      await click(b);
      await sleep(3000);
      const panel = button(/Assign to me|File with bank/)?.closest("div.fixed") as HTMLElement || doc()?.querySelector("div.fixed") as HTMLElement;
      reveal(panel);
      return { ok: true, simulatedBankEvent: `SIMULATED (demo control): ${label}`, caseNow: text(panel, 700) };
    },
    async neha_audit_log() {
      const close = doc()?.querySelector('button[aria-label="Close"]') as HTMLElement | null;
      if (close) { close.click(); await sleep(700); }
      const panel = Array.from(doc()?.querySelectorAll("div") || []).filter((d) => /DECISION LOG/i.test((d as HTMLElement).innerText.slice(0, 60))).pop() as HTMLElement;
      reveal(panel);
      return { ok: true, auditOnScreen: text(panel, 800), note: "Every decision, policy rule, approver, notification and blocked attempt is logged and searchable." };
    },
  };

  const run = async (action: string) => {
    const fn = actions[action];
    if (!fn) return null;
    try { return await fn(); } catch (e: any) { return { ok: false, error: String(e?.message || e) }; }
  };
  return { has: (a: string) => a in actions, run };
}
