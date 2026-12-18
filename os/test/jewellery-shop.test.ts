// Jewellery OS's online shop: the website's shop and cart, checkout to the
// test payment to an issued bill, the price check between quote and
// checkout, holds (two buyers can't hold one piece; a hold that runs out
// puts the pieces back), the PAN rule above ₹2 lakh, Razorpay's signatures
// and its webhook (with fetch stubbed), who may do what in the back office,
// the module switched off, and returns within the window.
import { createHmac } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Rec } from "../shared/schema.ts";
import { productOf } from "../shared/products.ts";
import type { QueueItem } from "../shared/api.ts";
import type { ShopActionResult, ShopCheckoutProblem, ShopCheckoutResponse, ShopInfo, ShopMeOrders, ShopOrderDetail, ShopOrderList, ShopOrderStatus, ShopPieceDetail, ShopPieceList, ShopQuote, ShopReturnActionResult, ShopReturnList, ShopReturnResponse } from "../shared/products/jewellery/shop.ts";
import { checkoutSignatureOk, webhookSignatureOk } from "../worker/products/jewellery/erp/shop/pay.ts";

type Data = Record<string, unknown>;
let ipSeq = 0;
const ip = () => ({ "cf-connecting-ip": `203.0.113.${++ipSeq % 250}`, "x-test": String(ipSeq) });
const SITE = "/api/public/site/jewellery/shop";
let phoneSeq = 10;
const nextPhone = () => `98480${String(++phoneSeq).padStart(5, "0")}`;

function shopTests() {
  const { env, db } = makeEnv("jewellery");
  const b = browser(env);
  const pub = <T = Data>(method: string, path: string, json?: unknown) => b.call<T>(method, path, json, ip());
  const one = async <T = Data>(entity: string, q: string) => (await b.get<{ items: Rec<T>[] }>(`/api/r/${entity}?q=${encodeURIComponent(q)}`)).json.items[0]!;
  const piece = (id: string) => b.get<Rec<{ status: string; reserved_for: string; sold_on: string; on_shop: boolean }>>(`/api/r/piece/${id}`).then((r) => r.json.data);
  const queue = async () => (await b.get<{ items: QueueItem[] }>("/api/queue")).json.items;
  /** A piece in the shop, in stock, that no test has used yet. */
  const used = new Set<string>();
  async function freshPiece(filter: (p: { price: { amount: number } | null; category: string }) => boolean = (p) => (p.price?.amount ?? 0) < 20_000_000) {
    const list = await pub<ShopPieceList>("GET", `${SITE}/pieces?sort=price_asc`);
    const p = list.json.items.find((x) => x.available && !used.has(x.id) && filter(x));
    if (!p) throw new Error("no piece left in the shop for this test");
    used.add(p.id);
    return p;
  }
  /** Quote, then check out at that total. */
  async function buy(ids: string[], extra: Data = {}) {
    const q = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: ids, delivery: "ship", pincode: "500034" });
    expect(q.status, q.text).toBe(200);
    const res = await pub<ShopCheckoutResponse & ShopCheckoutProblem & { error: string; field: string }>("POST", `${SITE}/checkout`, { piece_ids: ids, delivery: "ship", pincode: "500034", name: "Test Buyer", phone: nextPhone(), email: "buyer@example.com", address: "Flat 1, Road No. 3, Banjara Hills, Hyderabad", agree: true, expected_total: q.json.total.amount, ...extra });
    return { quote: q.json, res };
  }
  return { env, db, b, pub, one, piece, queue, freshPiece, buy, used };
}

