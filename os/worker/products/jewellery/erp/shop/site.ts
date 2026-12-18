// The online shop on the website (under /api/public/site/jewellery/shop/):
// what the shop is and its policies, the pieces for sale priced at today's
// rate, a piece's page, the cart's quote, checkout, an order's page by its
// signed token, and the payment steps (Razorpay's checkout signature, or
// the test step on an install without gateway keys). Every route is rate
// limited; with the module off, the shop says so and the rest is a 404.

import { Hono } from "hono";
import { money } from "../../../../../shared/format.ts";
import { CATEGORIES, CATEGORY_PLURAL, OCCASION_TAGS } from "../../../../../shared/products/jewellery/entities.ts";
import { PURITIES } from "../../../../../shared/products/jewellery/pricing.ts";
import { areasText, deliveryText, inBand, PRICE_BANDS, returnsText, SHOP_SORTS, type ShopInfo, type ShopPieceList, type ShopPieceQuery, type ShopQuoteRequest } from "../../../../../shared/products/jewellery/shop.ts";
import { getRec } from "../../../../db.ts";
import type { AppEnv, Ctx } from "../../../../context.ts";
import { bad, body, HttpError } from "../../../../http.ts";
import { clientIp, rateLimit, readLink } from "../../../../guards.ts";
import { liveSite } from "../../../../site.ts";
import type { Piece } from "../../core.ts";
import { billTotal, filterPieces, forShop, moduleOn, pickupStores, pieceDetail, priceToday, quoteCart, ratesNote, shopCtx, shopPiece, shopPieces } from "./catalogue.ts";
import { checkout, CheckoutProblem, grievanceOf, markFailed, markPaid, mustOrder, paymentOf, releaseExpired, sellerOf, startPayment, statusView, type ShopOrder } from "./orders.ts";
import { checkoutSignatureOk, gatewayOf, razorpayCapture, razorpayPayment } from "./pay.ts";

export const shopSite = new Hono<AppEnv>();

const BASE = "/jewellery/shop";
const PAGE = 24;

/** The website is on and so is the shop module, or a 404. */
async function open(c: Ctx): Promise<void> {
  await liveSite(c.env);
  if (!moduleOn(c.get("enabled"), "shop")) throw new HttpError(404, "There's no online shop here.");
}

const ip = (c: Ctx) => clientIp(c.req.raw);

const OFF: ShopInfo = {
  on: false,
  selling: false,
  message: "There's no online shop here. Call or visit the studio to buy.",
  priced: false,
  rates_note: "",
  count: 0,
  categories: [],
  purities: [],
  occasions: [],
  bands: [],
  sorts: [],
  delivery: { ship: false, charge: { amount: 0, label: money(0) }, free_above: null, text: "", insured_note: "", areas_text: "" },
  pickup: { allowed: false, stores: [], text: "" },
  hold_minutes: 0,
  returns: { return_days: 0, exchange_days: 0, text: "" },
  policies: { returns: "", shipping: "" },
  seller: { name: "", address: "", gstin: "", phone: "", email: "" },
  grievance: { name: "", email: "", phone: "", named: false, text: "" },
  pan: { limit: { amount: 0, label: money(0) }, text: "" },
  payment: { gateway: "test", test: true, text: "" },
};

