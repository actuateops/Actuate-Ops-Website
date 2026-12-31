// The ten places of the town, each drawn on its own 4 x 4 block. Every
// drawing returns its paper layers separately (plate, base, trees, body) so
// the hero can move them at different depths, plus the outline points of
// its body for the pre-drawn flat shadow. Ported from the mockup's app.js.
import { PAPER } from "./palette.ts";
import { P, box, corners, gable, pole, poly, pts, qL, qR, shade, tree, winRowsL, winRowsR, win, num as f, type Pt } from "./iso.ts";

export type BuildingId = "build" | "grow" | "design" | "data" | "care" | "aios" | "work" | "about" | "talk";
export interface Parts {
  plate: string;
  base: string;
  trees: string;
  body: string;
  /** Silhouette points of the body (for the flat shadow). */
  outline: Pt[];
}
const D = PAPER.details;
const parts = (): Parts => ({ plate: "", base: "", trees: "", body: "", outline: [] });
const plate = (x: number, y: number, c: string = PAPER.plate.fill) => box(x + 0.15, y + 0.15, 3.7, 3.7, 0.18, c, 0, "plate");

/** How tall each drawing is, in z units (for icon view boxes and parallax depth). */
export const HEIGHT: Record<BuildingId | "how", number> = { build: 2.4, grow: 7.6, design: 2.9, data: 3.9, care: 1.9, aios: 3.2, work: 2.8, about: 2.8, talk: 4.2, how: 2.4 };

