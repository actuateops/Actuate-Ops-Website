// Home page only: as the visitor scrolls, mark the building of the section in
// view on the mini-map (marker + "You are here"), the phone bottom bar and the
// breadcrumb ("Town › How-we-work road › Pilot"). Sections are wrapped in
// [data-place] (components/town/home/Place.astro), which carries the name,
// link and the marker's spot on the mini-map (computed at build time).
// Hovering or focusing a service card marks its building too.
// Without JS the frame simply says "Town square", which is still true.

export function initHomePlaces() {
  const places = [...document.querySelectorAll<HTMLElement>("[data-place]")];
  if (!places.length) return;
  const mmName = document.querySelector<HTMLElement>(".minimap .mm-here strong");
  const bbName = document.querySelector<HTMLElement>(".bottombar .bb-here strong");
  const marker = document.querySelector<SVGGElement>(".minimap .here");
  const mblds = [...document.querySelectorAll<SVGElement>(".minimap .mbld")];
  const bbLinks = [...document.querySelectorAll<HTMLAnchorElement>(".bottombar .bb-list a")];
  const crumbs = document.querySelector<HTMLOListElement>(".crumb ol");
  const home = {
    name: mmName?.textContent ?? "",
    xy: marker?.getAttribute("transform") ?? "",
    homeLink: bbLinks.find((a) => a.getAttribute("aria-current") === "page"),
  };
  const stages = [...document.querySelectorAll<HTMLElement>("[data-how-stage]")];
  let override: HTMLElement | null = null;
  let shown = "";

  function find(): HTMLElement | null {
    if (override) return override;
    const line = innerHeight * 0.4;
    let found: HTMLElement | null = null;
    let foundTop = 0;
    for (const p of places) {
      const r = p.getBoundingClientRect();
      if (r.top > line || r.bottom <= line) continue;
      // Cards on the same row: keep the first one in the row.
      if (found && !found.contains(p) && Math.abs(r.top - foundTop) < 4) continue;
      found = p;
      foundTop = r.top;
    }
    return found;
  }

  function stageName(place: HTMLElement | null) {
    if (!place || place.dataset.place !== "how") return "";
    const line = innerHeight * 0.55;
    let name = "";
    for (const s of stages) if (s.getBoundingClientRect().top <= line) name = s.dataset.stageName ?? "";
    return name;
  }

  function crumb(label: string, last: boolean) {
    const li = document.createElement("li");
    li.dataset.liveCrumb = "";
    const span = document.createElement("span");
    span.textContent = label;
    if (last) span.setAttribute("aria-current", "location");
    li.append(span);
    return li;
  }

  function render() {
    const place = find();
    const stage = stageName(place);
    const id = place?.dataset.place ?? "home";
    const key = `${id}|${stage}`;
    if (key === shown) return;
    shown = key;
    const name = place?.dataset.placeName ?? home.name;
    if (mmName) mmName.textContent = name;
    if (bbName) bbName.textContent = stage ? `${name} › ${stage}` : name;
    if (marker) marker.setAttribute("transform", place ? `translate(${place.dataset.placeXy})` : home.xy);
    for (const b of mblds) b.classList.toggle("is-here", b.dataset.stop === id);
    // aria-current="page" stays on the home link (it is the page you are on);
    // the place in view is highlighted with data-active instead.
    const bar = bbLinks[0]?.closest<HTMLElement>("[data-bottombar]");
    bar?.toggleAttribute("data-spy", !!place);
    for (const a of bbLinks) a.toggleAttribute("data-active", !!place && a.getAttribute("href") === place.dataset.placeHref);
    if (crumbs) {
      for (const li of crumbs.querySelectorAll("[data-live-crumb]")) li.remove();
      if (place) {
        crumbs.append(crumb(name, !stage));
        if (stage) crumbs.append(crumb(stage, true));
      }
    }
    const near = bbLinks.find((a) => a.hasAttribute("data-active")) ?? home.homeLink;
    if (near && bar && bar.scrollWidth > bar.clientWidth) {
      bar.scrollTo({ left: near.offsetLeft - bar.clientWidth / 2 + near.clientWidth / 2 });
    }
  }

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      render();
    });
  };
  addEventListener("scroll", schedule, { passive: true });
  addEventListener("resize", () => {
    shown = "";
    schedule();
  });

  // Pointing at or focusing a service card marks its building.
  for (const card of document.querySelectorAll<HTMLElement>("li[data-place]")) {
    const on = () => {
      override = card;
      schedule();
    };
    const off = () => {
      if (override === card) override = null;
      schedule();
    };
    card.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && on());
    card.addEventListener("pointerleave", off);
    card.addEventListener("focusin", on);
    card.addEventListener("focusout", off);
  }
  render();
}
