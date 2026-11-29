/**
 * Drives the REAL Myraa portals inside the pitch-stage iframe (same origin) so the audience
 * watches Myraa type and click. Every result returned to the model is read back from the
 * screen / API, never assumed. Supervisor-only steps use the presenter's own sign-in.
 */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const DEMO = { merchant: "M2001", customer: "C1008", utr: "509812345601", amount: "2000" };

export type Driver = { frame: () => HTMLIFrameElement | null; onNavigate: (path: string) => void };

async function waitFor<T>(fn: () => T | null | undefined | false, timeout = 10000, every = 150): Promise<T | null> {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { const v = fn(); if (v) return v as T; } catch {}
    await sleep(every);
  }
  return null;
}

function glow(el: HTMLElement | null) {
  if (!el) return;
  // Scroll only inside the portal iframe — scrollIntoView would also scroll the pitch stage around it.
  const w = el.ownerDocument?.defaultView;
  if (w) {
    const r = el.getBoundingClientRect();
    w.scrollTo({ top: Math.max(0, r.top + w.scrollY - w.innerHeight / 2 + r.height / 2), behavior: "smooth" });
  }
  const prev = { outline: el.style.outline, boxShadow: el.style.boxShadow, transition: el.style.transition };
  el.style.transition = "box-shadow .25s, outline .25s";
  el.style.outline = "3px solid #3b82f6";
  el.style.boxShadow = "0 0 0 8px rgba(59,130,246,.25), 0 0 40px rgba(59,130,246,.45)";
  setTimeout(() => Object.assign(el.style, prev), 2600);
}

const text = (el: Element | null | undefined, n = 700) => ((el as HTMLElement)?.innerText || "").replace(/\n{2,}/g, "\n").trim().slice(0, n);

