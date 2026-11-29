import { createRequire } from "module";

const require = createRequire(import.meta.url);
let appPromise = null;

/** Vercel Serverless ESM entry point forwarding /api/* and /legacy-portal/* requests to Express. */
export default async function handler(req, res) {
  try {
    const { createBackendApp } = require("./_backend.cjs");
    const urlObj = new URL(req.url || "/", `https://${(req.headers && req.headers.host) || "localhost"}`);
    const origPath = urlObj.searchParams.get("__path");
    if (origPath) {
      urlObj.searchParams.delete("__path");
      const qs = urlObj.searchParams.toString();
      req.url = origPath + (qs ? `?${qs}` : "");
    }
    if (!appPromise) {
      const proto = (req.headers && req.headers["x-forwarded-proto"]) || "https";
      const host = (req.headers && req.headers.host) || "localhost";
      appPromise = createBackendApp({ baseUrl: `${proto}://${host}`, serverless: true }).then((x) => x.app);
    }
    const app = await appPromise;
    return app(req, res);
  } catch (err) {
    console.error("[Vercel API error]", err);
    appPromise = null;
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: (err && err.message) || String(err), stack: err && err.stack }));
  }
}
