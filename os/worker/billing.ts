// Billing for every product: invoices (numbered when they're issued, so
// numbers stay in sequence), payments with receipts, UPI links that pay the
// client's own UPI ID, public invoice links, and sending bills on WhatsApp.

import { Hono } from "hono";
import type { Rec } from "../shared/schema.ts";
import { balance, invoiceTotals, rupeesInWords, type InvoiceRow } from "../shared/invoice.ts";
import { isValidVpa, upiLink } from "../shared/upi.ts";
import { money } from "../shared/format.ts";
import { addDays, addMonths } from "../shared/dates.ts";
import { createRec, deleteRec, listAll, listRecs, mustGet, updateRec } from "./db.ts";
import { need, product, todayOf, type AppEnv } from "./context.ts";
import type { Env } from "./env.ts";
import { bad, body, HttpError } from "./http.ts";
import { linkToken } from "./guards.ts";
import { brandOf, businessOf, firstName, originOf } from "./settings.ts";
import { conversationFor, say, sendNow } from "./messaging.ts";
import type { Hooks } from "./hooks.ts";
import { serverOf } from "./products.ts";

export interface Inv {
  number: string;
  party_entity: string;
  party_id: string;
  party_name: string;
  party_phone: string;
  party_gstin: string;
  party_address: string;
  link_id: string;
  date: string;
  due_date: string;
  items: (InvoiceRow & { id: string })[];
  discount: number | null;
  inter_state: boolean;
  notes: string;
  paid: number | null;
  status: string;
}

export interface Pay {
  receipt: string;
  invoice_id: string;
  party_id: string;
  party_name: string;
  date: string;
  amount: number;
  mode: string;
  reference: string;
  note: string;
}

export const totalsOf = (d: Inv) => invoiceTotals(d.items ?? [], d.discount ?? 0, d.inter_state !== true);
export const dueOf = (r: Rec<Inv>) => (r.data.status === "draft" || r.data.status === "cancelled" ? 0 : Math.max(0, (r.amount ?? 0) - (r.data.paid ?? 0)));

export async function invoiceLink(env: Env, id: string): Promise<string | null> {
  if (!env.LINK_SECRET || env.LINK_SECRET.length < 16) return null;
  return `${await originOf(env)}/p/invoice/${await linkToken(env, "invoice", id)}`;
}

/** Everything an invoice page shows, for staff and for the public link. */
export async function invoiceView(env: Env, inv: Rec<Inv>) {
  const [brand, business, payments] = await Promise.all([brandOf(env), businessOf(env), listAll<Pay>(env.DB, "payment", { parent: inv.id, sort: "day" })]);
  const totals = totalsOf(inv.data);
  const due = dueOf(inv);
  const upi =
    business.upi && isValidVpa(business.upi) && due > 0
      ? upiLink({ vpa: business.upi, name: business.legal_name || brand.name, amount: due, note: `${inv.data.number || "Invoice"} ${brand.short}`.trim() })
      : null;
  return {
    invoice: inv,
    totals,
    due,
    words: rupeesInWords(totals.total),
    payments: payments.map((p) => ({ id: p.id, receipt: p.data.receipt, date: p.data.date, amount: p.data.amount, mode: p.data.mode, reference: p.data.reference })),
    upi,
    brand,
    business,
  };
}

export async function issueInvoice(env: Env, id: string, by: string | null): Promise<Rec<Inv>> {
  const inv = await mustGet<Inv>(env.DB, id, "invoice");
  if (inv.data.status !== "draft") throw new HttpError(409, "This invoice is already issued.");
  if (!inv.data.items?.length) throw bad("Add at least one item first.");
  if ((inv.amount ?? 0) <= 0) throw bad("The invoice total must be more than zero.");
  // The product's own checks (Jewellery OS: the customer's PAN on bills above ₹2 lakh).
  await serverOf(env).billing.issue?.(env, inv as unknown as Rec<Record<string, unknown>>);
  const today = todayOf(env);
  return updateRec<Inv>(env.DB, "invoice", id, { status: "issued", date: today, due_date: inv.data.due_date && inv.data.due_date >= today ? inv.data.due_date : today }, { user: by, today });
}

