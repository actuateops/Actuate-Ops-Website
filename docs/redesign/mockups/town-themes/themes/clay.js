/* Theme "clay" (Clay 3D): the town as a soft, matte clay model lit from the
   top left. Rounded edges come from an SVG lighting filter (clayLit), every
   building gets a long blurred ground shadow, and the whole board tilts in
   3D towards the pointer on a spring. See ../THEMES.md. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const ACCENT = '#5b4bd6';
  // Heights of the buildings in z units (same as app.js) for shadow length
  const HEIGHT = { build: 2.4, grow: 7.6, design: 2.9, data: 3.9, care: 1.9, aios: 3.2, work: 2.8, about: 2.8, talk: 4.2 };
  const BLOCK = [0, 5, 10];

  // Rounded, top-left lit clay. Luminance works as a height map, so lighter
  // faces read as raised, edges get a soft specular rim and the outline is
  // eroded a little at the corners so it looks rounded.
  const lit = (id, blur, bump, scale, spec, soft) => `
    <filter id="${id}" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="${blur}" result="a"/>
      <feComponentTransfer in="a" result="mask"><feFuncA type="linear" slope="2.4" intercept="-0.7"/></feComponentTransfer>
      <feGaussianBlur in="SourceGraphic" stdDeviation="${soft}" result="soft"/>
      <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .3 .55 .15 0 0" result="lum"/>
      <feGaussianBlur in="lum" stdDeviation="${bump}" result="bump"/>
      <feDiffuseLighting in="bump" surfaceScale="${scale}" diffuseConstant="1.16" lighting-color="#fff" result="diff"><feDistantLight azimuth="225" elevation="60"/></feDiffuseLighting>
      <feSpecularLighting in="bump" surfaceScale="${scale}" specularConstant="${spec}" specularExponent="20" lighting-color="#fffaf2" result="spec"><feDistantLight azimuth="225" elevation="46"/></feSpecularLighting>
      <feComposite in="soft" in2="diff" operator="arithmetic" k1="1" result="shaded"/>
      <feComposite in="spec" in2="mask" operator="in" result="rim"/>
      <feComposite in="shaded" in2="rim" operator="arithmetic" k2="1" k3=".5" result="all"/>
      <feComposite in="all" in2="mask" operator="in"/>
    </filter>`;
  const defs = lit('clayLit', 1.4, 2.4, 4.5, 0.65, 0.6) +
    lit('clayGround', 1.6, 2.6, 3, 0.35, 0.4) +
    lit('clayIcon', 0.7, 1, 2.4, 0.5, 0.3) +
    `<filter id="clayShadow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="7"/></filter>
     <filter id="clayShadowSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="11"/></filter>
     <filter id="clayAO" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
     <filter id="clayBoard" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="22"/></filter>`;

  TownThemes.register({
    id: 'clay',
    name: 'Clay 3D',
    line: 'Soft, rounded buildings like a 3D model',
    palette: {
      accent: ACCENT,
      stops: {
        build: '#f5d98c', grow: '#a9cdf2', design: '#f6b9a0', data: '#cbb8ee', care: '#a6dcc3',
        aios: '#7d70d8', work: '#f4eadb', about: '#f3b3a6', talk: '#93b8ea',
      },
      shade: { top: 0.3, left: -0.02, right: -0.14, roofBack: 0.18, roofEnd: -0.12, roofFront: 0.06 },
      halo: '#fffaf3',
      ground: { top: '#dcefe2', left: '#c7e2d1', right: '#b3d4c0', mini: '#e1f1e6' },
      road: { fill: '#ece5f2', how: '#fbd8c6', howCross: '#f8ccb6', line: '#ffffff', lineOpacity: 1 },
      plate: { fill: '#fbf6ee', aios: '#f1ecfa', about: '#fdf1ea' },
      tree: { leaf: '#93d3ac', leaf2: '#b8e2a0', trunk: '#d6b296', shadow: 'rgba(70,60,110,.16)', highlight: 0.3 },
      win: { left: '#eef3fb', right: '#d9e3f4' },
      metal: '#6a6290',
      milestone: { post: '#4a4266', sign: '#2a2540', text: '#ffffff', shadow: 'rgba(70,60,110,.18)' },
      agent: { core: '#ffffff' },
      mini: { how: '#2a2540', hereRing: '#ffffff' },
      details: {
        build: { skylight: '#e4f0fb', crate: '#e9b38a', crateTop: '#f2c9a6' },
        grow: { winLeft: '#eef5fd', winRight: '#cfe0f4' },
        design: { winLeft: '#fdf0ea', winRight: '#f2dcd3', roof: '#e98f78', dormer: '#e8f3fb' },
        data: { winLeft: '#f3effb', winRight: '#dcd3f2', dome: '#fbf9ff', domeShade: '#e6def6', slit: '#6a6290', scope: '#6a6290' },
        care: { sign: '#ffffff', cross: '#3f9e78', roofBox: '#e3f4ea', van: '#ffffff', vanWindow: '#bcd2e6', vanStripe: '#3f9e78' },
        aios: { door: '#3a3268', top: '#9a8fe6', glowTop: '#ffe39a', glowTopSide: '#f5cf7a', glow: '#ffd86b', core: '#ffd86b', coreInner: '#fff4cf' },
        work: { columns: '#e6d6bb', band: '#6a6290', winRight: '#efe3cc', board: '#6a6290', boardFace: '#fffaf2', boardBlue: '#a9cdf2' },
        about: { roof: '#d98a7a', door: '#9c6a5c', winLeft: '#fff6e6', winRight: '#f6e4cb', fence: '#ffffff' },
        talk: { winLeft: '#eef4fd', winRight: '#c7d9f3', door: '#f5f9ff' },
        vault: { body: '#7d70d8', door: '#9a8fe6', shelf: '#f4eadb', plate: '#fbf6ee' },
      },
    },
    art: { defs },
    fonts: ['https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Plus+Jakarta+Sans:wght@400..700&display=swap'],

    mount(ctx) {
      const { svg, townWrap, hero, pointer } = ctx;
      if (!svg) return () => {};
      const P = ctx.iso;
      const el = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
      const pts = (a) => a.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      const added = [], moved = [];
      let defsEl = svg.querySelector('defs');
      if (!defsEl) { defsEl = el('defs', {}); svg.prepend(defsEl); added.push(defsEl); }

      // 1. A big soft shadow under the whole board
      const art = svg.querySelector('.town-art');
      const ground = svg.querySelector('.ground');
      if (art && ground) {
        const N = 14, d = 1.2;
        const board = el('g', { class: 'clay-board-sh' });
        board.appendChild(el('polygon', { points: pts([P(0 + d, 0 + d, -2), P(N + d, 0 + d, -2), P(N + d, N + d, -2), P(0 + d, N + d, -2)]), fill: 'rgba(80,62,120,.22)', filter: 'url(#clayBoard)' }));
        art.insertBefore(board, ground);
        added.push(board);
      }

      // 2. Each building: plate stays on the ground, then a contact shadow and a
      //    long soft shadow cast to the bottom right, then the building (.lift)
      ctx.buildings.forEach((g, id) => {
        if (id === 'how' || !(id in HEIGHT)) return;
        const st = ctx.stops.find((s) => s.id === id);
        const lift = g.querySelector(':scope > .lift');
        if (!st || !lift) return;
        const x = BLOCK[st.bx], y = BLOCK[st.by];
        const base = el('g', { class: 'clay-base' });
        const plate = lift.querySelector(':scope > g.plate');
        if (plate) { moved.push([plate, lift, plate.nextSibling]); base.appendChild(plate); }
        const x0 = x + 0.7, x1 = x + 3.3, y0 = y + 0.7, y1 = y + 3.3;
        const L = Math.min(2.4, 0.5 + HEIGHT[id] * 0.24);
        const gid = `clayShGrad-${id}`;
        const a = P(x1, (y0 + y1) / 2), b = P(x1 + L, (y0 + y1) / 2);
        const grad = el('linearGradient', { id: gid, gradientUnits: 'userSpaceOnUse', x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
        grad.appendChild(el('stop', { offset: '0', 'stop-color': '#4b3c78', 'stop-opacity': '.42' }));
        grad.appendChild(el('stop', { offset: '1', 'stop-color': '#4b3c78', 'stop-opacity': '0' }));
        defsEl.appendChild(grad); added.push(grad);
        const sh = el('g', { class: 'clay-sh' });
        const inner = el('g', { class: 'clay-sh-in' });
        inner.appendChild(el('polygon', { class: 'clay-sh-long', points: pts([P(x0, y0), P(x1 + L, y0 + L * 0.25), P(x1 + L, y1 + L * 0.25), P(x0, y1)]), fill: `url(#${gid})`, filter: 'url(#clayShadow)' }));
        inner.appendChild(el('polygon', { class: 'clay-sh-ao', points: pts([P(x0 + 0.1, y0 + 0.1), P(x1 + 0.15, y0 + 0.1), P(x1 + 0.15, y1 + 0.15), P(x0 + 0.1, y1 + 0.15)]), fill: 'rgba(60,45,100,.26)', filter: 'url(#clayAO)' }));
        sh.appendChild(inner);
        base.appendChild(sh);
        g.insertBefore(base, lift);
        added.push(base);
      });

      // 3. Tilt: spring towards the pointer, gentle sway when idle
      let raf = 0, last = 0;
      let rx = 0, ry = 0, vx = 0, vy = 0;
      let heroRect = hero.getBoundingClientRect();
      const onResize = () => { heroRect = hero.getBoundingClientRect(); };
      window.addEventListener('resize', onResize);
      const apply = () => {
        townWrap.style.transform = `perspective(1500px) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;
        // shadows move opposite to the tilt, as if the light stays put
        svg.style.setProperty('--clay-sx', `${(-ry * 2.2).toFixed(2)}px`);
        svg.style.setProperty('--clay-sy', `${(rx * 1.8).toFixed(2)}px`);
      };
      const frame = (t) => {
        raf = requestAnimationFrame(frame);
        if (!ctx.isHeroVisible()) { last = 0; return; }
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
        let txr, tyr;
        if (pointer.active && heroRect.width) {
          const nx = Math.max(-1, Math.min(1, (pointer.px / heroRect.width) * 2 - 1));
          const ny = Math.max(-1, Math.min(1, (pointer.py / heroRect.height) * 2 - 1));
          tyr = nx * 7; txr = -ny * 5;
        } else {
          tyr = Math.sin(t / 2600) * 2.2; txr = Math.cos(t / 3400) * 1.4;
        }
        // spring: stiff enough to follow, a little underdamped so it settles with a wobble
        const k = 60, c = 11;
        vx += ((txr - rx) * k - vx * c) * dt; vy += ((tyr - ry) * k - vy * c) * dt;
        rx += vx * dt; ry += vy * dt;
        apply();
      };
      townWrap.classList.add('clay-tilt');
      if (ctx.reduced) apply();
      else raf = requestAnimationFrame(frame);

      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', onResize);
        townWrap.classList.remove('clay-tilt');
        townWrap.style.transform = '';
        svg.style.removeProperty('--clay-sx'); svg.style.removeProperty('--clay-sy');
        moved.forEach(([plate, lift]) => { if (lift.isConnected) lift.prepend(plate); });
        added.forEach((n) => n.remove());
      };
    },
  });
})();
