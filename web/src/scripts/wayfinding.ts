// "You are here" on chapter pages. The section bar under the title
// (components/shell/PageHead.astro, [data-wf]) marks the section you're
// reading, fills each link's line as you read through its section, and keeps
// the marked link in view (the bar scrolls sideways on phones). Without
// JavaScript the bar is a plain list of links.

const nav = document.querySelector<HTMLElement>("[data-wf]");
const rooms = [...document.querySelectorAll<HTMLElement>("[data-room]")].filter((r) =>
  nav?.querySelector(`[data-wf-link="${r.dataset.room}"]`),
);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

if (nav && rooms.length > 1) {
  const strip = nav.querySelector<HTMLElement>("ol")!;
  const links = new Map(rooms.map((r) => [r.dataset.room!, nav.querySelector<HTMLAnchorElement>(`[data-wf-link="${r.dataset.room}"]`)!]));
  let active = "";

  const mark = (id: string) => {
    if (id === active) return;
    active = id;
    for (const [key, link] of links) {
      if (key === id) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    const link = links.get(id)!;
    const left = link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: reducedMotion.matches ? "auto" : "smooth" });
  };

  // The reading line: a little below the header and the bar.
  const line = () => nav.getBoundingClientRect().bottom + window.innerHeight * 0.22;
  let queued = false;
  const update = () => {
    queued = false;
    const y = line();
    let current = rooms[0]!.dataset.room!;
    for (const r of rooms) {
      const box = r.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (y - box.top) / Math.max(1, box.height)));
      links.get(r.dataset.room!)!.style.setProperty("--p", p.toFixed(3));
      if (box.top <= y) current = r.dataset.room!;
    }
    mark(current);
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  update();
}

export {};
