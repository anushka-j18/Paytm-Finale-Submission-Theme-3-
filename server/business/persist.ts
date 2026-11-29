/**
 * Supabase Postgres persistence (write-through).
 * The in-memory db stays the fast working copy that the tools use; every change
 * is flushed to real tables shortly after, and the db is re-loaded from Postgres
 * on startup. If Postgres is unreachable the demo keeps working in memory.
 */
import pg from "pg";
import { db, resetDb, SEED_VERSION } from "./db";
import { seedCases } from "./cases";
import { ops } from "./ops";

type Row = { id: string; cols: Record<string, any>; data: any };
interface TableDef { ddl: string; rows: () => Row[] }

const TABLES: Record<string, TableDef> = {
  customers: {
    ddl: "name text, phone text, tier text, wallet_balance numeric, kyc_status text, frozen boolean",
    rows: () => db.customers.map((c) => ({ id: c.id, cols: { name: c.name, phone: c.phone, tier: c.tier, wallet_balance: c.walletBalance, kyc_status: c.kyc.status, frozen: c.frozen }, data: c })),
  },
  merchants: {
    ddl: "business_name text, owner_name text, city text, soundbox_status text, settlement_status text",
    rows: () => db.merchants.map((m) => ({ id: m.id, cols: { business_name: m.businessName, owner_name: m.ownerName, city: m.city, soundbox_status: m.soundbox.status, settlement_status: m.settlement.status }, data: m })),
  },
  transactions: {
    ddl: "utr text, type text, amount numeric, payer_name text, payee_name text, payee_merchant_id text, sender_status text, debited boolean, txn_time timestamptz, demo boolean",
    rows: () => db.transactions.map((t) => ({ id: t.id, cols: { utr: t.utr, type: t.type, amount: t.amount, payer_name: t.payerName, payee_name: t.payeeName, payee_merchant_id: t.payeeMerchantId || null, sender_status: t.senderStatus, debited: t.debited, txn_time: t.timestamp, demo: true }, data: t })),
  },
  merchant_credits: {
    ddl: "merchant_id text, utr text, amount numeric, credited_at timestamptz, settlement_batch text, demo boolean",
    rows: () => db.merchantCredits.map((c) => ({ id: c.id, cols: { merchant_id: c.merchantId, utr: c.utr, amount: c.amount, credited_at: c.creditedAt, settlement_batch: c.settlementBatch, demo: true }, data: c })),
  },
  reversals: {
    ddl: "ref text, txn_id text, utr text, amount numeric, status text, initiated_by text, initiated_at timestamptz, confirmed_at timestamptz, demo boolean",
    rows: () => db.reversals.map((r) => ({ id: r.id, cols: { ref: r.ref, txn_id: r.txnId, utr: r.utr, amount: r.amount, status: r.status, initiated_by: r.initiatedBy, initiated_at: r.initiatedAt, confirmed_at: r.confirmedAt || null, demo: true }, data: r })),
  },
  complaints: {
    ddl: "ref text unique, kind text, category text, status text, queue text, merchant_id text, merchant_name text, customer_id text, customer_name text, utr text, txn_id text, amount numeric, verification_result text, assigned_to text, next_action text, expected_by timestamptz, escalate_by timestamptz, created_at timestamptz, last_updated timestamptz, demo boolean",
    rows: () => db.cases.map((c) => ({ id: c.id, cols: { ref: c.ref, kind: c.kind, category: c.category, status: c.status, queue: c.queue, merchant_id: c.merchantId || null, merchant_name: c.merchantName || null, customer_id: c.customerId || null, customer_name: c.customerName || null, utr: c.utr || null, txn_id: c.txnId || null, amount: c.amount ?? null, verification_result: c.verification?.result || null, assigned_to: c.assignedTo || null, next_action: c.nextAction, expected_by: c.expectedBy || null, escalate_by: c.escalateBy || null, created_at: c.createdAt, last_updated: c.updatedAt, demo: true }, data: c })),
  },
  case_events: {
    ddl: "case_id text, case_ref text, at timestamptz, type text, text text, by_actor text",
    rows: () => db.caseEvents.map((e) => ({ id: e.id, cols: { case_id: e.caseId, case_ref: e.caseRef, at: e.at, type: e.type, text: e.text, by_actor: e.by }, data: e })),
  },
  evidence: {
    ddl: "case_id text, owner_kind text, owner_id text, kind text, file_name text, extracted_utr text, extracted_verified boolean, uploaded_at timestamptz",
    rows: () => db.evidence.map((e) => ({ id: e.id, cols: { case_id: e.caseId || null, owner_kind: e.owner.kind, owner_id: e.owner.id, kind: e.kind, file_name: e.fileName || null, extracted_utr: e.extracted?.utr || null, extracted_verified: false, uploaded_at: e.uploadedAt }, data: e })),
  },
  monitors: {
    ddl: "case_id text, txn_id text, active boolean, attempts integer, interval_sec integer, next_check_at timestamptz, stopped_reason text",
    rows: () => db.monitors.map((m) => ({ id: m.id, cols: { case_id: m.caseId, txn_id: m.txnId, active: m.active, attempts: m.attempts, interval_sec: m.intervalSec, next_check_at: m.nextCheckAt, stopped_reason: m.stoppedReason || null }, data: m })),
  },
  tickets: {
    ddl: "status text, channel text, subject_name text, resolved_by text, outcome text, refunded numeric, pipeline numeric, started_at timestamptz, resolved_at timestamptz",
    rows: () => db.tickets.map((t) => ({ id: t.id, cols: { status: t.status, channel: t.channel, subject_name: t.subject?.name || null, resolved_by: t.resolvedBy || null, outcome: t.outcome || null, refunded: t.impact.refunded, pipeline: t.impact.pipeline, started_at: t.startedAt, resolved_at: t.resolvedAt || null }, data: t })),
  },
  sales_leads: {
    ddl: "merchant_id text, business_name text, product text, amount numeric, interest text, created_at timestamptz",
    rows: () => db.leads.map((l) => ({ id: l.id, cols: { merchant_id: l.merchantId, business_name: l.businessName, product: l.product, amount: l.amount, interest: l.interest, created_at: l.createdAt }, data: l })),
  },
  notifications: {
    ddl: "channel text, recipient text, message text, proactive boolean, sent_at timestamptz, recipient_kind text, recipient_id text, case_ref text, trigger text, delivery text",
    rows: () => db.notifications.map((n) => ({ id: n.id, cols: { channel: n.channel, recipient: n.to, message: n.message, proactive: n.proactive, sent_at: n.sentAt, recipient_kind: n.recipient?.kind || null, recipient_id: n.recipient?.id || null, case_ref: n.caseRef || null, trigger: n.trigger || null, delivery: n.delivery }, data: n })),
  },
  portal_disputes: {
    ddl: "utr text, amount numeric, reason text, filed_by text, filed_at timestamptz",
    rows: () => db.portalDisputes.map((d) => ({ id: d.ref, cols: { utr: d.utr, amount: d.amount, reason: d.reason, filed_by: d.filedBy, filed_at: d.filedAt }, data: d })),
  },
  technician_bookings: {
    ddl: "merchant_id text, slot text, issue text, created_at timestamptz",
    rows: () => db.technicianBookings.map((b) => ({ id: b.id, cols: { merchant_id: b.merchantId, slot: b.slot, issue: b.issue, created_at: b.createdAt }, data: b })),
  },
  approvals: {
    ddl: "status text, action text, amount numeric, reason text, decided_by text, created_at timestamptz, decided_at timestamptz",
    rows: () => ops.approvals.map((a) => ({ id: a.id, cols: { status: a.status, action: a.action, amount: a.amount, reason: a.reason, decided_by: a.decidedBy || null, created_at: a.createdAt, decided_at: a.decidedAt || null }, data: a })),
  },
  escalations: {
    ddl: "status text, priority text, reason text, customer_name text, taken_by text, created_at timestamptz",
    rows: () => ops.escalations.map((e) => ({ id: e.id, cols: { status: e.status, priority: e.priority, reason: e.reason, customer_name: e.customerName || null, taken_by: e.takenBy || null, created_at: e.createdAt }, data: e })),
  },
  audit_log: {
    ddl: "at timestamptz, kind text, tier text, rule text, title text, detail text, session_id text, ticket_id text, action text, reason text, confidence numeric, approver text",
    rows: () => ops.audit.map((e) => ({ id: e.id, cols: { at: e.at, kind: e.kind, tier: e.tier || null, rule: e.rule || null, title: e.title, detail: e.detail || null, session_id: e.sessionId || null, ticket_id: e.ticketId || null, action: e.action || null, reason: e.reason || null, confidence: e.confidence ?? null, approver: e.approver || null }, data: e })),
  },
  conversations: {
    ddl: "title text, persona_role text, persona_account text, message_count integer, created_at timestamptz, last_updated timestamptz",
    rows: () => db.conversations.map((c) => ({ id: c.id, cols: { title: c.title, persona_role: c.persona.role, persona_account: c.persona.accountId || null, message_count: c.messages.length, created_at: c.createdAt, last_updated: c.updatedAt }, data: c })),
  },
  qa_reviews: {
    ddl: "verdict text, reviewer text, note text, sampled_at timestamptz",
    rows: () => ops.qa.map((q) => ({ id: q.ticketId, cols: { verdict: q.verdict || null, reviewer: q.reviewer || null, note: q.note || null, sampled_at: q.sampledAt }, data: q })),
  },
};

