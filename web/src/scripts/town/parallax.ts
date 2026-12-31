// Paper-layer parallax in the hero: every element with data-depth moves with
// the pointer (ground least, tall buildings most), the soft shadows shift the
// other way, and the board sways gently when nobody points. Desktop only;
// off with reduced motion, Pause motion, or when the hero is out of view.
import { isCalm } from "./motion.ts";

const PX = 34; // px of travel for depth 1 at the edge of the hero (mockup: 20)
// Base offsets of the shadow filters (src/lib/town/town.ts SHADOWS)
const SHADOWS: Record<string, { dx: number; dy: number; k: number }> = {
  "tw-ground": { dx: 4, dy: 18, k: 1.6 },
  "tw-plate": { dx: 2.5, dy: 4, k: 0.8 },
  "tw-body": { dx: 6, dy: 9, k: 1.2 },
  "tw-body-hi": { dx: 12, dy: 20, k: 1.6 },
  "tw-tree": { dx: 3, dy: 4, k: 0.9 },
};

export function initParallax() {
  const hero = document.querySelector<HTMLElement>("[data-hero]");
  if (!hero) return;
  const layers = [...hero.querySelectorAll<SVGGraphicsElement>("[data-depth]")].map((node) => ({ node, depth: Number(node.dataset.depth) || 0 }));
  const offs = Object.entries(SHADOWS)
    .map(([id, b]) => [document.getElementById(`${id}-off`), b] as const)
    .filter((x): x is [HTMLElement, { dx: number; dy: number; k: number }] => !!x[0]);
  if (!layers.length) return;
  let tx = 0, ty = 0, ex = 0, ey = 0, active = false, visible = true, raf = 0, last = 0, key = "";
  const apply = () => {
    const k = `${ex.toFixed(3)},${ey.toFixed(3)}`;
    if (k === key) return;
    key = k;
    for (const L of layers) L.node.setAttribute("transform", `translate(${(ex * PX * L.depth).toFixed(2)} ${(ey * PX * 0.6 * L.depth).toFixed(2)})`);
    for (const [n, b] of offs) {
      n.setAttribute("dx", (b.dx - ex * 4 * b.k).toFixed(2));
      n.setAttribute("dy", (b.dy - ey * 3 * b.k).toFixed(2));
    }
  };
  const frame = (t: number) => {
    raf = 0;
    if (!visible || isCalm()) return rest();
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016;
    last = t;
    const gx = active ? tx : Math.sin(t / 2900) * 0.38;
    const gy = active ? ty : Math.cos(t / 3700) * 0.26;
    const k = 1 - Math.exp(-dt * 4.2);
    ex += (gx - ex) * k;
    ey += (gy - ey) * k;
    apply();
    raf = requestAnimationFrame(frame);
  };
  const start = () => {
    if (!raf && visible && !isCalm()) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };
  // Calm: every sheet back at rest
  const rest = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    ex = 0;
    ey = 0;
    apply();
  };
  hero.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = hero.getBoundingClientRect();
    tx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
    ty = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
    active = true;
    start();
  }, { passive: true });
  hero.addEventListener("pointerleave", () => {
    active = false;
  });
  new IntersectionObserver((en) => {
    visible = en[0]!.isIntersecting;
    if (visible) start();
  }).observe(hero);
  document.addEventListener("town:motion", () => (isCalm() ? rest() : start()));
  start();
}
