// Jewellery OS's purchases and suppliers: the demo data, totals worked out
// on the server (whatever the browser sends), line checks, receiving
// finished jewellery into stock as tagged pieces with cost prices (which
// Sales never sees), paying (never more than owed, a warning on cash above
// ₹10,000 a day to one supplier), metal given against a bill on metal
// terms, cancelling, the metal in hand, the scheduled reminders, generic
// writes, who may do what, and the module switched off.
import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Rec } from "../shared/schema.ts";
import { productOf } from "../shared/products.ts";
import { checkGstin } from "../shared/gst.ts";
import { purchasesDue } from "../worker/products/jewellery/erp/purchases/jobs.ts";

type Data = Record<string, unknown>;
interface Line {
  id: string;
  desc: string;
  amount: number;
  tag: string;
  piece: { id: string; status: string } | null;
}
interface Row {
  id: string;
  number: string;
  supplier_id: string;
  supplier_name: string;
  status: string;
  kind: string;
  total: number;
  paid: number;
  owed: number;
  overdue: boolean;
  due: string;
  metal_owed: { purity: string; weight: number }[];
}
interface PurchaseData {
  number: string;
  date: string;
  status: string;
  subtotal: number;
  tax: number;
  total: number;
  paid: number;
  due: string;
  lines: Line[];
  supplier_name: string;
}
interface Page {
  purchase: Rec<PurchaseData>;
  lines: Line[];
  owed: number;
  gst: { rate: number; same_state: boolean; split: { cgst: number; sgst: number; igst: number } };
  cancel_block: string | null;
  metal_owed: { purity: string; weight: number }[];
}
interface MetalRow {
  purity: string;
  bought: number;
  given: number;
  issued: number;
  returned: number;
  old_gold: number;
  in_hand: number;
}

const API = "/api/jewellery/purchases";
const G = (g: number) => Math.round(g * 1000);

