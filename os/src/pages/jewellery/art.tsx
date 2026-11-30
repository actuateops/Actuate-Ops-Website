// Drawings for Jewellery OS: a line drawing of each kind of piece, in its
// metal's colour, for pieces that don't have a photo yet (clearly a
// drawing, never passed off as the piece), and a few icons of its own
// (src/components/Icons.tsx keeps the shared ones).

import { useId, type ReactNode } from "react";

type MetalKind = "gold" | "silver" | "platinum";

const METALS: Record<MetalKind, { dark: string; mid: string; light: string; bg1: string; bg2: string }> = {
  gold: { dark: "#9a6b14", mid: "#c99a3b", light: "#f0d38a", bg1: "#fbf5e6", bg2: "#f1e3c2" },
  silver: { dark: "#6b7682", mid: "#9aa4ae", light: "#e4e8ec", bg1: "#f4f6f8", bg2: "#e3e7ec" },
  platinum: { dark: "#6f7b88", mid: "#a9b3bf", light: "#eef1f4", bg1: "#f3f5f8", bg2: "#dfe4ea" },
};

const STONES: Record<string, string> = {
  diamond: "#f5fbff",
  polki: "#efe7d2",
  kundan: "#f3ead0",
  ruby: "#b3233b",
  emerald: "#1f7a4f",
  sapphire: "#24418f",
  pearl: "#f6f1e4",
  cz: "#f8fafc",
  other: "#c7d2fe",
};

export const metalOf = (purity: string): MetalKind => (purity === "silver" ? "silver" : purity === "platinum" ? "platinum" : "gold");

// Silver articles and "other" pieces cover many shapes; the name says which
// drawing fits (silver jhumkas are earrings, baby bangles are bangles).
const NAME_KINDS: [RegExp, string][] = [
  [/jhumk|earring|\bstuds?\b|\bbali/i, "earrings"],
  [/bangle|\bkada|kangan/i, "bangle"],
  [/bracelet|anklet|payal/i, "bracelet"],
  [/mangalsutra/i, "mangalsutra"],
  [/necklace|choker|\bhaar\b|\bhar\b/i, "necklace"],
  [/pendant|locket/i, "pendant"],
  [/\bchain/i, "chain"],
  [/\brings?\b/i, "ring"],
  [/nose/i, "nose_pin"],
];

/** The drawing to use for a piece: its category's, or for silver articles and "other" pieces, the one its name suggests. */
export const drawingKind = (category: string, name?: string): string =>
  (category === "silver" || category === "other") && name ? (NAME_KINDS.find(([re]) => re.test(name))?.[1] ?? category) : category;

