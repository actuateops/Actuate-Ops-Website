// Jewellery OS's money: bills whose lines the calculator makes (one set of
// rows a piece: metal, wastage, making, stones, hallmarking), the two checks
// on large bills (PAN or Form 60 above ₹2 lakh; no cash of ₹2 lakh or more
// on one bill), custom orders' advances (the first locks the rate) and
// final bills, old gold and savings plans used as payment, and repair bills.
//
// An order's payments sit on a draft bill linked to the order until it's
// delivered; delivering it puts the final weight on that bill at the locked
// rate and issues it, so the advance shows as paid on the final bill. A
// sale record keeps each piece's breakdown for the reports.

import type { Rec } from "../../../shared/schema.ts";
import { isValidPan } from "../../../shared/gst.ts";
import { money, moneyShort } from "../../../shared/format.ts";
import { addMonths } from "../../../shared/dates.ts";
import type { InvoiceRow } from "../../../shared/invoice.ts";
import { cashLeft, grams, metalName, priceIt, purityOf, valueOldGold, type Breakdown, type PurityKey, type Rates } from "../../../shared/products/jewellery/pricing.ts";
import { createRec, getRec, listAll, mustGet, updateRec } from "../../db.ts";
import { todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, HttpError, uid } from "../../http.ts";
import { issueInvoice, recordPayment, syncPaid, totalsOf, type Inv, type Pay } from "../../billing.ts";
import type { BillingRules } from "../../products.ts";
import { currentRates, makingOf, perGram, pricePiece, quoteOrder, settingsOf, stoneLines, type Cust, type JewellerySettings, type OldGold, type Order, type Piece, type Plan, type Repair, type Sale } from "./core.ts";
import { branchesOn, onTheWay, storesOf } from "./erp/branches/stores.ts";
import { billPoints, pointsPaymentRule, syncBillPoints } from "./erp/marketing/points.ts";

const HSN_JEWELLERY = "7113";
const SAC_JOB_WORK = "998892";

/** A row id per line of a piece, from its sale record's id, so the reports know which rows are whose. */
const rowId = (saleId: string, key: string) => (key === "metal" ? saleId : `${saleId}-${key[0]}`);

/** The bill's rows for one piece, from its breakdown. */
export function rowsFor(saleId: string, name: string, b: Breakdown): (InvoiceRow & { id: string })[] {
  return b.lines
    .filter((l) => l.amount > 0)
    .map((l) => {
      const desc =
        l.key === "metal"
          ? `${name}: ${metalName(b.purity)}, ${b.net_label} at ${money(b.rate)} a gram`
          : l.key === "wastage"
            ? `${name}: wastage, ${l.basis}`
            : l.key === "making"
              ? `${name}: ${l.label.toLowerCase()}`
              : l.key === "stones"
                ? `${name}: ${l.label.toLowerCase()}`
                : `${name}: ${l.label.toLowerCase()}`;
      const hsn = l.key === "making" && b.own_metal ? SAC_JOB_WORK : HSN_JEWELLERY;
      return { id: rowId(saleId, l.key), desc: desc.slice(0, 200), hsn, qty: 1, rate: l.amount, tax: l.gst };
    });
}

export const saleData = (b: Breakdown, o: { invoice_id: string; date: string; customer: Rec<Cust> | null; customer_name: string; source: string; piece_id?: string; order_id?: string; repair_id?: string; desc: string; category: string; branch_id?: string }): Partial<Sale> & { branch_id?: string } => {
  const amount = (k: string) => b.lines.filter((l) => l.key === k).reduce((s, l) => s + l.amount, 0);
  return {
    invoice_id: o.invoice_id,
    date: o.date,
    customer_id: o.customer?.id ?? "",
    customer_name: o.customer_name,
    source: o.source,
    piece_id: o.piece_id ?? "",
    order_id: o.order_id ?? "",
    repair_id: o.repair_id ?? "",
    desc: o.desc.slice(0, 200),
    category: o.category,
    purity: b.purity,
    net: b.net,
    rate: b.rate,
    metal: amount("metal"),
    wastage: amount("wastage"),
    making: amount("making"),
    stones: amount("stones"),
    hallmark: amount("hallmark"),
    value: b.value,
    tax: b.tax,
    total: b.total,
    own_metal: b.own_metal,
    // The store it was sold at (stores module): only when there is one, so a sale's existing store is never cleared.
    ...(o.branch_id ? { branch_id: o.branch_id } : {}),
  };
};

