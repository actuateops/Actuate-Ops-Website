// Returns and exchanges of online orders: asked for by the buyer on their
// own page within the window (counted from delivery or collection), then
// approved or declined by the team, received back (the pieces go back in
// stock), and refunded or exchanged. Each step tells the buyer on WhatsApp
// and goes on the order's timeline.

import type { Rec } from "../../../../../shared/schema.ts";
import { money } from "../../../../../shared/format.ts";
import { RETURN_REASONS } from "../../../../../shared/products/jewellery/erp.ts";
import { returnActionsFor, returnKindLabel, returnReasonLabel, returnStatusLabel, returnStatusTone, shopStatusLabel, type ShopMeReturn, type ShopReturnDetail, type ShopReturnRow, type ShopReturnStatusKey } from "../../../../../shared/products/jewellery/shop.ts";
import { createRec, getRec, listAll, mustGet, updateRec } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad, HttpError, nowIso } from "../../../../http.ts";
import { queueItem } from "../../../../messaging.ts";
import { saveFile } from "../../../../files.ts";
import { sniffImage } from "../../../../website.ts";
import { day, type Piece } from "../../core.ts";
import type { Inv } from "../../../../billing.ts";
import { shopCtx } from "./catalogue.ts";
import { closeTasks, mustOrder, note, paymentOf, refundedOf, releasePieces, tellBuyer, windowsFor, type ShopOrder } from "./orders.ts";

export interface ReturnReq {
  shoporder_id: string;
  order_number: string;
  customer_id: string;
  name: string;
  piece_ids: string[] | null;
  kind: "return" | "exchange";
  reason: string;
  note: string;
  photos: string[] | null;
  asked_on: string;
  refund: number | null;
  refund_ref: string;
  team_note: string;
  status: ShopReturnStatusKey;
}

export const OPEN_RETURNS: ShopReturnStatusKey[] = ["requested", "approved", "received"];
export const MAX_PHOTOS = 3;

const piecesOf = (r: ReturnReq, o: ShopOrder | null) => {
  const ids = r.piece_ids?.length ? r.piece_ids : (o?.lines.map((l) => l.piece_id) ?? []);
  return ids.map((id) => {
    const l = o?.lines.find((x) => x.piece_id === id);
    return { piece_id: id, tag: l?.tag ?? "", name: l?.name ?? "A piece" };
  });
};

export function returnRow(r: Rec<ReturnReq>, o: ShopOrder | null, today = ""): ShopReturnRow {
  const d = r.data;
  return {
    id: r.id,
    order_id: d.shoporder_id,
    order_number: d.order_number,
    name: d.name,
    kind: d.kind,
    kind_label: returnKindLabel(d.kind),
    reason: d.reason,
    reason_label: returnReasonLabel(d.reason),
    status: d.status,
    status_label: returnStatusLabel(d.status),
    tone: returnStatusTone(d.status),
    asked_on: d.asked_on,
    asked_label: day(d.asked_on, today || d.asked_on),
    pieces: piecesOf(d, o),
    refund: d.refund ? { amount: d.refund, label: money(d.refund) } : null,
  };
}

export function meReturn(r: Rec<ReturnReq>, o: ShopOrder, today: string): ShopMeReturn {
  const d = r.data;
  return { id: r.id, kind: d.kind, kind_label: returnKindLabel(d.kind), reason_label: returnReasonLabel(d.reason), status: d.status, status_label: returnStatusLabel(d.status), asked_on: d.asked_on, asked_label: day(d.asked_on, today), pieces: piecesOf(d, o).map((p) => p.name), refund: d.refund ? { amount: d.refund, label: money(d.refund) } : null, team_note: d.team_note };
}

export async function returnDetail(env: Env, r: Rec<ReturnReq>): Promise<ShopReturnDetail> {
  const today = todayOf(env);
  const o = await getRec<ShopOrder>(env.DB, r.data.shoporder_id, "shoporder");
  const inv = o?.data.invoice_id ? await getRec<Inv>(env.DB, o.data.invoice_id, "invoice") : null;
  const refundable = o ? Math.max(0, o.data.total - refundedOf(o.data)) : 0;
  return {
    ...returnRow(r, o?.data ?? null, today),
    customer_id: r.data.customer_id,
    note: r.data.note,
    team_note: r.data.team_note,
    refund_ref: r.data.refund_ref,
    photos: (r.data.photos ?? []).map((id) => ({ id, url: `/api/files/${id}` })),
    refundable: { amount: refundable, label: money(refundable) },
    actions: returnActionsFor({ status: r.data.status, kind: r.data.kind }),
    order: { id: o?.id ?? "", number: o?.data.number ?? r.data.order_number, status: o?.data.status ?? "", status_label: o ? shopStatusLabel(o.data.status) : "", total: { amount: o?.data.total ?? 0, label: money(o?.data.total ?? 0) }, bill_number: inv?.data.number ?? "" },
  };
}

