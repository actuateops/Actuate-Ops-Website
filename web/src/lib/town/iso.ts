// Isometric drawing kit for the town, run at build time. Returns SVG markup
// strings. Ported from docs/redesign/mockups/town-themes/app.js.
// Grid: x runs down-right, y runs down-left, z is up. One tile = T px wide.
import { PAPER } from "./palette.ts";

export const T = 32;
export const Z = 21;
export type Pt = [number, number];
export const P = (x: number, y: number, z = 0): Pt => [(x - y) * T, ((x + y) * T) / 2 - z * Z];
const f = (n: number) => (Math.round(n * 10) / 10).toString();
export const pts = (a: Pt[]) => a.map((p) => `${f(p[0])},${f(p[1])}`).join(" ");
export const num = f;

/** Lighten (a > 0, towards white) or darken (a < 0) a #rrggbb colour. */
export function shade(hex: string, a: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(a < 0 ? v * (1 + a) : v + (255 - v) * a)));
  return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, "0")).join("");
}

// Blinking windows carry their unlit colour in --off, which the CSS animation returns to.
export const poly = (a: Pt[], fill: string, cls = "") =>
  `<polygon points="${pts(a)}" fill="${fill}"${cls ? ` class="${cls}"` : ""}${/\bblink\b/.test(cls) ? ` style="--off:${fill}"` : ""}/>`;

/** A box: three faces, shaded from one colour. */
export function box(x: number, y: number, w: number, d: number, h: number, c: string, z0 = 0, cls = ""): string {
  const sh = PAPER.shade;
  const top: Pt[] = [P(x, y, z0 + h), P(x + w, y, z0 + h), P(x + w, y + d, z0 + h), P(x, y + d, z0 + h)];
  const left: Pt[] = [P(x, y + d, z0), P(x + w, y + d, z0), P(x + w, y + d, z0 + h), P(x, y + d, z0 + h)];
  const right: Pt[] = [P(x + w, y, z0), P(x + w, y + d, z0), P(x + w, y + d, z0 + h), P(x + w, y, z0 + h)];
  return `<g class="box${cls ? " " + cls : ""}">${poly(left, shade(c, sh.left), "face-left")}${poly(right, shade(c, sh.right), "face-right")}${poly(top, shade(c, sh.top), "face-top")}</g>`;
}
/** Quad on the south-west face (y = y + d): u along x, z up. */
export const qL = (x: number, y: number, d: number, u0: number, u1: number, z0: number, z1: number, fill: string, cls = "detail") =>
  poly([P(x + u0, y + d, z0), P(x + u1, y + d, z0), P(x + u1, y + d, z1), P(x + u0, y + d, z1)], fill, cls);
/** Quad on the south-east face (x = x + w): v along y. */
export const qR = (x: number, y: number, w: number, v0: number, v1: number, z0: number, z1: number, fill: string, cls = "detail") =>
  poly([P(x + w, y + v0, z0), P(x + w, y + v1, z0), P(x + w, y + v1, z1), P(x + w, y + v0, z1)], fill, cls);

/** A gable roof with the ridge along x. */
export function gable(x: number, y: number, w: number, d: number, h: number, hr: number, c: string): string {
  const sh = PAPER.shade;
  const back: Pt[] = [P(x, y, h), P(x + w, y, h), P(x + w, y + d / 2, h + hr), P(x, y + d / 2, h + hr)];
  const end: Pt[] = [P(x + w, y, h), P(x + w, y + d, h), P(x + w, y + d / 2, h + hr)];
  const front: Pt[] = [P(x, y + d, h), P(x + w, y + d, h), P(x + w, y + d / 2, h + hr), P(x, y + d / 2, h + hr)];
  return poly(back, shade(c, sh.roofBack), "roof face-top") + poly(end, shade(c, sh.roofEnd), "roof face-right") + poly(front, shade(c, sh.roofFront), "roof face-left");
}

