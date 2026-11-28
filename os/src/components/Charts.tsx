import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Dialog } from "./Dialog.tsx";

export interface Series<P> {
  key: string;
  label: string;
  value: (p: P) => number | null;
  /** line style: one of the classes in app.css (line--brand, line--second...) */
  cls: string;
  /** shown on its own, the line and its shading turn green above zero and
      red below (P&L, net worth) */
  split?: boolean;
}

/** The colour behind each line class, for the shading under a line. */
const COLOR: Record<string, string> = {
  "line--brand": "var(--brand)",
  "line--second": "var(--chart-2)",
  "line--third": "var(--chart-3)",
  "line--pos": "var(--pos)",
  "line--neg": "var(--neg)",
};
const colorOf = (cls: string) => COLOR[cls] ?? "var(--brand)";

/** Round axis steps (1, 2, 2.5 or 5 × a power of ten) covering lo..hi, so
    labels read ₹10K, ₹20K rather than ₹6.44K, ₹14.63K. */
export function niceScale(lo: number, hi: number, count = 4): { lo: number; hi: number; ticks: number[] } {
  if (!(hi > lo)) hi = lo + 1;
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  const a = Math.floor(lo / step) * step;
  const b = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let t = a; t <= b + step / 2; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
  return { lo: a, hi: b, ticks };
}

/** A smooth path through the points that never bulges past them (a
    monotone cubic, like d3's curveMonotoneX), so a peak on the chart is a
    real peak and a flat stretch stays flat. */