const PREFIX = "myraa_";
let pool: pg.Pool | null = null;
let timer: NodeJS.Timeout | null = null;
let flushing = false;
let dirtyAgain = false;
const lastHash = new Map<string, string>(); // skip rows that did not change

export const storage = { mode: "memory" as "memory" | "supabase", lastFlush: null as string | null, error: null as string | null };

export async function initPersistence() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.log("[DB] DATABASE_URL not set — running in memory"); return; }
  try {
    pool = new pg.Pool({
      connectionString: url,
      ssl: { rejectUnauthorized: false },
      max: process.env.VERCEL ? 2 : 3,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: process.env.VERCEL ? 5000 : 30000,
      allowExitOnIdle: !!process.env.VERCEL,
    });
    pool.on("error", (e) => { storage.error = e.message; });
    // Fast path: if already seeded at SEED_VERSION, load immediately without 45 sequential DDL queries
    let fastSeeded = false;
    try {
      const meta = await pool.query(`select data from ${PREFIX}meta where id = 'seed'`);
      if (meta.rows[0]?.data?.version === SEED_VERSION) {
        await loadAll();
        fastSeeded = true;
        console.log("[DB] Loaded state from Supabase");
      }
    } catch {}
    if (!fastSeeded) {
      for (const [name, t] of Object.entries(TABLES)) {
        await pool.query(`create table if not exists ${PREFIX}${name} (id text primary key, ${t.ddl}, data jsonb not null, updated_at timestamptz default now())`);
        for (const col of t.ddl.split(",").map((c) => c.trim())) await pool.query(`alter table ${PREFIX}${name} add column if not exists ${col}`);
      }
      await pool.query(`create table if not exists ${PREFIX}meta (id text primary key, data jsonb not null)`);
      const meta = await pool.query(`select data from ${PREFIX}meta where id = 'seed'`);
      if (meta.rows[0]?.data?.version === SEED_VERSION) {
        await loadAll();
        console.log("[DB] Loaded state from Supabase");
      } else {
        await pool.query(`truncate ${Object.keys(TABLES).map((n) => PREFIX + n).join(", ")}`);
        resetDb(); seedCases();
        await flush();
        await pool.query(`insert into ${PREFIX}meta (id, data) values ('seed', $1) on conflict (id) do update set data = excluded.data`, [JSON.stringify({ version: SEED_VERSION, at: new Date().toISOString() })]);
        console.log(`[DB] Seeded Supabase with DEMO DATA (${SEED_VERSION})`);
      }
    }
    storage.mode = "supabase";
  } catch (e: any) {
    storage.error = e.message;
    pool = null;
    console.error("[DB] Supabase unavailable, running in memory:", e.message);
  }
}

