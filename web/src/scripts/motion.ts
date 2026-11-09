// Shared motion helpers and the contract for the hero scene (hero-scene.ts).
// scripts/hero.ts mounts it with the pointer, sizes and reduced-motion flag.

export interface Pointer {
  /** -1 (left/top) to 1 (right/bottom) across the hero, eased. */
  x: number;
  y: number;
  /** Position in CSS pixels inside the hero, not eased. */
  px: number;
  py: number;
  /** True while a pointer is over the hero (or a finger is down). */
  active: boolean;
  /** performance.now() of the last movement. */
  movedAt: number;
}

export interface SceneContext {
  /** The hero artwork (the element with data-art). */
  root: HTMLElement;
  /** The hero section, for sizes and pointer events. */
  hero: HTMLElement;
  pointer: Readonly<Pointer>;
  /** Draw one still frame and don't animate. */
  reduced: boolean;
}

export interface SceneHandle {
  pause(): void;
  resume(): void;
  /** 0 at the top of the page, 1 once the hero has scrolled out of view. */
  setProgress(p: number): void;
  /** Remove everything the scene added and stop all work. */
  dispose(): void;
}

export type Mount = (ctx: SceneContext) => SceneHandle;

/** A requestAnimationFrame loop that can be paused, with frame time in seconds. */
export function frameLoop(frame: (t: number, dt: number) => void) {
  let id = 0;
  let last = 0;
  let clock = 0;
  const step = (now: number) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    clock += dt;
    frame(clock, dt);
    id = requestAnimationFrame(step);
  };
  return {
    start() {
      if (id) return;
      last = 0;
      id = requestAnimationFrame(step);
    },
    stop() {
      cancelAnimationFrame(id);
      id = 0;
    },
    /** Draw once at the current clock (for still frames). */
    once(at?: number) {
      if (at !== undefined) clock = at;
      frame(clock, 0);
    },
  };
}

/** A canvas sized to its parent at the device pixel ratio (capped). */
export function fitCanvas(canvas: HTMLCanvasElement, maxDpr = 2) {
  const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w, h, dpr, cssW: rect.width, cssH: rect.height };
}

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
