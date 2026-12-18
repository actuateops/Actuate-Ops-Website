// Jewellery OS's tags and stock checks: the Code 128 B encoder against
// reference encodings, the demo's checks, starting a check (the snapshot of
// what should be on the shelves, one open check per store), scanning (found,
// already counted, and each reason a scan isn't expected), undo, finishing
// with what's missing and its "Needs a person" item, the tags list without
// prices, who may do what, generic writes, and the module switched off.
import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Rec } from "../shared/schema.ts";
import { productOf } from "../shared/products.ts";
import { barsPath, checkSymbol, code128B, fitsCode128B, QUIET, START_B, symbolWidths, toBits } from "../shared/products/jewellery/barcode.ts";

type Data = Record<string, unknown>;
interface Lite {
  id: string;
  name: string;
  code: string;
  main: boolean;
}
interface Row {
  id: string;
  number: string;
  status: string;
  scope: string;
  store: Lite | null;
  counts: { expected: number; seen: number; missing: number; extra: number };
}
interface Detail {
  check: Row;
  note: string;
  by_category: { category: string; expected: number; seen: number; missing: number }[];
  missing: { piece_id: string; tag: string; name: string; category: string; place: string; touched: string }[];
  extra: { code: string; tag: string; why: string; why_text: string }[];
  can_scan: boolean;
  can_finish: boolean;
}
interface Scan {
  result: "found" | "already" | "extra";
  expected: boolean;
  why: string | null;
  message: string;
  piece: { id: string; tag: string; name: string; purity_label: string; net_label: string } | null;
}
interface List {
  open: Row[];
  past: Row[];
  can_start: boolean;
  stores: (Lite & { counting: boolean })[] | null;
}
type PieceRow = Rec<{ tag: string; name: string; status: string; category: string; location: string; huid: string }> & { store?: Lite | null; on_the_way?: { number: string } | null };

/** Every bar-and-space pattern from the Code 128 table, for a few symbols (value: pattern). */
const REFERENCE: Record<number, string> = {
  0: "11011001100",
  16: "10011101100", // "0"
  33: "10100011000", // "A"
  40: "11000101000", // "H"
  52: "11011100010", // "T"
  65: "10010110000", // "a"
  73: "10000110100", // "i"
  84: "10011110100", // "t"
  95: "10111101000", // DEL in set B
  100: "10111101110",
  102: "11110101110",
  103: "11010000100", // Start A
  104: "11010010000", // Start B
  105: "11010011100", // Start C
  106: "1100011101011", // the stop pattern, with its final bar
};

