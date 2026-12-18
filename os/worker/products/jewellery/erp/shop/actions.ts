// The team's steps on an online order, in the order they happen: packed,
// shipped (courier and tracking) or ready to collect, delivered or
// collected (the pieces are sold that day), and cancelled or refunded. What
// each step may follow is shared with the app (shopActionsFor), so the
// buttons and the server never disagree. Each tells the buyer on WhatsApp
// and goes on the order's timeline.

import type { Rec } from "../../../../../shared/schema.ts";
import { money } from "../../../../../shared/format.ts";
import { shopActionsFor, shopStatusLabel, type ShopActionKey } from "../../../../../shared/products/jewellery/shop.ts";
import { getRec, updateRec } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad, HttpError, nowIso } from "../../../../http.ts";
import { queueItem } from "../../../../messaging.ts";
import { clean } from "../../../../website.ts";
import { day } from "../../core.ts";
import type { Inv } from "../../../../billing.ts";
import { pickupStores, shopCtx } from "./catalogue.ts";
import { cancelUnpaid, closeTasks, mustOrder, note, paymentOf, refundedOf, releasePieces, tellBuyer, windowsFor, type ShopOrder } from "./orders.ts";

export interface ActionDone {
  order: Rec<ShopOrder>;
  told: number;
  note: string;
}

/** The order, if this step can follow its status (else a 409 saying what it is now). */
async function allowed(env: Env, id: string, key: ShopActionKey): Promise<Rec<ShopOrder>> {
  const o = await mustOrder(env, id);
  const p = paymentOf(o.data);
  const can = shopActionsFor({ status: o.data.status, delivery: o.data.delivery, payment_state: p.state, refunded: refundedOf(o.data), total: o.data.total }).some((a) => a.key === key);
  if (!can) throw new HttpError(409, `This order is ${shopStatusLabel(o.data.status).toLowerCase()}, so that can't be done now.`);
  return o;
}

const set = (env: Env, id: string, patch: Record<string, unknown>, by: string) => updateRec<ShopOrder>(env.DB, "shoporder", id, patch, { user: by, quiet: true });

export async function packOrder(env: Env, id: string, by: string): Promise<ActionDone> {
  const o = await allowed(env, id, "pack");
  const done = await set(env, id, { status: "packed" }, by);
  await note(env, id, "packed", "Checked and packed with its bill.", by);
  const told = await tellBuyer(env, done, "shop_packed", { next: o.data.delivery === "pickup" ? "We'll tell you when it's ready to collect." : "It goes to the courier next, and we'll send you the tracking number." }, `Tell ${o.data.name} their online order ${o.data.number} is packed`);
  return { order: done, told, note: "" };
}

