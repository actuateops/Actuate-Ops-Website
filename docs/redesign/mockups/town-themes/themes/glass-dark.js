/* Themes "glass-dark" and "glass-light": macOS-style glass over a warm,
   flowing wallpaper. This file holds the shared builder (window.GlassTown)
   and registers "glass-dark"; glass-light.js reuses the builder.

   What mount adds (all decorative, aria-hidden, removed on dispose):
   - .gl-wall: a fixed wallpaper behind the whole page, three SVG planes of
     folded silk petals (orange and amber top left, red-orange in the middle,
     magenta and purple low, near-black corners) plus a CSS vignette. Each
     plane is its own GPU layer, so scrolling never repaints it. With a fine
     pointer the planes drift in eased, slow parallax (deeper planes less).
   - g.gl-under inside the town SVG, right above the ground: warm
     reflections under every building, an orange pool under the AI OS works
     and a light on the frosted ground that follows the pointer.
   - layer "gl-sheen" (front, mix-blend soft-light): a specular spot that
     follows the pointer over the hero. Buildings near the pointer get
     brighter edges (--sh on each g.bld).
   - --mx / --my on the header, hero panel and the glass card under the
     pointer, so their sheen follows the pointer (CSS draws it).
   The loop runs only while something is still easing and the hero is on
   screen. Reduced motion or touch: one still frame, no listeners.
   Workaround: the contract has no hook under the buildings, so the g is
   added to the town SVG here and removed on dispose (mount re-adds it after
   every re-render). */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const IDS = ['build', 'grow', 'design', 'data', 'care', 'aios', 'work', 'about', 'talk', 'vault'];
  const BLOCK = [0, 5, 10];
  // Glass cards that catch the hover sheen (CSS paints it from --mx / --my)
  const CARDS = '.room, .module, .mode-card, .person, .form, .gallery .frame, .svc-jump, .next, .screen, .dash, .try, .stop > .wrap, .minimap, .items li, .kpi, .marker';

  /* ---------- Colour helpers ---------- */
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const B = rgb(b); return '#' + rgb(a).map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const stopsOf = (list) => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('');
  const lin = (id, v, list, user = '') => `<linearGradient id="${id}" x1="${v[0]}" y1="${v[1]}" x2="${v[2]}" y2="${v[3]}"${user}>${stopsOf(list)}</linearGradient>`;
  const rad = (id, list) => `<radialGradient id="${id}" cx="50%" cy="50%" r="50%">${stopsOf(list)}</radialGradient>`;

  /* ---------- Glass gradients for the town (art.defs) ----------
     Per building: top face (lit, diagonal), left face (inner light at the
     top edge fading down), right face (shaded), and a soft ground glow. */
  function townDefs(tints, G) {
    let s = '';
    for (const id of IDS) {
      const c = tints[id];
      s += lin(`gl-${id}-t`, [0, 0, 1, 1], [[0, mix(c, '#ffffff', G.top[0]), G.top[1]], [1, mix(c, G.deep, G.top[2]), G.top[3]]]);
      s += lin(`gl-${id}-l`, [0, 0, 0, 1], [[0, mix(c, '#ffffff', G.left[0]), G.left[1]], [0.3, mix(c, G.deep, G.left[2]), G.left[3]], [1, mix(c, G.deep, G.left[4]), G.left[5]]]);
      s += lin(`gl-${id}-r`, [0, 0, 0, 1], [[0, mix(c, '#ffffff', G.right[0]), G.right[1]], [0.3, mix(c, G.deep, G.right[2]), G.right[3]], [1, mix(c, G.deep, G.right[4]), G.right[5]]]);
      s += rad(`gl-${id}-g`, [[0, mix(c, '#ffffff', 0.2), G.glow], [1, c, 0]]);
    }
    s += rad('gl-light', [[0, '#ffffff', G.light], [0.45, G.lightTint, G.light * 0.4], [1, '#ffffff', 0]]);
    s += rad('gl-pool', [[0, G.pool, 0.9], [0.4, G.pool, 0.4], [1, G.pool, 0]]);
    return s;
  }

  /* ---------- Wallpaper ----------
     Petals sweep out from below the bottom-left corner. Each is a crescent
     (both edges bow the same way, the upper one more), filled with a
     gradient across its width, with a soft shadow cast on the petal behind
     and a thin lit edge, like folded silk. */
  function petal(O, T, up) {
    const dx = T[0] - O[0], dy = T[1] - O[1], L = Math.hypot(dx, dy);
    const nx = dy / L, ny = -dx / L; // normal pointing up-left
    const p = (t, w) => [(O[0] + dx * t + nx * w).toFixed(0), (O[1] + dy * t + ny * w).toFixed(0)];
    const j = (a) => a.join(',');
    const upper = `M${j(O)} C${j(p(0.22, up))} ${j(p(0.68, up * 1.02))} ${j(T)}`;
    const d = `${upper} C${j(p(0.72, up * 0.3))} ${j(p(0.3, up * 0.42))} ${j(O)}Z`;
    return { d, upper, a: p(0.48, up * 0.74), b: p(0.48, up * 0.2) };
  }
  function wallpaperHTML(W) {
    const O = [-320, 1380];
    const vb = 'viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"';
    const blur = (id, sd) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${sd}"/></filter>`;
    // Back plane: base colour and big glows
    let back = `<svg ${vb}><defs>${blur('glw-b1', 110)}</defs><rect x="-200" y="-200" width="2000" height="1400" fill="${W.base}"/><g filter="url(#glw-b1)">`;
    W.blobs.forEach(([cx, cy, r, c, o]) => { back += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}" opacity="${o}"/>`; });
    back += '</g></svg>';
    // Petal planes
    const plane = (list, key) => {
      let defs = blur(`glw-s${key}`, 34) + blur(`glw-e${key}`, 2.5), body = '';
      list.forEach((pt, i) => {
        const P = petal(O, pt.tip, pt.up), id = `glw-p${key}${i}`;
        defs += lin(id, [P.a[0], P.a[1], P.b[0], P.b[1]], [[0, pt.c[0], 1], [0.45, pt.c[1], 1], [1, pt.c[2], 1]], ' gradientUnits="userSpaceOnUse"');
        body += `<path d="${P.d}" fill="${W.shadow}" opacity="${W.shadowOp}" filter="url(#glw-s${key})" transform="translate(-18 -34)"/>`;
        body += `<path d="${P.d}" fill="url(#${id})"/>`;
        body += `<path d="${P.upper}" fill="none" stroke="${pt.edge || W.edge}" stroke-width="3" opacity="${W.edgeOp}" filter="url(#glw-e${key})"/>`;
      });
      return `<svg ${vb}><defs>${defs}</defs>${body}</svg>`;
    };
    return `<div class="gl-plane" data-depth="0.35">${back}</div>` +
      `<div class="gl-plane" data-depth="0.7">${plane(W.petals.slice(0, 2), 'm')}</div>` +
      `<div class="gl-plane" data-depth="1.15">${plane(W.petals.slice(2), 'f')}</div>` +
      `<div class="gl-vignette"></div>`;
  }

  /* ---------- Mount ---------- */
  function mountWith(cfg) {
    return function mount(ctx) {
      const { svg, reduced } = ctx;
      const offs = [];
      const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); offs.push(() => el.removeEventListener(ev, fn, o)); };
      const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
      const still = reduced || !fine;
      const touched = new Set(); // elements we set CSS vars on, cleaned on dispose
      const setVar = (el, k, v) => { el.style.setProperty(k, v); touched.add(el); };

      // 1. Wallpaper, fixed behind the page
      document.querySelectorAll('.gl-wall').forEach((el) => el.remove());
      const wall = document.createElement('div');
      wall.className = 'gl-wall';
      wall.setAttribute('aria-hidden', 'true');
      wall.innerHTML = wallpaperHTML(cfg.wall);
      document.body.prepend(wall);
      const planes = [...wall.querySelectorAll('.gl-plane')].map((el) => ({ el, d: +el.dataset.depth }));

      // 2. Under the buildings: reflections, AI OS pool, ground light
      let under = null, plight = null;
      const art = svg && svg.querySelector('.town-art');
      const ground = art && art.querySelector('.ground');
      const centers = [];
      if (ground) {
        under = document.createElementNS(NS, 'g');
        under.setAttribute('class', 'gl-under');
        under.setAttribute('aria-hidden', 'true');
        let s = '';
        ctx.stops.forEach((st) => {
          if (st.bx === undefined) return;
          const [x, y] = ctx.iso(BLOCK[st.bx] + 2, BLOCK[st.by] + 2, 0);
          centers.push({ id: st.id, x, y, g: ctx.buildings.get(st.id), sh: -1 });
          s += `<ellipse class="gl-refl" cx="${x}" cy="${y}" rx="${st.id === 'aios' ? 150 : 96}" ry="${st.id === 'aios' ? 75 : 48}" fill="url(#gl-${st.id === 'aios' ? 'pool' : st.id + '-g'})"${st.id === 'aios' ? ' data-pool="1"' : ''}/>`;
        });
        s += '<ellipse class="gl-plight" cx="0" cy="0" rx="210" ry="105" fill="url(#gl-light)"/>';
        under.innerHTML = s;
        ground.after(under);
        plight = under.querySelector('.gl-plight');
      }

      // 3. Specular spot over the hero (front layer, soft-light blend)
      const sheenLayer = ctx.layer('gl-sheen', 'front');
      sheenLayer.classList.add('gl-sheen-layer');
      const spot = document.createElement('div');
      spot.className = 'gl-spot';
      sheenLayer.appendChild(spot);

      const panel = document.getElementById('heroPanel');
      const top = document.getElementById('top');

      if (still) {
        // One still frame: light parked top left, nothing follows the pointer
        return () => { wall.remove(); if (under) under.remove(); };
      }

      /* Pointer-driven loop: eases the wallpaper, moves the lights, then stops */
      const cur = { x: 0, y: 0 }, tgt = { x: 0, y: 0 };
      let cx = -9999, cy = -9999, overHero = false, raf = 0, spotOn = 0, spotT = 0;
      const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
      on(window, 'pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        cx = e.clientX; cy = e.clientY;
        tgt.x = (cx / innerWidth) * 2 - 1; tgt.y = (cy / innerHeight) * 2 - 1;
        overHero = ctx.hero.contains(e.target);
        spotT = overHero ? 1 : 0;
        kick();
      }, { passive: true });
      on(document, 'pointerleave', () => { tgt.x = 0; tgt.y = 0; spotT = 0; overHero = false; kick(); });
      on(window, 'scroll', () => { if (ctx.isHeroVisible()) kick(); }, { passive: true });

      const sheenOn = (el) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        setVar(el, '--mx', (cx - r.left).toFixed(0) + 'px');
        setVar(el, '--my', (cy - r.top).toFixed(0) + 'px');
      };
      function frame() {
        raf = 0;
        if (!ctx.isHeroVisible() || document.body.classList.contains('zooming')) return; // idle
        const k = 0.045; // slow ease
        cur.x += (tgt.x - cur.x) * k; cur.y += (tgt.y - cur.y) * k;
        spotOn += (spotT - spotOn) * 0.12;
        for (const p of planes) p.el.style.transform = `translate3d(${(-cur.x * 18 * p.d).toFixed(2)}px, ${(-cur.y * 12 * p.d).toFixed(2)}px, 0)`;
        sheenOn(panel); sheenOn(top);
        // Hero lights
        const h = ctx.hero.getBoundingClientRect();
        spot.style.transform = `translate3d(${(cx - h.left).toFixed(0)}px, ${(cy - h.top).toFixed(0)}px, 0)`;
        spot.style.opacity = spotOn.toFixed(3);
        if (plight && svg.isConnected) {
          const m = svg.getScreenCTM();
          if (m) {
            const q = new DOMPoint(cx, cy).matrixTransform(m.inverse());
            plight.setAttribute('transform', `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`);
            plight.style.opacity = spotOn.toFixed(3);
            for (const c of centers) {
              if (!c.g) continue;
              const d = Math.hypot(q.x - c.x, (q.y - c.y) * 1.6);
              const v = Math.round(Math.max(0, 1 - d / 260) * spotOn * 20) / 20;
              if (v !== c.sh) { c.sh = v; setVar(c.g, '--sh', v); }
            }
          }
        }
        const moving = Math.abs(tgt.x - cur.x) + Math.abs(tgt.y - cur.y) > 0.002 || Math.abs(spotT - spotOn) > 0.01;
        if (moving) raf = requestAnimationFrame(frame);
      }

      /* Hover sheen on glass cards anywhere on the page (event-driven, no loop) */
      let cardRaf = 0, cardEvt = null;
      on(document, 'pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        cardEvt = e;
        if (cardRaf) return;
        cardRaf = requestAnimationFrame(() => {
          cardRaf = 0;
          let el = cardEvt.target && cardEvt.target.closest && cardEvt.target.closest(CARDS);
          let n = 0;
          while (el && n++ < 4) {
            const r = el.getBoundingClientRect();
            setVar(el, '--mx', (cardEvt.clientX - r.left).toFixed(0) + 'px');
            setVar(el, '--my', (cardEvt.clientY - r.top).toFixed(0) + 'px');
            el = el.parentElement && el.parentElement.closest(CARDS);
          }
        });
      }, { passive: true });

      return () => {
        cancelAnimationFrame(raf); cancelAnimationFrame(cardRaf);
        offs.forEach((f) => f());
        touched.forEach((el) => { el.style.removeProperty('--mx'); el.style.removeProperty('--my'); el.style.removeProperty('--sh'); });
        wall.remove();
        if (under) under.remove();
      };
    };
  }

  /* ---------- Builder shared by both glass themes ---------- */
  function make(o) {
    const tints = { ...o.stops, vault: o.vault };
    return {
      id: o.id, name: o.name, line: o.line,
      palette: o.palette,
      art: { defs: townDefs(tints, o.glass) },
      fonts: ['https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap'],
      mount: mountWith(o),
    };
  }
  window.GlassTown = { make, mix };

  /* ---------- Glass dark ---------- */
  const ACC = '#ee8a2b';
  const stops = {
    build: '#e9a256', grow: '#e07d4c', design: '#e47668', data: '#b58ad6', care: '#74b99a',
    aios: '#f08a2a', work: '#dcb276', about: '#e88a68', talk: '#8f92e0',
  };
  TownThemes.register(make({
    id: 'glass-dark',
    name: 'Glass dark',
    line: 'Smoky dark glass over a warm flowing wallpaper',
    stops,
    vault: '#d99a5a',
    glass: {
      deep: '#1a0a08',
      top: [0.18, 0.6, 0.45, 0.56],
      left: [0.14, 0.62, 0.48, 0.56, 0.72, 0.64],
      right: [0, 0.58, 0.62, 0.6, 0.82, 0.7],
      glow: 0.55, light: 0.42, lightTint: '#ffd3a6', pool: ACC,
    },
    wall: {
      base: '#0a0717',
      blobs: [[230, 90, 430, '#ffab3d', 0.95], [760, 470, 380, '#d9481e', 0.75], [1080, 900, 430, '#a0175c', 0.75], [1480, 1000, 330, '#4a1a7a', 0.7], [1500, 120, 260, '#0a0717', 1]],
      shadow: '#0b0310', shadowOp: 0.7, edge: '#ffe2b4', edgeOp: 0.55,
      petals: [
        { tip: [1040, -220], up: 560, c: ['#ffd27a', '#ffa23c', '#e66e1c'] },
        { tip: [1560, 40], up: 500, c: ['#ffb04e', '#ee7424', '#bf3f1a'] },
        { tip: [1820, 360], up: 450, c: ['#ff8a3e', '#d6401f', '#8e1a32'], edge: '#ffc08a' },
        { tip: [1840, 690], up: 400, c: ['#ec5a82', '#ab1f5c', '#5a0f46'], edge: '#ffb0c8' },
        { tip: [1760, 1000], up: 330, c: ['#9c56c6', '#5a2488', '#1e0d40'], edge: '#e0b8ff' },
      ],
    },
    palette: {
      accent: ACC,
      stops,
      halo: '#ff9a4a',
      ground: { top: '#3a1c16', left: '#2a120e', right: '#1e0c0a', mini: '#3a1c16' },
      road: { fill: '#201014', how: '#7a4420', howCross: '#8a4c22', line: '#ffe6d2', lineOpacity: 0.5 },
      plate: { fill: '#4a261c', aios: '#4a261c', about: '#4a261c' },
      tree: { leaf: '#f0a070', leaf2: '#e88a7a', trunk: '#c9a089', shadow: 'rgba(0,0,0,.25)', highlight: 0.35 },
      win: { left: '#ffe2c8', right: '#f2c7a8' },
      metal: '#f3d6c2',
      milestone: { post: '#f3d6c2', sign: '#26110c', text: '#fff1e6', shadow: 'rgba(0,0,0,.3)' },
      agent: { core: '#fff6ec' },
      mini: { how: '#fff1e6', hereRing: '#26110c' },
      details: {
        build: { skylight: '#ffe2c8', crate: '#c9843f', crateTop: '#e0a060' },
        grow: { winLeft: '#ffe2c8', winRight: '#f2c7a8' },
        design: { winLeft: '#ffe2c8', winRight: '#f2c7a8', roof: '#e47668', dormer: '#ffe2c8' },
        data: { winLeft: '#ffe2c8', winRight: '#f2c7a8', dome: '#d9c2f0', domeShade: '#a888c8', slit: '#26110c', scope: '#f3d6c2' },
        care: { sign: '#fff1e6', cross: '#3e9a75', roofBox: '#a8dcc2', van: '#fff1e6', vanWindow: '#8fa9bd', vanStripe: '#3e9a75' },
        aios: { door: '#1a0a08', top: '#f6a24a', glowTop: '#ffd2a0', glowTopSide: '#ffb06a', coreInner: '#fff1dc' },
        work: { columns: '#f0d2a8', band: '#26110c', winRight: '#ffe2c8', board: '#26110c', boardFace: '#fff1e6', boardBlue: '#8f92e0' },
        about: { roof: '#e88a68', door: '#3a1a10', winLeft: '#ffe2c8', winRight: '#f2c7a8', fence: '#ffe6d2' },
        talk: { winLeft: '#ffe2c8', winRight: '#f2c7a8', door: '#fff1e6' },
        vault: { body: '#d99a5a', door: '#8a4c22', shelf: '#ffe2c8', plate: '#4a261c' },
      },
    },
  }));
})();
