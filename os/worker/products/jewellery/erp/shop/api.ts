// The online shop in the back office (under /api/jewellery/shop/): online
// orders with their counts by status, one order with its bill, payment,
// pieces, customer and timeline, the steps on an order (pack, ship, ready
// to collect, delivered, collected, cancel, refund), and returns and
// exchanges with theirs (approve, decline, received, refund, exchange).
// Reading needs "shop" at "view" (Owner, Sales, Accounts); every step needs
// "edit" (Owner, Sales). Craftsmen have no shop at all.

import { Hono } from "hono";
import type { Rec } from "../../../../../shared/schema.ts";
import { money } from "../../../../../shared/format.ts";
import { RETURN_STATUSES, SHOP_ORDER_STATUSES } from "../../../../../shared/products/jewellery/erp.ts";
import { deliveryLabel, shopStatusLabel, shopStatusTone, type ShopActionResult, type ShopOrderLink, type ShopSetup, type ShopOrderList, type ShopOrderRow, type ShopOrderStatusKey, type ShopReturnActionResult, type ShopReturnList, type ShopReturnStatusKey } from "../../../../../shared/products/jewellery/shop.ts";
import { returnStatusLabel, returnStatusTone } from "../../../../../shared/products/jewellery/shop.ts";
import { listAll, mustGet } from "../../../../db.ts";
import { need, nowOf, todayOf, type AppEnv, type Ctx } from "../../../../context.ts";
import { body } from "../../../../http.ts";
import { day } from "../../core.ts";
import { shopCtx, shopPieces } from "./catalogue.ts";
import { cancelOrder, collectedOrder, deliveredOrder, packOrder, readyOrder, refundOrder, shipOrder, type ActionDone } from "./actions.ts";
import { ageLabel, detailView, holdOf, mustOrder, orderLink, orderToken, paymentOf, refundedOf, releaseExpired, type ShopOrder } from "./orders.ts";
import { gatewayOf } from "./pay.ts";
import { originOf } from "../../../../settings.ts";
import { approveReturn, declineReturn, exchangeReturn, OPEN_RETURNS, receiveReturn, refundReturn, returnDetail, returnRow, type ReturnReq, type ReturnStep } from "./returns.ts";

export const shopApi = new Hono<AppEnv>();

const STATUS_KEYS = SHOP_ORDER_STATUSES.map((s) => s.value);

function rowOf(o: Rec<ShopOrder>, today: string, now: string): ShopOrderRow {
  const p = paymentOf(o.data);
  const first = o.data.lines[0]?.name ?? "";
  const more = o.data.lines.length - 1;
  return {
    id: o.id,
    number: o.data.number,
    name: o.data.name,
    phone: o.data.phone,
    customer_id: o.data.customer_id,
    delivery: o.data.delivery,
    delivery_label: deliveryLabel(o.data.delivery),
    pieces: o.data.lines.length,
    pieces_label: more > 0 ? `${first} and ${more} more` : first,
    total: { amount: o.data.total, label: money(o.data.total) },
    status: o.data.status,
    status_label: shopStatusLabel(o.data.status),
    tone: shopStatusTone(o.data.status),
    placed_at: o.data.placed_at,
    placed_label: o.data.placed_at ? day(o.data.placed_at.slice(0, 10), today) : "",
    payment_state: p.state,
    awb: o.data.awb,
    refund_due: o.data.status === "cancelled" && p.state === "paid" && refundedOf(o.data) < o.data.total,
    age_label: ageLabel(o.data.placed_at, now),
    hold: holdOf(o.data, now),
  };
}

/** What Settings → Online shop shows beside the settings: the gateway's state (never its keys), the webhook address, and the pieces on the shop. */
shopApi.get("/setup", async (c) => {
  need(c, "shop");
  const env = c.env;
  const pieces = await shopPieces(env, true);
  const out: ShopSetup = {
    gateway: gatewayOf(env),
    webhook_ready: !!env.RAZORPAY_WEBHOOK_SECRET,
    webhook_url: `${await originOf(env)}/api/public/jewellery/shop/razorpay/webhook`,
    pieces: { on_shop: pieces.length, for_sale: pieces.filter((p) => p.data.status === "in_stock").length },
  };
  return c.json(out);
});

/** Online orders, newest first, with how many are in each status. Filter by status (comma-separated), delivery or words. */
shopApi.get("/orders", async (c) => {
  need(c, "shop");
  await releaseExpired(c.env);
  const today = todayOf(c.env);
  const now = nowOf(c.env).at;
  const want = (c.req.query("status") ?? "").split(",").filter((s) => STATUS_KEYS.includes(s));
  const delivery = c.req.query("delivery");
  const q = (c.req.query("q") ?? "").slice(0, 80);
  const all = await listAll<ShopOrder>(c.env.DB, "shoporder", { sort: "-start" });
  const list = await listAll<ShopOrder>(c.env.DB, "shoporder", { sort: "-start", status: want.length ? want : undefined, q: q || undefined });
  const items = list.filter((o) => !delivery || o.data.delivery === delivery).map((o) => rowOf(o, today, now));
  const openReturns = await listAll<ReturnReq>(c.env.DB, "returnreq", { status: OPEN_RETURNS });
  const rows = all.map((o) => rowOf(o, today, now));
  const out: ShopOrderList = {
    items,
    counts: SHOP_ORDER_STATUSES.map((s) => ({ status: s.value as ShopOrderStatusKey, label: s.label, tone: s.tone ?? "neutral", count: all.filter((o) => o.data.status === s.value).length })),
    todo: { to_pack: rows.filter((r) => r.status === "paid").length, to_send: rows.filter((r) => r.status === "packed").length, refunds_due: rows.filter((r) => r.refund_due).length, returns_open: openReturns.length },
    total: items.length,
  };
  return c.json(out);
});

