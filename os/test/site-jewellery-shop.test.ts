// Jewellery OS's online shop on the website: what the shop's screens rely
// on from the API (the shop's details and filters, a piece's page with its
// price line by line, the quote the bag shows, checkout's 409 with the new
// quote, the test payment to the order's page, the hold and "Pay now", the
// customer's page with their online orders and the return form, and the
// module switched off), plus the website's own pure helpers (the bag kept
// in localStorage, the shop's address, the PAN check, the hold's countdown
// and the try-on's placement).
import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import { productOf } from "../shared/products.ts";
import type { ShopCheckoutProblem, ShopCheckoutResponse, ShopInfo, ShopMeOrders, ShopOrderStatus, ShopPayAgainResponse, ShopPieceDetail, ShopPieceList, ShopQuote } from "../shared/products/jewellery/shop.ts";
import { addToBag, bagKey, BAG_MAX, EMPTY_BAG, fitInside, holdLeft, isMobile, panProblem, piecesQuery, pinch, placementKey, queryFrom, quoteBody, readBag, removeFromBag, START_PLACEMENT, tidy, withParams } from "../src/pages/jewellery/site/shop/logic.ts";

let ipSeq = 0;
const ip = () => ({ "cf-connecting-ip": `198.51.100.${(++ipSeq % 240) + 1}`, "x-test": `site-shop-${ipSeq}` });
const SITE = "/api/public/site/jewellery/shop";
const COSTS = /cost|margin|wage|karigar|craftsman_rate|labour_rate/i;
const keysIn = (v: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) v.forEach((x) => keysIn(x, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (out.add(k), keysIn(x, out));
  return out;
};

describe("the shop website's helpers", () => {
  it("reads a bag back safely: bad ids dropped, no repeats, ten at most, ids only", () => {
    expect(readBag(null)).toEqual(EMPTY_BAG);
    expect(readBag("not json")).toEqual(EMPTY_BAG);
    const many = Array.from({ length: 14 }, (_, i) => `pie_${i}aaa`);
    const b = readBag(JSON.stringify({ ids: ["pie_abc", "pie_abc", "<script>", 4, ...many], delivery: "pickup", pincode: "50-0034x", branch: "bra_1", price: 1 }));
    expect(b.ids.length).toBe(BAG_MAX);
    expect(b.ids[0]).toBe("pie_abc");
    expect(b.ids).not.toContain("<script>");
    expect(b).toEqual({ ids: b.ids, delivery: "pickup", pincode: "500034", branch: "bra_1" });
    expect(bagKey(" Kanak.example ")).toBe("shop-bag:kanak.example");
  });
  it("adds once, refuses an eleventh piece, removes", () => {
    let b = addToBag(EMPTY_BAG, "pie_one").bag;
    expect(addToBag(b, "pie_one").bag.ids).toEqual(["pie_one"]);
    for (let i = 0; i < 9; i++) b = addToBag(b, `pie_${i}xx`).bag;
    expect(b.ids.length).toBe(10);
    expect(addToBag(b, "pie_more").full).toBe(true);
    expect(removeFromBag(b, "pie_one").ids).not.toContain("pie_one");
    expect(quoteBody({ ...b, delivery: "ship", pincode: "500034" })).toMatchObject({ delivery: "ship", pincode: "500034" });
    expect(quoteBody({ ...b, delivery: "pickup", branch: "" })).not.toHaveProperty("pincode");
  });
  it("keeps the filters in the address and sends only real ones to the API", () => {
    const q = queryFrom(new URLSearchParams("clean&category=ring&band=above_2l&sort=price_asc&q=light%20chain&page=2&purity=bad%20value&occasion=<x>"));
    expect(q).toMatchObject({ category: "ring", band: "above_2l", sort: "price_asc", q: "light chain", page: 2, purity: undefined, occasion: undefined });
    expect(queryFrom(new URLSearchParams("band=cheap&sort=random")).band).toBeUndefined();
    expect(piecesQuery(q)).toBe("?category=ring&band=above_2l&sort=price_asc&q=light+chain&page=2");
    expect(piecesQuery({})).toBe("");
    expect(withParams("/site/shop?clean", { piece: "pie_1" })).toBe("/site/shop?clean&piece=pie_1");
    expect(withParams("/site/shop", { piece: undefined })).toBe("/site/shop");
  });
  it("checks the PAN and the mobile before checkout", () => {
    expect(panProblem("", false)).toBeNull();
    expect(panProblem("", true)).toMatch(/needed by law/);
    expect(panProblem("ABCDE1234", true)).toMatch(/five letters/);
    expect(panProblem("abcde1234f", true)).toBeNull();
    expect(isMobile("+91 98765 43210")).toBe(true);
    expect(isMobile("09876543210")).toBe(true);
    expect(isMobile("12345")).toBe(false);
    expect(isMobile("5876543210")).toBe(false);
  });
  it("counts a hold down, and stops at the end", () => {
    expect(holdLeft(14 * 60_000 + 5_000)).toEqual({ text: "14 min 05 s", minutes: 14 });
    expect(holdLeft(42_000)?.text).toBe("42 s");
    expect(holdLeft(0)).toBeNull();
    expect(holdLeft(-5)).toBeNull();
  });
  it("places the try-on piece: keys move, resize and turn it within bounds; two fingers pinch", () => {
    expect(placementKey(START_PLACEMENT, "ArrowRight")!.x).toBeCloseTo(0.51);
    expect(placementKey(START_PLACEMENT, "ArrowUp", true)!.y).toBeCloseTo(0.4);
    expect(placementKey(START_PLACEMENT, "+")!.size).toBeGreaterThan(START_PLACEMENT.size);
    expect(placementKey(START_PLACEMENT, "-")!.size).toBeLessThan(START_PLACEMENT.size);
    expect(placementKey(START_PLACEMENT, "]")!.angle).toBe(3);
    expect(placementKey(START_PLACEMENT, "a")).toBeNull();
    expect(tidy({ x: 2, y: -1, size: 9, angle: 190 })).toEqual({ x: 1, y: 0, size: 1.5, angle: -170 });
    const p = pinch(START_PLACEMENT, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 200 });
    expect(p.size).toBeCloseTo(0.6);
    expect(p.angle).toBeCloseTo(90);
    expect(fitInside(400, 200, 200, 200)).toEqual({ x: 0, y: 50, w: 200, h: 100 });
  });
});

