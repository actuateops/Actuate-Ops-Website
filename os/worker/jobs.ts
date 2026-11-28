// Scheduled work, run hourly by the cron trigger: reminders, recalls and
// review requests (Dental OS); due dates, document and fee reminders and DSC
// expiry (CA OS); payment and RSVP reminders and follow-ups (Event OS). Each
// job runs at a fixed local hour, and marks what it sent so it never sends
// twice. Messages follow the workflow's mode (worker/queue.ts sendBatch).

import { addDays, formatDate, formatMonth, formatTime } from "../shared/dates.ts";
import { money } from "../shared/format.ts";
import { listAll, mustGet, updateRec } from "./db.ts";
import { isDemo, nowOf, product, todayOf } from "./context.ts";
import type { Env } from "./env.ts";
import { queueItem, say } from "./messaging.ts";
import { sendBatch, type Outgoing } from "./queue.ts";
import { brandOf, businessOf, firstName } from "./settings.ts";
import { clinicSettings, resources, type Appt, type Patient } from "./dental.ts";
import { ensurePortal, generateCompliance, portalLink, type Client } from "./ca.ts";
import { dueOf, invoiceLink, type Inv } from "./billing.ts";
import { passLink, type Ev, type Guest } from "./events.ts";

export const JOBS: Record<string, { id: string; label: string; when: string }[]> = {
  dental: [
    { id: "reminders", label: "Tomorrow's appointment reminders", when: "Every day at 6 pm" },
    { id: "recalls", label: "Six-monthly recalls", when: "Every day at 11 am" },
    { id: "reviews", label: "Review requests after today's visits", when: "Every hour, an hour after a visit" },
  ],
  ca: [
    { id: "compliance", label: "Due dates for the next three months", when: "Every day at 9 am" },
    { id: "doc_reminders", label: "Reminders for missing documents", when: "The 3rd and 8th of each month at 10 am" },
    { id: "dsc", label: "DSC expiry alerts", when: "Every day at 9 am" },
    { id: "fee_reminders", label: "Overdue fee reminders", when: "Mondays at 11 am" },
  ],
  events: [
    { id: "payment_reminders", label: "Payment milestone reminders", when: "Every day at 10 am" },
    { id: "rsvp_reminders", label: "RSVP reminders a week before", when: "Every day at noon" },
    { id: "follow_ups", label: "Enquiry follow-ups due today", when: "Every day at 9 am" },
  ],
};

export async function runJobs(env: Env, only?: string[]): Promise<Record<string, number>> {
  const now = nowOf(env);
  const day = Number(now.date.slice(8, 10));
  const due = (id: string, hourly: boolean) => (only ? only.includes(id) : hourly);
  const out: Record<string, number> = {};
  const p = product(env).id;
  await env.DB.prepare("DELETE FROM rate_limits WHERE expires_at < ?").bind(Math.floor(Date.now() / 1000)).run();
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(new Date().toISOString()).run();
  const run = async (id: string, when: boolean, job: () => Promise<number>) => {
    if (!due(id, when)) return;
    try {
      out[id] = await job();
    } catch (err) {
      console.error(`job ${id} failed`, err instanceof Error ? err.message : err);
      out[id] = -1;
    }
  };
  if (p === "dental") {
    await run("reminders", now.hour === 18, () => dentalReminders(env));
    await run("recalls", now.hour === 11, () => dentalRecalls(env));
    await run("reviews", now.hour >= 11 && now.hour <= 21, () => dentalReviews(env));
  } else if (p === "ca") {
    await run("compliance", now.hour === 9, () => generateCompliance(env, { months: 3 }));
    await run("doc_reminders", now.hour === 10 && (day === 3 || day === 8), () => caDocReminders(env));
    await run("dsc", now.hour === 9, () => dscAlerts(env));
    await run("fee_reminders", now.hour === 11 && now.weekday === 1, () => feeReminders(env));
  } else {
    await run("payment_reminders", now.hour === 10, () => paymentReminders(env));
    await run("rsvp_reminders", now.hour === 12, () => rsvpReminders(env));
    await run("follow_ups", now.hour === 9, () => followUps(env));
  }
  if (isDemo(env)) console.log("jobs", JSON.stringify(out));
  return out;
}

