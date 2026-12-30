/* Theme "blueprint": the town as an architect's plan. Hairline pale-cyan
   strokes on deep blueprint blue, a tile grid on the town plate, dashed
   hidden edges, dimension callouts and a crosshair that follows the pointer.
   See ../THEMES.md for the contract. Runtime additions (hidden edges,
   callouts, sheet title blocks, crosshair) are added in mount and removed in
   the dispose function. */
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const LINE = '#d8ecff';
  const ACCENT = '#ff8a3d';
  const PAPER = '#0b2d52';
  // Sheets: one per page part, numbered in page order
  const SHEETS = ['home', 'services', 'ai-os', 'how', 'work', 'about', 'talk'];
  // Dimension callouts: building, side of the label, rise of the leader (svg units)
  const CALLOUTS = [
    { id: 'build', side: -1, dx: 46, dy: -26 },
    { id: 'grow', side: 1, dx: 40, dy: -8 },
    { id: 'data', side: -1, dx: 46, dy: -30 },
    { id: 'care', side: 1, dx: 60, dy: 46 },
    { id: 'about', side: -1, dx: 70, dy: 112 },
  ];
  const SHAPES = 'polygon,path,line,polyline,ellipse,circle,rect';
  const pad2 = (n) => String(n).padStart(2, '0');
  const parsePts = (el) => (el.getAttribute('points') || '').trim().split(/\s+/).map((p) => p.split(',').map(Number));
  const el = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };

  function mount(ctx) {
    const { svg, hero } = ctx;
    const art = svg && svg.querySelector('.town-art');
    const added = [];
    const timers = [];
    const offs = [];
    if (!art) return () => {};

    // 1. Every outline gets pathLength 1 so CSS can trace it in with one dash.
    //    Dashed road lines and the moving agents keep their own dashes.
    art.querySelectorAll(SHAPES).forEach((s) => {
      if (s.classList.contains('road-line') || s.closest('.agents')) return;
      s.setAttribute('pathLength', '1');
    });

    // 2. Hidden edges: for each box, the three edges meeting at the hidden
    //    back-bottom corner, drawn dashed on top of the faces.
    ctx.buildings.forEach((g, id) => {
      if (id === 'how') return;
      const lift = g.querySelector('.lift');
      if (!lift) return;
      let d = '';
      lift.querySelectorAll('g.box:not(.plate)').forEach((b) => {
        const L = b.querySelector('.face-left'), Rt = b.querySelector('.face-right'), Tp = b.querySelector('.face-top');
        if (!L || !Rt || !Tp) return;
        const l = parsePts(L), r = parsePts(Rt), t = parsePts(Tp);
        const h = l[0][1] - l[3][1];
        if (!(h > 12)) return; // skip crates and other small parts
        const hv = [t[0][0], t[0][1] + h];
        const f = (p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1);
        d += `M${f(hv)}L${f(t[0])}M${f(hv)}L${f(l[0])}M${f(hv)}L${f(r[0])}`;
      });
      if (!d) return;
      const p = el('path', { d, class: 'bp-hid', fill: 'none', 'aria-hidden': 'true' });
      lift.appendChild(p);
      added.push(p);
    });

    // 3. Dimension callouts and plate dimension lines (aria-hidden, no pointer events)
    const dims = el('g', { class: 'bp-dims', 'aria-hidden': 'true' });
    const N = 14;
    const P = ctx.iso;
    const dimLine = (a, b, nx, ny, marks) => {
      // a, b: grid points; offset outward along (nx, ny); slash ticks at each mark
      const off = 26;
      const A = P(a[0], a[1], -0.8), B = P(b[0], b[1], -0.8);
      const s = (pt) => [pt[0] + nx * off, pt[1] + ny * off];
      const a2 = s(A), b2 = s(B);
      dims.appendChild(el('line', { class: 'bp-dim-ext', x1: A[0] + nx * 6, y1: A[1] + ny * 6, x2: a2[0] + nx * 6, y2: a2[1] + ny * 6 }));
      dims.appendChild(el('line', { class: 'bp-dim-ext', x1: B[0] + nx * 6, y1: B[1] + ny * 6, x2: b2[0] + nx * 6, y2: b2[1] + ny * 6 }));
      dims.appendChild(el('line', { class: 'bp-dim', x1: a2[0], y1: a2[1], x2: b2[0], y2: b2[1] }));
      marks.forEach((m) => {
        const t = m / N;
        const x = a2[0] + (b2[0] - a2[0]) * t, y = a2[1] + (b2[1] - a2[1]) * t;
        dims.appendChild(el('line', { class: 'bp-tick', x1: x - 4, y1: y + 4, x2: x + 4, y2: y - 4 }));
      });
    };
    const marks = [0, 4, 5, 9, 10, 14];
    dimLine([0, N], [N, N], -0.447, 0.894, marks);
    dimLine([N, 0], [N, N], 0.447, 0.894, marks);
    const stopById = Object.fromEntries(ctx.stops.map((s, i) => [s.id, { s, n: pad2(i) }]));
    CALLOUTS.forEach((c) => {
      const g = ctx.buildings.get(c.id);
      const info = stopById[c.id];
      if (!g || !info) return;
      const lift = g.querySelector('.lift');
      let bb;
      try { bb = lift.getBBox(); } catch (e) { return; }
      if (!bb || !bb.width) return;
      const ax = bb.x + bb.width / 2 + c.side * bb.width * 0.18, ay = bb.y + 18;
      const ex = ax + c.side * c.dx, ey = ay + c.dy;
      const label = `${info.s.name} · ${info.n}`.toUpperCase();
      const w = label.length * 6.1 + 6;
      const tx = ex + c.side * w;
      const grp = el('g', { class: 'bp-callout', 'data-for': c.id });
      grp.appendChild(el('circle', { class: 'bp-node', cx: ax, cy: ay, r: 2 }));
      grp.appendChild(el('polyline', { class: 'bp-leader', points: `${ax},${ay} ${ex},${ey} ${tx},${ey}`, fill: 'none' }));
      grp.appendChild(el('line', { class: 'bp-tick', x1: tx, y1: ey - 4, x2: tx, y2: ey + 4 }));
      const t = el('text', { class: 'bp-label', x: ex + c.side * 3, y: ey - 5, 'text-anchor': c.side < 0 ? 'end' : 'start' });
      t.textContent = label;
      grp.appendChild(t);
      dims.appendChild(grp);
    });
    art.appendChild(dims);
    added.push(dims);
    // Highlight the matching callout while a building is hovered or focused
    ctx.buildings.forEach((g, id) => {
      const on = () => dims.querySelector(`[data-for="${id}"]`)?.classList.add('on');
      const off = () => dims.querySelector(`[data-for="${id}"]`)?.classList.remove('on');
      ['pointerenter', 'focus'].forEach((ev) => g.addEventListener(ev, on));
      ['pointerleave', 'blur'].forEach((ev) => g.addEventListener(ev, off));
      offs.push(() => { ['pointerenter', 'focus'].forEach((ev) => g.removeEventListener(ev, on)); ['pointerleave', 'blur'].forEach((ev) => g.removeEventListener(ev, off)); });
    });

    // 4. Sheet title blocks, one per page part (decorative, hidden from assistive tech)
    const navLabel = (id) => {
      const a = document.querySelector(`#menu a[data-nav="${id}"]`);
      return a ? a.textContent.trim() : id;
    };
    SHEETS.forEach((id, i) => {
      const sec = document.getElementById(id);
      if (!sec) return;
      const b = document.createElement('div');
      b.className = 'bp-sheet';
      b.setAttribute('aria-hidden', 'true');
      b.innerHTML = `<span class="bp-sheet-a">Actuate Ops</span><span class="bp-sheet-n">Sheet ${pad2(i + 1)}</span><span class="bp-sheet-t">${navLabel(id).replace(/[<&>]/g, '')}</span>`;
      sec.appendChild(b);
      added.push(b);
    });

    // 5. Draw-in on load: ground first, then each building traces in
    if (!ctx.reduced) {
      const order = ['build', 'grow', 'data', 'aios', 'design', 'work', 'care', 'about', 'talk', 'how'];
      order.forEach((id, i) => { const g = ctx.buildings.get(id); if (g) g.style.setProperty('--bp-d', (0.25 + i * 0.08).toFixed(2) + 's'); });
      svg.classList.add('bp-intro');
      timers.push(setTimeout(() => {
        svg.classList.remove('bp-intro');
        ctx.buildings.forEach((g) => g.style.removeProperty('--bp-d'));
      }, 1900));
    }

    // 6. Crosshair guides with a coordinate readout (town grid units), eased.
    //    Runs only while the pointer moves or the guides are settling.
    let raf = 0;
    if (!ctx.reduced) {
      const lay = ctx.layer('bp-cross', 'front');
      lay.innerHTML = '<div class="bp-ch-h"></div><div class="bp-ch-v"></div><div class="bp-ch-dot"></div><div class="bp-ch-read"></div>';
      const H = lay.querySelector('.bp-ch-h'), V = lay.querySelector('.bp-ch-v'), D = lay.querySelector('.bp-ch-dot'), RD = lay.querySelector('.bp-ch-read');
      let cx = 0, cy = 0, alpha = 0, touch = false, lastTxt = '';
      const readout = () => {
        const m = svg.getScreenCTM();
        if (!m) return '';
        const hr = hero.getBoundingClientRect();
        const q = new DOMPoint(cx + hr.left, cy + hr.top).matrixTransform(m.inverse());
        const gx = (q.x / 32 + q.y / 16) / 2, gy = (q.y / 16 - q.x / 32) / 2;
        const f = (v) => (v < 0 ? '-' : '+') + Math.abs(v).toFixed(2).padStart(5, '0');
        return `X ${f(gx)}  Y ${f(gy)}`;
      };
      const apply = () => {
        H.style.transform = `translate3d(0, ${cy.toFixed(1)}px, 0)`;
        V.style.transform = `translate3d(${cx.toFixed(1)}px, 0, 0)`;
        D.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
        RD.style.transform = `translate3d(${(cx + 14).toFixed(1)}px, ${(cy + 12).toFixed(1)}px, 0)`;
        lay.style.opacity = alpha.toFixed(3);
        const txt = alpha > 0.02 ? readout() : '';
        if (txt !== lastTxt) { RD.textContent = txt; lastTxt = txt; }
      };
      const step = () => {
        raf = 0;
        if (!ctx.isHeroVisible() || document.body.classList.contains('zooming')) { alpha = 0; apply(); return; }
        const p = ctx.pointer;
        const want = p.active && !touch ? 1 : 0;
        if (alpha < 0.02 && want) { cx = p.px; cy = p.py; }
        cx += (p.px - cx) * 0.2; cy += (p.py - cy) * 0.2;
        alpha += (want - alpha) * 0.16;
        apply();
        const settled = Math.abs(p.px - cx) < 0.3 && Math.abs(p.py - cy) < 0.3 && Math.abs(want - alpha) < 0.01;
        if (settled) { alpha = want; apply(); return; } // idle until the pointer moves again
        raf = requestAnimationFrame(step);
      };
      const kick = (e) => { touch = e.pointerType === 'touch'; if (!raf) raf = requestAnimationFrame(step); };
      hero.addEventListener('pointermove', kick, { passive: true });
      hero.addEventListener('pointerleave', kick);
      offs.push(() => { hero.removeEventListener('pointermove', kick); hero.removeEventListener('pointerleave', kick); });
      apply();
    }

    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      offs.forEach((f) => f());
      added.forEach((n) => n.remove());
      svg.classList.remove('bp-intro');
      ctx.buildings.forEach((g) => g.style.removeProperty('--bp-d'));
      art.querySelectorAll('[pathLength]').forEach((s) => s.removeAttribute('pathLength'));
    };
  }

  TownThemes.register({
    id: 'blueprint',
    name: 'Blueprint',
    line: 'An architect\'s plan: white lines on deep blue',
    palette: {
      accent: ACCENT,
      stops: {
        build: '#1a4d82', grow: '#1b5088', design: '#1a4b7e', data: '#1c5189', care: '#1a4e84',
        aios: '#163e6a', how: '#1a4d82', work: '#1b4f85', about: '#1a4c80', talk: '#1d548d',
      },
      shade: { top: 0.1, left: -0.04, right: -0.2, roofBack: 0.06, roofEnd: -0.18, roofFront: 0.02 },
      halo: '#1d5a96',
      ground: { top: '#0f3c69', left: '#0b3058', right: '#092846', mini: '#11416f' },
      road: { fill: '#0c3460', how: '#2a4568', howCross: '#2f4c72', line: LINE, lineOpacity: 0.45 },
      plate: { fill: '#12436f', aios: '#113f6a', about: '#12436f' },
      tree: { leaf: '#164a7a', leaf2: '#18507f', trunk: '#123f6a', shadow: 'rgba(0,0,0,0)', highlight: 0.08 },
      win: { left: '#0d3561', right: '#0c325b' },
      metal: LINE,
      milestone: { post: LINE, sign: PAPER, text: '#ffffff', shadow: 'rgba(0,0,0,0)' },
      agent: { core: PAPER },
      mini: { how: LINE, hereRing: PAPER },
      details: {
        build: { skylight: '#245d96', crate: '#1a4d82', crateTop: '#21588f' },
        grow: { winLeft: '#0f3a66', winRight: '#0d355e' },
        design: { winLeft: '#0f3a66', winRight: '#0d355e', roof: '#1f5a94', dormer: '#245d96' },
        data: { winLeft: '#0f3a66', winRight: '#0d355e', dome: '#1f5a94', domeShade: '#18497c', slit: PAPER, scope: LINE },
        care: { sign: '#0f3a66', cross: ACCENT, roofBox: '#1f5a94', van: '#1a4d82', vanWindow: '#0d355e', vanStripe: ACCENT },
        aios: { door: '#0a2a4c', top: '#1c4c7e', glowTop: '#ffb27a', glowTopSide: '#e0743a', coreInner: '#ffd7c0' },
        work: { columns: '#1f5a94', band: PAPER, winRight: '#0d355e', board: PAPER, boardFace: '#16497c', boardBlue: '#5fa0e0' },
        about: { roof: '#1f5a94', door: PAPER, winLeft: '#0f3a66', winRight: '#0d355e', fence: LINE },
        talk: { winLeft: '#0f3a66', winRight: '#0d355e', door: '#245d96' },
        vault: { body: '#163e6a', door: '#1c4c7e', shelf: '#245d96', plate: '#12436f' },
      },
    },
    art: {
      outline: { color: LINE, width: 0.8 },
      // Tile grid on the town plate, drawn in the town's isometric axes (one cell = one tile)
      defs: `<pattern id="bpIsoGrid" patternUnits="userSpaceOnUse" width="32" height="32" patternTransform="matrix(1 .5 -1 .5 0 0)">
          <rect width="32" height="32" fill="#0f3c69"/>
          <path d="M0 0H32M0 0V32" fill="none" stroke="#d8ecff" stroke-opacity=".16" stroke-width=".8"/>
          <path d="M0 16H32M16 0V32" fill="none" stroke="#d8ecff" stroke-opacity=".06" stroke-width=".6"/>
        </pattern>`,
    },
    fonts: ['https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600;700&display=swap'],
    mount,
  });
})();
