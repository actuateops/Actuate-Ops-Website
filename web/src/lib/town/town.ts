// The town as build-time SVG: the big town (hero), the mini-map and a small
// icon of each building. Every building in the town and the mini-map is an
// <a href> to its page with an accessible name, so the town works without
// JavaScript. Client scripts (src/scripts/town/) only add tips, zoom and
// parallax, and find their targets through the data attributes below.
//
// Data attributes in the output:
//   data-stop="<id>"   on every building link (town, mini-map) and icon
//   data-depth="<n>"   on every paper layer the hero parallax may move
//   data-tip           on links that show the hover tip
import { PAPER } from "./palette.ts";
import { DRAW, HEIGHT, type BuildingId } from "./buildings.ts";
import { P, Z, box, hull, num as f, poly, pts, resetWindows, type Pt } from "./iso.ts";
import { MILESTONES, STOPS, stop, stopNumber, type Stop, type StopId } from "../../data/town/site.ts";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Block position of each building on the 3 x 3 grid. */
const BLOCK: Record<BuildingId, [number, number]> = {
  build: [0, 0], grow: [1, 0], design: [2, 0],
  data: [0, 1], aios: [1, 1], care: [2, 1],
  work: [0, 2], about: [1, 2], talk: [2, 2],
};
const N = 14;
const ROADS = [4, 9]; // roads along x and y at 4 and 9; y = 9 is the How road
const BLOCK_AT = [0, 5, 10];
const HOW_MS: Pt[] = [[2, 9.5], [6.9, 9.5], [12, 9.5]];
const isBuilding = (id: StopId): id is BuildingId => id in BLOCK;
/** What the tip script shows: name, line and "Stop 01". */
const tipData = (st: Stop) => `data-tip data-name="${esc(st.name)}" data-line="${esc(st.line)}" data-num="Stop ${stopNumber(st.id)}"`;

