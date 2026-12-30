/* Theme "night" (Night city): the town after dark.
   Navy town with moonlit roof edges, warm windows, cyan lane lines,
   headlights on the roads, a star field and moon behind the town, and a
   soft torch that follows the pointer (it drifts on its own when idle).
   See ../THEMES.md for the contract. */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const ACCENT = '#f4b860';

  TownThemes.register({
    id: 'night',
    name: 'Night city',
    line: 'The town after dark: lit windows and glowing roads',
    palette: {
      accent: ACCENT,
      stops: {
        build: '#2b3866', grow: '#25406b', design: '#35325f', data: '#2c3065', care: '#1f4259',
        aios: '#161b35', how: '#2a2438', work: '#2f3658', about: '#3a3359', talk: '#213b68',
      },
      shade: { top: 0.2, left: -0.1, right: -0.36, roofBack: 0.16, roofEnd: -0.3, roofFront: 0.06 },
      halo: '#2b3b80',
      ground: { top: '#151c35', left: '#0d1227', right: '#080c1b', mini: '#232d55' },
      road: { fill: '#0b0f20', how: '#211c2e', howCross: '#2a2336', line: '#7fd6e6', lineOpacity: 0.8 },
      plate: { fill: '#1a2244', aios: '#1d1a3c', about: '#1b2440' },
      tree: { leaf: '#1d3b42', leaf2: '#24474d', trunk: '#2b2533', shadow: 'rgba(0,0,0,.35)', highlight: 0.16 },
      win: { left: '#1c2649', right: '#172040' },
      metal: '#66739b',
      milestone: { post: '#3a4470', sign: '#0d1228', text: '#ffd28a', shadow: 'rgba(0,0,0,.45)' },
      agent: { color: '#8fe3f0', core: '#ffffff' },
      mini: { how: '#7fd6e6', hereRing: '#0b1020' },
      details: {
        build: { skylight: '#ffd27a', crate: '#3a3452', crateTop: '#4b4366' },
        grow: { winLeft: '#22305a', winRight: '#1b2750' },
        design: { winLeft: '#2c2a56', winRight: '#24234b', roof: '#4b3b70', dormer: '#2a2a58' },
        data: { winLeft: '#262a5a', winRight: '#1f2350', dome: '#cdd6f5', domeShade: '#7f8bbd', slit: '#0b0f1f', scope: '#8b97c0' },
        care: { sign: '#e9f6f8', cross: '#3fbf86', roofBox: '#26445c', van: '#c9d3e6', vanWindow: '#7fd6e6', vanStripe: '#3fbf86' },
        aios: { door: '#05070f', top: '#222a4c', glowTop: '#ffd59a', glowTopSide: '#f4b860', coreInner: '#fff1d6' },
        work: { columns: '#5d6690', band: '#10142a', winRight: '#22294a', board: '#0b0f1f', boardFace: '#16203f', boardBlue: '#7fd6e6' },
        about: { roof: '#5a3d60', door: '#ffcf80', winLeft: '#2a2a50', winRight: '#222245', fence: '#66739b' },
        talk: { winLeft: '#203462', winRight: '#1a2b55', door: '#ffd89a' },
        vault: { body: '#161b35', door: '#262f55', shelf: '#3a4468', plate: '#1a2244' },
      },
    },
    art: {
      // Faint moonlit edge on every face, window and plate
      outline: { color: 'rgba(160,190,255,.16)', width: 0.8 },
      defs:
        '<linearGradient id="ntGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2448"/><stop offset="1" stop-color="#0f152c"/></linearGradient>' +
        '<radialGradient id="ntBeam" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff1cc" stop-opacity=".85"/><stop offset=".45" stop-color="#ffd27a" stop-opacity=".35"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="ntPool" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#f4b860" stop-opacity=".34"/><stop offset=".5" stop-color="#f4b860" stop-opacity=".12"/><stop offset="1" stop-color="#f4b860" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="ntTail" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff8a7a" stop-opacity=".9"/><stop offset="1" stop-color="#ff6b5e" stop-opacity="0"/></radialGradient>',
    },
    fonts: [],
    mount,
  });

  function mount(ctx) {
    const root = document.documentElement;
    const svg = ctx.svg;
    const cleanups = [];
    let raf = 0;

    /* ---------- Windows: start with about 40% lit ---------- */
    const wins = svg ? [...svg.querySelectorAll('.win')] : [];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    wins.forEach((w) => { if (rnd() < 0.4) w.classList.add('on'); });
    // Window centres in town SVG units, for the torch
    const winPts = wins.map((w) => { try { const b = w.getBBox(); return [b.x + b.width / 2, b.y + b.height / 2]; } catch (e) { return [0, 0]; } });

    /* ---------- Back layer: stars and moon ---------- */
    const back = ctx.layer('back');
    const sky = document.createElement('canvas');
    sky.className = 'nt-sky';
    back.appendChild(sky);
    const g2 = sky.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    const stars = Array.from({ length: 170 }, () => ({
      x: rnd(), y: Math.pow(rnd(), 1.6), r: 0.35 + rnd() * 0.9, a: 0.25 + rnd() * 0.6, p: rnd() * Math.PI * 2, s: 0.3 + rnd() * 0.8,
    }));
    function size() {
      const r = back.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      sky.width = Math.round(W * dpr); sky.height = Math.round(H * dpr);
      sky.style.width = W + 'px'; sky.style.height = H + 'px';
      // Keep the moon clear of the torch's dimming
      dim.style.setProperty('--mx', (W * 0.86).toFixed(0) + 'px');
      dim.style.setProperty('--my', Math.max(150, H * 0.2).toFixed(0) + 'px');
    }
    function drawSky(t) {
      g2.setTransform(dpr, 0, 0, dpr, 0, 0);
      g2.clearRect(0, 0, W, H);
      // Moon glow, top right
      const mx = W * 0.86, my = Math.max(150, H * 0.2);
      let gr = g2.createRadialGradient(mx, my, 0, mx, my, 260);
      gr.addColorStop(0, 'rgba(200,212,255,.30)');
      gr.addColorStop(0.35, 'rgba(140,160,240,.08)');
      gr.addColorStop(1, 'rgba(120,140,230,0)');
      g2.fillStyle = gr; g2.fillRect(mx - 260, my - 260, 520, 520);
      gr = g2.createRadialGradient(mx - 6, my - 6, 2, mx, my, 24);
      gr.addColorStop(0, '#fffdf4'); gr.addColorStop(0.8, '#f3efe2'); gr.addColorStop(1, 'rgba(220,220,215,.9)');
      g2.fillStyle = gr; g2.beginPath(); g2.arc(mx, my, 24, 0, Math.PI * 2); g2.fill();
      g2.fillStyle = 'rgba(160,160,180,.12)';
      [[-7, -4, 5], [6, 5, 4], [-2, 9, 3]].forEach(([dx, dy, r]) => { g2.beginPath(); g2.arc(mx + dx, my + dy, r, 0, Math.PI * 2); g2.fill(); });
      // Stars
      for (const s of stars) {
        const tw = t ? 0.65 + 0.35 * Math.sin(t * 0.0012 * s.s + s.p) : 0.85;
        g2.globalAlpha = s.a * tw;
        g2.fillStyle = s.r > 1 ? '#ffe9c4' : '#dfe8ff';
        g2.beginPath(); g2.arc(s.x * W, s.y * H * 0.9, s.r, 0, Math.PI * 2); g2.fill();
      }
      g2.globalAlpha = 1;
    }

    /* ---------- Front layer: the torch ---------- */
    // Two front layers: each layer is its own stacking context, so the blend
    // mode sits on the layer itself (a child would only blend inside it)
    const dim = ctx.layer('nt-dim', 'front');
    const warm = ctx.layer('nt-warm', 'front');
    dim.classList.add('nt-torch', 'nt-dim');
    warm.classList.add('nt-torch', 'nt-warm');
    const light = { x: 0, y: 0, ready: false };
    function townBox() {
      const h = ctx.hero.getBoundingClientRect(), r = ctx.townWrap.getBoundingClientRect();
      return { x: r.left - h.left, y: r.top - h.top, w: r.width, h: r.height };
    }
    function setLight(x, y) {
      for (const el of [dim, warm]) {
        el.style.setProperty('--lx', x.toFixed(1) + 'px');
        el.style.setProperty('--ly', y.toFixed(1) + 'px');
      }
    }
    // Windows near the torch switch on (own class, so the random toggler is untouched)
    let nearAt = 0;
    function lightNear(x, y) {
      if (!svg || !winPts.length) return;
      const m = svg.getScreenCTM();
      if (!m) return;
      const h = ctx.hero.getBoundingClientRect();
      const R = 120, R2 = R * R;
      for (let i = 0; i < wins.length; i++) {
        const q = new DOMPoint(winPts[i][0], winPts[i][1]).matrixTransform(m);
        const dx = q.x - h.left - x, dy = q.y - h.top - y;
        wins[i].classList.toggle('nt-near', dx * dx + dy * dy < R2);
      }
    }

    /* ---------- Headlights on the roads (inside the town SVG, under the buildings) ---------- */
    const ground = svg && svg.querySelector('g.ground');
    let carsG = null, pool = null;
    const cars = [];
    if (ground) {
      // Warm pool of light on the ground around the AI OS works
      const ai = ctx.stops.find((st) => st.id === 'aios');
      if (ai && ai.bx !== undefined) {
        const B = [0, 5, 10], [px, py] = ctx.iso(B[ai.bx] + 2, B[ai.by] + 2, 0);
        pool = document.createElementNS(NS, 'ellipse');
        pool.setAttribute('class', 'nt-pool');
        pool.setAttribute('cx', px); pool.setAttribute('cy', py);
        pool.setAttribute('rx', 190); pool.setAttribute('ry', 95);
        pool.setAttribute('fill', 'url(#ntPool)');
        ground.appendChild(pool);
      }
      carsG = document.createElementNS(NS, 'g');
      carsG.setAttribute('class', 'nt-cars');
      ground.appendChild(carsG);
      const spec = [
        ['x', 4, 1, 0.0, 0.55], ['x', 4, -1, 6.5, 0.45], ['x', 9, 1, 9.0, 0.4], ['x', 9, -1, 2.0, 0.5],
        ['y', 4, 1, 3.0, 0.5], ['y', 4, -1, 11.0, 0.42], ['y', 9, 1, 7.5, 0.48], ['y', 9, -1, 0.5, 0.56],
      ];
      for (const [axis, line, dir, t, v] of spec) {
        const el = document.createElementNS(NS, 'g');
        el.setAttribute('class', 'nt-car');
        const ang = axis === 'x' ? 26.57 : 153.43;
        el.innerHTML = `<g transform="rotate(${dir > 0 ? ang : ang + 180})"><ellipse class="nt-beam" cx="11" cy="0" rx="15" ry="5.5" fill="url(#ntBeam)"/><ellipse cx="-7" cy="0" rx="4" ry="2.4" fill="url(#ntTail)"/><circle cx="1" cy="-1.4" r="1.2" fill="#fff6dc"/><circle cx="1" cy="1.4" r="1.2" fill="#fff6dc"/></g>`;
        carsG.appendChild(el);
        cars.push({ el, axis, line, dir, t, v });
      }
    }
    const N = 14;
    function placeCars() {
      for (const c of cars) {
        const lane = c.line + (c.dir > 0 ? 0.68 : 0.32);
        const gx = c.axis === 'x' ? c.t : lane, gy = c.axis === 'x' ? lane : c.t;
        const [x, y] = ctx.iso(gx, gy, 0.05);
        const fade = Math.max(0, Math.min(1, c.t / 1.2, (N - c.t) / 1.2));
        c.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
        c.el.setAttribute('opacity', fade.toFixed(2));
      }
    }

    /* ---------- Loop ---------- */
    size();
    const onResize = () => { size(); if (ctx.reduced) still(); };
    window.addEventListener('resize', onResize);
    cleanups.push(() => window.removeEventListener('resize', onResize));

    function idleSpot(t) {
      const b = townBox();
      return {
        x: b.x + b.w * (0.5 + 0.28 * Math.sin(t * 0.00011)),
        y: b.y + b.h * (0.48 + 0.2 * Math.sin(t * 0.00017 + 1.3)),
      };
    }
    function still() {
      const b = townBox();
      const x = b.x + b.w * 0.52, y = b.y + b.h * 0.42;
      setLight(x, y); drawSky(0); placeCars(); lightNear(x, y);
    }

    let last = 0, skyAt = 0, wasVisible = true;
    function frame(t) {
      raf = requestAnimationFrame(frame);
      const vis = ctx.isHeroVisible();
      if (vis !== wasVisible) { root.classList.toggle('nt-idle', !vis); wasVisible = vis; }
      if (!vis) { last = t; return; }
      const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
      // Torch: ease towards the pointer, or drift on its own
      const p = ctx.pointer;
      const target = p.active ? { x: p.px, y: p.py } : idleSpot(t);
      if (!light.ready) { light.x = target.x; light.y = target.y; light.ready = true; }
      const k = 1 - Math.exp(-dt * (p.active ? 5 : 1.6));
      light.x += (target.x - light.x) * k; light.y += (target.y - light.y) * k;
      setLight(light.x, light.y);
      if (t - nearAt > 120) { nearAt = t; lightNear(light.x, light.y); }
      // Cars
      for (const c of cars) { c.t += c.dir * c.v * dt; if (c.t > N) c.t -= N; if (c.t < 0) c.t += N; }
      placeCars();
      // Stars at about 30 fps
      if (t - skyAt > 33) { skyAt = t; drawSky(t); }
    }

    if (ctx.reduced) still();
    else raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      cleanups.forEach((f) => f());
      root.classList.remove('nt-idle');
      if (carsG) carsG.remove();
      if (pool) pool.remove();
      wins.forEach((w) => w.classList.remove('nt-near'));
    };
  }
})();
