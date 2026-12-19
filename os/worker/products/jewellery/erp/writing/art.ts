// Demo illustrations of pieces, drawn in code as PNGs on a transparent
// background: the same drawings the app shows for a piece without a photo
// (src/pages/jewellery/art.tsx, a 120-unit grid), at four times the size,
// in the piece's metal with its main stone's colour. They give the demo
// shop's pieces a picture, and its "Try it on" something to lay over a
// photo. Saved as "illustration-…png" so nobody takes them for photos.
// Nothing here is used outside the demo.

type RGB = [number, number, number];
type Pt = [number, number];

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const METALS: Record<string, { dark: RGB; mid: RGB; light: RGB }> = {
  gold: { dark: hex("#9a6b14"), mid: hex("#c99a3b"), light: hex("#f0d38a") },
  silver: { dark: hex("#6b7682"), mid: hex("#9aa4ae"), light: hex("#e4e8ec") },
  platinum: { dark: hex("#6f7b88"), mid: hex("#a9b3bf"), light: hex("#eef1f4") },
};
const STONES: Record<string, RGB> = { diamond: hex("#eef6fc"), polki: hex("#efe7d2"), kundan: hex("#f3ead0"), ruby: hex("#b3233b"), emerald: hex("#1f7a4f"), sapphire: hex("#24418f"), pearl: hex("#f6f1e4"), cz: hex("#f1f5f9"), other: hex("#a5b4fc") };

const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** An RGBA picture, premultiplied while drawing. */
class Picture {
  w: number;
  h: number;
  px: Float32Array;
  k: number;
  ox: number;
  oy: number;
  /** `k` pixels a grid unit, and the grid's origin at (ox, oy) pixels. */
  constructor(w: number, h: number, k: number, ox: number, oy: number) {
    this.w = w;
    this.h = h;
    this.k = k;
    this.ox = ox;
    this.oy = oy;
    this.px = new Float32Array(w * h * 4);
  }

  /** Fills where `sdf` (signed distance in grid units, negative inside) is below zero, anti-aliased, inside a box in grid units. */
  fill(box: [number, number, number, number], sdf: (x: number, y: number) => number, colour: (x: number, y: number, d: number) => RGB, opacity = 1) {
    const { k, ox, oy } = this;
    const x0 = Math.max(0, Math.floor(box[0] * k + ox) - 2);
    const y0 = Math.max(0, Math.floor(box[1] * k + oy) - 2);
    const x1 = Math.min(this.w, Math.ceil(box[2] * k + ox) + 2);
    const y1 = Math.min(this.h, Math.ceil(box[3] * k + oy) + 2);
    for (let py = y0; py < y1; py++)
      for (let px = x0; px < x1; px++) {
        const x = (px + 0.5 - ox) / k;
        const y = (py + 0.5 - oy) / k;
        const d = sdf(x, y);
        const cov = clamp(0.5 - d * k);
        if (cov <= 0) continue;
        const c = colour(x, y, d);
        const a = cov * opacity;
        const i = (py * this.w + px) * 4;
        const keep = 1 - a;
        this.px[i] = (c[0] / 255) * a + this.px[i]! * keep;
        this.px[i + 1] = (c[1] / 255) * a + this.px[i + 1]! * keep;
        this.px[i + 2] = (c[2] / 255) * a + this.px[i + 2]! * keep;
        this.px[i + 3] = a + this.px[i + 3]! * keep;
      }
  }

  bytes(): Uint8Array {
    const out = new Uint8Array(this.w * this.h * 4);
    for (let i = 0; i < out.length; i += 4) {
      const a = this.px[i + 3]!;
      out[i + 3] = Math.round(a * 255);
      if (a > 0) for (let j = 0; j < 3; j++) out[i + j] = Math.round(clamp(this.px[i + j]! / a) * 255);
    }
    return out;
  }
}

// ---------- Distances ----------

function segDist(x: number, y: number, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}

const cubic = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, n = 32): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0], u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]];
  });

const boxOf = (pts: Pt[], pad: number): [number, number, number, number] => [Math.min(...pts.map((p) => p[0])) - pad, Math.min(...pts.map((p) => p[1])) - pad, Math.max(...pts.map((p) => p[0])) + pad, Math.max(...pts.map((p) => p[1])) + pad];