export function smoothPath(pts: [number, number][]): string {
  const n = pts.length;
  const f = (v: number) => v.toFixed(1);
  if (n === 0) return "";
  if (n < 3) return pts.map(([x, y], i) => `${i ? "L" : "M"}${f(x)},${f(y)}`).join("");
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1]![0] - pts[i]![0];
    m[i] = dx[i] === 0 ? 0 : (pts[i + 1]![1] - pts[i]![1]) / dx[i]!;
  }
  // tangents: zero at a turn, else a weighted harmonic mean of the slopes
  const t: number[] = [m[0]!];
  for (let i = 1; i < n - 1; i++) {
    const a = m[i - 1]!;
    const b = m[i]!;
    t[i] = a * b <= 0 ? 0 : (3 * (dx[i - 1]! + dx[i]!)) / ((2 * dx[i]! + dx[i - 1]!) / a + (dx[i]! + 2 * dx[i - 1]!) / b);
  }
  t[n - 1] = m[n - 2]!;
  let d = `M${f(pts[0]![0])},${f(pts[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    const h = dx[i]! / 3;
    d += `C${f(x0 + h)},${f(y0 + t[i]! * h)},${f(x1 - h)},${f(y1 - t[i + 1]! * h)},${f(x1)},${f(y1)}`;
  }
  return d;
}

/** The element's width, kept up to date, so a chart draws at its real size
    (text stays 12px on a phone instead of shrinking with the drawing). */
function useWidth<T extends HTMLElement>(fallback = 760) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.clientWidth) setW(el.clientWidth);
    const ro = new ResizeObserver(([e]) => e && e.contentRect.width && setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, Math.max(240, w)] as const;
}

/** Height for a chart opened full size: most of the screen, within reason. */
const bigHeight = () => (typeof window === "undefined" ? 480 : Math.round(Math.max(300, Math.min(620, window.innerHeight - 300))));

/** A value axis: round ticks and room on the left for the longest label. */
function axis(lo: number, hi: number, H: number, format: (v: number) => string) {
  const scale = niceScale(lo, hi, H >= 360 ? 7 : 5);
  // Ticks that read the same collapse to one: an empty chart shows a single
  // ₹0 line, not ₹0 six times.
  const seen = new Set<string>();
  const ticks = scale.ticks.filter((t) => {
    const label = format(t);
    if (seen.has(label)) return false;
    seen.add(label);
    return true;
  });
  const labels = ticks.map(format);
  const left = Math.max(44, Math.max(...labels.map((l) => l.length)) * 7 + 16);
  return { ...scale, ticks, labels, left };
}

function ExpandButton({ onClick, title }: { onClick: () => void; title: string }) {
  return (
    <button type="button" className="icon-button chart__expand" onClick={onClick} aria-label={`Open ${title} full size`} title="Full size">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/** A floating card by the cursor; flips to the left past the middle. */
function Tip({ x, W, top, children }: { x: number; W: number; top: number; children: ReactNode }) {
  return (
    <div className="chart__tip" style={{ left: x, top }} data-flip={x > W * 0.6 || undefined} aria-hidden="true">
      {children}
    </div>
  );
}

/** ← → Home End move along the points; Escape lets go. */
function stepKey(e: KeyboardEvent, n: number, active: number | null, set: (i: number | null) => void) {
  const last = n - 1;
  const cur = active ?? last;
  if (e.key === "Escape") return set(null);
  const next = e.key === "ArrowRight" ? Math.min(last, cur + 1) : e.key === "ArrowLeft" ? Math.max(0, cur - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
  if (next === null) return;
  e.preventDefault();
  set(next);
}

/** Every few labels along the bottom, as many as fit, always the last. */
function xTicks(n: number, plotW: number, x: (i: number) => number) {
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 84))));
  const out: number[] = [];
  for (let i = 0; i < n; i++) if (i === n - 1 || (i % every === 0 && x(n - 1) - x(i) > 110)) out.push(i);
  return out;
}

// ------------------------------------------------------------- line chart

type LineProps<P> = {
  title: string;
  /** a line under the title: what the numbers are */
  subtitle?: ReactNode;
  points: P[];
  series: Series<P>[];
  /** short label along the bottom (12 Oct) */
  xLabel: (p: P) => string;
  /** axis labels (₹10K) */
  yFormat: (v: number) => string;
  /** what a point says, under the chart (for the latest) and read out */
  readout: (p: P) => ReactNode;
  /** the card by the cursor; the readout if not given */
  tooltip?: (p: P) => ReactNode;
  /** shown under the chart instead of the latest point's readout */
  footer?: ReactNode;
  summary: string;
  height?: number;
  /** keep zero on the scale; "auto" only when the lines come near it */
  zeroLine?: boolean | "auto";
  /** shade under a line when it's the only one shown */
  fill?: boolean;
  controls?: ReactNode;
  /** set choices of lines (All, Assets only...); without them, each line's
      name in the legend shows or hides it */
  views?: { key: string; label: string; show: string[] }[];
  expandable?: boolean;
};

/** A smooth line chart for any series. Hover, touch or the arrow keys pick
    a point and a card by the cursor gives its values. Lines can be shown or
    hidden, and the chart opens full size. */
export function LineChart<P>(props: LineProps<P>) {
  const { title, subtitle, points, series, views, controls, expandable = true, height = 240 } = props;
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [view, setView] = useState(views?.[0]?.key ?? "");
  const [big, setBig] = useState(false);
  const id = useId();
  if (points.length === 0) return <p className="muted">Nothing to chart yet.</p>;

  const chosen = views ? (views.find((v) => v.key === view) ?? views[0]!) : null;
  const shown = chosen ? series.filter((s) => chosen.show.includes(s.key)) : series.filter((s) => !hidden.has(s.key));
  const visible = shown.length ? shown : series;
  const toggle = (key: string) =>
    setHidden((h) => {
      const next = new Set(h);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const picker = views ? (
    <>
      {visible.length > 1 && (
        <ul className="legend" aria-hidden="true">
          {visible.map((s) => (
            <li key={s.key}>
              <span className={`legend__swatch ${s.cls}`} />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <div className="seg" role="group" aria-label={`Lines on ${title}`}>
        {views.map((v) => (
          <button key={v.key} type="button" className="seg__item" aria-pressed={chosen?.key === v.key} onClick={() => setView(v.key)}>
            {v.label}
          </button>
        ))}
      </div>
    </>
  ) : series.length > 1 ? (
    <div className="legend legend--toggles" role="group" aria-label={`Lines on ${title}: show or hide each`}>
      {series.map((s) => {
        const on = visible.includes(s);
        return (
          <button key={s.key} type="button" className="legend__toggle" aria-pressed={on} disabled={on && visible.length === 1} title={on && visible.length === 1 ? "One line always stays" : on ? "Hide this line" : "Show this line"} onClick={() => toggle(s.key)}>
            <span className={`legend__swatch ${s.cls}`} aria-hidden="true" />
            {s.label}
          </button>
        );
      })}
    </div>
  ) : null;

  const foot = <p className="chart__readout">{props.footer ?? props.readout(points.at(-1)!)}</p>;

  return (
    <figure className="chart" aria-labelledby={id}>
      <div className="chart__head">
        <div className="chart__titles">
          <h3 id={id} className="card__title">
            {title}
          </h3>
          {subtitle && <p className="chart__sub">{subtitle}</p>}
        </div>
        <div className="chart__controls">
          {picker}
          {controls}
          {expandable && <ExpandButton title={title} onClick={() => setBig(true)} />}
        </div>
      </div>
      <LinePlot {...props} series={visible} height={height} />
      {foot}
      {big && (
        <Dialog open onClose={() => setBig(false)} size="full" title={title} description={subtitle}>
          <div className="chart chart--big">
            {(picker || controls) && (
              <div className="chart__controls">
                {picker}
                {controls}
              </div>
            )}
            <LinePlot {...props} series={visible} height={bigHeight()} />
            {foot}
          </div>
        </Dialog>
      )}
    </figure>
  );
}

function LinePlot<P>({ title, points, series, xLabel, yFormat, readout, tooltip, summary, height, zeroLine: zeroProp = true, fill = true }: LineProps<P> & { height: number }) {
  const [box, W] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/:/g, "");
  const H = height;
  const n = points.length;

  const values = points.flatMap((p) => series.map((s) => s.value(p)).filter((v): v is number => v != null));
  // "auto": zero is on the scale only if the line crosses it or comes near;
  // a line far from zero gets a scale that shows how it moved
  const vlo = Math.min(...values);
  const vhi = Math.max(...values);
  const zeroLine = zeroProp === true || (zeroProp === "auto" && ((vlo <= 0 && vhi >= 0) || Math.min(Math.abs(vlo), Math.abs(vhi)) < 0.5 * (vhi - vlo)));
  let lo = Math.min(...(zeroLine ? [0] : []), ...values);
  let hi = Math.max(...(zeroLine ? [0] : []), ...values);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) [lo, hi] = [0, 1];
  if (hi === lo) hi = lo + 1;
  const ax = axis(lo, hi, H, yFormat);
  const PAD = { top: 14, right: 18, bottom: 30, left: ax.left };
  const plotW = W - PAD.left - PAD.right;
  const bottom = H - PAD.bottom;
  const x = (i: number) => PAD.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => PAD.top + (1 - (v - ax.lo) / (ax.hi - ax.lo)) * (bottom - PAD.top);
  const zero = y(Math.min(ax.hi, Math.max(ax.lo, 0)));

  // a line can have gaps (no value): each unbroken run is drawn on its own
  const runs = (s: Series<P>) => {
    const out: [number, number][][] = [];
    let cur: [number, number][] | null = null;
    points.forEach((p, i) => {
      const v = s.value(p);
      if (v == null) return void (cur = null);
      if (!cur) out.push((cur = []));
      cur.push([x(i), y(v)]);
    });
    return out;
  };
  const only = series.length === 1 ? series[0]! : null;
  // split lines shade towards zero (or the edge nearest it, when zero is off
  // the scale): the gap to breaking even
  const split = Boolean(only?.split && zeroProp !== false);
  const base = zeroLine || split ? zero : bottom;
  const area = (r: [number, number][]) => `${smoothPath(r)}L${r.at(-1)![0].toFixed(1)},${base.toFixed(1)}L${r[0]![0].toFixed(1)},${base.toFixed(1)}Z`;

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const b = svg.current?.getBoundingClientRect();
    if (!b || n === 0) return;
    const sx = ((e.clientX - b.left) / b.width) * W;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - sx) < Math.abs(x(best) - sx)) best = i;
    setActive(best);
  };
  const p = active === null ? null : points[active]!;
  // where the card sits: by the highest point at the cursor, kept on the chart
  const tipTop = p ? Math.max(4, Math.min(bottom - 90, Math.min(...series.map((s) => s.value(p)).filter((v): v is number => v != null).map(y)) - 60)) : 0;

  return (
    <div className="chart__plot" ref={box}>
      <svg
        ref={svg}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="chart__svg"
        role="img"
        aria-label={title}
        aria-describedby={`${uid}-s`}
        tabIndex={0}
        onKeyDown={(e) => stepKey(e, n, active, setActive)}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={(e) => e.pointerType !== "touch" && setActive(null)}
        onBlur={() => setActive(null)}
      >
        <defs>
          <clipPath id={`${uid}-up`}>
            <rect x="0" y="0" width={W} height={Math.max(0, zero)} />
          </clipPath>
          <clipPath id={`${uid}-down`}>
            <rect x="0" y={zero} width={W} height={Math.max(0, H - zero)} />
          </clipPath>
          <linearGradient id={`${uid}-gup`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={PAD.top} y2={zero}>
            <stop offset="0" style={{ stopColor: "var(--pos)", stopOpacity: 0.32 }} />
            <stop offset="1" style={{ stopColor: "var(--pos)", stopOpacity: 0.03 }} />
          </linearGradient>
          <linearGradient id={`${uid}-gdown`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={zero} y2={bottom}>
            <stop offset="0" style={{ stopColor: "var(--neg)", stopOpacity: 0.03 }} />
            <stop offset="1" style={{ stopColor: "var(--neg)", stopOpacity: 0.32 }} />
          </linearGradient>
          {only && (
            <linearGradient id={`${uid}-g`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={PAD.top} y2={base}>
              <stop offset="0" style={{ stopColor: colorOf(only.cls), stopOpacity: 0.26 }} />
              <stop offset="1" style={{ stopColor: colorOf(only.cls), stopOpacity: 0.02 }} />
            </linearGradient>
          )}
        </defs>

        {ax.ticks.map((t, i) => (
          <g key={t}>
            {t !== 0 || !zeroLine ? <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="chart__grid" /> : null}
            <text x={PAD.left - 10} y={y(t)} className="chart__axis" textAnchor="end" dominantBaseline="middle">
              {ax.labels[i]}
            </text>
          </g>
        ))}
        {xTicks(n, plotW, x).map((i) => (
          <text key={i} x={x(i)} y={H - 8} className="chart__axis" textAnchor={i === n - 1 && n > 1 ? "end" : i === 0 && n > 1 ? "start" : "middle"}>
            {xLabel(points[i]!)}
          </text>
        ))}

        {only && fill && n > 1 &&
          runs(only).map((r, k) =>
            split ? (
              <g key={k}>
                <path d={area(r)} fill={`url(#${uid}-gup)`} clipPath={`url(#${uid}-up)`} />
                <path d={area(r)} fill={`url(#${uid}-gdown)`} clipPath={`url(#${uid}-down)`} />
              </g>
            ) : (
              <path key={k} d={area(r)} fill={`url(#${uid}-g)`} />
            ),
          )}
        {zeroLine && ax.lo < 0 && ax.hi > 0 && <line x1={PAD.left} x2={W - PAD.right} y1={zero} y2={zero} className="chart__zero" />}
        {zeroLine && ax.lo >= 0 && <line x1={PAD.left} x2={W - PAD.right} y1={zero} y2={zero} className="chart__base" />}

        {series.map((s) =>
          runs(s).map((r, k) =>
            split ? (
              <g key={`${s.key}${k}`}>
                <path d={smoothPath(r)} className="line line--pos" clipPath={`url(#${uid}-up)`} />
                <path d={smoothPath(r)} className="line line--neg" clipPath={`url(#${uid}-down)`} />
              </g>
            ) : (
              <path key={`${s.key}${k}`} d={smoothPath(r)} className={`line ${s.cls}`} />
            ),
          ),
        )}

        {/* the latest value of each line, or the picked point */}
        {series.map((s) => {
          const i = active ?? n - 1;
          const v = s.value(points[i]!);
          if (v == null) return null;
          const cls = split ? (v >= 0 ? "line--pos" : "line--neg") : s.cls;
          return <circle key={s.key} cx={x(i)} cy={y(v)} r={active === null ? 3.5 : 5} className={`dot ${cls}`} />;
        })}
        {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={bottom} className="chart__cursor" />}
      </svg>
      {p && (
        <Tip x={x(active!)} W={W} top={tipTop}>
          {(tooltip ?? readout)(p)}
        </Tip>
      )}
      <p id={`${uid}-s`} className="sr-only">
        {summary} Use the arrow keys to read each point.
      </p>
      <p className="sr-only" aria-live="polite">
        {p ? readout(p) : null}
      </p>
    </div>
  );
}

