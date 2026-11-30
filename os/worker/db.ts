// The data layer: settings, records, numbering, the audit log and
// migrations. Every write to a record goes through here, so validation,
// indexed columns, numbering and the audit log are never skipped.

import { ENTITIES, entityOf } from "../shared/entities.ts";
import { cleanRecord, promote, type EntityDef, type Rec } from "../shared/schema.ts";
import { fyOf } from "../shared/dates.ts";
import { HttpError, notFound, nowIso, uid } from "./http.ts";

type Db = D1Database;

// ---------- Settings ----------

export async function getSetting<T>(db: Db, key: string, fallback: T): Promise<T> {
  const row = await db.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first<{ value: string }>();
  if (!row) return fallback;
  try {
    const v = JSON.parse(row.value) as T;
    return fallback && typeof fallback === "object" && !Array.isArray(fallback) && v && typeof v === "object" ? { ...fallback, ...v } : v;
  } catch {
    return fallback;
  }
}

export async function setSetting(db: Db, key: string, value: unknown): Promise<void> {
  await db
    .prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .bind(key, JSON.stringify(value), nowIso())
    .run();
}

// ---------- Records ----------

interface RawRec {
  id: string;
  entity: string;
  parent_id: string | null;
  ref_id: string | null;
  status: string | null;
  title: string;
  day: string | null;
  start_at: string | null;
  end_at: string | null;
  amount: number | null;
  data: string;
  created_at: string;
  updated_at: string;
}

const COLS = "id, entity, parent_id, ref_id, status, title, day, start_at, end_at, amount, data, created_at, updated_at";
const toRec = <T>(r: RawRec): Rec<T> => ({ ...r, data: JSON.parse(r.data) as T });

// Which product each install's database belongs to, so every write is
// checked against that product's own definitions, in its words (worker/
// index.ts tells it on every request and scheduled run).
const products = new WeakMap<Db, string>();

export function bindProduct(db: Db, product: string): void {
  if (products.get(db) !== product) products.set(db, product);
}

/** A kind of record's definition, as the database's product sees it (the shared one before it's known). */
export function defOf(name: string, db?: Db): EntityDef {
  const product = db ? products.get(db) : undefined;
  const def = product ? entityOf(product, name) : ENTITIES[name];
  if (!def) throw new HttpError(404, `There's no such kind of record: ${name}.`);
  return def;
}

export async function getRec<T = Record<string, unknown>>(db: Db, id: string, ent?: string): Promise<Rec<T> | null> {
  const row = await db
    .prepare(`SELECT ${COLS} FROM records WHERE id = ? AND deleted_at IS NULL${ent ? " AND entity = ?" : ""}`)
    .bind(...(ent ? [id, ent] : [id]))
    .first<RawRec>();
  return row ? toRec<T>(row) : null;
}

export async function mustGet<T = Record<string, unknown>>(db: Db, id: string, ent: string): Promise<Rec<T>> {
  const r = await getRec<T>(db, id, ent);
  if (!r) throw notFound(defOf(ent, db).label);
  return r;
}

export interface ListQuery {
  parent?: string | null;
  parents?: string[];
  ref?: string | null;
  status?: string[];
  notStatus?: string[];
  from?: string | null;
  to?: string | null;
  startFrom?: string | null;
  startTo?: string | null;
  q?: string | null;
  ids?: string[];
  /** Exact values of fields in the data (e.g. a document's month). */
  match?: Record<string, string>;
  sort?: string | null;
  limit?: number;
  offset?: number;
}

