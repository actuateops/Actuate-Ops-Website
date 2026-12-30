/* Theme "paper" (Paper cut): the town as a layered paper-cut diorama printed
   in risograph colours. Every building, plate and tree is a separate sheet of
   card with its own soft drop shadow and a thin misregistered colour edge.
   The sheets shift in parallax with the pointer (ground least, tall buildings
   most, trees more), shadows move the other way, and the board sways gently
   when nobody points. See ../THEMES.md. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const ACCENT = '#b8492b'; // terracotta (same as --accent in paper.css)
  const SHADOW = '#3a2614'; // warm brown shadow, like light through a window onto card
  const MISREG = '#d9776a'; // dusty pink plate peeking out, like a riso print a hair off
  // Building heights in z units (same as app.js): taller sheets sit higher in the stack
  const HEIGHT = { build: 2.4, grow: 7.6, design: 2.9, data: 3.9, care: 1.9, aios: 3.2, work: 2.8, about: 2.8, talk: 4.2 };

  // One card filter: a soft shadow (feOffset id `${id}-off` is moved by JS),
  // a tight contact shadow for a crisp card edge, an optional accent outline
  // and a thin misregistered pink edge, then the card itself.
  const card = (id, { blur, dx, dy, op, mis = 1.2, outline = 0, contact = 0.26 }) => `
    <filter id="${id}" x="-30%" y="-30%" width="170%" height="170%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="${blur}" result="b"/>
      <feOffset id="${id}-off" in="b" dx="${dx}" dy="${dy}" result="o"/>
      <feFlood flood-color="${SHADOW}" flood-opacity="${op}"/>
      <feComposite in2="o" operator="in" result="sh"/>
      <feGaussianBlur in="SourceAlpha" stdDeviation=".6" result="cb"/>
      <feOffset in="cb" dx=".8" dy="1.4" result="co"/>
      <feFlood flood-color="${SHADOW}" flood-opacity="${contact}"/>
      <feComposite in2="co" operator="in" result="contact"/>
      ${outline ? `<feMorphology in="SourceAlpha" operator="dilate" radius="${outline}" result="dl"/>
      <feFlood flood-color="${ACCENT}"/>
      <feComposite in2="dl" operator="in" result="ol"/>` : ''}
      ${mis ? `<feOffset in="SourceAlpha" dx="${-mis}" dy="${mis * 0.6}" result="ma"/>
      <feFlood flood-color="${MISREG}" flood-opacity=".9"/>
      <feComposite in2="ma" operator="in" result="mis"/>` : ''}
      <feMerge><feMergeNode in="sh"/><feMergeNode in="contact"/>${outline ? '<feMergeNode in="ol"/>' : ''}${mis ? '<feMergeNode in="mis"/>' : ''}<feMergeNode in="SourceGraphic"/></feMerge>
    </filter>`;
  // Base shadow offsets, so the loop can shift them against the pointer
  const SH = {
    ppGround: { dx: 4, dy: 18, k: 1.6 },
    ppPlate: { dx: 2.5, dy: 4, k: 0.8 },
    ppBody: { dx: 6, dy: 9, k: 1.2 },
    ppBodyHi: { dx: 12, dy: 20, k: 1.6 },
    ppTree: { dx: 3, dy: 4, k: 0.9 },
    ppMs: { dx: 2, dy: 3, k: 0.6 },
  };
  const defs = card('ppGround', { blur: 12, ...SH.ppGround, op: 0.3, mis: 0, contact: 0.2 }) +
    card('ppPlate', { blur: 2.2, ...SH.ppPlate, op: 0.24, mis: 0, contact: 0.22 }) +
    card('ppBody', { blur: 4.5, ...SH.ppBody, op: 0.36, mis: 1.4 }) +
    card('ppBodyHi', { blur: 9, ...SH.ppBodyHi, op: 0.34, mis: 1.3, outline: 1.6 }) +
    card('ppHere', { blur: 4.5, dx: 6, dy: 9, op: 0.3, mis: 1.3, outline: 1.1 }) +
    card('ppTree', { blur: 1.8, ...SH.ppTree, op: 0.28, mis: 0.9, contact: 0.18 }) +
    card('ppMs', { blur: 1.6, ...SH.ppMs, op: 0.28, mis: 0, contact: 0.2 });

  TownThemes.register({
    id: 'paper',
    name: 'Paper cut',
    line: 'Layered paper with real shadows and print colours',
    palette: {
      accent: ACCENT,
      // Riso inks: mustard, slate teal, dusty pink, cornflower, sage, ink blue, cream, terracotta
      stops: {
        build: '#e3a940', grow: '#6e9bae', design: '#e3a39b', data: '#93a9cf', care: '#93ab84',
        aios: '#24375e', work: '#efe0c0', about: '#d98a6a', talk: '#3f5f96',
      },
      // Card faces: nearly flat colour, the shadows do the depth
      shade: { top: 0.12, left: -0.05, right: -0.17, roofBack: 0.1, roofEnd: -0.16, roofFront: 0.02 },
      halo: '#fbf4e4',
      ground: { top: '#e8d9b9', left: '#cbb184', right: '#b4986c', mini: '#ecdfc2' },
      road: { fill: '#d6c19a', how: '#ebbcab', howCross: '#e5ae9a', line: '#fbf4e4', lineOpacity: 0.95 },
      plate: { fill: '#f6eedb', aios: '#ece3d0', about: '#f3e6d0' },
      tree: { leaf: '#6f8f62', leaf2: '#a3b26a', trunk: '#7a5a3e', shadow: 'rgba(58,38,20,0)', highlight: 0.22 },
      win: { left: '#f6eedb', right: '#e9dcc0' },
      metal: '#24375e',
      milestone: { post: '#24375e', sign: '#24375e', text: '#fbf4e4', shadow: 'rgba(58,38,20,.18)' },
      agent: { core: '#fbf4e4' },
      mini: { how: '#24375e', hereRing: '#fbf4e4' },
      details: {
        build: { skylight: '#f6eedb', crate: '#c4532f', crateTop: '#d9765a' },
        grow: { winLeft: '#f6eedb', winRight: '#dcd0b4' },
        design: { winLeft: '#f8ece0', winRight: '#eed7cc', roof: '#b8492b', dormer: '#f6eedb' },
        data: { winLeft: '#f2eee6', winRight: '#d9dcea', dome: '#f8f1e2', domeShade: '#e3d6bd', slit: '#24375e', scope: '#24375e' },
        care: { sign: '#fbf4e4', cross: '#b8492b', roofBox: '#dfe5cf', van: '#fbf4e4', vanWindow: '#93a9cf', vanStripe: '#b8492b' },
        aios: { door: '#141f38', top: '#3a5285', glowTop: '#f0b08f', glowTopSide: '#d9765a', glow: '#e07a52', core: '#e07a52', coreInner: '#f6d6b8' },
        work: { columns: '#d8c59a', band: '#24375e', winRight: '#e3d3ad', board: '#24375e', boardFace: '#fbf4e4', boardBlue: '#93a9cf' },
        about: { roof: '#8f3f2a', door: '#5a3a2a', winLeft: '#fbf0d6', winRight: '#efd9b3', fence: '#fbf4e4' },
        talk: { winLeft: '#f6eedb', winRight: '#d8d2c4', door: '#f6eedb' },
        vault: { body: '#24375e', door: '#3a5285', shelf: '#efe0c0', plate: '#f6eedb' },
      },
    },
    art: { defs },
    fonts: ['https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400..800;1,9..144,400..700&family=Instrument+Sans:wght@400..700&display=swap'],
    mount(ctx) {
      const { svg, pointer } = ctx;
      const added = [];      // nodes we created (removed on dispose)
      const moved = [];      // [node, parent, nextSibling] to put back on dispose
      const el = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };

      // 1. Cut-paper trees everywhere (town, icons, strip): a pointed leaf of
      //    card, a smaller lighter leaf layered on it and a cut vein line.
      const cutTrees = () => document.querySelectorAll('svg .tree:not(.pp-cut)').forEach((t) => {
        const leaf = t.querySelector('circle.leaf');
        if (!leaf) return;
        const cx = +leaf.getAttribute('cx'), cy = +leaf.getAttribute('cy'), r = +leaf.getAttribute('r');
        const fill = leaf.getAttribute('fill') || '#6f8f62';
        const hi = (t.querySelector('circle.leaf-hi') || leaf).getAttribute('fill') || fill;
        const shape = (x, y, s) => `M${x},${y - 1.9 * s} C${x + 1.25 * s},${y - 0.9 * s} ${x + 1.12 * s},${y + 0.85 * s} ${x},${y + 0.95 * s} C${x - 1.12 * s},${y + 0.85 * s} ${x - 1.25 * s},${y - 0.9 * s} ${x},${y - 1.9 * s}Z`;
        const g = el('g', { class: 'pp-tree' });
        g.appendChild(el('path', { class: 'pp-leaf', d: shape(cx, cy + 0.2 * r, r), fill }));
        g.appendChild(el('path', { class: 'pp-leaf-hi', d: shape(cx - 0.18 * r, cy + 0.15 * r, r * 0.62), fill: hi }));
        g.appendChild(el('path', { class: 'pp-vein', d: `M${cx},${cy + 0.95 * r} L${cx},${cy - 1.2 * r}`, fill: 'none', stroke: '#fbf4e4', 'stroke-width': Math.max(0.8, r * 0.09).toFixed(2), 'stroke-linecap': 'round', opacity: '.75' }));
        t.appendChild(g);
        t.classList.add('pp-cut');
        added.push(g);
      });
      cutTrees();

      // 2. Split each building into card layers: plate, trees, body
      const layers = []; // { node, depth, kind }
      if (svg) {
        const ground = svg.querySelector('.town-art > .ground');
        const agents = svg.querySelector('.town-art > .agents');
        if (ground) layers.push({ node: ground, depth: 0.18 });
        if (agents) layers.push({ node: agents, depth: 0.18 });
        ctx.buildings.forEach((g, id) => {
          if (id === 'how') { layers.push({ node: g, depth: 0.42 }); return; }
          const lift = g.querySelector(':scope > .lift');
          if (!lift) return;
          layers.push({ node: g, depth: 0.4 }); // the block: plate and everything on it
          const trees = el('g', { class: 'pp-trees' });
          const body = el('g', { class: 'pp-body' });
          [...lift.children].forEach((c) => {
            if (c.classList.contains('plate')) return;
            moved.push([c, lift, c.nextSibling]);
            (c.classList.contains('tree') ? trees : body).appendChild(c);
          });
          lift.appendChild(trees); lift.appendChild(body);
          added.push(trees, body);
          const h = HEIGHT[id] || 2.5;
          layers.push({ node: body, depth: 0.12 + Math.min(1, h / 7.6) * 0.5 });
          layers.push({ node: trees, depth: 0.34 });
        });
      }

      // 3. Paper grain over the hero art (one tiled noise image, multiplied)
      const grain = ctx.layer('pp-grain', 'front');
      grain.classList.add('pp-grain');

      // 4. Parallax loop: eased, idle sway, shadows shift opposite
      const offs = Object.keys(SH).map((id) => [document.getElementById(id + '-off'), SH[id]]).filter(([n]) => n);
      const PX = 20; // px of travel for depth 1 at the edge of the hero
      let ex = 0, ey = 0, last = 0, raf = 0, lastKey = '';
      const apply = () => {
        const key = ex.toFixed(3) + ',' + ey.toFixed(3);
        if (key === lastKey) return;
        lastKey = key;
        for (const L of layers) L.node.setAttribute('transform', `translate(${(ex * PX * L.depth).toFixed(2)} ${(ey * PX * 0.6 * L.depth).toFixed(2)})`);
        for (const [n, b] of offs) {
          n.setAttribute('dx', (b.dx - ex * 3.2 * b.k).toFixed(2));
          n.setAttribute('dy', (b.dy - ey * 2.4 * b.k).toFixed(2));
        }
      };
      const frame = (t) => {
        raf = requestAnimationFrame(frame);
        if (!ctx.isHeroVisible()) { last = 0; return; }
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 0.016; last = t;
        let tx, ty;
        if (pointer.active) { tx = pointer.x; ty = pointer.y; }
        else { tx = Math.sin(t / 2900) * 0.38; ty = Math.cos(t / 3700) * 0.26; }
        const k = 1 - Math.exp(-dt * 4.2);
        ex += (tx - ex) * k; ey += (ty - ey) * k;
        apply();
      };
      if (ctx.reduced) apply(); // still frame: every sheet at rest
      else raf = requestAnimationFrame(frame);

      return () => {
        cancelAnimationFrame(raf);
        for (const L of layers) L.node.removeAttribute('transform');
        for (let i = moved.length - 1; i >= 0; i--) { const [n, p, nx] = moved[i]; if (p.isConnected) p.insertBefore(n, nx && nx.parentNode === p ? nx : null); }
        added.forEach((n) => n.remove());
        document.querySelectorAll('svg .tree.pp-cut').forEach((t) => t.classList.remove('pp-cut'));
      };
    },
  });
})();
