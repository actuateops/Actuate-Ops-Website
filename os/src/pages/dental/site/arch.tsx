// The tooth arches as inline SVG, ported from the approved mock
// (os/mocks/app/tools/arch.mjs): FDI numbered and shown as in a mirror, so
// the patient's right is on the right. Teeth sit along a curve, spaced by
// their real widths (in mm), so molars are big and incisors narrow. The full
// chart is a group of buttons (arrow keys move between teeth); the mini one
// is a picture inside a link.

import { useRef, type KeyboardEvent } from "react";

const NAMES: Record<number, string> = { 1: "central incisor", 2: "lateral incisor", 3: "canine", 4: "first premolar", 5: "second premolar", 6: "first molar", 7: "second molar", 8: "wisdom tooth" };
const QUAD: Record<number, string> = { 1: "Upper right", 2: "Upper left", 3: "Lower left", 4: "Lower right" };
// Mesio-distal width and bucco-lingual depth, mm.
const UPPER: Record<number, [number, number]> = { 1: [8.5, 7], 2: [6.6, 6.2], 3: [7.6, 8], 4: [7, 8.8], 5: [6.6, 8.8], 6: [10.2, 11], 7: [9.2, 10.6], 8: [8.6, 10] };
const LOWER: Record<number, [number, number]> = { 1: [5.2, 6], 2: [5.8, 6.2], 3: [6.9, 7.6], 4: [7, 7.8], 5: [7.1, 8.2], 6: [11, 10.4], 7: [10.4, 10], 8: [10, 9.6] };

/** 46 → "Lower right first molar". */
export const toothName = (n: number) => `${QUAD[Math.floor(n / 10)]} ${NAMES[n % 10]}`;

/** Teeth in the same quarter and the same part (front or back) of the mouth as this one. */
export const sameArea = (a: number, b: number) => Math.floor(a / 10) === Math.floor(b / 10) && (a % 10 <= 3) === (b % 10 <= 3);

interface Curve {
  pts: [number, number][];
  len: number[];
  total: number;
}

/** Points along y = depth * (|x| / half)^p, front at y = 0. */
function curve(half: number, depth: number, p: number, steps = 600): Curve {
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const x = -half + (2 * half * i) / steps;
    pts.push([x, depth * Math.pow(Math.abs(x) / half, p)]);
  }
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  return { pts, len, total: len[len.length - 1]! };
}

function at(c: Curve, s: number) {
  let i = c.len.findIndex((v) => v >= s);
  if (i <= 0) i = 1;
  const t = (s - c.len[i - 1]!) / (c.len[i]! - c.len[i - 1]! || 1);
  const [x0, y0] = c.pts[i - 1]!;
  const [x1, y1] = c.pts[i]!;
  return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, a: Math.atan2(y1 - y0, x1 - x0) };
}

const f = (n: number) => +n.toFixed(2);

/** A rounded rectangle centred on 0,0 as a path. */
function rounded(w: number, h: number, r: number) {
  const x = -w / 2;
  const y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  return `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`;
}

/** Fissure lines that make molars and premolars read as back teeth. */
function detail(type: number, w: number, h: number) {
  if (type >= 6) return `M${f(-w * 0.26)} 0H${f(w * 0.26)}M0 ${f(-h * 0.24)}V${f(h * 0.24)}`;
  if (type >= 4) return `M${f(-w * 0.2)} 0H${f(w * 0.2)}`;
  return "";
}

interface Placed {
  n: number;
  w: number;
  d: number;
  x: number;
  y: number;
  a: number;
  nx: number;
  ny: number;
}