export const DRAW: Record<BuildingId, (x: number, y: number, c: string) => Parts> = {
  build(x, y, c) {
    const p = parts();
    p.plate = plate(x, y);
    p.trees = tree(x + 0.6, y + 3.4, 0.8);
    const bx = x + 0.6, by = y + 0.7, w = 2.8, d = 2.4, h = 1.4;
    let s = box(bx, by, w, d, h, c);
    s += qL(bx, by, d, 0.3, 1.2, 0, 0.95, shade(c, -0.45), "door");
    s += winRowsL(bx + 1.3, by, d, 1.4, 0.1, 1.2, 2, 1, 0.7);
    s += winRowsR(bx, by, w, d, 0.1, 1.2, 3, 1, 0.7);
    const tw = w / 3;
    for (let i = 0; i < 3; i++) {
      const x0 = bx + i * tw;
      s += poly([P(x0, by, h), P(x0 + tw, by, h + 0.75), P(x0 + tw, by + d, h + 0.75), P(x0, by + d, h)], shade(c, 0.22), "roof face-top");
      s += poly([P(x0, by + d, h), P(x0 + tw, by + d, h), P(x0 + tw, by + d, h + 0.75)], shade(c, -0.1), "roof face-left");
      s += poly([P(x0 + tw, by, h), P(x0 + tw, by + d, h), P(x0 + tw, by + d, h + 0.75), P(x0 + tw, by, h + 0.75)], D.build.skylight, win());
    }
    p.base = box(x + 3.05, y + 3.2, 0.45, 0.45, 0.45, D.build.crate, 0, "detail") + box(x + 3.1, y + 3.25, 0.35, 0.35, 0.3, D.build.crateTop, 0.45, "detail");
    p.body = s;
    p.outline = corners(bx, by, w, d, h + 0.75);
    return p;
  },
  grow(x, y, c) {
    const p = parts();
    p.plate = plate(x, y);
    p.trees = tree(x + 0.7, y + 3.3, 0.9) + tree(x + 3.3, y + 0.8, 0.8);
    p.base = box(x + 0.7, y + 0.7, 2.6, 2.6, 0.55, shade(c, 0.35), 0, "base");
    const bx = x + 1.2, by = y + 1.2, w = 1.6, d = 1.6, h = 5.4;
    let s = box(bx, by, w, d, h, c, 0.55);
    for (let z = 0.85; z < h; z += 0.62) {
      s += qL(bx, by, d, 0.14, w - 0.14, z, z + 0.3, D.grow.winLeft, win());
      s += qR(bx, by, w, 0.14, d - 0.14, z, z + 0.3, D.grow.winRight, win());
    }
    s += box(bx + 0.4, by + 0.4, 0.8, 0.8, 0.4, shade(c, -0.1), h + 0.55, "roof");
    const [ax, ay] = P(bx + 0.8, by + 0.8, h + 0.95);
    s += pole(ax, ay, ax, ay - 26) + `<circle class="beacon accent" cx="${f(ax)}" cy="${f(ay - 28)}" r="3.5" fill="${D.grow.beacon}"/>`;
    p.body = s;
    p.outline = corners(bx, by, w, d, h + 0.95, 0.55);
    return p;
  },
  design(x, y, c) {
    const p = parts();
    p.plate = plate(x, y);
    p.trees = tree(x + 3.4, y + 3.3, 0.85, PAPER.tree.leaf2);
    const bx = x + 0.6, by = y + 0.9, w = 2.8, d = 2.2, h = 1.5;
    let s = box(bx, by, w, d, h, c);
    for (let i = 0; i < 3; i++) s += qL(bx, by, d, 0.3 + i * 0.85, 0.8 + i * 0.85, 0.15, 1.2, D.design.winLeft, win());
    s += winRowsR(bx, by, w, d, 0.1, 1.3, 2, 1, 0.9, D.design.winRight);
    s += gable(bx - 0.05, by - 0.05, w + 0.1, d + 0.1, h, 1.05, D.design.roof);
    s += poly([P(bx + 0.5, by + d + 0.05, h + 0.1), P(bx + 1.6, by + d + 0.05, h + 0.1), P(bx + 1.6, by + d / 2 + 0.25, h + 0.92), P(bx + 0.5, by + d / 2 + 0.25, h + 0.92)], D.design.dormer, win());
    p.body = s;
    p.outline = [...corners(bx, by, w, d, h), P(bx, by + d / 2, h + 1.05), P(bx + w, by + d / 2, h + 1.05)];
    return p;
  },
  data(x, y, c) {
    const p = parts();
    p.plate = plate(x, y);
    p.trees = tree(x + 0.6, y + 0.7, 0.75) + tree(x + 3.4, y + 3.4, 0.8);
    const bx = x + 0.9, by = y + 0.9, w = 2.2, d = 2.2, h = 1.3;
    let s = box(bx, by, w, d, h, c);
    s += winRowsL(bx, by, d, w, 0.1, 1.2, 3, 1, 0.65, D.data.winLeft);
    s += winRowsR(bx, by, w, d, 0.1, 1.2, 3, 1, 0.65, D.data.winRight);
    const [cx, cy] = P(bx + w / 2, by + d / 2, h);
    const r = 46;
    s += `<path class="dome face-top" d="M${f(cx - r)},${f(cy)} A${r},${f(r * 0.95)} 0 0 1 ${f(cx + r)},${f(cy)} A${r},${r / 2} 0 0 1 ${f(cx - r)},${f(cy)}Z" fill="${D.data.dome}"/>`;
    s += `<path class="dome face-right" d="M${f(cx + 8)},${f(cy - r * 0.94)} A${r},${f(r * 0.95)} 0 0 1 ${f(cx + r)},${f(cy)} A${r},${r / 2} 0 0 1 ${f(cx + 12)},${f(cy + r / 2)} A${f(r * 0.7)},${r} 0 0 0 ${f(cx + 8)},${f(cy - r * 0.94)}Z" fill="${D.data.domeShade}"/>`;
    s += `<path class="win" d="M${f(cx - 6)},${f(cy - r * 0.93)} L${f(cx + 6)},${f(cy - r * 0.93)} L${f(cx + 9)},${f(cy + 14)} L${f(cx - 9)},${f(cy + 14)}Z" fill="${D.data.slit}"/>`;
    s += pole(cx, cy - 20, cx + 30, cy - 62, 5, D.data.scope, ' stroke-linecap="round"');
    p.body = s;
    p.outline = [...corners(bx, by, w, d, h), [cx - r, cy], [cx + r, cy], [cx, cy - r * 0.95]];
    return p;
  },
  care(x, y, c) {
    const p = parts();
    p.plate = plate(x, y);
    p.trees = tree(x + 3.5, y + 0.6, 0.75);
    const bx = x + 0.5, by = y + 0.8, w = 3, d = 2.3, h = 1.35;
    let s = box(bx, by, w, d, h, c);
    for (let i = 0; i < 2; i++) {
      s += qL(bx, by, d, 0.3 + i * 1.3, 1.3 + i * 1.3, 0, 0.95, shade(c, -0.4), "door");
      for (let k = 1; k < 4; k++) s += qL(bx, by, d, 0.3 + i * 1.3, 1.3 + i * 1.3, k * 0.24, k * 0.24 + 0.03, shade(c, -0.25), "door detail");
    }
    s += qR(bx, by, w, 0.75, 1.55, 0.35, 1.1, D.care.sign, "sign");
    s += qR(bx, by, w, 1.05, 1.25, 0.45, 1.0, D.care.cross, "sign-mark") + qR(bx, by, w, 0.85, 1.45, 0.64, 0.82, D.care.cross, "sign-mark");
    s += box(bx + 0.4, by + 0.4, 0.7, 0.6, 0.35, D.care.roofBox, h, "roof");
    p.body = s;
    // the van parks in front, on its own sheet
    p.base = box(x + 0.8, y + 3.3, 1.1, 0.5, 0.5, D.care.van, 0, "van") + box(x + 1.9, y + 3.3, 0.35, 0.5, 0.35, D.care.van, 0, "van") +
      qL(x + 1.9, y + 3.3, 0.5, 0.03, 0.3, 0.2, 0.33, D.care.vanWindow, "van van-window") +
      qL(x + 0.8, y + 3.3, 0.5, 0.15, 0.95, 0.22, 0.3, D.care.vanStripe, "van detail");
    p.outline = corners(bx, by, w, d, h);
    return p;
  },
  aios(x, y, c) {
    const p = parts();
    const A = D.aios;
    p.plate = plate(x, y, PAPER.plate.aios);
    const bx = x + 0.45, by = y + 0.45, w = 3.1, d = 3.1, h = 1.6;
    let s = box(bx, by, w, d, h, c);
    s += qL(bx, by, d, 0.2, w - 0.2, 0.55, 0.75, A.glow, "glow accent");
    s += qR(bx, by, w, 0.2, d - 0.2, 0.55, 0.75, shade(A.glow, -0.15), "glow accent");
    s += qL(bx, by, d, 1.2, 1.9, 0, 0.42, A.door, "door");
    s += box(bx + 0.7, by + 0.7, 1.7, 1.7, 0.95, A.top, h, "roof");
    s += qL(bx + 0.7, by + 0.7, 1.7, 0.2, 1.5, h + 0.35, h + 0.55, A.glowTop, "glow");
    s += qR(bx + 0.7, by + 0.7, 1.7, 0.2, 1.5, h + 0.35, h + 0.55, A.glowTopSide, "glow");
    const [cx, cy] = P(bx + w / 2, by + d / 2, h + 0.95);
    s += `<ellipse class="core accent" cx="${f(cx)}" cy="${f(cy)}" rx="22" ry="11" fill="${A.core}"/><ellipse class="ring accent" cx="${f(cx)}" cy="${f(cy)}" rx="22" ry="11" fill="none" stroke="${A.core}" stroke-width="2"/>`;
    s += `<ellipse class="core-inner" cx="${f(cx)}" cy="${f(cy)}" rx="10" ry="5" fill="${A.coreInner}"/>`;
    p.body = s;
    p.outline = corners(bx, by, w, d, h + 0.95);
    return p;
  },
  work(x, y, c) {
    const p = parts();
    const W = D.work;
    p.plate = plate(x, y);
    p.trees = tree(x + 3.4, y + 0.6, 0.8) + tree(x + 0.5, y + 3.5, 0.7, PAPER.tree.leaf2);
    const bx = x + 0.6, by = y + 1.0, w = 2.8, d = 2.0, h = 1.35;
    let s = box(bx, by, w, d, h, c);
    for (let i = 0; i < 6; i++) s += qL(bx, by, d, 0.2 + i * 0.47, 0.32 + i * 0.47, 0, h - 0.1, W.columns, "column");
    s += qL(bx, by, d, 0.1, w - 0.1, h - 0.22, h - 0.08, W.band, "detail");
    s += winRowsR(bx, by, w, d, 0.1, 1.2, 2, 1, 0.85, W.winRight);
    s += box(bx + 0.5, by + 0.85, 1.8, 0.14, 1.15, W.board, h, "board");
    s += qL(bx + 0.5, by + 0.85, 0.14, 0.14, 1.66, h + 0.14, h + 1.0, W.boardFace, "board-face");
    s += qL(bx + 0.5, by + 0.85, 0.14, 0.3, 0.9, h + 0.3, h + 0.82, W.boardAccent, "accent");
    s += qL(bx + 0.5, by + 0.85, 0.14, 0.95, 1.5, h + 0.3, h + 0.6, W.boardBlue, "detail");
    p.body = s;
    p.outline = [...corners(bx, by, w, d, h), P(bx + 0.5, by + 0.85, h + 1.15), P(bx + 2.3, by + 0.85, h + 1.15)];
    return p;
  },
  about(x, y, c) {
    const p = parts();
    const A = D.about;
    p.plate = plate(x, y, PAPER.plate.about);
    p.trees = tree(x + 0.6, y + 0.7, 1) + tree(x + 3.3, y + 3.4, 0.75) + tree(x + 3.4, y + 0.8, 0.7, PAPER.tree.leaf2);
    const bx = x + 1.0, by = y + 1.3, w = 2.0, d = 1.7, h = 1.1;
    let s = box(bx, by, w, d, h, c);
    s += box(bx + 1.35, by + 0.3, 0.3, 0.3, 1.5, A.roof, h - 0.4, "chimney");
    s += gable(bx - 0.1, by - 0.1, w + 0.2, d + 0.2, h, 0.95, A.roof);
    s += qL(bx, by, d, 0.8, 1.2, 0, 0.75, A.door, "door");
    s += qL(bx, by, d, 0.2, 0.6, 0.35, 0.8, A.winLeft, win()) + qL(bx, by, d, 1.4, 1.8, 0.35, 0.8, A.winLeft, win());
    s += qR(bx, by, w, 0.5, 1.2, 0.35, 0.8, A.winRight, win());
    p.body = s;
    let fence = "";
    for (let i = 0; i < 6; i++) {
      const [fx, fy] = P(x + 0.6 + i * 0.5, y + 3.55, 0);
      fence += `<rect class="fence" x="${f(fx - 1)}" y="${f(fy - 9)}" width="2" height="9" fill="${A.fence}"/>`;
    }
    fence += `<polyline class="fence" points="${pts([P(x + 0.6, y + 3.55, 0.3), P(x + 3.1, y + 3.55, 0.3)])}" stroke="${A.fence}" stroke-width="2" fill="none"/>`;
    p.base = fence;
    p.outline = [...corners(bx - 0.1, by - 0.1, w + 0.2, d + 0.2, h), P(bx, by + d / 2, h + 0.95), P(bx + w, by + d / 2, h + 0.95)];
    return p;
  },
  talk(x, y, c) {
    const p = parts();
    const K = D.talk;
    p.plate = plate(x, y);
    p.trees = tree(x + 3.5, y + 0.6, 0.8);
    const bx = x + 0.7, by = y + 0.7, w = 2.6, d = 2.3, h = 1.9;
    let s = box(bx, by, w, d, h, c);
    s += winRowsL(bx, by, d, w, 0.95, h, 4, 1, 0.6, K.winLeft);
    s += winRowsR(bx, by, w, d, 0.2, h, 3, 2, 0.55, K.winRight);
    s += qL(bx, by, d, 0.9, 1.7, 0, 0.75, K.door, "win door");
    s += poly([P(bx + 0.3, by + d, 0.95), P(bx + w - 0.3, by + d, 0.95), P(bx + w - 0.3, by + d + 0.45, 0.72), P(bx + 0.3, by + d + 0.45, 0.72)], K.awning, "awning accent face-top");
    s += poly([P(bx + 0.3, by + d + 0.45, 0.72), P(bx + w - 0.3, by + d + 0.45, 0.72), P(bx + w - 0.3, by + d + 0.45, 0.6), P(bx + 0.3, by + d + 0.45, 0.6)], shade(K.awning, -0.2), "awning accent face-left");
    const [fx, fy] = P(bx + 0.4, by + 0.4, h);
    s += pole(fx, fy, fx, fy - 40) + `<path class="flag accent" d="M${f(fx)},${f(fy - 40)} l20,5 l-20,7z" fill="${K.flag}"/>`;
    p.body = s;
    p.outline = [...corners(bx, by, w, d, h), [fx, fy - 40]];
    return p;
  },
};
