// Jewellery OS's scheduled jobs (the cron runs hourly; each job picks its
// hour). Reminders for the team go to "Needs a person"; messages to
// customers follow their workflow's mode (worker/queue.ts sendBatch), and
// each record is marked so nothing is sent twice.

import { addDays, daysBetween, minutesOf } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { grams, purityOf } from "../../../shared/products/jewellery/pricing.ts";
import { listAll, updateRec } from "../../db.ts";
import { nowOf, todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { queueItem, say } from "../../messaging.ts";
import { sendBatch, type Outgoing } from "../../queue.ts";
import { brandOf, businessOf, firstName } from "../../settings.ts";
import type { JobDef } from "../../products.ts";
import { currentRates, day, hoursSentence, openOn, opensAt, settingsOf, stageLabel, type Cust, type Job, type Order, type Plan, type Repair } from "./core.ts";
import { orderReadyMessage, repairReadyMessage } from "./work.ts";

const openItem = async (env: Env, entity: string, id: string, kind: string) => !!(await env.DB.prepare("SELECT 1 FROM queue WHERE entity = ? AND entity_id = ? AND kind = ? AND status = 'open'").bind(entity, id, kind).first());

/** If today's rates aren't set by opening time, the team is reminded (once a day). */
export async function ratesReminder(env: Env): Promise<number> {
  const now = nowOf(env);
  const s = await settingsOf(env);
  if (!openOn(s.hours, now.date)) return 0;
  const opens = opensAt(s.hours, now.date);
  if (!opens || minutesOf(now.time) < minutesOf(opens)) return 0;
  const cur = await currentRates(env);
  if (cur.today) return 0;
  const already = await env.DB.prepare("SELECT 1 FROM queue WHERE kind = 'rates' AND created_at >= ?").bind(`${now.date}T00:00`).first();
  if (already) return 0;
  await queueItem(env.DB, { kind: "rates", title: "Set today's rates", detail: `The studio opened at ${opens.replace(/^0/, "")}, and today's gold, silver and platinum rates aren't in yet. Prices, bills, quotes and old gold all use them. Set them in Rates.`, urgent: true });
  return 1;
}

/** Orders due in the next three days and repairs due today (or late), for the team. */
export async function dueReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const [orders, repairs] = await Promise.all([listAll<Order>(env.DB, "order", { status: ["active", "on_hold"], to: addDays(today, 3), sort: "day" }), listAll<Repair>(env.DB, "repair", { status: ["received", "with_craftsman"], to: today, sort: "day" })]);
  let n = 0;
  for (const o of orders) {
    if (!o.data.due || (await openItem(env, "order", o.id, "due"))) continue;
    const late = o.data.due < today;
    await queueItem(env.DB, { kind: "due", title: `${o.data.number}, ${o.data.customer_name}'s ${o.data.title.toLowerCase()}, is ${late ? `late: it was due ${day(o.data.due, today)}` : o.data.due === today ? "due today" : `due ${day(o.data.due, today)}`}`, detail: `It's at ${stageLabel(o.data.stage).toLowerCase()}${o.data.approval === "waiting" ? ", with the design waiting for the customer's approval" : ""}. ${late ? "Tell the customer the new date." : "Check it'll be ready, or tell the customer now."}`, entity: "order", entity_id: o.id, urgent: late });
    n++;
  }
  for (const r of repairs) {
    if (!r.data.ready_by || (await openItem(env, "repair", r.id, "due"))) continue;
    const late = r.data.ready_by < today;
    await queueItem(env.DB, { kind: "due", title: `${r.data.number}, ${r.data.customer_name}'s ${r.data.item.toLowerCase()}, is ${late ? `late: it was due ${day(r.data.ready_by, today)}` : "due today"}`, detail: `${r.data.status === "with_craftsman" ? "It's with a craftsman." : "It hasn't been started."} ${late ? "Tell the customer the new date." : "Finish it today, or tell the customer."}`, entity: "repair", entity_id: r.id, urgent: late });
    n++;
  }
  return n;
}

/** Tells customers their order or repair is ready (if nobody has yet), and reminds them once a week on. */
export async function readyMessages(env: Env): Promise<number> {
  const today = todayOf(env);
  const [orders, repairs, s, brand] = await Promise.all([listAll<Order>(env.DB, "order", { status: ["ready"] }), listAll<Repair>(env.DB, "repair", { status: ["ready"] }), settingsOf(env), brandOf(env)]);
  let n = 0;
  for (const o of orders) if (!o.data.ready_told) n += await orderReadyMessage(env, o);
  for (const r of repairs) if (!r.data.ready_told) n += await repairReadyMessage(env, r);
  // A week after the first message, one reminder.
  const items: Outgoing[] = [];
  const due = [...orders.map((o) => ({ entity: "order", id: o.id, customer: o.data.customer_id, told: o.data.ready_told, what: `${o.data.title.toLowerCase()} (${o.data.number})` })), ...repairs.map((r) => ({ entity: "repair", id: r.id, customer: r.data.customer_id, told: r.data.ready_told, what: `${r.data.item.toLowerCase()} (${r.data.number})` }))];
  for (const x of due) {
    if (!x.told || daysBetween(x.told, today) !== 7) continue;
    const c = (await listAll<Cust>(env.DB, "customer", { ids: [x.customer] }))[0];
    if (!c?.data.phone) continue;
    const vars = { name: firstName(c.data.name), what: x.what, studio: brand.name, hours: hoursSentence(s.hours) };
    items.push({ phone: c.data.phone, name: c.data.name, link: { entity: x.entity, id: x.id }, text: await say(env, "jewellery", "ready_reminder", "en", vars), template: { key: "ready_reminder", lang: "en", vars } });
  }
  return n + (await sendBatch(env, "updates", `${items.length} ${items.length === 1 ? "reminder" : "reminders"} that a piece is waiting to be collected`, items));
}

