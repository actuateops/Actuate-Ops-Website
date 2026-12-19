// Jewellery OS's catalogue writing: the rules' writer (deterministic, no
// price, the HUID only when there is one, different words for different
// pieces, 60 to 90 words), the check that rejects a draft adding facts,
// an AI draft that adds facts falling back to the rules and saying so,
// saving only when asked, similar pieces (never sold, each with a reason),
// what the stock says from the real records, the demo's illustrations,
// who may do what, the catalogue switched off, and the website menu's
// `when`.
import { describe, expect, it, beforeAll } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Rec } from "../shared/schema.ts";
import { productOf } from "../shared/products.ts";
import { addedFacts, checkDrafts, factsOf, wordCount, writeFromRecord, type PieceFacts } from "../worker/products/jewellery/erp/writing/words.ts";
import { boundTask, type WritingInput } from "../worker/products/jewellery/erp/writing/draft.ts";
import { runTask } from "../worker/ai.ts";
import type { Piece } from "../worker/products/jewellery/core.ts";
import { shownNav } from "../src/site/nav.ts";

type P = Rec<Piece & { on_shop?: boolean }>;
interface Draft {
  website: { text: string; words: number };
  caption: { text: string; hashtags: string[]; full: string };
  hindi: { text: string };
  source: string;
  source_label: string;
  note: string | null;
  uses: string;
}
interface Similar {
  items: { id: string; name: string; status: string; reason: string; category: string }[];
}
interface Stock {
  slow: { text: string; link: string | null; category: string; count: number }[];
  fast: { text: string; link: string | null; category: string; count: number }[];
  low: { text: string; link: string | null; category: string; count: number }[];
  empty: { slow: string; fast: string; low: string };
  notes: string[];
  shows: { amounts: boolean; costs: boolean };
}

const base: Piece = {
  tag: "TAG-0101",
  name: "Temple jhumkas with rubies",
  category: "earrings",
  style: "polki",
  purity: "k22",
  gross: 24_400,
  stone_weight: 1_400,
  net: 23_000,
  making_kind: "default",
  making_pct: null,
  making_amount: null,
  wastage: null,
  stones: [{ type: "ruby", count: 14, carat: 7, weight: 1_400, value: 1_200_000, note: "" }],
  hallmarked: true,
  huid: "K7Q2MZ",
  certificate: "",
  occasions: ["bridal", "festive"],
  description: "",
  location: "showcase",
  location_note: "",
  on_site: true,
  featured: false,
  photo: "",
  reserved_for: "",
  reserved_name: "",
  sold_on: "",
  invoice_id: "",
  status: "in_stock",
};
const OPTS = { attempt: 0, emojis: false, studioTags: ["#KanakJewellery", "#HyderabadJewellery"] };
const factsFor = (over: Partial<Piece>, id = "pie_test1"): PieceFacts => factsOf(id, { ...base, ...over });
const PRICEY = /₹|\brs\b|rupee|lakh|\d{2},\d{3}/i;

