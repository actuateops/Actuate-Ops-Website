// Which website menu items to show now: those without a `when`, and those
// whose `when` says yes. Kept apart from registry.ts (no imports) so tests
// can use it.
export const shownNav = <X, T extends { when?: (x: X) => boolean }>(items: T[], x: X): T[] => items.filter((n) => !n.when || n.when(x));
