// Online orders: checkout (the buyer's details checked, the price checked
// against what they saw, the pieces held for them), payments (marked paid
// once, however often the gateway says so), the bill made and issued with
// the jewellery rules and the payment recorded on it, holds that run out,
// the WhatsApp updates, the timeline, and how an order looks to its buyer
// and to the team.
//
// Holding a piece is one conditional write (in stock → reserved), so two
// buyers can never hold the same piece. A paid order's pieces stay reserved
// for the buyer until it's delivered or collected, when they're sold.

import type { Rec } from "../../../../../shared/schema.ts";
import { normalisePhone } from "../../../../../shared/schema.ts";
import { money, phone as phoneText } from "../../../../../shared/format.ts";
import { isValidPan } from "../../../../../shared/gst.ts";
import { formatTime, localNow } from "../../../../../shared/dates.ts";
import { gramsShort, purityOf, type Breakdown, type PurityKey } from "../../../../../shared/products/jewellery/pricing.ts";
import {
  deliveryLabel,
  paymentStateLabel,
  shopActionsFor,
  shopStatusLabel,
  shopStatusTone,
  shopStatusWord,
  windowUntil,
  type DeliveryKind,
  type ShopCheckoutProblem,
  type ShopCheckoutRequest,
  type ShopCheckoutResponse,
  type ShopGateway,
  type ShopGrievanceView,
  type ShopOrderDetail,
  type ShopOrderLineView,
  type ShopOrderStatus,
  type ShopOrderStatusKey,
  type ShopPaymentStart,
  type ShopPaymentState,
  type ShopRefundRow,
  type ShopSeller,
  type ShopReturnWindow,
  type ShopStep,
  type ShopStore,
  type ShopTimelineItem,
} from "../../../../../shared/products/jewellery/shop.ts";
import { audit, createRec, getRec, listAll, mustGet, updateRec } from "../../../../db.ts";
import { nowOf, todayOf, tzOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad, HttpError, nowIso, uid } from "../../../../http.ts";
import { expiringToken } from "../../../../guards.ts";
import { brandOf, firstName, originOf } from "../../../../settings.ts";
import { queueItem, resolveQueue, say } from "../../../../messaging.ts";
import { sendBatch } from "../../../../queue.ts";
import { issueInvoice, recordPayment, type Inv } from "../../../../billing.ts";
import { siteOf } from "../../../../site.ts";
import { clean } from "../../../../website.ts";
import { customerByPhone, day, netOf, settingsOf, usersOf, userName, type Cust, type Piece } from "../../core.ts";
import { rowsFor, saleData } from "../../money.ts";
import { pieceCard, pickupStores, piecesOnTheWay, quoteCart, SAC_DELIVERY, shopCtx, mainStoreId, type ShopCtx } from "./catalogue.ts";
import { branchesOn, storesOf } from "../branches/stores.ts";
import { gatewayOf, methodWords, payMode, razorpayOrder } from "./pay.ts";
import { returnRow } from "./returns.ts";

// ---------- The records ----------

export interface OrderLine {
  piece_id: string;
  tag: string;
  name: string;
  category: string;
  purity: PurityKey;
  net: number;
  photo: string;
  /** With GST, as the bill has it. */
  price: number;
  breakdown: Breakdown;
}

export interface PaymentRec {
  gateway: ShopGateway;
  /** Razorpay's order id, or the test order's. */
  order_ref: string;
  /** The payment that paid it. */
  payment_ref: string;
  state: ShopPaymentState;
  /** When it was paid (UTC). */
  at: string;
  method: string;
  attempts: number;
  refunds: ShopRefundRow[];
  /** Payments beyond the first on the same order, to refund. */
  extra_refs?: string[];
  failed_reason?: string;
}

export interface ShopOrder {
  number: string;
  customer_id: string;
  name: string;
  phone: string;
  email: string;
  delivery: DeliveryKind;
  address: string;
  pincode: string;
  branch_id: string;
  pan: string;
  lines: OrderLine[];
  rates: { date: string; set_at: string; rates: Partial<Record<PurityKey, number>>; gst: number };
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
  payment: PaymentRec;
  placed_at: string;
  placed_on: string;
  hold_until: string;
  courier: string;
  awb: string;
  tracking_url: string;
  invoice_id: string;
  notes: string;
  status: ShopOrderStatusKey;
}

export const mustOrder = (env: Env, id: string) => mustGet<ShopOrder>(env.DB, id, "shoporder");

export const paymentOf = (o: ShopOrder): PaymentRec => ({ gateway: "test", order_ref: "", payment_ref: "", state: "created", at: "", method: "", attempts: 0, refunds: [], ...((o.payment ?? {}) as Partial<PaymentRec>) });
export const refundedOf = (o: ShopOrder) => (paymentOf(o).refunds ?? []).reduce((s, r) => s + r.amount, 0);

// ---------- Times (local, YYYY-MM-DDTHH:MM) ----------

export const plusMinutes = (at: string, n: number) => new Date(Date.parse(`${at}:00Z`) + n * 60_000).toISOString().slice(0, 16);
const minutesUntil = (from: string, to: string) => Math.round((Date.parse(`${to}:00Z`) - Date.parse(`${from}:00Z`)) / 60_000);
/** A UTC timestamp as the install's local time. */
export const localAt = (env: Env, iso: string) => (iso ? localNow(tzOf(env), new Date(iso)).at : "");
const atLabel = (at: string, today: string) => (at ? `${day(at.slice(0, 10), today)}, ${formatTime(at.slice(11, 16))}` : "");

// ---------- The timeline (the audit log, under "shop:<what>") ----------

export async function note(env: Env, id: string, what: string, text: string, by: string | null, entity = "shoporder"): Promise<void> {
  await audit(env.DB, by, `shop:${what}`, entity, id, text);
}

interface AuditRow {
  at: string;
  user_id: string | null;
  action: string;
  summary: string;
}

export async function timelineRows(env: Env, id: string, entity = "shoporder"): Promise<AuditRow[]> {
  return (await env.DB.prepare("SELECT at, user_id, action, summary FROM audit WHERE entity = ? AND entity_id = ? AND action LIKE 'shop:%' ORDER BY at, id").bind(entity, id).all<AuditRow>()).results;
}


// ---------- Holding pieces ----------