describe("Jewellery OS purchases and suppliers", () => {
  const { env } = makeEnv("jewellery");
  const b = browser(env);
  const list = async (q = "") => (await b.get<{ items: Row[]; stats: Data; totals: Data }>(`${API}${q}`)).json;
  const page = async (id: string) => (await b.get<Page>(`${API}/${id}`)).json;
  const metal = async () => (await b.get<{ rows: MetalRow[]; fine_gold: number }>(`${API}/metal`)).json;
  const row = (rows: MetalRow[], k: string) => rows.find((r) => r.purity === k) ?? { purity: k, bought: 0, given: 0, issued: 0, returned: 0, old_gold: 0, in_hand: 0 };
  let supplierId = "";
  let bullionDealer = "";
  /** A fresh supplier per test, so balances and the cash check start from nothing. */
  let supSeq = 0;
  async function newSupplier(extra: Data = {}) {
    const r = await b.post<Rec<Data>>("/api/r/supplier", { name: `Test Supplier ${++supSeq}`, kind: "manufacturer", phone: `90000091${String(supSeq).padStart(2, "0")}`, terms_days: 10, ...extra });
    expect(r.status, r.text).toBe(201);
    return r.json.id;
  }
  async function finishedDraft(sup: string, extra: Data = {}) {
    const r = await b.post<Rec<PurchaseData>>(API, {
      supplier_id: sup,
      date: undefined,
      kind: "finished",
      bill_no: `T-${++supSeq}`,
      lines: [
        { desc: "Test bangle", category: "bangle", purity: "k22", gross: G(20.5), net: G(20.5), rate: 1_150_000, making: 800_000 },
        { desc: "Test earrings with rubies", category: "earrings", purity: "k22", gross: G(8.4), net: G(7.9), rate: 1_150_000, making: 300_000, stones: 450_000 },
      ],
      ...extra,
    });
    expect(r.status, r.text).toBe(201);
    return r.json;
  }

  beforeAll(async () => {
    await b.get("/api/boot");
    await b.as("owner");
  });

  it("seeds five suppliers with good GSTINs and purchases in every status", async () => {
    const s = await b.get<{ items: { id: string; name: string; kind: string; gstin: string; owed: number; metal_owed: { purity: string; weight: number }[] }[] }>(`${API}/suppliers`);
    expect(s.status).toBe(200);
    expect(s.json.items).toHaveLength(5);
    for (const x of s.json.items) expect(checkGstin(x.gstin).ok, x.gstin).toBe(true);
    expect(new Set(s.json.items.map((x) => x.kind))).toEqual(new Set(["bullion", "manufacturer", "stones", "refiner"]));
    const dealer = s.json.items.find((x) => x.kind === "bullion")!;
    bullionDealer = dealer.id;
    expect(dealer.metal_owed).toEqual([{ purity: "k24", label: "24K", weight: G(150), weight_label: "150.000 g" }]);
    const all = await list();
    expect(all.items.length).toBeGreaterThanOrEqual(12);
    expect(new Set(all.items.map((r) => r.status))).toEqual(new Set(["draft", "received", "part_paid", "paid", "cancelled"]));
    expect(all.items.filter((r) => r.overdue)).toHaveLength(1);
    expect(all.items.filter((r) => r.kind === "bullion").length).toBeGreaterThanOrEqual(3);
    // Owed adds up: the suppliers' balances, the page's figure and each bill's.
    const owed = all.items.reduce((sum, r) => sum + r.owed, 0);
    expect(all.stats.owed).toBe(owed);
    expect(s.json.items.reduce((sum, x) => sum + x.owed, 0)).toBe(owed);
    // Finished purchases brought NEW pieces in, tagged, each with its cost.
    const finished = all.items.find((r) => r.kind === "finished" && r.status !== "draft")!;
    const p = await page(finished.id);
    expect(p.lines.every((l) => /^TAG-\d{4}$/.test(l.tag) && l.piece)).toBe(true);
  });

  it("works out every amount, the GST and the total on the server, whatever the browser sends", async () => {
    supplierId = await newSupplier();
    const r = await b.post<Rec<PurchaseData>>(API, { supplier_id: supplierId, kind: "finished", lines: [{ desc: "Test chain", category: "chain", purity: "k22", gross: G(10), net: G(10), rate: 1_150_000, making: 400_000, amount: 1 }], subtotal: 5, tax: 0, total: 5, paid: 99, status: "paid" });
    expect(r.status, r.text).toBe(201);
    // 10 g at ₹11,500 a gram, plus ₹4,000 making: ₹1,19,000, GST 3% ₹3,570.
    expect(r.json.data.lines[0]!.amount).toBe(11_900_000);
    expect(r.json.data).toMatchObject({ subtotal: 11_900_000, tax: 357_000, total: 12_257_000, paid: 0, status: "draft" });
    expect(r.json.data.number).toMatch(/^PB\//);
    // The live total says the same, and names a problem instead of failing.
    const q = await b.post<{ total: number; problem: string | null }>(`${API}/quote`, { kind: "finished", lines: [{ desc: "Test chain", category: "chain", purity: "k22", gross: G(10), net: G(10), rate: 1_150_000, making: 400_000 }, { desc: "" }] });
    expect(q.json.total).toBe(12_257_000);
    expect(q.json.problem).toMatch(/Item 2/);
    // "Other" purchases take the owner's GST rate, from a fixed list.
    const other = await b.post<Rec<PurchaseData>>(API, { supplier_id: supplierId, kind: "other", gst_rate: 18, lines: [{ desc: "Display trays", amount: 500_000 }] });
    expect(other.json.data).toMatchObject({ subtotal: 500_000, tax: 90_000, total: 590_000 });
    expect((await b.post(API, { supplier_id: supplierId, kind: "other", gst_rate: 7, lines: [{ desc: "Display trays", amount: 500_000 }] })).status).toBe(400);
    // Editing a draft keeps the other rate it was saved with.
    const edited = await b.patch<Rec<PurchaseData>>(`${API}/${other.json.id}`, { lines: [{ desc: "Display trays", amount: 600_000 }] });
    expect(edited.json.data).toMatchObject({ subtotal: 600_000, tax: 108_000 });
  });

  it("checks the lines: whole milligrams and paise, net no more than gross, the metal for jewellery", async () => {
    const base = { supplier_id: supplierId, kind: "finished" };
    const line = { desc: "Test ring", category: "ring", purity: "k22", gross: G(5), net: G(4.8), amount: 5_000_000 };
    expect((await b.post(API, { ...base, lines: [{ ...line, net: G(5.2) }] })).json).toMatchObject({ error: expect.stringMatching(/net weight can't be more/) });
    expect((await b.post(API, { ...base, lines: [{ ...line, gross: 5.25 }] })).status).toBe(400);
    expect((await b.post(API, { ...base, lines: [{ ...line, amount: 10.5 }] })).status).toBe(400);
    expect((await b.post(API, { ...base, lines: [{ ...line, purity: "" }] })).status).toBe(400);
    expect((await b.post(API, { ...base, lines: [] })).status).toBe(400);
    expect((await b.post(API, { ...base, lines: [line], date: "2999-01-01" })).status).toBe(400);
    expect((await b.post(API, { supplier_id: "sup_nope", kind: "finished", lines: [line] })).status).toBe(400);
  });

  it("receives finished jewellery as tagged pieces in stock, each with its cost price", async () => {
    const draft = await finishedDraft(supplierId);
    const before = (await b.get<{ total: number }>("/api/jewellery/pieces?limit=1")).json.total;
    const r = await b.post<{ purchase: Rec<PurchaseData>; pieces: { id: string; tag: string }[] }>(`${API}/${draft.id}/receive`);
    expect(r.status, r.text).toBe(200);
    expect(r.json.purchase.data.status).toBe("received");
    expect(r.json.pieces).toHaveLength(2);
    expect((await b.get<{ total: number }>("/api/jewellery/pieces?limit=1")).json.total).toBe(before + 2);
    const [t1, t2] = r.json.pieces.map((x) => x.tag);
    expect(Number(t2!.slice(4))).toBe(Number(t1!.slice(4)) + 1);
    expect(r.json.purchase.data.lines.map((l) => l.tag)).toEqual([t1, t2]);
    // Due on the supplier's terms (10 days).
    expect(r.json.purchase.data.due > draft.data.date).toBe(true);
    const piece = await b.get<{ piece: Rec<Data>; cost: Rec<{ amount: number; supplier: string; date: string }> }>(`/api/jewellery/pieces/${r.json.pieces[1]!.id}`);
    expect(piece.json.piece.data).toMatchObject({ name: "Test earrings with rubies", category: "earrings", purity: "k22", gross: G(8.4), net: G(7.9), stone_weight: G(0.5), status: "in_stock", purchase_id: draft.id, tag: t2, on_site: false });
    expect(piece.json.cost.data).toMatchObject({ amount: draft.data.lines[1]!.amount, supplier: "Test Supplier 1", date: draft.data.date });
    // Received once only, and its items can't change now.
    expect((await b.post(`${API}/${draft.id}/receive`)).status).toBe(409);
    expect((await b.patch(`${API}/${draft.id}`, { lines: [] })).status).toBe(409);
    // Sales sees the piece, never its cost or where it was bought.
    await b.as("sales");
    const seen = await b.get<Data & { piece: Rec<Data> }>(`/api/jewellery/pieces/${r.json.pieces[1]!.id}`);
    expect(seen.status).toBe(200);
    expect(seen.json).not.toHaveProperty("cost");
    expect(seen.json).not.toHaveProperty("margin");
    expect((await b.get<Rec<Data>>(`/api/r/piece/${r.json.pieces[1]!.id}`)).json.data).not.toHaveProperty("purchase_id");
    expect((await b.get<{ items: Data[] }>("/api/jewellery/pieces?limit=500")).json.items.every((x) => !("cost" in x))).toBe(true);
    expect((await b.get("/api/r/cost")).status).toBe(403);
    await b.as("owner");
  });

  it("takes payments up to what's owed, and warns on cash above ₹10,000 to one supplier in a day", async () => {
    const sup = await newSupplier();
    const draft = await finishedDraft(sup);
    const got = (await b.post<{ purchase: Rec<PurchaseData> }>(`${API}/${draft.id}/receive`)).json.purchase;
    const total = got.data.total;
    const over = await b.post<{ error: string }>(`${API}/${got.id}/payments`, { amount: total + 1, mode: "bank", reference: "NEFT 1" });
    expect(over.status).toBe(409);
    expect(over.json.error).toMatch(/more than is owed/);
    expect((await b.post(`${API}/${got.id}/payments`, { amount: 100.5, mode: "bank" })).status).toBe(400);
    expect((await b.post(`${API}/${got.id}/payments`, { amount: 100, mode: "old_gold" })).status).toBe(400);
    // ₹8,000 in cash: no warning. Another ₹5,000 the same day: ₹13,000 in all, warned but taken.
    const a = await b.post<{ purchase: Rec<PurchaseData>; warning: string | null }>(`${API}/${got.id}/payments`, { amount: 800_000, mode: "cash" });
    expect(a.status, a.text).toBe(201);
    expect(a.json.warning).toBeNull();
    expect(a.json.purchase.data.status).toBe("part_paid");
    const c = await b.post<{ purchase: Rec<PurchaseData>; warning: string | null }>(`${API}/${got.id}/payments`, { amount: 500_000, mode: "cash" });
    expect(c.status).toBe(201);
    expect(c.json.warning).toMatch(/40A\(3\)/);
    expect(c.json.purchase.data.paid).toBe(1_300_000);
    // One big cash payment on its own is warned too; a bank transfer never is.
    const sup2 = await newSupplier();
    const d2 = await finishedDraft(sup2);
    await b.post(`${API}/${d2.id}/receive`);
    expect((await b.post<{ warning: string | null }>(`${API}/${d2.id}/payments`, { amount: 1_000_001, mode: "cash" })).json.warning).toMatch(/cash/);
    expect((await b.post<{ warning: string | null }>(`${API}/${d2.id}/payments`, { amount: 5_000_000, mode: "bank" })).json.warning).toBeNull();
    // The rest, paid against the supplier: oldest first, and never more than owed.
    const rest = total - 1_300_000;
    expect((await b.post(`${API}/suppliers/${sup}/payments`, { amount: rest + 1, mode: "bank" })).status).toBe(409);
    const paid = await b.post<{ purchases: { id: string; amount: number }[] }>(`${API}/suppliers/${sup}/payments`, { amount: rest, mode: "bank", reference: "RTGS 2" });
    expect(paid.json.purchases).toEqual([{ id: got.id, number: got.data.number, amount: rest }]);
    expect((await page(got.id)).purchase.data.status).toBe("paid");
    expect((await b.post(`${API}/${got.id}/payments`, { amount: 100, mode: "bank" })).status).toBe(409);
    // The supplier's statement ends at what's owed: nothing.
    const sp = await b.get<{ statement: { closing: number; lines: { debit: number; credit: number }[] }; balance: { owed: number } }>(`${API}/suppliers/${sup}`);
    expect(sp.json.balance.owed).toBe(0);
    expect(sp.json.statement.closing).toBe(0);
    expect(sp.json.statement.lines.filter((l) => l.debit).length).toBe(1);
  });

  it("cancels a received purchase only while its pieces are as they came in, then removes them and their costs", async () => {
    const sup = await newSupplier();
    const draft = await finishedDraft(sup);
    const r = (await b.post<{ purchase: Rec<PurchaseData>; pieces: { id: string }[] }>(`${API}/${draft.id}/receive`)).json;
    const custs = await b.get<{ items: Rec<Data>[] }>("/api/r/customer?limit=1");
    expect((await b.post(`/api/jewellery/pieces/${r.pieces[0]!.id}/reserve`, { customer_id: custs.json.items[0]!.id })).status).toBe(200);
    const held = await b.post<{ error: string }>(`${API}/${draft.id}/cancel`, { reason: "Wrong bill" });
    expect(held.status).toBe(409);
    expect(held.json.error).toMatch(/reserved/);
    expect((await b.post(`/api/jewellery/pieces/${r.pieces[0]!.id}/reserve`, { customer_id: null })).status).toBe(200);
    expect((await b.post(`/api/jewellery/pieces/${r.pieces[1]!.id}/move`, { location: "craftsman", note: "Polishing" })).status).toBe(200);
    expect((await b.post<{ error: string }>(`${API}/${draft.id}/cancel`, {})).json.error).toMatch(/moved/);
    expect((await b.post(`/api/jewellery/pieces/${r.pieces[1]!.id}/move`, { location: "showcase" })).status).toBe(200);
    const done = await b.post<{ purchase: Rec<PurchaseData>; removed: number }>(`${API}/${draft.id}/cancel`, { reason: "Wrong bill" });
    expect(done.status, done.text).toBe(200);
    expect(done.json.removed).toBe(2);
    expect(done.json.purchase.data.status).toBe("cancelled");
    for (const p of r.pieces) expect((await b.get(`/api/r/piece/${p.id}`)).status).toBe(404);
    expect((await b.get<{ items: Data[] }>(`/api/r/cost?parent=${r.pieces[0]!.id}`)).json.items).toHaveLength(0);
    // Paid bills, and anything sold, stay.
    const d2 = await finishedDraft(sup);
    await b.post(`${API}/${d2.id}/receive`);
    await b.post(`${API}/${d2.id}/payments`, { amount: 100_000, mode: "bank" });
    expect((await b.post<{ error: string }>(`${API}/${d2.id}/cancel`, {})).json.error).toMatch(/paid/);
    // A draft just cancels.
    const d3 = await finishedDraft(sup);
    expect((await b.post<{ purchase: Rec<PurchaseData> }>(`${API}/${d3.id}/cancel`, {})).json.purchase.data.status).toBe("cancelled");
  });

  it("adds up the metal in hand: bullion bought, metal given, job work out and back, old gold", async () => {
    const start = await metal();
    expect(row(start.rows, "k24").bought).toBeGreaterThan(0);
    // 10 g of 24K bought for money, 20 g on metal terms.
    const sup = await newSupplier({ kind: "bullion" });
    const bought = (await b.post<Rec<PurchaseData>>(API, { supplier_id: sup, kind: "bullion", lines: [{ desc: "24K bar, 10 g", purity: "k24", net: G(10), rate: 1_280_000 }] })).json;
    expect(bought.data.lines[0]).toMatchObject({ gross: G(10), amount: 12_800_000 });
    await b.post(`${API}/${bought.id}/receive`);
    const terms = (await b.post<Rec<PurchaseData>>(API, { supplier_id: sup, kind: "bullion", lines: [{ desc: "24K bars, unfixed", purity: "k24", net: G(20) }] })).json;
    expect(terms.data.total).toBe(0);
    await b.post(`${API}/${terms.id}/receive`);
    let p = await page(terms.id);
    expect(p.metal_owed).toMatchObject([{ purity: "k24", weight: G(20) }]);
    expect(p.purchase.data.status).toBe("received");
    // Metal given back: no more than owed, and only the purity owed.
    expect((await b.post(`${API}/${terms.id}/metal`, { purity: "k24", weight: G(25) })).status).toBe(409);
    expect((await b.post(`${API}/${terms.id}/metal`, { purity: "k22", weight: G(5) })).status).toBe(409);
    expect((await b.post(`${API}/${bought.id}/metal`, { purity: "k24", weight: G(1) })).status).toBe(409);
    expect((await b.post(`${API}/${terms.id}/metal`, { purity: "k24", weight: G(8) })).status).toBe(201);
    p = await page(terms.id);
    expect(p.metal_owed).toMatchObject([{ purity: "k24", weight: G(12) }]);
    expect(p.purchase.data.status).toBe("part_paid");
    const sups = await b.get<{ items: { id: string; metal_owed: { weight: number }[] }[] }>(`${API}/suppliers`);
    expect(sups.json.items.find((x) => x.id === sup)!.metal_owed[0]!.weight).toBe(G(12));
    // A job issues 22K to a craftsman.
    const crafts = await b.get<{ items: Rec<Data>[] }>("/api/r/craftsman?limit=1");
    const job = await b.post<Rec<Data>>("/api/jewellery/jobs", { craftsman_id: crafts.json.items[0]!.id, work: "casting", description: "Test casting", purity: "k22", metal_issued: G(7) });
    expect(job.status, job.text).toBe(201);
    const after = await metal();
    const k24a = row(start.rows, "k24");
    const k24b = row(after.rows, "k24");
    expect(k24b.bought - k24a.bought).toBe(G(30));
    expect(k24b.given - k24a.given).toBe(G(8));
    expect(k24b.in_hand - k24a.in_hand).toBe(G(22));
    expect(row(after.rows, "k22").issued - row(start.rows, "k22").issued).toBe(G(7));
    expect(row(after.rows, "k22").in_hand - row(start.rows, "k22").in_hand).toBe(-G(7));
    // Each row adds up, and old gold bought counts its pure gold as 24K.
    for (const x of after.rows) expect(x.in_hand).toBe(x.bought - x.given - x.issued + x.returned + x.old_gold);
    const og = await b.get<{ items: Rec<{ fine: number }>[] }>("/api/r/oldgold?limit=500");
    expect(k24b.old_gold).toBe(og.json.items.filter((x) => x.status !== "cancelled").reduce((s, x) => s + x.data.fine, 0));
  });

  it("splits the GST by state: CGST and SGST within Telangana, IGST from Mumbai", async () => {
    const all = await list();
    const mumbai = all.items.find((r) => r.supplier_name === "Mehta Gold Ornaments" && r.status !== "draft")!;
    const local = all.items.find((r) => r.supplier_name === "Nizam Jewel Manufacturers")!;
    const m = await page(mumbai.id);
    expect(m.gst.same_state).toBe(false);
    expect(m.gst.split.igst).toBe(m.purchase.data.tax);
    const l = await page(local.id);
    expect(l.gst.same_state).toBe(true);
    expect(l.gst.split.cgst + l.gst.split.sgst).toBe(l.purchase.data.tax);
    expect(l.gst.rate).toBe(3);
  });

  it("puts bills due in three days and overdue ones into Needs a person, once", async () => {
    const n = await purchasesDue(env);
    expect(n).toBeGreaterThanOrEqual(2);
    expect(await purchasesDue(env)).toBe(0);
    const q = await b.get<{ items: { kind: string; title: string; entity: string }[] }>("/api/queue");
    const mine = q.json.items.filter((x) => x.entity === "purchase");
    expect(mine.some((x) => x.kind === "purchase_overdue" && /Nizam Jewel Manufacturers/.test(x.title))).toBe(true);
    expect(mine.some((x) => x.kind === "purchase_due")).toBe(true);
  });

  it("keeps generic writes to purchases to their notes, and checks suppliers' GSTINs", async () => {
    expect((await b.post("/api/r/purchase", { supplier_id: supplierId, date: "2026-01-01", kind: "other" })).status).toBe(403);
    const any = (await list()).items.find((r) => r.status === "paid")!;
    expect((await b.patch(`/api/r/purchase/${any.id}`, { notes: "Checked against the ledger" })).status).toBe(200);
    expect((await b.patch(`/api/r/purchase/${any.id}`, { bill_no: "X-1" })).status).toBe(409);
    expect((await b.del(`/api/r/purchase/${any.id}`)).status).toBe(409);
    const bad = await b.post<{ error: string; field: string }>("/api/r/supplier", { name: "Typo Traders", kind: "other", gstin: `36AAGFS4127L1Z${checkDigit("36AAGFS4127L1Z") === "A" ? "B" : "A"}` });
    expect(bad.status).toBe(400);
    expect(bad.json.field).toBe("gstin");
    const good = await b.post<Rec<{ pan: string }>>("/api/r/supplier", { name: "Tidy Traders", kind: "other", gstin: "36aagfs4127l1z" + checkDigit("36AAGFS4127L1Z").toLowerCase() });
    expect(good.status, good.text).toBe(201);
    expect(good.json.data.pan).toBe("AAGFS4127L");
    expect((await b.del(`/api/r/supplier/${bullionDealer}`)).status).toBe(409);
    expect((await b.del(`/api/r/supplier/${good.json.id}`)).status).toBe(200);
  });

  it("is for the owner and accounts only: Sales and craftsmen get nothing", async () => {
    await b.as("accounts");
    expect((await b.get(API)).status).toBe(200);
    expect((await b.get(`${API}/suppliers`)).status).toBe(200);
    expect((await b.get(`${API}/metal`)).status).toBe(200);
    const one = (await list()).items[0]!;
    for (const role of ["sales", "craftsman"]) {
      await b.as(role);
      for (const path of [API, `${API}/suppliers`, `${API}/suppliers/${one.supplier_id}`, `${API}/${one.id}`, `${API}/metal`, "/api/r/purchase", "/api/r/supplier", "/api/export/purchase"]) expect((await b.get(path)).status, `${role} ${path}`).toBe(403);
      expect((await b.post(API, { supplier_id: one.supplier_id, kind: "other", lines: [{ desc: "x", amount: 100 }] })).status).toBe(403);
      expect((await b.post(`${API}/${one.id}/payments`, { amount: 100, mode: "bank" })).status).toBe(403);
    }
    await b.as("owner");
  });

  it("switched off, its routes are closed and the catalogue carries on, pieces it brought in included", async () => {
    const finished = (await list()).items.find((r) => r.kind === "finished" && r.status === "paid")!;
    const pieceId = (await page(finished.id)).lines[0]!.piece!.id;
    const modules = productOf("jewellery").modules.map((m) => m.id).filter((m) => m !== "purchases");
    expect((await b.put("/api/admin/settings/modules", { on: modules })).status).toBe(200);
    expect((await b.get(API)).status).toBe(403);
    expect((await b.get(`${API}/suppliers`)).status).toBe(403);
    expect((await b.get("/api/r/purchase")).status).toBe(403);
    expect(await purchasesDue(env)).toBe(0);
    expect((await b.get("/api/jewellery/pieces")).status).toBe(200);
    const p = await b.get<{ piece: Rec<Data>; cost: unknown }>(`/api/jewellery/pieces/${pieceId}`);
    expect(p.status).toBe(200);
    expect(p.json.cost).toBeTruthy();
    expect((await b.get<Rec<Data>>(`/api/r/piece/${pieceId}`)).json.data).not.toHaveProperty("purchase_id");
    expect((await b.get("/api/jewellery/stock")).status).toBe(200);
    expect((await b.get("/api/jewellery/today")).status).toBe(200);
    expect((await b.put("/api/admin/settings/modules", { on: productOf("jewellery").modules.map((m) => m.id) })).status).toBe(200);
    expect((await b.get(API)).status).toBe(200);
  });
});

function checkDigit(first14: string): string {
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = chars.indexOf(first14[i]!) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return chars[(36 - (sum % 36)) % 36]!;
}
