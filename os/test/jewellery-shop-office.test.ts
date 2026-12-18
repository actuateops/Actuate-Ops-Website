// Jewellery OS's online shop in the back office, and the server fixes made
// for it: what the orders list and an order's page carry (each row's age and
// hold, the steps, what's next, the return window), the buyer's signed order
// link for the team to send, Settings → Online shop's gateway state, pieces on
// the way between stores (not held at checkout, and not moved by a generic
// edit), and the store an online bill is counted at.
import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Rec } from "../shared/schema.ts";
import { productOf } from "../shared/products.ts";
import type { ShopActionResult, ShopCheckoutProblem, ShopCheckoutResponse, ShopInfo, ShopMeOrders, ShopOrderDetail, ShopOrderLink, ShopOrderList, ShopOrderStatus, ShopPieceList, ShopQuote, ShopSetup } from "../shared/products/jewellery/shop.ts";

type Data = Record<string, unknown>;
let ipSeq = 100;
const ip = () => ({ "cf-connecting-ip": `198.51.100.${++ipSeq % 250}`, "x-test": String(ipSeq) });
const SITE = "/api/public/site/jewellery/shop";
let phoneSeq = 40;
const nextPhone = () => `98490${String(++phoneSeq).padStart(5, "0")}`;
const ALL = productOf("jewellery").modules.map((m) => m.id);