export async function listRecs<T = Record<string, unknown>>(db: Db, ent: string, q: ListQuery = {}): Promise<{ items: Rec<T>[]; total: number }> {
  const def = defOf(ent, db);
  const where = ["entity = ?", "deleted_at IS NULL"];
  const args: unknown[] = [ent];
  if (q.parent) (where.push("parent_id = ?"), args.push(q.parent));
  // Long lists go as one JSON value: D1 takes at most 100 bound values in a query.
  if (q.parents) {
    if (!q.parents.length) return { items: [], total: 0 };
    where.push("parent_id IN (SELECT value FROM json_each(?))");
    args.push(JSON.stringify(q.parents));
  }
  if (q.ids) {
    if (!q.ids.length) return { items: [], total: 0 };
    where.push("id IN (SELECT value FROM json_each(?))");
    args.push(JSON.stringify(q.ids));
  }
  if (q.ref) (where.push("ref_id = ?"), args.push(q.ref));
  for (const [k, v] of Object.entries(q.match ?? {})) {
    if (!def.fields.some((f) => f.key === k) || !/^[a-z_]+$/.test(k)) continue;
    where.push(`json_extract(data, '$.${k}') = ?`);
    args.push(v);
  }
  if (q.status?.length) (where.push(`status IN (${q.status.map(() => "?").join(",")})`), args.push(...q.status));
  if (q.notStatus?.length) (where.push(`(status IS NULL OR status NOT IN (${q.notStatus.map(() => "?").join(",")}))`), args.push(...q.notStatus));
  if (q.from) (where.push("day >= ?"), args.push(q.from));
  if (q.to) (where.push("day <= ?"), args.push(q.to));
  if (q.startFrom) (where.push("start_at >= ?"), args.push(q.startFrom));
  if (q.startTo) (where.push("start_at < ?"), args.push(q.startTo));
  for (const word of (q.q ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5)) {
    where.push("search LIKE ?");
    args.push(`%${word.replace(/[%_]/g, "")}%`);
  }
  const sort = q.sort ?? def.sort ?? "-updated";
  const order: Record<string, string> = {
    title: "title COLLATE NOCASE ASC",
    "-title": "title COLLATE NOCASE DESC",
    "-updated": "updated_at DESC",
    updated: "updated_at ASC",
    day: "day IS NULL, day ASC, updated_at DESC",
    "-day": "day IS NULL, day DESC, updated_at DESC",
    start: "start_at ASC",
    "-start": "start_at DESC",
    amount: "amount ASC",
    "-amount": "amount DESC",
    "-created": "created_at DESC",
  };
  const limit = Math.min(Math.max(q.limit ?? 200, 1), 2000);
  const offset = Math.max(q.offset ?? 0, 0);
  const w = where.join(" AND ");
  const [rows, count] = await Promise.all([
    db
      .prepare(`SELECT ${COLS} FROM records WHERE ${w} ORDER BY ${order[sort] ?? order["-updated"]} LIMIT ? OFFSET ?`)
      .bind(...args, limit, offset)
      .all<RawRec>(),
    db
      .prepare(`SELECT COUNT(*) AS n FROM records WHERE ${w}`)
      .bind(...args)
      .first<{ n: number }>(),
  ]);
  return { items: rows.results.map((r) => toRec<T>(r)), total: count?.n ?? 0 };
}

export const listAll = async <T = Record<string, unknown>>(db: Db, ent: string, q: ListQuery = {}) => (await listRecs<T>(db, ent, { limit: 2000, ...q })).items;

/** The next number for an entity, per financial year when it asks for that. */
export async function nextNumber(db: Db, def: EntityDef, date: string): Promise<string> {
  const n = def.number!;
  const fy = fyOf(date);
  const counter = n.fy ? `${n.prefix}:${fy}` : n.prefix;
  const row = await db
    .prepare("INSERT INTO counters (name, value) VALUES (?, 1) ON CONFLICT (name) DO UPDATE SET value = value + 1 RETURNING value")
    .bind(counter)
    .first<{ value: number }>();
  const v = String(row?.value ?? 1).padStart(4, "0");
  return n.fy ? `${n.prefix}/${fy}/${v}` : `${n.prefix}-${v}`;
}

const numberDate = (def: EntityDef, data: Record<string, unknown>, o: WriteOpts) => {
  const today = o.today ?? new Date().toISOString().slice(0, 10);
  return def.number?.byToday ? today : String(data.date || today);
};

