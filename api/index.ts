import { createBackendApp } from "../server/createApp";

let appPromise: Promise<any> | null = null;

/** Vercel Serverless entry point forwarding all /api/* and /legacy-portal/* HTTP requests to Express. */
export default async function handler(req: any, res: any) {
  const urlObj = new URL(req.url || "/", `https://${req.headers?.host || "localhost"}`);
  const origPath = urlObj.searchParams.get("__path");
  if (origPath) {
    urlObj.searchParams.delete("__path");
    const qs = urlObj.searchParams.toString();
    req.url = origPath + (qs ? `?${qs}` : "");
  }
  if (!appPromise) {
    const proto = req.headers?.["x-forwarded-proto"] || "https";
    const host = req.headers?.host || "localhost";
    appPromise = createBackendApp({ baseUrl: `${proto}://${host}`, serverless: true }).then((x) => x.app);
  }
  const app = await appPromise;
  return app(req, res);
}
