// The "How it works" scroll story. On wide screens the artefacts live in a
// pinned panel and the one for the step nearest the middle of the screen is
// shown. On narrow screens each artefact is moved under its own step.
// Also runs the autonomy slider.

const root = document.querySelector<HTMLElement>("[data-process]");

if (root) {
  const steps = [...root.querySelectorAll<HTMLElement>("[data-step]")];
  const artefacts = [...root.querySelectorAll<HTMLElement>("[data-artefact]")];
  const panelFrame = root.querySelector<HTMLElement>(".story-frame")!;
  const slots = [...root.querySelectorAll<HTMLElement>("[data-artefact-slot]")];
  const label = root.querySelector<HTMLElement>("[data-story-label]")!;
  const wide = matchMedia("(min-width: 980px)");
  let active = -1;

  const show = (i: number) => {
    if (i === active) return;
    active = i;
    steps.forEach((s, n) => s.classList.toggle("is-active", n === i));
    artefacts.forEach((a, n) => a.classList.toggle("is-active", n === i));
    label.textContent = `${String(i + 1).padStart(2, "0")} / ${String(steps.length).padStart(2, "0")}`;
  };

  // Put artefacts where the layout wants them.
  const place = () => {
    artefacts.forEach((a, i) => {
      const target = wide.matches ? panelFrame : slots[i];
      if (target && a.parentElement !== target) target.appendChild(a);
    });
    root.classList.toggle("is-pinned", wide.matches);
  };
  place();
  wide.addEventListener("change", place);

  // The step whose middle is closest to the middle of the screen wins.
  const pick = () => {
    const mid = window.innerHeight / 2;
    let best = 0;
    let bestDist = Infinity;
    steps.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      const d = Math.abs(r.top + r.height / 2 - mid);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    show(best);
  };
  let queued = false;
  const onScroll = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      pick();
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  pick();

  // Autonomy slider: shows the description for the chosen level.
  const range = root.querySelector<HTMLInputElement>("[data-autonomy]");
  if (range) {
    const levels = [...root.querySelectorAll<HTMLElement>("[data-level]")];
    const names = ["Shadow", "Assisted", "Independent, within limits"];
    const update = () => {
      const v = Number(range.value);
      levels.forEach((p) => (p.hidden = Number(p.dataset.level) !== v));
      range.setAttribute("aria-valuetext", names[v] ?? "");
      range.style.setProperty("--fill", `${(v / 2) * 100}%`);
    };
    range.addEventListener("input", update);
    update();
  }
}
