/* Theme "pixel" (Pixel game): a crisp pixel-art town you can walk around.
   - The town is pixelated by an SVG filter (#pxTown) on the ground and on every
     building. mount() tunes the filter so one art pixel is exactly 3 CSS px and
     lands on whole device pixels. Icons and the mini-map use #pxUI (fixed 3 px).
   - Pixel people (2-frame walk) replace the agent dots; a chimney puffs smoke.
   - A bouncing corner-bracket cursor sits on a building. Arrow keys / WASD move
     it (only while a building has focus or the pointer is over the town),
     Enter or Space opens it. It follows mouse hover with a small hop.
   16-colour palette:
   ink #1a1c2c · slate #333c57 · steel #566c86 · mist #94b0c2 · cream #f4efe1
   white #fffcf4 · sun #ffcd75 · orange #ef7d57 (accent) · berry #c2485e
   earth #8a5a44 · green #38b764 · lime #a7d36a · teal #257179 · blue #3b5dc9
   sky #73bff0 · sand #d9b382 */
(() => {
  'use strict';
  const K = {
    ink: '#1a1c2c', slate: '#333c57', steel: '#566c86', mist: '#94b0c2', cream: '#f4efe1',
    white: '#fffcf4', sun: '#ffcd75', orange: '#ef7d57', berry: '#c2485e', earth: '#8a5a44',
    green: '#38b764', lime: '#a7d36a', teal: '#257179', blue: '#3b5dc9', sky: '#73bff0', sand: '#d9b382',
  };
  // One pixelate filter: sample one dot per cell, then grow it to fill the cell.
  // region: the whole town in user units for #pxTown (the sample grid must sit inside every
  // building's filter region), the element box for #pxUI.
  const pxFilter = (id, B, D, r, region) => `<filter id="${id}" color-interpolation-filters="sRGB" ${region || 'x="-12%" y="-12%" width="124%" height="124%"'}>` +
    `<feFlood data-px="dot" x="${r}" y="${r}" width="${D}" height="${D}" flood-color="#000" result="dot"/>` +
    `<feComposite data-px="cell" in="dot" in2="dot" operator="over" x="0" y="0" width="${B}" height="${B}" result="cell"/>` +
    `<feTile in="cell" result="grid"/>` +
    `<feComposite in="SourceGraphic" in2="grid" operator="in" result="samples"/>` +
    `<feMorphology data-px="grow" in="samples" operator="dilate" radius="${r}"/></filter>`;

  // App routes for the agents (grid units), copied so the sprites walk the same roads
  const ROUTES = [
    [[4.5, 4.5], [9.5, 4.5], [9.5, 9.5], [4.5, 9.5], [4.5, 4.5]],
    [[0.2, 4.5], [13.8, 4.5]],
    [[9.5, 0.2], [9.5, 13.8]],
    [[4.5, 13.8], [4.5, 0.2]],
    [[13.8, 9.5], [0.2, 9.5]],
    [[4.5, 0.2], [4.5, 9.5], [13.8, 9.5]],
    [[9.5, 13.8], [9.5, 4.5], [0.2, 4.5]],
  ];
  // 3 x 5 sprite, two walk frames. h head, s shirt, l legs
  // 4 x 6 sprite, two walk frames. r hair, h face, s shirt, l legs
  const FRAMES = [['.rr.', '.hh.', 'ssss', '.ss.', '.ll.', 'l..l'], ['.rr.', '.hh.', 'ssss', '.ss.', '.ll.', '.ll.']];
  const SW = 4, SH = 6;
  const SHIRTS = [K.orange, K.blue, K.teal, K.berry, K.sun, K.orange, K.green, K.blue, K.orange];
  const HEADS = [K.sand, K.earth, K.sand, K.earth, K.sand, K.earth, K.sand, K.sand, K.earth];
  const DIRS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] };

  TownThemes.register({
    id: 'pixel',
    name: 'Pixel game',
    line: 'A crisp pixel-art town you can walk around',
    palette: {
      accent: K.orange,
      stops: {
        build: K.sun, grow: K.sky, design: K.berry, data: K.mist, care: K.green,
        aios: K.slate, how: K.sun, work: K.sand, about: K.white, talk: K.blue,
      },
      shade: { top: 0.2, left: -0.04, right: -0.3, roofBack: 0.12, roofEnd: -0.3, roofFront: 0 },
      halo: K.white,
      ground: { top: K.lime, left: K.earth, right: '#5e3d30', mini: K.lime },
      road: { fill: K.steel, how: K.sun, howCross: K.sand, line: K.white, lineOpacity: 1 },
      plate: { fill: K.cream, aios: K.mist, about: K.cream },
      tree: { leaf: K.green, leaf2: K.green, trunk: K.earth, shadow: 'rgba(26,28,44,.22)', highlight: 0.3 },
      win: { left: K.sky, right: K.blue },
      metal: K.slate,
      milestone: { post: K.ink, sign: K.ink, text: K.white, shadow: 'rgba(26,28,44,.25)' },
      agent: { core: K.white },
      mini: { how: K.ink, hereRing: K.white },
      details: {
        build: { skylight: K.sky, crate: K.earth, crateTop: K.sand },
        grow: { winLeft: K.white, winRight: K.blue },
        design: { winLeft: K.white, winRight: K.cream, roof: K.earth, dormer: K.sky },
        data: { winLeft: K.white, winRight: K.sky, dome: K.white, domeShade: K.cream, slit: K.slate, scope: K.slate },
        care: { sign: K.white, cross: K.berry, roofBox: K.lime, van: K.white, vanWindow: K.sky, vanStripe: K.berry },
        aios: { door: K.ink, top: K.steel, glowTop: K.sun, glowTopSide: K.orange, coreInner: K.sun },
        work: { columns: K.cream, band: K.ink, winRight: K.cream, board: K.ink, boardFace: K.white, boardBlue: K.blue },
        about: { roof: K.berry, door: K.earth, winLeft: K.sky, winRight: K.blue, fence: K.white },
        talk: { winLeft: K.sky, winRight: K.white, door: K.white },
        vault: { body: K.slate, door: K.steel, shelf: K.cream, plate: K.sand },
      },
    },
    art: {
      // #pxTown is tuned at mount; #pxUI is for HTML boxes (icons, mini-map): 3 CSS px cells
      defs: pxFilter('pxTown', 3.4, 1.1, 1.1, 'filterUnits="userSpaceOnUse" x="-490" y="-260" width="980" height="800"') + pxFilter('pxUI', 3, 1, 1),
    },
    fonts: ['https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@400..700&family=Silkscreen:wght@400;700&display=swap'],

    mount(ctx) {
      const { svg, hero, townWrap } = ctx;
      const NS = 'http://www.w3.org/2000/svg';
      const offs = [];
      const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); offs.push(() => el.removeEventListener(ev, fn, opt)); };
      const townArt = svg.querySelector('.town-art');
      let raf = 0, timer = 0;

      /* ---------- Pixel grid: 3 CSS px per art pixel, on whole device pixels ---------- */
      const grid = { B: 3.4, x0: 0, y0: 0, s: 1 };
      function tuneFilter() {
        const m = svg.getScreenCTM();
        if (!m || !m.a) return;
        const dpr = window.devicePixelRatio || 1;
        const Bdev = Math.max(2, Math.round(3 * dpr));
        const D = Bdev % 2 === 0 ? 2 : 1, r = (Bdev - D) / 2;
        const u = 1 / (m.a * dpr); // user units per device pixel
        const ex = m.e * dpr, fy = m.f * dpr;
        grid.B = Bdev * u; grid.s = m.a;
        grid.x0 = (Math.ceil(ex) - ex) * u; grid.y0 = (Math.ceil(fy) - fy) * u;
        const f = document.getElementById('pxTown');
        if (!f) return;
        const set = (el, a) => { if (el) Object.entries(a).forEach(([k, v]) => el.setAttribute(k, v)); };
        set(f.querySelector('[data-px="dot"]'), { x: grid.x0 + r * u, y: grid.y0 + r * u, width: D * u, height: D * u });
        set(f.querySelector('[data-px="cell"]'), { x: grid.x0, y: grid.y0, width: grid.B, height: grid.B });
        set(f.querySelector('[data-px="grow"]'), { radius: (r + 0.02) * u });
      }
      const snapX = (v) => grid.x0 + Math.round((v - grid.x0) / grid.B) * grid.B;
      const snapY = (v) => grid.y0 + Math.round((v - grid.y0) / grid.B) * grid.B;

      /* ---------- Walking people (under the buildings, on the grid) ---------- */
      const sprG = document.createElementNS(NS, 'g');
      sprG.setAttribute('class', 'px-sprites');
      sprG.setAttribute('shape-rendering', 'crispEdges');
      const agentsG = svg.querySelector('#agents');
      if (agentsG) agentsG.after(sprG); else if (townArt) townArt.prepend(sprG);
      const fxG = document.createElementNS(NS, 'g');
      fxG.setAttribute('class', 'px-fx');
      fxG.setAttribute('shape-rendering', 'crispEdges');
      if (townArt) townArt.appendChild(fxG);

      const people = [];
      ROUTES.forEach((rt, i) => {
        const L = rt.slice(1).reduce((a, p, k) => a + Math.hypot(p[0] - rt[k][0], p[1] - rt[k][1]), 0);
        const n = i === 0 ? 3 : 1;
        for (let k = 0; k < n; k++) people.push({ rt, L, d: (L / n) * k + i * 1.7, v: 0.5 + (i % 3) * 0.12, pp: rt.length === 2, dir: 1, f: (i + k) % 2 });
      });
      const at = (rt, d) => {
        for (let i = 1; i < rt.length; i++) {
          const L = Math.hypot(rt[i][0] - rt[i - 1][0], rt[i][1] - rt[i - 1][1]);
          if (d <= L) { const t = d / L; return [rt[i - 1][0] + (rt[i][0] - rt[i - 1][0]) * t, rt[i - 1][1] + (rt[i][1] - rt[i - 1][1]) * t]; }
          d -= L;
        }
        return rt[rt.length - 1];
      };
      let sprEls = [];
      function buildSprites() {
        const B = grid.B;
        const frame = (rows, i) => rows.map((row, y) => [...row].map((c, x) => {
          if (c === '.') return '';
          const fill = c === 'h' ? HEADS[i % HEADS.length] : c === 'r' ? (i % 3 === 1 ? K.earth : K.ink) : c === 's' ? SHIRTS[i % SHIRTS.length] : K.slate;
          return `<rect x="${(x * B).toFixed(2)}" y="${(y * B).toFixed(2)}" width="${B.toFixed(2)}" height="${B.toFixed(2)}" fill="${fill}"/>`;
        }).join('')).join('');
        sprG.innerHTML = people.map((p, i) => `<g class="px-spr"><rect x="0" y="${(SH * B).toFixed(2)}" width="${(SW * B).toFixed(2)}" height="${B.toFixed(2)}" fill="${K.ink}" opacity=".22"/>` +
          `<g class="fa">${frame(FRAMES[0], i)}</g><g class="fb" visibility="hidden">${frame(FRAMES[1], i)}</g></g>`).join('');
        sprEls = [...sprG.children].map((g) => ({ g, a: g.children[1], b: g.children[2] }));
      }
      function placeSprites() {
        const B = grid.B;
        people.forEach((p, i) => {
          const [gx, gy] = at(p.rt, ((p.d % p.L) + p.L) % p.L);
          const [x, y] = ctx.iso(gx, gy, 0);
          const e = sprEls[i];
          if (!e) return;
          e.g.setAttribute('transform', `translate(${snapX(x - (SW / 2) * B).toFixed(2)} ${snapY(y - (SH + 0.5) * B).toFixed(2)})`);
          e.a.setAttribute('visibility', p.f ? 'hidden' : 'visible');
          e.b.setAttribute('visibility', p.f ? 'visible' : 'hidden');
        });
      }

      /* ---------- Chimney smoke (about house) ---------- */
      const chimney = svg.querySelector('.bld[data-stop="about"] .chimney');
      const puffs = [0, 6, 12].map((k) => ({ k }));
      const LIFE = 18;
      function drawSmoke() {
        if (!chimney) return;
        const b = chimney.getBBox(), B = grid.B;
        const cx = b.x + b.width / 2, top = b.y;
        fxG.innerHTML = puffs.map((p) => {
          const t = p.k % LIFE;
          const size = t < 6 ? 3 : t < 12 ? 2 : 1;
          const x = snapX(cx - 1.5 * B + Math.floor(t / 3) * B);
          const y = snapY(top - 3 * B - t * B * 0.8);
          const op = t < 10 ? 0.95 : t < 15 ? 0.7 : 0.45;
          const r = (dx, dy, w, h, fill) => `<rect x="${(x + dx * B).toFixed(2)}" y="${(y + dy * B).toFixed(2)}" width="${(w * B).toFixed(2)}" height="${(h * B).toFixed(2)}" fill="${fill}" opacity="${op}"/>`;
          if (size === 3) return r(0, 1, 3, 1, K.steel) + r(1, 0, 1, 3, K.steel) + r(1, 1, 1, 1, K.mist) + r(1, 0, 1, 1, K.mist);
          return r(0, 0, size, size, K.steel) + (size === 2 ? r(0, 0, 1, 1, K.mist) : '');
        }).join('');
      }

      /* ---------- Selection cursor ---------- */
      const front = ctx.layer('px-front', 'front');
      front.innerHTML = '<div class="px-cur"><div class="px-hop"><i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i></div></div>';
      const cur = front.firstElementChild, hop = cur.firstElementChild;
      let boxes = new Map();
      let sel = 'aios';
      function measure() {
        const m = svg.getScreenCTM();
        if (!m) return;
        const h = hero.getBoundingClientRect();
        boxes = new Map();
        ctx.buildings.forEach((g, id) => {
          const parts = id === 'how' ? [...g.querySelectorAll('.ms-sign, .ms-post')]
            : [...(g.querySelector('.lift') || g).children].filter((el) => !el.matches('.plate, .tree'));
          let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
          parts.forEach((el) => {
            let b; try { b = el.getBBox(); } catch { return; }
            if (!b.width && !b.height) return;
            x1 = Math.min(x1, b.x); y1 = Math.min(y1, b.y); x2 = Math.max(x2, b.x + b.width); y2 = Math.max(y2, b.y + b.height);
          });
          if (!isFinite(x1)) return;
          const p1 = new DOMPoint(x1, y1).matrixTransform(m), p2 = new DOMPoint(x2, y2).matrixTransform(m);
          const b = { x: p1.x - h.left, y: p1.y - h.top, w: p2.x - p1.x, h: p2.y - p1.y };
          b.cx = b.x + b.w / 2; b.cy = b.y + b.h / 2;
          boxes.set(id, b);
        });
      }
      function place(withHop) {
        const b = boxes.get(sel), g = ctx.buildings.get(sel);
        if (!b || !g) return;
        const lifted = g.matches(':hover') || g.matches(':focus-visible');
        const dy = lifted ? -(sel === 'how' ? 5 : 9) * grid.s : 0;
        const pad = 8, q = (v) => Math.round(v / 3) * 3; // keep the frame on a 3 px grid
        cur.style.transform = `translate(${q(b.x - pad)}px, ${q(b.y - pad + dy)}px)`;
        cur.style.width = q(b.w + pad * 2) + 'px';
        cur.style.height = q(b.h + pad * 2) + 'px';
        cur.classList.add('on');
        if (withHop && !ctx.reduced) { hop.classList.remove('hop'); void hop.offsetWidth; hop.classList.add('hop'); }
      }
      const choose = (id, withHop) => { const moved = id !== sel; sel = id; place(withHop && moved); };
      ctx.buildings.forEach((g, id) => {
        on(g, 'pointerenter', (e) => { if (e.pointerType !== 'touch') choose(id, true); });
        on(g, 'pointerleave', () => setTimeout(() => place(false), 0));
        on(g, 'focus', () => choose(id, true));
        on(g, 'blur', () => setTimeout(() => place(false), 0));
      });
      function neighbour(id, [dx, dy]) {
        const a = boxes.get(id);
        if (!a) return id;
        let best = id, score = Infinity;
        boxes.forEach((b, k) => {
          if (k === id) return;
          const vx = b.cx - a.cx, vy = b.cy - a.cy, len = Math.hypot(vx, vy);
          const cos = (vx * dx + vy * dy) / len;
          if (cos < 0.38) return; // about 68 degrees either side
          const s = len * (1 + 2.2 * (1 - cos));
          if (s < score) { score = s; best = k; }
        });
        return best;
      }

      /* ---------- Keys: only while a building has focus or the pointer is over the town ---------- */
      let overTown = false;
      on(townWrap, 'pointerenter', () => { overTown = true; });
      on(townWrap, 'pointerleave', () => { overTown = false; });
      on(document, 'keydown', (e) => {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
        if (window.innerWidth < 760 || document.body.classList.contains('zooming')) return;
        const ae = document.activeElement;
        const onBld = !!(ae && svg.contains(ae) && ae.classList.contains('bld'));
        if (!onBld && !overTown) return;
        if (!onBld && ae && ae.matches && ae.matches('input, textarea, select, [contenteditable], [contenteditable] *')) return;
        const dir = DIRS[e.key] || (e.key.length === 1 && !e.shiftKey ? DIRS[e.key.toLowerCase()] : null);
        if (dir) {
          e.preventDefault();
          const next = neighbour(sel, dir);
          const g = ctx.buildings.get(next);
          if (g) { sel = next; g.focus({ preventScroll: true }); place(true); }
          return;
        }
        // Enter / Space with nothing else focused: open the building under the cursor
        if ((e.key === 'Enter' || e.key === ' ') && !onBld && (!ae || ae === document.body)) {
          e.preventDefault();
          const g = ctx.buildings.get(sel);
          if (g) g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
      });

      /* ---------- Control hint ---------- */
      const hint = document.getElementById('hint');
      let keys = null;
      if (hint) {
        keys = document.createElement('span');
        keys.className = 'px-keys';
        keys.innerHTML = '<span class="px-group"><kbd>←</kbd><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd> Move</span><span class="px-sep" aria-hidden="true">·</span><span class="px-group"><kbd>Enter</kbd> Open</span>';
        hint.appendChild(keys);
      }

      /* ---------- HUD: the XP-style bar under the dashboard stat fills to "n of N" ---------- */
      const statN = document.getElementById('statN'), statOf = document.getElementById('statOf');
      const statBox = statN && statN.parentElement;
      let mo = null;
      if (statBox && statOf) {
        const xp = () => {
          const of = parseFloat((statOf.textContent || '').replace(/[^0-9.]/g, ''));
          const n = parseFloat((statN.textContent || '').replace(/[^0-9.]/g, '')) || 0;
          statBox.classList.toggle('px-xp', of > 0);
          if (of > 0) statBox.style.setProperty('--px-xp', Math.max(0, Math.min(1, n / of)).toFixed(3));
        };
        mo = new MutationObserver(xp);
        mo.observe(statBox, { childList: true, characterData: true, subtree: true });
        xp();
      }

      /* ---------- Layout and loop ---------- */
      function layout() {
        tuneFilter();
        buildSprites();
        placeSprites();
        drawSmoke();
        measure();
        place(false);
      }
      layout();
      timer = setTimeout(layout, 400); // after web fonts settle
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (raf !== -1) layout(); });
      let rq = 0;
      on(window, 'resize', () => { cancelAnimationFrame(rq); rq = requestAnimationFrame(layout); });

      if (!ctx.reduced) {
        const STEP = 1 / 8; // 8 steps a second, like a sprite game
        let last = 0, acc = 0;
        const frame = (t) => {
          raf = requestAnimationFrame(frame);
          if (!ctx.isHeroVisible()) { last = t; return; }
          acc += Math.min(0.2, (t - last) / 1000 || 0); last = t;
          if (acc < STEP) return;
          const dt = acc; acc = 0;
          people.forEach((p) => {
            if (p.pp) { p.d += p.dir * p.v * dt; if (p.d > p.L) { p.d = p.L; p.dir = -1; } if (p.d < 0) { p.d = 0; p.dir = 1; } } else p.d += p.v * dt;
            p.f = 1 - p.f;
          });
          placeSprites();
          puffs.forEach((p) => { p.k += 1; });
          drawSmoke();
        };
        raf = requestAnimationFrame(frame);
      }

      return () => {
        cancelAnimationFrame(raf); raf = -1;
        cancelAnimationFrame(rq);
        clearTimeout(timer);
        offs.forEach((f) => f());
        sprG.remove(); fxG.remove();
        if (keys) keys.remove();
        if (mo) mo.disconnect();
        if (statBox) { statBox.classList.remove('px-xp'); statBox.style.removeProperty('--px-xp'); }
      };
    },
  });
})();