/** Recomputes what's been paid on an invoice and its status. */
export async function syncPaid(env: Env, invoiceId: string, by: string | null): Promise<void> {
  const inv = await mustGet<Inv>(env.DB, invoiceId, "invoice");
  const pays = await listAll<Pay>(env.DB, "payment", { parent: invoiceId });
  const b = balance(inv.amount ?? 0, pays.map((p) => p.data));
  const keep = inv.data.status === "cancelled" || inv.data.status === "draft";
  const status = keep ? inv.data.status : b.status === "paid" ? "paid" : b.status === "part_paid" ? "part_paid" : "issued";
  if (b.paid !== (inv.data.paid ?? 0) || status !== inv.data.status) await updateRec(env.DB, "invoice", invoiceId, { paid: b.paid, status }, { user: by, quiet: true });
}

export async function recordPayment(env: Env, invoiceId: string, p: Record<string, unknown>, by: string | null): Promise<Rec<Pay>> {
  let inv = await mustGet<Inv>(env.DB, invoiceId, "invoice");
  if (inv.data.status === "cancelled") throw new HttpError(409, "This invoice is cancelled, so it can't take payments.");
  if (inv.data.status === "draft") inv = await issueInvoice(env, invoiceId, by);
  const amount = Number(p.amount);
  if (!Number.isInteger(amount) || amount <= 0) throw bad("Enter the amount received.", "amount");
  const due = dueOf(inv);
  if (amount > due) throw bad(`That's more than the balance of ${money(due)}.`, "amount");
  // The product's own checks (Jewellery OS: no cash of ₹2 lakh or more on one bill).
  await serverOf(env).billing.payment?.(env, inv as unknown as Rec<Record<string, unknown>>, { ...p, amount });
  const today = todayOf(env);
  const pay = await createRec<Pay>(
    env.DB,
    "payment",
    { invoice_id: inv.id, party_id: inv.data.party_id, party_name: inv.data.party_name, date: typeof p.date === "string" && p.date ? p.date : today, amount, mode: p.mode || "upi", reference: p.reference ?? "", note: p.note ?? "" },
    { user: by, today },
  );
  await syncPaid(env, inv.id, by);
  return pay;
}

export const billingHooks: Record<string, Hooks> = {
  invoice: {
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Inv>(env.DB, id, "invoice");
      if (cur.data.status !== "draft") {
        const allowed = ["due_date", "notes", "party_phone", "party_address"];
        const changed = Object.keys(patch).filter((k) => !allowed.includes(k) && JSON.stringify(patch[k]) !== JSON.stringify((cur.data as unknown as Record<string, unknown>)[k]));
        if (changed.length) throw new HttpError(409, "An issued invoice can't be changed. Change the due date or notes, or cancel it and make a new one.");
      }
      return updateRec(env.DB, "invoice", id, patch, { user: u.id, today: todayOf(env) });
    },
    remove: async (env, id, u) => {
      const cur = await mustGet<Inv>(env.DB, id, "invoice");
      if (cur.data.status !== "draft") throw new HttpError(409, "Issued invoices are kept for your records. Cancel it instead.");
      await deleteRec(env.DB, "invoice", id, { user: u.id });
    },
  },
  payment: {
    create: async (env, data, u) => {
      if (typeof data.invoice_id !== "string" || !data.invoice_id) throw bad("Choose the invoice this pays.", "invoice_id");
      return recordPayment(env, data.invoice_id, data, u.id);
    },
    remove: async (env, id, u) => {
      const p = await mustGet<Pay>(env.DB, id, "payment");
      await deleteRec(env.DB, "payment", id, { user: u.id });
      await syncPaid(env, p.data.invoice_id, u.id);
    },
  },
};