/** A cut-paper tree: trunk, a pointed leaf of card, a lighter leaf on it, a cut vein. */
export function tree(x: number, y: number, s = 1, c: string = PAPER.tree.leaf): string {
  const [tx, ty] = P(x, y, 0);
  const cx = tx, cy = ty - 20 * s, r = 10 * s;
  const leaf = (lx: number, ly: number, k: number) =>
    `M${f(lx)},${f(ly - 1.9 * k)} C${f(lx + 1.25 * k)},${f(ly - 0.9 * k)} ${f(lx + 1.12 * k)},${f(ly + 0.85 * k)} ${f(lx)},${f(ly + 0.95 * k)} C${f(lx - 1.12 * k)},${f(ly + 0.85 * k)} ${f(lx - 1.25 * k)},${f(ly - 0.9 * k)} ${f(lx)},${f(ly - 1.9 * k)}Z`;
  const main = leaf(cx, cy + 0.2 * r, r);
  return `<g class="tree">` +
    // flat shadow (shown when the soft SVG filters are off: phones, reduced motion)
    `<path class="flat-sh" d="${main}" transform="translate(3 4)" fill="${PAPER.shadow}" opacity=".2"/>` +
    `<rect class="trunk" x="${f(tx - 1.5)}" y="${f(ty - 14 * s)}" width="3" height="${f(14 * s)}" fill="${PAPER.tree.trunk}"/>` +
    `<path class="leaf" d="${main}" fill="${c}"/>` +
    `<path class="leaf-hi" d="${leaf(cx - 0.18 * r, cy + 0.15 * r, r * 0.62)}" fill="${shade(c, PAPER.tree.highlight)}"/>` +
    `<path class="vein" d="M${f(cx)},${f(cy + 0.95 * r)} L${f(cx)},${f(cy - 1.2 * r)}" fill="none" stroke="${PAPER.tree.vein}" stroke-width="${Math.max(0.8, r * 0.09).toFixed(2)}" stroke-linecap="round" opacity=".75"/>` +
    `</g>`;
}

export const pole = (x1: number, y1: number, x2: number, y2: number, w = 2, color: string = PAPER.metal, cap = "") =>
  `<line class="pole" x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${color}" stroke-width="${w}"${cap}/>`;

/** Rows of windows on the south-west face. Every 5th is lit at rest; every 7th blinks (CSS). */
let winCount = 0;
export const resetWindows = () => (winCount = 0);
const winCls = () => {
  const i = winCount++;
  return i % 7 === 3 ? "win blink" : i % 5 === 0 ? "win on" : "win";
};
export function winRowsL(x: number, y: number, d: number, w: number, z0: number, z1: number, n: number, rows: number, rh: number, fill: string = PAPER.win.left) {
  let s = "";
  const gap = w / n;
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < n; i++) {
      const za = z0 + r * ((z1 - z0) / rows) + 0.12;
      s += qL(x, y, d, i * gap + gap * 0.22, i * gap + gap * 0.78, za, za + rh, fill, winCls());
    }
  return s;
}
export function winRowsR(x: number, y: number, w: number, d: number, z0: number, z1: number, n: number, rows: number, rh: number, fill: string = PAPER.win.right) {
  let s = "";
  const gap = d / n;
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < n; i++) {
      const za = z0 + r * ((z1 - z0) / rows) + 0.12;
      s += qR(x, y, w, i * gap + gap * 0.22, i * gap + gap * 0.78, za, za + rh, fill, winCls());
    }
  return s;
}
export const win = winCls;

/** Convex hull (monotone chain), for the pre-drawn flat shadows. */
export function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: Pt[] = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** The corners of a box, for shadows. */
export const corners = (x: number, y: number, w: number, d: number, h: number, z0 = 0): Pt[] => [
  P(x, y, z0), P(x + w, y, z0), P(x + w, y + d, z0), P(x, y + d, z0),
  P(x, y, z0 + h), P(x + w, y, z0 + h), P(x + w, y + d, z0 + h), P(x, y + d, z0 + h),
];