/** Card filters for the soft paper shadows (desktop with motion allowed only; see town.css). */
function card(id: string, o: { blur: number; dx: number; dy: number; op: number; mis?: number; outline?: number; contact?: number }) {
  const { blur, dx, dy, op, mis = 1.2, outline = 0, contact = 0.26 } = o;
  return `<filter id="${id}" x="-30%" y="-30%" width="170%" height="170%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${blur}" result="b"/><feOffset id="${id}-off" in="b" dx="${dx}" dy="${dy}" result="o"/>` +
    `<feFlood flood-color="${PAPER.shadow}" flood-opacity="${op}"/><feComposite in2="o" operator="in" result="sh"/>` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation=".6" result="cb"/><feOffset in="cb" dx=".8" dy="1.4" result="co"/>` +
    `<feFlood flood-color="${PAPER.shadow}" flood-opacity="${contact}"/><feComposite in2="co" operator="in" result="contact"/>` +
    (outline ? `<feMorphology in="SourceAlpha" operator="dilate" radius="${outline}" result="dl"/><feFlood flood-color="${PAPER.accent}"/><feComposite in2="dl" operator="in" result="ol"/>` : "") +
    (mis ? `<feOffset in="SourceAlpha" dx="${-mis}" dy="${mis * 0.6}" result="ma"/><feFlood flood-color="${PAPER.misreg}" flood-opacity=".9"/><feComposite in2="ma" operator="in" result="mis"/>` : "") +
    `<feMerge><feMergeNode in="sh"/><feMergeNode in="contact"/>${outline ? '<feMergeNode in="ol"/>' : ""}${mis ? '<feMergeNode in="mis"/>' : ""}<feMergeNode in="SourceGraphic"/></feMerge></filter>`;
}
/** Shadow offsets the parallax script shifts against the pointer (feOffset id = `${id}-off`). */
export const SHADOWS = {
  "tw-ground": { dx: 4, dy: 18, k: 1.6 },
  "tw-plate": { dx: 2.5, dy: 4, k: 0.8 },
  "tw-body": { dx: 6, dy: 9, k: 1.2 },
  "tw-body-hi": { dx: 12, dy: 20, k: 1.6 },
  "tw-tree": { dx: 3, dy: 4, k: 0.9 },
};
const FILTERS =
  card("tw-ground", { blur: 12, ...SHADOWS["tw-ground"], op: 0.3, mis: 0, contact: 0.2 }) +
  card("tw-plate", { blur: 2.2, ...SHADOWS["tw-plate"], op: 0.24, mis: 0, contact: 0.22 }) +
  card("tw-body", { blur: 4.5, ...SHADOWS["tw-body"], op: 0.36, mis: 1.4 }) +
  card("tw-body-hi", { blur: 9, ...SHADOWS["tw-body-hi"], op: 0.34, mis: 1.3, outline: 1.6 }) +
  card("tw-here", { blur: 4.5, dx: 6, dy: 9, op: 0.3, mis: 1.3, outline: 1.1 }) +
  card("tw-tree", { blur: 1.8, ...SHADOWS["tw-tree"], op: 0.28, mis: 0.9, contact: 0.18 });

function ground(mini: boolean): string {
  const g = PAPER.ground, rd = PAPER.road;
  let s = "";
  if (!mini) {
    s += poly([P(0, N), P(N, N), P(N, N, -0.8), P(0, N, -0.8)], g.left, "ground-side face-left");
    s += poly([P(N, 0), P(N, N), P(N, N, -0.8), P(N, 0, -0.8)], g.right, "ground-side face-right");
  }
  s += poly([P(0, 0), P(N, 0), P(N, N), P(0, N)], mini ? g.mini : g.top, "ground-top");
  for (const gy of ROADS) s += poly([P(0, gy), P(N, gy), P(N, gy + 1), P(0, gy + 1)], gy === 9 ? rd.how : rd.fill, gy === 9 ? "road road-how" : "road");
  for (const gx of ROADS) s += poly([P(gx, 0), P(gx + 1, 0), P(gx + 1, N), P(gx, N)], rd.fill, "road");
  for (const gx of ROADS) s += poly([P(gx, 9), P(gx + 1, 9), P(gx + 1, 10), P(gx, 10)], rd.howCross, "road road-cross");
  if (!mini) {
    const ln = (a: Pt, b: Pt) => `<line class="road-line" x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${rd.line}" stroke-width="1.5" stroke-dasharray="10 8" opacity="${rd.lineOpacity}"/>`;
    for (const gy of ROADS) s += ln(P(0, gy + 0.5), P(N, gy + 0.5));
    for (const gx of ROADS) s += ln(P(gx + 0.5, 0), P(gx + 0.5, N));
  }
  return s;
}

function milestone(gx: number, gy: number, label: string) {
  const M = PAPER.milestone;
  const [px, py] = P(gx, gy, 0);
  const w = 12 + label.length * 7;
  return `<g class="ms"><ellipse class="flat-sh" cx="${f(px + 2)}" cy="${f(py + 2)}" rx="9" ry="4.5" fill="${PAPER.shadow}" opacity=".2"/>` +
    `<line class="ms-post" x1="${f(px)}" y1="${f(py)}" x2="${f(px)}" y2="${f(py - 44)}" stroke="${M.post}" stroke-width="2.5"/>` +
    `<rect class="ms-sign" x="${f(px - 1)}" y="${f(py - 60)}" width="${w}" height="20" rx="2" fill="${M.sign}"/>` +
    `<text x="${f(px - 1 + w / 2)}" y="${f(py - 46)}" text-anchor="middle" class="mtext" fill="${M.text}">${esc(label)}</text></g>`;
}

const flatShadow = (outline: Pt[], dx = 6, dy = 9) =>
  outline.length ? `<polygon class="flat-sh" points="${pts(hull(outline).map(([x, y]) => [x + dx, y + dy] as Pt))}" fill="${PAPER.shadow}" opacity=".2"/>` : "";

/** Parallax depth of a building's body: taller sheets sit higher in the stack. */
const bodyDepth = (id: BuildingId) => (0.12 + Math.min(1, HEIGHT[id] / 7.6) * 0.5).toFixed(2);

export interface TownOptions {
  /** The stop marked "here" (outlined). */
  here?: StopId;
}

