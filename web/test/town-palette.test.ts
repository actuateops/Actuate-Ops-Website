import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast } from "../src/lib/contrast.ts";

// The town site's colours live in src/styles/town/tokens.css; read them from
// there so the test checks what the pages actually use (WCAG 2.2 AA).
const css = readFileSync(new URL("../src/styles/town/tokens.css", import.meta.url), "utf8");
const tokens = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1]!, m[2]!]));
const t = (name: string) => {
  const v = tokens[name];
  if (!v) throw new Error(`Missing token --${name}`);
  return v;
};
const SHEETS = ["sheet-terracotta", "sheet-mustard", "sheet-sage", "sheet-ink", "sheet-pink"];
const LIGHT = ["paper", "paper-raised", "card", ...SHEETS];

describe("town tokens meet WCAG 2.2 AA", () => {
  it("headings reach 7:1 on paper, cards and every section sheet", () => {
    for (const b of LIGHT) expect(contrast(t("ink"), t(b)), `ink on ${b}`).toBeGreaterThanOrEqual(7);
  });
  it("secondary and accent text reach 4.5:1 on paper, cards and every sheet", () => {
    for (const b of LIGHT) {
      expect(contrast(t("ink-2"), t(b)), `ink-2 on ${b}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t("accent-ink"), t(b)), `accent-ink on ${b}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("text on fills reaches 4.5:1", () => {
    expect(contrast(t("on-accent"), t("accent"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t("accent-ink"), t("accent-soft"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t("label-ink"), t("label-bg"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t("sample-ink"), t("sample-bg"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t("ok"), t("ok-bg"))).toBeGreaterThanOrEqual(4.5);
    for (const b of ["dark", "dark-raised"]) {
      expect(contrast(t("on-dark"), t(b)), `on-dark on ${b}`).toBeGreaterThanOrEqual(7);
      expect(contrast(t("on-dark-2"), t(b)), `on-dark-2 on ${b}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t("accent-on-dark"), t(b)), `accent-on-dark on ${b}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("software screens (--ui-*) reach 4.5:1", () => {
    for (const b of ["ui-bg", "ui-surface"]) {
      expect(contrast(t("ui-ink"), t(b))).toBeGreaterThanOrEqual(7);
      expect(contrast(t("ui-ink-2"), t(b))).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(t("ui-on-accent"), t("ui-accent"))).toBeGreaterThanOrEqual(4.5);
  });
  it("controls and focus rings reach 3:1", () => {
    for (const b of LIGHT) {
      expect(contrast(t("control-line"), t(b)), `control-line on ${b}`).toBeGreaterThanOrEqual(3);
      expect(contrast(t("focus"), t(b)), `focus on ${b}`).toBeGreaterThanOrEqual(3);
      expect(contrast(t("accent"), t(b)), `accent (button fill) on ${b}`).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(t("accent-on-dark"), t("dark")), "focus on dark").toBeGreaterThanOrEqual(3);
  });
});