/** Holds pieces for a buyer: each one only if it's still in stock, in one write each. All or nothing. */
export async function claimPieces(env: Env, ids: string[], c: Rec<Cust>): Promise<boolean> {
  // A piece on the way between stores (stores module) can't be held until it's received.
  const way = await piecesOnTheWay(env);
  if (ids.some((id) => way.has(id))) return false;
  const got: string[] = [];
  for (const id of ids) {
    const r = await env.DB.prepare(
      "UPDATE records SET status = 'reserved', ref_id = ?, data = json_set(data, '$.status', 'reserved', '$.reserved_for', ?, '$.reserved_name', ?), updated_at = ? WHERE id = ? AND entity = 'piece' AND deleted_at IS NULL AND status = 'in_stock'",
    )
      .bind(c.id, c.id, c.data.name, nowIso(), id)
      .run();
    if (!r.meta?.changes) {
      await releaseIds(env, got, c.id);
      return false;
    }
    got.push(id);
  }
  return true;
}

/** Puts pieces held or sold for a customer back in stock. */
async function releaseIds(env: Env, ids: string[], customerId: string, by: string | null = null): Promise<number> {
  let n = 0;
  for (const id of ids) {
    const p = await getRec<Piece>(env.DB, id, "piece");
    if (!p || p.data.reserved_for !== customerId || !["reserved", "sold"].includes(p.data.status)) continue;
    await updateRec(env.DB, "piece", id, { status: "in_stock", reserved_for: "", reserved_name: "", sold_on: "", invoice_id: "" }, { user: by, quiet: true });
    n++;
  }
  return n;
}

export const releasePieces = (env: Env, o: Rec<ShopOrder>, by: string | null = null, only?: string[]) =>
  releaseIds(env, (only ?? o.data.lines.map((l) => l.piece_id)), o.data.customer_id, by);

/** Orders still waiting for payment after their hold: cancelled, their pieces back in stock. */
export async function releaseExpired(env: Env): Promise<number> {
  const now = nowOf(env).at;
  const rows = await env.DB.prepare("SELECT id FROM records WHERE entity = 'shoporder' AND deleted_at IS NULL AND status = 'pending_payment' AND json_extract(data, '$.hold_until') != '' AND json_extract(data, '$.hold_until') <= ?").bind(now).all<{ id: string }>();
  let n = 0;
  for (const { id } of rows.results) if (await cancelUnpaid(env, id, "expired", "Not paid in time, so the pieces went back in stock.", null)) n++;
  return n;
}

/** Cancels an order that isn't paid (one write, so a payment arriving at the same moment wins or loses cleanly). */
export async function cancelUnpaid(env: Env, id: string, what: string, text: string, by: string | null): Promise<boolean> {
  const r = await env.DB.prepare("UPDATE records SET status = 'cancelled', data = json_set(data, '$.status', 'cancelled'), updated_at = ? WHERE id = ? AND entity = 'shoporder' AND status = 'pending_payment' AND COALESCE(json_extract(data, '$.payment.state'), '') NOT IN ('paid', 'refunded')").bind(nowIso(), id).run();
  if (!r.meta?.changes) return false;
  const o = await mustGet<ShopOrder>(env.DB, id, "shoporder");
  await releasePieces(env, o, by);
  await note(env, id, what, text, by);
  return true;
}

// ---------- Links ----------

export const TOKEN_DAYS = 45;
export const orderToken = (env: Env, id: string) => expiringToken(env, "shop_order", id, TOKEN_DAYS);

/** The order's page on the website (/p/shop/<token>), on the website's own address when it has one. */
export async function orderLink(env: Env, token: string): Promise<string> {
  const site = await siteOf(env);
  const origin = site.host ? `https://${site.host}` : await originOf(env);
  return `${origin}/p/shop/${token}`;
}

// ---------- Messages ----------

/** A WhatsApp message to the buyer about their order, through the "shop" workflow. */
export async function tellBuyer(env: Env, o: Rec<ShopOrder>, key: string, vars: Record<string, string>, title: string): Promise<number> {
  const c = o.data.customer_id ? await getRec<Cust>(env.DB, o.data.customer_id, "customer") : null;
  const phone = o.data.phone || c?.data.phone || "";
  if (!phone) return 0;
  const brand = await brandOf(env);
  const lang = c?.data.language === "hi" ? "hi" : "en";
  const v = { name: firstName(o.data.name), studio: brand.name, number: o.data.number, ...vars };
  return sendBatch(env, "shop", title, [{ phone, name: o.data.name, link: { entity: "customer", id: o.data.customer_id }, text: await say(env, "jewellery", key, lang, v), template: { key, lang, vars: v } }]);
}

/** Closes the order's open "Needs a person" items of a kind of task (pack). */
export async function closeTasks(env: Env, id: string, task: string, by: string | null, outcome: string, entity = "shoporder"): Promise<void> {
  const rows = await env.DB.prepare("SELECT id FROM queue WHERE status = 'open' AND entity = ? AND entity_id = ? AND json_extract(payload, '$.task') = ?").bind(entity, id, task).all<{ id: string }>();
  for (const r of rows.results) await resolveQueue(env.DB, r.id, by, outcome);
}

// ---------- Checkout ----------

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

export class CheckoutProblem extends Error {
  body: ShopCheckoutProblem;
  constructor(body: ShopCheckoutProblem) {
    super(body.error);
    this.body = body;
  }
}

/** The buyer's customer record: theirs by phone, or a new one (a family member when the number's PAN is someone else's). */
async function buyerOf(env: Env, b: { name: string; phone: string; email: string; address: string; pan: string }): Promise<Rec<Cust>> {
  let c = await customerByPhone(env, b.phone);
  if (c && b.pan && c.data.pan && isValidPan(c.data.pan) && c.data.pan.toUpperCase() !== b.pan) c = null;
  if (!c) return createRec<Cust>(env.DB, "customer", { name: b.name, phone: b.phone, email: b.email, address: b.address, pan: b.pan, form60: false, language: "en", source: "website", notes: "First bought on the website." }, { user: null, today: todayOf(env) });
  const patch: Record<string, unknown> = {};
  if (b.pan && !c.data.pan) patch.pan = b.pan;
  if (b.email && !c.data.email) patch.email = b.email;
  if (b.address && !c.data.address) patch.address = b.address;
  return Object.keys(patch).length ? updateRec<Cust>(env.DB, "customer", c.id, patch, { quiet: true }) : c;
}