/** Puts the store a bill was made at on the invoice's data (the shared invoice keeps fields it doesn't know about). */
async function storeOnInvoice(env: Env, invoiceId: string, branchId: string | null | undefined): Promise<void> {
  if (branchId) await env.DB.prepare("UPDATE records SET data = json_set(data, '$.branch_id', ?) WHERE id = ? AND entity = 'invoice'").bind(branchId, invoiceId).run();
}

/** The store a bill is made at, when the stores module is on: the one chosen (open), else the main store. */
export async function billStore(env: Env, chosen: unknown): Promise<string> {
  if (!(await branchesOn(env))) return "";
  const stores = await storesOf(env);
  if (typeof chosen === "string" && chosen) {
    const b = stores.byId.get(chosen);
    if (!b) throw bad("Choose the store the bill is made at.", "branch_id");
    if (b.data.status === "closed") throw bad(`${b.data.name} is closed. Choose another store.`, "branch_id");
    return b.id;
  }
  return stores.main?.id ?? "";
}

/** Cash still allowed, in whole rupees ("₹1,99,999"). */
const rupeesDown = (p: number) => money(Math.floor(p / 100) * 100);

const party = (c: Rec<Cust>) => ({ party_entity: "customer", party_id: c.id, party_name: c.data.name, party_phone: c.data.phone, party_address: c.data.address, party_gstin: "" });

// ---------- The checks on large bills ----------

/** The customer's PAN or Form 60, as the bill sees it. */
export function panOnFile(c: Rec<Cust> | null): string | null {
  if (!c) return null;
  if (c.data.pan && isValidPan(c.data.pan)) return `PAN ${c.data.pan.toUpperCase()}`;
  if (c.data.form60) return "Form 60";
  return null;
}

export async function cashOn(env: Env, invoiceId: string): Promise<number> {
  const pays = await listAll<Pay>(env.DB, "payment", { parent: invoiceId });
  return pays.filter((p) => p.data.mode === "cash").reduce((s, p) => s + p.data.amount, 0);
}

export interface BillChecks {
  pan: { needed: boolean; ok: boolean; on_file: string | null; limit: number; text: string };
  cash: { so_far: number; left: number; limit: number; text: string };
}

export async function checksFor(env: Env, inv: Rec<Inv>, s?: JewellerySettings): Promise<BillChecks> {
  const set = s ?? (await settingsOf(env));
  const customer = inv.data.party_id ? await getRec<Cust>(env.DB, inv.data.party_id, "customer") : null;
  const total = inv.amount ?? 0;
  const needed = total > set.pan_limit;
  const onFile = panOnFile(customer);
  const soFar = await cashOn(env, inv.id);
  const left = cashLeft(soFar, set.cash_limit);
  return {
    pan: { needed, ok: !needed || !!onFile, on_file: onFile, limit: set.pan_limit, text: needed ? (onFile ? `${onFile} is on file, as bills above ${moneyShort(set.pan_limit)} need it.` : `Bills above ${moneyShort(set.pan_limit)} need the customer's PAN, or Form 60 if they don't have one.`) : "" },
    cash: { so_far: soFar, left, limit: set.cash_limit, text: `Cash of ${moneyShort(set.cash_limit)} or more can't be taken on one bill. ${soFar ? `${money(soFar)} has been paid in cash, so up to ${rupeesDown(left)} more can be.` : `Up to ${rupeesDown(left)} can be paid in cash.`}` },
  };
}

