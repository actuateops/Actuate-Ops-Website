// Click a building in the hero town: the camera zooms towards it, the page
// fades, then the browser follows the link. Plain link when motion is calm
// (reduced motion, paused, phone), with modifier keys, or without JS.
import { isCalm } from "./motion.ts";

export function initZoom() {
  const hero = document.querySelector<HTMLElement>("[data-hero]");
  const cam = hero?.querySelector<HTMLElement>("[data-cam]");
  const veil = hero?.querySelector<HTMLElement>("[data-veil]");
  if (!hero || !cam || !veil) return;
  let busy = false;
  const reset = () => {
    busy = false;
    cam.classList.remove("is-zooming");
    veil.classList.remove("is-on");
    document.documentElement.classList.remove("is-zooming-page");
  };
  // Coming back with the back button shows the page from the cache: undo the zoom.
  addEventListener("pageshow", reset);
  cam.addEventListener("click", (e) => {
    const a = (e.target as Element).closest<SVGAElement>("a.bld");
    if (!a || busy || isCalm() || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = a.getAttribute("href");
    if (!href) return;
    e.preventDefault();
    busy = true;
    const r = a.getBoundingClientRect();
    const c = cam.getBoundingClientRect();
    const ox = r.left + r.width / 2 - c.left;
    const oy = r.top + r.height * 0.6 - c.top;
    cam.style.transformOrigin = `${ox}px ${oy}px`;
    cam.style.setProperty("--tx", `${c.width / 2 - ox}px`);
    cam.style.setProperty("--ty", `${Math.min(c.height, innerHeight) / 2 - oy}px`);
    document.documentElement.classList.add("is-zooming-page");
    cam.classList.add("is-zooming");
    setTimeout(() => veil.classList.add("is-on"), 340);
    setTimeout(() => location.assign(href), 680);
  });
}
