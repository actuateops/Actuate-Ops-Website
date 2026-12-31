// How we work (components/town/how/HowWeWork.astro): the sticky dashboard
// follows the stage in view. The HTML already holds every panel in its final
// state; this script shows one panel at a time and, when motion is allowed,
// replays it slowly: the title swaps, the stat counts up, list items tick one
// by one and the Partner chart draws. Reduced motion, Pause motion and phones
// get the final states straight away. Markers (01/02/03) jump to a stage.
import { isCalm } from "./motion.ts";

const WIDE = matchMedia("(min-width: 901px)");
const fmt = (n: number) => Math.round(n).toLocaleString("en-GB");
const ease = (p: number) => 1 - Math.pow(1 - p, 3);
const STAT_MS = 2200;
const CHART_MS = 2600;
const FIRST_TICK_MS = 700;
const TICK_GAP_MS = 650;

export function initHow(root: HTMLElement) {
  const stages = [...root.querySelectorAll<HTMLElement>("[data-how-stage]")];
  const panels = [...root.querySelectorAll<HTMLElement>("[data-how-panel]")];
  const markers = [...root.querySelectorAll<HTMLAnchorElement>("[data-how-marker]")];
  const screen = root.querySelector<HTMLElement>(".how-screen");
  if (!stages.length || panels.length !== stages.length || !screen) return;
  root.dataset.howLive = "";

  let active = -1;
  let playedFor = -1;
  let run = 0;
  let visible = false;
  let lockUntil = 0;
  const timers: number[] = [];
  const stop = () => {
    run++;
    for (const t of timers.splice(0)) clearTimeout(t);
  };

  function finalState(panel: HTMLElement) {
    for (const el of panel.querySelectorAll<HTMLElement>("[data-to]")) el.textContent = fmt(Number(el.dataset.to));
    for (const li of panel.querySelectorAll(".how-item")) li.classList.add("is-in");
    for (const b of panel.querySelectorAll<HTMLElement>("[data-how-bar]")) b.style.setProperty("--p", `${b.dataset.p}%`);
    const clip = panel.querySelector<SVGRectElement>("[data-how-clip]");
    clip?.setAttribute("width", clip.dataset.w ?? "0");
    panel.classList.remove("is-entering");
  }

  function play(panel: HTMLElement) {
    stop();
    const my = run;
    const nums = [...panel.querySelectorAll<HTMLElement>("[data-to]")];
    const bars = [...panel.querySelectorAll<HTMLElement>("[data-how-bar]")];
    const items = [...panel.querySelectorAll<HTMLElement>(".how-item")];
    const clip = panel.querySelector<SVGRectElement>("[data-how-clip]");
    const clipW = Number(clip?.dataset.w ?? 0);
    // Back to the start, then build up again.
    for (const el of nums) el.textContent = fmt(Number(el.dataset.from ?? 0));
    for (const b of bars) b.style.setProperty("--p", "0%");
    for (const li of items) li.classList.remove("is-in");
    clip?.setAttribute("width", "0");
    panel.classList.remove("is-entering");
    void panel.offsetWidth;
    panel.classList.add("is-entering");

    const t0 = performance.now() + 350;
    const frame = (t: number) => {
      if (my !== run) return;
      const ps = Math.max(0, Math.min(1, (t - t0) / STAT_MS));
      const pc = Math.max(0, Math.min(1, (t - t0 - 200) / CHART_MS));
      const e = ease(ps);
      for (const el of nums) {
        const from = Number(el.dataset.from ?? 0);
        el.textContent = fmt(from + (Number(el.dataset.to) - from) * e);
      }
      for (const b of bars) b.style.setProperty("--p", `${Number(b.dataset.p) * e}%`);
      clip?.setAttribute("width", String(clipW * ease(pc)));
      if (ps < 1 || (clip && pc < 1)) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    items.forEach((li, k) => {
      timers.push(window.setTimeout(() => my === run && li.classList.add("is-in"), FIRST_TICK_MS + k * TICK_GAP_MS));
    });
  }

  function show(i: number) {
    if (i === active) return;
    stop();
    if (active >= 0) finalState(panels[active]!);
    active = i;
    playedFor = -1;
    stages.forEach((s, k) => {
      s.classList.toggle("is-active", k === i);
      s.classList.toggle("is-past", k < i);
    });
    markers.forEach((m, k) => (k === i ? m.setAttribute("aria-current", "step") : m.removeAttribute("aria-current")));
    panels.forEach((p, k) => p.classList.toggle("is-active", k === i));
    root.dispatchEvent(new CustomEvent("how:stage", { bubbles: true, detail: { index: i, name: stages[i]!.dataset.stageName } }));
    const panel = panels[i]!;
    if (visible && !isCalm()) {
      playedFor = i;
      play(panel);
    } else finalState(panel);
  }

  /** The stage whose top has passed the middle of the screen. */
  function inView() {
    const line = innerHeight * 0.55;
    let i = 0;
    stages.forEach((s, k) => {
      if (s.getBoundingClientRect().top <= line) i = k;
    });
    return i;
  }

  function update() {
    if (WIDE.matches && performance.now() >= lockUntil) show(inView());
    if (visible && playedFor !== active && !isCalm()) {
      playedFor = active;
      play(panels[active]!);
    }
  }

  let queued = false;
  const onScroll = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      update();
    });
  };

  new IntersectionObserver(
    ([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (visible) update();
    },
    { threshold: 0.4 },
  ).observe(screen);
  addEventListener("scroll", onScroll, { passive: true });
  WIDE.addEventListener("change", update);
  document.addEventListener("town:motion", () => {
    if (isCalm() && active >= 0) {
      stop();
      finalState(panels[active]!);
    }
  });

  for (const m of markers) {
    m.addEventListener("click", (e) => {
      const k = Number(m.dataset.howMarker);
      e.preventDefault();
      if (!WIDE.matches) {
        // Stacked layout: the markers switch the panel in place.
        show(k);
        return;
      }
      lockUntil = performance.now() + 1500;
      show(k);
      const top = stages[k]!.getBoundingClientRect().top + scrollY - innerHeight * 0.3;
      scrollTo({ top, behavior: isCalm() ? "auto" : "smooth" });
      addEventListener("scrollend", () => (lockUntil = 0), { once: true });
    });
  }

  for (const chart of root.querySelectorAll<HTMLElement>("[data-how-chart]")) wireChart(chart);

  // Phones and the stacked layout start on the last stage (the final state).
  show(WIDE.matches ? inView() : stages.length - 1);
}