/** The rules every bill follows on Jewellery OS installs, however it's issued or paid. */
export const jewelleryBilling: BillingRules = {
  issue: async (env, rec) => {
    const inv = rec as unknown as Rec<Inv>;
    const s = await settingsOf(env);
    // An order's bill is issued when the order is delivered, with its final weight.
    if (inv.data.link_id) {
      const order = await getRec<Order>(env.DB, inv.data.link_id, "order");
      if (order && !["ready", "delivered"].includes(order.data.stage)) throw new HttpError(409, `This is the bill for order ${order.data.number}. It's issued when the order is delivered, with the final weight.`);
    }
    if ((inv.amount ?? 0) > s.pan_limit) {
      const customer = inv.data.party_id ? await getRec<Cust>(env.DB, inv.data.party_id, "customer") : null;
      if (!customer) throw bad(`Bills above ${moneyShort(s.pan_limit)} need the customer's PAN, or Form 60. Choose the customer on the bill and add it to their details first.`);
      if (!panOnFile(customer)) throw bad(`Bills above ${moneyShort(s.pan_limit)} need the customer's PAN, or Form 60 if they don't have one. Add it to ${customer.data.name}'s details, then issue the bill.`, "pan");
    }
    // Pieces on the bill are sold once it's issued.
    const sales = await listAll<Sale>(env.DB, "sale", { parent: inv.id });
    const today = todayOf(env);
    for (const sale of sales) {
      if (!inv.data.items.some((r) => r.id === sale.id)) continue;
      if (sale.data.piece_id) {
        const p = await getRec<Piece>(env.DB, sale.data.piece_id, "piece");
        if (p) await updateRec(env.DB, "piece", p.id, { status: "sold", sold_on: today, invoice_id: inv.id, reserved_for: inv.data.party_id, reserved_name: inv.data.party_name }, { quiet: true });
      }
      if (sale.data.date !== today) await updateRec(env.DB, "sale", sale.id, { date: today }, { quiet: true });
    }
  },
  payment: async (env, rec, p) => {
    const inv = rec as unknown as Rec<Inv>;
    const s = await settingsOf(env);
    const amount = Number(p.amount);
    if (p.mode === "cash") {
      const soFar = await cashOn(env, inv.id);
      if (soFar + amount >= s.cash_limit) {
        const left = cashLeft(soFar, s.cash_limit);
        throw bad(`Cash of ${moneyShort(s.cash_limit)} or more can't be taken on one bill.${left > 0 ? ` Up to ${rupeesDown(left)} more can be paid in cash; take the rest by UPI, card or bank transfer.` : " Take the rest by UPI, card or bank transfer."}`, "mode");
      }
    }
    if ((p.mode === "old_gold" || p.mode === "plan") && p.via !== "jewellery") throw bad(p.mode === "old_gold" ? "Use old gold from its exchange record, so its value is worked out and kept." : "Redeem the savings plan from the plan itself.", "mode");
    // Loyalty points (campaigns and loyalty module): points only through Use points, and a payment that settles the bill earns its points.
    await pointsPaymentRule(env, inv, p);
  },
};

// ---------- Bills from stock and other jewellery ----------

export interface BillLine {
  piece_id?: string;
  /** Anything else: a piece not in the catalogue. */
  desc?: string;
  category?: string;
  /** The kind of work (plain, studio, polki): polki and temple work's usual making differs from the category's. */
  style?: string;
  purity?: PurityKey;
  net?: number;
  making_kind?: string;
  making_pct?: number | null;
  making_amount?: number | null;
  wastage?: number | null;
  stones?: Piece["stones"];
  hallmark_pieces?: number;
  own_metal?: boolean;
}

