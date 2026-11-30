// Jewellery OS's calculator and reading rules: plain functions, no Worker.

import { describe, expect, it } from "vitest";
import { cashLeft, grams, gramsShort, needsPan, oldGoldPerGram, parseGrams, perGramAll, priceIt, ringSize, stonesText, stonesWeight, valueOldGold, type Rates } from "../shared/products/jewellery/pricing.ts";
import { briefOf, budgetIn, readJewellery, weightIn } from "../shared/products/jewellery/read.ts";
import { invoiceTotals } from "../shared/invoice.ts";
import { rowsFor } from "../worker/products/jewellery/money.ts";

const GST = { jewellery: 3, job_work: 5 };
const RATES: Rates = { k24: 1_285_000, k22: 1_178_000, k18: 964_000, k14: 752_000, silver: 16_500, platinum: 415_000 };

describe("The price calculator", () => {
  it("prices the worked example exactly: a 10 g 22K chain at 10% making", () => {
    const b = priceIt({ purity: "k22", net: 10_000, rate: RATES.k22, making: { kind: "percent", value: 10 }, gst: GST });
    expect(b.lines.map((l) => [l.key, l.amount])).toEqual([
      ["metal", 11_780_000],
      ["making", 1_178_000],
    ]);
    expect(b.lines[0]!.label).toBe("Gold, 10 g × ₹11,780");
    expect(b.lines[1]!.label).toBe("Making, 10%");
    expect(b.gst).toEqual([{ rate: 3, on: 12_958_000, tax: 388_740, label: "GST 3% on ₹1,29,580", tax_label: "₹3,887.40" }]);
    expect(b.total).toBe(13_346_740);
    expect(b.about_label).toBe("About ₹1,33,467");
  });

  it("adds wastage, stones and hallmarking, each at 3%", () => {
    const b = priceIt({ purity: "k18", net: 1_800, rate: RATES.k18, making: { kind: "percent", value: 15 }, wastage: 2, stones: [{ type: "diamond", count: 1, carat: 0.25, value: 1_475_000 }], hallmark: { pieces: 1, each: 4500 }, gst: GST });
    expect(b.lines.map((l) => l.key)).toEqual(["metal", "wastage", "making", "stones", "hallmark"]);
    expect(b.lines.find((l) => l.key === "metal")!.amount).toBe(1_735_200);
    expect(b.lines.find((l) => l.key === "wastage")!.amount).toBe(Math.round((36 * RATES.k18) / 1000));
    expect(b.lines.find((l) => l.key === "stones")!.label).toBe("Stones, one diamond");
    expect(b.gst.length).toBe(1);
    expect(b.tax).toBe(b.lines.reduce((s, l) => s + Math.round((l.amount * 3) / 100), 0));
  });

  it("charges job work on a customer's own metal: no metal value, 5% GST on the making", () => {
    const b = priceIt({ purity: "k22", net: 40_000, rate: RATES.k22, making: { kind: "percent", value: 12 }, hallmark: { pieces: 2, each: 4500 }, own_metal: true, gst: GST });
    expect(b.lines.map((l) => l.key)).toEqual(["making", "hallmark"]);
    expect(b.lines[0]!.amount).toBe(Math.round((40 * RATES.k22 * 12) / 100));
    expect(b.gst.map((g) => g.rate)).toEqual([3, 5]);
  });

  it("works per gram and flat making", () => {
    expect(priceIt({ purity: "silver", net: 62_000, rate: RATES.silver, making: { kind: "per_gram", value: 4000 }, gst: GST }).lines[1]!.amount).toBe(248_000);
    expect(priceIt({ purity: "k18", net: 600, rate: RATES.k18, making: { kind: "flat", value: 50_000 }, gst: GST }).lines[1]!.label).toBe("Making, ₹500");
  });

  it("makes bill rows whose invoice total is the quote's, to the paisa", () => {
    for (const net of [10_000, 1_850, 72_333, 4_219]) {
      const b = priceIt({ purity: "k22", net, rate: RATES.k22, making: { kind: "percent", value: 17.5 }, stones: [{ type: "polki", count: 48, value: 16_000_000 }], hallmark: { pieces: 3, each: 4500 }, gst: GST });
      const rows = rowsFor("s_test", "Bridal set", b);
      expect(invoiceTotals(rows).total).toBe(b.total);
      expect(rows.every((r) => r.id.startsWith("s_test"))).toBe(true);
    }
  });

  it("values old gold at today's rate for its purity, less 2% for melting", () => {
    const v = valueOldGold([{ gross: 20_000, purity: "k22" }], RATES, 2);
    expect(v.value).toBe(23_560_000);
    expect(v.deduction).toBe(471_200);
    expect(v.total).toBe(23_088_800);
    expect(v.total_label).toBe("₹2,30,888");
    expect(oldGoldPerGram(RATES.k22, 2)).toBe(1_154_440);
    const fine = valueOldGold([{ gross: 12_400, less: 400, purity: "k22", fineness: 912 }], RATES, 2);
    expect(fine.net).toBe(12_000);
    expect(fine.fine).toBe(10_944);
  });

  it("finds Indian ring sizes both ways", () => {
    expect(ringSize({ diameter: 17.3 })?.size).toBe(14);
    expect(ringSize({ circumference: 54.4 })?.size).toBe(14);
    expect(ringSize({ size: 14 })).toMatchObject({ diameter: 17.3, circumference: 54.4 });
    expect(ringSize({ diameter: 40 })).toBeNull();
  });

  it("knows the large-bill rules: PAN above ₹2 lakh, cash under ₹2 lakh", () => {
    expect(needsPan(20_000_000)).toBe(false);
    expect(needsPan(20_000_001)).toBe(true);
    expect(cashLeft(0)).toBe(19_999_999);
    expect(cashLeft(15_000_000)).toBe(4_999_999);
    expect(cashLeft(20_000_000)).toBe(0);
  });

  it("formats weights and stones", () => {
    expect(grams(10_250)).toBe("10.250 g");
    expect(gramsShort(1_800)).toBe("1.8 g");
    expect(parseGrams("10.25")).toBe(10_250);
    expect(parseGrams("ten")).toBeNull();
    expect(stonesText([{ type: "diamond", count: 5, value: 0 }, { type: "ruby", count: 2, value: 0 }])).toBe("five diamonds and two rubies");
    expect(stonesWeight([{ type: "diamond", count: 1, carat: 0.5, value: 0 }, { type: "polki", count: 10, weight: 1200, value: 0 }])).toBe(1300);
    expect(perGramAll(RATES.k22, 20, 3)).toBe(1_456_008);
  });
});