/** One arch, its front at the top (upper) or the bottom (lower), in mm. */
function arch(jaw: "upper" | "lower", shape: { half: number; p: number; depth?: number }, gap = 0.55): Placed[] {
  const table = jaw === "upper" ? UPPER : LOWER;
  const leftQ = jaw === "upper" ? 2 : 3; // the patient's left, on the viewer's left
  const rightQ = jaw === "upper" ? 1 : 4;
  const order = [8, 7, 6, 5, 4, 3, 2, 1].map((t) => leftQ * 10 + t).concat([1, 2, 3, 4, 5, 6, 7, 8].map((t) => rightQ * 10 + t));
  const need = order.reduce((s, n) => s + table[n % 10]![0], 0) + gap * (order.length - 1);
  let c: Curve;
  let k = 1;
  if (shape.depth) {
    // A fixed, flatter curve: the teeth shrink to fit it.
    c = curve(shape.half, shape.depth, shape.p);
    k = c.total / need;
  } else {
    // The depth that makes the curve exactly as long as the teeth need.
    let lo = 10;
    let hi = 80;
    c = curve(shape.half, 40, shape.p);
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      c = curve(shape.half, mid, shape.p);
      if (c.total > need) hi = mid;
      else lo = mid;
    }
  }
  let s = 0;
  return order.map((n) => {
    const w = table[n % 10]![0] * k;
    const d = table[n % 10]![1] * k;
    const pos = at(c, s + w / 2);
    s += w + gap * k;
    const nx = Math.sin(pos.a);
    const ny = jaw === "upper" ? -Math.cos(pos.a) : Math.cos(pos.a);
    return { n, w, d, x: pos.x, y: jaw === "upper" ? pos.y : -pos.y, a: jaw === "upper" ? pos.a : -pos.a, nx, ny };
  });
}

interface Drawn {
  n: number;
  jaw: "upper" | "lower";
  transform: string;
  body: string;
  line: string;
  lx: number;
  ly: number;
}

interface Layout {
  W: number;
  H: number;
  teeth: Drawn[];
  midY: number;
  pad: number;
}

const layouts: Partial<Record<"full" | "mini", Layout>> = {};

function layout(size: "full" | "mini"): Layout {
  const done = layouts[size];
  if (done) return done;
  const full = size === "full";
  const scale = full ? 6.4 : 3.4; // px per mm
  // The full chart is true to life; the mini one is flatter, with smaller teeth, to fit a widget.
  const shape = full ? { half: 29, p: 2.3 } : { half: 30, depth: 28, p: 2.2 };
  const up = arch("upper", shape);
  const low = arch("lower", shape);
  const depthUp = Math.max(...up.map((t) => t.y)) + 6;
  const depthLow = -Math.min(...low.map((t) => t.y)) + 6;
  const pad = full ? 24 : 4;
  const between = full ? 58 : 12;
  const W = Math.round((shape.half + 7) * 2 * scale + pad * 2);
  const upTop = pad + 4 * scale;
  const lowBottom = upTop + depthUp * scale + between + depthLow * scale;
  const H = Math.round(lowBottom + pad);
  const cx = W / 2;
  const draw = (t: Placed, jaw: "upper" | "lower"): Drawn => {
    const X = cx + t.x * scale;
    const Y = jaw === "upper" ? upTop + t.y * scale : lowBottom + t.y * scale;
    const w = t.w * scale;
    const d = t.d * scale;
    const r = Math.min(w, d) * (t.n % 10 >= 6 ? 0.36 : 0.44);
    const out = d / 2 + (full ? 13 : 0);
    return { n: t.n, jaw, transform: `translate(${f(X)} ${f(Y)}) rotate(${f((t.a * 180) / Math.PI)})`, body: rounded(w, d, r), line: full ? detail(t.n % 10, w, d) : "", lx: f(X + t.nx * out), ly: f(Y + t.ny * out) };
  };
  const l: Layout = { W, H, pad, midY: upTop + depthUp * scale + between / 2, teeth: [...up.map((t) => draw(t, "upper")), ...low.map((t) => draw(t, "lower"))] };
  layouts[size] = l;
  return l;
}

/** The teeth left to right as drawn: upper 28 to 18, then lower 38 to 48. */
const ROWS = [layoutOrder("upper"), layoutOrder("lower")];
function layoutOrder(jaw: "upper" | "lower") {
  const [l, r] = jaw === "upper" ? [2, 1] : [3, 4];
  return [8, 7, 6, 5, 4, 3, 2, 1].map((t) => l * 10 + t).concat([1, 2, 3, 4, 5, 6, 7, 8].map((t) => r * 10 + t));
}