export function makeDriver(d: Driver) {
  const doc = () => d.frame()?.contentDocument || null;
  const win = () => d.frame()?.contentWindow as (Window & typeof globalThis) | null;
  const body = () => doc()?.body?.innerText || "";
  let lastRef = "";

  const go = async (path: string, ready: string) => {
    const f = d.frame(); if (!f) throw new Error("screen not ready");
    d.onNavigate(path);
    await new Promise<void>((res) => { const t = setTimeout(res, 8000); f.onload = () => { clearTimeout(t); res(); }; f.src = `${path}${path.includes("?") ? "&" : "?"}t=${Date.now()}`; });
    await waitFor(() => body().includes(ready), 12000);
    await sleep(500);
  };
  const button = (label: string) => Array.from(doc()?.querySelectorAll("button") || []).find((b) => (b as HTMLElement).innerText.includes(label)) as HTMLButtonElement | undefined;
  const type = async (el: HTMLInputElement, value: string) => {
    glow(el); el.focus();
    const setter = Object.getOwnPropertyDescriptor(win()!.HTMLInputElement.prototype, "value")!.set!;
    setter.call(el, ""); el.dispatchEvent(new (win()!.Event)("input", { bubbles: true }));
    for (let i = 1; i <= value.length; i++) {
      setter.call(el, value.slice(0, i));
      el.dispatchEvent(new (win()!.Event)("input", { bubbles: true }));
      await sleep(70);
    }
  };
  const click = async (b: HTMLElement) => { glow(b); await sleep(450); b.click(); };
  const supToken = () => { try { return JSON.parse(localStorage.getItem("myraa_sup") || "null")?.token || ""; } catch { return ""; } };
  const openCaseRef = async () => {
    if (lastRef) return lastRef;
    const r = await fetch(`/api/merchant/${DEMO.merchant}/overview`).then((x) => x.json()).catch(() => null);
    const c = (r?.cases || []).find((c: any) => c.utr === DEMO.utr && !["RESOLVED", "CLOSED"].includes(c.status));
    return c?.ref || "";
  };

  const actions: Record<string, () => Promise<any>> = {
    async open_merchant_portal() {
      localStorage.setItem("myraa_merchant", DEMO.merchant);
      await go("/merchant", "Check a customer payment");
      glow(doc()?.querySelector('[aria-label="Overview"]') as HTMLElement);
      return { ok: true, screen: "Merchant portal — Sharma Kirana Store (owner Ramesh Sharma)", overview: text(doc()?.querySelector('[aria-label="Overview"]'), 300) };
    },
    async verify_payment() {
      if (!body().includes("Check a customer payment")) await actions.open_merchant_portal();
      const utrIn = doc()?.querySelector('input[placeholder="12 digits"]') as HTMLInputElement;
      const amtIn = doc()?.querySelector('input[placeholder="2000"]') as HTMLInputElement;
      if (!utrIn || !amtIn) return { ok: false, error: "Payment form not found on screen" };
      await type(utrIn, DEMO.utr); await type(amtIn, DEMO.amount);
      const b = button("Verify payment"); if (!b) return { ok: false, error: "Verify button not found" };
      await click(b);
      const box = await waitFor(() => Array.from(doc()!.querySelectorAll("details")).find((x) => x.innerText.includes("What we checked"))?.parentElement, 12000);
      if (!box) return { ok: false, error: "No verification result appeared" };
      glow(box as HTMLElement);
      return { ok: true, utr: DEMO.utr, amount: 2000, resultOnScreen: text(box, 650), registerButtonShown: !!button("Register Merchant Complaint") };
    },
    async register_complaint() {
      let b = button("Register Merchant Complaint");
      if (!b) { const v = await actions.verify_payment(); b = button("Register Merchant Complaint"); if (!b) return { ok: false, error: "No complaint needed / possible for this result", verification: v }; }
      await click(b);
      const box = await waitFor(() => Array.from(doc()!.querySelectorAll("div")).find((x) => /Your reference number/.test(x.innerText) && /MYR-\d{4}-\d{5}/.test(x.innerText) && x.innerText.length < 600), 12000);
      if (!box) return { ok: false, error: "No reference number appeared" };
      glow(box as HTMLElement);
      lastRef = (box as HTMLElement).innerText.match(/MYR-\d{4}-\d{5}/)![0];
      return { ok: true, reference: lastRef, duplicate: /already have an open complaint/i.test((box as HTMLElement).innerText), onScreen: text(box, 400) };
    },
    async open_dashboard() {
      await go("/dashboard", "");
      await waitFor(() => /COMPLAINT CASES|Supervisor PIN|Sign in/i.test(body()), 10000);
      if (!supToken() || /Supervisor PIN|Sign in as/i.test(body()) && !/COMPLAINT CASES/i.test(body())) return { ok: false, error: "The supervisor console is asking for sign-in on this browser (presenter has not signed in). Describe the console verbally instead." };
      const ref = await openCaseRef();
      const row = ref ? await waitFor(() => Array.from(doc()!.querySelectorAll("tr, button, div")).reverse().find((x) => (x as HTMLElement).innerText?.startsWith(ref)), 4000) : null;
      glow((row as HTMLElement) || null);
      return { ok: true, screen: "Supervisor ops console (human team)", kpis: text(doc()?.body, 520), caseInQueue: ref || null };
    },
    async file_with_bank_portal() {
      const token = supToken(); if (!token) return { ok: false, error: "Supervisor not signed in, so the human approval to file with the bank cannot happen." };
      const ref = await openCaseRef(); if (!ref) return { ok: false, error: "No open missing-credit case to file with the bank." };
      if (!/COMPLAINT CASES/i.test(body())) await actions.open_dashboard();
      // The Playwright bot opens a visible Chrome window on the legacy bank portal and files the dispute.
      const filing = fetch(`/api/ops/cases/${ref}/file-with-bank`, { method: "POST", headers: { "Content-Type": "application/json", "x-supervisor-token": token }, body: "{}" })
        .then(async (r) => ({ okHttp: r.ok, j: await r.json().catch(() => ({})) }));
      const out = await Promise.race([filing, sleep(22000).then(() => null)]);
      if (!out) return { ok: true, reference: ref, status: "STILL_FILING", note: "The bank-portal bot is still filling the form in the Chrome window; the portal reference will appear in the case timeline when it finishes. Do not state a portal reference yet." };
      if (!out.okHttp) return { ok: false, reference: ref, error: out.j.error || "Portal filing failed — no reference was invented." };
      const portalRef = JSON.stringify(out.j).match(/bank reference ([A-Za-z0-9-]+)/)?.[1];
      return { ok: true, reference: ref, filedOnLegacyBankPortal: true, portalAcknowledgement: portalRef || "see case timeline", by: "human-approved, filed by Myraa's browser bot" };
    },
    async simulate_bank_credit() {
      const token = supToken(); if (!token) return { ok: false, error: "Supervisor not signed in, cannot trigger the simulated bank event." };
      const ref = await openCaseRef(); if (!ref) return { ok: false, error: "No open missing-credit case for UTR 509812345601 (maybe already resolved in an earlier run)." };
      if (!/COMPLAINT CASES/i.test(body())) await actions.open_dashboard();
      const r = await fetch(`/api/ops/cases/${ref}/simulate`, { method: "POST", headers: { "Content-Type": "application/json", "x-supervisor-token": token }, body: JSON.stringify({ event: "MERCHANT_CREDIT_FOUND" }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { ok: false, error: j.error || `HTTP ${r.status}` };
      await sleep(2500);
      const row = Array.from(doc()?.querySelectorAll("div, li") || []).reverse().find((x) => (x as HTMLElement).innerText?.includes(ref) && /RESOLVED|credit|Payment/i.test((x as HTMLElement).innerText) && (x as HTMLElement).innerText.length < 400);
      glow((row as HTMLElement) || null);
      return { ok: true, simulated: "SIMULATED bank event: merchant credit found (demo data)", reference: ref, newStatus: j.status, lastUpdate: j.lastUpdate, nextAction: j.nextAction };
    },
    async show_merchant_notification() {
      localStorage.setItem("myraa_merchant", DEMO.merchant);
      await go("/merchant", "Check a customer payment");
      const bell = doc()?.querySelector('button[aria-label="Notifications"]') as HTMLElement;
      if (!bell) return { ok: false, error: "Bell not found" };
      await click(bell); await sleep(700);
      const panel = bell.parentElement?.querySelector("div.absolute") as HTMLElement;
      glow(panel);
      return { ok: true, notificationsOnScreen: text(panel, 500) };
    },
    async open_customer_portal() {
      localStorage.setItem("myraa_customer", DEMO.customer);
      await go("/customer", "Your recent payments");
      await waitFor(() => body().includes("MYR-"), 5000);
      const cases = Array.from(doc()?.querySelectorAll("section") || []).find((s) => (s as HTMLElement).innerText.includes("Your cases")) as HTMLElement;
      glow(cases);
      return { ok: true, screen: "Customer app — Fatima Sheikh", casesOnScreen: text(cases, 500) };
    },
  };

  return async (action: string) => {
    const fn = actions[action];
    if (!fn) return { ok: false, error: `unknown action ${action}` };
    try { return await fn(); } catch (e: any) { return { ok: false, error: String(e?.message || e) }; }
  };
}