const vars = (v: Record<string, string | number | null | undefined>) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === null || x === undefined ? "" : String(x)]));

// ---------- Dental OS ----------

export async function dentalReminders(env: Env): Promise<number> {
  const clinic = await clinicSettings(env);
  if (!clinic.reminders) return 0;
  const tomorrow = addDays(todayOf(env), 1);
  const [brand, res, appts] = await Promise.all([brandOf(env), resources(env), listAll<Appt>(env.DB, "appointment", { from: tomorrow, to: tomorrow, status: ["booked", "confirmed"], sort: "start" })]);
  const items: Outgoing[] = [];
  for (const a of appts.filter((x) => !x.data.reminded_at)) {
    const pt = await mustGet<Patient>(env.DB, a.data.patient_id, "patient");
    if (!pt.data.phone || pt.data.whatsapp === false) continue;
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), dentist: res.providers.find((p) => p.id === a.data.provider_id)?.data.name ?? brand.name, day: formatDate(tomorrow, { weekday: true, noYear: true }), time: formatTime(a.data.start), clinic: brand.name });
    items.push({
      phone: pt.data.phone,
      name: pt.data.name,
      link: { entity: "patient", id: pt.id },
      text: await say(env, "dental", "reminder", lang, v),
      template: { key: "reminder", lang, vars: v },
      after: async () => void (await updateRec(env.DB, "appointment", a.id, { reminded_at: new Date().toISOString() }, { quiet: true })),
    });
  }
  return sendBatch(env, "reminders", `Reminders for tomorrow's ${items.length} ${items.length === 1 ? "appointment" : "appointments"}`, items);
}

export async function dentalRecalls(env: Env): Promise<number> {
  const clinic = await clinicSettings(env);
  if (!clinic.recall) return 0;
  const today = todayOf(env);
  const brand = await brandOf(env);
  const rows = await env.DB.prepare(
    "SELECT id FROM records WHERE entity = 'patient' AND deleted_at IS NULL AND status = 'active' AND json_extract(data, '$.recall_due') BETWEEN ? AND ? AND COALESCE(json_extract(data, '$.recalled_on'), '') = ''",
  )
    .bind(addDays(today, -14), today)
    .all<{ id: string }>();
  const items: Outgoing[] = [];
  for (const r of rows.results.slice(0, 200)) {
    const pt = await mustGet<Patient>(env.DB, r.id, "patient");
    if (!pt.data.phone || pt.data.whatsapp === false) continue;
    const upcoming = await env.DB.prepare("SELECT 1 FROM records WHERE entity = 'appointment' AND deleted_at IS NULL AND parent_id = ? AND status IN ('booked', 'confirmed') AND start_at >= ?").bind(pt.id, today).first();
    if (upcoming) continue;
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), clinic: brand.name });
    items.push({ phone: pt.data.phone, name: pt.data.name, link: { entity: "patient", id: pt.id }, text: await say(env, "dental", "recall", lang, v), template: { key: "recall", lang, vars: v }, after: async () => void (await updateRec(env.DB, "patient", pt.id, { recalled_on: today }, { quiet: true })) });
  }
  return sendBatch(env, "reminders", `${items.length} check-up ${items.length === 1 ? "recall" : "recalls"} due`, items);
}

