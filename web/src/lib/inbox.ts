// The living inbox game, as pure state. The page (scripts/inbox.ts) only
// draws what this returns, so the rules are easy to test.

export type Lane = "software" | "ai" | "you";

export interface Item {
  id: string;
  lane: Lane;
}

export interface Card {
  id: string;
  /** Where the visitor (or "sort the rest") put it; null while still in the inbox. */
  placed: Lane | null;
  /** True when the visitor chose the lane themselves, false when we sorted it. */
  byVisitor: boolean;
  approved: boolean;
}

export interface State {
  cards: Card[];
}

export function createState(items: readonly Item[]): State {
  return { cards: items.map((i) => ({ id: i.id, placed: null, byVisitor: false, approved: false })) };
}

const update = (state: State, id: string, fn: (c: Card) => Card): State => ({
  cards: state.cards.map((c) => (c.id === id ? fn(c) : c)),
});

/** The visitor puts a message in a lane. Already-sorted messages don't move. */
export function place(state: State, id: string, lane: Lane): State {
  return update(state, id, (c) => (c.placed ? c : { ...c, placed: lane, byVisitor: true }));
}

/** Every message still in the inbox goes to the lane we'd choose. */
export function sortRest(state: State, items: readonly Item[]): State {
  const lanes = new Map(items.map((i) => [i.id, i.lane]));
  return { cards: state.cards.map((c) => (c.placed ? c : { ...c, placed: lanes.get(c.id) ?? null, byVisitor: false })) };
}

/** Approving only makes sense for messages a person handles. */
export function approve(state: State, id: string, items: readonly Item[]): State {
  const lane = items.find((i) => i.id === id)?.lane;
  return update(state, id, (c) => (c.placed && lane === "you" ? { ...c, approved: true } : c));
}

export interface Score {
  total: number;
  /** Placed by the visitor. */
  guessed: number;
  /** Placed by the visitor in the lane we'd choose. */
  matched: number;
  remaining: number;
  approved: number;
}

export function score(state: State, items: readonly Item[]): Score {
  const lanes = new Map(items.map((i) => [i.id, i.lane]));
  const mine = state.cards.filter((c) => c.byVisitor);
  return {
    total: state.cards.length,
    guessed: mine.length,
    matched: mine.filter((c) => c.placed === lanes.get(c.id)).length,
    remaining: state.cards.filter((c) => !c.placed).length,
    approved: state.cards.filter((c) => c.approved).length,
  };
}

/** A short, plain sentence about how the visitor did. */
export function scoreLine(s: Score): string {
  if (s.guessed === 0 && s.remaining === s.total) return "Pick a lane for each message.";
  if (s.remaining > 0) return `${s.matched} of ${s.guessed} sorted the way we would. ${s.remaining} to go.`;
  if (s.guessed === 0) return "Sorted our way. Most of the inbox never needed AI.";
  return `You matched us on ${s.matched} of ${s.guessed}. Most of the inbox never needed AI.`;
}