/** A draft bill for pieces at today's rate. Pieces are reserved for the customer until it's issued. */
export async function makeBill(env: Env, b: { customer_id: string; lines: BillLine[]; notes?: string; branch_id?: string }, by: string | null): Promise<{ invoice: Rec<Inv>; sales: Rec<Sale>[] }> {
  const customer = await mustGet<Cust>(env.DB, b.customer_id, "customer");
  if (!b.lines.length) throw bad("Add a piece to the bill.");
  if (b.lines.length > 30) throw bad("Thirty pieces a bill at most.");
  const [s, cur, branch] = await Promise.all([settingsOf(env), currentRates(env), billStore(env, b.branch_id)]);
  // Pieces on the way between stores can't be billed until they're received (stores module).
  const way = branch ? await onTheWay(env) : new Map<string, { number: string }>();
  if (!cur.today) throw new HttpError(409, "Set today's rates first: bills are priced at today's rate.");
  const today = todayOf(env);
  const rows: (InvoiceRow & { id: string })[] = [];
  const pending: { id: string; data: Partial<Sale>; piece?: Rec<Piece> }[] = [];
  for (const line of b.lines) {
    const saleId = uid("s_");
    if (line.piece_id) {
      const p = await mustGet<Piece>(env.DB, line.piece_id, "piece");
      if (p.data.status === "sold") throw new HttpError(409, `${p.data.name} (${p.data.tag}) is already sold.`);
      if (p.data.status === "reserved" && p.data.reserved_for && p.data.reserved_for !== customer.id) throw new HttpError(409, `${p.data.name} (${p.data.tag}) is reserved for ${p.data.reserved_name || "another customer"}.`);
      if (pending.some((x) => x.piece?.id === p.id)) throw bad(`${p.data.name} is on the bill twice.`);
      const w = way.get(p.id);
      if (w) throw new HttpError(409, `${p.data.name} (${p.data.tag}) is on the way to another store on transfer ${w.number}. Receive it there before billing it.`);
      const br = pricePiece(s, p.data, cur.rates);
      const name = `${p.data.name} (${p.data.tag})`;
      rows.push(...rowsFor(saleId, name, br));
      pending.push({ id: saleId, piece: p, data: saleData(br, { invoice_id: "", date: today, customer, customer_name: customer.data.name, source: "piece", piece_id: p.id, desc: name, category: p.data.category, branch_id: branch }) });
      continue;
    }
    const desc = String(line.desc ?? "").trim().slice(0, 120);
    if (!desc) throw bad("Each line needs a piece from the catalogue, or a description.");
    if (!line.purity || !purityOf(line.purity)) throw bad(`Choose the metal for ${desc}.`);
    const net = Math.round(Number(line.net));
    if (!(net > 0 && net <= 10_000_000)) throw bad(`Enter the net weight of ${desc} in milligrams.`);
    const br = priceIt({
      purity: line.purity,
      net,
      rate: cur.rates[line.purity] ?? 0,
      making: makingOf(s, { making_kind: line.making_kind, making_pct: line.making_pct, making_amount: line.making_amount, category: line.category, style: typeof line.style === "string" ? line.style : undefined }),
      wastage: line.wastage ?? s.wastage,
      stones: stoneLines(line.stones),
      hallmark: purityOf(line.purity).metal === "gold" && (line.hallmark_pieces ?? 1) > 0 ? { pieces: line.hallmark_pieces ?? 1, each: s.hallmark } : null,
      own_metal: line.own_metal === true,
      gst: s.gst,
    });
    rows.push(...rowsFor(saleId, desc, br));
    pending.push({ id: saleId, data: saleData(br, { invoice_id: "", date: today, customer, customer_name: customer.data.name, source: "custom", desc, category: line.category || "other", branch_id: branch }) });
  }
  let invoice = await createRec<Inv>(env.DB, "invoice", { ...party(customer), date: today, due_date: today, items: rows, notes: String(b.notes ?? "").slice(0, 2000), status: "draft" }, { user: by, today });
  if (branch) {
    await storeOnInvoice(env, invoice.id, branch);
    invoice = await mustGet<Inv>(env.DB, invoice.id, "invoice");
  }
  const sales: Rec<Sale>[] = [];
  for (const x of pending) {
    sales.push(await createRec<Sale>(env.DB, "sale", { ...x.data, invoice_id: invoice.id }, { user: by, id: x.id, quiet: true }));
    if (x.piece && x.piece.data.status === "in_stock") await updateRec(env.DB, "piece", x.piece.id, { status: "reserved", reserved_for: customer.id, reserved_name: customer.data.name }, { user: by, quiet: true });
  }
  return { invoice, sales };
}

// ---------- Custom orders: advances, the locked rate, the final bill ----------

/** The order's bill, as a draft with today's quote, made if it doesn't exist yet. */
export async function orderInvoice(env: Env, order: Rec<Order>, by: string | null): Promise<Rec<Inv>> {
  const existing = order.data.invoice_id ? await getRec<Inv>(env.DB, order.data.invoice_id, "invoice") : null;
  if (existing && existing.data.status !== "cancelled") return existing;
  const customer = await mustGet<Cust>(env.DB, order.data.customer_id, "customer");
  const q = await quoteOrder(env, order.data);
  const saleId = uid("s_");
  const today = todayOf(env);
  const name = `${order.data.title} (${order.data.number})`;
  const inv = await createRec<Inv>(env.DB, "invoice", { ...party(customer), link_id: order.id, date: order.data.due || today, due_date: order.data.due || today, items: rowsFor(saleId, name, q.breakdown), notes: `Custom order ${order.data.number}. Advances are receipts; this bill is issued with the final weight when the order is delivered.`, status: "draft" }, { user: by, today });
  // The store that took the order (stores module), on its bill and its line.
  const branch = (await branchesOn(env)) ? ((order.data as Order & { branch_id?: string }).branch_id || (await billStore(env, ""))) : "";
  await storeOnInvoice(env, inv.id, branch);
  await createRec(env.DB, "sale", saleData(q.breakdown, { invoice_id: inv.id, date: order.data.due || today, customer, customer_name: customer.data.name, source: "order", order_id: order.id, desc: name, category: order.data.category || "other", branch_id: branch }), { user: by, id: saleId, quiet: true });
  await updateRec(env.DB, "order", order.id, { invoice_id: inv.id }, { user: by, quiet: true });
  return inv;
}

