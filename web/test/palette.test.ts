import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast } from "../src/lib/contrast.ts";

// The colours live in src/styles/tokens.css; read them from there so the
// test always checks what the site actually uses.
const css = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
const tokens = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1]!, m[2]!]));
const t = (name: string) => {
  const v = tokens[name];
  if (!v) throw new Error(`Missing token --${name}`);
  return v;
};

describe("contrast", () => {
  it("matches known WCAG values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
  it("rejects colours it can't read", () => {
    expect(() => contrast("red", "#ffffff")).toThrow();
  });
});

describe("tokens meet WCAG 2.2 AA", () => {
  const backgrounds = ["bg", "bg2", "surface"];
  it("headlines reach 7:1 on every background", () => {
    for (const b of backgrounds) expect(contrast(t("ink"), t(b))).toBeGreaterThanOrEqual(7);
  });
  it("running text, labels and accent text reach 4.5:1 on every background", () => {
    for (const b of backgrounds) {
      for (const fg of ["body", "muted", "accent-text"]) {
        expect(contrast(t(fg), t(b)), `${fg} on ${b}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it("text on fills reaches 4.5:1", () => {
    expect(contrast(t("on-accent"), t("accent"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t("lane-sw-ink"), t("lane-sw"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t("lane-ai-ink"), t("lane-ai"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t("lane-you-ink"), t("lane-you"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(t("on-night"), t("night"))).toBeGreaterThanOrEqual(7);
    expect(contrast(t("on-night-muted"), t("night"))).toBeGreaterThanOrEqual(4.5);
  });
  it("controls and focus rings reach 3:1", () => {
    for (const b of backgrounds) {
      expect(contrast(t("control"), t(b)), `control on ${b}`).toBeGreaterThanOrEqual(3);
      expect(contrast(t("ring"), t(b)), `ring on ${b}`).toBeGreaterThanOrEqual(3);
    }
  });
});