const label = (n: number) => `Tooth ${n}: ${toothName(n).toLowerCase().replace(/^./, (m) => m.toUpperCase())}`;

/** The full chart: tap (or Enter on) a tooth to pick it. */
export function FullArch({ selected, onPick, id = "arch" }: { selected: string | null; onPick: (n: string) => void; id?: string }) {
  const l = layout("full");
  const ref = useRef<SVGSVGElement>(null);
  const sel = selected ? Number(selected) : 0;
  const focusable = sel || 46;
  const move = (e: KeyboardEvent<SVGGElement>, n: number) => {
    const row = ROWS[0]!.includes(n) ? 0 : 1;
    const i = ROWS[row]!.indexOf(n);
    let next: number | undefined;
    if (e.key === "ArrowRight") next = ROWS[row]![Math.min(15, i + 1)];
    else if (e.key === "ArrowLeft") next = ROWS[row]![Math.max(0, i - 1)];
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") next = ROWS[e.key === "ArrowUp" ? 0 : 1]![i];
    else if (e.key === "Home") next = ROWS[row]![0];
    else if (e.key === "End") next = ROWS[row]![15];
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onPick(String(n));
      return;
    }
    if (next === undefined) return;
    e.preventDefault();
    ref.current?.querySelector<SVGGElement>(`[data-tooth="${next}"]`)?.focus();
  };
  return (
    <svg className="arch arch--full" id={id} ref={ref} viewBox={`0 0 ${l.W} ${l.H}`} role="group" aria-labelledby={`${id}-t`}>
      <title id={`${id}-t`}>{`Your teeth, upper and lower, as in a mirror.${sel ? ` Tooth ${sel} is selected.` : " Pick the tooth that's bothering you."}`}</title>
      {(["upper", "lower"] as const).map((jaw) => (
        <g key={jaw} className={`arch__${jaw}`}>
          {l.teeth
            .filter((t) => t.jaw === jaw)
            .map((t) => (
              <g
                key={t.n}
                className={`tooth${t.n === sel ? " is-on" : sel && sameArea(t.n, sel) ? " is-area" : ""}`}
                data-tooth={t.n}
                role="button"
                tabIndex={t.n === focusable ? 0 : -1}
                aria-pressed={t.n === sel}
                aria-label={label(t.n)}
                transform={t.transform}
                onClick={() => onPick(String(t.n))}
                onKeyDown={(e) => move(e, t.n)}
              >
                <path className="tooth__body" d={t.body} />
                {t.line && <path className="tooth__line" d={t.line} />}
              </g>
            ))}
        </g>
      ))}
      {l.teeth.map((t) => (
        <text key={t.n} className={`tooth__n${t.n === sel ? " is-on" : ""}`} x={t.lx} y={t.ly} aria-hidden="true">
          {t.n}
        </text>
      ))}
      <g aria-hidden="true">
        <path className="arch__mid" d={`M${l.pad + 40} ${f(l.midY)}H${l.W - l.pad - 40}`} />
        <text className="arch__side" x={l.pad - 6} y={f(l.midY + 4)} textAnchor="start">
          Your left
        </text>
        <text className="arch__side" x={l.W - l.pad + 6} y={f(l.midY + 4)} textAnchor="end">
          Your right
        </text>
        <text className="arch__jaw" x={f(l.W / 2)} y={f(l.midY - 12)} textAnchor="middle">
          Upper teeth
        </text>
        <text className="arch__jaw" x={f(l.W / 2)} y={f(l.midY + 20)} textAnchor="middle">
          Lower teeth
        </text>
      </g>
    </svg>
  );
}

/** The small picture on the home screen (inside a link to the full chart). */
export function MiniArch() {
  const l = layout("mini");
  return (
    <svg className="arch arch--mini" viewBox={`0 0 ${l.W} ${l.H}`} aria-hidden="true" focusable="false">
      {l.teeth.map((t) => (
        <g key={t.n} className="tooth" transform={t.transform}>
          <path className="tooth__body" d={t.body} />
        </g>
      ))}
    </svg>
  );
}
