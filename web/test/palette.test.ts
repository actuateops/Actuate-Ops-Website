import { describe, expect, it } from "vitest";
import { contrast } from "../src/lib/contrast.ts";
import { PALETTE as p, paletteCss } from "../src/lib/palette.ts";

describe("contrast", () => {
  it("matches known WCAG values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
  it("rejects colours it can't read", () => {
    expect(() => contrast("red", "#ffffff")).toThrow();
  });
});

describe("palette meets WCAG 2.2 AA", () => {
  it("text", () => {
    expect(contrast(p.ink, p.bg)).toBeGreaterThanOrEqual(7);
    expect(contrast(p.ink, p.surface)).toBeGreaterThanOrEqual(7);
    expect(contrast(p.body, p.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.body, p.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.muted, p.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.muted, p.bg2)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.muted, p.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.accentText, p.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.accentText, p.bg2)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5);
  });
  it("controls and focus", () => {
    expect(contrast(p.control, p.bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.ring, p.bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(p.ring, p.surface)).toBeGreaterThanOrEqual(3);
  });
  it("becomes CSS custom properties", () => {
    const css = paletteCss();
    expect(css.startsWith(":root{color-scheme:light;")).toBe(true);
    expect(css).toContain("--on-accent:#121212;");
    expect(css).toContain("--accent-text:#b83a0b;");
  });
});