function inside(x: number, y: number, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// ---------- Drawing ----------

function painter(pic: Picture, metal: keyof typeof METALS, stone: RGB | null) {
  const m = METALS[metal] ?? METALS.gold!;
  /** The metal's gradient across a box, light at the top left, with a tube's shine across a stroke's width. */
  const metalAt = (box: [number, number, number, number], tube?: (d: number) => number) => (x: number, y: number, d: number): RGB => {
    const t = clamp(((x - box[0]) / (box[2] - box[0] || 1) + (y - box[1]) / (box[3] - box[1] || 1)) / 2);
    const base = t < 0.45 ? mix(m.light, m.mid, t / 0.45) : mix(m.mid, m.dark, (t - 0.45) / 0.55);
    if (!tube) return base;
    const shine = tube(d);
    return shine > 0 ? mix(base, m.light, shine * 0.7) : mix(base, m.dark, -shine * 0.5);
  };
  const stroke = (pts: Pt[], w: number) => {
    const hw = w / 2;
    const box = boxOf(pts, hw);
    const sdf = (x: number, y: number) => {
      let best = Infinity;
      for (let i = 1; i < pts.length; i++) best = Math.min(best, segDist(x, y, pts[i - 1]!, pts[i]!));
      return best - hw;
    };
    pic.fill(box, sdf, metalAt(box, (d) => 1 - Math.abs(d + hw) / hw - 0.2));
  };
  const shape = (poly: Pt[], colour?: RGB) => {
    const box = boxOf(poly, 0);
    const sdf = (x: number, y: number) => {
      let best = Infinity;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) best = Math.min(best, segDist(x, y, poly[j]!, poly[i]!));
      return inside(x, y, poly) ? -best : best;
    };
    pic.fill(box, sdf, colour ? () => colour : metalAt(box));
  };
  const disc = (cx: number, cy: number, r: number, colour?: RGB, opacity = 1) => {
    const box: [number, number, number, number] = [cx - r, cy - r, cx + r, cy + r];
    pic.fill(box, (x, y) => Math.hypot(x - cx, y - cy) - r, colour ? (x, y) => mix(colour, [255, 255, 255], clamp(0.35 - Math.hypot(x - (cx - r / 3), y - (cy - r / 3)) / (r * 2)) * 1.2) : metalAt(box, (d) => clamp(-d / r)), opacity);
  };
  /** An ellipse's outline, turned by `angle` radians. */
  const oval = (cx: number, cy: number, rx: number, ry: number, w: number, angle = 0) => {
    const hw = w / 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const r = Math.max(rx, ry) + hw;
    const box: [number, number, number, number] = [cx - r, cy - r, cx + r, cy + r];
    const sdf = (x: number, y: number) => {
      const dx = x - cx;
      const dy = y - cy;
      const u = dx * c + dy * s;
      const v = -dx * s + dy * c;
      return Math.abs(Math.hypot(u / rx, v / ry) - 1) * Math.min(rx, ry) - hw;
    };
    pic.fill(box, sdf, metalAt(box, (d) => 1 - Math.abs(d + hw) / hw - 0.2));
  };
  const gem = (cx: number, cy: number, r: number, colour = stone ?? m.light) => {
    disc(cx, cy, r + 1.6);
    disc(cx, cy, r, colour);
    disc(cx - r / 3, cy - r / 3, r / 3.2, [255, 255, 255], 0.7);
  };
  return { stroke, shape, disc, oval, gem, m };
}

const drop = (cx: number, top: number, bottom: number, half: number): Pt[] => [...cubic([cx, top], [cx - half, top + (bottom - top) * 0.33], [cx - half * 0.75, bottom - (bottom - top) * 0.17], [cx, bottom], 20), ...cubic([cx, bottom], [cx + half * 0.75, bottom - (bottom - top) * 0.17], [cx + half, top + (bottom - top) * 0.33], [cx, top], 20).slice(1)];

