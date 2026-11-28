// Helpers for demo data: a seeded random generator (every reset gives the
// same business, shifted to today), batched records, numbering and users.

import { fyOf } from "../../shared/dates.ts";
import { bulkInsert, setCounter } from "../db.ts";
import { uid } from "../http.ts";

export type Rng = ReturnType<typeof rng>;

export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!,
    chance: (p: number) => next() < p,
    weighted: <T>(xs: readonly (readonly [T, number])[]): T => {
      const total = xs.reduce((s, [, w]) => s + w, 0);
      let r = next() * total;
      for (const [x, w] of xs) if ((r -= w) <= 0) return x;
      return xs[xs.length - 1]![0];
    },
    digits: (n: number) => Array.from({ length: n }, () => Math.floor(next() * 10)).join(""),
  };
}

export interface Item {
  entity: string;
  id: string;
  data: Record<string, unknown>;
  created_at?: string;
}

/** Records to insert together, in order. */
export class Batch {
  items: Item[] = [];
  add(entity: string, data: Record<string, unknown>, o: { id?: string; at?: string } = {}): string {
    const id = o.id ?? uid(`${entity.slice(0, 3)}_`);
    this.items.push({ entity, id, data, created_at: o.at });
    return id;
  }
  get(id: string): Item | undefined {
    return this.items.find((x) => x.id === id);
  }
  async save(db: D1Database): Promise<void> {
    await bulkInsert(db, this.items);
    this.items = [];
  }
}

/** Numbers like the platform gives them (P-0001, INV/26-27/0001), with the counters to match. */
export class Numberer {
  counts = new Map<string, number>();
  next(prefix: string, date?: string): string {
    const key = date ? `${prefix}:${fyOf(date)}` : prefix;
    const n = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, n);
    const v = String(n).padStart(4, "0");
    return date ? `${prefix}/${fyOf(date)}/${v}` : `${prefix}-${v}`;
  }
  async save(db: D1Database): Promise<void> {
    for (const [k, v] of this.counts) await setCounter(db, k, v);
  }
}

export interface DemoUser {
  role: string;
  name: string;
  email: string;
  phone?: string;
  link_id?: string | null;
}

/** Demo staff keep the same ids across resets, so signed-in sessions survive one. */
export async function seedUsers(db: D1Database, users: DemoUser[]): Promise<Record<string, string>> {
  await db.prepare("DELETE FROM users WHERE id LIKE 'u_demo_%'").run();
  const ids: Record<string, string> = {};
  const seen: Record<string, number> = {};
  const base = Date.parse("2026-01-01T00:00:00Z");
  for (const [i, u] of users.entries()) {
    seen[u.role] = (seen[u.role] ?? 0) + 1;
    const id = `u_demo_${u.role}${seen[u.role]! > 1 ? seen[u.role] : ""}`;
    ids[seen[u.role]! > 1 ? `${u.role}${seen[u.role]}` : u.role] = id;
    await db
      .prepare("INSERT OR REPLACE INTO users (id, email, name, role, status, phone, link_id, created_at) VALUES (?, ?, ?, ?, 'active', ?, ?, ?)")
      .bind(id, u.email, u.name, u.role, u.phone ?? "", u.link_id ?? null, new Date(base + i * 60_000).toISOString())
      .run();
  }
  return ids;
}

/** A timestamp some days back, at a local hour (stored as UTC, India is +5:30). */
export function stamp(day: string, hhmm = "10:00"): string {
  return new Date(Date.parse(`${day}T${hhmm}:00+05:30`)).toISOString();
}
