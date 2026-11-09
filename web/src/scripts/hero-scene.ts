// The hero scene: a precise, bright instrument.
// - The pixel-grid panel warms where the pointer passes (and an automatic
//   "scan" wanders when nobody is pointing).
// - A flowing wave carries work from familiar tools towards the agent card;
//   small pulses travel along it.
// - The glass cards tilt towards the pointer, and "+1 approved" chips rise.

import { smoothPath } from "../lib/curve.ts";
import { fitCanvas, frameLoop, type Mount } from "./motion.ts";

const CELL = 12; // CSS px
// [left %, top %] inside the stage: above the agent card and in the gap
// between the flowing line and the lower cards.
const SPOTS: [number, number][] = [
  [44, 4],
  [72, 2],
  [6, 52],
  [20, 62],
  [58, 6],
];
let spotIndex = 0;
const CHIPS = ["+1 approved", "+1 drafted", "+1 logged", "exception → you", "+1 approved", "rate checked"];

export const mount: Mount = ({ root, hero, pointer, reduced }) => {
  const panel = root.querySelector<HTMLElement>("[data-day-panel]")!;
  const stage = root.querySelector<HTMLElement>("[data-day-stage]")!;
  const front = root.querySelector<SVGPathElement>('[data-wave="front"]')!;
  const back = root.querySelector<SVGPathElement>('[data-wave="back"]')!;
  const pulses = [...root.querySelectorAll<SVGCircleElement>("[data-pulse]")];
  const tools = [...root.querySelectorAll<SVGGElement>("[data-tool]")].map((el) => {
    const m = /translate\(([\d.]+)/.exec(el.getAttribute("transform") ?? "");
    return { el, x: Number(m?.[1] ?? 0), base: el.getAttribute("transform") ?? "" };
  });
  const chipBox = root.querySelector<HTMLElement>("[data-day-chips]")!;

  // ---------- pixel grid ----------
  const canvas = document.createElement("canvas");
  canvas.className = "day-grid";
  panel.appendChild(canvas);
  const ctx = canvas.getContext("2d", { alpha: true })!;
  let cols = 0;
  let rows = 0;
  let heat = new Float32Array(0);
  let tone = new Float32Array(0);
  let base: HTMLCanvasElement | null = null;
  let panelLeft = 0;
  let panelTop = 0;
  let dpr = 1;

  const build = () => {
    const fit = fitCanvas(canvas, 2);
    dpr = fit.dpr;
    const pr = panel.getBoundingClientRect();
    const hr = hero.getBoundingClientRect();
    panelLeft = pr.left - hr.left;
    panelTop = pr.top - hr.top;
    cols = Math.ceil(fit.cssW / CELL);
    rows = Math.ceil(fit.cssH / CELL);
    heat = new Float32Array(cols * rows);
    tone = new Float32Array(cols * rows);
    for (let i = 0; i < tone.length; i++) {
      // Stable pseudo-random texture (no Math.random so resizes look the same).
      const s = Math.sin(i * 12.9898 + (i % cols) * 78.233) * 43758.5453;
      tone[i] = s - Math.floor(s);
    }
    base = document.createElement("canvas");
    base.width = fit.w;
    base.height = fit.h;
    const b = base.getContext("2d")!;
    b.scale(dpr, dpr);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = tone[r * cols + c]!;
        const g = Math.round(236 + v * 10);
        b.fillStyle = `rgb(${g},${g},${g - 2})`;
        b.fillRect(c * CELL + 0.5, r * CELL + 0.5, CELL - 1, CELL - 1);
      }
    }
  };

  const warm = (x: number, y: number, radius: number, amount: number) => {
    const c0 = Math.max(0, Math.floor((x - radius) / CELL));
    const c1 = Math.min(cols - 1, Math.ceil((x + radius) / CELL));
    const r0 = Math.max(0, Math.floor((y - radius) / CELL));
    const r1 = Math.min(rows - 1, Math.ceil((y + radius) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const dx = c * CELL + CELL / 2 - x;
        const dy = r * CELL + CELL / 2 - y;
        const d = Math.sqrt(dx * dx + dy * dy) / radius;
        if (d < 1) {
          const i = r * cols + c;
          // Dithered edge: only some cells at the rim light up, like pixels.
          const k = (1 - d) * (1 - d) * amount * (0.55 + tone[i]! * 0.9);
          heat[i] = Math.min(1, heat[i]! + k);
        }
      }
    }
  };

  const drawGrid = (t: number, dt: number) => {
    if (!base) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (dt) {
      const idle = !pointer.active || performance.now() - pointer.movedAt > 2500;
      if (!idle) warm(pointer.px - panelLeft, pointer.py - panelTop, 110, dt * 7);
      else {
        // The automatic scan wanders in a slow figure of eight.
        const w = cols * CELL;
        const h = rows * CELL;
        warm(w * (0.55 + 0.32 * Math.sin(t * 0.21)), h * (0.5 + 0.3 * Math.sin(t * 0.42 + 1)), 90, dt * 4);
      }
      // A few cells blink on their own, like activity elsewhere.
      if (Math.random() < dt * 9) {
        const i = Math.floor(Math.random() * heat.length);
        heat[i] = Math.max(heat[i]!, 0.55);
      }
      const decay = Math.exp(-dt * 1.6);
      for (let i = 0; i < heat.length; i++) heat[i] = heat[i]! * decay;
    }

    for (let i = 0; i < heat.length; i++) {
      const h = heat[i]!;
      if (h < 0.03) continue;
      const c = i % cols;
      const r = (i / cols) | 0;
      // From warm grey through peach to the Day orange.
      const a = Math.min(1, h * 1.2);
      ctx.fillStyle = h > 0.6 ? `rgba(255,91,31,${(a * 0.9).toFixed(3)})` : `rgba(255,154,106,${(a * 0.75).toFixed(3)})`;
      ctx.fillRect(c * CELL + 0.5, r * CELL + 0.5, CELL - 1, CELL - 1);
    }
  };

  // ---------- wave ----------
  const waveY = (x: number, t: number, amp: number, phase: number, len: number) =>
    130 + Math.sin((x / len) * Math.PI * 2 + t * 1.1 + phase) * amp * (0.55 + 0.45 * Math.sin(x / 210 + t * 0.4));

  const drawWave = (t: number) => {
    const amp = 38 + pointer.y * -14 + (pointer.active ? 6 : 0);
    const pts = (phase: number, len: number, a: number) => {
      const out: [number, number][] = [];
      for (let x = -10; x <= 650; x += 40) out.push([x, waveY(x, t, a, phase, len)]);
      return out;
    };
    front.setAttribute("d", smoothPath(pts(0, 420, amp)));
    back.setAttribute("d", smoothPath(pts(2.4, 520, amp * 0.7)));
    for (const tool of tools) {
      const y = waveY(tool.x, t, amp, 0, 420);
      tool.el.setAttribute("transform", `translate(${tool.x} ${y.toFixed(1)})`);
    }
    pulses.forEach((p, i) => {
      const x = ((t * 90 + i * 220) % 700) - 20;
      p.setAttribute("cx", x.toFixed(1));
      p.setAttribute("cy", waveY(x, t, amp, 0, 420).toFixed(1));
      p.style.opacity = String(Math.min(1, Math.max(0, Math.min(x + 20, 640 - x) / 60)));
    });
  };

  // ---------- chips ----------
  // A few chips, slowly, then they stop: enough to show the idea without
  // pulling attention from the headline.
  let chipTimer: ReturnType<typeof setInterval> | undefined;
  let chipsShown = 0;
  const MAX_CHIPS = 6;
  const spawnChip = () => {
    if (chipsShown >= MAX_CHIPS) {
      clearInterval(chipTimer);
      return;
    }
    chipsShown++;
    const el = document.createElement("span");
    el.className = "day-chip day-chip-live";
    el.textContent = CHIPS[Math.floor(Math.random() * CHIPS.length)]!;
    // Open spaces around the cards, so a chip never sits on top of card text.
    const spot = SPOTS[spotIndex++ % SPOTS.length]!;
    el.style.setProperty("--x", `${(spot[0] + Math.random() * 6).toFixed(1)}%`);
    el.style.setProperty("--y", `${(spot[1] + Math.random() * 4).toFixed(1)}%`);
    el.addEventListener("animationend", () => el.remove());
    chipBox.appendChild(el);
  };

  // ---------- frame ----------
  const loop = frameLoop((t, dt) => {
    drawGrid(t, dt);
    drawWave(t);
    stage.style.setProperty("--px", pointer.x.toFixed(3));
    stage.style.setProperty("--py", pointer.y.toFixed(3));
  });

  const ro = new ResizeObserver(() => {
    build();
    loop.once();
  });
  ro.observe(panel);
  build();

  const start = () => {
    if (reduced) return loop.once(2);
    loop.start();
    if (!chipTimer) {
      chipBox.classList.add("is-live");
      chipTimer = setInterval(spawnChip, 4500);
      spawnChip();
    }
  };
  const stop = () => {
    loop.stop();
    clearInterval(chipTimer);
    chipTimer = undefined;
  };
  start();

  return {
    pause: stop,
    resume: start,
    setProgress(p) {
      stage.style.setProperty("--scroll", p.toFixed(3));
    },
    dispose() {
      stop();
      ro.disconnect();
      canvas.remove();
      chipBox.classList.remove("is-live");
      for (const el of chipBox.querySelectorAll(".day-chip-live")) el.remove();
      for (const tool of tools) tool.el.setAttribute("transform", tool.base);
      for (const p of ["--px", "--py", "--scroll"]) stage.style.removeProperty(p);
    },
  };
};