/** Puts the order's quote (at its locked rate, and its final weight once weighed) on its draft bill. */
export async function refreshOrderInvoice(env: Env, order: Rec<Order>, by: string | null): Promise<{ invoice: Rec<Inv>; breakdown: Breakdown }> {
  const inv = await orderInvoice(env, order, by);
  const q = await quoteOrder(env, order.data);
  if (inv.data.status !== "draft") return { invoice: inv, breakdown: q.breakdown };
  const sales = await listAll<Sale>(env.DB, "sale", { parent: inv.id });
  const customer = await getRec<Cust>(env.DB, order.data.customer_id, "customer");
  const name = `${order.data.title} (${order.data.number})`;
  const sale = sales.find((x) => x.data.order_id === order.id);
  const saleId = sale?.id ?? uid("s_");
  const others = inv.data.items.filter((r) => !r.id.startsWith(saleId));
  const updated = await updateRec<Inv>(env.DB, "invoice", inv.id, { items: [...rowsFor(saleId, name, q.breakdown), ...others] }, { user: by, quiet: true });
  const data = saleData(q.breakdown, { invoice_id: inv.id, date: sale?.data.date ?? todayOf(env), customer, customer_name: order.data.customer_name, source: "order", order_id: order.id, desc: name, category: order.data.category || "other" });
  if (sale) await updateRec(env.DB, "sale", sale.id, data, { user: by, quiet: true });
  else await createRec(env.DB, "sale", data, { user: by, id: saleId, quiet: true });
  return { invoice: updated, breakdown: q.breakdown };
}

/** Locks today's rate on an order (on its first advance). */
export async function lockRate(env: Env, order: Rec<Order>, by: string | null): Promise<Rec<Order>> {
  if (order.data.rate_locked && order.data.rate_locked > 0) return order;
  const cur = await currentRates(env);
  if (!cur.today) throw new HttpError(409, "Set today's rates first: the advance locks today's rate on the order.");
  const rate = cur.rates[order.data.purity] ?? 0;
  if (!rate) throw new HttpError(409, `There's no rate for ${purityOf(order.data.purity).label} today. Set it first.`);
  return updateRec<Order>(env.DB, "order", order.id, { rate_locked: rate, rate_locked_on: todayOf(env) }, { user: by });
}

export interface OrderPaymentInput {
  amount: number;
  mode: string;
  reference?: string;
  date?: string;
  note?: string;
}

/** A payment towards an order before it's delivered: an advance (the first locks the rate). */
export async function payOrder(env: Env, orderId: string, p: OrderPaymentInput, by: string | null): Promise<{ payment: Rec<Pay>; order: Rec<Order>; invoice: Rec<Inv>; locked: boolean }> {
  let order = await mustGet<Order>(env.DB, orderId, "order");
  if (["cancelled", "delivered"].includes(order.data.status)) throw new HttpError(409, order.data.status === "cancelled" ? "This order is cancelled." : "This order is delivered: take the balance on its bill.");
  const amount = Math.round(Number(p.amount));
  if (!Number.isInteger(amount) || amount <= 0) throw bad("Enter the amount received.", "amount");
  const s = await settingsOf(env);
  const wasLocked = !!(order.data.rate_locked && order.data.rate_locked > 0);
  order = await lockRate(env, order, by);
  let inv = await orderInvoice(env, order, by);
  if (inv.data.status === "draft") inv = (await refreshOrderInvoice(env, order, by)).invoice;
  if (inv.data.status !== "draft") throw new HttpError(409, "This order's bill is issued: take payments on the bill.");
  const paid = inv.data.paid ?? 0;
  const left = Math.max(0, (inv.amount ?? 0) - paid);
  if (amount > left) throw bad(`That's more than the ${money(left)} left on the order's estimate.`, "amount");
  if (p.mode === "cash") {
    const soFar = await cashOn(env, inv.id);
    if (soFar + amount >= s.cash_limit) throw bad(`Cash of ${moneyShort(s.cash_limit)} or more can't be taken on one bill.${cashLeft(soFar, s.cash_limit) > 0 ? ` Up to ${rupeesDown(cashLeft(soFar, s.cash_limit))} more can be paid in cash.` : ""} Take the rest by UPI, card or bank transfer.`, "mode");
  }
  const today = todayOf(env);
  const date = typeof p.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.date) && p.date <= today ? p.date : today;
  const payment = await createRec<Pay>(env.DB, "payment", { invoice_id: inv.id, party_id: inv.data.party_id, party_name: inv.data.party_name, date, amount, mode: p.mode || "upi", reference: String(p.reference ?? "").slice(0, 60), note: (p.note ?? `Towards order ${order.data.number}`).slice(0, 200) }, { user: by, today });
  await syncPaid(env, inv.id, by);
  if (!order.data.advance) order = await updateRec<Order>(env.DB, "order", order.id, { advance: amount }, { user: by, quiet: true });
  return { payment, order, invoice: await mustGet<Inv>(env.DB, inv.id, "invoice"), locked: !wasLocked };
}

