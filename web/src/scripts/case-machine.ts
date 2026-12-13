// The case study's machine (components/case/Plan.astro). Explore mode: a
// click on a part or a section label zooms the drawing to it, lights its
// pipes and shows its description in the panel. Bill mode: a bill moves
// along the pipes, stop by stop. Pointing at a part lifts it and shows a tip.
// Everything it needs is read from the page: which zone each part sits in
// (data-zone, data-parent), the pipes (data-pipe "a-b"), and the stops
// (data-parts, data-path). Without this script the parts are links to their
// descriptions, which all show below the drawing.

export function initMachine(root: HTMLElement, reduced: boolean) {
  const q = <T extends Element = HTMLElement>(sel: string, r: ParentNode = root) => r.querySelector<T>(sel)!;
  const qa = <T extends Element = HTMLElement>(sel: string, r: ParentNode = root) => [...r.querySelectorAll<T>(sel)];

  const svgs = qa<SVGSVGElement>("[data-machine-svg]");
  const panel = q("[data-mach-panel]");
  const start = q("[data-mach-start]");
  const cards = qa(".mp-list > [data-panel]", panel);
  const stopCards = qa('[data-panel="stop"]', panel);
  const tip = q("[data-mach-tip]");
  const zoomOut = q<HTMLButtonElement>("[data-mach-zoomout]");
  const hint = q("[data-mach-hint]");
  const journey = q("[data-mach-journey]");
  const modeBtns = qa<HTMLButtonElement>("[data-mode]");
  const stopNums = qa<HTMLButtonElement>("[data-goto]");
  const stepBtns = qa<HTMLButtonElement>("[data-step]");
  const playBtn = q<HTMLButtonElement>("[data-play]");
  const canHover = matchMedia("(hover: hover)").matches;

  // The structure, from the first drawing (both draw the same parts).
  const first = svgs[0]!;
  const zoneOfPart = new Map(qa<SVGAElement>('[data-kind="part"]', first).map((a) => [a.dataset.part!, a.dataset.zone!]));
  const parentOfZone = new Map(qa<SVGAElement>('[data-kind="zone"]', first).map((a) => [a.dataset.part!, a.dataset.parent || null]));
  const pipes = qa<SVGGElement>("[data-pipe]", first).map((g) => g.dataset.pipe!);
  const ends = (p: string) => p.split("-") as [string, string];
  const isZone = (id: string) => parentOfZone.has(id);
  const chainOf = (part: string) => {
    const out: string[] = [];
    let z: string | null = zoneOfPart.get(part) ?? null;
    while (z) {
      out.push(z);
      z = parentOfZone.get(z) ?? null;
    }
    return out;
  };
  const membersOf = (zone: string) => [...zoneOfPart.keys()].filter((p) => chainOf(p).includes(zone));
  const linksOf = (part: string) => pipes.filter((p) => ends(p).includes(part)).map((p) => ends(p).find((e) => e !== part)!);
  const stops = stopCards.map((c) => ({ parts: (c.dataset.parts ?? "").split(" ").filter(Boolean), path: (c.dataset.path ?? "").split(" ").filter(Boolean) }));

  const state = { mode: "explore" as "explore" | "bill", sel: null as string | null, stop: 0, playing: false, touched: false };

  root.classList.add("is-live");
  q("[data-mach-controls]").hidden = false;
  for (const a of qa<SVGAElement>("[data-part]")) {
    a.setAttribute("role", "button");
    a.addEventListener("click", (e) => {
      e.preventDefault();
      select(a.dataset.part!, { fromDrawing: true });
    });
    a.addEventListener("keydown", (e) => {
      if (e.key === " ") {
        e.preventDefault();
        select(a.dataset.part!, { fromDrawing: true });
      }
    });
    if (canHover) {
      a.addEventListener("pointerenter", () => hover(a.dataset.part!, a));
      a.addEventListener("pointerleave", () => hover(null));
    }
    // Keyboard focus shows the tip too; a tap on a touch screen doesn't.
    a.addEventListener("focus", () => a.matches(":focus-visible") && hover(a.dataset.part!, a));
    a.addEventListener("blur", () => hover(null));
  }

  const visible = () => svgs.find((s) => s.getClientRects().length > 0) ?? first;
  let shownSvg = visible();

  /* ---------- What's lit ---------- */
  function focusSet() {
    const active = new Set<string>(), linked = new Set<string>(), lit = new Set<string>();
    let zone: string | null = null;
    if (state.mode === "bill") {
      const st = stops[state.stop]!;
      st.parts.forEach((p) => active.add(p));
      st.path.forEach((p) => lit.add(p));
    } else if (state.sel && isZone(state.sel)) {
      zone = state.sel;
      membersOf(zone).forEach((p) => active.add(p));
      pipes.forEach((p) => ends(p).some((e) => active.has(e)) && lit.add(p));
    } else if (state.sel) {
      active.add(state.sel);
      for (const p of pipes) {
        if (!ends(p).includes(state.sel)) continue;
        lit.add(p);
        linked.add(ends(p).find((e) => e !== state.sel)!);
      }
    }
    return { active, linked, lit, zone };
  }

  function apply(instantZoom = false) {
    const { active, linked, lit, zone } = focusSet();
    const any = active.size > 0;
    const chain = new Set<string>();
    if (zone) chain.add(zone);
    else if (state.mode === "explore" && state.sel) chainOf(state.sel).forEach((z) => chain.add(z));
    for (const svg of svgs) {
      for (const a of qa<SVGAElement>('[data-kind="part"]', svg)) {
        const id = a.dataset.part!;
        a.classList.toggle("is-active", active.has(id));
        a.classList.toggle("is-linked", linked.has(id));
        a.classList.toggle("is-dim", any && !active.has(id) && !linked.has(id));
        a.classList.toggle("is-hint", !state.touched && id === "phone");
        a.setAttribute("aria-pressed", String(state.mode === "explore" && state.sel === id));
      }
      for (const a of qa<SVGAElement>('[data-kind="zone"]', svg)) {
        a.classList.toggle("is-active", chain.has(a.dataset.part!));
        a.setAttribute("aria-pressed", String(state.mode === "explore" && state.sel === a.dataset.part));
      }
      for (const g of qa<SVGGElement>("[data-pipe]", svg)) {
        const on = lit.has(g.dataset.pipe!);
        g.classList.toggle("is-flow", on);
        g.classList.toggle("is-dim", any && !on);
      }
      for (const r of qa<SVGRectElement>("[data-zone-box]", svg)) r.classList.toggle("is-active", r.dataset.zoneBox === zone);
      svg.classList.toggle("is-running", any);
      svg.classList.toggle("is-idle", !any);
    }
    zoom(state.mode === "explore" ? [...active, ...linked] : [], zone, instantZoom);
  }

  /* ---------- Zoom: open up the selected part ---------- */
  const views = new Map<SVGSVGElement, number[]>();
  let zoomRaf = 0;
  function zoom(ids: string[], zone: string | null, instant: boolean) {
    const svg = visible();
    const [, , W, H] = svg.dataset.view!.split(" ").map(Number) as [number, number, number, number];
    const boxes: number[][] = ids
      .map((id) => svg.querySelector<SVGRectElement>(`[data-part="${id}"] .box`))
      .filter((r): r is SVGRectElement => !!r)
      .map((r) => ["x", "y", "width", "height"].map((k) => Number(r.getAttribute(k))));
    const zr = zone ? svg.querySelector<SVGRectElement>(`[data-zone-box="${zone}"]`) : null;
    if (zr) boxes.push(["x", "y", "width", "height"].map((k) => Number(zr.getAttribute(k))));
    let target = [0, 0, W, H];
    // Phones show the whole machine already tall and narrow; zoom only on wider layouts.
    if (boxes.length && W > H) {
      const pad = 40;
      const x0 = Math.min(...boxes.map((b) => b[0]!)) - pad, y0 = Math.min(...boxes.map((b) => b[1]!)) - pad;
      const x1 = Math.max(...boxes.map((b) => b[0]! + b[2]!)) + pad, y1 = Math.max(...boxes.map((b) => b[1]! + b[3]!)) + pad;
      let w = Math.max(x1 - x0, W * 0.74), h = (w * H) / W;
      if (y1 - y0 > h) {
        h = y1 - y0;
        w = (h * W) / H;
      }
      w = Math.min(w, W);
      h = Math.min(h, H);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      target = [Math.max(0, Math.min(W - w, cx - w / 2)), Math.max(0, Math.min(H - h, cy - h / 2)), w, h];
    }
    zoomOut.hidden = target[2]! >= W - 1;
    const from = views.get(svg) ?? [0, 0, W, H];
    const set = (v: number[]) => {
      views.set(svg, v);
      svg.setAttribute("viewBox", v.map((n) => n.toFixed(1)).join(" "));
    };
    cancelAnimationFrame(zoomRaf);
    if (reduced || instant) return set(target);
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 650);
      const e = 1 - Math.pow(1 - t, 3);
      set(from.map((f, i) => f + (target[i]! - f) * e));
      if (t < 1) zoomRaf = requestAnimationFrame(step);
    };
    zoomRaf = requestAnimationFrame(step);
  }

  /* ---------- Panel ---------- */
  let howTimers: number[] = [];
  function showPanel() {
    howTimers.forEach(clearTimeout);
    howTimers = [];
    let shown: HTMLElement | null = null;
    for (const c of cards) {
      const on = state.mode === "explore" && c.dataset.id === state.sel;
      c.hidden = !on;
      if (on) shown = c;
    }
    stopCards.forEach((c, i) => {
      const on = state.mode === "bill" && i === state.stop;
      c.closest("li")!.hidden = !on;
      if (on) shown = c;
    });
    start.hidden = !(state.mode === "explore" && !state.sel);
    if (shown) {
      const steps = qa("li", shown).filter((li) => li.parentElement!.classList.contains("mp-how"));
      if (reduced) steps.forEach((li) => li.classList.add("is-on"));
      else {
        steps.forEach((li) => li.classList.remove("is-on"));
        steps.forEach((li, i) => howTimers.push(window.setTimeout(() => li.classList.add("is-on"), 200 + i * 650)));
      }
    }
    if (state.mode === "bill") {
      stopNums.forEach((b, i) => {
        if (i === state.stop) b.setAttribute("aria-current", "step");
        else b.removeAttribute("aria-current");
        b.classList.toggle("is-done", i < state.stop);
      });
      stepBtns[0]!.disabled = state.stop === 0;
      stepBtns[1]!.disabled = state.stop === stops.length - 1;
    }
    return shown as HTMLElement | null;
  }

  /* ---------- Actions ---------- */
  function select(id: string | null, opts: { fromDrawing?: boolean; fromPanel?: boolean } = {}) {
    state.touched = true;
    hover(null);
    if (state.mode === "bill") setMode("explore", false);
    state.sel = id && state.sel === id && opts.fromDrawing ? null : id;
    apply();
    const shown = showPanel();
    // On narrower screens the panel sits under the drawing: bring it into view.
    if (state.sel && opts.fromDrawing && innerWidth < 1100) panel.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    if (opts.fromPanel) (shown ?? start).focus({ preventScroll: innerWidth >= 1100 });
  }

  function setMode(m: "explore" | "bill", render = true) {
    if (state.mode === m) return;
    state.mode = m;
    stopPlay();
    modeBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    journey.hidden = m !== "bill";
    root.classList.toggle("is-bill", m === "bill");
    hint.textContent = (m === "bill" ? hint.dataset.bill : hint.dataset.explore) ?? "";
    if (m === "bill") {
      state.touched = true;
      if (render) goStop(state.stop, true);
    } else {
      hideTokens();
      if (render) {
        apply();
        showPanel();
      }
    }
  }

  function goStop(i: number, instant = false) {
    state.stop = Math.max(0, Math.min(stops.length - 1, i));
    apply();
    showPanel();
    moveToken(instant);
  }

  /* ---------- The bill ---------- */
  let tokenRaf = 0;
  const tokenOf = (svg: SVGSVGElement) => svg.querySelector<SVGGElement>("[data-token]")!;
  function hideTokens() {
    cancelAnimationFrame(tokenRaf);
    svgs.forEach((s) => tokenOf(s).setAttribute("opacity", "0"));
  }
  function moveToken(instant: boolean) {
    cancelAnimationFrame(tokenRaf);
    const svg = visible();
    svgs.forEach((s) => s !== svg && tokenOf(s).setAttribute("opacity", "0"));
    const token = tokenOf(svg);
    const at = (x: number, y: number) => {
      token.setAttribute("transform", `translate(${x} ${y})`);
      token.setAttribute("opacity", "1");
    };
    const st = stops[state.stop]!;
    if (!st.path.length) {
      const r = svg.querySelector<SVGRectElement>(`[data-part="${st.parts[0]}"] .box`)!;
      return at(Number(r.getAttribute("x")) + Number(r.getAttribute("width")) - 30, Number(r.getAttribute("y")) + 30);
    }
    const segs = st.path.map((p) => svg.querySelector<SVGPathElement>(`[data-pipe-path="${p}"]`)!);
    const lens = segs.map((s) => s.getTotalLength());
    const total = lens.reduce((a, b) => a + b, 0);
    const end = () => {
      const pt = segs.at(-1)!.getPointAtLength(lens.at(-1)!);
      at(pt.x, pt.y);
    };
    if (instant || reduced) return end();
    const dur = Math.min(2200, 500 + total * 2.2);
    const t0 = performance.now();
    const step = (now: number) => {
      let d = Math.min(1, (now - t0) / dur);
      d = d < 0.5 ? 2 * d * d : 1 - Math.pow(-2 * d + 2, 2) / 2;
      let dist = d * total, k = 0;
      while (k < segs.length - 1 && dist > lens[k]!) {
        dist -= lens[k]!;
        k++;
      }
      const pt = segs[k]!.getPointAtLength(Math.min(dist, lens[k]!));
      at(pt.x, pt.y);
      if (d < 1) tokenRaf = requestAnimationFrame(step);
    };
    tokenRaf = requestAnimationFrame(step);
  }

  let playTimer = 0;
  const playIcon = q("[data-play-icon]", playBtn);
  const playText = q("[data-play-text]", playBtn);
  function stopPlay() {
    state.playing = false;
    clearTimeout(playTimer);
    playIcon.textContent = "▶";
    playText.textContent = playBtn.dataset.playLabel ?? "";
  }
  function play() {
    if (state.playing) return stopPlay();
    state.playing = true;
    playIcon.textContent = "❚❚";
    playText.textContent = playBtn.dataset.pauseLabel ?? "";
    if (state.stop === stops.length - 1) goStop(0);
    const tick = () => {
      if (!state.playing) return;
      if (state.stop >= stops.length - 1) return stopPlay();
      goStop(state.stop + 1);
      playTimer = window.setTimeout(tick, 3400);
    };
    playTimer = window.setTimeout(tick, 2600);
  }

  /* ---------- Hover tip ---------- */
  function hover(id: string | null, el?: Element) {
    for (const svg of svgs) {
      svg.querySelectorAll(".is-preview, .is-preview-link").forEach((n) => n.classList.remove("is-preview", "is-preview-link"));
      svg.classList.toggle("is-previewing", !!id && state.mode === "explore");
    }
    if (!id || !el || state.mode === "bill") {
      tip.hidden = true;
      return;
    }
    const svg = el.closest("svg")!;
    const ids = isZone(id) ? membersOf(id) : [id];
    ids.forEach((p) => svg.querySelector(`[data-kind="part"][data-part="${p}"]`)?.classList.add("is-preview"));
    for (const p of pipes) {
      if (!ends(p).some((e) => ids.includes(e))) continue;
      svg.querySelector(`[data-pipe="${p}"]`)?.classList.add("is-preview");
      if (!isZone(id)) svg.querySelector(`[data-kind="part"][data-part="${ends(p).find((e) => e !== id)}"]`)?.classList.add("is-preview-link");
    }
    const card = cards.find((c) => c.dataset.id === id);
    const name = card?.querySelector("h3")?.textContent ?? "";
    const does = card?.querySelector(".mp-does")?.textContent ?? "";
    const where = isZone(id) ? (parentOfZone.get(id) ? cards.find((c) => c.dataset.id === parentOfZone.get(id))?.querySelector("h3")?.textContent : tip.dataset.whole) : card?.querySelector(".mp-kicker")?.textContent;
    const count = isZone(id) ? `${ids.length} ${tip.dataset.inside}` : `${tip.dataset.connected} ${linksOf(id).length}`;
    const act = state.sel === id ? tip.dataset.close : `${tip.dataset.open} ↗`;
    tip.replaceChildren();
    const add = (tag: string, cls: string, text: string, parent: HTMLElement = tip) => {
      const n = document.createElement(tag);
      n.className = cls;
      n.textContent = text;
      parent.append(n);
      return n;
    };
    add("p", "mt-where", where ?? "");
    add("p", "mt-name", name);
    if (does) add("p", "mt-does", does);
    const foot = add("p", "mt-foot", "");
    add("span", "", count, foot);
    add("span", "mt-act", act ?? "", foot);
    tip.hidden = false;
    const box = el.getBoundingClientRect();
    const host = tip.parentElement!.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const left = Math.max(8, Math.min(host.width - tw - 8, box.left - host.left + box.width / 2 - tw / 2));
    let top = box.top - host.top - th - 12;
    if (top < 0) top = box.bottom - host.top + 12;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  /* ---------- Wiring ---------- */
  modeBtns.forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode as "explore" | "bill")));
  stopNums.forEach((b) =>
    b.addEventListener("click", () => {
      stopPlay();
      goStop(Number(b.dataset.goto));
    }),
  );
  stepBtns.forEach((b) =>
    b.addEventListener("click", () => {
      stopPlay();
      goStop(state.stop + Number(b.dataset.step));
    }),
  );
  playBtn.addEventListener("click", play);
  zoomOut.addEventListener("click", () => select(null));
  panel.addEventListener("click", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>("a[data-go], a[data-stop]");
    if (!a) return;
    e.preventDefault();
    if (a.dataset.stop !== undefined) {
      setMode("bill", false);
      goStop(Number(a.dataset.stop));
      stopCards[state.stop]?.focus({ preventScroll: true });
    } else select(a.dataset.go || null, { fromPanel: true });
  });
  addEventListener("resize", () => {
    const now = visible();
    if (now === shownSvg) return;
    shownSvg = now;
    apply(true);
    if (state.mode === "bill") moveToken(true);
  });

  // A link straight to a part or stop (#part-reading, #stop-lock) opens it.
  const m = location.hash.match(/^#(part|stop)-(.+)$/);
  if (m?.[1] === "part" && cards.some((c) => c.dataset.id === m[2])) select(m[2]!);
  else if (m?.[1] === "stop") {
    const i = stopCards.findIndex((c) => c.id === `stop-${m[2]}`);
    if (i >= 0) {
      setMode("bill", false);
      goStop(i, true);
    }
  } else {
    apply(true);
    showPanel();
  }
}