export async function dentalReviews(env: Env): Promise<number> {
  const clinic = await clinicSettings(env);
  const business = await businessOf(env);
  if (!clinic.review || !business.review_link) return 0;
  const now = nowOf(env);
  const brand = await brandOf(env);
  const appts = await listAll<Appt>(env.DB, "appointment", { from: now.date, to: now.date, status: ["done"] });
  const items: Outgoing[] = [];
  const seen = new Set<string>();
  for (const a of appts) {
    if (a.data.review_asked || seen.has(a.data.patient_id)) continue;
    const ended = Date.parse(`${a.data.end}:00Z`);
    if (Date.parse(`${now.at}:00Z`) - ended < 60 * 60_000) continue;
    seen.add(a.data.patient_id);
    const pt = await mustGet<Patient & { review_on: string }>(env.DB, a.data.patient_id, "patient");
    // Once every six months at most.
    if (!pt.data.phone || pt.data.whatsapp === false || (pt.data.review_on && pt.data.review_on > addDays(now.date, -180))) {
      await updateRec(env.DB, "appointment", a.id, { review_asked: true }, { quiet: true });
      continue;
    }
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), clinic: brand.name, link: business.review_link });
    items.push({
      phone: pt.data.phone,
      name: pt.data.name,
      link: { entity: "patient", id: pt.id },
      text: await say(env, "dental", "review", lang, v),
      template: { key: "review", lang, vars: v },
      after: async () => {
        await updateRec(env.DB, "appointment", a.id, { review_asked: true }, { quiet: true });
        await updateRec(env.DB, "patient", pt.id, { review_on: now.date }, { quiet: true });
      },
    });
  }
  return sendBatch(env, "reminders", `${items.length} review ${items.length === 1 ? "request" : "requests"} after today's visits`, items);
}

// ---------- CA OS ----------

export async function caDocReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const period = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  const brand = await brandOf(env);
  const clients = await listAll<Client>(env.DB, "client", { status: ["active"] });
  const items: Outgoing[] = [];
  for (const cl of clients) {
    if (!cl.data.services?.includes("gst") || !cl.data.phone) continue;
    const has = await env.DB.prepare("SELECT COUNT(*) AS n FROM records WHERE entity = 'doc' AND deleted_at IS NULL AND parent_id = ? AND json_extract(data, '$.period') = ?").bind(cl.id, period).first<{ n: number }>();
    if ((has?.n ?? 0) > 0) continue;
    const recent = await env.DB.prepare("SELECT 1 FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.phone = ? AND m.direction = 'out' AND json_extract(m.meta, '$.template.key') = 'docs_reminder' AND m.created_at >= ?").bind(cl.data.phone, new Date(Date.now() - 3 * 86_400_000).toISOString()).first();
    if (recent) continue;
    const withKey = await ensurePortal(env, cl, null);
    const lang = cl.data.language || "en";
    const v = vars({ name: firstName(cl.data.contact || cl.data.name), period: formatMonth(period), missing: "the sales and purchase bills and the bank statement", link: (await portalLink(env, withKey)) ?? "", firm: brand.name });
    items.push({ phone: cl.data.phone, name: cl.data.contact || cl.data.name, link: { entity: "client", id: cl.id }, text: await say(env, "ca", "docs_reminder", lang, v), template: { key: "docs_reminder", lang, vars: v } });
  }
  return sendBatch(env, "reminders", `${items.length} ${items.length === 1 ? "client hasn't" : "clients haven't"} sent ${formatMonth(period)}'s documents`, items);
}

export async function dscAlerts(env: Env): Promise<number> {
  const today = todayOf(env);
  const soon = await listAll<{ holder: string; client_name: string; expires_on: string; location: string }>(env.DB, "dsc", { from: today, to: addDays(today, 30), sort: "day" });
  let n = 0;
  for (const d of soon) {
    const open = await env.DB.prepare("SELECT 1 FROM queue WHERE entity = 'dsc' AND entity_id = ? AND status = 'open'").bind(d.id).first();
    if (open) continue;
    await queueItem(env.DB, { kind: "info", title: `${d.data.holder}'s DSC expires on ${formatDate(d.data.expires_on)}`, detail: `${d.data.client_name}. The token is ${d.data.location === "with_client" ? "with the client" : "with you"}. Renew it before any filing that needs a signature.`, entity: "dsc", entity_id: d.id });
    n++;
  }
  return n;
}

export async function feeReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const invoices = await listAll<Inv>(env.DB, "invoice", { status: ["issued", "part_paid"] });
  const items: Outgoing[] = [];
  for (const inv of invoices) {
    if (!inv.data.party_phone || (inv.data.due_date || inv.data.date) > addDays(today, -7)) continue;
    const v = vars({ name: firstName(inv.data.party_name), number: inv.data.number, amount: money(dueOf(inv)), link: (await invoiceLink(env, inv.id)) ?? "" });
    items.push({ phone: inv.data.party_phone, name: inv.data.party_name, link: inv.data.party_id ? { entity: "client", id: inv.data.party_id } : undefined, text: await say(env, "ca", "fee_reminder", "en", v), template: { key: "fee_reminder", lang: "en", vars: v } });
  }
  return sendBatch(env, "reminders", `${items.length} overdue fee ${items.length === 1 ? "reminder" : "reminders"}`, items);
}