/** Delivering an order: its final weight on the bill at the locked rate, the bill issued, the order delivered. */
export async function deliverOrder(env: Env, orderId: string, b: { final_weight: number; stones?: Piece["stones"]; hallmark_pieces?: number }, by: string | null): Promise<{ order: Rec<Order>; invoice: Rec<Inv> }> {
  let order = await mustGet<Order>(env.DB, orderId, "order");
  if (order.data.stage !== "ready") throw new HttpError(409, order.data.stage === "delivered" ? "This order is already delivered." : "Move the order to Ready first.");
  const w = Math.round(Number(b.final_weight));
  if (!(w > 0 && w <= 10_000_000)) throw bad("Enter the final net weight in milligrams.", "final_weight");
  const patch: Record<string, unknown> = { final_weight: w };
  if (Array.isArray(b.stones)) patch.stones = b.stones;
  if (Number.isInteger(b.hallmark_pieces)) patch.hallmark_pieces = b.hallmark_pieces;
  order = await updateRec<Order>(env.DB, "order", order.id, patch, { user: by });
  if (!order.data.rate_locked) {
    const cur = await currentRates(env);
    if (!cur.today) throw new HttpError(409, "Set today's rates first: this order's rate isn't locked, so it's billed at today's rate.");
  }
  const { invoice } = await refreshOrderInvoice(env, order, by);
  const issued = invoice.data.status === "draft" ? await issueInvoice(env, invoice.id, by) : invoice;
  await syncPaid(env, issued.id, by);
  // Advances that cover the whole bill settle it here, so it earns its loyalty points now.
  await syncBillPoints(env, issued.id, by);
  const today = todayOf(env);
  const dates = { ...(order.data.stage_dates ?? {}), ready: { ...(order.data.stage_dates?.ready ?? {}), done: order.data.stage_dates?.ready?.done ?? today }, delivered: { done: today, by: by ?? "" } };
  order = await updateRec<Order>(env.DB, "order", order.id, { stage: "delivered", status: "delivered", delivered_on: today, stage_dates: dates }, { user: by });
  return { order, invoice: await mustGet<Inv>(env.DB, issued.id, "invoice") };
}

// ---------- Old gold ----------

/** An exchange's weights and value at today's rates (or the rates it was valued at). */
export function valueExchange(og: Pick<OldGold, "items" | "deduction">, rates: Rates, s: JewellerySettings) {
  return valueOldGold(
    (og.items ?? []).map((i) => ({ desc: i.desc, gross: i.gross, less: i.less, purity: i.purity, fineness: i.fineness })),
    rates,
    og.deduction ?? s.old_gold_deduction,
  );
}