/** A drawing of a kind of piece (necklace, ring...) in its metal, with its main stone's colour. `bare`: no background of its own (the frame draws it). */
export function PieceArt({ category, purity, stone, title, bare }: { category: string; purity: string; stone?: string | null; title?: string; bare?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const m = METALS[metalOf(purity)];
  const s = STONES[stone ?? ""] ?? (stone ? STONES.other! : null);
  const metal = `url(#${uid}-m)`;
  const gem = (cx: number, cy: number, r: number, fill = s ?? m.light) => (
    <g>
      <circle cx={cx} cy={cy} r={r + 1.6} fill={metal} />
      <circle cx={cx} cy={cy} r={r} fill={fill} stroke={m.dark} strokeWidth={0.6} />
      <circle cx={cx - r / 3} cy={cy - r / 3} r={r / 3.2} fill="#fff" opacity={0.7} />
    </g>
  );
  const band = (d: string, w = 4) => <path d={d} fill="none" stroke={metal} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
  const drawing: Record<string, () => ReactNode> = {
    necklace: () => (
      <>
        {band("M26 30 C 30 84, 90 84, 94 30", 4.5)}
        {[0.14, 0.26, 0.38, 0.62, 0.74, 0.86].map((t) => {
          const x = (1 - t) ** 3 * 26 + 3 * (1 - t) ** 2 * t * 30 + 3 * (1 - t) * t ** 2 * 90 + t ** 3 * 94;
          const y = (1 - t) ** 3 * 30 + 3 * (1 - t) ** 2 * t * 84 + 3 * (1 - t) * t ** 2 * 84 + t ** 3 * 30;
          return <g key={t}>{gem(x, y + 1, 3.2)}</g>;
        })}
        {band("M60 72 L60 80", 2)}
        <path d="M60 80 C 52 88, 54 100, 60 104 C 66 100, 68 88, 60 80 Z" fill={metal} />
        {gem(60, 92, 4.4)}
      </>
    ),
    earrings: () => (
      <>
        {[38, 82].map((x) => (
          <g key={x}>
            {gem(x, 26, 4.5)}
            {band(`M${x} 31 L${x} 42`, 2)}
            <path d={`M${x - 15} 70 C ${x - 15} 50, ${x - 8} 42, ${x} 42 C ${x + 8} 42, ${x + 15} 50, ${x + 15} 70 Z`} fill={metal} />
            <path d={`M${x - 15} 70 L${x + 15} 70`} stroke={m.dark} strokeWidth={1.2} />
            {[-12, -6, 0, 6, 12].map((dx) => (
              <circle key={dx} cx={x + dx} cy={76} r={2.6} fill={s ?? "#f6f1e4"} stroke={m.dark} strokeWidth={0.5} />
            ))}
          </g>
        ))}
      </>
    ),
    ring: () => (
      <>
        <ellipse cx={60} cy={72} rx={27} ry={26} fill="none" stroke={metal} strokeWidth={7} />
        <path d="M50 48 L54 40 M70 48 L66 40" stroke={m.dark} strokeWidth={2} strokeLinecap="round" />
        {gem(60, 40, 9)}
      </>
    ),
    bangle: () => (
      <>
        <ellipse cx={60} cy={62} rx={40} ry={32} fill="none" stroke={metal} strokeWidth={9} />
        <ellipse cx={60} cy={62} rx={40} ry={32} fill="none" stroke={m.light} strokeWidth={1.2} strokeDasharray="2 6" opacity={0.9} />
        {s && [0, 1, 2, 3, 4, 5, 6, 7].map((i) => <circle key={i} cx={60 + 40 * Math.cos((i * Math.PI) / 4)} cy={62 + 32 * Math.sin((i * Math.PI) / 4)} r={2.6} fill={s} stroke={m.dark} strokeWidth={0.5} />)}
      </>
    ),
    bracelet: () => (
      <>
        {Array.from({ length: 14 }, (_, i) => {
          const a = Math.PI * 0.95 + (i / 13) * Math.PI * 1.1;
          return <ellipse key={i} cx={60 + 40 * Math.cos(a)} cy={50 - 30 * Math.sin(a)} rx={5.5} ry={3.6} transform={`rotate(${(a * 180) / Math.PI + 90} ${60 + 40 * Math.cos(a)} ${50 - 30 * Math.sin(a)})`} fill="none" stroke={metal} strokeWidth={2.6} />;
        })}
        {s && gem(60, 80, 4)}
      </>
    ),
    chain: () => (
      <>
        {Array.from({ length: 11 }, (_, i) => {
          const t = i / 10;
          const x = 18 + t * 84;
          const y = 34 + Math.sin(t * Math.PI) * 44;
          return <ellipse key={i} cx={x} cy={y} rx={6.5} ry={4} transform={`rotate(${Math.cos(t * Math.PI) * 50} ${x} ${y})`} fill="none" stroke={metal} strokeWidth={2.6} />;
        })}
      </>
    ),
    pendant: () => (
      <>
        <path d="M22 18 L60 62 L98 18" fill="none" stroke={metal} strokeWidth={1.6} />
        {band("M60 62 L60 70", 2)}
        <path d="M60 70 C 46 82, 48 100, 60 106 C 72 100, 74 82, 60 70 Z" fill={metal} />
        {gem(60, 88, 6)}
      </>
    ),
    mangalsutra: () => (
      <>
        {Array.from({ length: 17 }, (_, i) => {
          const t = i / 16;
          const x = 22 + t * 76;
          const y = 18 + (1 - Math.abs(t - 0.5) * 2) * 44;
          return <circle key={i} cx={x} cy={y} r={2.4} fill="#1f2937" />;
        })}
        <path d="M60 64 C 46 70, 46 90, 60 96 C 74 90, 74 70, 60 64 Z" fill={metal} />
        <circle cx={60} cy={80} r={6} fill="none" stroke={m.dark} strokeWidth={1.4} />
      </>
    ),
    nose_pin: () => (
      <>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i * Math.PI) / 3;
          return <circle key={i} cx={60 + 13 * Math.cos(a)} cy={56 + 13 * Math.sin(a)} r={7} fill={metal} />;
        })}
        {gem(60, 56, 7)}
        {band("M60 70 L60 92", 2.2)}
      </>
    ),
    silver: () => (
      <>
        <ellipse cx={60} cy={60} rx={34} ry={34} fill={metal} />
        <ellipse cx={60} cy={60} rx={26} ry={26} fill="none" stroke={m.dark} strokeWidth={1.2} />
        <path d="M60 44 C 52 52, 52 60, 60 68 C 68 60, 68 52, 60 44 Z M46 60 C 52 66, 56 68, 60 68 C 64 68, 68 66, 74 60" fill="none" stroke={m.dark} strokeWidth={1.4} />
      </>
    ),
    other: () => (
      <>
        <path d="M34 46 L46 30 H74 L86 46 L60 92 Z" fill={s ?? m.light} stroke={metal} strokeWidth={3} strokeLinejoin="round" />
        <path d="M34 46 H86 M46 30 L54 46 L60 92 L66 46 L74 30" fill="none" stroke={m.dark} strokeWidth={1} />
      </>
    ),
  };
  return (
    <svg className="jw-art" viewBox="0 0 120 120" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} focusable="false">
      <defs>
        <radialGradient id={`${uid}-bg`} cx="50%" cy="40%" r="75%">
          <stop offset="0" stopColor={m.bg1} />
          <stop offset="1" stopColor={m.bg2} />
        </radialGradient>
        <linearGradient id={`${uid}-m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={m.light} />
          <stop offset="0.45" stopColor={m.mid} />
          <stop offset="1" stopColor={m.dark} />
        </linearGradient>
      </defs>
      {!bare && <rect width="120" height="120" fill={`url(#${uid}-bg)`} />}
      {(drawing[category] ?? drawing.other!)()}
    </svg>
  );
}

