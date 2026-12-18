// Accounts and GST in the back office, at /api/jewellery/ledger/. Every
// route needs "ledger" (Owner and Accounts); Sales and Craftsmen get a 403,
// and so does everyone when the studio has switched the module off. Each
// figure from another module (purchases, savings plans, job work, the
// online shop) is left out when the person can't see that module.
//
//   GET  /daybook          money in and out (?from, to, store, kind), with running totals and a chart by day
//   GET  /daybook/csv      the same as a CSV file
//   GET  /close            a day's cash (?date, store): the records' cash, the suggested opening, the close, the last 30 days
//   POST /close            close a day: { date, store, opening, paid_out_other, counted, note }
//   GET  /metal            the metal ledger (?from, to), craftsmen's and suppliers' metal
//   GET  /gst              the month's GST summary (?month)
//   GET  /gst/csv          the summary as a CSV file
//   GET  /export/:what     for the accountant (?month): sales.csv, receipts.csv, sales.xml, purchases.xml (Tally)
import { Hono } from "hono";
import { addDays, monthOf } from "../../../../../shared/dates.ts";
import { byDay, csv, DAYBOOK_KINDS, dayBookTotals, modeLabel, rupees, withRunning } from "../../../../../shared/products/jewellery/ledger.ts";
import { can, need, todayOf, type AppEnv, type Ctx } from "../../../../context.ts";
import { bad, body, HttpError } from "../../../../http.ts";
import { day } from "../../core.ts";
import { closeDay, closeView, type CloseInput } from "./close.ts";
import { dayBookEntries, daysIn, isDay, rangeOf, showFor, storePick } from "./daybook.ts";
import { gstCsv, gstView, receiptsCsv, salesCsv, tallyFor } from "./gst.ts";
import { metalView } from "./metal.ts";

export const ledgerApi = new Hono<AppEnv>();

