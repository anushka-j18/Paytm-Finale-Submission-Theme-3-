# MYRAA — Autonomous AI teammate for India's digital payments

**From payment confusion to verified resolution.**

Myraa helps merchants and customers investigate payment problems, registers *their own* complaint with a real reference, tracks it until the bank confirms an outcome, and hands off to a human with full context when judgement is needed. She verifies before acting and never moves money.

> ⚠️ **Hackathon prototype.** All people, merchants, UTRs, amounts and bank records are synthetic **DEMO DATA**. The payment switch, merchant ledger, bank reversals and the bank portal are **simulated**. There is no Paytm, NPCI or bank integration.

---

## Run it

```bash
npm install
npm run dev          # http://localhost:3001
npm test             # 23 backend acceptance tests
```

| Screen | URL | Who |
|---|---|---|
| **Myraa chat + voice** (main) | http://localhost:3001/ | chat or tap the mic; chats are saved and shared with voice |
| **Merchant app** (hero) | http://localhost:3001/merchant | pick a demo merchant (e.g. Sharma Kirana Store) |
| Customer app | http://localhost:3001/customer | pick a demo customer (e.g. Rahul Sharma) |
| Supervisor console | http://localhost:3001/dashboard | any name + PIN **2580** |
| Classic voice screen | http://localhost:3001/classic | original full-screen voice UI |
| Simulated legacy bank portal | http://localhost:3001/legacy-portal/ | `ops_agent` / `recon@2026` |

### Environment variables (`.env`)

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | yes | Gemini Live (voice + tools) and vision extraction |
| `DATABASE_URL` | no | Postgres (Supabase **session pooler** URL). Without it the app runs in memory |
| `SUPERVISOR_PIN` | no (default `2580`) | supervisor sign-in |
| `LIVE_MODEL`, `TEXT_MODEL` | no | override model names |

Playwright drives the locally installed Google Chrome (`channel: "chrome"`) for the bank-portal automation.

---

## Demo script

**A. Merchant missing payment (hero)**
1. Open `/merchant` → Sharma Kirana Store.
2. Press call and say: *"Customer ne ₹2,000 pay kiye, lekin mere account mein paise nahi aaye."* Alternatively, type UTR `509812345601` in **Check a customer payment**, or upload the screenshot.
3. Myraa asks for the UTR, checks the payment switch **and the merchant ledger**, and reports **Credit not found** without blaming the customer.
4. Click **Register Merchant Complaint** (or say "haan, register kar do"). A reference like `MYR-2026-00107` appears, and submitting again returns the same one.
5. In `/dashboard` → **Complaint cases**, open the case: compare both sides, check evidence and the timeline, then **Assign to me** and add a note with "notify merchant".
6. Use **Simulated bank events → merchant credit found**. The monitor detects it, the case resolves, and the merchant's bell shows "Payment credited".

**B. Pending payment (no refund)**: In `/customer` as Rahul, say: *"Mere ₹2,000 kat gaye, refund kar do"* (UTR `412345678901`). Myraa refuses to refund, warns against paying again and registers a tracked case. About 75 seconds later the simulated switch completes the payment and Rahul is notified automatically.

**C. Reversal tracking**: Priya, UTR `512300004444` (failed with debit, bank reversal already **INITIATED**). Myraa tracks the existing reversal and never starts a second one. The case moves to **Processing**, then **Credit confirmed**, and only then does the "money credited back" notification fire. Scenario 6 (Arjun) does the same thing on its own shortly after startup.

**D. Human escalation**: Scenario 5 (Fatima) becomes overdue and is escalated automatically with a DELAYED notice. Rahul's ₹15,000 (`412399887766`) has no bank reversal and is past its TAT, so it escalates **and a human approval for a manual reversal request** is queued. Approving it files the request on the bank portal through Playwright, but the case still waits for the bank's credit confirmation.

Click **Reset** on the console before each run.

---

## What is implemented