describe("Jewellery OS online shop", () => {
  const t = shopTests();
  const { b, pub, piece, queue, freshPiece, buy, db, used } = t;
  beforeAll(async () => {
    await b.get("/api/boot");
    await b.as("owner");
  });
  /** More of the catalogue on the shop, so each test has its own pieces (after the seed's own are checked). */
  async function morePieces() {
    for (const name of ["Kids' gold studs", "Kids' name ring", "Silver baby bangles", "Silver chain", "Oxidised silver jhumkas", "Baby bangles, pair", "Antique bali", "Thin daily bangles, set of four", "Gold signet ring", "Navaratna ring"]) {
      const p = await t.one<{ name: string }>("piece", name);
      expect((await b.patch(`/api/r/piece/${p.id}`, { on_shop: true })).status).toBe(200);
    }
  }

  it("seeds the shop: pieces for sale and online orders in every state, with a return to look at", async () => {
    const list = await b.get<ShopOrderList>("/api/jewellery/shop/orders");
    expect(list.status, list.text).toBe(200);
    const counts = Object.fromEntries(list.json.counts.map((c) => [c.status, c.count]));
    expect(counts).toMatchObject({ pending_payment: 1, paid: 2, shipped: 1, ready_pickup: 1, delivered: 2, cancelled: 1 });
    expect(list.json.todo.to_pack).toBe(2);
    expect(list.json.todo.returns_open).toBe(1);
    const shipped = list.json.items.find((o) => o.status === "shipped")!;
    const detail = await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${shipped.id}`);
    expect(detail.json.tracking?.awb).toMatch(/^BD/);
    expect(detail.json.bill?.status).toBe("paid");
    expect(detail.json.actions.map((a) => a.key)).toEqual(["delivered"]);
    const returns = await b.get<ShopReturnList>("/api/jewellery/shop/returns");
    expect(returns.json.items.map((r) => [r.name, r.status])).toEqual([["Ishita Bose", "requested"]]);
    const info = await pub<ShopInfo>("GET", SITE);
    expect(info.status, info.text).toBe(200);
    expect(info.json).toMatchObject({ on: true, selling: true, priced: true, payment: { gateway: "test", test: true } });
    expect(info.json.count).toBeGreaterThanOrEqual(8);
    expect(info.json.categories.length).toBeGreaterThanOrEqual(6);
    expect(info.json.seller.gstin).toMatch(/^36/);
    expect(info.json.grievance).toMatchObject({ name: "Nandini Reddy", named: true });
    expect(info.json.pickup.stores.length).toBeGreaterThanOrEqual(1);
  });

  it("puts more pieces on the shop", morePieces);

  it("lists pieces at today's exact price, filters and searches them, and shows a piece's page", async () => {
    const all = await pub<ShopPieceList>("GET", `${SITE}/pieces`);
    expect(all.status, all.text).toBe(200);
    expect(all.json.items.every((p) => p.available && p.price && p.price.amount > 0)).toBe(true);
    expect(all.json.items.some((p) => p.name === "Floral cocktail ring")).toBe(false); // held for the buyer paying now
    const rings = await pub<ShopPieceList>("GET", `${SITE}/pieces?category=ring`);
    expect(rings.json.items.length).toBeGreaterThan(0);
    expect(rings.json.items.every((p) => p.category === "ring")).toBe(true);
    const words = await pub<ShopPieceList>("GET", `${SITE}/pieces?q=${encodeURIComponent("22K earrings")}`);
    expect(words.json.items.every((p) => p.category === "earrings" && p.purity === "k22")).toBe(true);
    const cheap = await pub<ShopPieceList>("GET", `${SITE}/pieces?band=under_25k`);
    expect(cheap.json.items.every((p) => p.price!.amount < 2_500_000)).toBe(true);
    const sorted = await pub<ShopPieceList>("GET", `${SITE}/pieces?sort=price_desc`);
    const prices = sorted.json.items.map((p) => p.price!.amount);
    expect(prices).toEqual([...prices].sort((x, y) => y - x));
    const id = all.json.items.find((p) => p.purity === "k22")!.id;
    const d = await pub<ShopPieceDetail>("GET", `${SITE}/pieces/${id}`);
    expect(d.status, d.text).toBe(200);
    expect(d.json.can_buy).toBe(true);
    expect(d.json.breakdown!.lines.map((l) => l.key)).toContain("metal");
    expect(d.json.breakdown!.total.amount).toBe(d.json.price!.amount);
    expect(d.json.hallmark.huid).toMatch(/^[A-Z0-9]{6}$/);
    expect(d.json.similar.length).toBe(4);
    expect(d.json.similar.some((x) => x.id === id)).toBe(false);
    expect(JSON.stringify(d.json)).not.toMatch(/cost|margin|labour/i);
    expect((await pub("GET", `${SITE}/pieces/nope_123`)).status).toBe(404);
  });

  it("takes an order from checkout through the test payment to an issued, paid bill", async () => {
    const p = await freshPiece();
    const { quote, res } = await buy([p.id]);
    expect(quote.ok).toBe(true);
    expect(quote.total.amount).toBe(p.price!.amount);
    expect(quote.rows.map((r) => r.key)).toEqual(["pieces", "delivery", "gst", "total"]);
    expect(res.status, res.text).toBe(201);
    expect(res.json.number).toMatch(/^WEB\//);
    expect(res.json.payment.gateway).toBe("test");
    expect(res.json.order.status).toBe("pending_payment");
    expect(res.json.order.hold?.minutes_left).toBeGreaterThan(10);
    expect(await piece(p.id)).toMatchObject({ status: "reserved" });
    const pay = res.json.payment as { url: string; actions: { outcome: string; label: string }[] };
    expect(pay.actions.map((a) => a.label)).toEqual(["Pay (test)", "Payment fails (test)"]);
    const failed = await pub<ShopOrderStatus>("POST", pay.url, { outcome: "failed" });
    expect(failed.json).toMatchObject({ status: "pending_payment", payment: { state: "failed" } });
    const paid = await pub<ShopOrderStatus>("POST", pay.url, { outcome: "paid" });
    expect(paid.status, paid.text).toBe(200);
    expect(paid.json).toMatchObject({ status: "paid", payment: { state: "paid", test: true } });
    expect(paid.json.bill?.number).toMatch(/^INV\//);
    // Paying twice does nothing more.
    expect((await pub<ShopOrderStatus>("POST", pay.url, { outcome: "paid" })).json.status).toBe("paid");
    const list = await b.get<ShopOrderList>("/api/jewellery/shop/orders?status=paid");
    const row = list.json.items.find((o) => o.number === res.json.number)!;
    const detail = (await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${row.id}`)).json;
    expect(detail.bill).toMatchObject({ status: "paid", total: { amount: quote.total.amount }, paid: { amount: quote.total.amount } });
    const pays = await b.get<{ items: Rec<{ mode: string; reference: string; amount: number }>[] }>(`/api/r/payment?parent=${detail.bill!.id}`);
    expect(pays.json.items.map((x) => [x.data.mode, x.data.amount])).toEqual([["upi", quote.total.amount]]);
    expect(pays.json.items[0]!.data.reference).toMatch(/^test_pay_/);
    // The piece stays reserved for this order until it's delivered.
    expect(await piece(p.id)).toMatchObject({ status: "reserved", reserved_for: detail.customer.id });
    expect((await queue()).some((q) => q.title === `Pack and send: online order ${res.json.number} for Test Buyer`)).toBe(true);
    const msgs = (await db.prepare("SELECT m.body FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.phone = ? ORDER BY m.created_at").all(detail.phone)) as { body: string }[];
    expect(msgs.some((m) => m.body.includes(`Your order ${res.json.number}`) && m.body.includes("is paid"))).toBe(true);
    // The buyer's page by its token.
    const status = await pub<ShopOrderStatus>("GET", `${SITE}/orders/${res.json.token}`);
    expect(status.json.steps.filter((s) => s.done).map((s) => s.key)).toEqual(["placed", "paid"]);
    expect((await pub("GET", `${SITE}/orders/${res.json.token.slice(0, -2)}xx`)).status).toBe(404);
  });

  it("catches a price that changed between the quote and checkout, and quotes again", async () => {
    const p = await freshPiece((x) => x.category !== "silver");
    const q = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "500034" });
    const rates = { k24: 1_285_000, k22: 1_178_000, k18: 964_000, k14: 752_000, silver: 16_500, platinum: 415_000 };
    expect((await b.put("/api/jewellery/rates", { ...rates, k22: 1_181_000, k18: 966_000, platinum: 416_000, k14: 753_000 })).status).toBe(200);
    const res = await pub<ShopCheckoutProblem>("POST", `${SITE}/checkout`, { piece_ids: [p.id], delivery: "ship", pincode: "500034", name: "Asha Rao", phone: nextPhone(), address: "House 4, Jubilee Hills, Hyderabad", agree: true, expected_total: q.json.total.amount });
    expect(res.status, res.text).toBe(409);
    expect(res.json.code).toBe("price_changed");
    expect(res.json.quote.total.amount).toBeGreaterThan(q.json.total.amount);
    expect(await piece(p.id)).toMatchObject({ status: "in_stock" });
    const again = await pub<ShopCheckoutResponse>("POST", `${SITE}/checkout`, { piece_ids: [p.id], delivery: "ship", pincode: "500034", name: "Asha Rao", phone: nextPhone(), address: "House 4, Jubilee Hills, Hyderabad", agree: true, expected_total: res.json.quote.total.amount });
    expect(again.status, again.text).toBe(201);
    expect((await b.put("/api/jewellery/rates", rates)).status).toBe(200);
  });

  it("never lets two buyers hold the same piece", async () => {
    const p = await freshPiece();
    const first = await buy([p.id]);
    expect(first.res.status, first.res.text).toBe(201);
    // The quote already says it's being bought, and checkout won't hold it again.
    const q = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "500034" });
    expect(q.json.ok).toBe(false);
    expect(q.json.unavailable[0]!.reason).toMatch(/Someone is buying it/);
    const second = await pub<ShopCheckoutProblem>("POST", `${SITE}/checkout`, { piece_ids: [p.id], delivery: "ship", pincode: "500034", name: "Second Buyer", phone: nextPhone(), address: "Flat 2, Road No. 3, Banjara Hills, Hyderabad", agree: true, expected_total: first.quote.total.amount });
    expect(second.status, second.text).toBe(409);
    expect(second.json.code).toBe("unavailable");
    // Two at the same moment: one gets it.
    const r = await freshPiece();
    const quote = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [r.id], delivery: "ship", pincode: "500034" });
    const body = (phone: string) => ({ piece_ids: [r.id], delivery: "ship", pincode: "500034", name: "Race Buyer", phone, address: "Flat 9, Madhapur, Hyderabad", agree: true, expected_total: quote.json.total.amount });
    const [a, c] = await Promise.all([pub("POST", `${SITE}/checkout`, body(nextPhone())), pub("POST", `${SITE}/checkout`, body(nextPhone()))]);
    expect([a.status, c.status].sort()).toEqual([201, 409]);
    expect(((a.status === 409 ? a : c).json as unknown as ShopCheckoutProblem).code).toBe("unavailable");
  });

  it("puts the pieces back in stock when the hold runs out, and won't take a payment after", async () => {
    const p = await freshPiece();
    const { res } = await buy([p.id]);
    expect(res.status, res.text).toBe(201);
    const row = (await b.get<ShopOrderList>(`/api/jewellery/shop/orders?q=${encodeURIComponent(res.json.number)}`)).json.items[0]!;
    db.prepare("UPDATE records SET data = json_set(data, '$.hold_until', '2020-01-01T00:00') WHERE id = ?").run(row.id);
    const run = await b.post<{ result: Record<string, number> }>("/api/admin/jobs/run", { job: "shop_release_holds" });
    expect(run.json.result.shop_release_holds).toBe(1);
    expect(await piece(p.id)).toMatchObject({ status: "in_stock", reserved_for: "" });
    const detail = (await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${row.id}`)).json;
    expect(detail.status).toBe("cancelled");
    expect(detail.timeline.some((x) => x.action === "shop:expired")).toBe(true);
    const late = await pub("POST", (res.json.payment as { url: string }).url, { outcome: "paid" });
    expect(late.status).toBe(409);
    used.delete(p.id);
  });

  it("needs the buyer's PAN on an order above ₹2 lakh, and says to call or visit without one", async () => {
    const haram = await t.one<{ name: string }>("piece", "Temple Lakshmi haram");
    expect((await b.patch(`/api/r/piece/${haram.id}`, { on_shop: true })).status).toBe(200);
    const q = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [haram.id], delivery: "ship", pincode: "500034" });
    expect(q.json.total.amount).toBeGreaterThan(20_000_000);
    expect(q.json.pan.needed).toBe(true);
    const base = { piece_ids: [haram.id], delivery: "ship", pincode: "500034", name: "Lalitha Reddy", phone: nextPhone(), address: "Villa 12, Gachibowli, Hyderabad", agree: true, expected_total: q.json.total.amount };
    const none = await pub<{ error: string; field: string }>("POST", `${SITE}/checkout`, base);
    expect(none.status).toBe(400);
    expect(none.json.field).toBe("pan");
    expect(none.json.error).toMatch(/call or visit/);
    expect(none.json.error).toMatch(/Form 60/);
    const wrong = await pub<{ field: string }>("POST", `${SITE}/checkout`, { ...base, pan: "ABCD1234" });
    expect([wrong.status, wrong.json.field]).toEqual([400, "pan"]);
    expect(await piece(haram.id)).toMatchObject({ status: "in_stock" });
    const ok = await pub<ShopCheckoutResponse>("POST", `${SITE}/checkout`, { ...base, pan: "aqzpr7712k" });
    expect(ok.status, ok.text).toBe(201);
    const paid = await pub<ShopOrderStatus>("POST", (ok.json.payment as { url: string }).url, { outcome: "paid" });
    expect(paid.json.status).toBe("paid");
    expect(paid.json.bill?.number).toMatch(/^INV\//);
    const cust = await t.one<{ pan: string }>("customer", "Lalitha Reddy");
    expect(cust.data.pan).toBe("AQZPR7712K");
  });

  it("lets Sales pack and ship, Accounts only look, and keeps Craftsmen out", async () => {
    const list = await b.get<ShopOrderList>("/api/jewellery/shop/orders?status=paid");
    const id = list.json.items.find((o) => o.delivery === "ship")!.id;
    await b.as("craftsman");
    expect((await b.get("/api/jewellery/shop/orders")).status).toBe(403);
    expect((await b.get(`/api/jewellery/shop/orders/${id}`)).status).toBe(403);
    expect((await b.post(`/api/jewellery/shop/orders/${id}/pack`, {})).status).toBe(403);
    await b.as("accounts");
    expect((await b.get("/api/jewellery/shop/orders")).status).toBe(200);
    expect((await b.get("/api/jewellery/shop/returns")).status).toBe(200);
    expect((await b.post(`/api/jewellery/shop/orders/${id}/ship`, { courier: "Blue Dart", awb: "BD123456789" })).status).toBe(403);
    await b.as("sales");
    const packed = await b.post<ShopActionResult>(`/api/jewellery/shop/orders/${id}/pack`, {});
    expect(packed.status, packed.text).toBe(200);
    expect(packed.json.order.status).toBe("packed");
    expect((await b.post(`/api/jewellery/shop/orders/${id}/delivered`, {})).status).toBe(409);
    expect((await b.post(`/api/jewellery/shop/orders/${id}/ship`, { courier: "Blue Dart", awb: "no" })).status).toBe(400);
    const shipped = await b.post<ShopActionResult>(`/api/jewellery/shop/orders/${id}/ship`, { courier: "Blue Dart", awb: "BD123456789", tracking_url: "https://www.bluedart.com/tracking" });
    expect(shipped.status, shipped.text).toBe(200);
    expect(shipped.json.order).toMatchObject({ status: "shipped", tracking: { courier: "Blue Dart", awb: "BD123456789" } });
    expect(shipped.json.told).toBe(1);
    expect(shipped.json.order.actions.map((a) => a.label)).toEqual(["Mark as delivered"]);
    // Generic writes can't move an order along.
    expect((await b.patch(`/api/r/shoporder/${id}`, { status: "delivered" })).status).toBe(409);
    const delivered = await b.post<ShopActionResult>(`/api/jewellery/shop/orders/${id}/delivered`, {});
    expect(delivered.json.order.status).toBe("delivered");
    for (const l of delivered.json.order.lines) expect(await piece(l.piece_id)).toMatchObject({ status: "sold" });
    await b.as("owner");
  });

  it("handles returns within the window: asked on their page, approved, received back, refunded", async () => {
    // A fresh order, delivered today.
    const p = await freshPiece();
    const phone = nextPhone();
    const { res } = await buy([p.id], { phone, name: "Return Tester" });
    await pub("POST", (res.json.payment as { url: string }).url, { outcome: "paid" });
    const id = (await b.get<ShopOrderList>(`/api/jewellery/shop/orders?q=${encodeURIComponent(res.json.number)}`)).json.items[0]!.id;
    for (const step of ["pack", "ship", "delivered"]) expect((await b.post(`/api/jewellery/shop/orders/${id}/${step}`, step === "ship" ? { courier: "Delhivery", awb: "DLV99887766" } : {})).status).toBe(200);
    const link = await pub<{ link: string }>("POST", "/api/public/me/link", { phone });
    const token = link.json.link.split("/p/me/")[1]!;
    const mine = await pub<ShopMeOrders>("GET", `/api/public/me/${token}/jewellery/shop/orders`);
    expect(mine.status, mine.text).toBe(200);
    const o = mine.json.orders.find((x) => x.number === res.json.number)!;
    expect(o.can).toMatchObject({ return: true, exchange: true });
    expect(o.tracking?.awb).toBe("DLV99887766");
    const asked = await pub<ShopReturnResponse>("POST", `/api/public/me/${token}/jewellery/shop/returns`, { order_id: o.id, kind: "return", reason: "size", note: "Too small for me." });
    expect(asked.status, asked.text).toBe(201);
    expect(asked.json.request.status).toBe("requested");
    expect((await pub("POST", `/api/public/me/${token}/jewellery/shop/returns`, { order_id: o.id, kind: "exchange", reason: "size" })).status).toBe(409);
    // Someone else's order isn't theirs to return.
    const other = (await b.get<ShopOrderList>("/api/jewellery/shop/orders?status=delivered")).json.items.find((x) => x.id !== o.id)!;
    expect((await pub("POST", `/api/public/me/${token}/jewellery/shop/returns`, { order_id: other.id, kind: "return", reason: "size" })).status).toBe(404);
    const rid = asked.json.request.id;
    expect((await b.post(`/api/jewellery/shop/returns/${rid}/received`, {})).status).toBe(409);
    expect((await b.post<ShopReturnActionResult>(`/api/jewellery/shop/returns/${rid}/approve`, { note: "We'll collect it on Thursday." })).json.request.status).toBe("approved");
    const back = await b.post<ShopReturnActionResult>(`/api/jewellery/shop/returns/${rid}/received`, {});
    expect(back.json.request.status).toBe("received");
    expect(await piece(p.id)).toMatchObject({ status: "in_stock", reserved_for: "" });
    const left = back.json.request.refundable.amount;
    expect((await b.post(`/api/jewellery/shop/returns/${rid}/refund`, { amount: left + 1, reference: "RFND123" })).status).toBe(400);
    const refunded = await b.post<ShopReturnActionResult>(`/api/jewellery/shop/returns/${rid}/refund`, { amount: left, reference: "RFND123" });
    expect(refunded.status, refunded.text).toBe(200);
    expect(refunded.json.request.status).toBe("refunded");
    expect(refunded.json.note).toMatch(/credit note/);
    expect((await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${id}`)).json.status).toBe("refunded");
    // Kavya's order was delivered three weeks ago: the window has ended.
    const kavya = await pub<{ link: string }>("POST", "/api/public/me/link", { phone: "9000070002" });
    const kt = kavya.json.link.split("/p/me/")[1]!;
    const kOrders = await pub<ShopMeOrders>("GET", `/api/public/me/${kt}/jewellery/shop/orders`);
    const kOrder = kOrders.json.orders.find((x) => x.status === "delivered")!;
    expect(kOrder.can.return).toBe(false);
    const late = await pub<{ error: string }>("POST", `/api/public/me/${kt}/jewellery/shop/returns`, { order_id: kOrder.id, kind: "return", reason: "size" });
    expect(late.status).toBe(409);
    expect(late.json.error).toMatch(/window for this order ended/);
    // No returns at all once the window is 0 days.
    const s = (await b.get<{ jewellery_shop: Data }>("/api/admin/settings")).json.jewellery_shop;
    expect((await b.put("/api/admin/settings/jewellery_shop", { ...s, return_days: 0, exchange_days: 0 })).status).toBe(200);
    const none = await pub<{ error: string }>("POST", `/api/public/me/${kt}/jewellery/shop/returns`, { order_id: kOrder.id, kind: "return", reason: "size" });
    expect(none.json.error).toMatch(/can't be returned/);
    expect((await b.put("/api/admin/settings/jewellery_shop", s)).status).toBe(200);
  });

  it("checks the shop's settings", async () => {
    const s = (await b.get<{ jewellery_shop: Data }>("/api/admin/settings")).json.jewellery_shop;
    expect(s).toMatchObject({ selling: true, hold_minutes: 15, return_days: 7, delivery_charge: 0 });
    expect((await b.put("/api/admin/settings/jewellery_shop", { ...s, hold_minutes: 2 })).status).toBe(400);
    expect((await b.put("/api/admin/settings/jewellery_shop", { ...s, delivery_area: "pins", delivery_pins: [] })).status).toBe(400);
    expect((await b.put("/api/admin/settings/jewellery_shop", { ...s, grievance: { name: "A", email: "nope", phone: "" } })).status).toBe(400);
    expect((await b.put("/api/admin/settings/jewellery_shop", { ...s, delivery_area: "pins", delivery_pins: "500, 501", delivery_charge: 50_000, free_delivery_above: 5_000_000 })).status).toBe(200);
    const p = await freshPiece((x) => (x.price?.amount ?? 0) < 5_000_000);
    const far = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "110001" });
    expect(far.json.ok).toBe(false);
    expect(far.json.delivery.text).toMatch(/don't deliver to 110001/);
    const near = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "500034" });
    expect(near.json.shipping.amount).toBe(50_000);
    expect(near.json.total.amount).toBe(p.price!.amount + 50_000 + Math.round(50_000 * 0.03));
    // Selling off: the pieces still show, but nothing can be bought.
    expect((await b.put("/api/admin/settings/jewellery_shop", { ...s, selling: false })).status).toBe(200);
    expect((await pub<ShopInfo>("GET", SITE)).json).toMatchObject({ on: true, selling: false });
    expect((await pub("GET", `${SITE}/pieces`)).status).toBe(200);
    expect((await buy([p.id])).res.status).toBe(403);
    expect((await b.put("/api/admin/settings/jewellery_shop", s)).status).toBe(200);
    used.delete(p.id);
  });

  it("switched off, the website says there's no shop, and its routes are closed", async () => {
    const modules = productOf("jewellery").modules.map((m) => m.id).filter((m) => m !== "shop");
    expect((await b.put("/api/admin/settings/modules", { on: modules })).status).toBe(200);
    const info = await pub<ShopInfo>("GET", SITE);
    expect(info.status).toBe(200);
    expect(info.json.on).toBe(false);
    expect(info.json.message).toMatch(/no online shop/);
    expect((await pub("GET", `${SITE}/pieces`)).status).toBe(404);
    expect((await pub("POST", `${SITE}/quote`, { piece_ids: ["x_123"], delivery: "ship" })).status).toBe(404);
    expect((await pub("POST", `${SITE}/checkout`, {})).status).toBe(404);
    expect((await b.get("/api/jewellery/shop/orders")).status).toBe(403);
    const kavya = await pub<{ link: string }>("POST", "/api/public/me/link", { phone: "9000070002" });
    expect((await pub("GET", `/api/public/me/${kavya.json.link.split("/p/me/")[1]}/jewellery/shop/orders`)).status).toBe(404);
    // The rest of the studio carries on.
    expect((await b.get("/api/jewellery/today")).status).toBe(200);
    expect((await pub("GET", "/api/public/site")).status).toBe(200);
    expect((await b.put("/api/admin/settings/modules", { on: productOf("jewellery").modules.map((m) => m.id) })).status).toBe(200);
    expect((await pub<ShopInfo>("GET", SITE)).json.on).toBe(true);
  });
});