/** What the shop is: on or off, its filters with counts, delivery, collection, returns, policies, the seller and the grievance officer. */
shopSite.get(BASE, async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, ip(c), "shop-info", 240);
  if (!moduleOn(c.get("enabled"), "shop")) return c.json(OFF);
  const ctx = await shopCtx(c.env);
  const pieces = await shopPieces(c.env);
  const priced = pieces.map((p) => ({ p, price: (() => {
    const b = priceToday(ctx, p.data);
    return b ? billTotal(b) : null;
  })() }));
  const count = <T extends { value: string }>(opts: T[], has: (p: Piece, v: string) => boolean, label: (o: T) => string) =>
    opts.map((o) => ({ value: o.value, label: label(o), count: pieces.filter((p) => has(p.data, o.value)).length })).filter((o) => o.count > 0);
  const stores = ctx.shop.pickup ? await pickupStores(c.env, ctx) : [];
  const gateway = gatewayOf(c.env);
  const info: ShopInfo = {
    on: true,
    selling: ctx.shop.selling,
    message: !ctx.shop.selling ? "The studio isn't taking orders online just now. You can still see the pieces: call or visit to buy." : !ctx.cur.today ? "Today's prices will be up once the studio sets the day's rates, usually by 11 am." : "",
    priced: ctx.cur.today,
    rates_note: ratesNote(ctx),
    count: pieces.length,
    categories: count(CATEGORIES, (p, v) => p.category === v, (o) => CATEGORY_PLURAL[o.value] ?? o.label),
    purities: count(PURITIES.map((p) => ({ value: p.key, label: p.label })), (p, v) => p.purity === v, (o) => o.label),
    occasions: count(OCCASION_TAGS, (p, v) => (p.occasions ?? []).includes(v), (o) => o.label),
    bands: ctx.cur.today ? PRICE_BANDS.map((b) => ({ value: b.value, label: b.label, count: priced.filter((x) => x.price !== null && inBand(b, x.price)).length })).filter((b) => b.count > 0) : [],
    sorts: SHOP_SORTS,
    delivery: { ship: true, charge: { amount: ctx.shop.delivery_charge, label: money(ctx.shop.delivery_charge) }, free_above: ctx.shop.free_delivery_above ? { amount: ctx.shop.free_delivery_above, label: money(ctx.shop.free_delivery_above) } : null, text: deliveryText(ctx.shop), insured_note: ctx.shop.insured_note, areas_text: areasText(ctx.shop) },
    pickup: { allowed: ctx.shop.pickup, stores, text: ctx.shop.pickup ? (stores.length > 1 ? `Or collect it from one of our ${stores.length} stores, free.` : `Or collect it from ${stores[0]?.name ?? "the studio"}, free.`) : "" },
    hold_minutes: ctx.shop.hold_minutes,
    returns: { return_days: ctx.shop.return_days, exchange_days: ctx.shop.exchange_days, text: returnsText(ctx.shop) },
    policies: { returns: ctx.shop.return_policy, shipping: ctx.shop.shipping_policy },
    seller: sellerOf(ctx),
    grievance: grievanceOf(ctx),
    pan: { limit: { amount: ctx.s.pan_limit, label: money(ctx.s.pan_limit) }, text: `Orders above ${money(ctx.s.pan_limit)} need your PAN, by law. Without one, call or visit to buy with Form 60.` },
    payment: { gateway, test: gateway === "test", text: gateway === "razorpay" ? "Pay securely by UPI, card or net banking through Razorpay. We never see your card details." : "This shop takes test payments only: no money moves." },
  };
  return c.json(info);
});

const qInt = (v: string | undefined) => (v && /^\d{1,4}$/.test(v) ? Number(v) : undefined);

/** The pieces for sale, filtered and searched, 24 a page. */
shopSite.get(`${BASE}/pieces`, async (c) => {
  await open(c);
  await rateLimit(c.env, ip(c), "shop-pieces", 240);
  const q: ShopPieceQuery = { category: c.req.query("category"), purity: c.req.query("purity"), occasion: c.req.query("occasion"), band: c.req.query("band"), q: c.req.query("q"), sort: c.req.query("sort") as ShopPieceQuery["sort"], page: qInt(c.req.query("page")) };
  const ctx = await shopCtx(c.env);
  const f = filterPieces(ctx, await shopPieces(c.env), q);
  const pages = Math.max(1, Math.ceil(f.items.length / PAGE));
  const page = Math.min(Math.max(1, q.page ?? 1), pages);
  const out: ShopPieceList = { items: f.items.slice((page - 1) * PAGE, page * PAGE).map((x) => shopPiece(x.p, x.b)), count: f.items.length, page, pages, priced: ctx.cur.today, note: f.note || (ctx.cur.today ? "" : ratesNote(ctx)), query: f.query };
  return c.json(out);
});

/** A piece's page: weights, stones, HUID, the price line by line, delivery and returns, and four like it. */
shopSite.get(`${BASE}/pieces/:id`, async (c) => {
  await open(c);
  await rateLimit(c.env, ip(c), "shop-piece", 360);
  const id = c.req.param("id");
  if (!/^[a-z0-9_]{3,64}$/i.test(id)) throw new HttpError(404, "That piece isn't in the online shop.");
  const p = await getRec<Piece & { on_shop?: boolean }>(c.env.DB, id, "piece");
  if (!p || !forShop(p.data) || p.data.status === "sold") throw new HttpError(404, "That piece isn't in the online shop any more.");
  const ctx = await shopCtx(c.env);
  return c.json(pieceDetail(ctx, p, await shopPieces(c.env)));
});

/** The cart priced at today's rate with delivery and GST, and whether it can be bought as it is. */
shopSite.post(`${BASE}/quote`, async (c) => {
  await open(c);
  await rateLimit(c.env, ip(c), "shop-quote", 240);
  const b = await body<Partial<ShopQuoteRequest>>(c.req.raw, 4000);
  await releaseExpired(c.env);
  const ctx = await shopCtx(c.env);
  return c.json((await quoteCart(c.env, ctx, { piece_ids: b.piece_ids, delivery: b.delivery, pincode: b.pincode, branch_id: b.branch_id })).quote);
});

/** Places the order: the pieces are held while the buyer pays, and the payment starts. */
shopSite.post(`${BASE}/checkout`, async (c) => {
  await open(c);
  await rateLimit(c.env, ip(c), "shop-checkout", 20);
  const b = await body<Record<string, unknown>>(c.req.raw, 8000);
  if (b.website) return c.json({ error: "This order couldn't be placed. Call the studio to buy.", field: null }, 400);
  if (typeof b.phone === "string" && b.phone) await rateLimit(c.env, b.phone.replace(/\D/g, "").slice(-10), "shop-checkout-phone", 10);
  try {
    return c.json(await checkout(c.env, b), 201);
  } catch (err) {
    if (err instanceof CheckoutProblem) return c.json(err.body, 409);
    throw err;
  }
});

