import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { costIndex, fixedShare, showIndex } from "../src/lib/cost-curve.ts";
import { CASE, COST_INDEX, HEADING_KEYS, LABEL_KEYS, MACHINE_LABEL_KEYS, choiceSummary, membersOf, pipeEnds } from "../src/data/ledger-locker.ts";
import { LAYOUTS } from "../src/lib/machine-layout.ts";

const m = CASE.costCurve.model;
const decisionOrFlip = (id: string) => id in CASE.decisions || id in CASE.flipCards;

describe("cost curve", () => {
  it("gives the expected index at every stop", () => {
    const expected = [100, 44.4, 25.9, 16.7, 12.0, 9.3, 8.3, 7.9];
    expect(CASE.costCurve.stops).toEqual([10, 25, 50, 100, 200, 500, 1000, 2000]);
    CASE.costCurve.stops.forEach((n, i) => expect(costIndex(m, n)).toBeCloseTo(expected[i]!, 1));
  });
  it("is 100 at the smallest setup and keeps falling", () => {
    expect(costIndex(m, m.normalizeAtBusinesses)).toBe(100);
    const values = CASE.costCurve.stops.map((n) => costIndex(m, n));
    values.slice(1).forEach((v, i) => expect(v).toBeLessThan(values[i]!));
  });
  it("splits each business's cost into fixed and usage shares", () => {
    expect(fixedShare(m, 10)).toBeCloseTo(100 / 108, 6);
    expect(fixedShare(m, 2000)).toBeCloseTo(0.5 / 8.5, 6);
  });
  it("shows values the way the page writes them", () => {
    expect(showIndex(costIndex(m, 200))).toBe("12");
    expect(showIndex(costIndex(m, 25))).toBe("44.4");
  });
  it("rejects a count of zero", () => {
    expect(() => costIndex(m, 0)).toThrow();
  });
});

describe("decisions", () => {
  it("every choice is one of its own options", () => {
    for (const [id, d] of Object.entries(CASE.decisions)) {
      expect(d.options.map((o) => o.id), id).toContain(d.choiceId);
    }
  });
  it("the decisions section lists real decisions and flip cards", () => {
    const s = CASE.sections.find((x) => x.id === "decisions")!;
    for (const id of s.featuredDecisionIds as string[]) expect(CASE.decisions[id], id).toBeDefined();
    for (const id of s.flipCardIds as string[]) expect(CASE.flipCards[id], id).toBeDefined();
  });
  it("every decision can be summarised for the machine", () => {
    for (const id of [...Object.keys(CASE.decisions), ...Object.keys(CASE.flipCards)]) expect(choiceSummary(id).choice).toBeTruthy();
  });
});

describe("bill journey and machine", () => {
  const { parts, zones, pipes, stops } = CASE.machine;
  it("every decisionIds reference in the bill journey points to a decision or flip card", () => {
    const refs = [...CASE.billJourney.stops.flatMap((s) => s.decisionIds), ...CASE.billJourney.behindEveryStop.decisionIds];
    for (const id of refs) expect(decisionOrFlip(id), id).toBe(true);
  });
  it("every part and zone points to real decisions and real cost items", () => {
    for (const [id, x] of [...Object.entries(parts), ...Object.entries(zones)]) {
      for (const d of x.decisionIds) expect(decisionOrFlip(d), `${id} -> ${d}`).toBe(true);
      for (const c of x.costs) expect(COST_INDEX.has(c), `${id} -> ${c}`).toBe(true);
    }
  });
  it("every part sits in a real zone, and zones nest properly", () => {
    for (const [id, p] of Object.entries(parts)) expect(zones[p.zone], id).toBeDefined();
    for (const [id, z] of Object.entries(zones)) if (z.parent) expect(zones[z.parent], id).toBeDefined();
    expect(membersOf("region")).toEqual(expect.arrayContaining(["signin", "upload", "queue", "reading", "vault", "database"]));
  });
  it("pipes join real parts, and each stop follows them", () => {
    for (const p of pipes) for (const end of pipeEnds(p)) expect(parts[end], p).toBeDefined();
    expect(Object.keys(stops)).toEqual(CASE.billJourney.stops.map((s) => s.id));
    for (const [id, s] of Object.entries(stops)) {
      expect(s.parts.length, id).toBeGreaterThan(0);
      for (const p of s.parts) expect(parts[p], `${id} -> ${p}`).toBeDefined();
      for (const p of s.path) expect(pipes, `${id} -> ${p}`).toContain(p);
    }
  });
  it("both layouts draw every part and every pipe", () => {
    for (const L of Object.values(LAYOUTS)) {
      expect(Object.keys(L.parts).sort()).toEqual(Object.keys(parts).sort());
      expect(Object.keys(L.pipes).sort()).toEqual([...pipes].sort());
    }
  });
});

describe("interface text", () => {
  it("every label the page uses is written in the content file", () => {
    for (const k of LABEL_KEYS) expect(CASE.labels[k], k).toMatch(/\S/);
    for (const k of HEADING_KEYS) expect(CASE.machine.headings[k], k).toMatch(/\S/);
    for (const k of MACHINE_LABEL_KEYS) expect(String(CASE.machine[k] ?? ""), k).toMatch(/\S/);
  });
});

describe("confidentiality and honesty", () => {
  const text = readFileSync(new URL("../src/data/ledger-locker.json", import.meta.url), "utf8");
  it("shows no currency symbols or amounts", () => {
    expect(text).not.toMatch(/[₹$€£¥]|\b(INR|USD|EUR|GBP|lakh|crore|rupees?)\b/i);
  });
  it("never says the product was built, launched or used", () => {
    expect(text).not.toMatch(/\b(launched|shipped|went live|is live|users love|pilot results|our users)\b/i);
  });
  it("speaks as Actuate Ops, never as one person", () => {
    expect(text).not.toMatch(/\b(I|I'd|I'm|my|me)\b/);
  });
});
