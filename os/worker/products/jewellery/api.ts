// Jewellery OS's API, at /api/jewellery/ (only on Jewellery OS installs).
// Lists and plain edits of every record go through the shared records API
// (/api/r/<entity>, with this product's hooks); these routes are the work
// that needs more: today's rates, the calculator, prices at today's rate,
// orders' stages, design approval, advances and delivery, repairs, job work
// and craftsmen's metal, old gold, plans, bills with their checks,
// consultations, the workshop and reports. Each checks the module and role.
// Cost prices go only to roles with "costs"; money never goes to a role
// without "billing", "orders" or "craftsmen" as the route says.

import { Hono } from "hono";
import type { Me } from "../../../shared/api.ts";
import type { Rec } from "../../../shared/schema.ts";
import { optionLabel, normalisePhone } from "../../../shared/schema.ts";
import { addDays, addMinutes, daysBetween, formatTime } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { findSlots } from "../../../shared/slots.ts";
import { CATEGORIES, CONSULT_MODES, JEWELLERY_PAY_MODES, OCCASION_TAGS, ORDER_STAGES, PURITY_OPTIONS, SPECIALITIES, STYLES } from "../../../shared/products/jewellery/entities.ts";
import { grams, isPurity, parseGrams, priceIt, PURITIES, purityOf, roundHundred, type PurityKey } from "../../../shared/products/jewellery/pricing.ts";
import { createRec, getRec, listAll, listRecs, mustGet, updateRec } from "../../db.ts";
import { can, need, nowOf, todayOf, type AppEnv, type Ctx } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, body, HttpError } from "../../http.ts";
import { fileResponse, fileRow } from "../../files.ts";
import { basicToday } from "../../today.ts";
import { issueInvoice, recordPayment, type Inv, type Pay } from "../../billing.ts";
import { brandOf, businessOf, firstName } from "../../settings.ts";
import { conversationFor, say, sendNow } from "../../messaging.ts";
import { meLink } from "../../customer.ts";
import { currentRates, customerByPhone, day, at, makingOf, netOf, pricePiece, quoteOrder, ratesOfRow, settingsOf, stageLabel, STAGES, MAKING_STAGES, stoneLines, usersOf, userName, type Consult, type Craftsman, type Cust, type Enquiry, type Job, type JewellerySettings, type OldGold, type Order, type Piece, type Plan, type RateRow, type Repair, type Sale } from "./core.ts";
import { customerPoints } from "./erp/marketing/points.ts";
import { stoppedPhones } from "./erp/marketing/audience.ts";
import { billView, checksFor, deliverOrder, makeBill, payOrder, payInstalment, redeemPlan, useOldGold, valueExchange, planWorth, type BillLine } from "./money.ts";
import { approvalLink, balances, createOrder, decideDesign, issueJob, jobShort, labourFor, moveStage, orderReadyMessage, payLabour, receiveJob, repairReadyMessage, repairStatus, sendDesign, setRates, tell, lateBy, type IssueInput } from "./work.ts";
import { m, planView, ratesCard, repairView, stageSteps } from "./views.ts";
import { onTheWay, storesFor, transitBlock, withoutStore, type Stores } from "./erp/branches/stores.ts";
import { transfersToday } from "./erp/branches/api.ts";

export const api = new Hono<AppEnv>();

/** The first of these the signed-in person may do, or a 403. */
function needAny(c: Ctx, options: [string, "view" | "edit"][]): Me {
  for (const [mod, level] of options) if (can(c, mod, level)) return need(c, mod, level);
  return need(c, options[0]![0], options[0]![1]);
}

const n = (v: unknown) => (v === undefined || v === null || v === "" ? null : Number(v));

/** An order as the workshop sees it (no budget, advance, rate or bill), for roles without "orders". */
function orderFor(c: Ctx, o: Rec<Order>) {
  if (can(c, "orders")) return o;
  const d = o.data;
  return { id: o.id, entity: o.entity, status: o.status, title: o.title, day: o.day, data: { number: d.number, title: d.title, customer_name: firstName(d.customer_name), purity: d.purity, weight_min: d.weight_min, weight_max: d.weight_max, brief: d.brief, stage: d.stage, stage_dates: d.stage_dates, approval: d.approval, due: d.due, designer: d.designer, craftsman: d.craftsman, status: d.status, design: d.design ? { version: d.design.version, note: d.design.note, files: d.design.files, parts: d.design.parts, date: d.design.date } : null } };
}

/** A repair without its price, for roles that don't see money (the workshop). */
function withoutQuote<T extends { quote?: unknown }>(x: T, strip: boolean): Omit<T, "quote"> | T {
  if (!strip) return x;
  const { quote: _q, ...rest } = x;
  return rest;
}
const mgOf = (v: unknown, label: string, field: string): number => {
  const x = Math.round(Number(v));
  if (!(x > 0 && x <= 10_000_000)) throw bad(`Enter ${label} in milligrams.`, field);
  return x;
};

// ---------- Today ----------

api.get("/today", async (c) => {
  need(c, "dashboard");
  const env = c.env;
  const today = todayOf(env);
  const [s, cur, users] = await Promise.all([settingsOf(env), currentRates(env), usersOf(env)]);
  const out: Record<string, unknown> = { today, now: nowOf(env).at };
  const basic = await basicToday(env);
  out.queue = basic.queue;
  out.unread = can(c, "messages") ? basic.unread : 0;
  if (can(c, "billing")) {
    const money = { collected: basic.collected, open_invoices: basic.open_invoices, outstanding: basic.outstanding, week: basic.week };
    // Also at the top level: the shape the shared Today page (StubToday) reads until Jewellery has its own.
    Object.assign(out, money, { money });
  }
  const seesRates = can(c, "rates");
  out.rates = { set: cur.today, date: cur.date, card: seesRates ? ratesCard(cur, s, today) : null, can_set: can(c, "rates", "edit"), warning: cur.today ? null : "Today's rates aren't set yet. Prices, bills, quotes and old gold all use them, so set them before the first customer." };
  if (can(c, "orders") || can(c, "workshop")) {
    const orders = await listAll<Order>(env.DB, "order", { notStatus: ["delivered", "cancelled"], sort: "day" });
    const lite = (o: Rec<Order>) => ({ id: o.id, number: o.data.number, title: o.data.title, customer_name: o.data.customer_name, stage: o.data.stage, stage_label: stageLabel(o.data.stage), due: o.data.due, due_label: day(o.data.due, today), late: !!o.data.due && o.data.due < today, approval: o.data.approval, designer: userName(users, o.data.designer) });
    out.orders = {
      open: orders.length,
      due_soon: orders.filter((o) => o.data.stage !== "ready" && o.data.due && o.data.due <= addDays(today, 7)).map(lite),
      waiting_approval: orders.filter((o) => o.data.approval === "waiting").map(lite),
      changes: orders.filter((o) => o.data.approval === "changes").map(lite),
      ready: orders.filter((o) => o.data.stage === "ready").map(lite),
      by_stage: ORDER_STAGES.filter((x) => x.value !== "delivered").map((x) => ({ stage: x.value, label: x.label, count: orders.filter((o) => o.data.stage === x.value).length })),
    };
  }
  if (can(c, "repairs") || can(c, "workshop")) {
    const repairs = await listAll<Repair>(env.DB, "repair", { notStatus: ["delivered", "cancelled"], sort: "day" });
    const lite = (r: Rec<Repair>) => ({ ...withoutQuote(repairView(r, today), !can(c, "repairs")), customer_name: r.data.customer_name, late: !!r.data.ready_by && r.data.ready_by < today && r.data.status !== "ready" });
    out.repairs = { open: repairs.length, due: repairs.filter((r) => r.data.status !== "ready" && r.data.ready_by && r.data.ready_by <= addDays(today, 1)).map(lite), ready: repairs.filter((r) => r.data.status === "ready").map(lite) };
  }
  if (can(c, "consultations")) {
    const list = await listAll<Consult>(env.DB, "consultation", { from: today, to: addDays(today, 6), notStatus: ["cancelled"], sort: "start" });
    out.consultations = list.map((x) => ({ id: x.id, name: x.data.name, start: x.data.start, label: at(x.data.start, today), mode: x.data.mode, mode_label: optionLabel(CONSULT_MODES, x.data.mode), topic: x.data.topic, host: userName(users, x.data.host), status: x.data.status, today: x.data.start.slice(0, 10) === today }));
  }
  if (can(c, "craftsmen") || can(c, "workshop")) {
    const jobs = await listAll<Job>(env.DB, "job", { status: ["issued"], sort: "day" });
    const out_ = PURITIES.map((p) => ({ purity: p.key, label: p.label, weight: jobs.filter((j) => j.data.purity === p.key).reduce((sum, j) => sum + j.data.metal_issued, 0) })).filter((x) => x.weight > 0).map((x) => ({ ...x, weight_label: grams(x.weight) }));
    out.jobs = { out: jobs.length, metal_out: out_, overdue: jobs.filter((j) => j.data.due && j.data.due < today).map((j) => ({ id: j.id, number: j.data.number, craftsman_name: j.data.craftsman_name, description: j.data.description, due: j.data.due, due_label: day(j.data.due, today), days_late: daysBetween(j.data.due, today), metal: `${grams(j.data.metal_issued)} of ${purityOf(j.data.purity).label}` })) };
  }
  if (can(c, "customers")) {
    const custs = await listAll<Cust>(env.DB, "customer", { limit: 2000 });
    const soon: { id: string; name: string; what: string; date: string; label: string; greetings: boolean; who: string }[] = [];
    for (const cu of custs)
      for (const o of cu.data.occasions ?? []) {
        for (let i = 0; i < 7; i++) {
          const d = addDays(today, i);
          if (o.date && o.date.slice(5) === d.slice(5)) soon.push({ id: cu.id, name: cu.data.name, what: o.what, date: d, label: day(d, today), greetings: cu.data.greetings, who: o.who });
        }
      }
    out.occasions = soon.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 12);
    const enquiries = await listAll<Enquiry>(env.DB, "enquiry", { status: ["new"], sort: "-updated", limit: 10 });
    out.enquiries = enquiries.map((e) => ({ id: e.id, name: e.data.name, kind: e.data.kind, brief: e.data.brief || e.data.message.slice(0, 160), budget: e.data.budget ? m(e.data.budget) : null, created: e.created_at }));
  }
  // Stores module, with two stores or more: transfers on the way between them.
  if (await storesFor(c)) {
    const ways = await transfersToday(c);
    if (ways.length) out.transfers = ways;
  }
  if (can(c, "plans")) {
    const plans = await listAll<Plan>(env.DB, "plan", { status: ["active"] });
    out.instalments = plans.flatMap((p) => p.data.instalments.filter((i) => !i.paid_on && i.due <= addDays(today, 7)).slice(0, 1).map((i) => ({ plan_id: p.id, number: p.data.number, customer_name: p.data.customer_name, n: i.n, due: i.due, due_label: day(i.due, today), overdue: i.due < today, amount: m(p.data.monthly) })));
  }
  return c.json(out);
});