/** Places an order from the website: checked, priced, held, and the payment started. */
export async function checkout(env: Env, raw: Partial<ShopCheckoutRequest>): Promise<ShopCheckoutResponse> {
  const ctx = await shopCtx(env);
  if (!ctx.shop.selling) throw new HttpError(403, "The studio isn't taking orders online just now. Call or visit to buy.");
  const name = clean(raw.name, 120);
  if (name.length < 2) throw bad("Enter your name.", "name");
  const phone = normalisePhone(String(raw.phone ?? "")) ?? "";
  if (!phone || !/^\+91[6-9]\d{9}$/.test(phone)) throw bad("Enter your Indian mobile number: your order's updates come on WhatsApp.", "phone");
  const email = clean(raw.email, 120);
  if (email && !EMAIL.test(email)) throw bad("That email doesn't look right.", "email");
  const delivery: DeliveryKind = raw.delivery === "pickup" ? "pickup" : "ship";
  const address = clean(raw.address, 500);
  if (delivery === "ship" && address.length < 10) throw bad("Enter the full delivery address: house, street, area and city.", "address");
  if (raw.agree !== true) throw bad("Please read the return and shipping policies and tick that you agree.", "agree");
  const expected = Number(raw.expected_total);
  if (!Number.isInteger(expected) || expected <= 0) throw bad("Refresh the cart: the page is out of date.", "expected_total");
  await releaseExpired(env);
  const cart = await quoteCart(env, ctx, { piece_ids: raw.piece_ids, delivery, pincode: raw.pincode, branch_id: raw.branch_id });
  const q = cart.quote;
  if (q.unavailable.length) throw new CheckoutProblem({ error: q.unavailable.length === 1 ? `${q.unavailable[0]!.name} isn't available any more. ${q.unavailable[0]!.reason}` : "Some pieces in the cart aren't available any more.", code: "unavailable", quote: q });
  if (!q.priced) throw new HttpError(409, q.problems[0] ?? "Today's prices aren't up yet.");
  if (!q.delivery.ok) throw bad(q.delivery.text, delivery === "pickup" ? "branch_id" : "pincode");
  if (!q.ok) throw bad(q.problems[0] ?? "This cart can't be bought as it is.");
  if (q.total.amount !== expected) throw new CheckoutProblem({ error: `The price has changed since you looked: it's ${q.total.label} now, at today's rates. Check the new total and place the order again.`, code: "price_changed", quote: q });
  const panRaw = clean(raw.pan, 20).toUpperCase().replace(/\s/g, "");
  if (q.pan.needed && !panRaw) throw bad(`Orders above ${money(ctx.s.pan_limit)} need your PAN, by law. If you don't have a PAN, call or visit us to buy with Form 60 instead: it can't be done online.`, "pan");
  if (panRaw && !isValidPan(panRaw)) throw bad("That PAN doesn't look right: it's five letters, four digits and a letter, like ABCDE1234F.", "pan");
  const buyer = await buyerOf(env, { name, phone, email, address: delivery === "ship" ? `${address} ${cart.pincode}`.trim() : "", pan: panRaw });
  const ids = cart.lines.map((l) => l.piece.id);
  if (!(await claimPieces(env, ids, buyer))) {
    const again = await quoteCart(env, ctx, { piece_ids: raw.piece_ids, delivery, pincode: raw.pincode, branch_id: raw.branch_id });
    throw new CheckoutProblem({ error: "Someone else is buying a piece in your cart just now.", code: "unavailable", quote: again.quote });
  }
  let order: Rec<ShopOrder>;
  try {
    const now = nowOf(env);
    const purities = [...new Set(cart.lines.map((l) => l.breakdown.purity))];
    const branch = delivery === "pickup" ? (cart.store && cart.store.id !== "studio" ? cart.store.id : "") : await mainStoreId(env);
    const lines: OrderLine[] = cart.lines.map((l) => ({ piece_id: l.piece.id, tag: l.piece.data.tag, name: l.piece.data.name, category: l.piece.data.category, purity: l.piece.data.purity, net: netOf(l.piece.data), photo: l.piece.data.photo ?? "", price: l.price, breakdown: l.breakdown }));
    const payment: PaymentRec = { gateway: gatewayOf(env), order_ref: "", payment_ref: "", state: "created", at: "", method: "", attempts: 0, refunds: [] };
    order = await createRec<ShopOrder>(
      env.DB,
      "shoporder",
      {
        customer_id: buyer.id,
        name,
        phone,
        email,
        delivery,
        address: delivery === "ship" ? address : "",
        pincode: delivery === "ship" ? cart.pincode : "",
        branch_id: branch,
        pan: panRaw,
        lines,
        rates: { date: ctx.cur.date, set_at: ctx.cur.rec?.data.set_at ?? "", rates: Object.fromEntries(purities.map((k) => [k, ctx.cur.rates[k]])), gst: ctx.s.gst.jewellery },
        subtotal: q.subtotal.amount,
        tax: q.tax.amount,
        shipping: q.shipping.amount,
        total: q.total.amount,
        payment,
        placed_at: now.at,
        placed_on: now.date,
        hold_until: plusMinutes(now.at, ctx.shop.hold_minutes),
        status: "pending_payment",
      },
      { user: null, today: now.date, quiet: true },
    );
    await note(env, order.id, "placed", `Placed on the website by ${name}: ${lines.length === 1 ? lines[0]!.name : `${lines.length} pieces`}, ${q.total.label}. Held for ${ctx.shop.hold_minutes} minutes while they pay.`, null);
  } catch (err) {
    await releaseIds(env, ids, buyer.id);
    throw err;
  }
  let pay: ShopPaymentStart;
  try {
    pay = await startPayment(env, order, ctx);
  } catch (err) {
    await cancelUnpaid(env, order.id, "cancelled", "The payment couldn't be started, so the order was cancelled.", null);
    throw err;
  }
  const { token } = await orderToken(env, order.id);
  const fresh = await mustGet<ShopOrder>(env.DB, order.id, "shoporder");
  return { ok: true, number: fresh.data.number, token, link: await orderLink(env, token), order: await statusView(env, fresh, ctx), payment: pay };
}

