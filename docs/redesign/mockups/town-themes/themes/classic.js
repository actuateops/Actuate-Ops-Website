/* Theme "classic" (Actuate classic): today's actuateops.com look ("Dina")
   applied to the town. A precise, bright instrument: white and pale-grey
   buildings with fine outlines, one orange accent, a pale 12 px pixel grid
   that warms where the pointer passes (and scans on its own when idle),
   flowing orange road lines with pulses, "+1 approved" chips rising from the
   AI OS works, a town board that tilts in 3D with building parallax, a
   magnetic main button and a "Pause motion" button (remembered for the visit).
   Everything added here is decorative (aria-hidden) except the pause button. */
(() => {
  const ACCENT = '#ff5b1f';
  const CELL = 12; // css px, like the live site
  const PAUSE_KEY = 'actuateops-motion';
  const CHIPS = ['+1 approved', '+1 drafted', '+1 logged', 'exception \u2192 you', '+1 approved'];
  // Building "depth" for the parallax, roughly its height in the town
  const DEPTH = { build: 2.4, grow: 7.6, design: 2.9, data: 3.9, care: 1.9, aios: 3.2, work: 2.8, about: 2.8, talk: 4.2, how: 0.6 };
  // Pulse routes on the road centre lines (grid coords), like the app's agents
  const ROUTES = [
    [[4.5, 0.2], [4.5, 4.5], [9.5, 4.5], [9.5, 9.5], [4.5, 9.5], [4.5, 4.5]],
    [[0.2, 4.5], [13.8, 4.5]],
    [[9.5, 13.8], [9.5, 0.2]],
    [[13.8, 9.5], [0.2, 9.5]],
    [[4.5, 13.8], [4.5, 0.2]],
    [[9.5, 0.2], [9.5, 9.5], [0.2, 9.5]],
  ];
  const NS = 'http://www.w3.org/2000/svg';

  TownThemes.register({
    id: 'classic',
    name: 'Actuate classic',
    line: 'Today\'s actuateops.com look: pale grid, glass and orange',
    palette: {
      accent: ACCENT,
      stops: {
        build: '#f3f3f1', grow: '#e8ebee', design: '#f6f6f4', data: '#eceef0', care: '#f1f2f0',
        aios: '#232321', work: '#f4f4f1', about: '#efefec', talk: '#e6e8eb',
      },
      shade: { top: 0.55, left: -0.03, right: -0.13, roofBack: 0.35, roofEnd: -0.14, roofFront: 0.12 },
      halo: '#ffffff',
      ground: { top: '#f7f7f5', left: '#e0e0dc', right: '#cbcbc7', mini: '#ececea' },
      road: { fill: '#e7e7e3', how: '#ffe6da', howCross: '#ffd8c4', line: ACCENT, lineOpacity: 0.45 },
      plate: { fill: '#fbfbfa', aios: '#ededea', about: '#f3f3f0' },
      tree: { leaf: '#d5dccf', leaf2: '#c9d3c4', trunk: '#9b9b96', shadow: 'rgba(18,18,18,.08)', highlight: 0.5 },
      win: { left: '#e2e9ef', right: '#cad3db' },
      metal: '#3a3a38',
      milestone: { post: '#121212', sign: '#121212', text: '#ffffff', shadow: 'rgba(18,18,18,.12)' },
      agent: { core: '#ffffff' },
      mini: { how: '#121212', hereRing: '#ffffff' },
      details: {
        build: { skylight: '#dfe8ef', crate: '#d9d9d5', crateTop: '#e8e8e4' },
        grow: { winLeft: '#e6edf2', winRight: '#c8d2db' },
        design: { winLeft: '#eef2f5', winRight: '#d6dde3', roof: '#dcdcd8', dormer: '#e2e9ef' },
        data: { winLeft: '#e6edf2', winRight: '#cad3db', dome: '#ffffff', domeShade: '#e3e3e0', slit: '#3a3a38', scope: '#5c5c59' },
        care: { sign: '#ffffff', cross: ACCENT, roofBox: '#e9e9e6', van: '#ffffff', vanWindow: '#9ea9b2', vanStripe: ACCENT },
        aios: { door: '#0c0c0b', top: '#3a3a38', glowTop: '#ffb08a', glowTopSide: '#ff8a52', coreInner: '#fff1ea' },
        work: { columns: '#d9d9d5', band: '#121212', winRight: '#e2e9ef', board: '#121212', boardFace: '#ffffff', boardBlue: '#cfcfcb' },
        about: { roof: '#d3d3cf', door: '#3a3a38', winLeft: '#fff1e8', winRight: '#ffdccb', fence: '#ffffff' },
        talk: { winLeft: '#e6edf2', winRight: '#c8d2db', door: '#ffffff' },
        vault: { body: '#232321', door: '#3a3a38', shelf: '#ececea', plate: '#f6f6f4' },
      },
    },
    art: {
      outline: { color: 'rgba(18,18,18,.30)', width: 0.7 },
    },
    fonts: [],

    mount(ctx) {
      const { hero, svg, townWrap, pointer, reduced } = ctx;
      const doc = document.documentElement;
      const phoneMq = matchMedia('(max-width: 760px)');
      const hoverMq = matchMedia('(hover: hover)');
      const panel = document.getElementById('heroPanel');
      const offs = [];
      const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); offs.push(() => el.removeEventListener(ev, fn, opt)); };
      let raf = 0, chipTimer = 0, firstChip = 0;

      /* ---------- Pause motion (WCAG 2.2.2), remembered for the visit ---------- */
      let paused = false;
      try { paused = sessionStorage.getItem(PAUSE_KEY) === 'paused'; } catch (e) { /* private mode */ }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cl-motion';
      btn.innerHTML = '<span class="cl-motion-icon" aria-hidden="true"></span><span class="cl-motion-label">Pause motion</span>';
      btn.hidden = reduced;
      hero.appendChild(btn);
      const wins = () => svg.querySelectorAll('.win');
      const showPaused = () => {
        doc.classList.toggle('cl-paused', paused);
        btn.setAttribute('aria-pressed', String(paused));
        btn.querySelector('.cl-motion-label').textContent = paused ? 'Play motion' : 'Pause motion';
        // Freeze the windows that the app switches on and off
        wins().forEach((w) => { w.style.fill = paused ? getComputedStyle(w).fill : ''; });
        if (paused) neutral();
      };
      on(btn, 'click', () => {
        paused = !paused;
        try { if (paused) sessionStorage.setItem(PAUSE_KEY, 'paused'); else sessionStorage.removeItem(PAUSE_KEY); } catch (e) { /* private mode */ }
        showPaused();
      });

      /* ---------- Pixel grid on a canvas behind the town ---------- */
      const back = ctx.layer('back');
      const canvas = document.createElement('canvas');
      canvas.className = 'cl-grid';
      back.appendChild(canvas);
      const g2 = canvas.getContext('2d');
      let cols = 0, rows = 0, heat = new Float32Array(0), tone = new Float32Array(0), base = null, dpr = 1, gx0 = 0, gy0 = 0;
      function build() {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        gx0 = canvas.offsetLeft; gy0 = canvas.offsetTop;
        cols = Math.ceil(w / CELL); rows = Math.ceil(h / CELL);
        heat = new Float32Array(cols * rows); tone = new Float32Array(cols * rows);
        for (let i = 0; i < tone.length; i++) { const s = Math.sin(i * 12.9898 + (i % cols) * 78.233) * 43758.5453; tone[i] = s - Math.floor(s); }
        base = document.createElement('canvas');
        base.width = canvas.width; base.height = canvas.height;
        const b = base.getContext('2d');
        b.scale(dpr, dpr);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const v = tone[r * cols + c], g = Math.round(235 + v * 10);
          b.fillStyle = `rgb(${g},${g},${g - 2})`;
          b.fillRect(c * CELL + 0.5, r * CELL + 0.5, CELL - 1, CELL - 1);
        }
      }
      function warm(x, y, radius, amount) {
        const c0 = Math.max(0, Math.floor((x - radius) / CELL)), c1 = Math.min(cols - 1, Math.ceil((x + radius) / CELL));
        const r0 = Math.max(0, Math.floor((y - radius) / CELL)), r1 = Math.min(rows - 1, Math.ceil((y + radius) / CELL));
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          const dx = c * CELL + CELL / 2 - x, dy = r * CELL + CELL / 2 - y;
          const d = Math.sqrt(dx * dx + dy * dy) / radius;
          if (d < 1) { const i = r * cols + c; heat[i] = Math.min(1, heat[i] + (1 - d) * (1 - d) * amount * (0.55 + tone[i] * 0.9)); }
        }
      }
      let movedAt = 0;
      on(hero, 'pointermove', () => { movedAt = performance.now(); }, { passive: true });
      function drawGrid(t, dt) {
        if (!base) return;
        g2.setTransform(1, 0, 0, 1, 0, 0);
        g2.clearRect(0, 0, canvas.width, canvas.height);
        g2.drawImage(base, 0, 0);
        g2.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (dt) {
          const idle = !pointer.active || performance.now() - movedAt > 2500;
          const w = cols * CELL, h = rows * CELL;
          if (!idle) warm(pointer.px - gx0, pointer.py - gy0, 110, dt * 7);
          else warm(w * (0.62 + 0.3 * Math.sin(t * 0.21)), h * (0.5 + 0.32 * Math.sin(t * 0.42 + 1)), 90, dt * 4);
          if (Math.random() < dt * 9) { const i = Math.floor(Math.random() * heat.length); heat[i] = Math.max(heat[i], 0.55); }
          const decay = Math.exp(-dt * 1.6);
          for (let i = 0; i < heat.length; i++) heat[i] *= decay;
        }
        for (let i = 0; i < heat.length; i++) {
          const hv = heat[i];
          if (hv < 0.03) continue;
          const a = Math.min(1, hv * 1.2);
          g2.fillStyle = hv > 0.6 ? `rgba(255,91,31,${(a * 0.9).toFixed(3)})` : `rgba(255,154,106,${(a * 0.75).toFixed(3)})`;
          g2.fillRect((i % cols) * CELL + 0.5, ((i / cols) | 0) * CELL + 0.5, CELL - 1, CELL - 1);
        }
      }

      /* ---------- Flowing orange road lines and pulses (inside the town SVG) ---------- */
      const P = ctx.iso;
      const flow = document.createElementNS(NS, 'g');
      flow.setAttribute('class', 'cl-flow');
      flow.setAttribute('aria-hidden', 'true');
      let fs = '';
      const line = (a, b, cls) => { const [x1, y1] = P(a[0], a[1], 0), [x2, y2] = P(b[0], b[1], 0); fs += `<line class="${cls}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`; };
      line([0, 4.5], [14, 4.5], 'cl-dash');
      line([14, 9.5], [0, 9.5], 'cl-dash cl-dash-how');
      line([4.5, 14], [4.5, 0], 'cl-dash');
      line([9.5, 0], [9.5, 14], 'cl-dash');
      const pulses = [];
      ROUTES.forEach((r, i) => {
        let L = 0; for (let k = 1; k < r.length; k++) L += Math.hypot(r[k][0] - r[k - 1][0], r[k][1] - r[k - 1][1]);
        const n = i === 0 ? 2 : 1;
        for (let k = 0; k < n; k++) pulses.push({ r, L, d: (L / n) * k + i * 2.3, v: 1.4 + (i % 3) * 0.35 });
      });
      fs += pulses.map((_, i) => `<g class="cl-pulse" id="clp${i}"><circle class="cl-pulse-halo" r="8"/><circle class="cl-pulse-dot" r="3.2"/><circle class="cl-pulse-core" r="1.3"/></g>`).join('');
      flow.innerHTML = fs;
      const ground = svg.querySelector('.town-art > .ground');
      if (ground) ground.after(flow); else svg.appendChild(flow);
      const pulseEls = pulses.map((_, i) => flow.querySelector('#clp' + i));
      function at(r, d) {
        for (let i = 1; i < r.length; i++) {
          const L = Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
          if (d <= L) { const t = d / L; return [r[i - 1][0] + (r[i][0] - r[i - 1][0]) * t, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * t]; }
          d -= L;
        }
        return r[r.length - 1];
      }
      function placePulses(dt) {
        pulses.forEach((p, i) => {
          p.d = (p.d + p.v * dt) % p.L;
          const [gx, gy] = at(p.r, p.d), [x, y] = P(gx, gy, 0.05);
          pulseEls[i].setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        });
      }

      /* ---------- "+1 approved" chips rising from the AI OS works ---------- */
      const front = ctx.layer('front');
      let chipN = 0;
      function spawnChip(still) {
        const pt = ctx.project(7, 7, 2.9);
        const el = document.createElement('span');
        el.className = 'cl-chip' + (still ? ' cl-chip-still' : '');
        el.textContent = still ? CHIPS[0] : CHIPS[chipN++ % CHIPS.length];
        el.style.left = (pt.x + (still ? 0 : (Math.random() - 0.5) * 60)).toFixed(0) + 'px';
        el.style.top = (pt.y - (still ? 56 : 18)).toFixed(0) + 'px';
        if (!still) { el.addEventListener('animationend', () => el.remove()); setTimeout(() => el.remove(), 8000); }
        front.appendChild(el);
      }

      /* ---------- 3D tilt, parallax and the magnetic button ---------- */
      const blds = [...ctx.buildings.entries()];
      let ex = 0, ey = 0;
      function applyTilt() {
        if (phoneMq.matches) { townWrap.style.transform = ''; panel.style.transform = ''; return; }
        townWrap.style.transform = `perspective(1700px) rotateX(${(-ey * 5).toFixed(2)}deg) rotateY(${(ex * 6.5).toFixed(2)}deg)`;
        // At rest the panel drops its 3D transform so its text stays crisp
        panel.style.transform = Math.abs(ex) + Math.abs(ey) < 0.004 ? '' : `perspective(1200px) translateY(-46%) rotateX(${(-ey * 2.2).toFixed(2)}deg) rotateY(${(ex * 2.8).toFixed(2)}deg)`;
        for (const [id, el] of blds) {
          const d = 1.4 + (DEPTH[id] || 2) * 1.15;
          el.style.transform = `translate(${(ex * d).toFixed(2)}px, ${(ey * d * 0.6).toFixed(2)}px)`;
        }
      }
      function neutral() {
        ex = 0; ey = 0;
        townWrap.style.transform = ''; panel.style.transform = '';
        for (const [, el] of blds) el.style.transform = '';
        if (mainBtn) mainBtn.style.transform = '';
      }
      const mainBtn = panel && panel.querySelector('.btn-accent.btn-lg');
      if (mainBtn && !reduced) {
        on(hero, 'pointermove', (e) => {
          if (paused || !hoverMq.matches || phoneMq.matches) return;
          const r = mainBtn.getBoundingClientRect();
          const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          const dx = e.clientX - cx, dy = e.clientY - cy;
          const reach = 1 - Math.max(Math.abs(dx) / (r.width / 2 + 60), Math.abs(dy) / (r.height / 2 + 50));
          if (reach <= 0) { mainBtn.style.transform = ''; return; }
          const k = Math.min(1, reach * 1.6);
          mainBtn.style.transform = `translate(${(dx / r.width * 14 * k).toFixed(1)}px, ${(dy / r.height * 10 * k).toFixed(1)}px)`;
        }, { passive: true });
        on(hero, 'pointerleave', () => { mainBtn.style.transform = ''; });
      }

      /* ---------- Frame loop ---------- */
      let last = 0;
      const frame = (t) => {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
        if (paused || !ctx.isHeroVisible() || document.body.classList.contains('zooming')) return;
        const k = Math.min(1, dt * 5);
        ex += (pointer.x - ex) * k; ey += (pointer.y - ey) * k;
        applyTilt();
        if (phoneMq.matches) return;
        drawGrid(t / 1000, dt);
        placePulses(dt);
      };
      const onResize = () => { build(); if (reduced || paused) still(); };
      on(window, 'resize', onResize);
      function still() {
        // One calm frame: a warm patch of grid in front of the town, pulses resting on the roads
        const pt = ctx.project(15.5, 15.5, 0);
        heat.fill(0);
        warm(pt.x - gx0, pt.y - gy0, 120, 0.9);
        drawGrid(0, 0);
        placePulses(0);
      }
      build();
      showPaused();
      if (reduced) {
        still();
        spawnChip(true);
      } else {
        placePulses(0);
        drawGrid(0, 0);
        raf = requestAnimationFrame(frame);
        chipTimer = setInterval(() => {
          if (paused || phoneMq.matches || !ctx.isHeroVisible() || document.body.classList.contains('zooming')) return;
          spawnChip(false);
        }, 4800);
        firstChip = setTimeout(() => { if (!paused && !phoneMq.matches && ctx.isHeroVisible()) spawnChip(false); }, 1200);
      }

      return () => {
        cancelAnimationFrame(raf);
        clearInterval(chipTimer);
        clearTimeout(firstChip);
        offs.forEach((f) => f());
        neutral();
        wins().forEach((w) => { w.style.fill = ''; });
        doc.classList.remove('cl-paused');
        flow.remove();
        btn.remove();
      };
    },
  });
})();
