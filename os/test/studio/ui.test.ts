// The design kit's rules: every colour pair passes WCAG AA, and the pure
// helpers behind the status bar, date cells, timeline pills, avatars and
// board keyboard movement.
import { describe, expect, it } from "vitest";
import { AVATAR_COLOURS, contrast, GROUP_SHADES, INK, luminance, PRIORITY_FILLS, rgbOf, STATUS_FILLS, SURFACE, WHITE } from "../../shared/products/studio/colours.ts";
import { GROUP_COLOURS, PRIORITIES, STATUS_COLOURS } from "../../shared/products/studio/vocab.ts";
import { avatarColour, countsInWords, dayLabel, daysBetween, initials, isOverdue, nextCell, statusCounts, timelineDays, timelineLabel, timelineShare, type StatusOption } from "../../src/pages/studio/ui/logic.ts";

const AA = 4.5;

describe("contrast", () => {
  it("follows WCAG: black on white is 21, a colour on itself is 1", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#ffffff", "#000")).toBeCloseTo(21, 5);
    expect(contrast("#0062cc", "#0062cc")).toBe(1);
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
    expect(luminance("#000000")).toBe(0);
    // A known pair: #777 on white is about 4.48 (just fails AA).
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
  it("reads short and long hex, and refuses what isn't a colour", () => {
    expect(rgbOf("#06c")).toEqual([0, 102, 204]);
    expect(rgbOf("0062CC")).toEqual([0, 98, 204]);
    expect(() => rgbOf("blue")).toThrow();
  });
});

describe("the palette", () => {
  it("has a fill and text colour for every status colour, each passing 4.5:1", () => {
    for (const c of STATUS_COLOURS) {
      const f = STATUS_FILLS[c];
      expect(f, c).toBeDefined();
      expect(contrast(f.fill, f.text), `${c}: ${f.text} on ${f.fill}`).toBeGreaterThanOrEqual(AA);
    }
  });
  it("has a strip and a title shade for every group colour, the title passing 4.5:1 on white", () => {
    for (const c of GROUP_COLOURS) {
      const g = GROUP_SHADES[c];
      expect(g, c).toBeDefined();
      expect(contrast(g.title, WHITE), `${c}: ${g.title} on white`).toBeGreaterThanOrEqual(AA);
      // The title is the strip's darker shade (or the strip itself when it's already dark).
      expect(luminance(g.title), c).toBeLessThanOrEqual(luminance(g.strip));
    }
  });
  it("has a cell for every priority, each passing 4.5:1", () => {
    for (const p of PRIORITIES) {
      const f = PRIORITY_FILLS[p.value];
      expect(f, p.value).toBeDefined();
      expect(contrast(f.fill, f.text), `${p.value}: ${f.text} on ${f.fill}`).toBeGreaterThanOrEqual(AA);
    }
  });
  it("gives avatars and body text enough contrast", () => {
    for (const a of AVATAR_COLOURS) expect(contrast(a, WHITE), a).toBeGreaterThanOrEqual(AA);
    expect(contrast(INK, SURFACE.bg)).toBeGreaterThanOrEqual(AA);
    expect(contrast(SURFACE.secondary, SURFACE.card)).toBeGreaterThanOrEqual(AA);
    expect(contrast(SURFACE.secondary, SURFACE.bg)).toBeGreaterThanOrEqual(AA);
    expect(contrast(INK, SURFACE.selected)).toBeGreaterThanOrEqual(AA);
    expect(contrast(INK, SURFACE.hover)).toBeGreaterThanOrEqual(AA);
  });
});

const OPTIONS: StatusOption[] = [
  { value: "not_started", label: "Not started", colour: "grey" },
  { value: "working", label: "Working on it", colour: "orange" },
  { value: "stuck", label: "Stuck", colour: "red" },
  { value: "done", label: "Done", colour: "green" },
];

describe("status counts", () => {
  it("counts each status in the options' order and skips the ones nobody has", () => {
    const c = statusCounts(["done", "working", "done", "done", "not_started"], OPTIONS);
    expect(c.map((x) => [x.value, x.count])).toEqual([
      ["not_started", 1],
      ["working", 1],
      ["done", 3],
    ]);
    expect(c.map((x) => x.share)).toEqual([0.2, 0.2, 0.6]);
    expect(c.map((x) => x.percent)).toEqual([20, 20, 60]);
    expect(c[2]).toMatchObject({ label: "Done", colour: "green" });
  });
  it("makes the percents add up to 100", () => {
    const c = statusCounts(["done", "working", "stuck"], OPTIONS);
    expect(c.map((x) => x.percent)).toEqual([34, 33, 33]);
    const seven = statusCounts(["done", "done", "working", "working", "stuck", "stuck", "not_started"], OPTIONS);
    expect(seven.reduce((a, x) => a + x.percent, 0)).toBe(100);
    for (const x of seven) expect(x.share).toBeCloseTo(x.count / 7, 10);
  });
  it("ignores empty and unknown values, and has nothing to count for an empty list", () => {
    expect(statusCounts([null, undefined, "lost", "done"], OPTIONS)).toEqual([{ ...OPTIONS[3], count: 1, share: 1, percent: 100 }]);
    expect(statusCounts([], OPTIONS)).toEqual([]);
    expect(statusCounts(["lost"], OPTIONS)).toEqual([]);
  });
  it("puts the counts in words", () => {
    expect(countsInWords(statusCounts(["done", "done", "working", "stuck"], OPTIONS))).toBe("1 Working on it, 1 Stuck and 2 Done");
    expect(countsInWords(statusCounts(["done"], OPTIONS))).toBe("1 Done");
    expect(countsInWords([])).toBe("No items");
  });
});

describe("overdue", () => {
  const today = "2027-01-10";
  it("is a due date before today on work that isn't done", () => {
    expect(isOverdue("2027-01-09", today, false)).toBe(true);
    expect(isOverdue("2026-12-31", today, false)).toBe(true);
  });
  it("isn't today, the future, done work or no date", () => {
    expect(isOverdue("2027-01-10", today, false)).toBe(false);
    expect(isOverdue("2027-01-11", today, false)).toBe(false);
    expect(isOverdue("2027-01-01", today, true)).toBe(false);
    expect(isOverdue(null, today, false)).toBe(false);
    expect(isOverdue(undefined, today, false)).toBe(false);
    expect(isOverdue("soon", today, false)).toBe(false);
  });
  it("writes a date with the year only when it isn't this year's", () => {
    expect(dayLabel("2027-01-03", today)).toBe("3 Jan");
    expect(dayLabel("2026-12-28", today)).toBe("28 Dec 2026");
  });
});

describe("timeline", () => {
  it("counts days with both ends, across months and years", () => {
    expect(daysBetween("2027-01-03", "2027-01-17")).toBe(14);
    expect(daysBetween("2026-12-28", "2027-01-04")).toBe(7);
    expect(daysBetween("2027-01-04", "2026-12-28")).toBe(-7);
    expect(timelineDays("2027-01-03", "2027-01-17")).toBe(15);
    expect(timelineDays("2027-01-03", "2027-01-03")).toBe(1);
    expect(timelineDays("2027-02-27", "2027-03-01")).toBe(3);
  });
  it("labels a span in one month, across two, and a single day", () => {
    expect(timelineLabel("2027-01-03", "2027-01-17")).toBe("3 – 17 Jan");
    expect(timelineLabel("2026-12-28", "2027-01-04")).toBe("28 Dec – 4 Jan");
    expect(timelineLabel("2027-01-31", "2027-02-02")).toBe("31 Jan – 2 Feb");
    expect(timelineLabel("2027-01-03", "2027-01-03")).toBe("3 Jan");
  });
  it("fills the part that's behind us, counting today", () => {
    // 3 to 17 Jan is 15 days.
    expect(timelineShare("2027-01-03", "2027-01-17", "2027-01-02")).toBe(0);
    expect(timelineShare("2027-01-03", "2027-01-17", "2027-01-03")).toBeCloseTo(1 / 15, 10);
    expect(timelineShare("2027-01-03", "2027-01-17", "2027-01-10")).toBeCloseTo(8 / 15, 10);
    expect(timelineShare("2027-01-03", "2027-01-17", "2027-01-17")).toBe(1);
    expect(timelineShare("2027-01-03", "2027-01-17", "2027-02-01")).toBe(1);
  });
  it("is full once the work is done, whatever the date", () => {
    expect(timelineShare("2027-01-03", "2027-01-17", "2027-01-01", true)).toBe(1);
    expect(timelineShare("2027-01-03", "2027-01-17", "2027-01-05", true)).toBe(1);
  });
});

describe("avatars", () => {
  it("takes the first and last name's letters", () => {
    expect(initials("Riya Sharma")).toBe("RS");
    expect(initials("Neelesh Kumar Jain")).toBe("NJ");
    expect(initials("kabir")).toBe("K");
    expect(initials("Dr. Asha Rao")).toBe("AR");
    expect(initials("  ")).toBe("?");
    expect(initials("Ananya (Design)")).toBe("AD");
  });
  it("gives the same name the same colour, from the palette", () => {
    expect(avatarColour("Riya Sharma")).toBe(avatarColour("riya sharma "));
    expect(AVATAR_COLOURS).toContain(avatarColour("Kabir Rao"));
    const many = new Set(["Riya Sharma", "Kabir Rao", "Neelesh Jain", "Meera Iyer", "Arjun Mehta", "Sana Khan", "Vikram Das", "Zoya Ali"].map(avatarColour));
    expect(many.size).toBeGreaterThan(3);
  });
});

describe("board keyboard movement", () => {
  const at = { row: 2, col: 3 };
  it("moves one cell with the arrows and stops at the edges", () => {
    expect(nextCell(at, "ArrowUp", 5, 6)).toEqual({ row: 1, col: 3 });
    expect(nextCell(at, "ArrowDown", 5, 6)).toEqual({ row: 3, col: 3 });
    expect(nextCell(at, "ArrowLeft", 5, 6)).toEqual({ row: 2, col: 2 });
    expect(nextCell(at, "ArrowRight", 5, 6)).toEqual({ row: 2, col: 4 });
    expect(nextCell({ row: 0, col: 0 }, "ArrowUp", 5, 6)).toEqual({ row: 0, col: 0 });
    expect(nextCell({ row: 0, col: 0 }, "ArrowLeft", 5, 6)).toEqual({ row: 0, col: 0 });
    expect(nextCell({ row: 4, col: 5 }, "ArrowDown", 5, 6)).toEqual({ row: 4, col: 5 });
    expect(nextCell({ row: 4, col: 5 }, "ArrowRight", 5, 6)).toEqual({ row: 4, col: 5 });
  });
  it("jumps with Home, End, Ctrl and the page keys", () => {
    expect(nextCell(at, "Home", 5, 6)).toEqual({ row: 2, col: 0 });
    expect(nextCell(at, "End", 5, 6)).toEqual({ row: 2, col: 5 });
    expect(nextCell(at, "Home", 5, 6, { ctrl: true })).toEqual({ row: 0, col: 0 });
    expect(nextCell(at, "End", 5, 6, { ctrl: true })).toEqual({ row: 4, col: 5 });
    expect(nextCell(at, "PageDown", 30, 6)).toEqual({ row: 12, col: 3 });
    expect(nextCell(at, "PageUp", 30, 6)).toEqual({ row: 0, col: 3 });
    expect(nextCell(at, "PageDown", 30, 6, { page: 5 })).toEqual({ row: 7, col: 3 });
  });
  it("keeps a position that fell outside the board inside it, and ignores other keys", () => {
    expect(nextCell({ row: 9, col: 9 }, "ArrowLeft", 3, 3)).toEqual({ row: 2, col: 1 });
    expect(nextCell(at, "Enter", 5, 6)).toBeNull();
    expect(nextCell(at, "a", 5, 6)).toBeNull();
    expect(nextCell(at, "ArrowDown", 0, 6)).toBeNull();
  });
});