async function loadAll() {
  const get = async (name: string, order = "id") => (await pool!.query(`select data from ${PREFIX}${name} order by ${order}`)).rows.map((r) => r.data);
  db.customers = await get("customers");
  db.merchants = await get("merchants");
  db.transactions = await get("transactions", "txn_time desc");
  db.merchantCredits = await get("merchant_credits", "credited_at");
  db.reversals = await get("reversals", "initiated_at");
  db.cases = await get("complaints", "created_at");
  db.caseEvents = await get("case_events", "at");
  db.evidence = await get("evidence", "uploaded_at");
  db.monitors = await get("monitors", "id");
  db.conversations = await get("conversations", "last_updated");
  db.tickets = await get("tickets", "started_at");
  db.leads = await get("sales_leads", "created_at");
  db.notifications = await get("notifications", "sent_at");
  db.portalDisputes = await get("portal_disputes", "filed_at");
  db.technicianBookings = await get("technician_bookings", "created_at");
  ops.approvals = (await get("approvals", "created_at desc"));
  ops.escalations = (await get("escalations", "created_at desc"));
  ops.audit = (await get("audit_log", "at desc")).slice(0, 500);
  ops.qa = await get("qa_reviews", "sampled_at desc");
  // Approvals tied to calls that no longer exist can't resume a conversation; keep them visible but mark stale.
  for (const a of ops.approvals) if (a.status === "PENDING" && a.sessionId !== "proactive") a.sessionId = "proactive";
  for (const [name, t] of Object.entries(TABLES)) for (const r of t.rows()) lastHash.set(`${name}:${r.id}`, JSON.stringify(r.data));
}