/** What the website needs to take the payment (a Razorpay order is made once, then reused). */
export async function startPayment(env: Env, order: Rec<ShopOrder>, ctx?: ShopCtx): Promise<ShopPaymentStart> {
  const c = ctx ?? (await shopCtx(env));
  const { token } = await orderToken(env, order.id);
  const p = paymentOf(order.data);
  if (p.gateway === "razorpay") {
    if (gatewayOf(env) !== "razorpay") throw new HttpError(503, "Online payments aren't set up on this install just now. Call the studio.");
    let ref = p.order_ref;
    if (!ref) {
      const ro = await razorpayOrder(env, { amount: order.data.total, receipt: order.data.number, notes: { shop_order: order.id, number: order.data.number } });
      ref = ro.id;
      await updateRec(env.DB, "shoporder", order.id, { payment: { ...p, order_ref: ref } }, { quiet: true });
    }
    return {
      gateway: "razorpay",
      key_id: env.RAZORPAY_KEY_ID!,
      order_id: ref,
      amount: order.data.total,
      currency: "INR",
      name: c.brand.name,
      description: `Order ${order.data.number}`,
      prefill: { name: order.data.name, contact: order.data.phone, email: order.data.email },
      notes: { number: order.data.number },
      verify_url: `/api/public/site/jewellery/shop/orders/${token}/razorpay`,
    };
  }
  if (gatewayOf(env) !== "test") throw new HttpError(409, "This order was placed for a test payment, which this install doesn't take. Place the order again.");
  if (!p.order_ref) await updateRec(env.DB, "shoporder", order.id, { payment: { ...p, order_ref: `test_${order.id}` } }, { quiet: true });
  return {
    gateway: "test",
    amount: order.data.total,
    title: "Test payment: no money moves",
    text: "This shop isn't connected to a payment gateway yet, so this step only pretends to pay. Choose what happens next.",
    url: `/api/public/site/jewellery/shop/orders/${token}/test-pay`,
    actions: [
      { outcome: "paid", label: "Pay (test)" },
      { outcome: "failed", label: "Payment fails (test)" },
    ],
  };
}

// ---------- Paid ----------

export type PaidOutcome = "paid" | "already" | "duplicate" | "late";

/**
 * A payment came in (the test step, Razorpay's checkout or its webhook).
 * Only the first call for an order does anything: later ones with the same
 * payment are ignored, and a second, different payment is queued for a
 * refund. A payment after the hold ran out takes the pieces again if they're
 * still free; otherwise it's queued for a refund.
 */
export async function markPaid(env: Env, id: string, p: { gateway: ShopGateway; payment_ref: string; method: string }): Promise<PaidOutcome> {
  const at = nowIso();
  const claimed = await env.DB.prepare(
    "UPDATE records SET updated_at = ?, data = json_set(data, '$.payment.state', 'paid', '$.payment.payment_ref', ?, '$.payment.method', ?, '$.payment.at', ?) WHERE id = ? AND entity = 'shoporder' AND deleted_at IS NULL AND COALESCE(json_extract(data, '$.payment.state'), '') NOT IN ('paid', 'refunded')",
  )
    .bind(at, p.payment_ref, p.method, at, id)
    .run();
  let order = await mustGet<ShopOrder>(env.DB, id, "shoporder");
  const pay = paymentOf(order.data);
  if (!claimed.meta?.changes) {
    if (pay.payment_ref === p.payment_ref || (pay.extra_refs ?? []).includes(p.payment_ref)) return "already";
    await updateRec(env.DB, "shoporder", id, { payment: { ...pay, extra_refs: [...(pay.extra_refs ?? []), p.payment_ref] } }, { quiet: true });
    await note(env, id, "duplicate", `A second payment came in (${p.payment_ref}). Refund it.`, null);
    await queueItem(env.DB, { kind: "follow_up", urgent: true, title: `Refund a second payment on ${order.data.number}`, detail: `${order.data.name} paid ${money(order.data.total)} twice for online order ${order.data.number}. The order was already paid with ${pay.payment_ref}; refund ${p.payment_ref} from the payment gateway.`, entity: "shoporder", entity_id: id, payload: { module: "shop", task: "refund" } });
    return "duplicate";
  }
  if (order.data.status === "cancelled") {
    // Paid after the hold ran out: held again if the pieces are free. Paid after the team cancelled it: refunded.
    const byTeam = (await timelineRows(env, id)).some((r) => r.action === "shop:cancelled");
    const buyer = await getRec<Cust>(env.DB, order.data.customer_id, "customer");
    const ok = !byTeam && buyer ? await claimPieces(env, order.data.lines.map((l) => l.piece_id), buyer) : false;
    if (!ok) {
      await note(env, id, "paid_late", `Paid ${money(order.data.total)} (${p.payment_ref}) after the order was cancelled${byTeam ? "" : ", and a piece has gone to someone else"}. Refund it.`, null);
      await queueItem(env.DB, { kind: "follow_up", urgent: true, title: `Refund ${order.data.name}: paid after ${order.data.number} was cancelled`, detail: `The payment of ${money(order.data.total)} (${p.payment_ref}) came in after the order was cancelled${byTeam ? "" : " when its hold ran out, and a piece is no longer free"}. Refund it from the payment gateway, then record the refund on the order. Call them to say sorry and offer something similar.`, entity: "shoporder", entity_id: id, payload: { module: "shop", task: "refund" } });
      return "late";
    }
    await updateRec(env.DB, "shoporder", id, { status: "pending_payment" }, { quiet: true });
    await note(env, id, "held_again", "Paid after the hold ran out, but the pieces were still free, so they're held again.", null);
    order = await mustGet<ShopOrder>(env.DB, id, "shoporder");
  }
  await note(env, id, "paid", `Paid ${money(order.data.total)} by ${methodWords(p.method)}${p.gateway === "test" ? " (a test payment)" : ""}: ${p.payment_ref}.`, null);
  let problem = "";
  let invoiceId = "";
  try {
    invoiceId = (await billOrder(env, order, p)).id;
  } catch (err) {
    problem = err instanceof Error ? err.message : "the bill couldn't be made";
    console.error("shop bill", order.data.number, problem);
  }
  order = await updateRec<ShopOrder>(env.DB, "shoporder", id, { status: "paid", invoice_id: invoiceId, hold_until: "" }, { quiet: true });
  if (invoiceId) await note(env, id, "billed", "Bill made and issued, with the payment on it.", null);
  const { token } = await orderToken(env, id);
  const ship = order.data.delivery !== "pickup";
  await tellBuyer(env, order, "shop_paid", { total: money(order.data.total), next: ship ? "We'll pack it and send it, fully insured, within 2 working days." : "We'll tell you here when it's ready to collect.", link: await orderLink(env, token) }, `Tell ${order.data.name} their online order ${order.data.number} is paid`);
  const pieces = order.data.lines.map((l) => `${l.name} (${l.tag})`).join(", ");
  await queueItem(env.DB, {
    kind: "follow_up",
    title: `${ship ? "Pack and send" : "Get ready for collection"}: online order ${order.data.number} for ${order.data.name}`,
    detail: `${pieces}. Paid ${money(order.data.total)}. ${ship ? `Insured delivery to ${order.data.address}, ${order.data.pincode}.` : "They'll collect it from the store."} Check each piece, its weight and HUID, pack it with the bill, then mark it ${ship ? "shipped with the tracking number" : "ready to collect"} on the order.`,
    entity: "shoporder",
    entity_id: id,
    payload: { module: "shop", task: "pack" },
  });
  if (problem) await queueItem(env.DB, { kind: "follow_up", urgent: true, title: `Make the bill for online order ${order.data.number}`, detail: `The payment of ${money(order.data.total)} (${p.payment_ref}) came in, but the bill couldn't be made: ${problem} Make it in Billing and record the payment on it.`, entity: "shoporder", entity_id: id, payload: { module: "shop", task: "bill" } });
  return "paid";
}