// -------------------------------------------------------------- bar chart

type BarProps<P> = {
  title: string;
  subtitle?: ReactNode;
  points: P[];
  value: (p: P) => number;
  xLabel: (p: P) => string;
  yFormat: (v: number) => string;
  /** the card by the cursor */
  tooltip: (p: P) => ReactNode;
  /** what a bar says, read out as it's picked */
  describe: (p: P) => string;
  /** a click or Enter on a bar */
  onPick?: (p: P) => void;
  summary: string;
  height?: number;
  /** what the bars count, for "the last 60 of 120 days" */
  noun?: string;
  footer?: ReactNode;
  /** "sign": green up, red down (P&L); "plain": one colour (counts, km) */
  tone?: "sign" | "plain";
};

/** Bars up (green) or down (red) from zero, with a value axis. Hover,
    touch or the arrow keys read a bar; a click or Enter opens it. As many
    bars as fit are shown, the latest; full size shows more. */
export function BarChart<P>(props: BarProps<P>) {
  const { title, subtitle, footer } = props;
  const [big, setBig] = useState(false);
  const id = useId();
  if (props.points.length === 0) return <p className="muted">Nothing to chart yet.</p>;
  return (
    <figure className="chart" aria-labelledby={id}>
      <div className="chart__head">
        <div className="chart__titles">
          <h3 id={id} className="card__title">
            {title}
          </h3>
          {subtitle && <p className="chart__sub">{subtitle}</p>}
        </div>
        <div className="chart__controls">
          <ExpandButton title={title} onClick={() => setBig(true)} />
        </div>
      </div>
      <BarPlot {...props} height={props.height ?? 220} minBar={7} />
      {footer && <p className="chart__readout">{footer}</p>}
      {big && (
        <Dialog open onClose={() => setBig(false)} size="full" title={title} description={subtitle}>
          <div className="chart chart--big">
            <BarPlot {...props} height={bigHeight()} minBar={4} />
            {footer && <p className="chart__readout">{footer}</p>}
          </div>
        </Dialog>
      )}
    </figure>
  );
}

