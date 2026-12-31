// "Pause motion" (WCAG 2.2.2), remembered for the visit in sessionStorage.
// Paused pages get html[data-motion="paused"]: CSS stops every animation and
// the scripts stop moving things. The hero's checkbox ([data-motion-toggle])
// works without JS too (CSS :has), this adds the memory across pages.
export const MOTION_KEY = "actuateops-motion";
const reducedQuery = matchMedia("(prefers-reduced-motion: reduce)");
const smallQuery = matchMedia("(max-width: 760px)");

const stored = () => {
  try {
    return sessionStorage.getItem(MOTION_KEY) === "paused";
  } catch {
    return false;
  }
};
export const isPaused = () => document.documentElement.dataset.motion === "paused";
export const isReduced = () => reducedQuery.matches;
export const isSmall = () => smallQuery.matches;
/** True when nothing should move on its own: reduced motion, paused, or a phone. */
export const isCalm = () => isReduced() || isPaused() || isSmall();

function apply(paused: boolean) {
  const root = document.documentElement;
  if (paused) root.dataset.motion = "paused";
  else delete root.dataset.motion;
  for (const box of document.querySelectorAll<HTMLInputElement>("[data-motion-toggle]")) box.checked = paused;
  document.dispatchEvent(new CustomEvent("town:motion", { detail: { paused } }));
}

export function initMotion() {
  apply(stored());
  for (const box of document.querySelectorAll<HTMLInputElement>("[data-motion-toggle]")) {
    box.addEventListener("change", () => {
      try {
        if (box.checked) sessionStorage.setItem(MOTION_KEY, "paused");
        else sessionStorage.removeItem(MOTION_KEY);
      } catch {
        /* private mode: still pauses this page */
      }
      apply(box.checked);
    });
  }
  const changed = () => document.dispatchEvent(new CustomEvent("town:motion", { detail: { paused: isPaused() } }));
  reducedQuery.addEventListener("change", changed);
  smallQuery.addEventListener("change", changed);
}
