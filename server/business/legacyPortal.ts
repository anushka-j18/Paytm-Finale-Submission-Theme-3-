/**
 * "Legacy Bank Reconciliation Portal" — a deliberately old-school, API-less web app.
 * It exists to prove Myraa can operate systems that only have a human UI.
 * Served at /legacy-portal on the main server. Fictional bank, demo only.
 */
import express from "express";
import { db, uid } from "./db";

const PORTAL_USER = "ops_agent";
const PORTAL_PASS = "recon@2026";
const sessions = new Set<string>();

const page = (title: string, body: string) => `<!doctype html>
<html><head><meta charset="utf-8"><title>${title} - NBRS Reconciliation</title>
<style>
 body{font-family:Verdana,Tahoma,sans-serif;font-size:12px;background:#d4d0c8;margin:0}
 .top{background:linear-gradient(#0a246a,#3a6ea5);color:#fff;padding:6px 10px;font-weight:bold;font-size:14px}
 .sub{background:#ece9d8;border-bottom:1px solid #888;padding:3px 10px;font-size:11px}
 .box{background:#fff;border:2px inset #999;margin:14px;padding:12px;max-width:760px}
 table{border-collapse:collapse;width:100%} td,th{border:1px solid #999;padding:4px 6px;text-align:left}
 th{background:#c0c0c0} input,select,textarea{font-family:inherit;font-size:12px;border:1px solid #7f9db9;padding:2px}
 button{font-family:inherit;font-size:12px;padding:2px 12px;background:#ece9d8;border:2px outset #fff}
 .warn{color:#a00;font-weight:bold} .ok{color:#060;font-weight:bold;font-size:14px}
 marquee{color:#a00}
</style></head><body>
<div class="top">NBRS &mdash; National Bank Reconciliation System v2.3 (Demo)</div>
<div class="sub"><marquee scrollamount="3">Notice: Disputes above Rs. 5,000 require reference of approving officer. Session timeout 10 min. Best viewed in Internet Explorer 6.</marquee></div>
${body}
</body></html>`;

function authed(req: express.Request) {
  const c = (req.headers.cookie || "").match(/nbrs_sid=([A-Z0-9-]+)/);
  return c && sessions.has(c[1]);
}