/** Uses an old gold exchange's value towards a bill or an order (as much as the bill or order still needs). */
export async function useOldGold(env: Env, id: string, target: { invoice_id?: string; order_id?: string }, by: string | null): Promise<{ payment: Rec<Pay>; exchange: Rec<OldGold> }> {
  const og = await mustGet<OldGold>(env.DB, id, "oldgold");
  if (og.data.status === "cancelled") throw new HttpError(409, "This exchange is cancelled.");
  const left = Math.max(0, (og.data.value ?? 0) - (og.data.used ?? 0));
  if (left <= 0) throw new HttpError(409, "This exchange's value has all been used.");
  let payment: Rec<Pay>;
  if (target.order_id) {
    const order = await mustGet<Order>(env.DB, target.order_id, "order");
    if (order.data.customer_id !== og.data.customer_id) throw bad("Old gold can only go towards the same customer's order.");
    const inv = await orderInvoice(env, order, by);
    const due = Math.max(0, (inv.amount ?? 0) - (inv.data.paid ?? 0));
    if (due <= 0) throw new HttpError(409, "Nothing is left to pay on this order.");
    payment = (await payOrder(env, order.id, { amount: Math.min(left, due), mode: "old_gold", reference: og.data.number, note: `Old gold ${og.data.number}` }, by)).payment;
  } else if (target.invoice_id) {
    const inv = await mustGet<Inv>(env.DB, target.invoice_id, "invoice");
    if (inv.data.party_id && inv.data.party_id !== og.data.customer_id) throw bad("Old gold can only go towards the same customer's bill.");
    const due = inv.data.status === "draft" ? inv.amount ?? 0 : Math.max(0, (inv.amount ?? 0) - (inv.data.paid ?? 0));
    if (due <= 0) throw new HttpError(409, "Nothing is left to pay on this bill.");
    payment = await recordPayment(env, inv.id, { amount: Math.min(left, due), mode: "old_gold", reference: og.data.number, note: `Old gold ${og.data.number}`, via: "jewellery" }, by);
  } else throw bad("Choose the bill or the order it goes towards.");
  const used = (og.data.used ?? 0) + payment.data.amount;
  const exchange = await updateRec<OldGold>(env.DB, "oldgold", og.id, { used, status: used >= (og.data.value ?? 0) ? "used" : "part_used", ...(target.order_id ? { order_id: target.order_id } : { invoice_id: target.invoice_id }) }, { user: by });
  return { payment, exchange };
}

// ---------- Savings plans ----------

/** The instalments of a plan: one a month from the start. */
export const schedule = (start: string, months: number) => Array.from({ length: months }, (_, i) => ({ id: uid("i_").slice(0, 16), n: i + 1, due: addMonths(start, i), paid_on: "", amount: null as number | null, mode: "", reference: "", reminded: "" }));

export const planPaid = (p: Plan) => (p.instalments ?? []).reduce((s, i) => s + (i.paid_on ? (i.amount ?? 0) : 0), 0);
export const planComplete = (p: Plan) => (p.instalments ?? []).length > 0 && (p.instalments ?? []).every((i) => !!i.paid_on);
/** What a plan is worth towards a purchase: what's been paid, plus the bonus once every instalment is in. */
export const planWorth = (p: Plan) => planPaid(p) + (planComplete(p) ? (p.bonus ?? 0) : 0);

export async function payInstalment(env: Env, id: string, b: { amount?: number; date?: string; mode?: string; reference?: string }, by: string | null): Promise<Rec<Plan>> {
  const plan = await mustGet<Plan>(env.DB, id, "plan");
  if (plan.data.status !== "active") throw new HttpError(409, "This plan isn't taking instalments.");
  const next = plan.data.instalments.find((i) => !i.paid_on);
  if (!next) throw new HttpError(409, "Every instalment is paid.");
  const amount = b.amount === undefined ? plan.data.monthly : Math.round(Number(b.amount));
  if (amount !== plan.data.monthly) throw bad(`Each instalment is ${money(plan.data.monthly)}.`, "amount");
  const mode = typeof b.mode === "string" && ["upi", "cash", "card", "bank", "cheque"].includes(b.mode) ? b.mode : "upi";
  const s = await settingsOf(env);
  if (mode === "cash" && amount >= s.cash_limit) throw bad(`Cash of ${moneyShort(s.cash_limit)} or more can't be taken at once.`, "mode");
  const today = todayOf(env);
  const date = typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) && b.date <= today ? b.date : today;
  const instalments = plan.data.instalments.map((i) => (i.id === next.id ? { ...i, paid_on: date, amount, mode, reference: String(b.reference ?? "").slice(0, 60) } : i));
  const done = instalments.every((i) => !!i.paid_on);
  return updateRec<Plan>(env.DB, "plan", plan.id, { instalments, paid: instalments.reduce((sum, i) => sum + (i.paid_on ? (i.amount ?? 0) : 0), 0), status: done ? "matured" : "active" }, { user: by });
}