/** Craftsmen's jobs past their due date, for the team. */
export async function jobsOverdue(env: Env): Promise<number> {
  const today = todayOf(env);
  const jobs = await listAll<Job>(env.DB, "job", { status: ["issued"], to: addDays(today, -1), sort: "day" });
  let n = 0;
  for (const j of jobs) {
    if (!j.data.due || (await openItem(env, "job", j.id, "overdue"))) continue;
    await queueItem(env.DB, { kind: "overdue", title: `${j.data.craftsman_name} is ${daysBetween(j.data.due, today)} ${daysBetween(j.data.due, today) === 1 ? "day" : "days"} late with ${j.data.number}`, detail: `${j.data.description}: ${grams(j.data.metal_issued)} of ${purityOf(j.data.purity).label} issued on ${day(j.data.issued, today)}, due back ${day(j.data.due, today)}. Call them for a date.`, entity: "job", entity_id: j.id });
    n++;
  }
  return n;
}

/** Birthday and anniversary greetings, to customers who said yes, once a year. */
export async function greetings(env: Env): Promise<number> {
  const today = todayOf(env);
  const [custs, brand] = await Promise.all([listAll<Cust>(env.DB, "customer", { limit: 2000 }), brandOf(env)]);
  const items: Outgoing[] = [];
  for (const c of custs) {
    if (!c.data.greetings || !c.data.phone) continue;
    const hits = (c.data.occasions ?? []).filter((o) => (o.what === "birthday" || o.what === "anniversary") && !o.who && o.date?.slice(5) === today.slice(5) && o.sent !== today.slice(0, 4));
    for (const o of hits) {
      const lang = c.data.language === "hi" ? "hi" : "en";
      const key = o.what === "birthday" ? "greeting_birthday" : "greeting_anniversary";
      const vars = { name: firstName(c.data.name), studio: brand.name };
      items.push({
        phone: c.data.phone,
        name: c.data.name,
        link: { entity: "customer", id: c.id },
        text: await say(env, "jewellery", key, lang, vars),
        template: { key, lang, vars },
        after: async () => void (await updateRec(env.DB, "customer", c.id, { occasions: c.data.occasions.map((x) => (x.id === o.id ? { ...x, sent: today.slice(0, 4) } : x)) }, { quiet: true })),
      });
    }
  }
  return sendBatch(env, "reminders", `${items.length} birthday and anniversary ${items.length === 1 ? "greeting" : "greetings"}`, items);
}

/** Savings plan instalments due in three days. */
export async function instalmentReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const inThree = addDays(today, 3);
  const [plans, brand, business] = await Promise.all([listAll<Plan>(env.DB, "plan", { status: ["active"] }), brandOf(env), businessOf(env)]);
  const items: Outgoing[] = [];
  for (const p of plans) {
    const next = p.data.instalments.find((i) => !i.paid_on);
    if (!next || next.due !== inThree || next.reminded) continue;
    const c = (await listAll<Cust>(env.DB, "customer", { ids: [p.data.customer_id] }))[0];
    if (!c?.data.phone) continue;
    const lang = c.data.language === "hi" ? "hi" : "en";
    const vars = { name: firstName(c.data.name), n: String(next.n), months: String(p.data.months), scheme: p.data.scheme, studio: brand.name, amount: money(p.data.monthly), date: day(next.due, today), upi: business.upi || "the studio's UPI ID" };
    items.push({ phone: c.data.phone, name: c.data.name, link: { entity: "plan", id: p.id }, text: await say(env, "jewellery", "instalment_due", lang, vars), template: { key: "instalment_due", lang, vars }, after: async () => void (await updateRec(env.DB, "plan", p.id, { instalments: p.data.instalments.map((i) => (i.id === next.id ? { ...i, reminded: today } : i)) }, { quiet: true })) });
  }
  return sendBatch(env, "reminders", `${items.length} savings plan ${items.length === 1 ? "reminder" : "reminders"} for ${day(inThree, today)}`, items);
}

export const jewelleryJobs: JobDef[] = [
  { id: "rates_reminder", label: "Reminder to set today's rates", when: "Each hour from 9 am to 1 pm, once the studio has opened", due: (now) => now.hour >= 9 && now.hour <= 13, run: ratesReminder },
  { id: "due_reminders", label: "Orders and repairs due", when: "Every day at 9 am", due: (now) => now.hour === 9, run: dueReminders },
  { id: "jobs_overdue", label: "Craftsmen's jobs overdue", when: "Every day at 9 am", due: (now) => now.hour === 9, run: jobsOverdue },
  { id: "greetings", label: "Birthday and anniversary greetings", when: "Every day at 10 am", due: (now) => now.hour === 10, run: greetings },
  { id: "instalment_reminders", label: "Savings plan instalment reminders", when: "Every day at 10 am", due: (now) => now.hour === 10, run: instalmentReminders },
  { id: "ready_messages", label: "Ready to collect", when: "Every day at 11 am", due: (now) => now.hour === 11, run: readyMessages },
];