/** The studio's pricing settings, read-only, for the calculator and forms (Settings changes them). */
api.get("/settings", async (c) => {
  need(c, "dashboard");
  const s = await settingsOf(c.env);
  // Making charges, limits and plan terms are pricing: only for roles that see prices (not the workshop's craftsmen).
  const pricing = can(c, "rates") ? { making: s.making, styles: s.styles, wastage: s.wastage, hallmark: s.hallmark, old_gold_deduction: s.old_gold_deduction, gst: s.gst, advance_pct: s.advance_pct, pan_limit: s.pan_limit, cash_limit: s.cash_limit, plan: s.plan } : {};
  return c.json({ settings: { purities: s.purities, ...pricing, order_weeks: s.order_weeks, repair_days: s.repair_days, hours: s.hours, consult: s.consult }, purities: PURITY_OPTIONS, categories: CATEGORIES, styles: STYLES, specialities: SPECIALITIES, occasions: OCCASION_TAGS, pay_modes: JEWELLERY_PAY_MODES, stages: ORDER_STAGES });
});

// ---------- Rates ----------

api.get("/rates", async (c) => {
  need(c, "rates");
  const today = todayOf(c.env);
  const days = Math.min(Math.max(Number(c.req.query("days")) || 30, 1), 400);
  const [s, cur, users, hist] = await Promise.all([settingsOf(c.env), currentRates(c.env), usersOf(c.env), listAll<RateRow>(c.env.DB, "rate", { from: addDays(today, -days), to: today, sort: "-day" })]);
  return c.json({ today, set: cur.today, card: ratesCard(cur, s, today), history: hist.map((r) => ({ id: r.id, date: r.data.date, k24: r.data.k24, k22: r.data.k22, k18: r.data.k18, k14: r.data.k14, silver: r.data.silver, platinum: r.data.platinum, note: r.data.note, set_by: userName(users, r.data.set_by), set_at: r.data.set_at })), purities: s.purities, can_set: can(c, "rates", "edit") });
});

/** Today's rates, from the morning's board: paise a gram for each purity sold. Send confirm: true to save a big jump. */
api.put("/rates", async (c) => {
  const u = need(c, "rates", "edit");
  const b = await body(c.req.raw, 4000);
  const rec = await setRates(c.env, todayOf(c.env), b, u.id);
  const s = await settingsOf(c.env);
  return c.json({ rates: rec, card: ratesCard(await currentRates(c.env), s, todayOf(c.env)) });
});

// ---------- The calculator ----------

/** A price breakdown at today's rate (or `rate`, paise a gram), for any piece described. */
api.post("/price", async (c) => {
  need(c, "rates");
  const b = await body(c.req.raw, 20_000);
  const [s, cur] = await Promise.all([settingsOf(c.env), currentRates(c.env)]);
  const purity = b.purity;
  if (!isPurity(purity)) throw bad("Choose the metal.", "purity");
  const net = b.net !== undefined ? mgOf(b.net, "the net weight", "net") : parseGrams(b.grams);
  if (!net) throw bad("Enter the weight.", "grams");
  const rate = b.rate !== undefined && b.rate !== null ? Math.round(Number(b.rate)) : cur.rates[purity];
  if (!(rate > 0)) throw new HttpError(409, `There's no ${purityOf(purity).label} rate yet. Set today's rates first.`);
  const breakdown = priceIt({
    purity,
    net,
    rate,
    making: makingOf(s, { making_kind: typeof b.making_kind === "string" ? b.making_kind : b.making_pct !== undefined ? "percent" : "default", making_pct: n(b.making_pct), making_amount: n(b.making_amount), category: typeof b.category === "string" ? b.category : "other", style: typeof b.style === "string" ? b.style : undefined }),
    wastage: n(b.wastage) ?? s.wastage,
    stones: Array.isArray(b.stones) ? stoneLines(b.stones as Piece["stones"]) : [],
    hallmark: purityOf(purity).metal === "gold" && Number(b.hallmark_pieces ?? 0) > 0 ? { pieces: Math.round(Number(b.hallmark_pieces)), each: s.hallmark } : null,
    own_metal: b.own_metal === true,
    gst: s.gst,
  });
  return c.json({ breakdown, rate_date: b.rate ? null : cur.date, today_rates: cur.today, pan_needed: breakdown.total > s.pan_limit });
});

// ---------- Catalogue and stock ----------

const pieceRow = (p: Rec<Piece>, s: JewellerySettings, rates: ReturnType<typeof ratesOfRow>, cost: number | null | undefined) => {
  const b = pricePiece(s, p.data, rates);
  return { ...p, net: netOf(p.data), net_label: grams(netOf(p.data)), gross_label: grams(p.data.gross), price: { total: b.total, about: roundHundred(b.total), label: `about ${money(roundHundred(b.total))}`, value: b.value, making: b.lines.find((l) => l.key === "making")?.amount ?? 0 }, ...(cost !== undefined ? { cost } : {}) };
};

async function costsFor(env: Env, ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const list = await listAll<{ piece_id: string; amount: number }>(env.DB, "cost", { parents: ids });
  for (const x of list) out.set(x.data.piece_id, x.data.amount);
  return out;
}

/** The catalogue with prices at today's rate; cost prices too for roles with "costs". */
api.get("/pieces", async (c) => {
  need(c, "catalogue");
  const q = c.req.query();
  const [s, cur, stores] = await Promise.all([settingsOf(c.env), currentRates(c.env), storesFor(c)]);
  const match: Record<string, string> = {};
  for (const k of ["category", "purity", "location"]) if (q[k]) match[k] = q[k]!;
  const limit = Math.min(Number(q.limit) || 200, 500);
  const offset = Number(q.offset) || 0;
  const lq = { status: q.status ? q.status.split(",") : undefined, match, q: q.q || null, sort: q.sort || "-updated" };
  // A store filter (stores module, two stores or more): pieces without a store are the main store's, so it's filtered here.
  const branch = stores && q.branch && stores.byId.has(q.branch) ? q.branch : "";
  let list: { items: Rec<Piece>[]; total: number };
  if (branch) {
    const all = (await listAll<Piece & { branch_id?: string }>(c.env.DB, "piece", lq)).filter((p) => stores!.of(p.data.branch_id) === branch);
    list = { items: all.slice(offset, offset + limit), total: all.length };
  } else list = await listRecs<Piece>(c.env.DB, "piece", { ...lq, limit, offset });
  const costs = can(c, "costs") ? await costsFor(c.env, list.items.map((p) => p.id)) : null;
  const way = stores ? await onTheWay(c.env) : null;
  const items = list.items.map((p) => {
    const row = pieceRow(p, s, cur.rates, costs ? (costs.get(p.id) ?? null) : undefined);
    return stores ? { ...row, ...storeBits(stores, way!, p as Rec<Piece & { branch_id?: string }>) } : withoutStore(row);
  });
  return c.json({ items, total: list.total, rates: { date: cur.date, today: cur.today } });
});