describe("the rules' writer", () => {
  it("is deterministic for a piece and an attempt, and words it differently on another attempt", () => {
    const f = factsFor({});
    expect(writeFromRecord(f, OPTS)).toEqual(writeFromRecord(f, OPTS));
    const others = [1, 2, 3, 4].map((attempt) => writeFromRecord(f, { ...OPTS, attempt }).website);
    expect(others.some((w) => w !== writeFromRecord(f, OPTS).website)).toBe(true);
  });

  it("writes 60 to 90 words from the record, with no price, and passes its own check", () => {
    const cases: Partial<Piece>[] = [
      {},
      { name: "Gold signet ring", category: "ring", style: "plain", stones: [], stone_weight: 0, gross: 6_200, net: 6_200, occasions: [] },
      { name: "Silver Lakshmi idol", category: "silver", style: "studio", purity: "silver", stones: [], stone_weight: 0, gross: 120_000, net: 120_000, hallmarked: false, huid: "", occasions: ["festive", "gift"] },
      { name: "Solitaire ring", category: "ring", style: "studio", purity: "k18", stones: [{ type: "diamond", count: 1, carat: 0.5, weight: null, value: 8_500_000, note: "" }], stone_weight: 100, gross: 4_100, net: 4_000, certificate: "IGI 512338871", huid: "", occasions: ["engagement"] },
      { name: "Diamond nose pin", category: "nose_pin", purity: "k18", style: "studio", stones: [{ type: "diamond", count: 1, carat: 0.05, weight: null, value: 280_000, note: "" }], stone_weight: 10, gross: 610, net: 600, occasions: ["daily"] },
    ];
    for (const [i, over] of cases.entries()) {
      const f = factsFor(over, `pie_case${i}`);
      for (let attempt = 0; attempt < 6; attempt++) {
        const d = writeFromRecord(f, { ...OPTS, attempt });
        const n = wordCount(d.website);
        expect(n, d.website).toBeGreaterThanOrEqual(60);
        expect(n, d.website).toBeLessThanOrEqual(90);
        for (const text of [d.website, d.caption, d.hindi]) expect(text).not.toMatch(PRICEY);
        expect(d.hashtags.length).toBeGreaterThanOrEqual(3);
        expect(d.hashtags.length).toBeLessThanOrEqual(6);
        expect(checkDrafts(f, d, { emojis: false }), `${f.name}: ${d.website}`).toEqual([]);
        expect(d.caption).not.toMatch(/\p{Extended_Pictographic}/u);
        expect(d.hindi).toMatch(/[\u0900-\u097f]/);
      }
    }
  });

  it("mentions the HUID only when the record has one", () => {
    const withHuid = writeFromRecord(factsFor({}), OPTS);
    expect(withHuid.website).toContain("K7Q2MZ");
    expect(withHuid.hindi).toContain("K7Q2MZ");
    const without = writeFromRecord(factsFor({ huid: "" }), OPTS);
    expect(`${without.website} ${without.caption} ${without.hindi}`).not.toMatch(/HUID/);
    const silver = writeFromRecord(factsFor({ purity: "silver", huid: "", hallmarked: false, category: "silver", name: "Silver chain" }), OPTS);
    expect(silver.website).not.toMatch(/hallmark|HUID/i);
  });

  it("reads differently for pieces of different kinds", () => {
    const a = writeFromRecord(factsFor({}, "pie_a"), OPTS);
    const b = writeFromRecord(factsFor({ name: "Ball chain, 16 inch", category: "chain", style: "plain", stones: [], stone_weight: 0, gross: 12_000, net: 12_000, occasions: ["daily"] }, "pie_b"), OPTS);
    expect(a.website).not.toBe(b.website);
    expect(a.website).toMatch(/rubies/);
    expect(b.website).not.toMatch(/rubies/);
    expect(b.hashtags).toContain("#Chains");
    expect(a.hashtags).toContain("#Earrings");
  });

  it("adds one emoji only when the studio allows them", () => {
    expect(writeFromRecord(factsFor({}), { ...OPTS, emojis: true }).caption).toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe("the check that a draft adds nothing", () => {
  const f = factsFor({});
  it("rejects numbers, stones, metals, prices and claims that aren't on the record", () => {
    expect(addedFacts(f, "A pair of jhumkas in 22K gold, 23 g, with 14 rubies.", { emojis: false })).toEqual([]);
    expect(addedFacts(f, "A pair of jhumkas in 22K gold, 25 g.", { emojis: false }).join()).toMatch(/numbers.*25/);
    expect(addedFacts(f, "Set with rubies and emeralds.", { emojis: false }).join()).toMatch(/emeralds/);
    expect(addedFacts(f, "Made in 18K gold.", { emojis: false }).join()).toMatch(/18/);
    expect(addedFacts(f, "Crafted in silver.", { emojis: false }).join()).toMatch(/silver/);
    expect(addedFacts(f, "Yours for ₹1,20,000.", { emojis: false }).join()).toMatch(/price/);
    expect(addedFacts(f, "Our best and finest pair.", { emojis: false }).join()).toMatch(/claim/);
    expect(addedFacts(f, "A certified pair.", { emojis: false }).join()).toMatch(/claim/);
    expect(addedFacts(f, "Lovely jhumkas ✨", { emojis: false }).join()).toMatch(/emoji/);
    expect(addedFacts(f, "Lovely jhumkas ✨", { emojis: true })).toEqual([]);
    expect(addedFacts(f, "इसमें 3 हीरे जड़े हैं।", { emojis: false }).join()).toMatch(/diamonds|numbers/);
    expect(addedFacts(factsFor({ huid: "" }), "It has a HUID.", { emojis: false }).join()).toMatch(/HUID/);
    // "certified" is fine when the record has a certificate.
    expect(addedFacts(factsFor({ certificate: "IGI 512338871" }), "It is certified, IGI 512338871.", { emojis: false })).toEqual([]);
  });

  it("makes an AI draft that adds facts fall back to the rules", async () => {
    const { env } = makeEnv("jewellery");
    const b = browser(env);
    await b.as("owner");
    const input: WritingInput = { facts: f, attempt: 0, emojis: false, studioTags: OPTS.studioTags };
    const added = { website: `${"These jhumkas weigh 30 g with emeralds. ".repeat(9)}`, caption: "Best jhumkas.", hashtags: ["#Jhumkas", "#Gold", "#Bridal"], hindi: "ये झुमके हैं।" };
    let calls = 0;
    const live = { ...env, AI_LIVE: "1", AI: { run: async () => (calls++, { response: JSON.stringify(added) }) } } as unknown as typeof env;
    const r = await runTask(live, boundTask(input), input);
    expect(calls).toBe(2);
    expect(r.provider).toBe("rules");
    expect(r.out).toEqual(writeFromRecord(f, OPTS));
    const good = writeFromRecord(f, { ...OPTS, attempt: 3 });
    const ok = { ...env, AI_LIVE: "1", AI: { run: async () => ({ response: JSON.stringify(good) }) } } as unknown as typeof env;
    expect((await runTask(ok, boundTask(input), input)).provider).toBe("model");
  });
});

const { env } = makeEnv("jewellery");
const b = browser(env);
const pieces = async (q = "") => (await b.get<{ items: P[] }>(`/api/r/piece?limit=200${q}`)).json.items;

describe("in the studio", () => {
  let piece: P;
  beforeAll(async () => {
    await b.as("owner");
    piece = (await pieces("&status=in_stock")).find((p) => !p.data.description && p.data.huid)!;
  });

  it("drafts all three from the piece's details, and saves nothing", async () => {
    const r = await b.post<Draft>(`/api/jewellery/writing/pieces/${piece.id}/draft`, {});
    expect(r.status).toBe(200);
    expect(r.json.source).toBe("rules");
    expect(r.json.source_label).toBe("Written from the piece's details");
    expect(r.json.note).toBeNull();
    expect(r.json.website.words).toBeGreaterThanOrEqual(60);
    expect(r.json.website.words).toBeLessThanOrEqual(90);
    expect(r.json.website.text).toContain(piece.data.huid);
    expect(r.json.caption.hashtags).toContain("#KanakJewellery");
    expect(`${r.json.website.text} ${r.json.caption.full} ${r.json.hindi.text}`).not.toMatch(PRICEY);
    expect((await b.post<Draft>(`/api/jewellery/writing/pieces/${piece.id}/draft`, {})).json).toEqual(r.json);
    const after = await b.get<P>(`/api/r/piece/${piece.id}`);
    expect(after.json.data.description).toBe("");
    expect((await b.post(`/api/jewellery/writing/pieces/${piece.id}/draft`, { attempt: -1 })).status).toBe(400);
  });

  it("saves the description only when a person sends it", async () => {
    const draft = (await b.post<Draft>(`/api/jewellery/writing/pieces/${piece.id}/draft`, { attempt: 1 })).json;
    expect((await b.post(`/api/jewellery/writing/pieces/${piece.id}/save`, { description: "Too short" })).status).toBe(400);
    expect((await b.post(`/api/jewellery/writing/pieces/${piece.id}/save`, {})).status).toBe(400);
    const r = await b.post<{ description: string }>(`/api/jewellery/writing/pieces/${piece.id}/save`, { description: draft.website.text });
    expect(r.status).toBe(200);
    expect((await b.get<P>(`/api/r/piece/${piece.id}`)).json.data.description).toBe(draft.website.text);
    const missing = await b.get<{ count: number; items: { id: string }[] }>("/api/jewellery/writing/missing");
    expect(missing.json.items.some((x) => x.id === piece.id)).toBe(false);
    expect(missing.json.count).toBe(missing.json.items.length);
  });

  it("lists similar pieces, never sold ones, each with a reason, the same kind first", async () => {
    const r = await b.get<Similar>(`/api/jewellery/writing/pieces/${piece.id}/similar`);
    expect(r.status).toBe(200);
    expect(r.json.items.length).toBeGreaterThan(0);
    const all = await pieces();
    for (const s of r.json.items) {
      expect(all.find((p) => p.id === s.id)!.data.status).not.toBe("sold");
      expect(s.reason.length).toBeGreaterThan(3);
      expect(s.id).not.toBe(piece.id);
    }
    const kinds = r.json.items.map((s) => s.category === piece.data.category);
    expect(kinds.indexOf(false) === -1 || kinds.slice(kinds.indexOf(false)).every((k) => !k)).toBe(true);
  });

  it("says what the stock says from the real records", async () => {
    const r = await b.get<Stock>("/api/jewellery/writing/stock-suggestions");
    expect(r.status).toBe(200);
    expect(r.json.shows).toEqual({ amounts: true, costs: true });
    const all = await pieces();
    const sold = all.filter((p) => p.data.status === "sold");
    // Every category named as a fast seller sold that many pieces.
    for (const l of r.json.fast) {
      expect(l.link).toBe(`/catalogue?category=${l.category}`);
      expect(sold.filter((p) => p.data.category === l.category).length).toBeGreaterThanOrEqual(l.count);
    }
    for (const l of r.json.low) expect(all.filter((p) => p.data.category === l.category && p.data.status === "in_stock").length).toBe(l.count);
    if (!r.json.slow.length) expect(r.json.empty.slow).toMatch(/No piece has been in stock over 180 days/);
    expect(r.json.fast.length + r.json.low.length).toBeGreaterThan(0);
  });

  it("gives each piece on the online shop an illustration as its photo, served by the website", async () => {
    const shop = (await pieces()).filter((p) => p.data.on_shop);
    expect(shop.length).toBeGreaterThan(10);
    expect(shop.every((p) => !!p.data.photo)).toBe(true);
    const files = await env.DB.prepare("SELECT name, type FROM files WHERE entity = 'piece' AND id = ?").bind(shop[0]!.data.photo).first<{ name: string; type: string }>();
    expect(files!.name).toMatch(/^illustration-.*\.png$/);
    const live = shop.find((p) => p.data.status === "in_stock")!;
    const res = await b.call("GET", `/api/public/site/jewellery/photos/${live.data.photo}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
  });
});

describe("who may do what", () => {
  it("lets sales draft and save, accounts only look, and craftsmen nothing; costs only with costs", async () => {
    await b.as("sales");
    const p = (await pieces("&status=in_stock")).find((x) => !x.data.description)!;
    const d = await b.post<Draft>(`/api/jewellery/writing/pieces/${p.id}/draft`, {});
    expect(d.status).toBe(200);
    expect((await b.post(`/api/jewellery/writing/pieces/${p.id}/save`, { description: d.json.website.text })).status).toBe(200);
    expect((await b.get(`/api/jewellery/writing/pieces/${p.id}/similar`)).status).toBe(200);
    // Sales has no reports.
    expect((await b.get("/api/jewellery/writing/stock-suggestions")).status).toBe(403);
    await b.as("accounts");
    expect((await b.post(`/api/jewellery/writing/pieces/${p.id}/draft`, {})).status).toBe(403);
    expect((await b.post(`/api/jewellery/writing/pieces/${p.id}/save`, { description: d.json.website.text })).status).toBe(403);
    expect((await b.get(`/api/jewellery/writing/pieces/${p.id}/similar`)).status).toBe(200);
    expect((await b.get<Stock>("/api/jewellery/writing/stock-suggestions")).json.shows.costs).toBe(true);
    await b.as("craftsman");
    expect((await b.post(`/api/jewellery/writing/pieces/${p.id}/draft`, {})).status).toBe(403);
    expect((await b.get(`/api/jewellery/writing/pieces/${p.id}/similar`)).status).toBe(403);
    expect((await b.get("/api/jewellery/writing/missing")).status).toBe(403);
    expect((await b.get("/api/jewellery/writing/stock-suggestions")).status).toBe(403);
  });

  it("hides costs and amounts from a role without them", async () => {
    await b.as("owner");
    const roles = await b.get<{ roles: { id: string }[] }>("/api/admin/team");
    expect(roles.status).toBe(200);
    // Every role with reports here also has billing and costs, so the rule is checked on the function itself.
    const { stockSuggestions } = await import("../worker/products/jewellery/erp/writing/stock.ts");
    const s = await stockSuggestions(env, { amounts: false, costs: false });
    expect(s.shows).toEqual({ amounts: false, costs: false });
    for (const l of [...s.slow, ...s.fast, ...s.low]) expect(l.text).not.toMatch(/₹/);
  });

  it("goes with the catalogue: switched off, its routes refuse", async () => {
    await b.as("owner");
    const p = (await pieces("&status=in_stock"))[0]!;
    const all = productOf("jewellery").modules.map((m) => m.id);
    expect((await b.put("/api/admin/settings/modules", { on: all.filter((m) => m !== "catalogue") })).status).toBe(200);
    expect((await b.post(`/api/jewellery/writing/pieces/${p.id}/draft`, {})).status).toBe(403);
    expect((await b.get(`/api/jewellery/writing/pieces/${p.id}/similar`)).status).toBe(403);
    expect((await b.put("/api/admin/settings/modules", { on: all })).status).toBe(200);
    expect((await b.post(`/api/jewellery/writing/pieces/${p.id}/draft`, {})).status).toBe(200);
  });

  it("keeps the studio's writing settings: emojis and its own hashtags", async () => {
    await b.as("owner");
    expect((await b.put("/api/admin/settings/jewellery_writing", { emojis: true, hashtags: ["#KanakStudio", "Banjara"] })).status).toBe(200);
    const p = (await pieces("&status=in_stock"))[1]!;
    const d = await b.post<Draft>(`/api/jewellery/writing/pieces/${p.id}/draft`, {});
    expect(d.json.caption.hashtags).toContain("#KanakStudio");
    expect(d.json.caption.hashtags).toContain("#Banjara");
    expect(d.json.caption.text).toMatch(/\p{Extended_Pictographic}/u);
    expect((await b.put("/api/admin/settings/jewellery_writing", { emojis: false, hashtags: ["#a b", "#c", "#d"] })).status).toBe(400);
    expect((await b.put("/api/admin/settings/jewellery_writing", { emojis: false, hashtags: [] })).status).toBe(200);
  });
});

describe("the website menu's `when`", () => {
  it("leaves out items whose `when` says no", () => {
    const nav = [
      { id: "home", label: "Home", icon: "home" as const, to: "" },
      { id: "shop", label: "Shop online", icon: "tag" as const, to: "shop", when: (x: { demo: boolean }) => x.demo },
    ];
    expect(shownNav(nav, { demo: false } as never).map((n) => n.id)).toEqual(["home"]);
    expect(shownNav(nav, { demo: true } as never).map((n) => n.id)).toEqual(["home", "shop"]);
  });
});
