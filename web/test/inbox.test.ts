import { describe, expect, it } from "vitest";
import { approve, createState, place, score, scoreLine, sortRest, type Item } from "../src/lib/inbox.ts";

const items: Item[] = [
  { id: "a", lane: "software" },
  { id: "b", lane: "ai" },
  { id: "c", lane: "you" },
];

describe("inbox", () => {
  it("starts with everything in the inbox", () => {
    const s = score(createState(items), items);
    expect(s).toEqual({ total: 3, guessed: 0, matched: 0, remaining: 3, approved: 0 });
    expect(scoreLine(s)).toBe("Pick a lane for each message.");
  });

  it("counts the visitor's matches", () => {
    let st = place(createState(items), "a", "software");
    st = place(st, "b", "you");
    const s = score(st, items);
    expect(s).toMatchObject({ guessed: 2, matched: 1, remaining: 1 });
    expect(scoreLine(s)).toBe("1 of 2 sorted the way we would. 1 to go.");
  });

  it("doesn't move a message once it's placed", () => {
    let st = place(createState(items), "a", "ai");
    st = place(st, "a", "software");
    expect(st.cards.find((c) => c.id === "a")?.placed).toBe("ai");
  });

  it("sorts the rest our way without counting them as the visitor's", () => {
    let st = place(createState(items), "a", "software");
    st = sortRest(st, items);
    const s = score(st, items);
    expect(s).toMatchObject({ guessed: 1, matched: 1, remaining: 0 });
    expect(st.cards.map((c) => c.placed)).toEqual(["software", "ai", "you"]);
    expect(scoreLine(s)).toMatch(/^You matched us on 1 of 1/);
    expect(scoreLine(score(sortRest(createState(items), items), items))).toMatch(/^Sorted our way/);
  });

  it("only approves placed messages a person handles", () => {
    let st = createState(items);
    st = approve(st, "c", items);
    expect(score(st, items).approved).toBe(0);
    st = sortRest(st, items);
    st = approve(st, "a", items);
    st = approve(st, "c", items);
    expect(score(st, items).approved).toBe(1);
  });
});