const DRAW: Record<string, (p: ReturnType<typeof painter>, stone: RGB | null) => void> = {
  necklace: (p) => {
    const curve = cubic([26, 30], [30, 84], [90, 84], [94, 30], 48);
    p.stroke(curve, 4.5);
    for (const t of [0.14, 0.26, 0.38, 0.62, 0.74, 0.86]) {
      const [x, y] = curve[Math.round(t * 48)]!;
      p.gem(x, y + 1, 3.2);
    }
    p.stroke([[60, 70], [60, 80]], 2);
    p.shape(drop(60, 80, 104, 8));
    p.gem(60, 92, 4.4);
  },
  earrings: (p, stone) => {
    for (const x of [38, 82]) {
      p.gem(x, 26, 4.5);
      p.stroke([[x, 31], [x, 42]], 2);
      p.shape([...cubic([x - 15, 70], [x - 15, 50], [x - 8, 42], [x, 42], 16), ...cubic([x, 42], [x + 8, 42], [x + 15, 50], [x + 15, 70], 16).slice(1)]);
      for (const dx of [-12, -6, 0, 6, 12]) p.disc(x + dx, 76, 2.6, stone ?? STONES.pearl!);
    }
  },
  ring: (p) => {
    p.oval(60, 72, 27, 26, 7);
    p.stroke([[50, 48], [54, 40]], 2);
    p.stroke([[70, 48], [66, 40]], 2);
    p.gem(60, 40, 9);
  },
  bangle: (p, stone) => {
    p.oval(60, 62, 40, 32, 9);
    if (stone) for (let i = 0; i < 8; i++) p.disc(60 + 40 * Math.cos((i * Math.PI) / 4), 62 + 32 * Math.sin((i * Math.PI) / 4), 2.6, stone);
  },
  bracelet: (p, stone) => {
    for (let i = 0; i < 14; i++) {
      const a = Math.PI * 0.95 + (i / 13) * Math.PI * 1.1;
      p.oval(60 + 40 * Math.cos(a), 50 - 30 * Math.sin(a), 5.5, 3.6, 2.6, a + Math.PI / 2);
    }
    if (stone) p.gem(60, 80, 4);
  },
  chain: (p) => {
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      p.oval(18 + t * 84, 34 + Math.sin(t * Math.PI) * 44, 6.5, 4, 2.6, (Math.cos(t * Math.PI) * 50 * Math.PI) / 180);
    }
  },
  pendant: (p) => {
    p.stroke([[22, 18], [60, 62], [98, 18]], 1.6);
    p.stroke([[60, 62], [60, 70]], 2);
    p.shape(drop(60, 70, 106, 14));
    p.gem(60, 88, 6);
  },
  mangalsutra: (p) => {
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      p.disc(22 + t * 76, 18 + (1 - Math.abs(t - 0.5) * 2) * 44, 2.4, [31, 41, 55]);
    }
    p.shape(drop(60, 64, 96, 14));
    p.oval(60, 80, 6, 6, 1.4);
  },
  nose_pin: (p) => {
    for (let i = 0; i < 6; i++) p.disc(60 + 13 * Math.cos((i * Math.PI) / 3), 56 + 13 * Math.sin((i * Math.PI) / 3), 7);
    p.gem(60, 56, 7);
    p.stroke([[60, 70], [60, 92]], 2.2);
  },
  silver: (p) => {
    p.disc(60, 60, 34);
    p.oval(60, 60, 26, 26, 1.2);
    p.stroke(cubic([60, 44], [52, 52], [52, 60], [60, 68]), 1.4);
    p.stroke(cubic([60, 44], [68, 52], [68, 60], [60, 68]), 1.4);
    p.stroke(cubic([46, 60], [52, 66], [56, 68], [60, 68]), 1.4);
    p.stroke(cubic([74, 60], [68, 66], [64, 68], [60, 68]), 1.4);
  },
  other: (p, stone) => {
    const poly: Pt[] = [[34, 46], [46, 30], [74, 30], [86, 46], [60, 92]];
    p.shape(poly, stone ?? p.m.light);
    p.stroke([...poly, poly[0]!], 3);
    p.stroke([[34, 46], [86, 46]], 1);
  },
};

/** Silver articles and "other" pieces: the drawing their name suggests (as art.tsx's drawingKind). */
const NAME_KINDS: [RegExp, string][] = [
  [/jhumk|earring|\bstuds?\b|\bbali|huggies|chandbali/i, "earrings"],
  [/bangle|\bkada|kangan/i, "bangle"],
  [/bracelet|anklet|payal/i, "bracelet"],
  [/mangalsutra/i, "mangalsutra"],
  [/necklace|choker|\bhaar\b/i, "necklace"],
  [/pendant|locket/i, "pendant"],
  [/\bchain/i, "chain"],
  [/\brings?\b|\bband\b/i, "ring"],
  [/nose/i, "nose_pin"],
];
export const drawingKind = (category: string, name: string) => ((category === "silver" || category === "other") && name ? (NAME_KINDS.find(([re]) => re.test(name))?.[1] ?? category) : category);

// ---------- PNG ----------

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
async function pngRGBA(w: number, h: number, rgba: Uint8Array): Promise<Uint8Array> {
  const row = w * 4 + 1;
  const raw = new Uint8Array(row * h);
  for (let y = 0; y < h; y++) raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * row + 1);
  const stream = new Response(raw).body!.pipeThrough(new CompressionStream("deflate"));
  const z = new Uint8Array(await new Response(stream).arrayBuffer());
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export const ART_W = 480;
export const ART_H = 360;

/** A piece's illustration: a transparent PNG, 480 × 360 (the shop's 4:3), drawn in its metal with its main stone. */
export async function pieceIllustration(o: { category: string; name: string; purity: string; stone: string | null }): Promise<Uint8Array> {
  // The drawings sit between 12 and 112 on their 120-unit grid: 100 units into 360 px, centred.
  const k = 3.6;
  const pic = new Picture(ART_W, ART_H, k, (ART_W - 120 * k) / 2, ART_H / 2 - 62 * k);
  const metal = o.purity === "silver" ? "silver" : o.purity === "platinum" ? "platinum" : "gold";
  const stone = o.stone ? (STONES[o.stone] ?? STONES.other!) : null;
  const kind = drawingKind(o.category, o.name);
  (DRAW[kind] ?? DRAW.other!)(painter(pic, metal, stone), stone);
  return pngRGBA(ART_W, ART_H, pic.bytes());
}

/** "illustration-temple-jhumkas-with-rubies.png". */
export const illustrationName = (name: string) => `illustration-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "piece"}.png`;