/**
 * The store an online order's sale belongs to, with the stores module on:
 * the store it's collected from, else the main store (where online orders
 * are packed and sent from). "" with the module off.
 */
export async function orderStore(env: Env, o: Pick<ShopOrder, "delivery" | "branch_id">): Promise<string> {
  if (!(await branchesOn(env))) return "";
  const stores = await storesOf(env);
  if (o.delivery === "pickup" && o.branch_id && stores.byId.has(o.branch_id)) return o.branch_id;
  return stores.main?.id ?? "";
}

/**
 * The order's bill, from the prices the buyer paid (the order's own
 * breakdowns at the rates of the day it was placed, not today's), issued
 * through billing.ts so the jewellery rules run (the PAN check above the
 * limit), with the payment recorded on it (the cash rule). Issuing marks
 * pieces sold; an online order's pieces stay reserved for the buyer until
 * it's delivered or collected.
 */
async function billOrder(env: Env, order: Rec<ShopOrder>, p: { gateway: ShopGateway; payment_ref: string; method: string }): Promise<Rec<Inv>> {
  const customer = await mustGet<Cust>(env.DB, order.data.customer_id, "customer");
  const today = todayOf(env);
  const branch = await orderStore(env, order.data);
  const rows: Inv["items"] = [];
  const sales: { id: string; data: Record<string, unknown> }[] = [];
  for (const l of order.data.lines) {
    const saleId = uid("s_");
    const desc = `${l.name} (${l.tag})`;
    rows.push(...rowsFor(saleId, desc, l.breakdown));
    sales.push({ id: saleId, data: saleData(l.breakdown, { invoice_id: "", date: today, customer, customer_name: customer.data.name, source: "piece", piece_id: l.piece_id, desc, category: l.category, branch_id: branch || undefined }) as Record<string, unknown> });
  }
  if (order.data.shipping > 0) rows.push({ id: uid("r_").slice(0, 20), desc: `Insured delivery, online order ${order.data.number}`, hsn: SAC_DELIVERY, qty: 1, rate: order.data.shipping, tax: order.data.rates?.gst ?? (await settingsOf(env)).gst.jewellery });
  const address = order.data.delivery === "ship" ? `${order.data.address} ${order.data.pincode}`.trim() : customer.data.address;
  const inv = await createRec<Inv>(
    env.DB,
    "invoice",
    { party_entity: "customer", party_id: customer.id, party_name: customer.data.name, party_phone: order.data.phone, party_address: address, party_gstin: "", link_id: order.id, date: today, due_date: today, items: rows, notes: `Online order ${order.data.number}, paid by ${methodWords(p.method)}${p.gateway === "test" ? " (a test payment)" : ""}, reference ${p.payment_ref}.`, status: "draft" },
    { user: null, today },
  );
  // The store the sale is counted at (stores module), on the bill as money.ts puts it on the store's own bills.
  if (branch) await env.DB.prepare("UPDATE records SET data = json_set(data, '$.branch_id', ?) WHERE id = ? AND entity = 'invoice'").bind(branch, inv.id).run();
  for (const s of sales) await createRec(env.DB, "sale", { ...s.data, invoice_id: inv.id }, { id: s.id, quiet: true });
  if ((inv.amount ?? 0) !== order.data.total) throw new HttpError(409, `the bill came to ${money(inv.amount ?? 0)}, not the ${money(order.data.total)} paid.`);
  await issueInvoice(env, inv.id, null);
  for (const l of order.data.lines) await updateRec(env.DB, "piece", l.piece_id, { status: "reserved", sold_on: "", reserved_for: customer.id, reserved_name: customer.data.name, invoice_id: inv.id }, { quiet: true });
  await recordPayment(env, inv.id, { amount: order.data.total, mode: payMode(p.method), reference: p.payment_ref.slice(0, 60), note: `Paid online for ${order.data.number}${p.gateway === "test" ? " (test)" : ""}`, date: today }, null);
  return mustGet<Inv>(env.DB, inv.id, "invoice");
}

/** A payment that didn't go through: noted; the pieces stay held until the hold ends, so the buyer can try again. */
export async function markFailed(env: Env, id: string, reason: string): Promise<void> {
  const o = await mustGet<ShopOrder>(env.DB, id, "shoporder");
  const p = paymentOf(o.data);
  if (p.state === "paid" || p.state === "refunded") return;
  await updateRec(env.DB, "shoporder", id, { payment: { ...p, state: "failed", attempts: (p.attempts ?? 0) + 1, failed_reason: reason.slice(0, 200) } }, { quiet: true });
  await note(env, id, "payment_failed", `A payment didn't go through${reason ? `: ${reason}` : ""}.`, null);
}