/** The big town. Buildings are links; draw order is back to front. */
export function townSVG({ here }: TownOptions = {}): string {
  resetWindows();
  let s = `<svg class="town" viewBox="-470 -70 940 560">`;
  s += `<defs><radialGradient id="tw-halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${PAPER.halo}" stop-opacity=".9"/><stop offset="1" stop-color="${PAPER.halo}" stop-opacity="0"/></radialGradient>${FILTERS}</defs>`;
  s += `<ellipse class="halo" cx="0" cy="240" rx="520" ry="260" fill="url(#tw-halo)" opacity=".7"/>`;
  s += `<g class="town-art">`;
  s += `<g class="ground" data-depth="0.18"><polygon class="flat-sh" points="${pts([P(0, 0), P(N, 0), P(N, N), P(0, N)].map(([x, y]) => [x + 4, y + 16] as Pt))}" fill="${PAPER.shadow}" opacity=".16"/>${ground(false)}</g>`;
  const order = (Object.keys(BLOCK) as BuildingId[]).sort((a, b) => BLOCK[a][0] + BLOCK[a][1] - (BLOCK[b][0] + BLOCK[b][1]) || BLOCK[a][0] - BLOCK[b][0]);
  for (const id of order) {
    const st = stop(id);
    const x = BLOCK_AT[BLOCK[id][0]]!, y = BLOCK_AT[BLOCK[id][1]]!;
    const p = DRAW[id](x, y, PAPER.stops[id]!);
    s += `<a class="bld${here === id ? " is-here" : ""}" href="${st.href}" data-stop="${id}" ${tipData(st)} data-depth="0.4" aria-label="${esc(st.name)}: ${esc(st.line)}"${here === id ? ' aria-current="page"' : ""}>` +
      `<g class="lift"><g class="l-plate">${p.plate}</g><g class="l-shadow">${flatShadow(p.outline)}</g>` +
      (p.base ? `<g class="l-base" data-depth="0.08">${p.base}</g>` : "") +
      (p.trees ? `<g class="l-trees" data-depth="0.34">${p.trees}</g>` : "") +
      `<g class="l-body" data-depth="${bodyDepth(id)}">${p.body}</g></g></a>`;
  }
  // The How road's posts last, so they stay readable
  const how = stop("how");
  s += `<a class="bld bld-how${here === "how" ? " is-here" : ""}" href="${how.href}" data-stop="how" ${tipData(how)} data-depth="0.42" aria-label="${esc(how.name)}: ${esc(how.line)}"${here === "how" ? ' aria-current="page"' : ""}><g class="lift">`;
  HOW_MS.forEach(([gx, gy], i) => (s += milestone(gx, gy, `${MILESTONES[i]!.number} ${MILESTONES[i]!.name}`)));
  s += `</g></a></g></svg>`;
  return s;
}

/** Where the "You are here" marker sits for each stop (screen coordinates). */
export function stopCenter(id: StopId): Pt {
  if (id === "how") return P(6.9, 9.5);
  if (id === "home") return P(9.5, 4.5);
  const [bx, by] = BLOCK[id];
  return P(BLOCK_AT[bx]! + 2, BLOCK_AT[by]! + 2, 0.6);
}

/** The mini-map: flat blocks, every one a link, the current stop marked. */
/**
 * The mini-map. `here` gets the "You are here" marker; `area` (e.g. the five
 * service buildings on /services) marks several buildings as the current area,
 * without the marker or aria-current.
 */
