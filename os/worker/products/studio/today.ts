// Studio OS's Today at /api/studio/today: only counts the data gives, and
// only what the person's role may see. What's waiting in Needs a person
// counts the items their role can open (as the menu does), unread WhatsApp
// counts chats with unread messages (as the menu's badge does), and money
// goes only to roles with Billing. The dashboard (task 19) adds the
// client work as its records arrive.
import { Hono } from "hono";
import { can, need, todayOf, type AppEnv } from "../../context.ts";
import { openCounts } from "../../queue.ts";
import { basicToday } from "../../today.ts";

export interface StudioToday {
  today: string;
  /** Open items in Needs a person that this role can open; null without Needs a person. */
  queue: { open: number; urgent: number } | null;
  /** WhatsApp chats with unread messages; null without WhatsApp. */
  unread: number | null;
  /** Null without Billing. Paise: issued invoices not paid in full and what's left on them, today's payments and the last 7 days'. */
  billing: { open_invoices: number; outstanding: number; collected: number; week: { payments: number; amount: number } } | null;
}

export const todayApi = new Hono<AppEnv>();

todayApi.get("/today", async (c) => {
  need(c, "dashboard");
  const env = c.env;
  const chats = can(c, "messages");
  const [queue, unread, money] = await Promise.all([
    can(c, "queue") ? openCounts(c) : null,
    chats ? env.DB.prepare("SELECT COUNT(*) AS n FROM conversations WHERE unread > 0").first<{ n: number }>() : null,
    can(c, "billing") ? basicToday(env) : null,
  ]);
  const out: StudioToday = {
    today: todayOf(env),
    queue,
    unread: chats ? (unread?.n ?? 0) : null,
    billing: money ? { open_invoices: money.open_invoices, outstanding: money.outstanding, collected: money.collected, week: money.week } : null,
  };
  return c.json(out);
});