/** A piece's store, and the transfer it's on while it's between stores. */
function storeBits(stores: Stores, way: Map<string, { transfer_id: string; number: string; to_branch: string }>, p: Rec<Piece & { branch_id?: string }>) {
  const w = way.get(p.id);
  return { store: stores.lite(p.data.branch_id), on_the_way: w ? { transfer_id: w.transfer_id, number: w.number, to: stores.lite(w.to_branch) } : null };
}

api.get("/pieces/:id", async (c) => {
  need(c, "catalogue");
  const p = await mustGet<Piece>(c.env.DB, c.req.param("id"), "piece");
  const [s, cur] = await Promise.all([settingsOf(c.env), currentRates(c.env)]);
  const files = await c.env.DB.prepare("SELECT id, name, type, size, created_at FROM files WHERE entity = 'piece' AND entity_id = ? ORDER BY created_at").bind(p.id).all();
  const cost = can(c, "costs") ? ((await listAll(c.env.DB, "cost", { parent: p.id }))[0] ?? null) : undefined;
  const sale = p.data.invoice_id ? await getRec<Inv>(c.env.DB, p.data.invoice_id, "invoice") : null;
  const breakdown = pricePiece(s, p.data, cur.rates);
  const margin = cost && cost.data ? breakdown.value - Number((cost.data as { amount: number }).amount) : undefined;
  const stores = await storesFor(c);
  const where = stores ? { ...storeBits(stores, await onTheWay(c.env), p as Rec<Piece & { branch_id?: string }>), other_stores: stores.list.filter((b) => b.data.status !== "closed" && b.id !== stores.of((p.data as Piece & { branch_id?: string }).branch_id)).length, can_send: can(c, "branches", "edit") } : {};
  return c.json({ piece: stores ? p : withoutStore(p), breakdown, rates: { date: cur.date, today: cur.today }, files: files.results, ...(cost !== undefined ? { cost, margin } : {}), bill: sale && can(c, "billing") ? { id: sale.id, number: sale.data.number, status: sale.data.status } : null, ...where });
});

/** A piece's cost price (owner and accounts). */
api.post("/pieces/:id/cost", async (c) => {
  const u = need(c, "costs", "edit");
  const p = await mustGet<Piece>(c.env.DB, c.req.param("id"), "piece");
  const b = await body(c.req.raw, 2000);
  const amount = Math.round(Number(b.amount));
  if (!(Number.isInteger(amount) && amount >= 0)) throw bad("Enter the cost price.", "amount");
  const existing = (await listAll(c.env.DB, "cost", { parent: p.id }))[0];
  const data = { piece_id: p.id, tag: p.data.tag, amount, supplier: String(b.supplier ?? "").slice(0, 120), date: typeof b.date === "string" && b.date ? b.date : todayOf(c.env), notes: String(b.notes ?? "").slice(0, 300) };
  const cost = existing ? await updateRec(c.env.DB, "cost", existing.id, data, { user: u.id }) : await createRec(c.env.DB, "cost", data, { user: u.id });
  return c.json(cost);
});

/** Where a piece is: the showcase, the locker, with a craftsman or with a customer on approval. */
api.post("/pieces/:id/move", async (c) => {
  const u = need(c, "catalogue", "edit");
  const b = await body<{ location?: string; note?: string }>(c.req.raw, 2000);
  const p = await mustGet<Piece>(c.env.DB, c.req.param("id"), "piece");
  const blocked = await transitBlock(c.env, p, "moved");
  if (blocked) throw new HttpError(409, blocked);
  const moved = await updateRec(c.env.DB, "piece", p.id, { location: b.location, location_note: String(b.note ?? "").slice(0, 120) }, { user: u.id });
  return c.json((await storesFor(c)) ? moved : withoutStore(moved));
});

/** Holds a piece for a customer (customer_id), or puts it back in stock (customer_id null). */
api.post("/pieces/:id/reserve", async (c) => {
  const u = need(c, "catalogue", "edit");
  const p = await mustGet<Piece>(c.env.DB, c.req.param("id"), "piece");
  if (p.data.status === "sold") throw new HttpError(409, "This piece is sold.");
  const { customer_id } = await body<{ customer_id?: string | null }>(c.req.raw, 500);
  const shown = async <T extends { data: unknown }>(r: T) => ((await storesFor(c)) ? r : withoutStore(r));
  if (!customer_id) return c.json(await shown(await updateRec(c.env.DB, "piece", p.id, { status: "in_stock", reserved_for: "", reserved_name: "" }, { user: u.id })));
  const blocked = await transitBlock(c.env, p, "held for a customer");
  if (blocked) throw new HttpError(409, blocked);
  const cu = await mustGet<Cust>(c.env.DB, customer_id, "customer");
  return c.json(await shown(await updateRec(c.env.DB, "piece", p.id, { status: "reserved", reserved_for: cu.id, reserved_name: cu.data.name }, { user: u.id })));
});

/** Stock by purity, in grams, valued at today's rate (and at cost for roles with "costs"). */
api.get("/stock", async (c) => {
  need(c, "catalogue");
  const [s, cur, all, stores] = await Promise.all([settingsOf(c.env), currentRates(c.env), listAll<Piece & { branch_id?: string }>(c.env.DB, "piece", { status: ["in_stock", "reserved"] }), storesFor(c)]);
  // A store filter (stores module, two stores or more).
  const branch = stores && c.req.query("branch") && stores.byId.has(c.req.query("branch")!) ? c.req.query("branch")! : "";
  const pieces = branch ? all.filter((p) => stores!.of(p.data.branch_id) === branch) : all;
  const costs = can(c, "costs") ? await costsFor(c.env, pieces.map((p) => p.id)) : null;
  const rows = PURITIES.map((pu) => {
    const mine = pieces.filter((p) => p.data.purity === pu.key);
    const net = mine.reduce((sum, p) => sum + netOf(p.data), 0);
    const metal = Math.round((net * cur.rates[pu.key]) / 1000);
    const price = mine.reduce((sum, p) => sum + pricePiece(s, p.data, cur.rates).total, 0);
    return { purity: pu.key, label: pu.label, pieces: mine.length, gross: mine.reduce((sum, p) => sum + p.data.gross, 0), net, net_label: grams(net), fine: Math.round((net * pu.fineness) / 1000), fine_label: grams(Math.round((net * pu.fineness) / 1000)), metal_value: metal, price_value: price, ...(costs ? { cost: mine.reduce((sum, p) => sum + (costs.get(p.id) ?? 0), 0) } : {}), ...(stores ? { by_store: stores.list.map((b) => ({ id: b.id, code: b.data.code, pieces: mine.filter((p) => stores.of(p.data.branch_id) === b.id).length })).filter((x) => x.pieces > 0) } : {}) };
  }).filter((r) => r.pieces > 0);
  const byCategory = CATEGORIES.map((cat) => ({ category: cat.value, label: cat.label, pieces: pieces.filter((p) => p.data.category === cat.value).length })).filter((x) => x.pieces > 0);
  return c.json({ rates: { date: cur.date, today: cur.today }, ...(stores ? { branch } : {}), by_purity: rows, by_category: byCategory, totals: { pieces: pieces.length, metal_value: rows.reduce((sum, r) => sum + r.metal_value, 0), price_value: rows.reduce((sum, r) => sum + r.price_value, 0), ...(costs ? { cost: rows.reduce((sum, r) => sum + (r.cost ?? 0), 0) } : {}) } });
});

// ---------- Custom orders ----------

