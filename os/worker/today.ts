// A placeholder Today for products still being built: what's waiting for a
// person, unread WhatsApp chats and today's money. A product's own Today
// (GET /api/<id>/today) replaces it as the product grows.

import { addDays } from "../shared/dates.ts";
import { listAll } from "./db.ts";
import { todayOf } from "./context.ts";
import type { Env } from "./env.ts";

export interface BasicToday {
  today: string;
  queue: { open: number; urgent: number };
  unread: number;
  /** Paise collected today. */
  collected: number;
  /** Issued invoices not yet paid in full, and what's left on them. */
  open_invoices: number;
  outstanding: number;
  /** Payments in the last 7 days. */
  week: { payments: number; amount: number };
}

export async function basicToday(env: Env): Promise<BasicToday> {
  const today = todayOf(env);
  const [queue, unread, paid, open, week] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS n, SUM(urgent) AS urgent FROM queue WHERE status = 'open'").first<{ n: number; urgent: number | null }>(),
    env.DB.prepare("SELECT COALESCE(SUM(unread), 0) AS n FROM conversations").first<{ n: number }>(),
    listAll<{ amount: number }>(env.DB, "payment", { from: today, to: today }),
    listAll<{ paid: number | null }>(env.DB, "invoice", { status: ["issued", "part_paid"] }),
    listAll<{ amount: number }>(env.DB, "payment", { from: addDays(today, -6), to: today }),
  ]);
  return {
    today,
    queue: { open: queue?.n ?? 0, urgent: queue?.urgent ?? 0 },
    unread: unread?.n ?? 0,
    collected: paid.reduce((s, p) => s + p.data.amount, 0),
    open_invoices: open.length,
    outstanding: open.reduce((s, i) => s + Math.max(0, (i.amount ?? 0) - (i.data.paid ?? 0)), 0),
    week: { payments: week.length, amount: week.reduce((s, p) => s + p.data.amount, 0) },
  };
}