/** Draft invoices don't take a number; it's given when they're issued, so numbers stay in sequence. */
const needsNumber = (def: EntityDef, data: Record<string, unknown>) => def.number && !data[def.number.key] && !(def.name === "invoice" && data.status === "draft");

export async function audit(db: Db, userId: string | null, action: string, ent: string | null, id: string | null, summary = ""): Promise<void> {
  await db.prepare("INSERT INTO audit (id, at, user_id, action, entity, entity_id, summary) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(uid("a_"), nowIso(), userId, action, ent, id, summary.slice(0, 300)).run();
}

export interface WriteOpts {
  user?: string | null;
  id?: string;
  today?: string;
  /** Skip the audit log (bulk seeding). */
  quiet?: boolean;
}

export async function createRec<T = Record<string, unknown>>(db: Db, ent: string, input: Record<string, unknown>, o: WriteOpts = {}): Promise<Rec<T>> {
  const def = defOf(ent, db);
  const res = cleanRecord(def, input);
  if (!res.ok) throw new HttpError(400, res.error.message, res.error.field);
  const data = res.data;
  if (needsNumber(def, data)) data[def.number!.key] = await nextNumber(db, def, numberDate(def, data, o));
  const p = promote(def, data);
  const id = o.id ?? uid(`${ent.slice(0, 3)}_`);
  const at = nowIso();
  await db
    .prepare(
      `INSERT INTO records (id, entity, parent_id, ref_id, status, title, day, start_at, end_at, amount, search, data, created_at, updated_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, ent, p.parent_id, p.ref_id, p.status, p.title, p.day, p.start_at, p.end_at, p.amount, p.search, JSON.stringify(data), at, at, o.user ?? null)
    .run();
  if (!o.quiet) await audit(db, o.user ?? null, "create", ent, id, p.title);
  return { id, entity: ent, ...p, data: data as T, created_at: at, updated_at: at };
}

/** Creates a record only if its id is new (for generated items like due dates). */
export async function createIfNew(db: Db, ent: string, id: string, input: Record<string, unknown>, o: WriteOpts = {}): Promise<boolean> {
  const exists = await db.prepare("SELECT 1 FROM records WHERE id = ?").bind(id).first();
  if (exists) return false;
  await createRec(db, ent, input, { ...o, id, quiet: true });
  return true;
}

export async function updateRec<T = Record<string, unknown>>(db: Db, ent: string, id: string, patch: Record<string, unknown>, o: WriteOpts = {}): Promise<Rec<T>> {
  const def = defOf(ent, db);
  const cur = await mustGet(db, id, ent);
  const res = cleanRecord(def, patch, cur.data, true);
  if (!res.ok) throw new HttpError(400, res.error.message, res.error.field);
  const data = res.data;
  if (needsNumber(def, data)) data[def.number!.key] = await nextNumber(db, def, numberDate(def, data, o));
  const p = promote(def, data);
  const at = nowIso();
  await db
    .prepare(
      `UPDATE records SET parent_id = ?, ref_id = ?, status = ?, title = ?, day = ?, start_at = ?, end_at = ?, amount = ?, search = ?, data = ?, updated_at = ?
       WHERE id = ? AND entity = ?`,
    )
    .bind(p.parent_id, p.ref_id, p.status, p.title, p.day, p.start_at, p.end_at, p.amount, p.search, JSON.stringify(data), at, id, ent)
    .run();
  if (!o.quiet) {
    const changed = Object.keys(patch).filter((k) => JSON.stringify(patch[k]) !== JSON.stringify(cur.data[k]));
    const label = (k: string) => def.fields.find((f) => f.key === k)?.label ?? k;
    await audit(db, o.user ?? null, "update", ent, id, `${p.title}: ${changed.map(label).join(", ") || "saved"}`);
  }
  return { ...cur, ...p, data: data as T, updated_at: at };
}

/**
 * Fills the names kept beside references (patient_id → patient_name,
 * client_id → client_name, a task's parent_name), so lists never need a join.
 */
export async function withNames(db: Db, def: EntityDef, input: Record<string, unknown>): Promise<Record<string, unknown>> {
  const out = { ...input };
  for (const f of def.fields) {
    if (f.type !== "ref" || !f.ref || !f.key.endsWith("_id")) continue;
    const nameKey = `${f.key.slice(0, -3)}_name`;
    if (!def.fields.some((x) => x.key === nameKey)) continue;
    const id = input[f.key];
    if (typeof id !== "string" || !id) continue;
    const r = await getRec(db, id, f.ref);
    if (!r) throw new HttpError(400, `That ${defOf(f.ref, db).label.toLowerCase()} doesn't exist.`, f.key);
    out[nameKey] = r.title;
  }
  if (def.fields.some((x) => x.key === "parent_name") && typeof input.parent_id === "string" && input.parent_id) {
    const r = await getRec(db, input.parent_id);
    out.parent_name = r?.title ?? "";
    out.parent_entity = r?.entity ?? "";
  }
  return out;
}

/**
 * Many records at once (demo data, imports): validated and indexed like any
 * other write, but in batches, without numbering or the audit log.
 */
export async function bulkInsert(db: Db, items: { entity: string; id?: string; data: Record<string, unknown>; created_at?: string }[], by: string | null = null): Promise<string[]> {
  const ids: string[] = [];
  const stmts: D1PreparedStatement[] = [];
  for (const it of items) {
    const def = defOf(it.entity, db);
    const res = cleanRecord(def, it.data);
    if (!res.ok) throw new HttpError(400, `${def.label} "${String(it.data[def.titleKey] ?? "")}": ${res.error.message}`, res.error.field);
    const p = promote(def, res.data);
    const id = it.id ?? uid(`${it.entity.slice(0, 3)}_`);
    const at = it.created_at ?? nowIso();
    ids.push(id);
    stmts.push(
      db
        .prepare(
          `INSERT INTO records (id, entity, parent_id, ref_id, status, title, day, start_at, end_at, amount, search, data, created_at, updated_at, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, it.entity, p.parent_id, p.ref_id, p.status, p.title, p.day, p.start_at, p.end_at, p.amount, p.search, JSON.stringify(res.data), at, at, by),
    );
  }
  for (let i = 0; i < stmts.length; i += 60) await db.batch(stmts.slice(i, i + 60));
  return ids;
}

/** Sets a numbering counter (after bulk inserts that numbered their own records). */
export async function setCounter(db: Db, name: string, value: number): Promise<void> {
  await db.prepare("INSERT INTO counters (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = MAX(value, excluded.value)").bind(name, value).run();
}

export async function deleteRec(db: Db, ent: string, id: string, o: WriteOpts = {}): Promise<void> {
  const cur = await mustGet(db, id, ent);
  await db.prepare("UPDATE records SET deleted_at = ? WHERE id = ?").bind(nowIso(), id).run();
  if (!o.quiet) await audit(db, o.user ?? null, "delete", ent, id, cur.title);
}

// ---------- Migrations (demos and local development only) ----------

/** SQL files as Vite bundles them: path → text. */
const MIGRATIONS = import.meta.glob("../migrations/*.sql", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export function splitSql(sql: string): string[] {
  return sql
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

let migrated = false;

/**
 * Applies any migrations not yet applied, recording them the way
 * `wrangler d1 migrations apply` does, so the two never clash.
 */
export async function autoMigrate(db: Db): Promise<void> {
  if (migrated) return;
  await db.prepare("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)").run();
  const done = new Set((await db.prepare("SELECT name FROM d1_migrations").all<{ name: string }>()).results.map((r) => r.name));
  for (const [path, sql] of Object.entries(MIGRATIONS).sort(([a], [b]) => a.localeCompare(b))) {
    const name = path.split("/").pop()!;
    if (done.has(name)) continue;
    const stmts = splitSql(sql).map((s) => db.prepare(s));
    stmts.push(db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(name));
    await db.batch(stmts);
  }
  migrated = true;
}
