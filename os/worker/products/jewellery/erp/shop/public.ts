// Razorpay's webhook (POST /api/public/jewellery/shop/razorpay/webhook):
// checked against X-Razorpay-Signature over the raw body with
// RAZORPAY_WEBHOOK_SECRET before anything is read. payment.captured and
// order.paid mark the order paid (once: Razorpay retries, and the checkout's
// own handler may have got there first); payment.failed is noted. A payment
// that doesn't match its order's amount is held for a person. Payments are
// recorded even while the shop module is off, so money is never lost.

import { Hono } from "hono";
import { money } from "../../../../../shared/format.ts";
import type { AppEnv } from "../../../../context.ts";
import { bad, HttpError } from "../../../../http.ts";
import { clientIp, rateLimit } from "../../../../guards.ts";
import { queueItem } from "../../../../messaging.ts";
import { getRec } from "../../../../db.ts";
import { markFailed, markPaid, type ShopOrder } from "./orders.ts";
import { webhookSignatureOk } from "./pay.ts";

export const shopPublic = new Hono<AppEnv>();

interface RzpEvent {
  event?: string;
  payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; status?: string; method?: string; error_description?: string } }; order?: { entity?: { id?: string; receipt?: string } } };
}

shopPublic.post("/jewellery/shop/razorpay/webhook", async (c) => {
  await rateLimit(c.env, clientIp(c.req.raw), "shop-webhook", 1200);
  if (!c.env.RAZORPAY_WEBHOOK_SECRET) throw new HttpError(404, "Not found.");
  const raw = await c.req.text();
  if (raw.length > 200_000) throw new HttpError(413, "Too large.");
  if (!(await webhookSignatureOk(c.env.RAZORPAY_WEBHOOK_SECRET, raw, c.req.header("x-razorpay-signature") ?? null))) throw bad("Bad signature.");
  let ev: RzpEvent;
  try {
    ev = JSON.parse(raw) as RzpEvent;
  } catch {
    throw bad("Not JSON.");
  }
  const pay = ev.payload?.payment?.entity;
  const orderRef = pay?.order_id || ev.payload?.order?.entity?.id || "";
  if (!pay?.id || !orderRef) return c.json({ ok: true, ignored: "no payment" });
  const row = await c.env.DB.prepare("SELECT id FROM records WHERE entity = 'shoporder' AND deleted_at IS NULL AND json_extract(data, '$.payment.order_ref') = ? LIMIT 1").bind(orderRef).first<{ id: string }>();
  if (!row) return c.json({ ok: true, ignored: "not ours" });
  const order = await getRec<ShopOrder>(c.env.DB, row.id, "shoporder");
  if (!order) return c.json({ ok: true, ignored: "not ours" });
  if (ev.event === "payment.captured" || ev.event === "order.paid") {
    if (pay.amount !== order.data.total || (pay.currency ?? "INR") !== "INR") {
      await queueItem(c.env.DB, { kind: "follow_up", urgent: true, title: `A payment for ${order.data.number} doesn't match its total`, detail: `Razorpay says ${pay.id} paid ${money(pay.amount ?? 0)} ${pay.currency ?? ""}, but the order is for ${money(order.data.total)}. Check it in Razorpay before packing anything.`, entity: "shoporder", entity_id: order.id, payload: { module: "shop", task: "check_payment" } });
      return c.json({ ok: true, held: true });
    }
    const outcome = await markPaid(c.env, order.id, { gateway: "razorpay", payment_ref: pay.id, method: pay.method ?? "" });
    return c.json({ ok: true, outcome });
  }
  if (ev.event === "payment.failed") {
    await markFailed(c.env, order.id, pay.error_description ?? "the bank declined it");
    return c.json({ ok: true, outcome: "failed" });
  }
  return c.json({ ok: true, ignored: ev.event ?? "" });
});