const KINDS = DAYBOOK_KINDS.map((k) => k.value);
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const file = (content: string, name: string, type: string) => new Response(content, { headers: { "content-type": `${type}; charset=utf-8`, "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });

function monthOfQuery(today: string, v: string | undefined): string {
  if (!v) return monthOf(today);
  if (!MONTH.test(v)) throw bad("Choose a month like 2026-11.", "month");
  if (v > monthOf(today)) throw bad("That month hasn't started yet.", "month");
  return v;
}

async function dayBook(c: Ctx) {
  const q = c.req.query();
  const { from, to } = rangeOf(c.env, q);
  const kind = q.kind && KINDS.includes(q.kind) ? q.kind : "";
  if (q.kind && !kind) throw bad("Choose a kind of entry from the list.", "kind");
  const { stores, store } = await storePick(c, q.store);
  const all = await dayBookEntries(c.env, { from, to, show: showFor(c), stores });
  const entries = all.filter((e) => (!store || e.store === store) && (!kind || e.kind === kind));
  return { from, to, store, kind, stores, entries };
}

ledgerApi.get("/daybook", async (c) => {
  need(c, "ledger");
  const today = todayOf(c.env);
  const { from, to, store, kind, stores, entries } = await dayBook(c);
  const rows = withRunning(entries);
  return c.json({
    from,
    to,
    store,
    kind,
    today,
    totals: dayBookTotals(entries),
    days: byDay(entries, daysIn(from, to)),
    items: rows.slice(-2000).map((r) => ({ ...r, date_label: day(r.date, today), mode_label: modeLabel(r.mode), store_name: r.store && stores ? (stores.byId.get(r.store)?.data.name ?? "") : "" })),
    trimmed: rows.length > 2000,
    stores: stores ? stores.list.map((s) => ({ id: s.id, name: s.data.name, code: s.data.code, main: s.id === stores.main?.id })) : null,
    kinds: DAYBOOK_KINDS.filter((k) => (k.value === "bill" ? can(c, "billing") : k.value === "instalment" ? can(c, "plans") : k.value === "supplier" ? can(c, "purchases") : k.value === "labour" ? can(c, "craftsmen") : can(c, "shop"))),
  });
});

ledgerApi.get("/daybook/csv", async (c) => {
  need(c, "ledger");
  const { from, to, stores, entries } = await dayBook(c);
  const rows = withRunning(entries).map((r) => [r.date, DAYBOOK_KINDS.find((k) => k.value === r.kind)?.label ?? r.kind, r.party, r.ref, modeLabel(r.mode), ...(stores ? [r.store ? (stores.byId.get(r.store)?.data.name ?? "") : ""] : []), r.dir === "in" ? rupees(r.amount) : "", r.dir === "out" ? rupees(r.amount) : "", r.money ? "Yes" : "No, settled with old gold or a plan", rupees(r.running), r.note]);
  return file(csv(["Date", "What", "Who", "Reference", "Paid by", ...(stores ? ["Store"] : []), "In (₹)", "Out (₹)", "Money", "Running total (₹)", "Note"], rows), `day-book-${from}-to-${to}.csv`, "text/csv");
});

ledgerApi.get("/close", async (c) => {
  need(c, "ledger");
  const q = c.req.query();
  const today = todayOf(c.env);
  const date = isDay(q.date) ? q.date : today;
  if (date > today) throw bad("A day can't be closed before it happens.", "date");
  const { stores, store } = await storePick(c, q.store);
  return c.json({ ...(await closeView(c.env, { date, stores, store, show: showFor(c) })), stores: stores ? stores.list.map((s) => ({ id: s.id, name: s.data.name, code: s.data.code, main: s.id === stores.main?.id, status: s.data.status })) : null, can_close: can(c, "ledger", "edit") });
});

ledgerApi.post("/close", async (c) => {
  const u = need(c, "ledger", "edit");
  const b = await body<CloseInput>(c.req.raw, 4000);
  const { stores } = await storePick(c, typeof b.store === "string" && b.store ? b.store : undefined);
  const r = await closeDay(c.env, b, { stores, show: showFor(c), by: u.id });
  return c.json(r, 201);
});

ledgerApi.get("/metal", async (c) => {
  need(c, "ledger");
  const q = c.req.query();
  const today = todayOf(c.env);
  const { from, to } = rangeOf(c.env, { from: q.from ?? `${addDays(today, -29)}`, to: q.to });
  return c.json(await metalView(c.env, { from, to, show: { ...showFor(c), oldgold: can(c, "oldgold"), catalogue: can(c, "catalogue") } }));
});

ledgerApi.get("/gst", async (c) => {
  need(c, "ledger");
  const month = monthOfQuery(todayOf(c.env), c.req.query("month"));
  return c.json(await gstView(c.env, month, showFor(c)));
});

ledgerApi.get("/gst/csv", async (c) => {
  need(c, "ledger");
  const month = monthOfQuery(todayOf(c.env), c.req.query("month"));
  return file(await gstCsv(c.env, month, showFor(c)), `gst-summary-${month}.csv`, "text/csv");
});

ledgerApi.get("/export/:what", async (c) => {
  need(c, "ledger");
  const month = monthOfQuery(todayOf(c.env), c.req.query("month"));
  const what = c.req.param("what");
  if (what === "sales.csv" || what === "sales.xml" || what === "receipts.csv") need(c, "billing");
  if (what === "sales.csv") return file(await salesCsv(c.env, month), `sales-${month}.csv`, "text/csv");
  if (what === "receipts.csv") return file(await receiptsCsv(c.env, month), `receipts-${month}.csv`, "text/csv");
  if (what === "sales.xml") return file(await tallyFor(c.env, month, "sales"), `tally-sales-${month}.xml`, "application/xml");
  if (what === "purchases.xml") {
    need(c, "purchases");
    return file(await tallyFor(c.env, month, "purchase"), `tally-purchases-${month}.xml`, "application/xml");
  }
  throw new HttpError(404, "There's no such export.");
});