api.get("/orders", async (c) => {
  need(c, "orders");
  const q = c.req.query();
  const today = todayOf(c.env);
  const [s, cur] = await Promise.all([settingsOf(c.env), currentRates(c.env)]);
  const list = await listAll<Order>(c.env.DB, "order", { status: q.status ? q.status.split(",") : undefined, notStatus: q.status ? undefined : ["cancelled"], match: q.stage ? { stage: q.stage } : undefined, sort: "day" });
  const items = [];
  for (const o of list) {
    const quote = await quoteOrder(c.env, o.data, s, cur);
    const inv = o.data.invoice_id ? await getRec<Inv>(c.env.DB, o.data.invoice_id, "invoice") : null;
    const paid = inv?.data.paid ?? 0;
    items.push({ ...o, stage_label: stageLabel(o.data.stage), due_label: day(o.data.due, today), late: !!o.data.due && o.data.due < today && !["ready", "delivered"].includes(o.data.stage), estimate: quote.breakdown.total, locked: quote.locked, paid, balance: Math.max(0, (inv && inv.data.status !== "draft" ? (inv.amount ?? 0) : quote.breakdown.total) - paid) });
  }
  return c.json({ items, today });
});

/** Everything on one order: the quote (at the locked rate once there's an advance), stages, design, payments, files and job work. */
api.get("/orders/:id", async (c) => {
  need(c, "orders");
  const env = c.env;
  const o = await mustGet<Order>(env.DB, c.req.param("id"), "order");
  const today = todayOf(env);
  const [s, users] = await Promise.all([settingsOf(env), usersOf(env)]);
  const quote = await quoteOrder(env, o.data, s);
  const inv = o.data.invoice_id ? await getRec<Inv>(env.DB, o.data.invoice_id, "invoice") : null;
  const pays = inv ? await listAll<Pay>(env.DB, "payment", { parent: inv.id, sort: "day" }) : [];
  const files = await env.DB.prepare("SELECT id, name, type, size, created_at FROM files WHERE entity = 'order' AND entity_id = ? ORDER BY created_at").bind(o.id).all<{ id: string; name: string; type: string; size: number; created_at: string }>();
  const jobs = await listAll<Job>(env.DB, "job", { ref: o.id, sort: "day" });
  const seesLabour = can(c, "craftsmen");
  const link = o.data.approval === "waiting" ? await approvalLink(env, o.id) : null;
  const paid = pays.reduce((sum, p) => sum + p.data.amount, 0);
  const total = inv && inv.data.status !== "draft" ? (inv.amount ?? 0) : quote.breakdown.total;
  return c.json({
    order: o,
    quote,
    stages: stageSteps(o.data, today, false),
    designer: userName(users, o.data.designer),
    craftsman: userName(users, o.data.craftsman),
    invoice: inv && can(c, "billing") ? { id: inv.id, number: inv.data.number, status: inv.data.status, total: inv.amount, paid: inv.data.paid ?? 0 } : null,
    payments: can(c, "billing") ? pays.map((p) => ({ id: p.id, receipt: p.data.receipt, date: p.data.date, amount: p.data.amount, mode: p.data.mode, reference: p.data.reference })) : [],
    paid,
    balance: Math.max(0, total - paid),
    approval_link: link?.link ?? null,
    files: files.results.map((f) => ({ ...f, in_design: o.data.design?.files.includes(f.id) ?? false })),
    jobs: jobs.map((j) => ({ id: j.id, number: j.data.number, craftsman_name: j.data.craftsman_name, work: j.data.work, description: j.data.description, purity: j.data.purity, metal_issued: j.data.metal_issued, due: j.data.due, status: j.data.status, ...(seesLabour ? { labour: j.data.labour } : {}) })),
    checks: inv ? await checksFor(env, inv, s) : null,
  });
});

/** Moves an order on (the workshop moves the making stages). `force` (orders edit only) goes past a design the customer hasn't approved. */
api.post("/orders/:id/stage", async (c) => {
  const u = needAny(c, [["orders", "edit"], ["workshop", "edit"]]);
  const b = await body<{ stage?: string; note?: string; force?: boolean; planned?: Record<string, string> }>(c.req.raw, 4000);
  const force = b.force === true && can(c, "orders", "edit");
  const o = await moveStage(c.env, c.req.param("id"), String(b.stage ?? ""), u, { note: b.note, force, planned: b.planned });
  return c.json({ order: orderFor(c, o), stages: stageSteps(o.data, todayOf(c.env), false) });
});

/** Planned dates for stages ({ casting: "2026-12-01" }), shown on the customer's tracker. */
api.post("/orders/:id/plan", async (c) => {
  const u = needAny(c, [["orders", "edit"], ["workshop", "edit"]]);
  const b = await body<{ planned?: Record<string, string> }>(c.req.raw, 4000);
  const o = await mustGet<Order>(c.env.DB, c.req.param("id"), "order");
  const dates = { ...(o.data.stage_dates ?? {}) };
  for (const [k, v] of Object.entries(b.planned ?? {})) if (STAGES.includes(k) && (v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v))) dates[k] = { ...dates[k], planned: v || undefined };
  const updated = await updateRec<Order>(c.env.DB, "order", o.id, { stage_dates: dates }, { user: u.id });
  return c.json({ order: orderFor(c, updated), stages: stageSteps(updated.data, todayOf(c.env), false) });
});

/** Sends the design (files already on the order) to the customer to approve on their link. */
api.post("/orders/:id/design", async (c) => {
  const u = needAny(c, [["orders", "edit"], ["workshop", "edit"]]);
  const b = await body(c.req.raw, 20_000);
  const r = await sendDesign(c.env, c.req.param("id"), b, u);
  return c.json({ ...r, order: orderFor(c, r.order) });
});

api.get("/orders/:id/approval-link", async (c) => {
  need(c, "orders");
  const o = await mustGet<Order>(c.env.DB, c.req.param("id"), "order");
  if (!o.data.design) throw new HttpError(409, "No design has been sent for approval yet.");
  const link = await approvalLink(c.env, o.id);
  if (!link) throw new HttpError(503, "Public links are switched off on this install (LINK_SECRET isn't set).");
  return c.json({ link: link.link });
});

/** The customer's decision, recorded by the team (when they approve in the studio or on a call). */
api.post("/orders/:id/approval", async (c) => {
  const u = need(c, "orders", "edit");
  const b = await body<{ decision?: string; note?: string }>(c.req.raw, 4000);
  return c.json(await decideDesign(c.env, c.req.param("id"), { decision: String(b.decision ?? ""), note: b.note }, u));
});

/** A payment towards an order: the first is the advance, and locks today's rate on it. */
api.post("/orders/:id/payments", async (c) => {
  const u = need(c, "billing", "edit");
  const b = await body(c.req.raw, 4000);
  if (b.mode === "old_gold" || b.mode === "plan") throw bad(b.mode === "old_gold" ? "Use old gold from its exchange record." : "Redeem the savings plan from the plan.", "mode");
  const r = await payOrder(c.env, c.req.param("id"), { amount: Number(b.amount), mode: String(b.mode ?? "upi"), reference: typeof b.reference === "string" ? b.reference : "", date: typeof b.date === "string" ? b.date : undefined }, u.id);
  if (b.notify !== false) {
    const rate = r.locked && r.order.data.rate_locked ? ` Your ${purityOf(r.order.data.purity).label} rate of ${money(r.order.data.rate_locked)} a gram is now locked for this order.` : "";
    await tell(c.env, r.order.data.customer_id, "advance_received", { amount: money(r.payment.data.amount), title: r.order.data.title.toLowerCase(), number: r.order.data.number, rate }, `Receipt to ${r.order.data.customer_name} for ${money(r.payment.data.amount)}`, { entity: "order", id: r.order.id });
  }
  return c.json(r, 201);
});

api.post("/orders/:id/oldgold", async (c) => {
  const u = need(c, "oldgold", "edit");
  const { oldgold_id } = await body<{ oldgold_id?: string }>(c.req.raw, 500);
  return c.json(await useOldGold(c.env, String(oldgold_id ?? ""), { order_id: c.req.param("id") }, u.id));
});

api.post("/orders/:id/plan-redeem", async (c) => {
  const u = need(c, "plans", "edit");
  const { plan_id } = await body<{ plan_id?: string }>(c.req.raw, 500);
  return c.json(await redeemPlan(c.env, String(plan_id ?? ""), { order_id: c.req.param("id") }, u.id));
});

/** Hands the order over: the final weight on its bill at the locked rate, the bill issued (with the PAN check), the order delivered. */
api.post("/orders/:id/deliver", async (c) => {
  const u = need(c, "orders", "edit");
  need(c, "billing", "edit");
  const b = await body<{ final_weight?: number; stones?: Piece["stones"]; hallmark_pieces?: number }>(c.req.raw, 20_000);
  const r = await deliverOrder(c.env, c.req.param("id"), { final_weight: Number(b.final_weight), stones: b.stones, hallmark_pieces: b.hallmark_pieces }, u.id);
  return c.json({ ...r, bill: await billView(c.env, r.invoice) });
});