export function legacyPortalRouter() {
  const r = express.Router();
  r.use(express.urlencoded({ extended: false }));

  r.get("/", (req, res) => {
    if (authed(req)) return res.redirect("/legacy-portal/search");
    res.send(page("Login", `<div class="box"><h3>Officer Login</h3>
      <form method="post" action="/legacy-portal/login">
      <table style="width:auto"><tr><td>User ID</td><td><input id="userid" name="userid"></td></tr>
      <tr><td>Password</td><td><input id="password" name="password" type="password"></td></tr>
      <tr><td></td><td><button id="login-btn" type="submit">Login &raquo;</button></td></tr></table></form>
      <p style="color:#666">Authorised personnel only. All activity is logged.</p></div>`));
  });

  r.post("/login", (req, res) => {
    if (req.body.userid === PORTAL_USER && req.body.password === PORTAL_PASS) {
      const sid = uid("SID");
      sessions.add(sid);
      res.setHeader("Set-Cookie", `nbrs_sid=${sid}; Path=/legacy-portal; HttpOnly`);
      return res.redirect("/legacy-portal/search");
    }
    res.send(page("Login failed", `<div class="box"><p class="warn">Invalid credentials.</p><a href="/legacy-portal/">Back</a></div>`));
  });

  r.get("/search", (req, res) => {
    if (!authed(req)) return res.redirect("/legacy-portal/");
    const utr = String(req.query.utr || "").trim();
    let result = "";
    if (utr) {
      const t = db.transactions.find((x) => x.utr === utr);
      result = t
        ? `<h4>Search result</h4><table><tr><th>UTR</th><th>Amount</th><th>Payee</th><th>Remitter Bank</th><th>Status</th><th>Txn Time</th><th>Action</th></tr>
           <tr><td>${t.utr}</td><td>Rs. ${t.amount.toLocaleString("en-IN")}</td><td>${t.payeeName}</td><td>${t.payerBank}</td><td>${t.senderStatus}${t.debited ? " (debited)" : ""}</td>
           <td>${new Date(t.timestamp).toLocaleString("en-IN")}</td>
           <td><a id="raise-dispute-link" href="/legacy-portal/dispute?utr=${t.utr}">Raise Dispute</a></td></tr></table>`
        : `<p class="warn">No record found for UTR ${utr}</p>`;
    }
    res.send(page("Search", `<div class="box"><h3>Transaction Enquiry</h3>
      <form method="get" action="/legacy-portal/search">UTR No: <input id="utr-input" name="utr" value="${utr}" size="20">
      <button id="search-btn" type="submit">Search</button></form><br>${result}
      <p><a href="/legacy-portal/disputes">View filed disputes</a></p></div>`));
  });

  r.get("/dispute", (req, res) => {
    if (!authed(req)) return res.redirect("/legacy-portal/");
    const t = db.transactions.find((x) => x.utr === String(req.query.utr));
    if (!t) return res.send(page("Dispute", `<div class="box warn">Invalid UTR</div>`));
    res.send(page("Raise Dispute", `<div class="box"><h3>Raise Chargeback / Dispute</h3>
      <form method="post" action="/legacy-portal/dispute">
      <input type="hidden" name="utr" value="${t.utr}">
      <table><tr><td>UTR</td><td>${t.utr}</td></tr><tr><td>Amount</td><td>Rs. ${t.amount.toLocaleString("en-IN")}</td></tr>
      <tr><td>Dispute Type</td><td><select id="dispute-type" name="type">
        <option value="">-- select --</option><option value="DEBIT_NO_CREDIT">Debited but beneficiary not credited</option>
        <option value="DUPLICATE">Duplicate debit</option><option value="FRAUD">Unauthorised / Fraud</option></select></td></tr>
      <tr><td>Approving Officer Ref</td><td><input id="approver-ref" name="approver" size="24"></td></tr>
      <tr><td>Remarks</td><td><textarea id="remarks" name="remarks" rows="3" cols="50"></textarea></td></tr>
      <tr><td></td><td><button id="submit-dispute" type="submit">Submit Dispute</button></td></tr></table></form></div>`));
  });

  r.post("/dispute", (req, res) => {
    if (!authed(req)) return res.redirect("/legacy-portal/");
    const t = db.transactions.find((x) => x.utr === req.body.utr);
    if (!t || !req.body.type) return res.send(page("Error", `<div class="box warn">Missing fields.</div>`));
    if (t.amount > 5000 && !req.body.approver) return res.send(page("Error", `<div class="box warn">Approving officer reference mandatory for amount above Rs. 5,000.</div>`));
    const ref = "NBRS" + Math.floor(1e8 + Math.random() * 9e8);
    db.portalDisputes.push({ ref, utr: t.utr, amount: t.amount, reason: `${req.body.type}: ${req.body.remarks || ""}`, filedAt: new Date().toISOString(), filedBy: req.body.approver || PORTAL_USER });
    res.send(page("Dispute Filed", `<div class="box"><p class="ok">Dispute registered successfully.</p>
      <p>Reference No: <b id="dispute-ref">${ref}</b></p><p>Expected resolution: T+5 working days.</p>
      <a href="/legacy-portal/search">New search</a></div>`));
  });

  r.get("/disputes", (req, res) => {
    if (!authed(req)) return res.redirect("/legacy-portal/");
    const rows = db.portalDisputes.map((d) => `<tr><td>${d.ref}</td><td>${d.utr}</td><td>Rs. ${d.amount.toLocaleString("en-IN")}</td><td>${d.reason}</td><td>${d.filedBy}</td><td>${new Date(d.filedAt).toLocaleString("en-IN")}</td></tr>`).join("");
    res.send(page("Disputes", `<div class="box"><h3>Filed Disputes</h3><table><tr><th>Ref</th><th>UTR</th><th>Amount</th><th>Reason</th><th>Filed by</th><th>At</th></tr>${rows || "<tr><td colspan=6>None</td></tr>"}</table>
      <p><a href="/legacy-portal/search">Back</a></p></div>`));
  });

  return r;
}

export const PORTAL_CREDENTIALS = { user: PORTAL_USER, pass: PORTAL_PASS };