describe("Code 128 B", () => {
  it("matches the reference patterns for each symbol, and every symbol is 11 modules", () => {
    for (const [v, bits] of Object.entries(REFERENCE)) expect(toBits(symbolWidths(Number(v))), `symbol ${v}`).toBe(bits);
    for (let v = 0; v <= 105; v++) {
      const w = symbolWidths(v);
      expect(w.length).toBe(6);
      expect(w.reduce((s, x) => s + x, 0)).toBe(11);
      // Bars add up to an even number of modules, spaces to an odd one.
      expect((w[0]! + w[2]! + w[4]!) % 2).toBe(0);
    }
    expect(symbolWidths(106).reduce((s, x) => s + x, 0)).toBe(13);
    expect(() => symbolWidths(107)).toThrow();
  });
  it("works out the check symbol: PJJ123C is 54 after Start A (the standard's worked example), 55 after Start B", () => {
    const values = [..."PJJ123C"].map((ch) => ch.charCodeAt(0) - 32);
    expect(checkSymbol(103, values)).toBe(54);
    expect(checkSymbol(START_B, values)).toBe(55);
    expect(code128B("PJJ123C").check).toBe(55);
  });
  it("encodes a whole barcode: start B, the characters, the check symbol and the stop", () => {
    // "Hi": 104 + 40×1 + 73×2 = 290, and 290 mod 103 is 84.
    const hi = code128B("Hi");
    expect(hi.symbols).toEqual([104, 40, 73, 84, 106]);
    expect(toBits(hi.widths)).toBe("11010010000" + "11000101000" + "10000110100" + "10011110100" + "1100011101011");
    expect(hi.modules).toBe(11 * 4 + 13 + 2 * QUIET);
  });
  it("encodes tags and HUIDs, and reads back to the same text", () => {
    const table = new Map(Array.from({ length: 107 }, (_x, v) => [toBits(symbolWidths(v)), v]));
    for (const text of ["TAG-0042", "TAG-0001", "AB12CD", "huid 7x"]) {
      const c = code128B(text);
      expect(c.symbols[0]).toBe(START_B);
      expect(c.symbols.at(-1)).toBe(106);
      expect(c.modules).toBe(11 * (text.length + 2) + 13 + 2 * QUIET);
      const bits = toBits(c.widths);
      const values: number[] = [];
      for (let i = 0; i < bits.length - 13; i += 11) values.push(table.get(bits.slice(i, i + 11))!);
      expect(table.get(bits.slice(-13))).toBe(106);
      expect(values[0]).toBe(START_B);
      expect(String.fromCharCode(...values.slice(1, -1).map((v) => v + 32))).toBe(text);
      expect(values.at(-1)).toBe(checkSymbol(START_B, values.slice(1, -1)));
    }
    expect(code128B("TAG-0042").check).toBe(checkSymbol(104, [52, 33, 39, 13, 16, 16, 20, 18]));
  });
  it("draws one rectangle a bar, starting after the quiet zone, and refuses what set B can't hold", () => {
    const c = code128B("TAG-0042");
    const path = barsPath(c.widths, 40);
    expect(path.match(/M/g)?.length).toBe(c.widths.filter((_w, i) => i % 2 === 0).length);
    expect(path.startsWith(`M${QUIET} 0h2v40h-2z`)).toBe(true);
    expect(fitsCode128B("TAG-0042")).toBe(true);
    expect(fitsCode128B("₹")).toBe(false);
    expect(fitsCode128B("")).toBe(false);
    expect(() => code128B("é")).toThrow();
  });
});

const { env } = makeEnv("jewellery");
const b = browser(env);
const list = async () => (await b.get<List>("/api/jewellery/stocktake")).json;
const piecesAt = async (store: string) => (await b.get<{ items: PieceRow[] }>(`/api/jewellery/pieces?branch=${store}&limit=500`)).json.items;

