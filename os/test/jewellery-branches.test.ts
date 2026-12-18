// Jewellery OS's stores and transfers: the demo's two stores and their
// transfers, the one-main-store and short-code rules, closing a store with
// stock, sending, receiving (in full and in part) and cancelling a
// transfer with the WhatsApp to the receiving store's manager, a piece on
// the way that can't be billed, held, moved or sent again, who may do
// what, the store filters on the catalogue, stock and reports, bills made
// at a store, and the module switched off.
import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Rec } from "../shared/schema.ts";
import { productOf } from "../shared/products.ts";

type Data = Record<string, unknown>;
interface Lite {
  id: string;
  name: string;
  code: string;
  main: boolean;
  status: string;
}
interface Figures {
  pieces: number;
  on_the_way_out: number;
  on_the_way_in: number;
  net: number;
  by_purity: { purity: string; net: number }[];
  value?: { metal: number; price: number; cost?: number };
  sales?: { today: { count: number; value: number }; month: { count: number; value: number } };
}
interface Card extends Lite {
  manager_name: string;
  figures: Figures;
}
interface Row {
  id: string;
  number: string;
  status: string;
  count: number;
  received_count: number | null;
  from: { id: string; code: string } | null;
  to: { id: string; code: string } | null;
}
interface Detail {
  transfer: Row;
  pieces: { piece_id: string; tag: string; received?: boolean | null }[];
  note: string;
  can_receive: boolean;
  can_cancel: boolean;
  told?: boolean;
}
type PieceRow = Rec<{ tag: string; name: string; status: string; branch_id?: string }> & { store?: Lite | null; on_the_way?: { number: string } | null };

const { env } = makeEnv("jewellery");
const b = browser(env);
const one = async <T = Data>(entity: string, q: string) => (await b.get<{ items: Rec<T>[] }>(`/api/r/${entity}?q=${encodeURIComponent(q)}`)).json.items[0]!;
const stores = async () => (await b.get<{ stores: Card[]; on_the_way: Row[] }>("/api/jewellery/branches")).json;
const pieceAt = async (id: string) => (await b.get<Rec<{ branch_id: string; status: string }>>(`/api/r/piece/${id}`)).json.data;
/** In-stock pieces at a store, at the showcase or the locker, that no test has used yet. */
const used = new Set<string>();
async function freshAt(storeId: string, n = 1): Promise<PieceRow[]> {
  const list = await b.get<{ items: PieceRow[] }>(`/api/jewellery/pieces?status=in_stock&branch=${storeId}&limit=500`);
  const out = list.json.items.filter((p) => !used.has(p.id) && !p.on_the_way && ["showcase", "locker"].includes((p.data as Data).location as string)).slice(0, n);
  if (out.length < n) throw new Error("not enough pieces left at the store for this test");
  for (const p of out) used.add(p.id);
  return out;
}