// ---------- Views ----------

export function sellerOf(ctx: ShopCtx): ShopSeller {
  return { name: ctx.business.legal_name || ctx.brand.name, address: ctx.business.address, gstin: ctx.business.gstin, phone: ctx.business.phone, email: ctx.business.email };
}

export function grievanceOf(ctx: ShopCtx): ShopGrievanceView {
  const g = ctx.shop.grievance;
  const named = !!(g.name && (g.email || g.phone));
  const name = g.name || `${ctx.brand.name}'s team`;
  const email = g.email || ctx.business.email;
  const phone = g.phone || ctx.business.phone;
  return { name, email, phone, named, text: `For a complaint about an online order, write to ${name}${email ? ` at ${email}` : ""}${phone ? ` or call ${phoneText(phone)}` : ""}. We reply within 48 hours and settle it within a month.` };
}

export const lineView = (l: OrderLine): ShopOrderLineView => ({ piece_id: l.piece_id, tag: l.tag, name: l.name, category: l.category, purity: l.purity, detail: `${purityOf(l.purity).label}, ${gramsShort(l.net)}`, photo_url: l.photo ? `/api/public/site/jewellery/photos/${l.photo}` : null, price: { amount: l.price, label: money(l.price) } });

/** The order's lines, with a photo only while the website still serves the piece's (on the website, not yet sold). */
async function shownLines(env: Env, lines: OrderLine[]): Promise<ShopOrderLineView[]> {
  const out: ShopOrderLineView[] = [];
  for (const l of lines) {
    const v = lineView(l);
    if (v.photo_url) {
      const p = await getRec<Piece>(env.DB, l.piece_id, "piece");
      if (!p || p.data.on_site !== true || !["in_stock", "reserved"].includes(p.data.status)) v.photo_url = null;
    }
    out.push(v);
  }
  return out;
}

async function storeOf(env: Env, ctx: ShopCtx, o: ShopOrder): Promise<ShopStore | null> {
  if (o.delivery !== "pickup") return null;
  const stores = await pickupStores(env, ctx);
  return stores.find((s) => s.id === (o.branch_id || "studio")) ?? stores[0] ?? null;
}

const FLOW: Record<DeliveryKind, ShopStep["key"][]> = { ship: ["placed", "paid", "packed", "shipped", "delivered"], pickup: ["placed", "paid", "packed", "ready_pickup", "collected"] };
const STEP_LABEL: Record<ShopStep["key"], string> = { placed: "Order placed", paid: "Paid", packed: "Packed", shipped: "Shipped", ready_pickup: "Ready to collect", delivered: "Delivered", collected: "Collected" };
const STEP_AUDIT: Record<ShopStep["key"], string> = { placed: "placed", paid: "paid", packed: "packed", shipped: "shipped", ready_pickup: "ready", delivered: "delivered", collected: "collected" };
const RANK: Record<string, number> = { pending_payment: 0, paid: 1, packed: 2, shipped: 3, ready_pickup: 3, delivered: 4, collected: 4 };

/**
 * When each step happened (local time), from the timeline, with the order's
 * own records filling any gap (the demo's reset clears the audit log): the
 * placing, the payment, and the hand-over (its pieces' sold day).
 */
export async function stepTimes(env: Env, order: Rec<ShopOrder>, rows: AuditRow[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const r of rows) {
    const k = r.action.slice(5);
    if (!out[k]) out[k] = localAt(env, r.at);
  }
  const o = order.data;
  out.placed ||= o.placed_at;
  const p = paymentOf(o);
  if (!out.paid && p.at && (p.state === "paid" || p.state === "refunded")) out.paid = localAt(env, p.at);
  const handed = o.delivery === "pickup" ? "collected" : "delivered";
  if (!out[handed] && ["delivered", "collected", "refunded"].includes(o.status)) {
    for (const l of o.lines) {
      const piece = await getRec<Piece>(env.DB, l.piece_id, "piece");
      if (piece?.data.sold_on && piece.data.reserved_for === o.customer_id) {
        out[handed] = `${piece.data.sold_on}T12:00`;
        break;
      }
    }
  }
  return out;
}

/** When the return and exchange windows end, counted from delivery or collection. */
export function windowsOf(ctx: ShopCtx, o: ShopOrder, times: Record<string, string>) {
  const done = (times[o.delivery === "pickup" ? "collected" : "delivered"] ?? "").slice(0, 10);
  if (!done || !["delivered", "collected"].includes(o.status)) return null;
  return { from: done, return_until: ctx.shop.return_days ? windowUntil(done, ctx.shop.return_days) : "", exchange_until: ctx.shop.exchange_days ? windowUntil(done, ctx.shop.exchange_days) : "" };
}

/** The windows of an order, read from its timeline. */
export const windowsFor = async (env: Env, ctx: ShopCtx, order: Rec<ShopOrder>) => windowsOf(ctx, order.data, await stepTimes(env, order, await timelineRows(env, order.id)));

/** Returns and exchanges still being dealt with (as returns.ts OPEN_RETURNS). */
const OPEN_REQUESTS = ["requested", "approved", "received"];

/** The return and exchange windows as both the buyer and the team see them: the last days, and whether each can still be asked for today. */
export async function windowView(env: Env, ctx: ShopCtx, order: Rec<ShopOrder>, times: Record<string, string>): Promise<ShopReturnWindow | null> {
  const w = windowsOf(ctx, order.data, times);
  if (!w) return null;
  const today = ctx.today;
  const open = (await listAll<{ status: string }>(env.DB, "returnreq", { parent: order.id })).some((r) => OPEN_REQUESTS.includes(r.data.status));
  const label = (d: string) => (d ? day(d, today) : "");
  const canReturn = !!w.return_until && today <= w.return_until && !open;
  const canExchange = !!w.exchange_until && today <= w.exchange_until && !open;
  const until = [w.return_until, w.exchange_until].filter(Boolean).sort().pop() ?? "";
  const text = open
    ? "A return or exchange is already being dealt with on this order."
    : !until
      ? "Online orders can't be returned or exchanged."
      : today > until
        ? `The window for returns and exchanges ended on ${label(until)}.`
        : canReturn && canExchange
          ? `A return can be asked for until ${label(w.return_until)}, an exchange until ${label(w.exchange_until)}.`
          : canReturn
            ? `A return can be asked for until ${label(w.return_until)}.${w.exchange_until ? "" : " No exchanges."}`
            : `An exchange can be asked for until ${label(w.exchange_until)}.${w.return_until ? ` The return window ended on ${label(w.return_until)}.` : " No returns for a refund."}`;
  return { from: w.from, return_until: w.return_until, return_until_label: label(w.return_until), exchange_until: w.exchange_until, exchange_until_label: label(w.exchange_until), until, until_label: label(until), can_return: canReturn, can_exchange: canExchange, open_request: open, text };
}

