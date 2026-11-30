// Event OS's public pages (under /api/public/, answering only on Event OS
// installs): a proposal the customer accepts online, a guest's pass with
// their RSVP, and the enquiry form. Links are signed (worker/guards.ts);
// forms are rate limited.

import { Hono } from "hono";
import { proposalTotals } from "../../../shared/entities.ts";
import { normalisePhone } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { moneyShort } from "../../../shared/format.ts";
import type { LeadCard } from "../../../shared/site.ts";
import { createRec, getRec, mustGet, updateRec } from "../../db.ts";
import { todayOf, type AppEnv } from "../../context.ts";
import { bad, body, HttpError } from "../../http.ts";
import { clientIp, rateLimit, readLink, readToken } from "../../guards.ts";
import { queueItem } from "../../messaging.ts";
import { enquiryTask, runTask } from "../../ai.ts";
import { face } from "../../public.ts";
import { acceptProposal, type Ev, type Guest, type Prop } from "../../events.ts";

export const eventsPublic = new Hono<AppEnv>();

/** A proposal as the customer sees it: prices, never costs or margins. */
eventsPublic.get("/proposal/:token", async (c) => {
  const id = await readLink(c.env, "proposal", c.req.param("token"));
  const p = await getRec<Prop>(c.env.DB, id, "proposal");
  if (!p || p.data.status === "draft") throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  const t = proposalTotals(p.data as unknown as Record<string, unknown>);
  return c.json({
    ...(await face(c.env)),
    proposal: {
      number: p.data.number,
      title: p.data.title,
      customer_name: p.data.customer_name,
      event_type: p.data.event_type,
      date: p.data.date,
      guests: p.data.guests,
      items: p.data.items.map((i) => ({ section: i.section, desc: i.desc, qty: i.qty, unit: i.unit, price: i.price, amount: Math.round((Number(i.qty) || 0) * i.price) })),
      terms: p.data.terms,
      valid_until: p.data.valid_until,
      status: p.data.status,
      accepted_name: p.data.accepted_name,
      accepted_at: p.data.accepted_at,
      tax: p.data.tax,
    },
    totals: { subtotal: t.subtotal, discount: t.discount, taxable: t.taxable, tax: t.tax, total: t.total },
    expired: !!p.data.valid_until && p.data.valid_until < todayOf(c.env) && p.data.status !== "accepted",
  });
});

eventsPublic.post("/proposal/:token/accept", async (c) => {
  const token = c.req.param("token");
  await rateLimit(c.env, `${clientIp(c.req.raw)}|${token}`, "accept", 10);
  const id = await readLink(c.env, "proposal", token);
  const { name, agree } = await body<{ name?: string; agree?: boolean }>(c.req.raw, 2000);
  const who = String(name ?? "").trim();
  if (who.length < 2) throw bad("Type your full name to accept.", "name");
  if (agree !== true) throw bad("Tick the box to agree to the terms.", "agree");
  const p = await acceptProposal(c.env, id, who, null);
  return c.json({ ok: true, status: p.data.status, accepted_name: p.data.accepted_name, accepted_at: p.data.accepted_at });
});

/** A guest's pass: their QR code for check-in, the functions and an RSVP. */
eventsPublic.get("/pass/:token", async (c) => {
  const id = await readToken(c.env, "pass", c.req.param("token"));
  const g = await mustGet<Guest>(c.env.DB, id, "guest").catch(() => {
    throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  });
  const e = await mustGet<Ev>(c.env.DB, g.data.event_id, "event");
  const fns = (e.data.functions ?? []).filter((f) => !g.data.functions?.length || g.data.functions.includes(f.id));
  return c.json({
    ...(await face(c.env)),
    guest: { name: g.data.name, pax: g.data.pax || 1, status: g.data.status, room: g.data.room, checked_in: !!g.data.checked_in && Object.keys(g.data.checked_in).length > 0 },
    event: { name: e.data.name, start: e.data.start, end: e.data.end, venue: e.data.venue, city: e.data.city, functions: fns.map((f) => ({ name: f.name, date: f.date, start: f.start, end: f.end, venue: f.venue })) },
    token: c.req.param("token"),
  });
});