describe("Jewellery OS stores and transfers", () => {
  let bh: Card;
  let jh: Card;
  beforeAll(async () => {
    await b.get("/api/boot");
    await b.as("owner");
    const s = await stores();
    bh = s.stores.find((x) => x.code === "BH")!;
    jh = s.stores.find((x) => x.code === "JH")!;
  });

  it("seeds two stores, a third of the catalogue at Jubilee Hills, and a month of transfers", async () => {
    const s = await stores();
    expect(s.stores.map((x) => [x.name, x.code, x.main])).toEqual([
      ["Banjara Hills", "BH", true],
      ["Jubilee Hills", "JH", false],
    ]);
    expect(jh.manager_name).toBe("Sameera Khan");
    const all = await b.get<{ items: PieceRow[]; total: number }>("/api/jewellery/pieces?status=&limit=500");
    const atJh = all.json.items.filter((p) => p.data.branch_id === jh.id).length;
    expect(all.json.items.every((p) => p.data.branch_id === bh.id || p.data.branch_id === jh.id)).toBe(true);
    expect(atJh / all.json.total).toBeGreaterThan(0.25);
    expect(atJh / all.json.total).toBeLessThan(0.42);
    const list = await b.get<{ items: Row[]; counts: { status: string; count: number }[] }>("/api/jewellery/branches/transfers");
    expect(Object.fromEntries(list.json.counts.map((x) => [x.status, x.count]))).toEqual({ sent: 1, received: 3, cancelled: 0 });
    const onWay = list.json.items.find((t) => t.status === "sent")!;
    expect(onWay).toMatchObject({ count: 3, from: { code: "BH" }, to: { code: "JH" } });
    expect(list.json.items.some((t) => t.received_count !== null && t.received_count < t.count)).toBe(true);
    // Figures: stock, value at today's rate (and cost for the owner), this month's sales.
    expect(bh.figures.pieces + jh.figures.pieces + bh.figures.on_the_way_out).toBeGreaterThan(30);
    expect(bh.figures.on_the_way_out).toBe(3);
    expect(jh.figures.on_the_way_in).toBe(3);
    expect(bh.figures.value?.price).toBeGreaterThan(0);
    expect(bh.figures.value?.cost).toBeGreaterThan(0);
    expect(bh.figures.sales?.month.count).toBeGreaterThanOrEqual(0);
    // Bills' lines carry the store their piece was at.
    const lines = (await b.get<{ items: Rec<{ piece_id: string; branch_id: string; source: string }>[] }>("/api/r/sale?limit=500")).json.items;
    const counter = lines.filter((x) => x.data.piece_id && x.data.branch_id);
    expect(counter.length).toBeGreaterThan(2);
    for (const x of counter) expect(x.data.branch_id).toBe((await pieceAt(x.data.piece_id)).branch_id);
    expect(lines.filter((x) => x.data.source === "order").every((x) => [bh.id, jh.id].includes(x.data.branch_id))).toBe(true);
    // Today shows the transfer on the way.
    const today = await b.get<{ transfers?: Row[] }>("/api/jewellery/today");
    expect(today.json.transfers?.map((t) => t.number)).toEqual([onWay.number]);
  });

  it("keeps exactly one main store", async () => {
    const r = await b.post<Rec<{ main: boolean; code: string }>>("/api/r/branch", { name: "Kondapur", code: "kp", main: true, address: "Kondapur, Hyderabad" });
    expect(r.status, r.text).toBe(201);
    expect(r.json.data).toMatchObject({ main: true, code: "KP" });
    let s = await stores();
    expect(s.stores.filter((x) => x.main).map((x) => x.code)).toEqual(["KP"]);
    // Unsetting the main store isn't allowed: make another one main instead.
    expect((await b.patch(`/api/r/branch/${r.json.id}`, { main: false })).status).toBe(400);
    expect((await b.patch(`/api/r/branch/${bh.id}`, { main: true })).status).toBe(200);
    s = await stores();
    expect(s.stores.filter((x) => x.main).map((x) => x.code)).toEqual(["BH"]);
    // An empty store can close (not the main one); then it's deleted, as it has no history.
    expect((await b.patch(`/api/r/branch/${bh.id}`, { status: "closed" })).status).toBe(400);
    expect((await b.patch(`/api/r/branch/${r.json.id}`, { status: "closed" })).status).toBe(200);
    expect((await b.del(`/api/r/branch/${r.json.id}`)).status).toBe(200);
  });

  it("checks the short code: two to four letters, unique, in capitals", async () => {
    for (const code of ["B", "BHILL", "B1", "b h"]) expect((await b.post("/api/r/branch", { name: "Somewhere", code })).status, code).toBe(400);
    const dup = await b.post<{ error: string }>("/api/r/branch", { name: "Banjara Hills 2", code: "bh" });
    expect(dup.status).toBe(400);
    expect(dup.json.error).toMatch(/already uses the code BH/);
    expect((await b.patch(`/api/r/branch/${jh.id}`, { code: "BH" })).status).toBe(400);
    const ok = await b.patch<Rec<{ code: string }>>(`/api/r/branch/${jh.id}`, { code: "jbh" });
    expect(ok.json.data.code).toBe("JBH");
    expect((await b.patch(`/api/r/branch/${jh.id}`, { code: "JH" })).status).toBe(200);
  });

  it("won't close a store that still has stock", async () => {
    const r = await b.patch<{ error: string }>(`/api/r/branch/${jh.id}`, { status: "closed" });
    expect(r.status).toBe(409);
    expect(r.json.error).toMatch(/still has \d+ pieces in stock/);
  });

  it("sends pieces, tells the manager on WhatsApp, and receives them at the other store", async () => {
    const [p1, p2] = await freshAt(bh.id, 2);
    const r = await b.post<Detail>("/api/jewellery/branches/transfers", { from_branch: bh.id, to_branch: jh.id, pieces: [p1!.id, p2!.data.tag.toLowerCase()], carried_by: "Ravi Kumar" });
    expect(r.status, r.text).toBe(201);
    expect(r.json.transfer).toMatchObject({ status: "sent", count: 2 });
    expect(r.json.transfer.number).toMatch(/^TR\/\d{2}-\d{2}\/\d{4}$/);
    expect(r.json.told).toBe(true);
    const convs = await b.get<{ items: { phone: string; last_text: string }[] }>("/api/conversations");
    expect(convs.json.items.find((x) => x.phone === "+919000000602")?.last_text).toMatch(/2 pieces .* on the way from Banjara Hills to Jubilee Hills/);
    // Still at Banjara Hills while on the way.
    expect((await pieceAt(p1!.id)).branch_id).toBe(bh.id);
    const got = await b.post<Detail>(`/api/jewellery/branches/transfers/${r.json.transfer.id}/receive`, {});
    expect(got.status, got.text).toBe(200);
    expect(got.json.transfer).toMatchObject({ status: "received", received_count: 2 });
    expect((await pieceAt(p1!.id)).branch_id).toBe(jh.id);
    expect((await pieceAt(p2!.id)).branch_id).toBe(jh.id);
    // Received once only, and can't be cancelled afterwards.
    expect((await b.post(`/api/jewellery/branches/transfers/${r.json.transfer.id}/receive`, {})).status).toBe(409);
    expect((await b.post(`/api/jewellery/branches/transfers/${r.json.transfer.id}/cancel`, {})).status).toBe(409);
  });

  it("receives part of a transfer: what didn't arrive stays at the store it left, with a note", async () => {
    const [p1, p2, p3] = await freshAt(jh.id, 3);
    const r = await b.post<Detail>("/api/jewellery/branches/transfers", { from_branch: jh.id, to_branch: bh.id, pieces: [p1!.id, p2!.id, p3!.id] });
    expect(r.status, r.text).toBe(201);
    expect((await b.post(`/api/jewellery/branches/transfers/${r.json.transfer.id}/receive`, { received: [] })).status).toBe(400);
    expect((await b.post(`/api/jewellery/branches/transfers/${r.json.transfer.id}/receive`, { received: ["pie_not_on_it"] })).status).toBe(400);
    const got = await b.post<Detail>(`/api/jewellery/branches/transfers/${r.json.transfer.id}/receive`, { received: [p1!.id, p3!.id] });
    expect(got.status, got.text).toBe(200);
    expect(got.json.transfer.received_count).toBe(2);
    expect(got.json.pieces.find((p) => p.piece_id === p2!.id)?.received).toBe(false);
    expect(got.json.note).toMatch(new RegExp(`Not received: .*${p2!.data.tag}.*It stays at Jubilee Hills`));
    expect((await pieceAt(p1!.id)).branch_id).toBe(bh.id);
    expect((await pieceAt(p2!.id)).branch_id).toBe(jh.id);
  });

  it("cancels a transfer only while it's on the way, and the pieces stay put", async () => {
    const [p] = await freshAt(bh.id);
    const r = await b.post<Detail>("/api/jewellery/branches/transfers", { from_branch: bh.id, to_branch: jh.id, pieces: [p!.id] });
    const x = await b.post<Detail>(`/api/jewellery/branches/transfers/${r.json.transfer.id}/cancel`, { reason: "Customer came to Banjara Hills instead" });
    expect(x.status, x.text).toBe(200);
    expect(x.json.transfer.status).toBe("cancelled");
    expect(x.json.note).toMatch(/Cancelled: Customer came/);
    expect((await pieceAt(p!.id)).branch_id).toBe(bh.id);
    expect((await b.post(`/api/jewellery/branches/transfers/${r.json.transfer.id}/receive`, {})).status).toBe(409);
    expect((await b.post(`/api/jewellery/branches/transfers/${r.json.transfer.id}/cancel`, {})).status).toBe(409);
  });

  it("won't bill, hold, move or send again a piece that's on the way", async () => {
    const [p] = await freshAt(bh.id);
    const r = await b.post<Detail>("/api/jewellery/branches/transfers", { from_branch: bh.id, to_branch: jh.id, pieces: [p!.id] });
    expect(r.status, r.text).toBe(201);
    const customer = await one("customer", "Divya Sharma");
    const bill = await b.post<{ error: string }>("/api/jewellery/bills", { customer_id: customer.id, lines: [{ piece_id: p!.id }] });
    expect(bill.status).toBe(409);
    expect(bill.json.error).toMatch(/on the way/);
    expect((await b.post(`/api/jewellery/pieces/${p!.id}/reserve`, { customer_id: customer.id })).status).toBe(409);
    expect((await b.post(`/api/jewellery/pieces/${p!.id}/move`, { location: "locker" })).status).toBe(409);
    const again = await b.post<{ error: string }>("/api/jewellery/branches/transfers", { from_branch: bh.id, to_branch: jh.id, pieces: [p!.id] });
    expect(again.status).toBe(409);
    expect(again.json.error).toMatch(/already on the way/);
    // The piece's page and the catalogue say where it's going.
    const page = await b.get<{ on_the_way: { number: string; to: Lite } | null; store: Lite }>(`/api/jewellery/pieces/${p!.id}`);
    expect(page.json.on_the_way?.to.code).toBe("JH");
    expect(page.json.store.code).toBe("BH");
    // Sold, reserved and pieces at the other store can't be sent from here either.
    const sold = (await b.get<{ items: PieceRow[] }>("/api/jewellery/pieces?status=sold&limit=1")).json.items[0]!;
    expect((await b.post("/api/jewellery/branches/transfers", { from_branch: sold.data.branch_id === bh.id ? bh.id : jh.id, to_branch: sold.data.branch_id === bh.id ? jh.id : bh.id, pieces: [sold.id] })).status).toBe(409);
    const [there] = await freshAt(jh.id);
    expect((await b.post("/api/jewellery/branches/transfers", { from_branch: bh.id, to_branch: jh.id, pieces: [there!.id] })).status).toBe(409);
    expect((await b.post("/api/jewellery/branches/transfers", { from_branch: bh.id, to_branch: bh.id, pieces: [there!.id] })).status).toBe(400);
    // Received, it can be billed at its new store.
    expect((await b.post(`/api/jewellery/branches/transfers/${r.json.transfer.id}/receive`, {})).status).toBe(200);
    const ok = await b.post<{ store: Lite; lines: { id: string }[]; invoice: Rec<{ branch_id: string }> }>("/api/jewellery/bills", { customer_id: customer.id, lines: [{ piece_id: p!.id }], branch_id: jh.id });
    expect(ok.status, ok.text).toBe(201);
    expect(ok.json.store.code).toBe("JH");
    expect(ok.json.invoice.data.branch_id).toBe(jh.id);
    const line = (await b.get<Rec<{ branch_id: string }>>(`/api/r/sale/${ok.json.lines[0]!.id}`)).json;
    expect(line.data.branch_id).toBe(jh.id);
    // Without a store chosen, a bill is the main store's.
    const [q] = await freshAt(bh.id);
    const plain = await b.post<{ store: Lite }>("/api/jewellery/bills", { customer_id: customer.id, lines: [{ piece_id: q!.id }] });
    expect(plain.json.store.code).toBe("BH");
  });

  it("lets accounts send, sales only receive, and craftsmen nothing", async () => {
    await b.as("craftsman");
    expect((await b.get("/api/jewellery/branches")).status).toBe(403);
    expect((await b.get("/api/jewellery/branches/transfers")).status).toBe(403);
    await b.as("accounts");
    const [p1, p2] = await freshAt(bh.id, 2);
    const r = await b.post<Detail>("/api/jewellery/branches/transfers", { from_branch: bh.id, to_branch: jh.id, pieces: [p1!.id] });
    expect(r.status, r.text).toBe(201);
    expect((await b.patch(`/api/r/branch/${jh.id}`, { hours: "11 am to 9 pm, closed Tuesdays" })).status).toBe(200);
    await b.as("sales");
    const s = await stores();
    expect(s.stores[0]!.figures.value?.price).toBeGreaterThan(0);
    expect(s.stores[0]!.figures.value?.cost).toBeUndefined();
    expect((await b.post("/api/jewellery/branches/transfers", { from_branch: bh.id, to_branch: jh.id, pieces: [p2!.id] })).status).toBe(403);
    expect((await b.post(`/api/jewellery/branches/transfers/${r.json.transfer.id}/cancel`, {})).status).toBe(403);
    expect((await b.patch(`/api/r/branch/${jh.id}`, { hours: "Closed" })).status).toBe(403);
    const got = await b.post<Detail>(`/api/jewellery/branches/transfers/${r.json.transfer.id}/receive`, {});
    expect(got.status, got.text).toBe(200);
    expect(got.json.can_cancel).toBe(false);
    // Generic writes can't send or receive a transfer.
    expect((await b.patch(`/api/r/transfer/${r.json.transfer.id}`, { status: "sent" })).status).toBe(403);
    await b.as("owner");
    expect((await b.patch(`/api/r/transfer/${r.json.transfer.id}`, { status: "sent" })).status).toBe(409);
    expect((await b.post("/api/r/transfer", { date: "2026-01-01", from_branch: bh.id, to_branch: jh.id })).status).toBe(409);
  });

  it("filters the catalogue, stock and reports by store", async () => {
    const all = await b.get<{ total: number; items: PieceRow[] }>("/api/jewellery/pieces?status=in_stock,reserved&limit=500");
    const atJh = await b.get<{ total: number; items: PieceRow[] }>(`/api/jewellery/pieces?status=in_stock,reserved&branch=${jh.id}&limit=500`);
    expect(atJh.json.total).toBeGreaterThan(0);
    expect(atJh.json.total).toBeLessThan(all.json.total);
    expect(atJh.json.items.every((p) => p.store?.code === "JH")).toBe(true);
    const paged = await b.get<{ total: number; items: PieceRow[] }>(`/api/jewellery/pieces?status=in_stock,reserved&branch=${jh.id}&limit=5&offset=5`);
    expect(paged.json.total).toBe(atJh.json.total);
    expect(paged.json.items.map((p) => p.id)).toEqual(atJh.json.items.slice(5, 10).map((p) => p.id));
    const stock = await b.get<{ totals: { pieces: number }; by_purity: { by_store?: { code: string }[] }[] }>("/api/jewellery/stock");
    expect(stock.json.by_purity[0]!.by_store?.length).toBeGreaterThan(0);
    const stockJh = await b.get<{ totals: { pieces: number } }>(`/api/jewellery/stock?branch=${jh.id}`);
    expect(stockJh.json.totals.pieces).toBe(atJh.json.total);
    const rep = await b.get<{ sales: { value: number; by_store?: { key: string; value: number }[] }; stock: { by_purity: { pieces: number }[] } }>("/api/jewellery/reports?from=2000-01-01");
    const repJh = await b.get<{ sales: { value: number }; stock: { by_purity: { pieces: number }[] } }>(`/api/jewellery/reports?from=2000-01-01&branch=${jh.id}`);
    expect(rep.json.sales.by_store?.length).toBe(2);
    expect(repJh.json.sales.value).toBe(rep.json.sales.by_store!.find((x) => x.key === jh.id)!.value);
    expect(repJh.json.sales.value).toBeLessThan(rep.json.sales.value);
    expect(repJh.json.stock.by_purity.reduce((s, x) => s + x.pieces, 0)).toBe(atJh.json.total);
  });

  it("switched off, its routes close and the catalogue, bills and reports carry on without stores", async () => {
    const modules = productOf("jewellery").modules.map((m) => m.id).filter((m) => m !== "branches");
    expect((await b.put("/api/admin/settings/modules", { on: modules })).status).toBe(200);
    for (const path of ["/api/jewellery/branches", "/api/jewellery/branches/lite", "/api/jewellery/branches/transfers", `/api/jewellery/branches/stores/${bh.id}`, "/api/r/branch"]) expect((await b.get(path)).status, path).toBe(403);
    const pieces = await b.get<{ items: PieceRow[] }>(`/api/jewellery/pieces?branch=${jh.id}&limit=500`);
    expect(pieces.status).toBe(200);
    expect(pieces.json.items.length).toBeGreaterThan(30);
    expect(pieces.json.items.some((p) => "store" in p || "on_the_way" in p || "branch_id" in p.data)).toBe(false);
    const page = await b.get<Data & { piece: Rec<Data> }>(`/api/jewellery/pieces/${pieces.json.items[0]!.id}`);
    expect("store" in page.json || "branch_id" in page.json.piece.data).toBe(false);
    const stock = await b.get<{ by_purity: Data[] }>("/api/jewellery/stock");
    expect(stock.json.by_purity.some((r) => "by_store" in r)).toBe(false);
    // The piece on the way can be billed: transfers are switched off with the module.
    const [p] = (await b.get<{ items: PieceRow[] }>("/api/jewellery/pieces?status=in_stock&q=platinum%20couple")).json.items;
    const bill = await b.post<{ store?: unknown; invoice: Rec<Data>; lines: { id: string }[] }>("/api/jewellery/bills", { customer_id: (await one("customer", "Kavya Rao")).id, lines: [{ piece_id: p!.id }], branch_id: jh.id });
    expect(bill.status, bill.text).toBe(201);
    expect("store" in bill.json || "branch_id" in bill.json.invoice.data).toBe(false);
    const line = (await b.get<Rec<Data>>(`/api/r/sale/${bill.json.lines[0]!.id}`)).json;
    expect("branch_id" in line.data).toBe(false);
    const rep = await b.get<{ sales: Data } & Data>(`/api/jewellery/reports?branch=${jh.id}`);
    expect(rep.status).toBe(200);
    expect("by_store" in rep.json.sales || "branch" in rep.json).toBe(false);
    const today = await b.get<Data>("/api/jewellery/today");
    expect("transfers" in today.json).toBe(false);
    expect((await b.put("/api/admin/settings/modules", { on: productOf("jewellery").modules.map((m) => m.id) })).status).toBe(200);
    expect((await b.get("/api/jewellery/branches")).status).toBe(200);
  });
});