/** The steps an order goes through, each done or not, with when (local time). */
function stepsOf(o: ShopOrder, times: Record<string, string>, today: string): ShopStep[] {
  const rank = RANK[o.status] ?? -1;
  return FLOW[o.delivery === "pickup" ? "pickup" : "ship"].map((k, i) => {
    const at = times[STEP_AUDIT[k]] ?? "";
    const done = k === "placed" || !!at || rank >= i;
    return { key: k, label: STEP_LABEL[k], done, at: done ? at : "", at_label: done && at ? atLabel(at, today) : "" };
  });
}

/** While waiting for payment: when the hold ends and how many minutes are left. */
export const holdOf = (o: ShopOrder, now: string) => (o.status === "pending_payment" && o.hold_until ? { until: o.hold_until, until_label: formatTime(o.hold_until.slice(11, 16)), minutes_left: Math.max(0, minutesUntil(now, o.hold_until)) } : null);

/** "Just now", "25 minutes ago", "3 hours ago", "2 days ago". */
export function ageLabel(placedAt: string, now: string): string {
  if (!placedAt) return "";
  const m = Math.max(0, minutesUntil(placedAt.slice(0, 16), now));
  if (m < 2) return "Just now";
  if (m < 60) return `${m} minutes ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return h === 1 ? "1 hour ago" : `${h} hours ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 day ago" : `${d} days ago`;
}


function nextLine(o: ShopOrder, ctx: ShopCtx, store: ShopStore | null, windows: ReturnType<typeof windowsOf>): string {
  const ship = o.delivery !== "pickup";
  const p = paymentOf(o);
  switch (o.status) {
    case "pending_payment":
      return o.hold_until ? `Pay by ${formatTime(o.hold_until.slice(11, 16))} to keep the pieces: they're held for you until then.` : "Waiting for your payment.";
    case "paid":
      return ship ? "We'll pack it and send it, fully insured, within 2 working days." : "We'll tell you on WhatsApp when it's ready to collect.";
    case "packed":
      return ship ? "It's packed and goes to the courier next. You'll get the tracking number on WhatsApp." : "It's packed. We'll tell you on WhatsApp when it's ready to collect.";
    case "shipped":
      return `It's with ${o.courier || "the courier"}${o.awb ? `, tracking number ${o.awb}` : ""}. It needs your signature on delivery.`;
    case "ready_pickup":
      return store ? `Collect it from ${store.name}, ${store.address}, ${store.hours}. Bring a photo ID.` : "It's ready to collect. Bring a photo ID.";
    case "delivered":
    case "collected": {
      if (!windows) return "Thank you for buying from us.";
      const until = windows.return_until || windows.exchange_until;
      return until ? `If anything isn't right, ask for a ${windows.return_until ? "return" : "exchange"} on your page until ${day(until, ctx.today)}.` : "Thank you for buying from us.";
    }
    case "cancelled":
      if (p.state === "paid") return `It's cancelled. We'll refund the ${money(o.total)} you paid within 7 working days.`;
      return "It's cancelled, and nothing was charged. The pieces are back on sale.";
    case "refunded":
      return `We've refunded ${money(refundedOf(o))}. It can take 5 to 7 working days to reach your account.`;
  }
  return "";
}

/** An order as its buyer sees it. */
export async function statusView(env: Env, order: Rec<ShopOrder>, ctx?: ShopCtx): Promise<ShopOrderStatus> {
  const c = ctx ?? (await shopCtx(env));
  const o = order.data;
  const rows = await timelineRows(env, order.id);
  const times = await stepTimes(env, order, rows);
  const store = await storeOf(env, c, o);
  const p = paymentOf(o);
  const now = nowOf(env).at;
  const steps = stepsOf(o, times, c.today);
  const inv = o.invoice_id ? await getRec<Inv>(env.DB, o.invoice_id, "invoice") : null;
  let bill: ShopOrderStatus["bill"] = null;
  if (inv && inv.data.status !== "draft") {
    const t = env.LINK_SECRET ? (await expiringToken(env, "invoice", inv.id, TOKEN_DAYS)).token : null;
    bill = { number: inv.data.number, link: t ? `${await originOf(env)}/p/invoice/${t}` : null };
  }
  const windows = windowsOf(c, o, times);
  return {
    number: o.number,
    status: o.status,
    status_label: shopStatusWord(o.status),
    tone: shopStatusTone(o.status),
    placed_at: o.placed_at,
    placed_label: atLabel(o.placed_at, c.today),
    delivery: o.delivery,
    delivery_label: deliveryLabel(o.delivery),
    name: o.name,
    address: o.address,
    pincode: o.pincode,
    store,
    lines: await shownLines(env, o.lines),
    subtotal: { amount: o.subtotal, label: money(o.subtotal) },
    shipping: { amount: o.shipping, label: money(o.shipping) },
    tax: { amount: o.tax, label: money(o.tax) },
    total: { amount: o.total, label: money(o.total) },
    payment: { gateway: p.gateway, test: p.gateway === "test", state: p.state, state_label: paymentStateLabel(p.state), method: p.method ? methodWords(p.method) : "" },
    hold: holdOf(o, now),
    tracking: o.awb || o.courier ? { courier: o.courier, awb: o.awb, url: o.tracking_url } : null,
    steps,
    bill,
    next: nextLine(o, c, store, windows),
    window: await windowView(env, c, order, times),
    seller: sellerOf(c),
    grievance: grievanceOf(c),
  };
}