eventsPublic.post("/pass/:token/rsvp", async (c) => {
  const token = c.req.param("token");
  await rateLimit(c.env, `${clientIp(c.req.raw)}|${token}`, "rsvp", 20);
  const id = await readToken(c.env, "pass", token);
  const { answer, pax } = await body<{ answer?: string; pax?: number }>(c.req.raw, 500);
  if (!["yes", "no", "maybe"].includes(String(answer))) throw bad("Choose yes, no or maybe.");
  const n = Math.round(Number(pax));
  const g = await updateRec<Guest>(c.env.DB, "guest", id, { status: answer, ...(answer === "yes" && n >= 1 && n <= 50 ? { pax: n } : {}) }, { user: null });
  return c.json({ ok: true, status: g.data.status, pax: g.data.pax });
});

// ---------- The enquiry form ----------

eventsPublic.post("/enquiry", async (c) => {
  await rateLimit(c.env, clientIp(c.req.raw), "enquiry", 5);
  const b = await body<Record<string, unknown>>(c.req.raw, 12_000);
  const sent: LeadCard = { type: "lead", lead: "enquiry", state: "sent", title: "Thank you", text: "A planner will call you today to talk it through.", actions: [] };
  if (b.website) return c.json({ ok: true, card: sent });
  const name = String(b.name ?? "").trim();
  if (name.length < 2) throw bad("Enter your name.", "name");
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter your mobile number, so a planner can call you.", "phone");
  const message = String(b.message ?? "").slice(0, 4000);
  const today = todayOf(c.env);
  const { out: f } = await runTask(c.env, enquiryTask, { text: message, today });
  const guests = (Number.isInteger(Number(b.guests)) && Number(b.guests) > 0 && Number(b.guests) <= 100_000 ? Number(b.guests) : null) || f.guests || null;
  // What the website's planner worked out, if it came from there.
  const budget = Number.isInteger(b.budget) && (b.budget as number) > 0 && (b.budget as number) <= 1e13 ? (b.budget as number) : f.budget;
  const functions = Array.isArray(b.functions) ? b.functions.filter((x): x is string => typeof x === "string").map((x) => x.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 60)).filter(Boolean).slice(0, 10) : [];
  const details = b.details && typeof b.details === "object" && !Array.isArray(b.details) ? Object.entries(b.details as Record<string, unknown>).filter(([k, v]) => /^[a-z_]{1,30}$/.test(k) && ["string", "number", "boolean"].includes(typeof v)).slice(0, 12).map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v).slice(0, 120)}`) : [];
  const notes = [functions.length ? `Functions from the website's planner: ${functions.join(", ")}.` : "", details.length ? `${details.join("; ")}.` : ""].filter(Boolean).join(" ");
  const date = typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : f.date && f.date >= today ? f.date : "";
  const type = typeof b.event_type === "string" && b.event_type ? b.event_type : (f.event_type ?? "");
  const enq = await createRec(
    c.env.DB,
    "enquiry",
    { name, phone, email: String(b.email ?? "").trim().slice(0, 120), event_type: type, date, city: String(b.city ?? "").slice(0, 80) || f.city || "", venue: String(b.venue ?? "").slice(0, 120), guests, budget, source: "website", message, notes, follow_up: today, status: "new" },
    { user: null },
  );
  await queueItem(c.env.DB, { kind: "follow_up", title: `New enquiry from ${name} on the website`, detail: `${[type, date && formatDate(date), guests && `${guests} guests`, budget && `budget ${moneyShort(budget)}`].filter(Boolean).join(", ")}.${notes ? ` ${notes}` : ""} Call them today.`, entity: "enquiry", entity_id: enq.id });
  return c.json({ ok: true, card: sent });
});