api.post("/orders/:id/ready-message", async (c) => {
  need(c, "orders", "edit");
  const o = await mustGet<Order>(c.env.DB, c.req.param("id"), "order");
  if (o.data.stage !== "ready") throw new HttpError(409, "The order isn't ready yet.");
  return c.json({ sent: await orderReadyMessage(c.env, o) });
});

api.post("/orders/:id/cancel", async (c) => {
  const u = need(c, "orders", "edit");
  const { reason } = await body<{ reason?: string }>(c.req.raw, 2000);
  const o = await mustGet<Order>(c.env.DB, c.req.param("id"), "order");
  if (o.data.status === "delivered") throw new HttpError(409, "This order is delivered.");
  const inv = o.data.invoice_id ? await getRec<Inv>(c.env.DB, o.data.invoice_id, "invoice") : null;
  if (inv && (inv.data.paid ?? 0) > 0) throw new HttpError(409, "This order has payments. Settle them with the customer first, then remove them in Billing.");
  return c.json(await updateRec(c.env.DB, "order", o.id, { status: "cancelled", notes: [o.data.notes, `Cancelled: ${String(reason ?? "").trim() || "no reason given"}.`].filter(Boolean).join("\n") }, { user: u.id }));
});

// ---------- Repairs ----------

api.get("/repairs", async (c) => {
  needAny(c, [["repairs", "view"], ["workshop", "view"]]);
  const q = c.req.query();
  const today = todayOf(c.env);
  const money_ = can(c, "repairs");
  const list = await listAll<Repair>(c.env.DB, "repair", { status: q.status ? q.status.split(",") : undefined, sort: "day" });
  // The record's promoted amount is the quote too, so it goes with it.
  return c.json({ items: list.map((r) => ({ ...r, amount: money_ ? r.amount : null, data: money_ ? r.data : withoutQuote(r.data, true), view: withoutQuote(repairView(r, today), !money_), late: !!r.data.ready_by && r.data.ready_by < today && !["ready", "delivered", "cancelled"].includes(r.data.status) })) });
});

/** A repair moves on: with a craftsman, ready (weighed out; the customer is told), delivered (billed at the quote). */
api.post("/repairs/:id/status", async (c) => {
  const u = needAny(c, [["repairs", "edit"], ["workshop", "edit"]]);
  const b = await body<{ status?: string; weight_out?: number; craftsman_id?: string; note?: string }>(c.req.raw, 4000);
  if (b.status === "delivered") need(c, "repairs", "edit");
  const r = await repairStatus(c.env, c.req.param("id"), String(b.status ?? ""), { weight_out: b.weight_out, craftsman_id: b.craftsman_id, note: b.note }, u);
  return c.json(can(c, "repairs") ? r : { ...r, data: withoutQuote(r.data, true) });
});

api.post("/repairs/:id/ready-message", async (c) => {
  need(c, "repairs", "edit");
  const r = await mustGet<Repair>(c.env.DB, c.req.param("id"), "repair");
  if (r.data.status !== "ready") throw new HttpError(409, "The repair isn't ready yet.");
  return c.json({ sent: await repairReadyMessage(c.env, r) });
});

// ---------- Craftsmen and job work ----------

api.get("/craftsmen", async (c) => {
  need(c, "craftsmen");
  const [list, bal, jobs] = await Promise.all([listAll<Craftsman>(c.env.DB, "craftsman", { sort: "title" }), balances(c.env), listAll<Job>(c.env.DB, "job", { status: ["received"] })]);
  return c.json({ items: list.map((x) => ({ ...x, balance: bal.find((b) => b.craftsman_id === x.id) ?? null, labour_due: jobs.filter((j) => j.data.craftsman_id === x.id).reduce((s, j) => s + (j.data.labour ?? 0), 0) })) });
});

api.get("/craftsmen/:id", async (c) => {
  need(c, "craftsmen");
  const today = todayOf(c.env);
  const cr = await mustGet<Craftsman>(c.env.DB, c.req.param("id"), "craftsman");
  const [jobs, bal] = await Promise.all([listAll<Job>(c.env.DB, "job", { parent: cr.id, sort: "-day" }), balances(c.env)]);
  return c.json({
    craftsman: cr,
    balance: bal.find((b) => b.craftsman_id === cr.id) ?? null,
    jobs: jobs.map((j) => ({ ...j, short: jobShort(j.data), short_label: jobShort(j.data) ? grams(jobShort(j.data)) : "", late: j.data.status === "issued" && !!j.data.due && j.data.due < today })),
    labour: { due: jobs.filter((j) => j.data.status === "received").reduce((s, j) => s + (j.data.labour ?? 0), 0), paid: jobs.filter((j) => j.data.status === "settled").reduce((s, j) => s + (j.data.labour ?? 0), 0) },
  });
});

/** Who holds how much metal, by purity, in grams (no money). */
api.get("/balances", async (c) => {
  needAny(c, [["craftsmen", "view"], ["workshop", "view"]]);
  return c.json({ items: await balances(c.env) });
});

/** Issues metal (and stones) to a craftsman for a job. */
api.post("/jobs", async (c) => {
  const u = needAny(c, [["craftsmen", "edit"], ["workshop", "edit"]]);
  const b = await body<IssueInput>(c.req.raw, 20_000);
  const job = await issueJob(c.env, b, u);
  return c.json(can(c, "craftsmen") ? job : jobForWorkshop(job), 201);
});

/** A job as the workshop sees it: no labour, and the stones without their value. */
const jobForWorkshop = (job: Rec<Job>) => ({ ...job, data: { ...job.data, labour: null, stones: (job.data.stones ?? []).map((x) => ({ type: x.type, count: x.count, carat: x.carat, weight: x.weight, note: x.note })) } });

/** The finished piece back: its weight, the stones in it and any metal returned. Labour (craftsmen module) is from the rate card unless given. */
api.post("/jobs/:id/receive", async (c) => {
  const u = needAny(c, [["craftsmen", "edit"], ["workshop", "edit"]]);
  const b = await body<{ received_weight?: number; stones_set?: number; metal_returned?: number; labour?: number | null }>(c.req.raw, 4000);
  const job = await receiveJob(c.env, c.req.param("id"), b, u, can(c, "craftsmen", "edit"));
  return c.json({ ...(can(c, "craftsmen") ? job : jobForWorkshop(job)), short: jobShort(job.data) });
});

api.post("/jobs/:id/pay", async (c) => {
  const u = need(c, "craftsmen", "edit");
  return c.json(await payLabour(c.env, c.req.param("id"), u));
});

/** The labour a job would come to on the craftsman's rate card. */
api.get("/jobs/:id/labour", async (c) => {
  need(c, "craftsmen");
  const job = await mustGet<Job>(c.env.DB, c.req.param("id"), "job");
  const cr = await mustGet<Craftsman>(c.env.DB, job.data.craftsman_id, "craftsman");
  const finished = job.data.received_weight ? job.data.received_weight - (job.data.stones_set ?? 0) : job.data.metal_issued;
  return c.json({ labour: labourFor(cr.data, job.data, finished) });
});

// ---------- Old gold ----------

/** What old gold is worth at today's rates, before it's recorded. */
api.post("/oldgold/estimate", async (c) => {
  need(c, "oldgold");
  const b = await body<{ items?: OldGold["items"]; deduction?: number }>(c.req.raw, 20_000);
  const [s, cur] = await Promise.all([settingsOf(c.env), currentRates(c.env)]);
  if (!cur.today) throw new HttpError(409, "Set today's rates first: old gold is valued at today's rate.");
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 30);
  if (!items.length) throw bad("Add the items, with their weight and the purity each tests at.", "items");
  for (const i of items) if (!isPurity(i.purity) || !(Number(i.gross) > 0)) throw bad("Each item needs its gross weight in milligrams and the purity it tests at.", "items");
  return c.json(valueExchange({ items, deduction: b.deduction ?? s.old_gold_deduction }, cur.rates, s));
});

/** Uses an exchange's value towards a bill or an order. */
api.post("/oldgold/:id/use", async (c) => {
  const u = need(c, "oldgold", "edit");
  const b = await body<{ invoice_id?: string; order_id?: string }>(c.req.raw, 500);
  return c.json(await useOldGold(c.env, c.req.param("id"), b, u.id));
});

// ---------- Savings plans ----------