// ---------- Asked for on the customer's page ----------

export interface ReturnAsk {
  order_id: string;
  kind: string;
  reason: string;
  note: string;
  piece_ids: string[];
  photos: { bytes: Uint8Array }[];
}

/** A buyer asks to return or exchange pieces from one of their own online orders. */
export async function askReturn(env: Env, customerId: string, b: ReturnAsk): Promise<Rec<ReturnReq>> {
  const ctx = await shopCtx(env);
  const order = await getRec<ShopOrder>(env.DB, b.order_id, "shoporder");
  // Someone else's order looks the same as one that doesn't exist.
  if (!order || order.data.customer_id !== customerId) throw new HttpError(404, "That order isn't on your page.");
  const kind = b.kind === "exchange" ? "exchange" : b.kind === "return" ? "return" : null;
  if (!kind) throw bad("Choose a return or an exchange.", "kind");
  if (!RETURN_REASONS.some((x) => x.value === b.reason)) throw bad("Choose why from the list.", "reason");
  const windows = await windowsFor(env, ctx, order);
  if (!windows) throw new HttpError(409, "You can ask for a return or exchange once the order has been delivered or collected.");
  const until = kind === "return" ? windows.return_until : windows.exchange_until;
  if (!until) throw new HttpError(409, kind === "return" ? "Online orders can't be returned for a refund. Call us if something isn't right." : "Online orders can't be exchanged. Call us if something isn't right.");
  if (ctx.today > until) throw new HttpError(409, `The ${kind} window for this order ended on ${day(until, ctx.today)}. Call us if something isn't right.`);
  const existing = await listAll<ReturnReq>(env.DB, "returnreq", { parent: order.id });
  if (existing.some((r) => OPEN_RETURNS.includes(r.data.status))) throw new HttpError(409, "There's already a request open on this order. We'll be in touch about it.");
  const done = new Set(existing.filter((r) => r.data.status === "refunded" || r.data.status === "exchanged").flatMap((r) => r.data.piece_ids?.length ? r.data.piece_ids : order.data.lines.map((l) => l.piece_id)));
  const ids = b.piece_ids.length ? [...new Set(b.piece_ids)] : order.data.lines.map((l) => l.piece_id).filter((id) => !done.has(id));
  if (!ids.length) throw bad("Choose the pieces you'd like to send back.", "piece_ids");
  if (ids.some((id) => !order.data.lines.some((l) => l.piece_id === id) || done.has(id))) throw bad("Choose pieces from this order that haven't been returned already.", "piece_ids");
  if (b.photos.length > MAX_PHOTOS) throw bad(`Three photos at most.`, "photo");
  const types = b.photos.map((p) => sniffImage(p.bytes));
  if (types.some((t) => !t)) throw new HttpError(415, "Send photos as JPEG, PNG or WebP pictures.", "photo");
  const rec = await createRec<ReturnReq>(
    env.DB,
    "returnreq",
    { shoporder_id: order.id, order_number: order.data.number, customer_id: customerId, name: order.data.name, piece_ids: ids, kind, reason: b.reason, note: b.note, photos: [], asked_on: ctx.today, refund: null, refund_ref: "", team_note: "", status: "requested" },
    { user: null, today: ctx.today, quiet: true },
  );
  const photos: string[] = [];
  for (const [i, p] of b.photos.entries()) photos.push((await saveFile(env, { name: `return-photo-${i + 1}.${types[i]!.split("/")[1]}`, type: types[i]!, bytes: p.bytes, entity: "returnreq", entity_id: rec.id })).id);
  const saved = photos.length ? await updateRec<ReturnReq>(env.DB, "returnreq", rec.id, { photos }, { quiet: true }) : rec;
  const names = ids.map((id) => order.data.lines.find((l) => l.piece_id === id)!.name);
  const what = `${kind === "return" ? "return" : "exchange"} the ${names.length === 1 ? names[0]! : `${names.length} pieces`}`;
  await note(env, order.id, "return_asked", `${order.data.name} asked to ${what}: ${returnReasonLabel(b.reason).toLowerCase()}.${b.note ? ` "${b.note.slice(0, 200)}"` : ""}`, null);
  await note(env, rec.id, "return_asked", `Asked for on their page${photos.length ? `, with ${photos.length} ${photos.length === 1 ? "photo" : "photos"}` : ""}.`, null, "returnreq");
  await queueItem(env.DB, {
    kind: "follow_up",
    title: `${order.data.name} asked to ${what} (${order.data.number})`,
    detail: `${returnReasonLabel(b.reason)}.${b.note ? ` They wrote: "${b.note.slice(0, 400)}".` : ""}${photos.length ? ` With ${photos.length} ${photos.length === 1 ? "photo" : "photos"}.` : ""} The window ends on ${day(until, ctx.today)}. Approve or decline it on the request; they're told on WhatsApp.`,
    entity: "returnreq",
    entity_id: rec.id,
    payload: { module: "shop", task: "return" },
  });
  await tellBuyer(env, order, "shop_return_asked", { what }, `Tell ${order.data.name} their request on ${order.data.number} has arrived`);
  return saved;
}