/** Debounced write-through; called on every state change. */
export function schedulePersist() {
  if (!pool) return;
  if (timer) return;
  timer = setTimeout(() => { timer = null; void flush(); }, 700);
}

/** Immediate flush for serverless requests before the HTTP response finishes. */
export async function flushNow() {
  if (!pool) return;
  if (timer) { clearTimeout(timer); timer = null; }
  await flush();
}

/** Reloads a single conversation from Postgres if missing in this warm container. */
export async function ensureConversationLoaded(id: string) {
  if (!pool || db.conversations.some((c) => c.id === id)) return;
  try {
    const { rows } = await pool.query(`select data from ${PREFIX}conversations where id = $1`, [id]);
    if (rows[0]?.data) db.conversations.push(rows[0].data);
  } catch (e: any) {
    storage.error = e.message;
  }
}

async function flush() {
  if (!pool) return;
  if (flushing) { dirtyAgain = true; return; }
  flushing = true;
  try {
    for (const [name, t] of Object.entries(TABLES)) {
      const changed = t.rows().filter((r) => {
        const h = JSON.stringify(r.data);
        if (lastHash.get(`${name}:${r.id}`) === h) return false;
        lastHash.set(`${name}:${r.id}`, h);
        return true;
      });
      if (!changed.length) continue;
      const colNames = Object.keys(changed[0].cols);
      const all = ["id", ...colNames, "data"];
      const values: any[] = [];
      const tuples = changed.map((r, i) => {
        const vals = [r.id, ...colNames.map((c) => r.cols[c]), JSON.stringify(r.data)];
        values.push(...vals);
        return `(${vals.map((_, j) => `$${i * all.length + j + 1}`).join(",")})`;
      });
      const updates = [...colNames, "data"].map((c) => `${c}=excluded.${c}`).join(",");
      await pool.query(`insert into ${PREFIX}${name} (${all.join(",")}) values ${tuples.join(",")} on conflict (id) do update set ${updates}, updated_at=now()`, values);
    }
    storage.lastFlush = new Date().toISOString();
    storage.error = null;
  } catch (e: any) {
    storage.error = e.message;
    lastHash.clear(); // force a full re-write on next flush
    console.error("[DB] flush failed:", e.message);
  } finally {
    flushing = false;
    if (dirtyAgain) { dirtyAgain = false; schedulePersist(); }
  }
}

/** Reset demo: wipe tables and write a fresh seed. */
export async function resetPersistence() {
  resetDb();
  seedCases();
  lastHash.clear();
  if (!pool) return;
  try {
    await pool.query(`truncate ${Object.keys(TABLES).filter((n) => n !== "conversations").map((n) => PREFIX + n).join(", ")}`);
    await flush();
  } catch (e: any) {
    storage.error = e.message;
  }
}

/** Searchable audit log (spec §6): full history in Postgres, or the in-memory window. */
export async function searchAudit(q: string) {
  const needle = q.trim().toLowerCase();
  if (pool && needle) {
    try {
      const { rows } = await pool.query(
        `select data from ${PREFIX}audit_log where title ilike $1 or detail ilike $1 or rule ilike $1 or action ilike $1 or approver ilike $1 or ticket_id ilike $1 or session_id ilike $1 order by at desc limit 200`,
        [`%${needle}%`],
      );
      return { source: "supabase", results: rows.map((r) => r.data) };
    } catch (e: any) { storage.error = e.message; }
  }
  const results = ops.audit.filter((e) => !needle || JSON.stringify(e).toLowerCase().includes(needle)).slice(0, 200);
  return { source: "memory", results };
}
