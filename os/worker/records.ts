// The generic records API: list, read, create, change and delete any of the
// product's entities, plus CSV export, imports and search. Access follows
// the entity's module; products (and the clinic core) add their own rules
// through hooks, and say which records search looks in.

import { Hono } from "hono";
import { entitiesIn, protectedOf } from "../shared/entities.ts";
import { cleanRecord, type EntityDef } from "../shared/schema.ts";
import type { Me } from "../shared/api.ts";
import { createRec, defOf, deleteRec, listRecs, mustGet, updateRec, withNames } from "./db.ts";
import { can, me, need, needAdmin, product, todayOf, type AppEnv, type Ctx } from "./context.ts";
import { bad, body, HttpError } from "./http.ts";
import type { Hooks } from "./hooks.ts";
import { billingHooks } from "./billing.ts";
import { serverOf } from "./products.ts";
import type { Env } from "./env.ts";

/** Invoices' and payments' rules, then the product's own (appointments' clash checks, filings' sign-off...). */
const hookFor = (env: Env, name: string): Hooks | undefined => serverOf(env).hooks[name] ?? billingHooks[name];

export function entityFor(c: Ctx, name: string): EntityDef {
  if (!entitiesIn(product(c.env).id).includes(name)) throw new HttpError(404, "There's no such kind of record here.");
  return defOf(name, c.env.DB);
}

const adminOnly = (def: EntityDef) => def.module === "settings" || def.module === "team";

/** Anyone signed in can read the price list, dentists and chairs; modules decide the rest. */
export function canRead(c: Ctx, def: EntityDef): Me {
  return adminOnly(def) ? me(c) : need(c, def.module);
}

export function canWrite(c: Ctx, def: EntityDef): Me {
  return adminOnly(def) ? needAdmin(c) : need(c, def.module, "edit");
}

/** Fields that need a module the role doesn't have (at this level). */
const guardedFields = (c: Ctx, def: EntityDef, level: "view" | "edit") => def.fields.filter((f) => f.module && !can(c, f.module, level)).map((f) => f.key);

/** A record without the fields this role may not see. */
function redact<T extends { data: unknown }>(c: Ctx, def: EntityDef, rec: T): T {
  const hide = guardedFields(c, def, "view");
  if (!hide.length || !rec.data || typeof rec.data !== "object") return rec;
  const data = { ...(rec.data as Record<string, unknown>) };
  for (const k of hide) delete data[k];
  return { ...rec, data };
}

/** Generic writes can't set numbers, totals paid or sign-offs, or fields the role may not change. */
function strip(c: Ctx, def: EntityDef, input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const blocked = new Set([...def.fields.filter((f) => f.readOnly).map((f) => f.key), ...protectedOf(product(c.env).id, def.name), ...guardedFields(c, def, "edit")]);
  for (const [k, v] of Object.entries(input)) if (!blocked.has(k)) out[k] = v;
  return out;
}

export async function createOne(c: Ctx, def: EntityDef, input: Record<string, unknown>, u: Me) {
  const data = await withNames(c.env.DB, def, strip(c, def, input));
  const hook = hookFor(c.env, def.name)?.create;
  return redact(c, def, await (hook ? hook(c.env, data, u) : createRec(c.env.DB, def.name, data, { user: u.id, today: todayOf(c.env) })));
}

export const records = new Hono<AppEnv>();

records.get("/:entity", async (c) => {
  const def = entityFor(c, c.req.param("entity"));
  canRead(c, def);
  const q = c.req.query();
  const list = (v?: string) => (v ? v.split(",").filter(Boolean) : undefined);
  const match = Object.fromEntries(Object.entries(q).filter(([k]) => k.startsWith("f.")).map(([k, v]) => [k.slice(2), v]));
  const page = await listRecs(c.env.DB, def.name, {
      parent: q.parent || null,
      ref: q.ref || null,
      status: list(q.status),
      notStatus: list(q.not),
      ids: list(q.ids),
      match,
      from: q.from || null,
      to: q.to || null,
      startFrom: q.startFrom || null,
      startTo: q.startTo || null,
      q: q.q || null,
      sort: q.sort || null,
      limit: Number(q.limit) || 100,
      offset: Number(q.offset) || 0,
    });
  return c.json({ ...page, items: page.items.map((r) => redact(c, def, r)) });
});

records.get("/:entity/:id", async (c) => {
  const def = entityFor(c, c.req.param("entity"));
  canRead(c, def);
  return c.json(redact(c, def, await mustGet(c.env.DB, c.req.param("id"), def.name)));
});

records.post("/:entity", async (c) => {
  const def = entityFor(c, c.req.param("entity"));
  const u = canWrite(c, def);
  return c.json(await createOne(c, def, await body(c.req.raw, 400_000), u), 201);
});

records.patch("/:entity/:id", async (c) => {
  const def = entityFor(c, c.req.param("entity"));
  const u = canWrite(c, def);
  const id = c.req.param("id");
  await mustGet(c.env.DB, id, def.name);
  const patch = await withNames(c.env.DB, def, strip(c, def, await body(c.req.raw, 400_000)));
  const hook = hookFor(c.env, def.name)?.update;
  return c.json(redact(c, def, hook ? await hook(c.env, id, patch, u) : await updateRec(c.env.DB, def.name, id, patch, { user: u.id, today: todayOf(c.env) })));
});

records.delete("/:entity/:id", async (c) => {
  const def = entityFor(c, c.req.param("entity"));
  const u = canWrite(c, def);
  const id = c.req.param("id");
  const hook = hookFor(c.env, def.name)?.remove;
  if (hook) await hook(c.env, id, u);
  else await deleteRec(c.env.DB, def.name, id, { user: u.id });
  return c.json({ ok: true });
});

