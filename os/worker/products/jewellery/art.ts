// Demo pictures, drawn in code as PNGs: a necklace's CAD front view, a
// jhumka, and a "photo" of a necklace on a velvet stand. They give the
// demo's design approval page and its WhatsApp photo chat real images
// without shipping any files. Nothing here is used outside the demo.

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

async function zlib(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Response(data).body!.pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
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

type RGB = [number, number, number];

async function png(w: number, h: number, pixel: (x: number, y: number) => RGB): Promise<Uint8Array> {
  const row = w * 3 + 1;
  const raw = new Uint8Array(row * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = pixel(x, y);
      const i = y * row + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", await zlib(raw)), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const mix = (a: RGB, b: RGB, t: number): RGB => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
const GOLD: RGB = [190, 142, 52];
const SHINE: RGB = [240, 205, 120];
const POLKI: RGB = [236, 230, 214];
const EMERALD: RGB = [28, 110, 72];

interface Bead {
  x: number;
  y: number;
  r: number;
  fill: RGB;
}

/** A necklace drawn as a gold band on a curve with stones along it and drops at the centre. */
function necklace(w: number, h: number, bg: (x: number, y: number) => RGB, drops: boolean) {
  const cx = w / 2;
  const cy = h * 0.18;
  const a = w * 0.32;
  const b = h * 0.55;
  const beads: Bead[] = [];
  for (let deg = 18; deg <= 162; deg += 9) {
    const t = (deg * Math.PI) / 180;
    beads.push({ x: cx + a * Math.cos(t), y: cy + b * Math.sin(t), r: 8, fill: POLKI });
    if (drops && deg >= 63 && deg <= 117) beads.push({ x: cx + a * Math.cos(t), y: cy + b * Math.sin(t) + 20, r: 5, fill: EMERALD });
  }
  beads.push({ x: cx, y: cy + b + 38, r: 16, fill: POLKI });
  if (drops) beads.push({ x: cx, y: cy + b + 64, r: 7, fill: EMERALD });
  return (x: number, y: number): RGB => {
    for (const s of beads) {
      const d = Math.hypot(x - s.x, y - s.y);
      if (d <= s.r) return mix(s.fill, [255, 255, 255], Math.max(0, 0.35 - d / (s.r * 3)));
      if (d <= s.r + 2.5) return mix(GOLD, SHINE, 0.4);
    }
    const e = Math.hypot((x - cx) / a, (y - cy) / b);
    if (y > cy - 4 && Math.abs(e - 1) < 0.028) return mix(GOLD, SHINE, Math.max(0, 1 - Math.abs(e - 1) / 0.028) * 0.6);
    return bg(x, y);
  };
}

/** A jhumka: a stud, a dome and a row of pearls. */
function jhumka(w: number, h: number, bg: (x: number, y: number) => RGB) {
  const cx = w / 2;
  return (x: number, y: number): RGB => {
    if (Math.hypot(x - cx, y - h * 0.16) < 18) return mix(POLKI, [255, 255, 255], 0.2);
    if (Math.hypot(x - cx, y - h * 0.16) < 22) return GOLD;
    if (Math.abs(x - cx) < 3 && y > h * 0.2 && y < h * 0.32) return GOLD;
    const top = h * 0.32;
    const dome = h * 0.34;
    const dy = y - top;
    if (dy >= 0 && dy <= dome) {
      const half = Math.sqrt(Math.max(0, dy / dome)) * w * 0.28;
      if (Math.abs(x - cx) <= half) return mix(GOLD, SHINE, Math.max(0, 1 - Math.abs(x - cx) / (half + 1)) * 0.55);
    }
    for (let i = -5; i <= 5; i++) {
      const px = cx + i * (w * 0.05);
      const py = top + dome + 14;
      if (Math.hypot(x - px, y - py) < 7) return mix([250, 248, 240], [205, 200, 190], Math.hypot(x - px, y - py) / 7);
    }
    return bg(x, y);
  };
}

const paper = (h: number) => (_x: number, y: number): RGB => mix([252, 249, 242], [242, 235, 220], y / h);
const velvet = (w: number, h: number) => (x: number, y: number): RGB => mix([110, 24, 40], [52, 10, 20], Math.hypot(x - w / 2, y - h / 3) / (w * 0.7));

/** CAD front view of a polki necklace (480 × 320). */
export const necklaceView = () => png(480, 320, necklace(480, 320, paper(320), true));
/** CAD view of a jhumka (320 × 320). */
export const jhumkaView = () => png(320, 320, jhumka(320, 320, paper(320)));
/** A customer's photo of a necklace on a velvet stand (480 × 360). */
export const necklacePhoto = () => png(480, 360, necklace(480, 360, velvet(480, 360), false));