describe("Jewellery OS stock checks", () => {
  let bh: Lite;
  let jh: Lite;
  beforeAll(async () => {
    await b.get("/api/boot");
    await b.as("owner");
    const s = await list();
    bh = s.stores!.find((x) => x.code === "BH")!;
    jh = s.stores!.find((x) => x.code === "JH")!;
  });

  it("seeds two finished checks at the main store and one counting at the second", async () => {
    const s = await list();
    expect(s.past.filter((r) => r.store?.id === bh.id && r.status === "closed").length).toBe(2);
    const [recent, older] = s.past;
    expect(recent!.counts.missing).toBe(2);
    expect(recent!.counts.extra).toBe(1);
    expect(older!.counts.missing).toBe(0);
    expect(older!.counts.seen).toBe(older!.counts.expected);
    const d = (await b.get<Detail>(`/api/jewellery/stocktake/checks/${recent!.id}`)).json;
    expect(d.missing.length).toBe(2);
    expect(d.note).toContain("found the next morning");
    for (const m of d.missing) expect(d.note).toContain(m.tag);
    expect(s.open.length).toBe(1);
    const open = s.open[0]!;
    expect(open.store?.id).toBe(jh.id);
    const share = open.counts.seen / open.counts.expected;
    expect(share).toBeGreaterThan(0.55);
    expect(share).toBeLessThan(0.75);
    expect(open.counts.extra).toBe(1);
    expect(s.stores!.find((x) => x.id === jh.id)!.counting).toBe(true);
    // The numbers are the studio's own: SC/<year>/0001 onwards.
    expect(open.number).toMatch(/^SC\/\d{2}-\d{2}\/\d{4}$/);
  });

  let check: Detail;
  it("starts a check with a snapshot of what should be on the shelves, one open check per store", async () => {
    await b.as("sales");
    const r = await b.post<Detail & { message: string }>("/api/jewellery/stocktake/checks", { branch_id: bh.id, scope: "ring" });
    expect(r.status, r.text).toBe(201);
    check = r.json;
    expect(check.check.status).toBe("open");
    expect(check.check.scope).toBe("ring");
    expect(check.can_scan).toBe(true);
    // Rings in stock or reserved at Banjara Hills, not on the way, not with a craftsman or out on approval.
    await b.as("owner");
    const want = (await piecesAt(bh.id)).filter((p) => p.data.category === "ring" && ["in_stock", "reserved"].includes(p.data.status) && !p.on_the_way && !["craftsman", "approval"].includes(p.data.location));
    await b.as("sales");
    expect(want.length).toBeGreaterThan(1);
    expect(check.check.counts.expected).toBe(want.length);
    expect(check.missing.map((m) => m.tag).sort()).toEqual(want.map((p) => p.data.tag).sort());
    expect(check.by_category).toEqual([expect.objectContaining({ category: "ring", expected: want.length, seen: 0 })]);
    // One open check a store: Banjara Hills now, Jubilee Hills already counting.
    const again = await b.post("/api/jewellery/stocktake/checks", { branch_id: bh.id, scope: "all" });
    expect(again.status).toBe(409);
    expect(again.text).toContain(check.check.number);
    expect((await b.post("/api/jewellery/stocktake/checks", { branch_id: jh.id, scope: "all" })).status).toBe(409);
    // A store and a scope are checked.
    expect((await b.post("/api/jewellery/stocktake/checks", { scope: "all" })).status).toBe(400);
    expect((await b.post("/api/jewellery/stocktake/checks", { branch_id: bh.id, scope: "spoons" })).status).toBe(400);
  });

  it("counts a scan once, by tag, short tag or HUID", async () => {
    const id = check.check.id;
    const [first, second] = check.missing;
    const r = await b.post<{ scan: Scan } & Detail>(`/api/jewellery/stocktake/checks/${id}/scan`, { code: first!.tag });
    expect(r.status, r.text).toBe(200);
    expect(r.json.scan).toMatchObject({ result: "found", expected: true });
    expect(r.json.scan.piece).toMatchObject({ tag: first!.tag, name: first!.name });
    expect(r.json.scan.piece!.net_label).toMatch(/^\d+\.\d{3} g$/);
    expect(r.json.check.counts.seen).toBe(1);
    // The same tag again, and typed short: already counted, nothing changes.
    const short = String(Number(first!.tag.slice(4)));
    for (const code of [first!.tag, ` ${first!.tag.toLowerCase()} `, short]) {
      const again = await b.post<{ scan: Scan } & Detail>(`/api/jewellery/stocktake/checks/${id}/scan`, { code });
      expect(again.json.scan.result, code).toBe("already");
      expect(again.json.check.counts.seen).toBe(1);
    }
    // By HUID, when it has one.
    const piece = (await b.get<Rec<{ huid: string; tag: string }>>(`/api/r/piece/${second!.piece_id}`)).json;
    const code = piece.data.huid || piece.data.tag;
    const h = await b.post<{ scan: Scan } & Detail>(`/api/jewellery/stocktake/checks/${id}/scan`, { code });
    expect(h.json.scan.result).toBe("found");
    expect(h.json.scan.piece!.tag).toBe(second!.tag);
    expect(h.json.check.counts).toMatchObject({ seen: 2, missing: check.check.counts.expected - 2, extra: 0 });
    expect(h.json.missing.some((m) => m.tag === second!.tag)).toBe(false);
    expect((await b.post(`/api/jewellery/stocktake/checks/${id}/scan`, { code: "" })).status).toBe(400);
  });

  it("notes scans it didn't expect, with why: sold, at another store, not in this check, not found", async () => {
    const id = check.check.id;
    await b.as("owner");
    const sold = (await b.get<{ items: PieceRow[] }>("/api/jewellery/pieces?status=sold&limit=5")).json.items[0]!;
    const atJh = (await piecesAt(jh.id)).find((p) => p.data.status === "in_stock" && !p.on_the_way)!;
    const necklace = (await piecesAt(bh.id)).find((p) => p.data.category === "necklace" && p.data.status === "in_stock" && !p.on_the_way && !["craftsman", "approval"].includes(p.data.location))!;
    await b.as("sales");
    const cases: [string, string, string][] = [
      [sold.data.tag, "sold", "sold"],
      [atJh.data.tag, "other_store", "Jubilee Hills"],
      [necklace.data.tag, "out_of_scope", "rings only"],
      ["TAG-9999", "not_found", "No piece has the tag"],
    ];
    let n = 0;
    for (const [code, why, words] of cases) {
      const r = await b.post<{ scan: Scan } & Detail>(`/api/jewellery/stocktake/checks/${id}/scan`, { code });
      expect(r.json.scan.result, code).toBe("extra");
      expect(r.json.scan.expected).toBe(false);
      expect(r.json.scan.why).toBe(why);
      expect(r.json.scan.message).toContain(words);
      expect(r.json.check.counts.extra).toBe(++n);
    }
    // Scanning one of them again doesn't add it twice.
    const again = await b.post<{ scan: Scan } & Detail>(`/api/jewellery/stocktake/checks/${id}/scan`, { code: "tag-9999" });
    expect(again.json.scan.result).toBe("already");
    expect(again.json.check.counts.extra).toBe(4);
    const d = (await b.get<Detail>(`/api/jewellery/stocktake/checks/${id}`)).json;
    expect(d.extra.map((x) => x.why)).toEqual(["not_found", "out_of_scope", "other_store", "sold"]);
    // Progress, for a second screen.
    const p = await b.get<{ expected: number; seen: number; missing: number; extra: number }>(`/api/jewellery/stocktake/checks/${id}/progress`);
    expect(p.json).toMatchObject({ seen: 2, extra: 4, missing: d.check.counts.expected - 2 });
  });

  it("undoes the last scan, whether it was counted or not expected", async () => {
    const id = check.check.id;
    const u1 = await b.post<{ undone: { tag: string; expected: boolean } } & Detail>(`/api/jewellery/stocktake/checks/${id}/undo`, {});
    expect(u1.status, u1.text).toBe(200);
    expect(u1.json.undone).toMatchObject({ tag: "TAG-9999", expected: false });
    expect(u1.json.check.counts.extra).toBe(3);
    // Scan a third ring, then undo it: it's back on the list to find.
    const third = u1.json.missing[0]!;
    await b.post(`/api/jewellery/stocktake/checks/${id}/scan`, { code: third.tag });
    const u2 = await b.post<{ undone: { tag: string; expected: boolean } } & Detail>(`/api/jewellery/stocktake/checks/${id}/undo`, {});
    expect(u2.json.undone).toMatchObject({ tag: third.tag, expected: true });
    expect(u2.json.check.counts.seen).toBe(2);
    expect(u2.json.missing.some((m) => m.tag === third.tag)).toBe(true);
  });

  it("finishes with what's missing, where it was last recorded, and one item in Needs a person", async () => {
    const id = check.check.id;
    const before = (await b.get<Detail>(`/api/jewellery/stocktake/checks/${id}`)).json;
    const r = await b.post<Detail & { message: string }>(`/api/jewellery/stocktake/checks/${id}/finish`, { note: "Counted before opening." });
    expect(r.status, r.text).toBe(200);
    expect(r.json.check.status).toBe("closed");
    expect(r.json.can_scan).toBe(false);
    expect(r.json.missing.map((m) => m.tag).sort()).toEqual(before.missing.map((m) => m.tag).sort());
    expect(r.json.missing.every((m) => m.place.includes("Banjara Hills") && m.touched.length > 0)).toBe(true);
    expect(r.json.note).toContain("Counted before opening.");
    expect(r.json.message).toContain("missing");
    const q = await b.get<{ items: { kind: string; title: string; detail: string; entity: string; entity_id: string }[] }>("/api/queue");
    const items = q.json.items.filter((i) => i.kind === "stockcheck_missing");
    expect(items.length).toBe(1);
    expect(items[0]).toMatchObject({ entity: "stockcheck", entity_id: id });
    expect(items[0]!.title).toContain(`${before.missing.length} pieces missing`);
    expect(items[0]!.detail).toContain(before.missing[0]!.tag);
    // Finished: no more scans, no second finish, and the store can count again.
    expect((await b.post(`/api/jewellery/stocktake/checks/${id}/scan`, { code: before.missing[0]!.tag })).status).toBe(409);
    expect((await b.post(`/api/jewellery/stocktake/checks/${id}/finish`, {})).status).toBe(409);
    const next = await b.post<Detail>("/api/jewellery/stocktake/checks", { branch_id: bh.id, scope: "bangle" });
    expect(next.status, next.text).toBe(201);
    // Cancelling one changes nothing in the catalogue.
    const c = await b.post<Detail>(`/api/jewellery/stocktake/checks/${next.json.check.id}/cancel`, { reason: "Started by mistake" });
    expect(c.json.check.status).toBe("cancelled");
    expect(c.json.note).toContain("Started by mistake");
  });

  it("finishing with every piece found puts nothing in Needs a person", async () => {
    const r = await b.post<Detail>("/api/jewellery/stocktake/checks", { branch_id: bh.id, scope: "nose_pin" });
    if (r.status === 400) return; // No nose pins at this store in the demo.
    for (const m of r.json.missing) await b.post(`/api/jewellery/stocktake/checks/${r.json.check.id}/scan`, { code: m.tag });
    const f = await b.post<Detail & { message: string }>(`/api/jewellery/stocktake/checks/${r.json.check.id}/finish`, {});
    expect(f.json.check.counts.missing).toBe(0);
    expect(f.json.message).toContain("Every piece was found");
    const q = await b.get<{ items: { kind: string }[] }>("/api/queue");
    expect(q.json.items.filter((i) => i.kind === "stockcheck_missing").length).toBe(1);
  });

  it("lists pieces for tags with weights, purity and HUID, never a price or a cost", async () => {
    await b.as("owner");
    const all = await b.get<{ items: Data[]; not_found: unknown[] }>("/api/jewellery/stocktake/tags?pick=all");
    expect(all.status).toBe(200);
    expect(all.json.items.length).toBeGreaterThan(20);
    for (const p of all.json.items) {
      expect(p.gross_label).toMatch(/^\d+\.\d{3} g$/);
      expect(p.net_label).toMatch(/^\d+\.\d{3} g$/);
      expect(Object.keys(p).some((k) => /price|cost|value|amount|total/.test(k))).toBe(false);
    }
    const store = await b.get<{ items: { store: Lite }[] }>(`/api/jewellery/stocktake/tags?pick=store&store=${jh.id}`);
    expect(store.json.items.length).toBeGreaterThan(0);
    expect(store.json.items.every((p) => p.store.id === jh.id)).toBe(true);
    const cat = await b.get<{ items: { category: string }[] }>("/api/jewellery/stocktake/tags?pick=category&category=ring");
    expect(cat.json.items.every((p) => p.category === "ring")).toBe(true);
    const typed = await b.get<{ items: { tag: string }[]; not_found: { code: string }[] }>(`/api/jewellery/stocktake/tags?pick=tags&tags=${encodeURIComponent("2, TAG-0003 ZZZZZZZZ")}`);
    expect(typed.json.items.map((p) => p.tag)).toEqual(["TAG-0002", "TAG-0003"].filter((t) => typed.json.items.some((p) => p.tag === t)));
    expect(typed.json.not_found.map((x) => x.code)).toContain("ZZZZZZZZ");
  });

  it("lets sales count, accounts look, and craftsmen nothing; generic writes can only change the note", async () => {
    const open = (await list()).open.find((r) => r.store?.id === jh.id)!;
    await b.as("accounts");
    expect((await b.get("/api/jewellery/stocktake")).status).toBe(200);
    const d = await b.get<Detail>(`/api/jewellery/stocktake/checks/${open.id}`);
    expect(d.status).toBe(200);
    expect(d.json.can_scan).toBe(false);
    expect((await b.get("/api/jewellery/stocktake/tags")).status).toBe(200);
    expect((await b.post(`/api/jewellery/stocktake/checks/${open.id}/scan`, { code: "TAG-0001" })).status).toBe(403);
    expect((await b.post(`/api/jewellery/stocktake/checks/${open.id}/undo`, {})).status).toBe(403);
    expect((await b.post(`/api/jewellery/stocktake/checks/${open.id}/finish`, {})).status).toBe(403);
    expect((await b.post("/api/jewellery/stocktake/checks", { branch_id: bh.id, scope: "all" })).status).toBe(403);
    await b.as("craftsman");
    for (const path of ["/api/jewellery/stocktake", `/api/jewellery/stocktake/checks/${open.id}`, "/api/jewellery/stocktake/tags", "/api/r/stockcheck"]) expect((await b.get(path)).status, path).toBe(403);
    expect((await b.post(`/api/jewellery/stocktake/checks/${open.id}/scan`, { code: "TAG-0001" })).status).toBe(403);
    await b.as("sales");
    expect((await b.patch(`/api/r/stockcheck/${open.id}`, { status: "closed" })).status).toBe(409);
    expect((await b.post("/api/r/stockcheck", { date: "2026-01-01", scope: "all" })).status).toBe(409);
    const note = await b.patch<Rec<Data>>(`/api/r/stockcheck/${open.id}`, { note: "Showcase 3 still to do." });
    expect(note.status, note.text).toBe(200);
    expect(note.json.data.note).toBe("Showcase 3 still to do.");
  });

  it("switched off, its routes close and the catalogue carries on", async () => {
    await b.as("owner");
    const modules = productOf("jewellery").modules.map((m) => m.id).filter((m) => m !== "stocktake");
    expect((await b.put("/api/admin/settings/modules", { on: modules })).status).toBe(200);
    for (const path of ["/api/jewellery/stocktake", "/api/jewellery/stocktake/tags", "/api/r/stockcheck"]) expect((await b.get(path)).status, path).toBe(403);
    expect((await b.post("/api/jewellery/stocktake/checks", { branch_id: bh.id })).status).toBe(403);
    expect((await b.get("/api/jewellery/pieces?limit=5")).status).toBe(200);
    expect((await b.get("/api/jewellery/today")).status).toBe(200);
    expect((await b.put("/api/admin/settings/modules", { on: productOf("jewellery").modules.map((m) => m.id) })).status).toBe(200);
    expect((await b.get("/api/jewellery/stocktake")).status).toBe(200);
  });

  it("without stores, a check counts all the studio's stock and needs no store", async () => {
    const modules = productOf("jewellery").modules.map((m) => m.id).filter((m) => m !== "branches");
    expect((await b.put("/api/admin/settings/modules", { on: modules })).status).toBe(200);
    const s = await list();
    expect(s.stores).toBeNull();
    expect(s.open.every((r) => r.store === null)).toBe(true);
    // The second store's open check is the only open one, so a new one waits for it.
    expect((await b.post("/api/jewellery/stocktake/checks", { scope: "chain" })).status).toBe(409);
    expect((await b.put("/api/admin/settings/modules", { on: productOf("jewellery").modules.map((m) => m.id) })).status).toBe(200);
  });
});
