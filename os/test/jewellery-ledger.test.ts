// Jewellery OS's accounts and GST: the day book adds up to the payments,
// the cash close's sums and its one-close-a-day rule, the alert on a
// difference above ₹500, the metal ledger's opening + in − out = closing,
// the GST summary from bills made here (3% split into CGST and SGST, job
// work at 5%), the exports, the demo closes, generic writes, who may see
// it and the module switched off.
import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Rec } from "../shared/schema.ts";
import { productOf } from "../shared/products.ts";
import { addDays } from "../shared/dates.ts";
import { closeSums, dayBookTotals, metalLedger, rowTaxes, hsnSummary, withRunning, type DayBookEntry } from "../shared/products/jewellery/ledger.ts";
type Data = Record<string, unknown>;
const API = "/api/jewellery/ledger";
interface Entry extends DayBookEntry {
  running: number;
}
interface DayBook {
  from: string;
  to: string;
  items: Entry[];
  totals: { money_in: number; money_out: number; net: number; settled_other: number; count: number };
  days: { date: string; in: number; out: number }[];
  stores: { id: string; name: string; main: boolean }[] | null;
}
interface CloseRow {
  id: string;
  date: string;
  store: string;
  opening: number;
  cash_in: number;
  cash_out: number;
  expected: number;
  counted: number;
  difference: number;
  alert: boolean;
  note: string;
  closed_by: string;
}
interface CloseView {
  date: string;
  store: string;
  cash_in: number;
  paid_out_recorded: number;
  suggested_opening: number;
  suggested_from: { date: string } | null;
  close: CloseRow | null;
  recent: CloseRow[];
  stores: { id: string; name: string; main: boolean }[] | null;
}
interface MetalRow {
  purity: string;
  opening: number;
  in: number;
  out: number;
  closing: number;
  in_lines: { kind: string; weight: number }[];
  out_lines: { kind: string; weight: number }[];
}
interface Gst {
  outward: { hsn: { hsn: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number; bills: number }[]; totals: { taxable: number; tax: number; count: number }; b2b: { count: number }; b2c: { count: number } };
  inward: { tax: number; count: number };
  refunds: { tax: number };
  net: { output: number; input: number; payable: number };
}
describe("Jewellery OS accounts and GST", () => {
  const { env } = makeEnv("jewellery");
  const b = browser(env);
  let today = "";
  let main = "";
  let second = "";
  const view = async (q: string) => {
    const r = await b.get<CloseView>(`${API}/close${q}`);
    expect(r.status, r.text).toBe(200);
    return r.json;
  };
  beforeAll(async () => {
    await b.get("/api/boot");
    await b.as("owner");
    const d = await b.get<DayBook>(`${API}/daybook`);
    today = d.json.to;
    main = d.json.stores?.find((s) => s.main)?.id ?? "";
    second = d.json.stores?.find((s) => !s.main)?.id ?? "";
  });

  it("the pure sums: running totals, a close's expected cash and difference, the metal ledger, a bill's tax by row", () => {
    const e = (over: Partial<DayBookEntry>): DayBookEntry => ({ id: Math.random().toString(36), date: "2026-11-02", at: "", kind: "bill", dir: "in", mode: "cash", amount: 0, money: true, party: "", ref: "", entity: "invoice", entity_id: "x", store: "", note: "", ...over });
    const es = [e({ amount: 50_000 }), e({ amount: 20_000, mode: "upi" }), e({ amount: 30_000, mode: "old_gold", money: false }), e({ amount: 15_000, dir: "out", kind: "supplier" })];
    const t = dayBookTotals(es);
    expect([t.money_in, t.money_out, t.net, t.settled_other]).toEqual([70_000, 15_000, 55_000, 30_000]);
    expect(withRunning(es).at(-1)!.running).toBe(55_000);
    expect(closeSums({ opening: 2_000_000, cash_in: 500_000, cash_out: 100_000, counted: 2_399_000 })).toMatchObject({ expected: 2_400_000, difference: -1000, alert: false });
    expect(closeSums({ opening: 0, cash_in: 100_000, cash_out: 0, counted: 49_900 }).alert).toBe(true);
    expect(closeSums({ opening: 0, cash_in: 100_000, cash_out: 0, counted: 150_000 }).alert).toBe(false);
    const rows = metalLedger([{ date: "2026-10-01", purity: "k22", kind: "bullion", weight: 100_000 }, { date: "2026-11-02", purity: "k22", kind: "sold", weight: 12_000 }, { date: "2026-11-03", purity: "k22", kind: "old_gold", weight: 5_000, fine: 4_300 }, { date: "2026-12-01", purity: "k22", kind: "sold", weight: 1 }], "2026-11-01", "2026-11-30");
    expect(rows[0]).toMatchObject({ opening: 100_000, in: 5_000, out: 12_000, closing: 93_000, old_gold_fine: 4_300, closing_fine: Math.round((93_000 * 916) / 1000) });
    const tax = rowTaxes([{ hsn: "7113", qty: 1, rate: 1_000_001, tax: 3 }, { hsn: "998892", qty: 1, rate: 200_000, tax: 5 }], 0, true);
    expect(tax[0]).toMatchObject({ taxable: 1_000_001, cgst: 15_000, sgst: 15_000, igst: 0 });
    expect(tax[1]).toMatchObject({ taxable: 200_000, cgst: 5_000, sgst: 5_000 });
    expect(rowTaxes([{ hsn: "7113", qty: 1, rate: 100_000, tax: 3 }], 0, false)[0]).toMatchObject({ cgst: 0, sgst: 0, igst: 3000 });
    expect(hsnSummary([{ id: "a", b2b: false, rows: tax }, { id: "b", b2b: false, rows: [tax[0]!] }]).find((h) => h.hsn === "7113")!.bills).toBe(2);
  });

  it("the day book holds every payment in the range, and its totals and running total add up", async () => {
    const from = addDays(today, -40);
    const d = await b.get<DayBook>(`${API}/daybook?from=${from}&to=${today}`);
    expect(d.status, d.text).toBe(200);
    const pays = await b.get<{ items: Rec<{ amount: number; mode: string; date: string }>[] }>(`/api/r/payment?from=${from}&to=${today}&limit=2000`);
    const bills = d.json.items.filter((e) => e.kind === "bill");
    expect(bills).toHaveLength(pays.json.items.length);
    expect(bills.reduce((s, e) => s + e.amount, 0)).toBe(pays.json.items.reduce((s, p) => s + p.data.amount, 0));
    const money = (dir: string) => d.json.items.filter((e) => e.money && e.dir === dir).reduce((s, e) => s + e.amount, 0);
    expect(d.json.totals.money_in).toBe(money("in"));
    expect(d.json.totals.money_out).toBe(money("out"));
    expect(d.json.items.at(-1)!.running).toBe(d.json.totals.net);
    expect(d.json.days.reduce((s, x) => s + x.in, 0)).toBe(d.json.totals.money_in);
    expect(new Set(d.json.items.map((e) => e.kind))).toContain("instalment");
    expect(d.json.items.some((e) => e.kind === "supplier")).toBe(true);
    // Filters: by kind and by store.
    const only = await b.get<DayBook>(`${API}/daybook?from=${from}&to=${today}&kind=supplier`);
    expect(only.json.items.every((e) => e.kind === "supplier")).toBe(true);
    if (second) {
      const at = await b.get<DayBook>(`${API}/daybook?from=${from}&to=${today}&store=${second}`);
      expect(at.json.items.length).toBeGreaterThan(0);
      expect(at.json.items.every((e) => e.store === second)).toBe(true);
    }
    expect((await b.get(`${API}/daybook?kind=nonsense`)).status).toBe(400);
    expect((await b.get(`${API}/daybook?from=${today}&to=${addDays(today, -3)}`)).status).toBe(400);
    const file = await b.get(`${API}/daybook/csv?from=${from}&to=${today}`);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toContain("text/csv");
    expect(file.text).toContain("Running total");
  });

  it("seeds cash closes for most of the last 30 days, two small differences and one above ₹500 in Needs a person", async () => {
    const v = await view(main ? `?store=${main}` : "");
    expect(v.recent.length).toBeGreaterThanOrEqual(15);
    const all = [...v.recent, ...(second ? (await view(`?store=${second}`)).recent : [])];
    const diffs = all.filter((c) => c.difference !== 0);
    expect(diffs).toHaveLength(3);
    expect(diffs.filter((c) => c.alert)).toHaveLength(1);
    expect(diffs.find((c) => c.alert)!.note.length).toBeGreaterThan(10);
    for (const c of all) expect(c.expected).toBe(c.opening + c.cash_in - c.cash_out);
    // Yesterday's count is today's opening.
    const yesterday = v.recent[0]!;
    expect(v.suggested_opening).toBe(yesterday.counted);
    const q = await b.get<{ items: { title: string; entity: string }[] }>("/api/queue");
    expect(q.json.items.some((i) => i.entity === "dayclose" && /short/.test(i.title))).toBe(true);
  });

  it("closes a day: expected is opening + cash taken − cash paid out, the difference is kept, one close a day", async () => {
    const store = main;
    const before = await view(store ? `?store=${store}` : "");
    expect(before.close).toBeNull();
    // A cash payment today at the main store, through a bill.
    const custs = await b.get<{ items: Rec<Data>[] }>("/api/r/customer?limit=1");
    const bill = await b.post<{ invoice: Rec<Data> }>("/api/jewellery/bills", { customer_id: custs.json.items[0]!.id, lines: [{ desc: "Plain 22K ring", category: "ring", purity: "k22", net: 4000 }], ...(store ? { branch_id: store } : {}) });
    expect(bill.status, bill.text).toBe(201);
    const pay = await b.post(`/api/jewellery/bills/${bill.json.invoice.id}/payments`, { amount: 500_000, mode: "cash" });
    expect(pay.status, pay.text).toBe(201);
    const v = await view(store ? `?store=${store}` : "");
    expect(v.cash_in).toBe(before.cash_in + 500_000);
    const opening = v.suggested_opening;
    const expected = opening + v.cash_in - v.paid_out_recorded - 30_000;
    expect((await b.post(`${API}/close`, { date: today, store, counted: -5 })).status).toBe(400);
    const r = await b.post<{ close: Rec<CloseRow>; sums: { expected: number; difference: number; alert: boolean }; queued: boolean }>(`${API}/close`, { date: today, store, paid_out_other: 30_000, counted: expected - 20_000 });
    expect(r.status, r.text).toBe(201);
    expect(r.json.sums).toMatchObject({ expected, difference: -20_000, alert: false });
    expect(r.json.queued).toBe(false);
    const after = await view(store ? `?store=${store}` : "");
    expect(after.close).toMatchObject({ opening, expected, counted: expected - 20_000, difference: -20_000, closed_by: expect.any(String) });
    expect(after.close!.closed_by.length).toBeGreaterThan(0);
    const again = await b.post(`${API}/close`, { date: today, store, counted: 100 });
    expect(again.status).toBe(409);
    expect((await b.post(`${API}/close`, { date: addDays(today, 1), store, counted: 100 })).status).toBe(400);
  });

  it("a difference above ₹500 needs a note and goes to Needs a person", async () => {
    // A day nobody closed: the first open-or-not day in the last 30 without a close.
    const store = second || main;
    const recent = (await view(store ? `?store=${store}` : "")).recent.map((c) => c.date);
    let date = "";
    for (let i = 2; i < 30 && !date; i++) if (!recent.includes(addDays(today, -i))) date = addDays(today, -i);
    expect(date).not.toBe("");
    const v = await view(`?date=${date}${store ? `&store=${store}` : ""}`);
    expect(v.close).toBeNull();
    const expected = v.suggested_opening + v.cash_in - v.paid_out_recorded;
    const noNote = await b.post(`${API}/close`, { date, store, counted: expected + 60_000 });
    expect(noNote.status).toBe(400);
    const r = await b.post<{ sums: { difference: number; alert: boolean }; queued: boolean; close: Rec<Data> }>(`${API}/close`, { date, store, counted: expected + 60_000, note: "Counted twice; a customer's change not given." });
    expect(r.status, r.text).toBe(201);
    expect(r.json.sums).toMatchObject({ difference: 60_000, alert: true });
    expect(r.json.queued).toBe(true);
    const q = await b.get<{ items: { title: string; entity_id: string }[] }>("/api/queue");
    expect(q.json.items.some((i) => i.entity_id === r.json.close.id && /₹600 over/.test(i.title))).toBe(true);
  });

  it("generic writes can't make or change a close's figures, only its note", async () => {
    const v = await view(main ? `?store=${main}` : "");
    const id = v.recent[1]!.id;
    expect((await b.post("/api/r/dayclose", { date: today, counted: 100 })).status).toBe(403);
    expect((await b.patch(`/api/r/dayclose/${id}`, { counted: 1 })).status).toBe(409);
    const ok = await b.patch<Rec<CloseRow>>(`/api/r/dayclose/${id}`, { note: "Checked by Nandini." });
    expect(ok.status, ok.text).toBe(200);
    expect(ok.json.data.note).toBe("Checked by Nandini.");
    expect(ok.json.data.difference).toBe(v.recent[1]!.difference);
  });

  it("the metal ledger: opening + in − out = closing for every purity, and one range's closing is the next one's opening", async () => {
    const mid = addDays(today, -20);
    const a = await b.get<{ rows: MetalRow[]; fine: { closing: number } }>(`${API}/metal?from=${addDays(today, -60)}&to=${mid}`);
    const c = await b.get<{ rows: MetalRow[]; craftsmen: unknown[]; suppliers: { metal: unknown[] }[] }>(`${API}/metal?from=${addDays(mid, 1)}&to=${today}`);
    expect(a.status, a.text).toBe(200);
    expect(c.json.rows.length).toBeGreaterThan(0);
    for (const r of [...a.json.rows, ...c.json.rows]) {
      expect(r.opening + r.in - r.out, r.purity).toBe(r.closing);
      expect(r.in_lines.reduce((s, l) => s + l.weight, 0)).toBe(r.in);
      expect(r.out_lines.reduce((s, l) => s + l.weight, 0)).toBe(r.out);
    }
    for (const r of c.json.rows) expect(r.opening, r.purity).toBe(a.json.rows.find((x) => x.purity === r.purity)?.closing ?? 0);
    const sold = c.json.rows.flatMap((r) => r.out_lines).filter((l) => l.kind === "sold");
    expect(sold.length).toBeGreaterThan(0);
    expect(c.json.suppliers.length).toBeGreaterThan(0);
  });

  it("the GST summary: a jewellery bill at 3% split into CGST and SGST, job work at 5%, by HSN", async () => {
    const month = today.slice(0, 7);
    const g0 = (await b.get<Gst>(`${API}/gst?month=${month}`)).json;
    const custs = await b.get<{ items: Rec<Data>[] }>("/api/r/customer?limit=2");
    const made = await b.post<{ invoice: Rec<{ items: { hsn: string; qty: number; rate: number; tax: number }[] }> }>("/api/jewellery/bills", {
      customer_id: custs.json.items[1]!.id,
      lines: [
        { desc: "Plain 22K bangle", category: "bangle", purity: "k22", net: 12_000 },
        { desc: "Chain made from their gold", category: "chain", purity: "k22", net: 8_000, own_metal: true },
      ],
    });
    expect(made.status, made.text).toBe(201);
    const issued = await b.post<{ invoice: Rec<{ items: { hsn: string; qty: number; rate: number; tax: number }[] }> }>(`/api/jewellery/bills/${made.json.invoice.id}/issue`);
    expect(issued.status, issued.text).toBe(200);
    const rows = rowTaxes(issued.json.invoice.data.items, 0, true);
    const want = (hsn: string) => rows.filter((r) => r.hsn === hsn);
    expect(want("7113").every((r) => r.rate === 3)).toBe(true);
    expect(want("998892").length).toBe(1);
    expect(want("998892")[0]!.rate).toBe(5);
    const g1 = (await b.get<Gst>(`${API}/gst?month=${month}`)).json;
    const grp = (g: Gst, hsn: string, rate: number) => g.outward.hsn.find((h) => h.hsn === hsn && h.rate === rate) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0, bills: 0 };
    for (const [hsn, rate] of [["7113", 3], ["998892", 5]] as const) {
      const delta = (k: "taxable" | "cgst" | "sgst") => grp(g1, hsn, rate)[k] - grp(g0, hsn, rate)[k];
      expect(delta("taxable")).toBe(want(hsn).reduce((s, r) => s + r.taxable, 0));
      expect(delta("cgst")).toBe(want(hsn).reduce((s, r) => s + r.cgst, 0));
      expect(delta("sgst")).toBe(want(hsn).reduce((s, r) => s + r.sgst, 0));
      expect(Math.abs(delta("cgst") - delta("sgst"))).toBeLessThanOrEqual(want(hsn).length);
      expect(grp(g1, hsn, rate).bills - grp(g0, hsn, rate).bills).toBe(1);
    }
    expect(grp(g1, "998892", 5).cgst).toBe(Math.round((grp(g1, "998892", 5).taxable * 5) / 200));
    expect(g1.outward.totals.count).toBe(g0.outward.totals.count + 1);
    expect(g1.outward.b2c.count).toBe(g0.outward.b2c.count + 1);
    expect(g1.net.payable).toBe(g1.net.output - g1.net.input);
    expect(g1.net.output).toBe(g1.outward.totals.tax - g1.refunds.tax);
    expect((await b.get(`${API}/gst?month=2099-01`)).status).toBe(400);
    const file = await b.get(`${API}/gst/csv?month=${month}`);
    expect(file.status).toBe(200);
    expect(file.text).toContain("Not a filing");
    const xml = await b.get(`${API}/export/sales.xml?month=${month}`);
    expect(xml.status).toBe(200);
    expect(xml.text).toContain('VCHTYPE="Sales"');
    expect((await b.get(`${API}/export/purchases.xml?month=${month}`)).text).toContain("<ENVELOPE>");
    expect((await b.get(`${API}/export/receipts.csv?month=${month}`)).text).toContain("Receipt");
    expect((await b.get(`${API}/export/nothing?month=${month}`)).status).toBe(404);
  });

  it("is for the owner and accounts: Sales and craftsmen get a 403", async () => {
    await b.as("accounts");
    for (const p of ["/daybook", "/close", "/metal", "/gst", "/gst/csv", "/daybook/csv"]) expect((await b.get(`${API}${p}`)).status, p).toBe(200);
    for (const role of ["sales", "craftsman"]) {
      await b.as(role);
      for (const p of ["/daybook", "/close", "/metal", "/gst", "/gst/csv", "/daybook/csv", "/export/sales.xml"]) expect((await b.get(`${API}${p}`)).status, `${role} ${p}`).toBe(403);
      expect((await b.post(`${API}/close`, { date: today, counted: 100 })).status).toBe(403);
      expect((await b.get("/api/r/dayclose")).status).toBe(403);
    }
    await b.as("owner");
  });

  it("switched off, its routes are closed and the rest of the studio carries on", async () => {
    const modules = productOf("jewellery").modules.map((m) => m.id).filter((m) => m !== "ledger");
    expect((await b.put("/api/admin/settings/modules", { on: modules })).status).toBe(200);
    for (const p of ["/daybook", "/close", "/metal", "/gst"]) expect((await b.get(`${API}${p}`)).status, p).toBe(403);
    expect((await b.get("/api/r/dayclose")).status).toBe(403);
    expect((await b.get("/api/jewellery/today")).status).toBe(200);
    expect((await b.get("/api/billing/summary")).status).toBe(200);
    expect((await b.get("/api/jewellery/purchases")).status).toBe(200);
    expect((await b.put("/api/admin/settings/modules", { on: productOf("jewellery").modules.map((m) => m.id) })).status).toBe(200);
    expect((await b.get(`${API}/daybook`)).status).toBe(200);
  });
});