// ---------- Import ----------

/**
 * Rows already mapped to fields in the browser (from Excel or CSV). With
 * dryRun, nothing is saved: every row is checked and the problems listed.
 * Otherwise the valid rows are saved and the rest reported.
 */
export const imports = new Hono<AppEnv>();

imports.post("/:entity", async (c) => {
  const def = entityFor(c, c.req.param("entity"));
  const u = canWrite(c, def);
  const { rows, dryRun, defaults } = await body<{ rows?: Record<string, unknown>[]; dryRun?: boolean; defaults?: Record<string, unknown> }>(c.req.raw, 4_000_000);
  if (!Array.isArray(rows) || !rows.length) throw bad("There are no rows to import.");
  if (rows.length > 2000) throw bad("Import 2,000 rows or fewer at a time.");
  const errors: { row: number; field: string; message: string }[] = [];
  const ok: { row: number; input: Record<string, unknown> }[] = [];
  for (const [i, raw] of rows.entries()) {
    const input = strip(c, def, { ...defaults, ...raw });
    const res = cleanRecord(def, input);
    if (!res.ok) errors.push({ row: i + 1, field: res.error.field, message: res.error.message });
    else ok.push({ row: i + 1, input });
  }
  if (dryRun) return c.json({ ok: ok.length, errors: errors.slice(0, 200), total: rows.length });
  let created = 0;
  for (const { row, input } of ok) {
    try {
      await createOne(c, def, input, u);
      created++;
    } catch (err) {
      errors.push({ row, field: err instanceof HttpError ? (err.field ?? "") : "", message: err instanceof Error ? err.message : "Couldn't save this row." });
    }
  }
  return c.json({ created, errors: errors.slice(0, 200), total: rows.length });
});

// ---------- Export ----------

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : Array.isArray(v) ? v.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x))).join("; ") : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const exportsApi = new Hono<AppEnv>();

/** One kind of record as CSV, for Excel. Money is in rupees. */
exportsApi.get("/:entity", async (c) => {
  const def = entityFor(c, c.req.param("entity").replace(/\.csv$/, ""));
  canRead(c, def);
  const hide = new Set(guardedFields(c, def, "view"));
  const fields = def.fields.filter((f) => !f.hidden && f.type !== "json" && !hide.has(f.key));
  const rows: string[] = [["id", ...fields.map((f) => f.label), "Created", "Updated"].map(csvCell).join(",")];
  for (let offset = 0; ; offset += 2000) {
    const { items } = await listRecs(c.env.DB, def.name, { limit: 2000, offset });
    for (const r of items) {
      const d = r.data as Record<string, unknown>;
      rows.push([r.id, ...fields.map((f) => (f.type === "money" && typeof d[f.key] === "number" ? ((d[f.key] as number) / 100).toFixed(2) : f.type === "items" ? JSON.stringify(d[f.key] ?? []) : d[f.key])), r.created_at, r.updated_at].map(csvCell).join(","));
    }
    if (items.length < 2000) break;
  }
  return new Response(`\uFEFF${rows.join("\n")}\n`, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${def.plural.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${todayOf(c.env)}.csv"`, "cache-control": "no-store" } });
});

/** Everything in the install as one JSON file: the owner's backup. */
exportsApi.get("/", async (c) => {
  needAdmin(c);
  const db = c.env.DB;
  const all = async (sql: string) => (await db.prepare(sql).all()).results;
  const backup = {
    exported_at: new Date().toISOString(),
    product: product(c.env).id,
    settings: await all("SELECT key, value, updated_at FROM settings"),
    users: await all("SELECT id, email, name, role, status, phone, link_id, created_at, last_login_at FROM users"),
    records: await all("SELECT id, entity, data, created_at, updated_at, created_by, deleted_at FROM records"),
    files: await all("SELECT id, name, type, size, entity, entity_id, created_at FROM files"),
    conversations: await all("SELECT id, phone, name, entity, entity_id, last_at FROM conversations"),
    messages: await all("SELECT id, conversation_id, direction, kind, body, status, created_at FROM messages"),
    queue: await all("SELECT id, kind, title, detail, status, created_at, resolved_at, outcome FROM queue"),
    audit: await all("SELECT id, at, user_id, action, entity, entity_id, summary FROM audit ORDER BY at DESC LIMIT 20000"),
  };
  return new Response(JSON.stringify(backup), { headers: { "content-type": "application/json", "content-disposition": `attachment; filename="backup-${product(c.env).id}-${todayOf(c.env)}.json"`, "cache-control": "no-store" } });
});

// ---------- Search ----------

export const search = new Hono<AppEnv>();

search.get("/", async (c) => {
  me(c);
  const q = (c.req.query("q") ?? "").trim();
  if (q.length < 2) return c.json({ results: [] });
  const results: { entity: string; label: string; items: { id: string; title: string; status: string | null; day: string | null; parent_id: string | null }[] }[] = [];
  for (const name of serverOf(c.env).search) {
    const def = defOf(name, c.env.DB);
    try {
      canRead(c, def);
    } catch {
      continue;
    }
    const { items } = await listRecs(c.env.DB, name, { q, limit: 6 });
    if (items.length) results.push({ entity: name, label: def.plural, items: items.map((r) => ({ id: r.id, title: r.title, status: r.status, day: r.day, parent_id: r.parent_id })) });
  }
  return c.json({ results });
});
