// Stand-ins for Cloudflare D1 and R2 in tests: D1 is Node's built-in
// SQLite with the real migrations applied; R2 is a map. Enough of each API
// for the Worker. Like D1, binding `undefined` is an error.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

type Value = string | number | null;

class Statement {
  db: DatabaseSync;
  sql: string;
  params: Value[];
  constructor(db: DatabaseSync, sql: string, params: Value[] = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }
  bind(...params: unknown[]) {
    return new Statement(
      this.db,
      this.sql,
      params.map((v, i) => {
        if (v === undefined) throw new Error(`D1_TYPE_ERROR: Type 'undefined' not supported for value ${i + 1} in: ${this.sql.slice(0, 80)}`);
        return typeof v === "boolean" ? (v ? 1 : 0) : (v as Value);
      }),
    );
  }
  async first<T>(col?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    return (col ? row[col] : { ...row }) as T;
  }
  async all<T>() {
    return { results: (this.db.prepare(this.sql).all(...this.params) as Record<string, unknown>[]).map((r) => ({ ...r })) as T[], success: true, meta: {} };
  }
  async run() {
    const r = this.db.prepare(this.sql).run(...this.params);
    return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
}

export function fakeD1() {
  const db = new DatabaseSync(":memory:");
  const dir = join(fileURLToPath(import.meta.url), "../../migrations");
  db.exec("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)");
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".sql")).sort()) {
    db.exec(readFileSync(join(dir, f), "utf8"));
    db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(f);
  }
  const d1 = {
    prepare: (sql: string) => new Statement(db, sql),
    async batch(statements: Statement[]) {
      const out = [];
      db.exec("BEGIN");
      try {
        for (const s of statements) out.push(await s.run());
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
      return out;
    },
    async exec(sql: string) {
      db.exec(sql);
      return { count: 1, duration: 0 };
    },
  };
  return { d1: d1 as unknown as D1Database, db };
}

export function fakeR2() {
  const store = new Map<string, { bytes: Uint8Array; type: string }>();
  const bucket = {
    async put(key: string, value: ArrayBuffer | Uint8Array | string, o?: { httpMetadata?: { contentType?: string } }) {
      const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value instanceof Uint8Array ? value.slice() : new Uint8Array(value.slice(0));
      store.set(key, { bytes, type: o?.httpMetadata?.contentType ?? "application/octet-stream" });
      return { key };
    },
    async get(key: string) {
      const v = store.get(key);
      if (!v) return null;
      return { body: new Blob([v.bytes.slice().buffer]).stream(), arrayBuffer: async () => v.bytes.slice().buffer, httpMetadata: { contentType: v.type } };
    },
    async delete(keys: string | string[]) {
      for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k);
    },
  };
  return Object.assign(bucket as unknown as R2Bucket, { store });
}
