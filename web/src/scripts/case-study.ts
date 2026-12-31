// The case study's interactions (pages/work/ledger-locker.astro).
// Everything on the page reads without this script; it only adds behaviour:
// question toggles, count-up numbers, the decisions to try, flip cards, the
// machine, the cost filters and the cost curve. All text comes from the page
// itself (data attributes or existing markup), so nothing is duplicated here.

import { initMachine } from "./case-machine.ts";
import { MOTION_KEY } from "./town/motion.ts";
import { costIndex, fixedShare, showIndex } from "../lib/cost-curve.ts";

// Calm when the visitor asks for reduced motion or pressed Pause motion this visit.
const paused = (() => {
  try {
    return sessionStorage.getItem(MOTION_KEY) === "paused";
  } catch {
    return false;
  }
})();
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches || paused;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];

/* ---------- 02 Questions: each one opens to say why it matters ---------- */
for (const btn of $$<HTMLButtonElement>("[data-cs-questions] .cs-q-btn")) {
  const why = document.getElementById(btn.getAttribute("aria-controls")!)!;
  const set = (open: boolean) => {
    btn.setAttribute("aria-expanded", String(open));
    btn.closest(".cs-q")!.classList.toggle("is-open", open);
    why.hidden = !open;
  };
  set(false);
  btn.addEventListener("click", () => set(btn.getAttribute("aria-expanded") !== "true"));
}
document.querySelector("[data-cs-questions]")?.classList.add("is-live");

/* ---------- 03 Numbers count up once, as they come into view ---------- */
const counters = $$("[data-count]");
if (!reduced && "IntersectionObserver" in window && counters.length) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        const el = e.target as HTMLElement;
        const end = Number(el.dataset.count);
        const t0 = performance.now();
        const dur = 900 + end * 8;
        const tick = (now: number) => {
          const t = Math.min(1, (now - t0) / dur);
          el.textContent = String(Math.round(end * (1 - Math.pow(1 - t, 3))));
          if (t < 1) requestAnimationFrame(tick);
        };
        el.textContent = "0";
        requestAnimationFrame(tick);
      }
    },
    { threshold: 0.6 },
  );
  for (const c of counters) {
    // Keep the width steady while counting, so nothing shifts.
    c.style.minWidth = `${c.getBoundingClientRect().width}px`;
    io.observe(c);
  }
}

/* ---------- 04 Decisions: pick an option, see where it works, then our choice ---------- */
for (const dec of $$("[data-dec]")) {
  const panel = dec.querySelector<HTMLElement>("[data-dec-panel]")!;
  const choice = dec.querySelector<HTMLDetailsElement>("[data-dec-choice]")!;
  const prompt = dec.querySelector<HTMLElement>("[data-dec-prompt]")!;
  const opts = $$("[data-opt]", dec);
  dec.classList.add("is-live");
  prompt.hidden = false;
  choice.hidden = true;
  let timer = 0;

  const pick = (opt: HTMLElement) => {
    for (const o of opts) {
      const on = o === opt;
      o.classList.toggle("is-picked", on);
      o.querySelector("button")!.setAttribute("aria-pressed", String(on));
    }
    const detail = opt.querySelector(".cs-opt-detail")!;
    const name = opt.querySelector(".cs-opt-name")!.textContent ?? "";
    panel.innerHTML = "";
    const title = document.createElement("p");
    title.className = "cs-dec-panel-name";
    title.textContent = name;
    const dl = detail.cloneNode(true) as HTMLElement;
    panel.append(title, dl);
    panel.hidden = false;
    prompt.hidden = true;
    // Where it works first, then the trade-off.
    const trade = dl.querySelector<HTMLElement>(".cs-trade")!;
    clearTimeout(timer);
    if (!reduced) {
      dl.querySelector(".cs-where")!.classList.add("is-in");
      trade.classList.add("is-wait");
      timer = window.setTimeout(() => trade.classList.replace("is-wait", "is-in"), 450);
    }
    choice.hidden = false;
  };
  for (const o of opts) o.querySelector("button")!.addEventListener("click", () => pick(o));

  // Opening "See what we chose" marks our choice among the options.
  choice.addEventListener("toggle", () => {
    for (const o of opts) {
      const ours = o.dataset.opt === dec.dataset.choice && choice.open;
      o.classList.toggle("is-ours", ours);
      o.querySelector<HTMLElement>("[data-mark]")!.hidden = !ours;
    }
  });
}