export const billing = new Hono<AppEnv>();

/** Billed, collected and outstanding, plus twelve months for the chart. */
billing.get("/summary", async (c) => {
  need(c, "billing");
  const today = todayOf(c.env);
  const from = c.req.query("from") || `${today.slice(0, 7)}-01`;
  const to = c.req.query("to") || today;
  const since = `${addMonths(`${today.slice(0, 7)}-01`, -11)}`;
  const db = c.env.DB;
  const [open, inRange, payments, drafts, billed, collected, out] = await Promise.all([
    listAll<Inv>(db, "invoice", { status: ["issued", "part_paid"], sort: "day" }),
    listAll<Inv>(db, "invoice", { from, to, notStatus: ["cancelled", "draft"] }),
    listAll<Pay>(db, "payment", { from, to }),
    listRecs(db, "invoice", { status: ["draft"], limit: 1 }),
    db.prepare("SELECT substr(day, 1, 7) AS m, SUM(amount) AS v FROM records WHERE entity = 'invoice' AND deleted_at IS NULL AND status NOT IN ('draft', 'cancelled') AND day >= ? GROUP BY m").bind(since).all<{ m: string; v: number }>(),
    db.prepare("SELECT substr(day, 1, 7) AS m, SUM(amount) AS v FROM records WHERE entity = 'payment' AND deleted_at IS NULL AND day >= ? GROUP BY m").bind(since).all<{ m: string; v: number }>(),
    db.prepare("SELECT substr(day, 1, 7) AS m, SUM(amount) AS v FROM records WHERE entity IN ('payout', 'expense') AND deleted_at IS NULL AND day >= ? GROUP BY m").bind(since).all<{ m: string; v: number }>(),
  ]);
  const months: { month: string; billed: number; collected: number; spent: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const m = addMonths(since, i).slice(0, 7);
    months.push({ month: m, billed: billed.results.find((r) => r.m === m)?.v ?? 0, collected: collected.results.find((r) => r.m === m)?.v ?? 0, spent: out.results.find((r) => r.m === m)?.v ?? 0 });
  }
  // Twelve weeks too, for installs with only a little history.
  const weekStartSql = "date(day, '-6 days', 'weekday 1')";
  const sinceWeek = addDays(today, -7 * 11 - ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const [wBilled, wCollected, wOut] = await Promise.all([
    db.prepare(`SELECT ${weekStartSql} AS w, SUM(amount) AS v FROM records WHERE entity = 'invoice' AND deleted_at IS NULL AND status NOT IN ('draft', 'cancelled') AND day >= ? GROUP BY w`).bind(sinceWeek).all<{ w: string; v: number }>(),
    db.prepare(`SELECT ${weekStartSql} AS w, SUM(amount) AS v FROM records WHERE entity = 'payment' AND deleted_at IS NULL AND day >= ? GROUP BY w`).bind(sinceWeek).all<{ w: string; v: number }>(),
    db.prepare(`SELECT ${weekStartSql} AS w, SUM(amount) AS v FROM records WHERE entity IN ('payout', 'expense') AND deleted_at IS NULL AND day >= ? GROUP BY w`).bind(sinceWeek).all<{ w: string; v: number }>(),
  ]);
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const w = addDays(sinceWeek, i * 7);
    return { week: w, billed: wBilled.results.find((r) => r.w === w)?.v ?? 0, collected: wCollected.results.find((r) => r.w === w)?.v ?? 0, spent: wOut.results.find((r) => r.w === w)?.v ?? 0 };
  });
  const overdue = open.filter((i) => (i.data.due_date || i.data.date) < today);
  const byMode: Record<string, number> = {};
  for (const p of payments) byMode[p.data.mode] = (byMode[p.data.mode] ?? 0) + p.data.amount;
  return c.json({
    from,
    to,
    invoiced: inRange.reduce((s, i) => s + (i.amount ?? 0), 0),
    collected: payments.reduce((s, p) => s + p.data.amount, 0),
    outstanding: open.reduce((s, i) => s + dueOf(i), 0),
    openCount: open.length,
    overdue: overdue.map((i) => ({ id: i.id, number: i.data.number, party_name: i.data.party_name, party_phone: i.data.party_phone, date: i.data.date, due_date: i.data.due_date, due: dueOf(i) })),
    overdueTotal: overdue.reduce((s, i) => s + dueOf(i), 0),
    drafts: drafts.total,
    byMode: Object.entries(byMode).map(([mode, amount]) => ({ mode, amount })),
    months,
    weeks,
    product: product(c.env).id,
  });
});