// ---------- The team's steps ----------

export interface ReturnStep {
  request: Rec<ReturnReq>;
  told: number;
  note: string;
}

async function step(env: Env, id: string, from: ShopReturnStatusKey[], label: string): Promise<{ r: Rec<ReturnReq>; order: Rec<ShopOrder> }> {
  const r = await mustGet<ReturnReq>(env.DB, id, "returnreq");
  if (!from.includes(r.data.status)) throw new HttpError(409, `This request is ${returnStatusLabel(r.data.status).toLowerCase()}, so it can't be ${label} now.`);
  return { r, order: await mustOrder(env, r.data.shoporder_id) };
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) : "");

export async function approveReturn(env: Env, id: string, b: { note?: unknown }, by: string): Promise<ReturnStep> {
  const { r, order } = await step(env, id, ["requested"], "approved");
  const teamNote = clean(b.note, 600);
  const done = await updateRec<ReturnReq>(env.DB, "returnreq", id, { status: "approved", team_note: teamNote }, { user: by, quiet: true });
  await note(env, order.id, "return_approved", `The ${r.data.kind} was approved.${teamNote ? ` "${teamNote}"` : ""}`, by);
  await note(env, id, "return_approved", `Approved.${teamNote ? ` "${teamNote}"` : ""}`, by, "returnreq");
  await closeTasks(env, id, "return", by, "Approved", "returnreq");
  const told = await tellBuyer(env, order, "shop_return_approved", { note: teamNote || "We'll call you to arrange how it comes back." }, `Tell ${order.data.name} their request on ${order.data.number} is approved`);
  return { request: done, told, note: "" };
}

export async function declineReturn(env: Env, id: string, b: { note?: unknown }, by: string): Promise<ReturnStep> {
  const { order } = await step(env, id, ["requested"], "declined");
  const teamNote = clean(b.note, 600);
  if (teamNote.length < 5) throw bad("Say why in the note: it's sent to the customer.", "note");
  const done = await updateRec<ReturnReq>(env.DB, "returnreq", id, { status: "rejected", team_note: teamNote }, { user: by, quiet: true });
  await note(env, order.id, "return_declined", `The request was declined. "${teamNote}"`, by);
  await note(env, id, "return_declined", `Declined. "${teamNote}"`, by, "returnreq");
  await closeTasks(env, id, "return", by, "Declined", "returnreq");
  const told = await tellBuyer(env, order, "shop_return_declined", { note: teamNote }, `Tell ${order.data.name} their request on ${order.data.number} was declined`);
  return { request: done, told, note: "" };
}

