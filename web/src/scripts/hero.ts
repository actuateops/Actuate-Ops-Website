// Hero behaviour: runs the hero scene with eased pointer values, pauses it
// when the hero is off screen, the tab is hidden or the visitor presses
// "Pause motion" (remembered for this visit), shows a still frame under
// reduced motion, and gives the main button a gentle pull towards the pointer.

import { mount } from "./hero-scene.ts";
import type { Pointer, SceneHandle } from "./motion.ts";

const hero = document.querySelector<HTMLElement>("[data-hero]");
const art = hero?.querySelector<HTMLElement>("[data-art]");
const reducedQuery = matchMedia("(prefers-reduced-motion: reduce)");

if (hero && art) {
  const pointer: Pointer = { x: 0, y: 0, px: -9999, py: -9999, active: false, movedAt: 0 };
  let target = { x: 0, y: 0 };
  let handle: SceneHandle | null = null;
  let onScreen = true;
  const PAUSE_KEY = "actuateops-motion";
  let paused = false;
  try {
    paused = sessionStorage.getItem(PAUSE_KEY) === "paused";
  } catch {
    /* private mode */
  }

  const running = () => onScreen && !paused && document.visibilityState === "visible";
  const progress = () => Math.min(1, Math.max(0, window.scrollY / (hero.offsetHeight || 1)));

  const start = () => {
    handle?.dispose();
    handle = mount({ root: art, hero, pointer, reduced: reducedQuery.matches });
    handle.setProgress(progress());
    if (!running()) handle.pause();
  };

  // Pointer values, eased so the scene moves smoothly.
  let easeId = 0;
  const ease = () => {
    pointer.x += (target.x - pointer.x) * 0.08;
    pointer.y += (target.y - pointer.y) * 0.08;
    const settled = Math.abs(target.x - pointer.x) < 0.001 && Math.abs(target.y - pointer.y) < 0.001;
    easeId = settled ? 0 : requestAnimationFrame(ease);
  };
  const move = (e: PointerEvent) => {
    const r = hero.getBoundingClientRect();
    pointer.px = e.clientX - r.left;
    pointer.py = e.clientY - r.top;
    pointer.active = true;
    pointer.movedAt = performance.now();
    target = { x: (pointer.px / r.width) * 2 - 1, y: (pointer.py / r.height) * 2 - 1 };
    if (!easeId) easeId = requestAnimationFrame(ease);
  };
  hero.addEventListener("pointermove", move, { passive: true });
  hero.addEventListener("pointerdown", move, { passive: true });
  hero.addEventListener("pointerleave", () => {
    pointer.active = false;
    target = { x: 0, y: 0 };
    if (!easeId) easeId = requestAnimationFrame(ease);
  });

  const sync = () => (running() ? handle?.resume() : handle?.pause());
  new IntersectionObserver(([entry]) => {
    onScreen = !!entry?.isIntersecting;
    sync();
  }).observe(hero);
  document.addEventListener("visibilitychange", sync);

  let scrollQueued = false;
  window.addEventListener(
    "scroll",
    () => {
      if (scrollQueued) return;
      scrollQueued = true;
      requestAnimationFrame(() => {
        scrollQueued = false;
        handle?.setProgress(progress());
      });
    },
    { passive: true },
  );

  // Pause / play control. Hidden under reduced motion, where nothing moves.
  const toggle = hero.querySelector<HTMLButtonElement>("[data-motion-toggle]");
  const label = hero.querySelector<HTMLElement>("[data-motion-label]");
  const showPaused = () => {
    hero.classList.toggle("motion-paused", paused);
    toggle?.setAttribute("aria-pressed", String(paused));
    if (label) label.textContent = paused ? "Play motion" : "Pause motion";
  };
  if (toggle) {
    toggle.hidden = reducedQuery.matches;
    toggle.addEventListener("click", () => {
      paused = !paused;
      try {
        if (paused) sessionStorage.setItem(PAUSE_KEY, "paused");
        else sessionStorage.removeItem(PAUSE_KEY);
      } catch {
        /* private mode */
      }
      showPaused();
      sync();
    });
  }
  showPaused();

  reducedQuery.addEventListener("change", () => {
    if (toggle) toggle.hidden = reducedQuery.matches;
    start();
  });
  start();

  // The main button leans gently towards the pointer.
  if (!reducedQuery.matches && matchMedia("(hover: hover)").matches) {
    for (const el of hero.querySelectorAll<HTMLElement>("[data-magnetic]")) {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
        const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
        el.style.transform = `translate(${(dx * 10).toFixed(1)}px, ${(dy * 8).toFixed(1)}px)`;
      });
      el.addEventListener("pointerleave", () => (el.style.transform = ""));
    }
  }
}