/** An order by its signed token (from checkout, WhatsApp or the customer's page). */
async function orderFor(c: Ctx) {
  const id = await readLink(c.env, "shop_order", c.req.param("token") ?? "");
  const o = await getRec<ShopOrder>(c.env.DB, id, "shoporder");
  if (!o) throw new HttpError(404, "This link doesn't work. Ask the studio for a new one.");
  return o;
}

shopSite.get(`${BASE}/orders/:token`, async (c) => {
  await open(c);
  await rateLimit(c.env, ip(c), "shop-order", 240);
  await releaseExpired(c.env);
  return c.json(await statusView(c.env, await orderFor(c)));
});

/** Starts the payment again (after one failed, or the page was closed) while the pieces are still held. */
shopSite.post(`${BASE}/orders/:token/pay`, async (c) => {
  await open(c);
  await rateLimit(c.env, ip(c), "shop-pay", 30);
  await releaseExpired(c.env);
  const o = await orderFor(c);
  if (o.data.status !== "pending_payment") throw new HttpError(409, o.data.status === "cancelled" ? "This order was cancelled because it wasn't paid in time, and the pieces are back on sale. Place the order again." : "This order is already paid.");
  const ctx = await shopCtx(c.env);
  return c.json({ order: await statusView(c.env, o, ctx), payment: await startPayment(c.env, o, ctx) });
});

/** Razorpay Checkout's handler: the signature proves the payment; the payment's own state says whether it's captured. */
shopSite.post(`${BASE}/orders/:token/razorpay`, async (c) => {
  await open(c);
  await rateLimit(c.env, ip(c), "shop-razorpay", 30);
  if (gatewayOf(c.env) !== "razorpay") throw new HttpError(404, "Not found.");
  const o = await orderFor(c);
  const b = await body<{ razorpay_order_id?: unknown; razorpay_payment_id?: unknown; razorpay_signature?: unknown }>(c.req.raw, 2000);
  const orderId = typeof b.razorpay_order_id === "string" ? b.razorpay_order_id : "";
  const paymentId = typeof b.razorpay_payment_id === "string" ? b.razorpay_payment_id : "";
  const signature = typeof b.razorpay_signature === "string" ? b.razorpay_signature : "";
  const p = paymentOf(o.data);
  if (!orderId || orderId !== p.order_ref || !/^pay_[A-Za-z0-9]{6,40}$/.test(paymentId)) throw bad("That payment isn't for this order.");
  if (!(await checkoutSignatureOk(c.env.RAZORPAY_KEY_SECRET ?? "", orderId, paymentId, signature))) throw bad("We couldn't confirm that payment. If money left your account, call us and we'll sort it out.");
  let pay = await razorpayPayment(c.env, paymentId);
  if (pay.order_id !== orderId || pay.amount !== o.data.total || pay.currency !== "INR") throw bad("That payment doesn't match this order. Call us and we'll sort it out.");
  if (pay.status === "authorized") pay = await razorpayCapture(c.env, paymentId, o.data.total);
  if (pay.status === "captured") await markPaid(c.env, o.id, { gateway: "razorpay", payment_ref: paymentId, method: pay.method });
  else if (pay.status === "failed") await markFailed(c.env, o.id, "the bank declined it");
  return c.json(await statusView(c.env, await mustOrder(c.env, o.id)));
});

/** The test step, only on an install without Razorpay keys: pay, or fail, on request. */
shopSite.post(`${BASE}/orders/:token/test-pay`, async (c) => {
  await open(c);
  if (gatewayOf(c.env) !== "test") throw new HttpError(404, "Not found.");
  await rateLimit(c.env, ip(c), "shop-test-pay", 30);
  const o = await orderFor(c);
  if (paymentOf(o.data).gateway !== "test") throw new HttpError(409, "This order wasn't placed for a test payment.");
  const b = await body<{ outcome?: unknown }>(c.req.raw, 500);
  if (b.outcome !== "paid" && b.outcome !== "failed") throw bad("Choose whether the test payment goes through.", "outcome");
  await releaseExpired(c.env);
  const cur = await mustOrder(c.env, o.id);
  if (cur.data.status === "cancelled" && paymentOf(cur.data).state !== "paid") throw new HttpError(409, "The pieces were held for you until the time ran out, so the order was cancelled. Place it again.");
  if (b.outcome === "paid") await markPaid(c.env, o.id, { gateway: "test", payment_ref: `test_pay_${o.id.slice(-10)}`, method: "test" });
  else await markFailed(c.env, o.id, "the test payment was set to fail");
  return c.json(await statusView(c.env, await mustOrder(c.env, o.id)));
});