export const TIMELINE_WORDS: Record<string, string> = {
  placed: "Placed",
  paid: "Paid",
  billed: "Billed",
  payment_failed: "Payment didn't go through",
  packed: "Packed",
  shipped: "Shipped",
  ready: "Ready to collect",
  delivered: "Delivered",
  collected: "Collected",
  cancelled: "Cancelled",
  expired: "Hold ran out",
  refunded: "Refunded",
  return_asked: "Return asked for",
  duplicate: "Paid twice",
  paid_late: "Paid after cancelling",
  held_again: "Held again",
};

/** An order as the team sees it: the bill, the payment, the pieces, the customer, the timeline and what to do next. */
export async function detailView(env: Env, order: Rec<ShopOrder>, ctx?: ShopCtx): Promise<ShopOrderDetail> {
  const c = ctx ?? (await shopCtx(env));
  const o = order.data;
  const [rows, users, customer, store] = await Promise.all([timelineRows(env, order.id), usersOf(env), getRec<Cust>(env.DB, o.customer_id, "customer"), storeOf(env, c, o)]);
  const p = paymentOf(o);
  const inv = o.invoice_id ? await getRec<Inv>(env.DB, o.invoice_id, "invoice") : null;
  const returns = await listAll<{ order_number: string; name: string; kind: string; reason: string; status: string; asked_on: string; piece_ids: string[] | null; refund: number | null }>(env.DB, "returnreq", { parent: order.id, sort: "-updated" });
  const lines: ShopOrderDetail["lines"] = [];
  for (const l of o.lines) {
    const piece = await getRec<Piece>(env.DB, l.piece_id, "piece");
    const status = piece?.data.status ?? "";
    const mine = piece?.data.reserved_for === o.customer_id;
    const status_label = status === "in_stock" ? "Back in stock" : status === "reserved" ? (mine ? "Held for this order" : "Held for someone else") : status === "sold" ? (mine ? "Sold on this order" : "Sold") : "Not found";
    lines.push({ ...lineView(l), photo: piece?.data.photo || l.photo || "", status, status_label, breakdown: pieceCard(c, { ...(piece?.data ?? ({} as Piece)), name: l.name, style: piece?.data.style ?? "studio", purity: l.purity } as Piece, l.breakdown, o.rates?.date || o.placed_on) });
  }
  const refunded = refundedOf(o);
  const now = nowOf(env).at;
  const times = await stepTimes(env, order, rows);
  const attention =
    o.status === "cancelled" && p.state === "paid" && refunded < o.total
      ? `This order was paid. Send the refund of ${money(o.total - refunded)} ${p.gateway === "razorpay" ? "from Razorpay" : "to the buyer"}, then record it here with its reference.`
      : (o.status === "refunded" || refunded > 0) && inv && inv.data.status !== "cancelled"
        ? `Bill ${inv.data.number} stays issued and paid: a bill with payments can't be cancelled in Billing. Give the customer a credit note for ${money(refunded)} in your accounts, against refund ${p.refunds.map((r) => r.reference).join(", ")}.`
        : p.state === "paid" && !o.invoice_id
          ? "The bill couldn't be made when the payment came in. Make it in Billing and record the payment on it."
          : o.status === "pending_payment" && o.hold_until && o.hold_until <= now
            ? "The hold has run out without a payment. The pieces go back in stock within the hour."
            : (p.extra_refs ?? []).length
              ? `A second payment came in (${(p.extra_refs ?? []).join(", ")}). Refund it from the payment gateway.`
              : "";
  const purities = Object.entries(o.rates?.rates ?? {});
  return {
    id: order.id,
    number: o.number,
    status: o.status,
    status_label: shopStatusLabel(o.status),
    tone: shopStatusTone(o.status),
    customer: { id: o.customer_id, name: customer?.data.name ?? o.name, phone: customer?.data.phone ?? o.phone, email: customer?.data.email ?? o.email, pan_on_file: !!(customer?.data.pan || customer?.data.form60) },
    name: o.name,
    phone: o.phone,
    email: o.email,
    delivery: o.delivery,
    delivery_label: deliveryLabel(o.delivery),
    address: o.address,
    pincode: o.pincode,
    store,
    pan: o.pan,
    lines,
    steps: stepsOf(o, times, c.today),
    next: nextLine(o, c, store, windowsOf(c, o, times)),
    hold: holdOf(o, now),
    window: await windowView(env, c, order, times),
    pickup_stores: o.delivery === "pickup" ? await pickupStores(env, c) : [],
    totals: { subtotal: { amount: o.subtotal, label: money(o.subtotal) }, shipping: { amount: o.shipping, label: money(o.shipping) }, tax: { amount: o.tax, label: money(o.tax) }, total: { amount: o.total, label: money(o.total) } },
    rates: { date: o.rates?.date ?? "", text: purities.length ? `${purities.map(([k, v]) => `${purityOf(k as PurityKey).label} at ${money(v)} a gram`).join(", ")}, the rates of ${day(o.rates.date, c.today)}` : "" },
    payment: { gateway: p.gateway, test: p.gateway === "test", state: p.state, state_label: paymentStateLabel(p.state), method: p.method ? methodWords(p.method) : "", order_ref: p.order_ref, payment_ref: p.payment_ref, at: localAt(env, p.at), attempts: p.attempts ?? 0, refunds: p.refunds ?? [], refunded: { amount: refunded, label: money(refunded) } },
    placed_at: o.placed_at,
    placed_label: atLabel(o.placed_at, c.today),
    hold_until: o.hold_until,
    tracking: o.awb || o.courier ? { courier: o.courier, awb: o.awb, url: o.tracking_url } : null,
    bill: inv ? { id: inv.id, number: inv.data.number, status: inv.data.status, total: { amount: inv.amount ?? 0, label: money(inv.amount ?? 0) }, paid: { amount: inv.data.paid ?? 0, label: money(inv.data.paid ?? 0) } } : null,
    returns: returns.map((r) => returnRow(r as never, o)),
    timeline: rows.map((r): ShopTimelineItem => {
      const at = localAt(env, r.at);
      return { at, at_label: atLabel(at, c.today), action: r.action, text: r.summary || TIMELINE_WORDS[r.action.slice(5)] || r.action.slice(5), by: userName(users, r.user_id) };
    }),
    actions: shopActionsFor({ status: o.status, delivery: o.delivery, payment_state: p.state, refunded, total: o.total }),
    notes: o.notes ?? "",
    attention,
  };
}