const ICONS = {
  gem: (
    <>
      <path d="M6 9.5 9 4.5h6l3 5-6 10z" />
      <path d="M6 9.5h12M9 4.5l3 5 3-5M12 9.5v10" />
    </>
  ),
  weight: (
    <>
      <path d="M8 8.5a4 4 0 1 1 8 0" />
      <path d="M5.5 8.5h13l1.5 11h-16z" />
    </>
  ),
  hammer: (
    <>
      <path d="m14 6 4 4M9.5 10.5l-6 6 2.8 2.8 6-6" />
      <path d="m11 9 4.5-4.5 4 4L15 13z" />
    </>
  ),
  tag: (
    <>
      <path d="M3.5 12V4.5a1 1 0 0 1 1-1H12l8.5 8.5-8.5 8.5z" />
      <circle cx="8" cy="8" r="1.5" />
    </>
  ),
} as const;

export type JwIconName = keyof typeof ICONS;

/** One of Jewellery OS's own icons, decorative (whatever's beside it carries the name). */
export function JwIcon({ name }: { name: JwIconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}

/** A customer's "photo" of a necklace on a velvet stand, drawn here, for the WhatsApp simulator's example. */
export function necklacePhotoFile(): File {
  const w = 480;
  const h = 360;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const bg = g.createRadialGradient(w / 2, h / 3, 20, w / 2, h / 3, w * 0.7);
  bg.addColorStop(0, "#6e1828");
  bg.addColorStop(1, "#340a14");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const gold = g.createLinearGradient(0, 0, w, h);
  gold.addColorStop(0, "#f0cd78");
  gold.addColorStop(0.5, "#be8e34");
  gold.addColorStop(1, "#8a6218");
  const cx = w / 2;
  const cy = h * 0.18;
  const a = w * 0.32;
  const b = h * 0.55;
  g.strokeStyle = gold;
  g.lineWidth = 5;
  g.beginPath();
  g.ellipse(cx, cy, a, b, 0, (12 * Math.PI) / 180, (168 * Math.PI) / 180);
  g.stroke();
  for (let deg = 18; deg <= 162; deg += 9) {
    const t = (deg * Math.PI) / 180;
    const x = cx + a * Math.cos(t);
    const y = cy + b * Math.sin(t);
    g.fillStyle = gold;
    g.beginPath();
    g.arc(x, y, 10.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#ece6d6";
    g.beginPath();
    g.arc(x, y, 8, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = gold;
  g.beginPath();
  g.arc(cx, cy + b + 38, 19, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#ece6d6";
  g.beginPath();
  g.arc(cx, cy + b + 38, 15, 0, Math.PI * 2);
  g.fill();
  const bin = atob(c.toDataURL("image/png").split(",")[1] ?? "");
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], "necklace-photo.png", { type: "image/png" });
}

/** A piece's picture: its main photo, else the drawing of its kind, marked as a drawing. */
export function PieceImage({ photo, category, purity, stone, name, big }: { photo?: string | null; category: string; purity: string; stone?: string | null; name: string; big?: boolean }) {
  return (
    <span className="jw-pic" data-big={big || undefined} data-metal={photo ? undefined : metalOf(purity)} data-drawing={!photo || undefined}>
      {photo ? <img src={`/api/files/${photo}`} alt={`Photo of ${name}`} loading="lazy" /> : <PieceArt category={drawingKind(category, name)} purity={purity} stone={stone} bare />}
      {!photo && <span className="jw-pic__note">No photo yet</span>}
    </span>
  );
}
