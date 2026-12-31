// The hover/focus tip on buildings in the town and the mini-map: a paper tag
// with "Stop 01", the name, one line and "Open ↗". Reads data-name,
// data-line and data-num from links marked [data-tip]. Touch taps open the
// link directly (no tip). The tip is aria-hidden: each link already has its
// accessible name.
export function initTips() {
  const tip = document.querySelector<HTMLElement>("[data-town-tip]");
  if (!tip) return;
  let shownFor: Element | null = null;
  const hide = () => {
    tip.classList.remove("is-shown");
    shownFor?.classList.remove("is-tip");
    shownFor = null;
  };
  const show = (el: SVGAElement | HTMLElement) => {
    const { name = "", line = "", num = "" } = el.dataset;
    tip.replaceChildren();
    const add = (tag: string, cls: string, text: string) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      n.textContent = text;
      tip.append(n);
    };
    if (num) add("span", "tip-num", num);
    add("strong", "", name);
    if (line) add("span", "tip-line", line);
    add("span", "pill", "Open ↗");
    const r = el.getBoundingClientRect();
    const mini = el.classList.contains("mbld");
    tip.classList.toggle("is-left", mini);
    let x = r.left + r.width / 2;
    let y = r.top + Math.min(40, r.height * 0.2);
    if (mini) {
      const map = el.closest(".minimap")?.getBoundingClientRect();
      x = (map?.left ?? r.left) - 12;
      y = r.top + r.height / 2;
    }
    // keep the tag on screen
    x = Math.max(150, Math.min(innerWidth - 150, x));
    y = Math.max(mini ? 60 : 150, y);
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
    shownFor?.classList.remove("is-tip");
    shownFor = el;
    el.classList.add("is-tip");
    tip.classList.add("is-shown");
  };
  for (const el of document.querySelectorAll<SVGAElement>("a[data-tip]")) {
    el.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "touch") show(el);
    });
    el.addEventListener("pointerleave", hide);
    el.addEventListener("focus", () => {
      if (el.matches(":focus-visible")) show(el);
    });
    el.addEventListener("blur", hide);
    el.addEventListener("click", hide);
  }
  addEventListener("scroll", hide, { passive: true });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") hide();
  });
}