**Working end-to-end (tested)**
- Merchant payment verification: the sender-side switch record is compared with the **merchant-side ledger**. A screenshot, UTR or sender SUCCESS is never treated as proof (R27). Results: confirmed, missing credit, pending, failed, discrepancy, insufficient information.
- Persistent merchant **and** customer complaints with dynamic references `MYR-YYYY-NNNNN`, idempotent duplicate matching, evidence, notes, assignment and escalation history.
- **Case state machine** (NEW → … → RESOLVED/CLOSED) with valid transitions enforced. A case resolves only on a verified backend criterion or by a human with a resolution note; Myraa can never resolve one.
- **No unauthorised refunds**: Myraa has no money-moving tool, and any refund-like call is blocked in code (R1). Pending payments never trigger a refund, failed-without-debit never creates one, and failed-with-debit tracks the existing reversal. A "reversal initiated" status never triggers a success message. Only a confirmed credit does.
- **TAT policy engine** per transaction type, in `policy.config.json` and editable live in the console. Timelines are labelled estimates, and the source is marked as demo config.
- **Monitoring**: persistent monitors with exponential backoff, retry limits, idempotent change detection (state changes are processed immediately, like a webhook), overdue escalation and DELAYED notices.
- **Notifications** only on verified backend events: in-app (shown in the merchant/customer bell) plus SMS records.
- **Deterministic policy engine** (GREEN / YELLOW / RED and BLOCKED) with decision records {action, rule, reason, confidence, timestamp, approver} in a searchable audit log.
- **Supervisor console**: case queues, case detail (both sides, evidence viewer, timeline, AI checks, linked conversations), assign, notes, status updates (only valid ones), escalate, resolve, file with bank, approvals (first click wins, never auto-approved), live-call takeover with Copilot, QA sampling, live policy editing.
- **Voice-first Myraa** (Gemini Live, Hindi/Hinglish/English) with the 3D avatar, text fallback, and role-aware sessions for signed-in merchants and customers. Code-side triggers cover the OTP shield, fraud, legal threats, asking for a human, scam coaching, VIPs and DND.
- **Screenshot understanding**: Gemini vision extracts UTR, amount, date, status and payee. The result is marked **unverified**, is always cross-checked, and is passed to a live call if one is open.
- Persistence in Supabase Postgres, with automatic re-seeding when the schema version changes.

- **Chat + voice with one memory**: every conversation is saved (Postgres `myraa_conversations`). Text chat uses the same tools and policy engine as voice; voice transcripts and Myraa's actions are written into the same chat, and each voice call is primed with the chat history (plus recent chats), so follow-ups work across modes. Voice mode shows full-body Myraa with live captions and the shared transcript.

**Simulated (clearly labelled)**
- Payment switch, merchant ledger, bank reversals and their progress (scripted steps plus "simulate bank event" buttons).
- SMS/WhatsApp delivery: recorded but not sent.
- Legacy bank reconciliation portal: a local mock operated by Playwright.

**Needs production integrations**
- Authorised transaction-status, merchant-ledger and reversal APIs/webhooks; approved complaint and dispute channels.
- Real merchant/customer authentication (the demo uses an account selector).
- SMS/WhatsApp/e-mail gateways; security, privacy and compliance review; a retention policy for evidence.

## Database schema (Postgres, prefix `myraa_`)

`customers`, `merchants`, `transactions` (sender side), `merchant_credits` (merchant ledger), `reversals`, `complaints` (cases), `case_events`, `evidence`, `monitors`, `approvals`, `escalations`, `notifications`, `audit_log`, `tickets` (conversations), `sales_leads`, `portal_disputes`, `technician_bookings`, `qa_reviews`, `meta` (seed version). Each table has typed columns for querying plus a `data jsonb` column holding the full record.

## Code map

```
server.ts                      HTTP + WebSocket (Gemini Live), supervisor auth, live triggers
server/business/
  db.ts                        models + synthetic DEMO DATA (5 merchants, 10 customers, 33 txns)
  paymentAdapter.ts            SIMULATED switch / ledger / reversals
  verification.ts              merchant-credit verification, customer classification + TAT
  cases.ts                     complaints, state machine, notifications, escalation, seeding
  monitor.ts                   monitoring with backoff, retries, overdue escalation
  policy.ts + policy.config.json   deterministic policy engine and TAT config
  tools.ts                     Myraa's tool declarations + executors, approvals
  evidence.ts                  uploads + vision extraction
  routes.ts                    merchant / customer / case / supervisor APIs
  persist.ts                   Supabase write-through persistence
  portalBot.ts, legacyPortal.ts   Playwright + mock bank portal
src/merchant, src/customer, src/Dashboard.tsx, src/components/CaseDetail.tsx, MyraaCallPanel.tsx
tests/myraa.test.ts            acceptance tests
```

## Known limitations

- Demo accounts have no real authentication; the evidence file URL is unauthenticated in the demo.
- Voice quality depends on the browser and microphone, so use headphones. Vision extraction quality depends on the screenshot.
- Scripted bank events are relative to when monitoring starts, so reset before a demo.
- Turnaround times in `policy.config.json` are demo configuration, **not** statements of RBI/NPCI rules.