describe("Razorpay", () => {
  it("checks the checkout signature: HMAC-SHA256 of order_id|payment_id with the key secret", async () => {
    // A vector worked out here with Node's own HMAC, independent of the Worker's Web Crypto code.
    const secret = "rzp_test_secret_0123456789";
    const sig = createHmac("sha256", secret).update("order_IluGWxBm9U8zJ8|pay_IluGvbmFqd8Ra2").digest("hex");
    expect(await checkoutSignatureOk(secret, "order_IluGWxBm9U8zJ8", "pay_IluGvbmFqd8Ra2", sig)).toBe(true);
    expect(await checkoutSignatureOk(secret, "order_IluGWxBm9U8zJ8", "pay_IluGvbmFqd8Ra3", sig)).toBe(false);
    expect(await checkoutSignatureOk("another-secret", "order_IluGWxBm9U8zJ8", "pay_IluGvbmFqd8Ra2", sig)).toBe(false);
    expect(await checkoutSignatureOk(secret, "order_IluGWxBm9U8zJ8", "pay_IluGvbmFqd8Ra2", sig.toUpperCase())).toBe(true);
    expect(await checkoutSignatureOk(secret, "order_IluGWxBm9U8zJ8", "pay_IluGvbmFqd8Ra2", "nothex")).toBe(false);
    const body = '{"event":"payment.captured"}';
    expect(await webhookSignatureOk("whsec", body, createHmac("sha256", "whsec").update(body).digest("hex"))).toBe(true);
    expect(await webhookSignatureOk("whsec", `${body} `, createHmac("sha256", "whsec").update(body).digest("hex"))).toBe(false);
    expect(await webhookSignatureOk(undefined, body, createHmac("sha256", "whsec").update(body).digest("hex"))).toBe(false);
  });

  const { env } = makeEnv("jewellery", { RAZORPAY_KEY_ID: "rzp_test_key", RAZORPAY_KEY_SECRET: "rzp_secret_for_tests", RAZORPAY_WEBHOOK_SECRET: "webhook_secret_for_tests" });
  const b = browser(env);
  const pub = <T = Data>(method: string, path: string, json?: unknown, headers: Record<string, string> = {}) => b.call<T>(method, path, json, { ...ip(), ...headers });
  const calls: { url: string; method: string; body: string; auth: string }[] = [];
  let captured: { id: string; order_id: string; amount: number } | null = null;
  let made = 0;
  const worker = async () => (await import("../worker/index.ts")).default;
  const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
  const send = async (raw: string, sig = createHmac("sha256", "webhook_secret_for_tests").update(raw).digest("hex")) => (await worker()).fetch!(new Request("http://localhost/api/public/jewellery/shop/razorpay/webhook", { method: "POST", headers: { "content-type": "application/json", "x-razorpay-signature": sig }, body: raw }) as never, env, ctx);
  const real = globalThis.fetch;
  beforeAll(async () => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (!url.startsWith("https://api.razorpay.com/")) return real(input, init);
      const body = typeof init?.body === "string" ? init.body : "";
      calls.push({ url, method: init?.method ?? "GET", body, auth: new Headers(init?.headers).get("authorization") ?? "" });
      if (url.endsWith("/v1/orders")) {
        const j = JSON.parse(body) as { amount: number; receipt: string };
        return Response.json({ id: `order_TestShop000${++made}`, entity: "order", amount: j.amount, currency: "INR", receipt: j.receipt, status: "created" });
      }
      const m = /\/v1\/payments\/(pay_\w+)$/.exec(url);
      if (m && captured) return Response.json({ id: m[1], entity: "payment", order_id: captured.order_id, amount: captured.amount, currency: "INR", status: "captured", method: "card" });
      return Response.json({ error: { description: "not stubbed" } }, { status: 400 });
    });
    await b.get("/api/boot");
    await b.as("owner");
  });
  afterAll(() => vi.unstubAllGlobals());

  it("makes a Razorpay order at checkout, confirms the checkout's signature, and takes the webhook once", async () => {
    const list = await pub<ShopPieceList>("GET", `${SITE}/pieces?sort=price_asc`);
    const p = list.json.items[0]!;
    const q = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "pickup" });
    expect(q.json.ok, q.text).toBe(true);
    const res = await pub<ShopCheckoutResponse>("POST", `${SITE}/checkout`, { piece_ids: [p.id], delivery: "pickup", name: "Card Buyer", phone: "9848011111", agree: true, expected_total: q.json.total.amount });
    expect(res.status, res.text).toBe(201);
    const pay = res.json.payment;
    expect(pay).toMatchObject({ gateway: "razorpay", key_id: "rzp_test_key", order_id: "order_TestShop0001", amount: q.json.total.amount, currency: "INR" });
    expect(JSON.stringify(res.json)).not.toContain("rzp_secret_for_tests");
    const made = calls.find((c) => c.url.endsWith("/v1/orders"))!;
    expect(JSON.parse(made.body)).toMatchObject({ amount: q.json.total.amount, currency: "INR", receipt: res.json.number });
    expect(made.auth).toBe(`Basic ${Buffer.from("rzp_test_key:rzp_secret_for_tests").toString("base64")}`);
    // With keys set, the test step isn't there.
    expect((await pub("POST", `${SITE}/orders/${res.json.token}/test-pay`, { outcome: "paid" })).status).toBe(404);
    // A forged signature is refused.
    const verify = (pay as { verify_url: string }).verify_url;
    expect((await pub("POST", verify, { razorpay_order_id: "order_TestShop0001", razorpay_payment_id: "pay_Forged00001", razorpay_signature: "0".repeat(64) })).status).toBe(400);
    // The webhook: signed over the raw body.
    captured = { id: "pay_TestShop0001", order_id: "order_TestShop0001", amount: q.json.total.amount };
    const event = JSON.stringify({ entity: "event", event: "payment.captured", contains: ["payment"], payload: { payment: { entity: { id: "pay_TestShop0001", entity: "payment", amount: q.json.total.amount, currency: "INR", status: "captured", order_id: "order_TestShop0001", method: "upi" } } } });
    // The browser helper sends JSON it encodes itself; the webhook needs the exact raw body, so it calls the Worker directly.
    const good = createHmac("sha256", "webhook_secret_for_tests").update(event).digest("hex");
    expect((await send(event, createHmac("sha256", "wrong").update(event).digest("hex"))).status).toBe(400);
    const first = await send(event, good);
    expect(await first.json()).toMatchObject({ ok: true, outcome: "paid" });
    const again = await send(event, good);
    expect(await again.json()).toMatchObject({ ok: true, outcome: "already" });
    // The checkout's own handler arriving after the webhook changes nothing.
    const sig = createHmac("sha256", "rzp_secret_for_tests").update("order_TestShop0001|pay_TestShop0001").digest("hex");
    const status = await pub<ShopOrderStatus>("POST", verify, { razorpay_order_id: "order_TestShop0001", razorpay_payment_id: "pay_TestShop0001", razorpay_signature: sig });
    expect(status.status, status.text).toBe(200);
    expect(status.json).toMatchObject({ status: "paid", payment: { state: "paid", gateway: "razorpay", test: false } });
    const rows = (await b.get<ShopOrderList>(`/api/jewellery/shop/orders?q=${encodeURIComponent(res.json.number)}`)).json.items;
    const detail = (await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${rows[0]!.id}`)).json;
    expect(detail.payment).toMatchObject({ payment_ref: "pay_TestShop0001", order_ref: "order_TestShop0001", method: "UPI" });
    const bills = await b.get<{ items: Rec<{ status: string }>[] }>(`/api/r/invoice?ref=${rows[0]!.id}`);
    expect(bills.json.items.length).toBe(1);
    const pays = await b.get<{ items: Rec<{ mode: string; reference: string }>[] }>(`/api/r/payment?parent=${bills.json.items[0]!.id}`);
    expect(pays.json.items.map((x) => [x.data.mode, x.data.reference])).toEqual([["upi", "pay_TestShop0001"]]);
    // A different payment for the same order is queued for a refund, not billed again.
    const twice = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_TestShop0002", amount: q.json.total.amount, currency: "INR", order_id: "order_TestShop0001", method: "card" } } } });
    const dup = await send(twice, createHmac("sha256", "webhook_secret_for_tests").update(twice).digest("hex"));
    expect(await dup.json()).toMatchObject({ outcome: "duplicate" });
    expect((await b.get<{ items: Rec<unknown>[] }>(`/api/r/invoice?ref=${rows[0]!.id}`)).json.items.length).toBe(1);
  });

  it("queues a refund, not a bill, when a payment arrives after the team cancelled the order", async () => {
    const list = await pub<ShopPieceList>("GET", `${SITE}/pieces?sort=price_asc`);
    const p = list.json.items.find((x) => x.available)!;
    const q = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "pickup" });
    const res = await pub<ShopCheckoutResponse>("POST", `${SITE}/checkout`, { piece_ids: [p.id], delivery: "pickup", name: "Late Payer", phone: "9848022222", agree: true, expected_total: q.json.total.amount });
    expect(res.status, res.text).toBe(201);
    const orderRef = (res.json.payment as { order_id: string }).order_id;
    const id = (await b.get<ShopOrderList>(`/api/jewellery/shop/orders?q=${encodeURIComponent(res.json.number)}`)).json.items[0]!.id;
    expect((await b.post(`/api/jewellery/shop/orders/${id}/cancel`, { reason: "The customer called to cancel" })).status).toBe(200);
    const event = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_LatePayer01", amount: q.json.total.amount, currency: "INR", order_id: orderRef, method: "upi" } } } });
    expect(await (await send(event)).json()).toMatchObject({ outcome: "late" });
    const d = (await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${id}`)).json;
    expect(d).toMatchObject({ status: "cancelled", bill: null, payment: { state: "paid" } });
    expect(d.actions.map((a) => a.key)).toEqual(["refund"]);
    expect(d.attention).toMatch(/Send the refund/);
    const items = (await b.get<{ items: QueueItem[] }>("/api/queue")).json.items;
    expect(items.some((i) => i.urgent && i.title.startsWith("Refund Late Payer"))).toBe(true);
    const refunded = await b.post<ShopActionResult>(`/api/jewellery/shop/orders/${id}/refund`, { reference: "rfnd_LatePayer01" });
    expect(refunded.json.order.status).toBe("refunded");
  });
});