/* ---------- 04 Flip cards ---------- */
for (const card of $$("[data-flip]")) {
  const front = card.querySelector<HTMLElement>('[data-face="front"]')!;
  const back = card.querySelector<HTMLElement>('[data-face="back"]')!;
  const openBtn = front.querySelector<HTMLButtonElement>(".cs-flip-btn")!;
  const backBtn = back.querySelector<HTMLButtonElement>(".cs-flip-btn")!;
  openBtn.hidden = false;
  backBtn.hidden = false;
  card.classList.add("is-live");
  const set = (flipped: boolean, focus: boolean) => {
    card.classList.toggle("is-flipped", flipped);
    openBtn.setAttribute("aria-expanded", String(flipped));
    front.inert = flipped;
    back.inert = !flipped;
    if (focus) (flipped ? backBtn : openBtn).focus({ preventScroll: true });
  };
  set(false, false);
  openBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    set(true, true);
  });
  backBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    set(false, true);
  });
  // A click or tap anywhere on the card flips it too.
  card.addEventListener("click", (e) => {
    if ((e.target as Element).closest("a, button")) return;
    set(!card.classList.contains("is-flipped"), false);
  });
}

/* ---------- 05 The machine ---------- */
const machine = document.querySelector<HTMLElement>("[data-machine]");
if (machine) initMachine(machine, reduced);

/* ---------- 06 Cost map filters ---------- */
const costmap = document.querySelector<HTMLElement>("[data-costmap]");
if (costmap) {
  const bar = costmap.querySelector<HTMLElement>("[data-cost-filters]")!;
  const buttons = $$<HTMLButtonElement>("[data-filter]", bar);
  const items = $$(".cs-cost", costmap);
  bar.hidden = false;
  const apply = (f: string) => {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.filter === f));
    for (const it of items) {
      const match = f === "all" || (f === "forgotten" ? it.dataset.forgotten === "true" : it.dataset.type === f);
      it.classList.toggle("is-dim", !match);
      it.classList.toggle("is-match", f !== "all" && match);
    }
    costmap.dataset.filter = f;
  };
  for (const b of buttons) b.addEventListener("click", () => apply(b.dataset.filter!));
}

/* ---------- 06 Cost curve ---------- */
const curve = document.querySelector<HTMLElement>("[data-curve]");
if (curve) {
  const model = {
    fixedUnits: Number(curve.dataset.fixed),
    usageUnitsPerBusiness: Number(curve.dataset.usage),
    normalizeAtBusinesses: Number(curve.dataset.norm),
  };
  const stops = curve.dataset.stops!.split(",").map(Number);
  const outOf = curve.dataset.outOf!;
  const businesses = curve.dataset.businesses!;
  const input = curve.querySelector<HTMLInputElement>('input[type="range"]')!;
  const nOut = curve.querySelector<HTMLOutputElement>("[data-curve-n]")!;
  const big = curve.querySelector<HTMLElement>("[data-curve-index]")!;
  const guide = curve.querySelector<SVGLineElement>("[data-curve-guide]")!;
  const flag = curve.querySelector<SVGGElement>("[data-curve-flag]")!;
  const flagText = curve.querySelector<SVGTextElement>("[data-curve-flag-text]")!;
  const pts = $$<SVGCircleElement>("[data-pt]", curve);
  const splitBar = curve.querySelector<HTMLElement>("[data-split-fixed]")!;
  const splitFixed = curve.querySelector<HTMLElement>("[data-split-fixed-n]")!;
  const splitUsage = curve.querySelector<HTMLElement>("[data-split-usage-n]")!;
  curve.querySelector<HTMLElement>("[data-curve-ctrl]")!.hidden = false;
  curve.querySelector<HTMLElement>("[data-curve-readout]")!.hidden = false;
  curve.classList.add("is-live");

  const fmt = (n: number) => n.toLocaleString("en-GB");
  const update = () => {
    const i = Number(input.value);
    const n = stops[i]!;
    const v = showIndex(costIndex(model, n));
    const share = Math.round(fixedShare(model, n) * 100);
    nOut.textContent = fmt(n);
    big.textContent = v;
    input.setAttribute("aria-valuetext", `${fmt(n)} ${businesses}, ${v} ${outOf}`);
    input.style.setProperty("--fill", `${(i / (stops.length - 1)) * 100}%`);
    pts.forEach((p, k) => p.classList.toggle("is-on", k === i));
    const pt = pts[i]!;
    const x = Number(pt.getAttribute("cx"));
    const y = Number(pt.getAttribute("cy"));
    guide.setAttribute("x1", String(x));
    guide.setAttribute("x2", String(x));
    // Keep the flag inside the chart near the right edge.
    flag.setAttribute("transform", `translate(${i > stops.length - 3 ? x - 124 : x} ${y})`);
    flagText.textContent = `${v} ${outOf}`;
    splitBar.style.setProperty("--w", `${share}%`);
    splitFixed.textContent = `${share}%`;
    splitUsage.textContent = `${100 - share}%`;
  };
  input.addEventListener("input", update);
  // Clicking a point on the chart moves the slider there.
  pts.forEach((p, k) =>
    p.addEventListener("click", () => {
      input.value = String(k);
      update();
    }),
  );
  update();
}

export {};