function BarPlot<P>({ title, points: all, value, xLabel, yFormat, tooltip, describe, onPick, summary, height: H, noun = "bars", minBar, tone = "sign" }: BarProps<P> & { height: number; minBar: number }) {
  const [box, W] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/:/g, "");

  // first guess at the plot width, to know how many bars fit
  const fit = Math.max(8, Math.floor((W - 90) / minBar));
  const points = all.length > fit ? all.slice(-fit) : all;
  const n = points.length;
  const vals = points.map(value);
  const ax = axis(Math.min(0, ...vals), Math.max(0, ...vals, Math.min(0, ...vals) + 1), H, yFormat);
  const PAD = { top: 14, right: 14, bottom: 30, left: ax.left };
  const plotW = W - PAD.left - PAD.right;
  const bottom = H - PAD.bottom;
  const slot = plotW / n;
  const bw = Math.max(2, Math.min(30, slot * 0.7));
  const x = (i: number) => PAD.left + slot * (i + 0.5);
  const y = (v: number) => PAD.top + (1 - (v - ax.lo) / (ax.hi - ax.lo)) * (bottom - PAD.top);
  const y0 = y(0);

  const at = (e: PointerEvent<SVGSVGElement>) => {
    const b = svg.current?.getBoundingClientRect();
    if (!b) return null;
    const sx = ((e.clientX - b.left) / b.width) * W;
    return Math.max(0, Math.min(n - 1, Math.floor((sx - PAD.left) / slot)));
  };
  const p = active === null ? null : points[active]!;
  const tipTop = p ? Math.max(4, Math.min(bottom - 90, Math.min(y(value(p)), y0) - 70)) : 0;

  return (
    <div className="chart__plot" ref={box}>
      <svg
        ref={svg}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="chart__svg"
        data-pick={onPick ? true : undefined}
        role="img"
        aria-label={title}
        aria-describedby={`${uid}-s`}
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && p && onPick) {
            e.preventDefault();
            return onPick(p);
          }
          stepKey(e, n, active, setActive);
        }}
        onPointerMove={(e) => setActive(at(e))}
        onPointerDown={(e) => setActive(at(e))}
        onPointerLeave={(e) => e.pointerType !== "touch" && setActive(null)}
        onClick={(e) => {
          const i = at(e as unknown as PointerEvent<SVGSVGElement>);
          if (i !== null && onPick) onPick(points[i]!);
        }}
        onBlur={() => setActive(null)}
      >
        {ax.ticks.map((t, i) => (
          <g key={t}>
            {t !== 0 && <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="chart__grid" />}
            <text x={PAD.left - 10} y={y(t)} className="chart__axis" textAnchor="end" dominantBaseline="middle">
              {ax.labels[i]}
            </text>
          </g>
        ))}
        {active !== null && <rect x={x(active) - slot / 2} y={PAD.top} width={slot} height={bottom - PAD.top} className="chart__band" />}
        {points.map((pt, i) => {
          const v = vals[i]!;
          const top = Math.min(y(v), y0);
          const h = Math.max(v === 0 ? 0 : 1.5, Math.abs(y(v) - y0));
          return <rect key={i} x={x(i) - bw / 2} y={top} width={bw} height={h} rx={Math.min(3, bw / 3)} className={tone === "plain" ? "bar bar--plain" : "bar"} data-tone={tone === "plain" ? undefined : v > 0 ? "good" : v < 0 ? "bad" : undefined} data-on={active === i || undefined} />;
        })}
        <line x1={PAD.left} x2={W - PAD.right} y1={y0} y2={y0} className="chart__base" />
        {xTicks(n, plotW, x).map((i) => (
          <text key={i} x={x(i)} y={H - 8} className="chart__axis" textAnchor={i === n - 1 && n > 1 ? "end" : i === 0 && n > 1 ? "start" : "middle"}>
            {xLabel(points[i]!)}
          </text>
        ))}
      </svg>
      {p && (
        <Tip x={x(active!)} W={W} top={tipTop}>
          {tooltip(p)}
        </Tip>
      )}
      {all.length > n && (
        <p className="chart__note">
          The last {n} of {all.length} {noun}; full size shows more.
        </p>
      )}
      <p id={`${uid}-s`} className="sr-only">
        {summary} Use the arrow keys to read each bar{onPick ? ", and Enter to open it" : ""}.
      </p>
      <p className="sr-only" aria-live="polite">
        {p ? describe(p) : null}
      </p>
    </div>
  );
}