shopApi.get("/orders/:id", async (c) => {
  need(c, "shop");
  return c.json(await detailView(c.env, await mustOrder(c.env, c.req.param("id"))));
});

/** The buyer's own order page, signed as checkout signs it (45 days from today), for the team to send them. */
shopApi.get("/orders/:id/link", async (c) => {
  need(c, "shop", "edit");
  const o = await mustOrder(c.env, c.req.param("id"));
  const { token, expires } = await orderToken(c.env, o.id);
  const out: ShopOrderLink = { link: await orderLink(c.env, token), expires, expires_label: day(expires, todayOf(c.env)) };
  return c.json(out);
});

/** Runs a step on an order and answers with the order as it is now. */
const step = (run: (c: Ctx, id: string, by: string) => Promise<ActionDone>) => async (c: Ctx) => {
  const u = need(c, "shop", "edit");
  const done = await run(c, c.req.param("id")!, u.id);
  const out: ShopActionResult = { order: await detailView(c.env, done.order, await shopCtx(c.env)), told: done.told, note: done.note };
  return c.json(out);
};

const json = async (c: Ctx) => body<Record<string, unknown>>(c.req.raw, 4000).catch(() => ({}) as Record<string, unknown>);

shopApi.post("/orders/:id/pack", step((c, id, by) => packOrder(c.env, id, by)));
shopApi.post("/orders/:id/ship", step(async (c, id, by) => shipOrder(c.env, id, await body(c.req.raw, 4000), by)));
shopApi.post("/orders/:id/ready", step(async (c, id, by) => readyOrder(c.env, id, await json(c), by)));
shopApi.post("/orders/:id/delivered", step((c, id, by) => deliveredOrder(c.env, id, by)));
shopApi.post("/orders/:id/collected", step((c, id, by) => collectedOrder(c.env, id, by)));
shopApi.post("/orders/:id/cancel", step(async (c, id, by) => cancelOrder(c.env, id, await body(c.req.raw, 4000), by)));
shopApi.post("/orders/:id/refund", step(async (c, id, by) => refundOrder(c.env, id, await body(c.req.raw, 4000), by)));

// ---------- Returns and exchanges ----------

const RETURN_KEYS = RETURN_STATUSES.map((s) => s.value);

shopApi.get("/returns", async (c) => {
  need(c, "shop");
  const today = todayOf(c.env);
  const want = (c.req.query("status") ?? "").split(",").filter((s) => RETURN_KEYS.includes(s));
  const all = await listAll<ReturnReq>(c.env.DB, "returnreq", { sort: "-updated" });
  const orders = await listAll<ShopOrder>(c.env.DB, "shoporder", { ids: [...new Set(all.map((r) => r.data.shoporder_id))] });
  const items = all.filter((r) => !want.length || want.includes(r.data.status)).map((r) => returnRow(r, orders.find((o) => o.id === r.data.shoporder_id)?.data ?? null, today));
  const out: ShopReturnList = { items, counts: RETURN_STATUSES.map((s) => ({ status: s.value as ShopReturnStatusKey, label: returnStatusLabel(s.value), tone: returnStatusTone(s.value), count: all.filter((r) => r.data.status === s.value).length })) };
  return c.json(out);
});

shopApi.get("/returns/:id", async (c) => {
  need(c, "shop");
  return c.json(await returnDetail(c.env, await mustGet<ReturnReq>(c.env.DB, c.req.param("id"), "returnreq")));
});

const returnStep = (run: (c: Ctx, id: string, by: string) => Promise<ReturnStep>) => async (c: Ctx) => {
  const u = need(c, "shop", "edit");
  const done = await run(c, c.req.param("id")!, u.id);
  const out: ShopReturnActionResult = { request: await returnDetail(c.env, done.request), told: done.told, note: done.note };
  return c.json(out);
};

shopApi.post("/returns/:id/approve", returnStep(async (c, id, by) => approveReturn(c.env, id, await json(c), by)));
shopApi.post("/returns/:id/decline", returnStep(async (c, id, by) => declineReturn(c.env, id, await json(c), by)));
shopApi.post("/returns/:id/received", returnStep((c, id, by) => receiveReturn(c.env, id, by)));
shopApi.post("/returns/:id/refund", returnStep(async (c, id, by) => refundReturn(c.env, id, await body(c.req.raw, 4000), by)));
shopApi.post("/returns/:id/exchange", returnStep(async (c, id, by) => exchangeReturn(c.env, id, await json(c), by)));