api.get("/plans", async (c) => {
  need(c, "plans");
  const today = todayOf(c.env);
  const [list, s] = await Promise.all([listAll<Plan>(c.env.DB, "plan", { sort: "day" }), settingsOf(c.env)]);
  return c.json({ items: list.map((p) => ({ ...p, view: planView(p, today), worth: planWorth(p.data) })), note: s.plan.note });
});

api.post("/plans/:id/instalments", async (c) => {
  const u = need(c, "plans", "edit");
  const b = await body<{ amount?: number; date?: string; mode?: string; reference?: string }>(c.req.raw, 2000);
  const p = await payInstalment(c.env, c.req.param("id"), b, u.id);
  return c.json({ plan: p, view: planView(p, todayOf(c.env)) });
});

api.post("/plans/:id/redeem", async (c) => {
  const u = need(c, "plans", "edit");
  const b = await body<{ invoice_id?: string; order_id?: string }>(c.req.raw, 500);
  return c.json(await redeemPlan(c.env, c.req.param("id"), b, u.id));
});

// ---------- Bills ----------

/** A draft bill for pieces from stock (by id) or other jewellery described, priced at today's rate. */
api.post("/bills", async (c) => {
  const u = need(c, "billing", "edit");
  const b = await body<{ customer_id?: string; lines?: BillLine[]; notes?: string; branch_id?: string }>(c.req.raw, 100_000);
  // The store it's made at (stores module): the one chosen, else the main store.
  const branch = can(c, "branches") && typeof b.branch_id === "string" ? b.branch_id : undefined;
  const r = await makeBill(c.env, { customer_id: String(b.customer_id ?? ""), lines: Array.isArray(b.lines) ? b.lines : [], notes: b.notes, branch_id: branch }, u.id);
  return c.json(await billFor(c, r.invoice), 201);
});

/** A bill's view, with the store it was made at when the page shows stores, and without it otherwise. */
async function billFor(c: Ctx, inv: Rec<Inv>) {
  const v = await billView(c.env, inv);
  const stores = await storesFor(c);
  if (!stores) return { ...v, invoice: withoutStore(v.invoice) };
  const id = (inv.data as Inv & { branch_id?: string }).branch_id;
  return { ...v, store: id ? stores.lite(id) : null };
}

api.get("/bills/:id", async (c) => {
  need(c, "billing");
  return c.json(await billFor(c, await mustGet<Inv>(c.env.DB, c.req.param("id"), "invoice")));
});

/** Issues a bill: refused above ₹2 lakh without the customer's PAN or Form 60. */
api.post("/bills/:id/issue", async (c) => {
  const u = need(c, "billing", "edit");
  const inv = await issueInvoice(c.env, c.req.param("id"), u.id);
  return c.json(await billFor(c, inv));
});

/** A payment on a bill: cash is refused once a bill's cash would reach ₹2 lakh. */
api.post("/bills/:id/payments", async (c) => {
  const u = need(c, "billing", "edit");
  const b = await body(c.req.raw, 4000);
  if (b.mode === "old_gold" || b.mode === "plan") throw bad(b.mode === "old_gold" ? "Use old gold from its exchange record." : "Redeem the savings plan from the plan.", "mode");
  const pay = await recordPayment(c.env, c.req.param("id"), b, u.id);
  return c.json({ payment: pay, bill: await billFor(c, await mustGet<Inv>(c.env.DB, c.req.param("id"), "invoice")) }, 201);
});

api.get("/bills/:id/checks", async (c) => {
  need(c, "billing");
  return c.json(await checksFor(c.env, await mustGet<Inv>(c.env.DB, c.req.param("id"), "invoice")));
});

// ---------- Consultations ----------

export interface SlotQ {
  day?: string;
  mode?: "studio" | "video" | null;
  from?: string;
  limit?: number;
  days?: number;
}

/** Free consultation times: in the consultation hours, not clashing with another booking, not in the past. */
export async function consultSlots(env: Env, q: SlotQ): Promise<{ start: string; end: string }[]> {
  const s = await settingsOf(env);
  const now = nowOf(env);
  const startDay = q.day ?? q.from ?? now.date;
  const days = q.day ? 1 : (q.days ?? 14);
  const booked = await listAll<Consult>(env.DB, "consultation", { from: startDay, to: addDays(startDay, days), notStatus: ["cancelled"] });
  const out: { start: string; end: string }[] = [];
  for (let i = 0; i < days && out.length < (q.limit ?? 40); i++) {
    const d = addDays(startDay, i);
    if (d < now.date) continue;
    const slots = findSlots({
      day: d,
      duration: s.consult.minutes,
      providers: [{ id: "studio" }],
      clinicHours: s.consult.hours,
      chairs: [],
      booked: booked.map((b) => ({ start: b.data.start, end: b.data.end || addMinutes(b.data.start, s.consult.minutes), provider_id: "studio", chair_id: null })),
      step: 30,
      from: d === now.date ? `${String(Math.min(23, now.hour + 2)).padStart(2, "0")}:00` : undefined,
    });
    for (const x of slots) out.push({ start: x.start, end: x.end });
  }
  return out.slice(0, q.limit ?? 40);
}

/** Books a consultation (from the team, WhatsApp or the website), with a WhatsApp confirmation. */
export async function bookConsult(env: Env, b: { customer_id?: string | null; name: string; phone: string; start: string; mode: "studio" | "video"; topic?: string; brief?: string; source: string; enquiry_id?: string; host?: string }, by: string | null, notify = true): Promise<Rec<Consult>> {
  const s = await settingsOf(env);
  const free = await consultSlots(env, { day: b.start.slice(0, 10), limit: 100 });
  if (!free.some((x) => x.start === b.start)) throw new HttpError(409, "That time was just taken, or it's outside consultation times. Choose another.", "start");
  if (b.mode === "video" && !s.consult.video) throw bad("Consultations are in the studio only.", "mode");
  const users = await usersOf(env);
  const host = b.host || users.find((u) => u.name === s.consult.host)?.id || users.find((u) => u.role === "owner")?.id || "";
  const consult = await createRec<Consult>(env.DB, "consultation", { customer_id: b.customer_id ?? "", name: b.name, phone: b.phone, start: b.start, end: addMinutes(b.start, s.consult.minutes), mode: b.mode, host, topic: (b.topic ?? "").slice(0, 120), brief: (b.brief ?? "").slice(0, 2000), source: b.source, enquiry_id: b.enquiry_id ?? "", status: "booked" }, { user: by });
  if (b.enquiry_id) await updateRec(env.DB, "enquiry", b.enquiry_id, { status: "consultation", consultation_id: consult.id }, { user: by, quiet: true }).catch(() => null);
  if (notify && b.phone) {
    const [brand, business] = await Promise.all([brandOf(env), businessOf(env)]);
    const today = todayOf(env);
    const vars = { name: firstName(b.name), host: userName(users, host) || brand.name, day: day(b.start.slice(0, 10), today), time: formatTime(b.start.slice(11, 16)), where: b.mode === "video" ? "on a video call: we'll send the link before it starts" : "in the studio", studio: brand.name, address: business.address };
    const conv = await conversationFor(env.DB, b.phone, b.name, b.customer_id ? { entity: "customer", id: b.customer_id } : undefined);
    await sendNow(env, conv, await say(env, "jewellery", "consult_booked", "en", vars), { by, meta: { consultation_id: consult.id }, template: { key: "consult_booked", lang: "en", vars } });
  }
  return consult;
}

api.get("/consultations", async (c) => {
  need(c, "consultations");
  const today = todayOf(c.env);
  const from = c.req.query("from") || today;
  const to = c.req.query("to") || addDays(from, 13);
  const [list, users] = await Promise.all([listAll<Consult>(c.env.DB, "consultation", { from, to, sort: "start" }), usersOf(c.env)]);
  return c.json({ items: list.map((x) => ({ ...x, label: at(x.data.start, today), host_name: userName(users, x.data.host), mode_label: optionLabel(CONSULT_MODES, x.data.mode) })), from, to });
});

api.get("/consultations/slots", async (c) => {
  need(c, "consultations");
  const today = todayOf(c.env);
  const dayQ = c.req.query("day");
  const slots = await consultSlots(c.env, { day: dayQ && /^\d{4}-\d{2}-\d{2}$/.test(dayQ) ? dayQ : undefined, limit: 60 });
  return c.json({ slots: slots.map((x) => ({ ...x, label: at(x.start, today) })) });
});