describe("the shop website's API", () => {
  const { env } = makeEnv("jewellery");
  const b = browser(env);
  const pub = <T = Record<string, unknown>>(method: string, path: string, json?: unknown) => b.call<T>(method, path, json, ip());
  let info: ShopInfo;
  let list: ShopPieceList;
  const used = new Set<string>();
  const fresh = (max = 20_000_000) => {
    const p = list.items.find((x) => x.available && x.price && x.price.amount < max && !used.has(x.id));
    if (!p) throw new Error("no piece left");
    used.add(p.id);
    return p;
  };
  let phone = 40;
  const order = async (ids: string[], extra: Record<string, unknown> = {}) => {
    const quote = (await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: ids, delivery: "ship", pincode: "500034" })).json;
    const r = await pub<ShopCheckoutResponse>("POST", `${SITE}/checkout`, { piece_ids: ids, delivery: "ship", pincode: "500034", name: "Asha Rao", phone: `98490${String(++phone).padStart(5, "0")}`, address: "Flat 4B, Road No. 12, Banjara Hills, Hyderabad", agree: true, expected_total: quote.total.amount, ...extra });
    return { quote, r };
  };

  beforeAll(async () => {
    info = (await pub<ShopInfo>("GET", SITE)).json;
    list = (await pub<ShopPieceList>("GET", `${SITE}/pieces?sort=price_asc`)).json;
  });

  it("gives the shop's screen what it shows: on, selling, priced, filters with counts, delivery, collection and the seller", () => {
    expect(info).toMatchObject({ on: true, selling: true, priced: true, message: "" });
    expect(info.rates_note).toMatch(/today's rates/);
    expect(info.count).toBeGreaterThan(0);
    for (const k of ["categories", "purities", "occasions", "bands"] as const) expect(info[k].every((o) => o.count > 0 && o.label)).toBe(true);
    expect(info.categories.reduce((n, c) => n + c.count, 0)).toBe(info.count);
    expect(info.sorts.map((s) => s.value)).toContain("featured");
    expect(info.pickup.stores.length).toBeGreaterThan(0);
    expect(info.seller.name).toBeTruthy();
    expect(info.grievance.text).toBeTruthy();
    expect(info.payment).toMatchObject({ gateway: "test", test: true });
    expect(info.hold_minutes).toBeGreaterThanOrEqual(5);
  });

  it("lists pieces with exact prices and nothing of costs, and narrows them by the filters the screen sends", async () => {
    expect(list.items.length).toBeGreaterThan(0);
    for (const p of list.items) expect(p.price_label).toBe(p.price!.label);
    expect([...keysIn(list)].filter((k) => COSTS.test(k))).toEqual([]);
    const cat = info.categories[0]!;
    const one = (await pub<ShopPieceList>("GET", `${SITE}/pieces${piecesQuery({ category: cat.value })}`)).json;
    expect(one.items.every((p) => p.category === cat.value)).toBe(true);
    const prices = list.items.map((p) => p.price!.amount);
    expect(prices).toEqual([...prices].sort((a, c) => a - c));
  });

  it("opens a piece's page: the price line by line adds up to the price, with weights, hallmark, delivery and returns, and four like it", async () => {
    const p = list.items[0]!;
    const d = (await pub<ShopPieceDetail>("GET", `${SITE}/pieces/${p.id}`)).json;
    expect(d.price!.amount).toBe(p.price!.amount);
    expect(d.breakdown!.total.amount).toBe(d.price!.amount);
    const sum = d.breakdown!.lines.reduce((n, l) => n + l.amount.amount, 0) + d.breakdown!.gst.reduce((n, g) => n + g.amount.amount, 0);
    expect(Math.abs(sum - d.breakdown!.total.amount)).toBeLessThanOrEqual(2);
    expect(d.net_label).toBeTruthy();
    expect(d.hallmark.text).toBeTruthy();
    expect(d.delivery_line).toBeTruthy();
    expect(d.return_line).toBe(info.returns.text);
    expect(d.similar.length).toBeLessThanOrEqual(4);
    expect(d.can_buy).toBe(true);
    expect([...keysIn(d)].filter((k) => COSTS.test(k))).toEqual([]);
    expect((await pub("GET", `${SITE}/pieces/pie_nothere123`)).status).toBe(404);
  });

  it("quotes the bag the way the bag shows it: rows in order, delivery checked by PIN, collection from a store", async () => {
    const p = list.items.find((x) => x.available)!;
    const ship = (await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "500034" })).json;
    expect(ship.ok).toBe(true);
    expect(ship.rows.map((r) => r.key)).toEqual(["pieces", "delivery", "gst", "total"]);
    expect(ship.rows[3]!.amount.amount).toBe(ship.total.amount);
    expect(ship.lines[0]!.price.amount).toBe(p.price!.amount);
    const noPin = (await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "" })).json;
    expect(noPin.ok).toBe(false);
    expect(noPin.delivery.ok).toBe(false);
    expect(noPin.problems).toContain(noPin.delivery.text);
    const pickup = (await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "pickup", branch_id: info.pickup.stores[0]!.id })).json;
    expect(pickup.ok).toBe(true);
    expect(pickup.store?.id).toBe(info.pickup.stores[0]!.id);
    expect(pickup.shipping.amount).toBe(0);
  });

  it("asks for the PAN above ₹2 lakh, and checkout refuses without it", async () => {
    const dear = list.items.find((x) => x.available && x.price!.amount > 20_000_000 && !used.has(x.id))!;
    used.add(dear.id);
    const q = (await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [dear.id], delivery: "ship", pincode: "500034" })).json;
    expect(q.pan.needed).toBe(true);
    expect(q.pan.text).toMatch(/PAN/);
    const { r } = await order([dear.id]);
    expect(r.status).toBe(400);
  });

  it("answers a stale total with a 409 and the new quote, as checkout shows it", async () => {
    const p = fresh();
    const quote = (await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "500034" })).json;
    const r = await pub<ShopCheckoutProblem>("POST", `${SITE}/checkout`, { piece_ids: [p.id], delivery: "ship", pincode: "500034", name: "Asha Rao", phone: "9849099999", address: "Flat 4B, Road No. 12, Banjara Hills, Hyderabad", agree: true, expected_total: quote.total.amount + 100 });
    expect(r.status).toBe(409);
    expect(r.json.code).toBe("price_changed");
    expect(r.json.quote.total.amount).toBe(quote.total.amount);
    used.delete(p.id);
  });

  it("places an order, takes the test payment and opens the order's page with its steps and bill; a piece someone holds is unavailable", async () => {
    const p = fresh();
    const { r } = await order([p.id]);
    expect(r.status, r.text).toBe(201);
    expect(r.json.payment.gateway).toBe("test");
    const start = r.json.payment as Extract<ShopCheckoutResponse["payment"], { gateway: "test" }>;
    expect(start.actions.map((a) => a.outcome)).toEqual(["paid", "failed"]);
    // Held: someone else's bag now says why.
    const other = (await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "500034" })).json;
    expect(other.ok).toBe(false);
    expect(other.unavailable[0]?.piece_id).toBe(p.id);
    // While it waits: the hold and "Pay now".
    const waiting = (await pub<ShopOrderStatus>("GET", `${SITE}/orders/${r.json.token}`)).json;
    expect(waiting.status).toBe("pending_payment");
    expect(waiting.hold?.minutes_left).toBeGreaterThan(0);
    const again = await pub<ShopPayAgainResponse>("POST", `${SITE}/orders/${r.json.token}/pay`, {});
    expect(again.status).toBe(200);
    expect(again.json.payment.gateway).toBe("test");
    // A failed test payment keeps the order waiting; then it's paid.
    expect((await pub<ShopOrderStatus>("POST", `${SITE}/orders/${r.json.token}/test-pay`, { outcome: "failed" })).json.status).toBe("pending_payment");
    const paid = (await pub<ShopOrderStatus>("POST", `${SITE}/orders/${r.json.token}/test-pay`, { outcome: "paid" })).json;
    expect(paid.status).toBe("paid");
    expect(paid.hold).toBeNull();
    expect(paid.steps.map((s) => s.key).slice(0, 2)).toEqual(["placed", "paid"]);
    expect(paid.steps.filter((s) => s.done).length).toBe(2);
    expect(paid.bill?.number).toBeTruthy();
    expect(paid.payment.test).toBe(true);
    expect(paid.lines[0]!.piece_id).toBe(p.id);
    expect((await pub("GET", `${SITE}/orders/not-a-token`)).status).toBeGreaterThanOrEqual(400);
  });

  it("shows a customer their online orders, with what they can still ask for, and takes a return with the form's fields", async () => {
    // Ishita Bose's order was delivered three days ago and already has a request open.
    const link = await pub<{ link: string }>("POST", "/api/public/me/link", { phone: "9000077202" });
    const token = link.json.link.split("/p/me/")[1]!;
    const page = (await pub<ShopMeOrders>("GET", `/api/public/me/${token}/jewellery/shop/orders`)).json;
    expect(page.on).toBe(true);
    expect(page.reasons.length).toBeGreaterThan(0);
    expect(page.photos.max).toBe(3);
    const o = page.orders[0]!;
    expect(o.status).toBe("delivered");
    expect(o.token).toBeTruthy();
    expect(o.returns.length).toBeGreaterThan(0);
    expect(o.can.return).toBe(false);
    expect(o.can.text).toMatch(/with us/);
    // The order's own page opens from the token the customer's page gives.
    expect((await pub<ShopOrderStatus>("GET", `${SITE}/orders/${o.token}`)).json.number).toBe(o.number);
    // A second request while one is open is refused; the form's multipart shape is read.
    const fd = new FormData();
    fd.set("order_id", o.id);
    fd.set("kind", "exchange");
    fd.set("reason", page.reasons[0]!.value);
    fd.set("note", "Another size, please.");
    fd.set("piece_ids", JSON.stringify(o.lines.map((l) => l.piece_id)));
    const r = await pub("POST", `/api/public/me/${token}/jewellery/shop/returns`, fd);
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
  });

  it("switched off: the shop says so, its routes close, and the rest of the website carries on", async () => {
    await b.as("owner");
    const all = productOf("jewellery").modules.map((m) => m.id);
    expect((await b.put("/api/admin/settings/modules", { on: all.filter((m) => m !== "shop") })).status).toBe(200);
    const off = (await pub<ShopInfo>("GET", SITE)).json;
    expect(off.on).toBe(false);
    expect(off.message).toMatch(/no online shop/i);
    expect((await pub("GET", `${SITE}/pieces`)).status).toBe(404);
    expect((await pub("POST", `${SITE}/quote`, { piece_ids: [list.items[0]!.id], delivery: "ship" })).status).toBe(404);
    const site = await pub<{ jewellery?: unknown }>("GET", "/api/public/site");
    expect(site.status).toBe(200);
    expect(site.json.jewellery).toBeTruthy();
    expect((await pub("POST", "/api/public/site/jewellery/catalogue", { text: "a gold chain" })).status).toBe(200);
    expect((await b.put("/api/admin/settings/modules", { on: all })).status).toBe(200);
    expect((await pub<ShopInfo>("GET", SITE)).json.on).toBe(true);
  });
});
