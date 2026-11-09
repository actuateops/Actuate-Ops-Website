// Fades sections in as they reach the screen. Content is visible by default;
// the hidden starting state only applies once this script has run (html.js)
// and never under reduced motion.

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const els = document.querySelectorAll<HTMLElement>("[data-reveal]");

if (!reduced && "IntersectionObserver" in window && els.length) {
  document.documentElement.classList.add("reveal-on");
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("is-in");
        io.unobserve(e.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
  );
  for (const el of els) {
    // Anything already on screen shows at once.
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight && r.bottom > 0) el.classList.add("is-in");
    else io.observe(el);
  }
}