/** Hover card on the area chart: pointer, or focus and the arrow keys. */
function wireChart(box: HTMLElement) {
  const svg = box.querySelector("svg");
  const card = box.querySelector<HTMLElement>("[data-how-card]");
  const guide = box.querySelector<SVGLineElement>("[data-how-guide]");
  const dot = box.querySelector<SVGCircleElement>("[data-how-dot]");
  if (!svg || !card || !guide || !dot) return;
  const pts = (box.dataset.points ?? "").split(";").map((p) => p.split(",").map(Number) as [number, number]);
  const series = (box.dataset.series ?? "").split(",").map(Number);
  const [vw, vh] = (box.dataset.vb ?? "1,1").split(",").map(Number) as [number, number];
  const k = card.querySelector<HTMLElement>("[data-how-card-k]");
  const v = card.querySelector<HTMLElement>("[data-how-card-v]");
  let cur = pts.length - 1;

  const show = (i: number) => {
    cur = Math.max(0, Math.min(pts.length - 1, i));
    const [x, y] = pts[cur]!;
    guide.setAttribute("x1", String(x));
    guide.setAttribute("x2", String(x));
    dot.setAttribute("cx", String(x));
    dot.setAttribute("cy", String(y));
    box.classList.add("is-hover");
    if (k) k.textContent = `${card.dataset.week} ${cur + 1}`;
    if (v) v.textContent = `${series[cur]} ${card.dataset.unit}`;
    card.hidden = false;
    const r = svg.getBoundingClientRect();
    const left = Math.max(18, Math.min(82, (x / vw) * 100));
    card.style.left = `${left}%`;
    card.style.top = `${(y / vh) * r.height}px`;
  };
  const hide = () => {
    card.hidden = true;
    box.classList.remove("is-hover");
  };
  box.addEventListener("pointermove", (e) => {
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * vw;
    let best = 0;
    pts.forEach(([x], i) => {
      if (Math.abs(x - sx) < Math.abs(pts[best]![0] - sx)) best = i;
    });
    show(best);
  });
  box.addEventListener("pointerleave", hide);
  box.addEventListener("focus", () => show(cur));
  box.addEventListener("blur", hide);
  box.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (step) {
      e.preventDefault();
      show(cur + step);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      show(e.key === "Home" ? 0 : pts.length - 1);
    } else if (e.key === "Escape") hide();
  });
}
