/**
 * Myraa's "hands": drives the API-less legacy bank portal with Playwright,
 * in a visible browser window so the audience can watch her work.
 * Uses the locally installed Google Chrome (channel "chrome").
 */
import { PORTAL_CREDENTIALS } from "./legacyPortal";

type Step = (msg: string) => void;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fileDisputeOnPortal(
  baseUrl: string,
  args: { utr: string; type: "DEBIT_NO_CREDIT" | "DUPLICATE" | "FRAUD"; remarks: string; approverRef?: string },
  onStep: Step,
): Promise<{ ok: boolean; ref?: string; error?: string }> {
  let browser: any = null;
  try {
    const { chromium } = await import("playwright");
    onStep("Launching browser");
    try {
      browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--window-size=1000,760", "--window-position=40,40"] });
    } catch {
      browser = await chromium.launch({ headless: false });
    }
    const page = await browser.newPage({ viewport: { width: 980, height: 680 } });
    const typeSlow = async (sel: string, text: string) => { await page.click(sel); await page.type(sel, text, { delay: 45 }); };

    onStep("Opening legacy bank portal");
    await page.goto(`${baseUrl}/legacy-portal/`);
    await sleep(500);
    onStep("Logging in as reconciliation officer");
    await typeSlow("#userid", PORTAL_CREDENTIALS.user);
    await typeSlow("#password", PORTAL_CREDENTIALS.pass);
    await page.click("#login-btn");
    await page.waitForSelector("#utr-input");
    await sleep(400);

    onStep(`Searching UTR ${args.utr}`);
    await typeSlow("#utr-input", args.utr);
    await page.click("#search-btn");
    await page.waitForSelector("#raise-dispute-link", { timeout: 8000 });
    await sleep(700);

    onStep("Opening dispute form");
    await page.click("#raise-dispute-link");
    await page.waitForSelector("#dispute-type");
    await page.selectOption("#dispute-type", args.type);
    await sleep(300);
    if (args.approverRef) await typeSlow("#approver-ref", args.approverRef);
    await typeSlow("#remarks", args.remarks.slice(0, 160));
    await sleep(400);

    onStep("Submitting dispute");
    await page.click("#submit-dispute");
    await page.waitForSelector("#dispute-ref", { timeout: 8000 });
    const ref = (await page.textContent("#dispute-ref"))?.trim() || "";
    onStep(`Dispute registered: ${ref}`);
    await sleep(2500);
    await browser.close();
    if (!ref) throw new Error("Portal did not return a reference number");
    return { ok: true, ref };
  } catch (err: any) {
    console.error("[PortalBot] automation failed:", err?.message);
    try { await browser?.close(); } catch {}
    onStep("Automation FAILED — handing to a human (no reference invented)");
    return { ok: false, error: String(err?.message || err).slice(0, 160) };
  }
}