/** Horizontal bars with labels and values (a readable "chart" that is also
    the table). */
export function BarList({ items, format, empty = "Nothing yet." }: { items: { label: string; value: number; detail?: string }[]; format: (v: number) => string; empty?: string }) {
  if (items.length === 0) return <p className="muted">{empty}</p>;
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="bars">
      {items.map((i) => (
        <li key={i.label} className="bars__row">
          <span className="bars__label">{i.label}</span>
          <span className="bars__value">
            {format(i.value)}
            {i.detail && <span className="muted"> · {i.detail}</span>}
          </span>
          <span className="bars__track" aria-hidden="true">
            <span className="bars__fill" style={{ inlineSize: `${Math.max((i.value / max) * 100, 0.5)}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Weekly columns (e.g. km per week). */
export function Columns({ title, items, format, unit }: { title: string; items: { label: string; value: number }[]; format: (v: number) => string; unit: string }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <figure className="columns">
      <figcaption className="card__title">{title}</figcaption>
      <div className="columns__plot" role="list">
        {items.map((i) => (
          <div key={i.label} className="columns__col" role="listitem" aria-label={`${i.label}: ${format(i.value)} ${unit}`}>
            <span className="columns__value" aria-hidden="true">
              {i.value ? format(i.value) : ""}
            </span>
            <span className="columns__bar" style={{ blockSize: `${(i.value / max) * 100}%` }} aria-hidden="true" />
            <span className="columns__label" aria-hidden="true">
              {i.label}
            </span>
          </div>
        ))}
      </div>
    </figure>
  );
}
