// "You are here" for the prototype shells.
//
// The section bar (components/shell/PageHead.astro, [data-wf]) works one of
// two ways:
//   scroll (prototype C): its links scroll to each section; the section
//     you're reading is marked, and each link's line fills as you read
//     through its section.
//   tabs (prototype D): each section is a screen of its own. The bar and the
//     "Next" buttons switch between them, the address keeps the section
//     (#ways), and links from elsewhere open the right one.
// Without JavaScript every section shows and the bar is a list of links.

const nav = document.querySelector<HTMLElement>("[data-wf]");
const rooms = [...document.querySelectorAll<HTMLElement>("[data-room]")];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

if (nav && rooms.length > 1) {
  const strip = nav.querySelector<HTMLElement>("ol")!;
  const links = new Map(
    rooms.map((r) => [r.dataset.room!, nav.querySelector<HTMLAnchorElement>(`[data-wf-link="${r.dataset.room}"]`)] as const),
  );
  let active = "";

  // Keep the marked link in view inside the bar (it scrolls sideways on phones).
  const reveal = (link: HTMLElement) => {
    const left = link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: reducedMotion.matches ? "auto" : "smooth" });
  };

  const mark = (id: string) => {
    if (id === active) return;
    active = id;
    for (const [key, link] of links) {
      if (!link) continue;
      if (key === id) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    const link = links.get(id);
    if (link) reveal(link);
  };

  if (nav.dataset.wf === "tabs") {
    document.documentElement.classList.add("wf-tabs");
    const roomOf = (id: string) => {
      const el = id ? document.getElementById(id) : null;
      return (el?.closest<HTMLElement>("[data-room]") ?? rooms.find((r) => r.dataset.room === id)) || null;
    };
    // Where the screen starts: just under the bar, so a switch never leaves you mid-page.
    const toTop = () => {
      const top = nav.getBoundingClientRect().top + window.scrollY - 12;
      if (window.scrollY > top) window.scrollTo({ top, behavior: "auto" });
    };
    const show = (room: HTMLElement, target: HTMLElement | null, animate: boolean) => {
      const swap = () => {
        for (const r of rooms) r.hidden = r !== room;
        mark(room.dataset.room!);
        // Sections that measure themselves (the pinned story) need to know they're visible.
        window.dispatchEvent(new Event("resize"));
      };
      // A link to something inside a section lands on it; otherwise the screen starts at the top.
      const land = () => {
        const deep = target && room.contains(target) && target !== room.firstElementChild;
        if (deep) target.scrollIntoView({ block: "start" });
        else toTop();
      };
      if (animate && !reducedMotion.matches && "startViewTransition" in document) {
        document.startViewTransition(swap).updateCallbackDone.then(land, land);
      } else {
        swap();
        land();
      }
    };

    const first = roomOf(location.hash.slice(1)) ?? rooms[0]!;
    show(first, document.getElementById(location.hash.slice(1)), false);

    document.addEventListener("click", (e) => {
      const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const id = a.getAttribute("href")!.slice(1);
      const room = roomOf(id);
      if (!room) return;
      e.preventDefault();
      history.replaceState(history.state, "", `#${id}`);
      show(room, document.getElementById(id), room.dataset.room !== active);
      // Arriving from the "Next" button at the bottom: focus the new screen's heading.
      if (a.closest(".room-next")) room.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    });
    window.addEventListener("hashchange", () => {
      const room = roomOf(location.hash.slice(1));
      if (room) show(room, document.getElementById(location.hash.slice(1)), true);
    });
    for (const r of rooms) r.querySelector("h2")?.setAttribute("tabindex", "-1");
  } else {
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
        links.get(r.dataset.room!)?.style.setProperty("--p", p.toFixed(3));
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
}

export {};