billing.get("/invoices/:id", async (c) => {
  need(c, "billing");
  const inv = await mustGet<Inv>(c.env.DB, c.req.param("id"), "invoice");
  return c.json({ ...(await invoiceView(c.env, inv)), link: inv.data.status === "draft" ? null : await invoiceLink(c.env, inv.id) });
});

billing.post("/invoices/:id/issue", async (c) => {
  const u = need(c, "billing", "edit");
  return c.json(await issueInvoice(c.env, c.req.param("id"), u.id));
});

billing.post("/invoices/:id/cancel", async (c) => {
  const u = need(c, "billing", "edit");
  const { reason } = await body<{ reason?: string }>(c.req.raw, 2000);
  const inv = await mustGet<Inv>(c.env.DB, c.req.param("id"), "invoice");
  if (inv.data.status === "cancelled") throw new HttpError(409, "This invoice is already cancelled.");
  if (inv.data.status === "draft") throw new HttpError(409, "Drafts aren't cancelled; delete it instead.");
  if ((inv.data.paid ?? 0) > 0) throw new HttpError(409, "This invoice has payments recorded. Remove them first.");
  const notes = [inv.data.notes, `Cancelled: ${String(reason ?? "").trim() || "no reason given"}.`].filter(Boolean).join("\n");
  return c.json(await updateRec(c.env.DB, "invoice", inv.id, { status: "cancelled", notes }, { user: u.id }));
});

billing.post("/invoices/:id/payments", async (c) => {
  const u = need(c, "billing", "edit");
  const b = await body(c.req.raw, 4000);
  return c.json(await recordPayment(c.env, c.req.param("id"), b, u.id), 201);
});

/** Sends the invoice's link (with its UPI payment link) on WhatsApp. */
billing.post("/invoices/:id/send", async (c) => {
  const u = need(c, "billing", "edit");
  const inv = await mustGet<Inv>(c.env.DB, c.req.param("id"), "invoice");
  if (inv.data.status === "draft") throw new HttpError(409, "Issue the invoice before sending it.");
  if (inv.data.status === "cancelled") throw new HttpError(409, "This invoice is cancelled.");
  if (!inv.data.party_phone) throw bad("Add the customer's mobile number to the invoice first.", "party_phone");
  const link = await invoiceLink(c.env, inv.id);
  if (!link) throw new HttpError(503, "Public links are switched off on this install (LINK_SECRET isn't set).");
  const brand = await brandOf(c.env);
  const due = dueOf(inv);
  // The business's name under each product's placeholder: {clinic}, {firm}, {company}, {studio}.
  const vars = { name: firstName(inv.data.party_name), clinic: brand.name, firm: brand.name, company: brand.name, [product(c.env).business.noun]: brand.name, number: inv.data.number, amount: money(due > 0 ? due : inv.amount), link };
  const text = await say(c.env, product(c.env).id, "bill", "en", vars);
  const conv = await conversationFor(c.env.DB, inv.data.party_phone, inv.data.party_name, inv.data.party_id ? { entity: inv.data.party_entity || "customer", id: inv.data.party_id } : undefined);
  const msg = await sendNow(c.env, conv, text, { by: u.id, meta: { invoice_id: inv.id }, template: { key: "bill", lang: "en", vars } });
  return c.json({ ok: msg.status !== "failed", message: msg, conversation_id: conv.id });
});