/** Redeems a matured plan (or closes one early, without the bonus) towards a bill or an order. */
export async function redeemPlan(env: Env, id: string, target: { invoice_id?: string; order_id?: string }, by: string | null): Promise<{ payment: Rec<Pay>; plan: Rec<Plan> }> {
  const plan = await mustGet<Plan>(env.DB, id, "plan");
  if (!["active", "matured"].includes(plan.data.status)) throw new HttpError(409, "This plan has been used.");
  const worth = planWorth(plan.data);
  if (worth <= 0) throw new HttpError(409, "Nothing has been paid into this plan yet.");
  let payment: Rec<Pay>;
  if (target.order_id) {
    const order = await mustGet<Order>(env.DB, target.order_id, "order");
    if (order.data.customer_id !== plan.data.customer_id) throw bad("A plan can only go towards the same customer's order.");
    payment = (await payOrder(env, order.id, { amount: worth, mode: "plan", reference: plan.data.number, note: `Savings plan ${plan.data.number}` }, by)).payment;
  } else if (target.invoice_id) {
    const inv = await mustGet<Inv>(env.DB, target.invoice_id, "invoice");
    if (inv.data.party_id !== plan.data.customer_id) throw bad("A plan can only go towards the same customer's bill.");
    const due = inv.data.status === "draft" ? inv.amount ?? 0 : Math.max(0, (inv.amount ?? 0) - (inv.data.paid ?? 0));
    if (due < worth) throw bad(`The plan is worth ${money(worth)}, more than the ${money(due)} left on this bill. Add to the bill, or use it on a larger one.`);
    payment = await recordPayment(env, inv.id, { amount: worth, mode: "plan", reference: plan.data.number, note: `Savings plan ${plan.data.number}`, via: "jewellery" }, by);
  } else throw bad("Choose the bill or the order it goes towards.");
  const updated = await updateRec<Plan>(env.DB, "plan", plan.id, { status: planComplete(plan.data) ? "redeemed" : "closed", redeemed_on: todayOf(env), invoice_id: payment.data.invoice_id }, { user: by });
  return { payment, plan: updated };
}

// ---------- Repairs ----------

/** A repair's bill: its quote as job work on the customer's own piece, issued when it's handed back. */
export async function billRepair(env: Env, repair: Rec<Repair>, by: string | null): Promise<Rec<Inv> | null> {
  if (repair.data.invoice_id) return getRec<Inv>(env.DB, repair.data.invoice_id, "invoice");
  if (!repair.data.quote || repair.data.quote <= 0) return null;
  const [customer, s] = await Promise.all([mustGet<Cust>(env.DB, repair.data.customer_id, "customer"), settingsOf(env)]);
  const today = todayOf(env);
  const work = repair.data.work.length ? repair.data.work.join(", ").replace(/_/g, " ") : "repair";
  const inv = await createRec<Inv>(env.DB, "invoice", { ...party(customer), link_id: repair.id, date: today, due_date: today, items: [{ desc: `Repair of ${repair.data.item.toLowerCase()} (${repair.data.number}): ${work}`.slice(0, 200), hsn: SAC_JOB_WORK, qty: 1, rate: repair.data.quote, tax: s.gst.job_work }], notes: `Job card ${repair.data.number}.`, status: "draft" }, { user: by, today });
  await updateRec(env.DB, "repair", repair.id, { invoice_id: inv.id }, { user: by, quiet: true });
  return issueInvoice(env, inv.id, by);
}

// ---------- Views ----------

export async function billView(env: Env, inv: Rec<Inv>) {
  const [sales, checks] = await Promise.all([listAll<Sale>(env.DB, "sale", { parent: inv.id }), checksFor(env, inv)]);
  const live = sales.filter((x) => inv.data.items.some((r) => r.id === x.id));
  // Loyalty points earned and usable (campaigns and loyalty module), only while points are on.
  const points = await billPoints(env, inv);
  return { ...(points ? { points } : {}), invoice: inv, totals: totalsOf(inv.data), lines: live.map((x) => ({ id: x.id, desc: x.data.desc, source: x.data.source, piece_id: x.data.piece_id, order_id: x.data.order_id, category: x.data.category, purity: x.data.purity, net: x.data.net, net_label: x.data.net ? grams(x.data.net) : "", rate: x.data.rate, rate_label: x.data.rate ? perGram(x.data.rate) : "", metal: x.data.metal, wastage: x.data.wastage, making: x.data.making, stones: x.data.stones, hallmark: x.data.hallmark, value: x.data.value, tax: x.data.tax, total: x.data.total })), checks };
}

/** Rates as recorded on an exchange: the day's, for the purities it uses. */
export const ratesUsed = (rates: Rates, items: OldGold["items"]) => Object.fromEntries([...new Set(items.map((i) => i.purity))].map((k) => [k, rates[k]]));