api.post("/consultations", async (c) => {
  const u = need(c, "consultations", "edit");
  const b = await body<{ customer_id?: string; name?: string; phone?: string; start?: string; mode?: string; topic?: string; brief?: string; enquiry_id?: string; host?: string; notify?: boolean }>(c.req.raw, 8000);
  let name = String(b.name ?? "").trim();
  let phone = normalisePhone(String(b.phone ?? "")) ?? "";
  if (b.customer_id) {
    const cu = await mustGet<Cust>(c.env.DB, b.customer_id, "customer");
    name ||= cu.data.name;
    phone ||= cu.data.phone;
  }
  if (name.length < 2) throw bad("Enter their name.", "name");
  if (typeof b.start !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(b.start)) throw bad("Choose a time.", "start");
  const mode = b.mode === "video" ? "video" : "studio";
  return c.json(await bookConsult(c.env, { customer_id: b.customer_id ?? null, name, phone, start: b.start, mode, topic: b.topic, brief: b.brief, source: "phone", enquiry_id: b.enquiry_id, host: b.host }, u.id, b.notify !== false), 201);
});

api.post("/consultations/:id/status", async (c) => {
  const u = need(c, "consultations", "edit");
  const { status } = await body<{ status?: string }>(c.req.raw, 500);
  return c.json(await updateRec(c.env.DB, "consultation", c.req.param("id"), { status }, { user: u.id }));
});

/** A custom order from a consultation or a design enquiry: the customer found by phone, or added. */
api.post("/orders/from", async (c) => {
  const u = need(c, "orders", "edit");
  const b = await body<{ consultation_id?: string; enquiry_id?: string; title?: string; purity?: string; category?: string }>(c.req.raw, 4000);
  const cons = b.consultation_id ? await mustGet<Consult>(c.env.DB, b.consultation_id, "consultation") : null;
  const enq = b.enquiry_id ? await mustGet<Enquiry>(c.env.DB, b.enquiry_id, "enquiry") : cons?.data.enquiry_id ? await getRec<Enquiry>(c.env.DB, cons.data.enquiry_id, "enquiry") : null;
  const name = cons?.data.name || enq?.data.name || "";
  const phone = cons?.data.phone || enq?.data.phone || "";
  if (!name) throw bad("Choose the consultation or the enquiry.");
  const custId = cons?.data.customer_id || enq?.data.customer_id || (phone ? (await customerByPhone(c.env, phone))?.id : "") || (await createRec(c.env.DB, "customer", { name, phone, source: enq?.data.source || "walk_in" }, { user: u.id })).id;
  const purity = isPurity(b.purity) ? b.purity : isPurity(enq?.data.purity) ? (enq!.data.purity as PurityKey) : "k22";
  const s = await settingsOf(c.env);
  const order = await createOrder(c.env, { customer_id: custId, customer_name: name, title: b.title || cons?.data.topic || "Custom design", kind: enq?.data.kind === "copy" ? "copy" : enq?.data.kind === "remake" ? "remake" : "new_design", category: b.category || enq?.data.category || "other", brief: enq?.data.brief || cons?.data.brief || "", purity, budget: enq?.data.budget ?? null, needed_by: enq?.data.needed_by ?? "", designer: cons?.data.host ?? "", enquiry_id: enq?.id ?? "", consultation_id: cons?.id ?? "", advance_pct: s.advance_pct }, u.id);
  if (cons) await updateRec(c.env.DB, "consultation", cons.id, { order_id: order.id, status: cons.data.status === "booked" ? "done" : cons.data.status, customer_id: custId }, { user: u.id, quiet: true });
  if (enq) await updateRec(c.env.DB, "enquiry", enq.id, { order_id: order.id, status: "ordered", customer_id: custId }, { user: u.id, quiet: true });
  return c.json(order, 201);
});

// ---------- Customers ----------

/** One customer, with everything of theirs the role may see. */
api.get("/customers/:id", async (c) => {
  need(c, "customers");
  const env = c.env;
  const today = todayOf(env);
  const cu = await mustGet<Cust>(env.DB, c.req.param("id"), "customer");
  const id = cu.id;
  const out: Record<string, unknown> = { customer: cu };
  if (can(c, "orders")) out.orders = (await listAll<Order>(env.DB, "order", { parent: id, sort: "-day" })).map((o) => ({ id: o.id, number: o.data.number, title: o.data.title, stage: o.data.stage, stage_label: stageLabel(o.data.stage), due: o.data.due, status: o.data.status }));
  if (can(c, "repairs")) out.repairs = (await listAll<Repair>(env.DB, "repair", { parent: id, sort: "-day" })).map((r) => repairView(r, today));
  if (can(c, "plans")) out.plans = (await listAll<Plan>(env.DB, "plan", { parent: id })).map((p) => planView(p, today));
  if (can(c, "oldgold")) out.oldgold = await listAll<OldGold>(env.DB, "oldgold", { parent: id, sort: "-day" });
  if (can(c, "consultations")) out.consultations = await listAll<Consult>(env.DB, "consultation", { parent: id, sort: "-start" });
  if (can(c, "billing")) out.invoices = (await listAll<Inv>(env.DB, "invoice", { parent: id, sort: "-day" })).map((i) => ({ id: i.id, number: i.data.number, date: i.data.date, total: i.amount, paid: i.data.paid ?? 0, status: i.data.status }));
  out.enquiries = await listAll<Enquiry>(env.DB, "enquiry", { parent: id, sort: "-updated" });
  // Loyalty points and offers (campaigns and loyalty module), only while it's on for this role.
  if (can(c, "marketing")) out.points = await customerPoints(env, id, cu.data.phone ? ((await stoppedPhones(env)).get(cu.data.phone) ?? null) : null);
  return c.json(out);
});

/** Sends the customer the link to their own page on WhatsApp. */
api.post("/customers/:id/page-link", async (c) => {
  const u = need(c, "customers", "edit");
  const cu = await mustGet<Cust>(c.env.DB, c.req.param("id"), "customer");
  if (!cu.data.phone) throw bad("Add their mobile number first.", "phone");
  if (!c.env.LINK_SECRET || c.env.LINK_SECRET.length < 16) throw new HttpError(503, "Public links are switched off on this install (LINK_SECRET isn't set).");
  const { link, expires } = await meLink(c.env, { entity: "customer", id: cu.id, name: cu.data.name, first: firstName(cu.data.name), phone: cu.data.phone, language: cu.data.language || "en", key: "" });
  const brand = await brandOf(c.env);
  const lang = cu.data.language === "hi" ? "hi" : "en";
  const vars = { name: firstName(cu.data.name), studio: brand.name, link };
  const conv = await conversationFor(c.env.DB, cu.data.phone, cu.data.name, { entity: "customer", id: cu.id });
  const msg = await sendNow(c.env, conv, await say(c.env, "jewellery", "me_link", lang, vars), { by: u.id, meta: { link: "me" }, template: { key: "me_link", lang, vars } });
  return c.json({ ok: msg.status !== "failed", link, expires });
});

// ---------- The workshop ----------

/** The craftsmen's view: orders being made, open repairs, job work out and who holds what metal. No money anywhere. */
api.get("/workshop", async (c) => {
  need(c, "workshop");
  const env = c.env;
  const today = todayOf(env);
  const [orders, repairs, jobs, crafts, bal, users] = await Promise.all([
    listAll<Order>(env.DB, "order", { status: ["active", "on_hold", "ready"], sort: "day" }),
    listAll<Repair>(env.DB, "repair", { status: ["received", "with_craftsman", "ready"], sort: "day" }),
    listAll<Job>(env.DB, "job", { status: ["issued"], sort: "day" }),
    listAll<Craftsman>(env.DB, "craftsman", { sort: "title" }),
    balances(env),
    usersOf(env),
  ]);
  return c.json({
    today,
    orders: orders.map((o) => ({
      id: o.id,
      number: o.data.number,
      title: o.data.title,
      customer: firstName(o.data.customer_name),
      purity: o.data.purity,
      purity_label: purityOf(o.data.purity).label,
      weight_min: o.data.weight_min,
      weight_max: o.data.weight_max,
      stones: (o.data.stones ?? []).map((x) => ({ type: x.type, count: x.count, carat: x.carat, weight: x.weight, note: x.note })),
      brief: o.data.brief,
      stage: o.data.stage,
      stage_label: stageLabel(o.data.stage),
      making: MAKING_STAGES.includes(o.data.stage),
      approval: o.data.approval,
      due: o.data.due,
      due_label: day(o.data.due, today),
      late: !!o.data.due && o.data.due < today && o.data.stage !== "ready",
      designer: userName(users, o.data.designer),
      craftsman: userName(users, o.data.craftsman),
      stages: stageSteps(o.data, today, false),
      design_files: o.data.design?.files ?? [],
    })),
    repairs: repairs.map((r) => ({ id: r.id, number: r.data.number, item: r.data.item, customer: firstName(r.data.customer_name), purity: r.data.purity, weight_in: r.data.weight_in, weight_out: r.data.weight_out, work: r.data.work, details: r.data.details, size_from: r.data.size_from, size_to: r.data.size_to, ready_by: r.data.ready_by, ready_by_label: day(r.data.ready_by, today), status: r.data.status, craftsman_id: r.data.craftsman_id, late: !!r.data.ready_by && r.data.ready_by < today && r.data.status !== "ready" })),
    jobs: jobs.map((j) => ({ id: j.id, number: j.data.number, craftsman_id: j.data.craftsman_id, craftsman_name: j.data.craftsman_name, work: j.data.work, description: j.data.description, order_id: j.data.order_id, repair_id: j.data.repair_id, purity: j.data.purity, metal_issued: j.data.metal_issued, metal_label: grams(j.data.metal_issued), issued: j.data.issued, due: j.data.due, due_label: day(j.data.due, today), late: !!j.data.due && j.data.due < today })),
    craftsmen: crafts.filter((x) => x.data.active).map((x) => ({ id: x.id, name: x.data.name, speciality: x.data.speciality, wastage: x.data.wastage })),
    balances: bal,
  });
});