describe("Reading messages", () => {
  it("reads prices, weights and purities", () => {
    const r = readJewellery("What will a 10 g 22K chain cost?");
    expect(r).toMatchObject({ intent: "price", weight: 10_000, purity: "k22", category: "chain" });
    expect(readJewellery("10 ग्राम 22 कैरेट चेन की क़ीमत")).toMatchObject({ intent: "price", weight: 10_000, purity: "k22", lang: "hi" });
    expect(weightIn("about 2 tolas").weight).toBe(23_328);
    expect(weightIn("30 to 35 g").range).toEqual([30_000, 35_000]);
  });

  it("tells a budget from a purity", () => {
    expect(budgetIn("a light diamond pendant under ₹50,000")).toEqual({ min: null, max: 5_000_000 });
    expect(budgetIn("22k chain under 50k")).toEqual({ min: null, max: 5_000_000 });
    expect(budgetIn("around 1.5 lakh")).toEqual({ min: null, max: 15_000_000 });
    expect(budgetIn("a 22K chain")).toBeNull();
  });

  it("knows what each message is about", () => {
    const cases: [string, string, boolean?][] = [
      ["Hi, what is today's gold rate?", "rate"],
      ["आज 22 कैरेट सोने का भाव क्या है?", "rate"],
      ["Hi, is my ring resized?", "status"],
      ["Is my order ready?", "status"],
      ["Can you make this in 18K?", "design", true],
      ["Can you make this?", "design"],
      ["I'd like to book a design consultation", "consult"],
      ["I have about 25 grams of old gold jewellery. How much will I get if I exchange it?", "oldgold"],
      ["How do I find my ring size?", "ring"],
      ["Is your gold hallmarked? How do I check the HUID?", "hallmark"],
      ["Do you need my PAN?", "rules"],
      ["A light diamond pendant under ₹50,000", "search"],
      ["What are your timings on Sunday?", "hours"],
      ["Thanks!", "thanks"],
      ["Hello", "other"],
    ];
    for (const [text, intent, photo] of cases) expect(readJewellery(text, photo).intent, text).toBe(intent);
    expect(readJewellery("I have about 25 grams of old gold").weight).toBe(25_000);
  });

  it("turns a description into a design brief", () => {
    const text = "I'd like a lighter temple choker in 22K with small rubies, about 35 g";
    const r = readJewellery(text);
    expect(briefOf(r, text, { plain: [8, 12], studio: [12, 18], polki: [18, 22] })).toBe("A lighter temple-style choker in 22K, with small rubies. About 35 g, making 18 to 22%.");
  });
});