export async function receiveReturn(env: Env, id: string, by: string): Promise<ReturnStep> {
  const { r, order } = await step(env, id, ["approved"], "marked as received");
  const ids = piecesOf(r.data, order.data).map((p) => p.piece_id);
  const back = await releasePieces(env, order, by, ids);
  const done = await updateRec<ReturnReq>(env.DB, "returnreq", id, { status: "received" }, { user: by, quiet: true });
  await note(env, order.id, "return_received", `${back === 1 ? "The piece is" : `${back} pieces are`} back in stock.`, by);
  await note(env, id, "return_received", "Received back and checked.", by, "returnreq");
  const told = await tellBuyer(env, order, "shop_return_received", { next: r.data.kind === "return" ? "We'll refund you within 7 working days." : "Come in to choose your new piece, or tell us here what you'd like." }, `Tell ${order.data.name} their pieces from ${order.data.number} are back`);
  const pieces: Rec<Piece>[] = [];
  for (const pid of ids) {
    const p = await getRec<Piece>(env.DB, pid, "piece");
    if (p) pieces.push(p);
  }
  const notOnShop = pieces.filter((p) => (p.data as Piece & { on_shop?: boolean }).on_shop !== true).length;
  return { request: done, told, note: `Check each piece's weight and HUID against the bill before it goes back on display.${notOnShop ? "" : " It's still on the online shop."}` };
}

export async function refundReturn(env: Env, id: string, b: { amount?: unknown; reference?: unknown }, by: string): Promise<ReturnStep> {
  const { r, order } = await step(env, id, ["received"], "refunded");
  if (r.data.kind !== "return") throw new HttpError(409, "This is an exchange: mark it as exchanged instead.");
  const amount = Math.round(Number(b.amount));
  const left = Math.max(0, order.data.total - refundedOf(order.data));
  if (!Number.isInteger(amount) || amount <= 0) throw bad("Enter the amount refunded.", "amount");
  if (amount > left) throw bad(`That's more than the ${money(left)} left to refund on this order.`, "amount");
  const reference = clean(b.reference, 60);
  if (reference.length < 3) throw bad("Enter the refund's reference from the gateway or the bank.", "reference");
  const p = paymentOf(order.data);
  const refunds = [...(p.refunds ?? []), { amount, reference, at: nowIso(), by, return_id: id }];
  const all = refunds.reduce((s, x) => s + x.amount, 0) >= order.data.total;
  await updateRec(env.DB, "shoporder", order.id, { payment: { ...p, refunds, state: all ? "refunded" : p.state }, ...(all ? { status: "refunded" } : {}) }, { user: by, quiet: true });
  const done = await updateRec<ReturnReq>(env.DB, "returnreq", id, { status: "refunded", refund: amount, refund_ref: reference }, { user: by, quiet: true });
  await note(env, order.id, "refunded", `Refunded ${money(amount)} for returned pieces, reference ${reference}.`, by);
  await note(env, id, "refunded", `Refunded ${money(amount)}, reference ${reference}.`, by, "returnreq");
  const told = await tellBuyer(env, order, "shop_return_refunded", { amount: money(amount), reference }, `Tell ${order.data.name} their refund on ${order.data.number} has gone`);
  const inv = order.data.invoice_id ? await getRec<Inv>(env.DB, order.data.invoice_id, "invoice") : null;
  return { request: done, told, note: inv ? `Bill ${inv.data.number} stays issued: bills with payments can't be cancelled in Billing. Give the customer a credit note for ${money(amount)} against it in your accounts.` : "" };
}

export async function exchangeReturn(env: Env, id: string, b: { note?: unknown }, by: string): Promise<ReturnStep> {
  const { r, order } = await step(env, id, ["received"], "exchanged");
  if (r.data.kind !== "exchange") throw new HttpError(409, "This is a return: record its refund instead.");
  const teamNote = clean(b.note, 600);
  const done = await updateRec<ReturnReq>(env.DB, "returnreq", id, { status: "exchanged", team_note: teamNote || r.data.team_note }, { user: by, quiet: true });
  await note(env, order.id, "exchanged", `Exchanged.${teamNote ? ` "${teamNote}"` : ""}`, by);
  await note(env, id, "exchanged", `Exchanged.${teamNote ? ` "${teamNote}"` : ""}`, by, "returnreq");
  const told = await tellBuyer(env, order, "shop_exchanged", { note: teamNote || "Enjoy your new piece." }, `Tell ${order.data.name} their exchange on ${order.data.number} is done`);
  const inv = order.data.invoice_id ? await getRec<Inv>(env.DB, order.data.invoice_id, "invoice") : null;
  return { request: done, told, note: `Bill the new piece in the store as usual${inv ? `, and give a credit note against bill ${inv.data.number} for the piece that came back` : ""}.` };
}