describe("Jewellery OS online shop: back office", () => {
  const { env } = makeEnv("jewellery");
  const b = browser(env);
  const pub = <T = Data>(method: string, path: string, json?: unknown) => b.call<T>(method, path, json, ip());
  const used = new Set<string>();
  async function freshPiece() {
    const list = await pub<ShopPieceList>("GET", `${SITE}/pieces?sort=price_asc`);
    const p = list.json.items.find((x) => x.available && !used.has(x.id) && (x.price?.amount ?? 0) < 20_000_000);
    if (!p) throw new Error("no piece left in the shop for this test");
    used.add(p.id);
    return p;
  }
  async function buy(ids: string[], extra: Data = {}) {
    const delivery = extra.delivery ?? "ship";
    const where = delivery === "pickup" ? { delivery, branch_id: extra.branch_id } : { delivery, pincode: "500034" };
    const q = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: ids, ...where });
    expect(q.status, q.text).toBe(200);
    const res = await pub<ShopCheckoutResponse & ShopCheckoutProblem>("POST", `${SITE}/checkout`, { piece_ids: ids, ...where, name: "Office Tester", phone: nextPhone(), address: "Flat 4, Road No. 10, Banjara Hills, Hyderabad", agree: true, expected_total: q.json.total.amount, ...extra });
    return { quote: q.json, res };
  }
  const idOf = async (number: string) => (await b.get<ShopOrderList>(`/api/jewellery/shop/orders?q=${encodeURIComponent(number)}`)).json.items[0]!.id;
  const piece = async (id: string) => (await b.get<Rec<{ status: string; branch_id?: string; name: string }>>(`/api/r/piece/${id}`)).json;

  beforeAll(async () => {
    await b.get("/api/boot");
    await b.as("owner");
    // More of the catalogue on the shop, so each test has its own pieces.
    for (const name of ["Kids' gold studs", "Kids' name ring", "Silver baby bangles", "Silver chain", "Oxidised silver jhumkas", "Baby bangles, pair", "Antique bali", "Gold signet ring"]) {
      const p = (await b.get<{ items: Rec<unknown>[] }>(`/api/r/piece?q=${encodeURIComponent(name)}`)).json.items[0];
      if (p) expect((await b.patch(`/api/r/piece/${p.id}`, { on_shop: true })).status).toBe(200);
    }
  });

  it("gives each row its age and, while waiting for payment, the hold's time left", async () => {
    const list = await b.get<ShopOrderList>("/api/jewellery/shop/orders");
    expect(list.status, list.text).toBe(200);
    expect(list.json.items.every((r) => r.age_label.length > 0)).toBe(true);
    const p = await freshPiece();
    const { res } = await buy([p.id]);
    expect(res.status, res.text).toBe(201);
    const row = (await b.get<ShopOrderList>(`/api/jewellery/shop/orders?q=${encodeURIComponent(res.json.number)}`)).json.items[0]!;
    expect(row.status).toBe("pending_payment");
    expect(row.age_label).toBe("Just now");
    expect(row.hold?.minutes_left).toBeGreaterThan(10);
    expect(row.hold?.until_label).toMatch(/\d/);
    const paid = list.json.items.find((r) => r.status === "paid")!;
    expect(paid.hold).toBeNull();
  });

  it("shows an order's steps, what's next, its pieces' art fields and where each piece is now", async () => {
    const p = await freshPiece();
    const { res } = await buy([p.id]);
    await pub("POST", (res.json.payment as { url: string }).url, { outcome: "paid" });
    const d = (await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${await idOf(res.json.number)}`)).json;
    expect(d.steps.map((s) => [s.key, s.done])).toEqual([
      ["placed", true],
      ["paid", true],
      ["packed", false],
      ["shipped", false],
      ["delivered", false],
    ]);
    expect(d.next).toMatch(/pack it and send it/);
    expect(d.hold).toBeNull();
    expect(d.window).toBeNull();
    expect(d.pickup_stores).toEqual([]);
    expect(d.lines[0]).toMatchObject({ piece_id: p.id, category: p.category, purity: p.purity, status: "reserved", status_label: "Held for this order" });
    // The cart's lines carry what the website draws a piece's art from.
    const q = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [(await freshPiece()).id], delivery: "ship", pincode: "500034" });
    expect(q.json.lines[0]).toMatchObject({ category: expect.any(String), purity: expect.any(String) });
    expect(q.json.lines[0]!.category).not.toBe("");
  });

  it("gives the team the buyer's signed order link, which opens their order page", async () => {
    const list = await b.get<ShopOrderList>("/api/jewellery/shop/orders?status=shipped");
    const row = list.json.items[0]!;
    const link = await b.get<ShopOrderLink>(`/api/jewellery/shop/orders/${row.id}/link`);
    expect(link.status, link.text).toBe(200);
    expect(link.json.link).toMatch(/\/p\/shop\/[^/]+$/);
    expect(link.json.expires).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(link.json.expires_label.length).toBeGreaterThan(3);
    const token = link.json.link.split("/p/shop/")[1]!;
    const page = await pub<ShopOrderStatus>("GET", `${SITE}/orders/${token}`);
    expect(page.status, page.text).toBe(200);
    expect(page.json.number).toBe(row.number);
    // Sales may send it; Accounts only look; Craftsmen have no shop.
    await b.as("sales");
    expect((await b.get(`/api/jewellery/shop/orders/${row.id}/link`)).status).toBe(200);
    await b.as("accounts");
    expect((await b.get(`/api/jewellery/shop/orders/${row.id}/link`)).status).toBe(403);
    await b.as("craftsman");
    expect((await b.get(`/api/jewellery/shop/orders/${row.id}/link`)).status).toBe(403);
    await b.as("owner");
    expect((await b.get("/api/jewellery/shop/orders/nope_1234/link")).status).toBe(404);
  });

  it("says in Settings whether payments are real, gives the webhook address, and counts the pieces on the shop", async () => {
    const s = await b.get<ShopSetup>("/api/jewellery/shop/setup");
    expect(s.status, s.text).toBe(200);
    expect(s.json).toMatchObject({ gateway: "test", webhook_ready: false });
    expect(s.json.webhook_url).toMatch(/\/api\/public\/jewellery\/shop\/razorpay\/webhook$/);
    const info = await pub<ShopInfo>("GET", SITE);
    expect(s.json.pieces.for_sale).toBe(info.json.count);
    expect(s.json.pieces.on_shop).toBeGreaterThanOrEqual(s.json.pieces.for_sale);
    expect(JSON.stringify(s.json)).not.toMatch(/secret|key_id/i);
    await b.as("craftsman");
    expect((await b.get("/api/jewellery/shop/setup")).status).toBe(403);
    await b.as("owner");
  });

  it("won't hold a piece on the way between stores, and a generic edit can't move it", async () => {
    const p = await freshPiece();
    const lite = (await b.get<{ stores: { id: string }[]; main_id: string }>("/api/jewellery/branches/lite")).json;
    const at = (await piece(p.id)).data.branch_id || lite.main_id;
    const to = lite.stores.find((s) => s.id !== at)!.id;
    const sent = await b.post<{ transfer: { id: string } }>("/api/jewellery/branches/transfers", { from_branch: at, to_branch: to, pieces: [p.id] });
    expect(sent.status, sent.text).toBe(201);
    const transferId = sent.json.transfer.id;
    // The quote says why, and checkout refuses it without holding it.
    const q = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "500034" });
    expect(q.json.ok).toBe(false);
    expect(q.json.unavailable[0]!.reason).toMatch(/on its way between our stores/);
    const co = await pub<ShopCheckoutProblem>("POST", `${SITE}/checkout`, { piece_ids: [p.id], delivery: "ship", pincode: "500034", name: "Way Buyer", phone: nextPhone(), address: "Flat 4, Road No. 10, Banjara Hills, Hyderabad", agree: true, expected_total: p.price!.amount });
    expect(co.status, co.text).toBe(409);
    expect(co.json.code).toBe("unavailable");
    expect((await piece(p.id)).data.status).toBe("in_stock");
    // A generic edit can't change its store or status while it's on the way; other details still change.
    const moved = await b.patch<{ error: string }>(`/api/r/piece/${p.id}`, { branch_id: to });
    expect(moved.status).toBe(409);
    expect(moved.json.error).toMatch(/on the way to .* can't be changed/);
    expect((await b.patch(`/api/r/piece/${p.id}`, { status: "reserved" })).status).toBe(409);
    expect((await b.patch(`/api/r/piece/${p.id}`, { description: "Checked before it went." })).status).toBe(200);
    // With the stores module off, nothing is on the way.
    expect((await b.put("/api/admin/settings/modules", { on: ALL.filter((m) => m !== "branches") })).status).toBe(200);
    const off = await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "500034" });
    expect(off.json.ok, JSON.stringify(off.json.problems)).toBe(true);
    expect((await b.put("/api/admin/settings/modules", { on: ALL })).status).toBe(200);
    // Received at the other store, it can be bought again.
    expect((await b.post(`/api/jewellery/branches/transfers/${transferId}/receive`, {})).status).toBe(200);
    expect((await pub<ShopQuote>("POST", `${SITE}/quote`, { piece_ids: [p.id], delivery: "ship", pincode: "500034" })).json.ok).toBe(true);
  });

  it("counts an online bill at the store it's collected from, else the main store", async () => {
    const lite = (await b.get<{ stores: { id: string; name: string }[]; main_id: string }>("/api/jewellery/branches/lite")).json;
    const info = await pub<ShopInfo>("GET", SITE);
    const other = info.json.pickup.stores.find((s) => s.id !== lite.main_id)!;
    expect(other).toBeTruthy();
    const billOf = async (number: string) => {
      const d = (await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${await idOf(number)}`)).json;
      const inv = (await b.get<Rec<{ branch_id?: string }>>(`/api/r/invoice/${d.bill!.id}`)).json;
      const sales = (await b.get<{ items: Rec<{ branch_id?: string; piece_id: string }>[] }>(`/api/r/sale?parent=${d.bill!.id}`)).json.items;
      return { inv, sales };
    };
    // Delivered: the main store, where online orders are packed.
    const a = await buy([(await freshPiece()).id]);
    expect(a.res.status, a.res.text).toBe(201);
    await pub("POST", (a.res.json.payment as { url: string }).url, { outcome: "paid" });
    const shipped = await billOf(a.res.json.number);
    expect(shipped.inv.data.branch_id).toBe(lite.main_id);
    expect(shipped.sales.length).toBe(1);
    expect(shipped.sales.every((s) => s.data.branch_id === lite.main_id)).toBe(true);
    // Collected from the other store: that store.
    const c = await buy([(await freshPiece()).id], { delivery: "pickup", branch_id: other.id });
    expect(c.res.status, c.res.text).toBe(201);
    await pub("POST", (c.res.json.payment as { url: string }).url, { outcome: "paid" });
    const collected = await billOf(c.res.json.number);
    expect(collected.inv.data.branch_id).toBe(other.id);
    expect(collected.sales.every((s) => s.data.branch_id === other.id)).toBe(true);
    const d = (await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${await idOf(c.res.json.number)}`)).json;
    expect(d.pickup_stores.map((s) => s.id)).toContain(other.id);
    expect(d.store?.id).toBe(other.id);
  });

  it("gives the return window on the order, the buyer's page and the team's page", async () => {
    const p = await freshPiece();
    const phone = nextPhone();
    const { res } = await buy([p.id], { phone });
    await pub("POST", (res.json.payment as { url: string }).url, { outcome: "paid" });
    const id = await idOf(res.json.number);
    for (const step of ["pack", "ship", "delivered"]) expect((await b.post<ShopActionResult>(`/api/jewellery/shop/orders/${id}/${step}`, step === "ship" ? { courier: "Delhivery", awb: "DLV12345678" } : {})).status).toBe(200);
    const d = (await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${id}`)).json;
    expect(d.window).toMatchObject({ can_return: true, can_exchange: true, open_request: false });
    expect(d.window!.return_until > d.window!.from).toBe(true);
    expect(d.window!.until).toBe(d.window!.exchange_until);
    expect(d.window!.text).toMatch(/A return can be asked for until .*, an exchange until/);
    expect(d.steps.every((s) => s.done)).toBe(true);
    const status = await pub<ShopOrderStatus>("GET", `${SITE}/orders/${res.json.token}`);
    expect(status.json.window).toMatchObject({ can_return: true, return_until: d.window!.return_until });
    // The buyer's page has it on each order, with the shop's own windows.
    const link = await pub<{ link: string }>("POST", "/api/public/me/link", { phone });
    const token = link.json.link.split("/p/me/")[1]!;
    const mine = await pub<ShopMeOrders>("GET", `/api/public/me/${token}/jewellery/shop/orders`);
    expect(mine.status, mine.text).toBe(200);
    expect(mine.json.policy).toMatchObject({ return_days: 7, exchange_days: 15 });
    const o = mine.json.orders.find((x) => x.number === res.json.number)!;
    expect(o.window).toMatchObject({ can_return: true, can_exchange: true });
    // Asking for a return closes the window for another request.
    expect((await pub("POST", `/api/public/me/${token}/jewellery/shop/returns`, { order_id: o.id, kind: "exchange", reason: "size" })).status).toBe(201);
    const after = (await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${id}`)).json.window!;
    expect(after).toMatchObject({ can_return: false, can_exchange: false, open_request: true });
    // Kavya's order was delivered three weeks ago: its windows have ended.
    const kavya = await pub<{ link: string }>("POST", "/api/public/me/link", { phone: "9000070002" });
    const kOrders = await pub<ShopMeOrders>("GET", `/api/public/me/${kavya.json.link.split("/p/me/")[1]}/jewellery/shop/orders`);
    const k = kOrders.json.orders.find((x) => x.status === "delivered")!;
    expect(k.window).toMatchObject({ can_return: false, can_exchange: false });
    expect(k.window!.text).toMatch(/ended on/);
    // Not delivered yet: no window.
    const paid = (await b.get<ShopOrderList>("/api/jewellery/shop/orders?status=paid")).json.items[0]!;
    expect((await b.get<ShopOrderDetail>(`/api/jewellery/shop/orders/${paid.id}`)).json.window).toBeNull();
  });
});