export async function shipOrder(env: Env, id: string, b: { courier?: unknown; awb?: unknown; tracking_url?: unknown }, by: string): Promise<ActionDone> {
  const o = await allowed(env, id, "ship");
  const courier = clean(b.courier, 60);
  if (courier.length < 2) throw bad("Enter the courier's name.", "courier");
  const awb = clean(b.awb, 40);
  if (!/^[A-Za-z0-9-]{4,40}$/.test(awb)) throw bad("Enter the tracking number: letters and digits.", "awb");
  const url = clean(b.tracking_url, 300);
  if (url && !/^https:\/\/[^\s<>"]+$/.test(url)) throw bad("The tracking link should start with https://.", "tracking_url");
  const done = await set(env, id, { status: "shipped", courier, awb, tracking_url: url }, by);
  await note(env, id, "shipped", `Shipped with ${courier}, tracking number ${awb}.`, by);
  await closeTasks(env, id, "pack", by, `Shipped with ${courier}`);
  const told = await tellBuyer(env, done, "shop_shipped", { courier, awb, tracking: url ? `Track it here: ${url}` : "" }, `Send ${o.data.name} the tracking for ${o.data.number}`);
  return { order: done, told, note: "" };
}

export async function readyOrder(env: Env, id: string, b: { branch_id?: unknown }, by: string): Promise<ActionDone> {
  const o = await allowed(env, id, "ready");
  const ctx = await shopCtx(env);
  const stores = await pickupStores(env, ctx);
  const want = typeof b.branch_id === "string" && b.branch_id ? b.branch_id : o.data.branch_id || stores[0]!.id;
  const store = stores.find((s) => s.id === want);
  if (!store) throw bad("Choose a store customers can collect from.", "branch_id");
  const done = await set(env, id, { status: "ready_pickup", branch_id: store.id === "studio" ? "" : store.id }, by);
  await note(env, id, "ready", `Ready to collect from ${store.name}.`, by);
  await closeTasks(env, id, "pack", by, "Ready to collect");
  const told = await tellBuyer(env, done, "shop_ready", { store: store.name, address: store.address, hours: store.hours }, `Tell ${o.data.name} their online order ${o.data.number} is ready to collect`);
  return { order: done, told, note: "" };
}

/** Delivered or collected: the pieces are sold today, and the return window starts. */
async function handedOver(env: Env, id: string, key: "delivered" | "collected", by: string): Promise<ActionDone> {
  const o = await allowed(env, id, key);
  const today = todayOf(env);
  for (const l of o.data.lines) {
    const p = await getRec<{ status: string; reserved_for: string }>(env.DB, l.piece_id, "piece");
    if (p && p.data.reserved_for === o.data.customer_id && p.data.status !== "in_stock") await updateRec(env.DB, "piece", l.piece_id, { status: "sold", sold_on: today, ...(o.data.invoice_id ? { invoice_id: o.data.invoice_id } : {}) }, { user: by, quiet: true });
  }
  const done = await set(env, id, { status: key }, by);
  await note(env, id, key, key === "delivered" ? "The courier delivered it." : "Collected from the store.", by);
  const ctx = await shopCtx(env);
  const w = await windowsFor(env, ctx, done);
  const until = w?.return_until || w?.exchange_until || "";
  const returns = until ? `If anything isn't right, you can ask for a ${w?.return_until ? "return" : "exchange"} on your page until ${day(until, today)}.` : "";
  const told = await tellBuyer(env, done, key === "delivered" ? "shop_delivered" : "shop_collected", { returns }, `Tell ${o.data.name} their online order ${o.data.number} was ${key}`);
  return { order: done, told, note: "" };
}

export const deliveredOrder = (env: Env, id: string, by: string) => handedOver(env, id, "delivered", by);
export const collectedOrder = (env: Env, id: string, by: string) => handedOver(env, id, "collected", by);

export async function cancelOrder(env: Env, id: string, b: { reason?: unknown }, by: string): Promise<ActionDone> {
  const o = await allowed(env, id, "cancel");
  const reason = clean(b.reason, 300);
  if (reason.length < 3) throw bad("Say why it's cancelled, for the order's record.", "reason");
  const paid = paymentOf(o.data).state === "paid";
  if (o.data.status === "pending_payment") {
    if (!(await cancelUnpaid(env, id, "cancelled", `Cancelled before payment: ${reason}`, by))) throw new HttpError(409, "The payment came in just now. Open the order again.");
  } else {
    await releasePieces(env, o, by);
    await set(env, id, { status: "cancelled" }, by);
    await note(env, id, "cancelled", `Cancelled after payment: ${reason}. The pieces are back in stock.`, by);
    await closeTasks(env, id, "pack", by, "Cancelled");
    await queueItem(env.DB, { kind: "follow_up", title: `Refund ${o.data.name} for cancelled online order ${o.data.number}`, detail: `${money(o.data.total)} was paid ${paymentOf(o.data).gateway === "razorpay" ? `through Razorpay (${paymentOf(o.data).payment_ref})` : "with a test payment"}. Send the refund, then record it on the order with its reference.`, entity: "shoporder", entity_id: id, payload: { module: "shop", task: "refund" } });
  }
  const done = await mustOrder(env, id);
  const told = await tellBuyer(env, done, "shop_cancelled", { money: paid ? `We'll refund the ${money(o.data.total)} you paid within 7 working days.` : "Nothing was charged." }, `Tell ${o.data.name} their online order ${o.data.number} is cancelled`);
  return { order: done, told, note: paid ? `Send the refund of ${money(o.data.total)}, then record it here.` : "" };
}

export async function refundOrder(env: Env, id: string, b: { reference?: unknown; note?: unknown }, by: string): Promise<ActionDone> {
  const o = await allowed(env, id, "refund");
  const reference = clean(b.reference, 60);
  if (reference.length < 3) throw bad("Enter the refund's reference from the gateway or the bank.", "reference");
  const p = paymentOf(o.data);
  const amount = o.data.total - refundedOf(o.data);
  const refunds = [...(p.refunds ?? []), { amount, reference, at: nowIso(), by, return_id: "" }];
  const done = await set(env, id, { status: "refunded", payment: { ...p, state: "refunded", refunds }, notes: [o.data.notes, clean(b.note, 300)].filter(Boolean).join("\n") }, by);
  await note(env, id, "refunded", `Refunded ${money(amount)}, reference ${reference}.`, by);
  await closeTasks(env, id, "refund", by, `Refunded, ${reference}`);
  const told = await tellBuyer(env, done, "shop_refunded", { amount: money(amount), reference }, `Tell ${o.data.name} their refund on ${o.data.number} has gone`);
  const inv = o.data.invoice_id ? await getRec<Inv>(env.DB, o.data.invoice_id, "invoice") : null;
  return { order: done, told, note: inv && inv.data.status !== "cancelled" ? `Bill ${inv.data.number} stays issued and paid: a bill with payments can't be cancelled in Billing. Give the customer a credit note for ${money(amount)} against it in your accounts.` : "" };
}
