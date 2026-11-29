const { createBackendApp } = require("./_backend.cjs");

let appPromise = null;

/** Vercel Serverless entry point forwarding all /api/* and /legacy-portal/* HTTP requests to Express. */
module.exports = async function handler(req, res) {
  try {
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
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: (err && err.message) || "Server initialization error" }));
  }
};