/** A file on an order, repair or job in the workshop, for the craftsmen (they don't open orders themselves). */
api.get("/workshop/files/:id", async (c) => {
  need(c, "workshop");
  const row = await fileRow(c.env, c.req.param("id"));
  if (!row || !row.entity_id || !["order", "repair", "job"].includes(row.entity ?? "")) throw new HttpError(404, "That file doesn't exist.");
  const rec = await getRec<{ status: string }>(c.env.DB, row.entity_id, row.entity!);
  if (!rec || ["delivered", "cancelled"].includes(rec.data.status)) throw new HttpError(404, "That file doesn't exist.");
  return fileResponse(c.env, row.id, c.req.query("download") === "1");
});

// ---------- Reports ----------

api.get("/reports", async (c) => {
  need(c, "reports");
  const env = c.env;
  const today = todayOf(env);
  const from = c.req.query("from") || addDays(today, -89);
  const to = c.req.query("to") || today;
  const [s, cur, allSales, orders, repairs, allPieces, bal, exchanges, plans, stores] = await Promise.all([
    settingsOf(env),
    currentRates(env),
    listAll<Sale & { branch_id?: string }>(env.DB, "sale", { from, to }),
    listAll<Order>(env.DB, "order", { status: ["delivered"] }),
    listAll<Repair>(env.DB, "repair", { status: ["delivered", "ready"] }),
    listAll<Piece & { branch_id?: string }>(env.DB, "piece", { status: ["in_stock", "reserved"] }),
    balances(env),
    listAll<OldGold>(env.DB, "oldgold", { from, to, notStatus: ["cancelled"] }),
    listAll<Plan>(env.DB, "plan"),
    storesFor(c),
  ]);
  // A store filter (stores module, two stores or more) narrows sales and stock; a line or piece without a store is the main store's.
  const branch = stores && c.req.query("branch") && stores.byId.has(c.req.query("branch")!) ? c.req.query("branch")! : "";
  const sales = branch ? allSales.filter((x) => stores!.of(x.data.branch_id) === branch) : allSales;
  const pieces = branch ? allPieces.filter((p) => stores!.of(p.data.branch_id) === branch) : allPieces;
  // A sale counts once its bill is issued, and while the bill still has its rows.
  const invIds = [...new Set(sales.map((x) => x.data.invoice_id))];
  const invs = invIds.length ? await listAll<Inv>(env.DB, "invoice", { ids: invIds }) : [];
  const live = sales.filter((x) => {
    const inv = invs.find((i) => i.id === x.data.invoice_id);
    return inv && ["issued", "part_paid", "paid"].includes(inv.data.status) && inv.data.items.some((r) => r.id === x.id);
  });
  const group = (key: (x: Rec<Sale & { branch_id?: string }>) => string, label: (k: string) => string) => {
    const g = new Map<string, { key: string; label: string; count: number; net: number; value: number; making: number; total: number }>();
    for (const x of live) {
      const k = key(x);
      const row = g.get(k) ?? { key: k, label: label(k), count: 0, net: 0, value: 0, making: 0, total: 0 };
      row.count++;
      row.net += x.data.net ?? 0;
      row.value += x.data.value ?? 0;
      row.making += x.data.making ?? 0;
      row.total += x.data.total ?? 0;
      g.set(k, row);
    }
    return [...g.values()].sort((a, b) => b.value - a.value).map((r) => ({ ...r, net_label: grams(r.net) }));
  };
  const delivered = orders.filter((o) => o.data.delivered_on >= from && o.data.delivered_on <= to);
  const onTime = delivered.filter((o) => !o.data.due || o.data.delivered_on <= o.data.due || (o.data.stage_dates?.ready?.done ?? "9") <= o.data.due);
  const done = repairs.filter((r) => r.data.received && (r.data.delivered_on || r.data.status === "ready"));
  const turnaround = done.map((r) => daysBetween(r.data.received, r.data.delivered_on || today));
  const costs = can(c, "costs") ? await costsFor(env, pieces.map((p) => p.id)) : null;
  const stockByPurity = PURITIES.map((pu) => {
    const mine = pieces.filter((p) => p.data.purity === pu.key);
    const net = mine.reduce((sum, p) => sum + netOf(p.data), 0);
    return { purity: pu.key, label: pu.label, pieces: mine.length, net, net_label: grams(net), metal_value: Math.round((net * cur.rates[pu.key]) / 1000), price_value: mine.reduce((sum, p) => sum + pricePiece(s, p.data, cur.rates).total, 0), ...(costs ? { cost: mine.reduce((sum, p) => sum + (costs.get(p.id) ?? 0), 0) } : {}) };
  }).filter((r) => r.pieces > 0);
  return c.json({
    from,
    to,
    sales: {
      count: live.length,
      value: live.reduce((sum, x) => sum + (x.data.value ?? 0), 0),
      making: live.reduce((sum, x) => sum + (x.data.making ?? 0), 0),
      tax: live.reduce((sum, x) => sum + (x.data.tax ?? 0), 0),
      by_category: group((x) => x.data.category || "other", (k) => optionLabel(CATEGORIES, k)),
      by_purity: group((x) => x.data.purity, (k) => (isPurity(k) ? purityOf(k).label : k)),
      by_source: group((x) => x.data.source, (k) => ({ piece: "From stock", order: "Custom orders", repair: "Repairs", custom: "Other jewellery" })[k] ?? k),
      ...(stores ? { by_store: group((x) => stores.of(x.data.branch_id), (k) => stores.byId.get(k)?.data.name ?? "No store") } : {}),
    },
    ...(stores ? { branch } : {}),
    orders: { delivered: delivered.length, on_time: onTime.length, on_time_share: delivered.length ? onTime.length / delivered.length : null, late: delivered.filter((o) => !onTime.includes(o)).map((o) => ({ id: o.id, number: o.data.number, title: o.data.title, due: o.data.due, delivered_on: o.data.delivered_on, days_late: lateBy(o.data.delivered_on, o.data.due) })) },
    repairs: { done: done.length, average_days: turnaround.length ? Math.round((turnaround.reduce((a, b) => a + b, 0) / turnaround.length) * 10) / 10 : null, on_time: done.filter((r) => !r.data.ready_by || (r.data.delivered_on || today) <= r.data.ready_by).length },
    stock: { rates_date: cur.date, by_purity: stockByPurity, metal_value: stockByPurity.reduce((sum, r) => sum + r.metal_value, 0), price_value: stockByPurity.reduce((sum, r) => sum + r.price_value, 0), ...(costs ? { cost: stockByPurity.reduce((sum, r) => sum + (r.cost ?? 0), 0) } : {}) },
    craftsmen: bal,
    old_gold: { count: exchanges.length, net: exchanges.reduce((sum, x) => sum + (x.data.net ?? 0), 0), fine: exchanges.reduce((sum, x) => sum + (x.data.fine ?? 0), 0), value: exchanges.reduce((sum, x) => sum + (x.data.value ?? 0), 0) },
    plans: { active: plans.filter((p) => p.data.status === "active").length, held: plans.filter((p) => ["active", "matured"].includes(p.data.status)).reduce((sum, p) => sum + (p.data.paid ?? 0), 0), bonus_owed: plans.filter((p) => ["active", "matured"].includes(p.data.status)).reduce((sum, p) => sum + (p.data.bonus ?? 0), 0) },
  });
});