// ---------- Event OS ----------

export async function paymentReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const inThree = addDays(today, 3);
  const invoices = await listAll<Inv>(env.DB, "invoice", { status: ["issued", "part_paid", "draft"] });
  const items: Outgoing[] = [];
  let drafts = 0;
  for (const inv of invoices) {
    if (!inv.data.link_id) continue;
    const due = inv.data.due_date || inv.data.date;
    const event = await mustGet<Ev>(env.DB, inv.data.link_id, "event").catch(() => null);
    if (!event) continue;
    if (inv.data.status === "draft") {
      if (due <= addDays(today, 7)) {
        const open = await env.DB.prepare("SELECT 1 FROM queue WHERE entity = 'invoice' AND entity_id = ? AND status = 'open'").bind(inv.id).first();
        if (!open) {
          await queueItem(env.DB, { kind: "info", title: `Issue the ${money(inv.amount)} invoice for ${event.data.name}`, detail: `It's due on ${formatDate(due)}. Issue it in Money, then send it to ${inv.data.party_name}.`, entity: "invoice", entity_id: inv.id });
          drafts++;
        }
      }
      continue;
    }
    if (due !== inThree || !inv.data.party_phone) continue;
    const v = vars({ name: firstName(inv.data.party_name), event: event.data.name, amount: money(dueOf(inv)), date: formatDate(due), link: (await invoiceLink(env, inv.id)) ?? "" });
    items.push({ phone: inv.data.party_phone, name: inv.data.party_name, text: await say(env, "events", "payment_reminder", "en", v), template: { key: "payment_reminder", lang: "en", vars: v } });
  }
  return drafts + (await sendBatch(env, "reminders", `${items.length} payment ${items.length === 1 ? "reminder" : "reminders"} for ${formatDate(inThree)}`, items));
}

export async function rsvpReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const evs = await listAll<Ev>(env.DB, "event", { from: addDays(today, 6), to: addDays(today, 8), notStatus: ["cancelled", "completed"] });
  const items: Outgoing[] = [];
  for (const e of evs) {
    const guests = await listAll<Guest>(env.DB, "guest", { parent: e.id, status: ["invited"] });
    for (const g of guests) {
      if (!g.data.phone || g.data.nudged_at) continue;
      const v = vars({ name: firstName(g.data.name), event: e.data.name, date: formatDate(e.data.start, { weekday: true }), venue: e.data.venue || e.data.city, link: (await passLink(env, g.id)) ?? "" });
      items.push({ phone: g.data.phone, name: g.data.name, link: { entity: "guest", id: g.id }, text: await say(env, "events", "rsvp_invite", "en", v), template: { key: "rsvp_invite", lang: "en", vars: v }, after: async () => void (await updateRec(env.DB, "guest", g.id, { nudged_at: today }, { quiet: true })) });
    }
  }
  return sendBatch(env, "reminders", `RSVP reminders to ${items.length} ${items.length === 1 ? "guest" : "guests"} who haven't replied`, items);
}

export async function followUps(env: Env): Promise<number> {
  const today = todayOf(env);
  const rows = await env.DB.prepare("SELECT id, title FROM records WHERE entity = 'enquiry' AND deleted_at IS NULL AND status IN ('new', 'contacted', 'proposal') AND json_extract(data, '$.follow_up') = ?").bind(today).all<{ id: string; title: string }>();
  let n = 0;
  for (const r of rows.results) {
    const open = await env.DB.prepare("SELECT 1 FROM queue WHERE entity = 'enquiry' AND entity_id = ? AND kind = 'follow_up' AND status = 'open'").bind(r.id).first();
    if (open) continue;
    await queueItem(env.DB, { kind: "follow_up", title: `Follow up with ${r.title} today`, detail: "Call or message them, then set the next follow-up date on the enquiry.", entity: "enquiry", entity_id: r.id });
    n++;
  }
  return n;
}