export function miniSVG(here?: StopId, area: StopId[] = []): string {
  const M = PAPER.mini;
  let s = `<svg class="mini" viewBox="-460 -20 920 490" role="group" aria-label="Town map">`;
  s += ground(true);
  for (const st of STOPS) {
    if (st.id === "home") continue;
    const cur = here === st.id;
    const inArea = !cur && area.includes(st.id);
    const attrs = `class="mbld${cur || inArea ? " is-here" : ""}" href="${st.href}" data-stop="${st.id}" ${tipData(st)} aria-label="${esc(st.name)}${cur ? ", you are here" : ""}"${cur ? ' aria-current="page"' : ""}`;
    if (st.id === "how") {
      s += `<a ${attrs}><polygon points="${pts([P(0, 9), P(N, 9), P(N, 10), P(0, 10)])}" fill="transparent"/>`;
      for (const [gx, gy] of HOW_MS) {
        const [px, py] = P(gx, gy);
        s += `<circle class="ms-sign" cx="${f(px)}" cy="${f(py)}" r="9" fill="${M.how}"/>`;
      }
      s += `</a>`;
      continue;
    }
    if (!isBuilding(st.id)) continue;
    const [bx, by] = BLOCK[st.id];
    const h = Math.min(HEIGHT[st.id], 3) * 0.35;
    s += `<a ${attrs}>${box(BLOCK_AT[bx]! + 0.3, BLOCK_AT[by]! + 0.3, 3.4, 3.4, h, PAPER.stops[st.id]!)}</a>`;
  }
  if (here) {
    const [hx, hy] = stopCenter(here);
    s += `<g class="here" transform="translate(${f(hx)} ${f(hy - (here === "how" ? 0 : 12))})" aria-hidden="true"><circle r="30" class="here-pulse" fill="${M.here}"/><circle r="13" fill="${M.here}" stroke="${M.hereRing}" stroke-width="5"/></g>`;
  }
  return s + `</svg>`;
}

/** A small, decorative drawing of one place (for section headers, cards, next cues). */
export function iconSVG(id: StopId, cls = "bicon"): string {
  resetWindows();
  if (id === "home") {
    return `<svg class="${cls}" data-stop="home" viewBox="-200 -40 400 260" aria-hidden="true" focusable="false"><g transform="scale(.42) translate(0,-10)">${ground(true)}</g></svg>`;
  }
  if (id === "how") {
    let s = poly([P(0, 1.5), P(5, 1.5), P(5, 2.5), P(0, 2.5)], PAPER.road.how, "road road-how");
    s += `<line class="road-line" x1="${f(P(0, 2)[0])}" y1="${f(P(0, 2)[1])}" x2="${f(P(5, 2)[0])}" y2="${f(P(5, 2)[1])}" stroke="${PAPER.road.line}" stroke-width="2" stroke-dasharray="7 9"/>`;
    ([[0.8, 2], [2.5, 2], [4.2, 2]] as Pt[]).forEach(([gx, gy], i) => (s += milestone(gx, gy, MILESTONES[i]!.number)));
    return `<svg class="${cls}" data-stop="how" viewBox="-110 -40 260 200" aria-hidden="true" focusable="false">${s}</svg>`;
  }
  const p = DRAW[id](0, 0, PAPER.stops[id]!);
  const top = -(HEIGHT[id] * Z) - 16;
  return `<svg class="${cls}" data-stop="${id}" viewBox="-136 ${f(top)} 272 ${f(-top + 140)}" aria-hidden="true" focusable="false">${p.plate}${flatShadow(p.outline, 4, 6)}${p.base}${p.trees}${p.body}</svg>`;
}

/** The Work gallery's vault drawing (for case study cards). */
export function vaultSVG(cls = "vault-art"): string {
  const V = PAPER.details.vault;
  let s = box(0.2, 0.2, 3.6, 3.6, 0.18, V.plate, 0, "plate") + box(0.6, 0.6, 2.8, 2.8, 2.2, V.body);
  s += poly([P(0.9, 3.4, 0.25), P(3.1, 3.4, 0.25), P(3.1, 3.4, 1.95), P(0.9, 3.4, 1.95)], V.door, "door");
  for (let i = 0; i < 4; i++) s += poly([P(3.4, 0.95, 0.35 + i * 0.45), P(3.4, 3.05, 0.35 + i * 0.45), P(3.4, 3.05, 0.6 + i * 0.45), P(3.4, 0.95, 0.6 + i * 0.45)], V.shelf, "detail");
  const [cx, cy] = P(2, 3.4, 1.1);
  s += `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="16" ry="20" fill="none" stroke="${V.ring}" stroke-width="4" class="accent"/>`;
  return `<svg class="${cls}" data-icon="vault" viewBox="-136 -70 272 210" aria-hidden="true" focusable="false">${s}</svg>`;
}
