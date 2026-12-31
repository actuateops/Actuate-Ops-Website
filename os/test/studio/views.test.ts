// The board's Timeline and Calendar views (task 7): their pure layout, from
// src/pages/studio/views/layout.ts. Bars span start to due, zoom sets the
// day width and the range, the Today line sits in the middle of today's
// column, undated items are listed apart; month grids start on Monday,
// run to the Sunday after the month ends, and know leap years.
import { describe, expect, it } from "vitest";
import { addDays, DAY_WIDTH, isLeap, mondayOf, monthGrid, monthOf, placeOnDays, shiftMonth, sundayOf, timelineLayout, weekdayOf, type TimelineItem, type TimelineStage } from "../../src/pages/studio/views/layout.ts";
const stages: TimelineStage[] = [
  { id: "s2", name: "Build", colour: "green", order: 1 },
  { id: "s1", name: "Design", colour: "blue", order: 0 },
  { id: "s3", name: "Launch", colour: "red", order: 2 },
];
const item = (id: string, stage_id: string, start: string, due: string, order = 0, status = "working"): TimelineItem => ({ id, stage_id, title: `Item ${id}`, status, start, due, order });
// 4 Jan 2027 is a Monday; today is Wednesday 6 Jan.
const today = "2027-01-06";
const items = [
  item("a", "s1", "2027-01-04", "2027-01-08", 0, "done"),
  item("b", "s2", "2027-01-11", "2027-01-22", 0),
  item("c", "s2", "", "2027-01-25", 1, "not_started"),
  item("d", "s1", "", "", 1, "not_started"),
  item("e", "s3", "", "", 0, "stuck"),
];
describe("dates", () => {
  it("adds days across months and years, and finds weekdays from Monday", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(weekdayOf("2027-01-04")).toBe(0);
    expect(weekdayOf("2027-01-10")).toBe(6);
    expect(mondayOf("2027-01-01")).toBe("2026-12-28");
    expect(mondayOf("2027-01-04")).toBe("2027-01-04");
    expect(sundayOf("2027-01-04")).toBe("2027-01-10");
    expect(sundayOf("2027-01-10")).toBe("2027-01-10");
  });
  it("knows leap years, including centuries", () => {
    expect([2024, 2028, 2000].map(isLeap)).toEqual([true, true, true]);
    expect([2026, 2027, 1900, 2100].map(isLeap)).toEqual([false, false, false, false]);
  });
  it("moves months across years", () => {
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-05", 14)).toBe("2028-07");
    expect(monthOf("2027-01-06")).toBe("2027-01");
  });
});
describe("timeline layout", () => {
  it("week zoom: from the Monday of the first day to a week after the last, a bar from each start to due", () => {
    const L = timelineLayout(items, stages, today, "week");
    expect(L.dayWidth).toBe(DAY_WIDTH.week);
    expect(L.start).toBe("2027-01-04");
    expect(L.end).toBe("2027-02-07");
    expect(L.days).toBe(35);
    expect(L.width).toBe(35 * L.dayWidth);
    const bar = (id: string) => L.groups.flatMap((g) => g.rows).find((r) => r.item.id === id)!;
    expect(bar("a")).toMatchObject({ start: "2027-01-04", end: "2027-01-08", x: 0, width: 5 * L.dayWidth, days: 5 });
    expect(bar("b")).toMatchObject({ x: 7 * L.dayWidth, width: 12 * L.dayWidth, days: 12, label: "Item b" });
  });
  it("draws an item with only one date as a one-day bar, and puts start and due the right way round", () => {
    const L = timelineLayout([...items, item("f", "s3", "2027-01-20", "", 1), item("g", "s3", "2027-01-15", "2027-01-12", 2)], stages, today, "week");
    const bar = (id: string) => L.groups.flatMap((g) => g.rows).find((r) => r.item.id === id)!;
    expect(bar("c")).toMatchObject({ start: "2027-01-25", end: "2027-01-25", days: 1, width: L.dayWidth, x: 21 * L.dayWidth });
    expect(bar("f")).toMatchObject({ start: "2027-01-20", end: "2027-01-20", days: 1 });
    expect(bar("g")).toMatchObject({ start: "2027-01-12", end: "2027-01-15", days: 4 });
  });
  it("groups rows by stage in the stages' order, each by start date, leaving out stages with nothing dated", () => {
    const L = timelineLayout(items, stages, today, "week");
    expect(L.groups.map((g) => g.id)).toEqual(["s1", "s2"]);
    expect(L.groups[0]).toMatchObject({ name: "Design", colour: "blue" });
    expect(L.groups[1]!.rows.map((r) => r.item.id)).toEqual(["b", "c"]);
  });
  it("lists items with no dates as unscheduled, in stage order", () => {
    const L = timelineLayout(items, stages, today, "week");
    expect(L.unscheduled.map((i) => i.id)).toEqual(["d", "e"]);
    expect(L.groups.flatMap((g) => g.rows).some((r) => r.item.id === "d")).toBe(false);
  });
  it("puts the Today line in the middle of today's column, at either zoom", () => {
    expect(timelineLayout(items, stages, today, "week").todayX).toBe(2.5 * DAY_WIDTH.week);
    expect(timelineLayout(items, stages, today, "month").todayX).toBe(5.5 * DAY_WIDTH.month);
  });
  it("month zoom: whole months, narrower days, the same bars", () => {
    const L = timelineLayout(items, stages, today, "month");
    expect(DAY_WIDTH.month).toBeLessThan(DAY_WIDTH.week);
    expect(L.start).toBe("2027-01-01");
    expect(L.end).toBe("2027-01-31");
    const a = L.groups[0]!.rows[0]!;
    expect(a).toMatchObject({ x: 3 * DAY_WIDTH.month, width: 5 * DAY_WIDTH.month });
    expect(L.months).toEqual([{ key: "2027-01", label: "January 2027", start: "2027-01-01", x: 0, width: 31 * DAY_WIDTH.month }]);
  });
  it("heads the grid with months and weeks (from Monday), clipped to the range", () => {
    const L = timelineLayout(items, stages, today, "week");
    expect(L.months.map((m) => [m.label, m.x, m.width])).toEqual([
      ["January 2027", 0, 28 * L.dayWidth],
      ["February 2027", 28 * L.dayWidth, 7 * L.dayWidth],
    ]);
    expect(L.weeks.map((w) => w.label)).toEqual(["4 Jan", "11 Jan", "18 Jan", "25 Jan", "1 Feb"]);
    expect(L.weeks.every((w) => w.width === 7 * L.dayWidth)).toBe(true);
    const M = timelineLayout(items, stages, today, "month");
    // 1 Jan 2027 is a Friday: the first week is cut to its last three days.
    expect(M.weeks[0]).toMatchObject({ start: "2026-12-28", label: "28 Dec", x: 0, width: 3 * M.dayWidth });
    expect(M.weeks[1]).toMatchObject({ start: "2027-01-04", x: 3 * M.dayWidth });
    expect(L.daysList.length).toBe(L.days);
    expect(L.daysList.filter((d) => d.weekend).length).toBe(10);
  });
  it("stretches to include today, so the line is always there", () => {
    const L = timelineLayout([item("a", "s1", "2027-03-01", "2027-03-05")], stages, today, "week");
    expect(L.start).toBe("2027-01-04");
    expect(L.todayX).toBe(2.5 * L.dayWidth);
    expect(L.end).toBe("2027-03-14");
  });
  it("still has a range around today with nothing dated", () => {
    const L = timelineLayout([item("d", "s1", "", "")], stages, today, "week");
    expect(L.groups).toEqual([]);
    expect(L.unscheduled).toHaveLength(1);
    expect(L.start).toBe("2027-01-04");
    expect(L.end).toBe("2027-01-17");
    expect(L.todayX).toBe(2.5 * L.dayWidth);
  });
  it("says whether a bar's label fits inside it", () => {
    const L = timelineLayout(items, stages, today, "week");
    const rows = L.groups.flatMap((g) => g.rows);
    expect(rows.find((r) => r.item.id === "b")!.inside).toBe(true);
    expect(rows.find((r) => r.item.id === "c")!.inside).toBe(false);
  });
});
describe("calendar month grid", () => {
  const dates = (m: string) => monthGrid(m).weeks.map((w) => w.map((d) => d.date));
  it("starts every week on Monday and ends on Sunday", () => {
    for (const m of ["2027-01", "2027-02", "2026-03", "2028-02", "2026-11"]) {
      const g = monthGrid(m);
      for (const w of g.weeks) {
        expect(w).toHaveLength(7);
        expect(weekdayOf(w[0]!.date)).toBe(0);
        expect(weekdayOf(w[6]!.date)).toBe(6);
      }
    }
  });
  it("fills the month's edges with days of the months either side", () => {
    // 1 Jan 2027 is a Friday and 31 Jan a Sunday: five weeks from 28 Dec.
    const g = monthGrid("2027-01", "2027-01-06");
    expect(g.label).toBe("January 2027");
    expect(g.start).toBe("2026-12-28");
    expect(g.end).toBe("2027-01-31");
    expect(g.weeks).toHaveLength(5);
    expect(g.weeks[0]!.slice(0, 4).every((d) => !d.inMonth)).toBe(true);
    expect(g.weeks[0]![4]).toMatchObject({ date: "2027-01-01", day: 1, inMonth: true });
    expect(g.weeks.flat().filter((d) => d.inMonth)).toHaveLength(31);
    expect(g.weeks.flat().filter((d) => d.today).map((d) => d.date)).toEqual(["2027-01-06"]);
    expect(g.weeks[0]![5]!.weekend).toBe(true);
    // March 2026 starts on a Sunday and ends on a Tuesday: six weeks.
    expect(dates("2026-03")[0]![0]).toBe("2026-02-23");
    expect(dates("2026-03")).toHaveLength(6);
    expect(dates("2026-03")[5]![6]).toBe("2026-04-05");
  });
  it("has four weeks when February starts on a Monday in a common year", () => {
    expect(dates("2027-02")).toHaveLength(4);
    expect(dates("2027-02")[0]![0]).toBe("2027-02-01");
    expect(dates("2027-02")[3]![6]).toBe("2027-02-28");
  });
  it("knows leap years: 29 February 2028 and 2000, none in 2100", () => {
    const inMonth = (m: string) => monthGrid(m).weeks.flat().filter((d) => d.inMonth).map((d) => d.date);
    expect(inMonth("2028-02")).toHaveLength(29);
    expect(inMonth("2028-02").at(-1)).toBe("2028-02-29");
    expect(inMonth("2000-02")).toHaveLength(29);
    expect(inMonth("2100-02")).toHaveLength(28);
    expect(inMonth("2027-02")).toHaveLength(28);
    expect(monthGrid("2028-02").weeks.flat().find((d) => d.date === "2028-03-01")?.inMonth).toBe(false);
  });
  it("puts items on their due dates, up to a day's room, and counts the rest", () => {
    const g = monthGrid("2027-01");
    const due = (id: string, d: string) => ({ id, due: d });
    const placed = placeOnDays(g, [due("a", "2027-01-06"), due("b", "2027-01-06"), due("c", "2027-01-06"), due("d", "2027-01-06"), due("e", "2027-01-06"), due("f", "2026-12-29"), due("g", "2027-02-01"), due("h", "")], 3);
    expect(placed.get("2027-01-06")).toMatchObject({ more: 2 });
    expect(placed.get("2027-01-06")!.shown.map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(placed.get("2027-01-06")!.all).toHaveLength(5);
    // Days from the months either side that are on the grid show theirs too; days off the grid don't.
    expect(placed.get("2026-12-29")!.shown.map((i) => i.id)).toEqual(["f"]);
    expect(placed.has("2027-02-01")).toBe(false);
    expect(placed.size).toBe(2);
  });
});
