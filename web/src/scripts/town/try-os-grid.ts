// Column spans for the Try your AI OS KPI cards on a 6-column grid, so a row
// never holds a single card alone. Shared by the page (build time, the
// default state) and try-os.ts (in the browser). No imports: keep it tiny.

/** Cards per row for n cards with at most `max` per row (no row of one). */
export function rowSizes(n: number, max: number): number[] {
  if (n <= 0) return [];
  const rows = Math.ceil(n / max);
  const sizes: number[] = [];
  for (let i = 0; i < rows; i++) sizes.push(Math.floor(n / rows) + (i < n % rows ? 1 : 0));
  if (n > 1 && sizes.includes(1)) {
    sizes.pop();
    sizes[sizes.length - 1]! += 1;
  }
  return sizes;
}

/** The 6-column span of each of n cards, in order. */
export function spans(n: number, max: number): number[] {
  return rowSizes(n, max).flatMap((size) => Array.from({ length: size }, () => 6 / size));
}
