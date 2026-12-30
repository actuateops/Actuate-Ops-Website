/* Town map, themeable copy. Plain JS, renders every word from window.AO.
   Colours for the town drawing come from the active theme's palette
   (themes/<id>.js, merged over themes/today.js). See THEMES.md. */
(() => {
  'use strict';
  const AO = window.AO;
  const TT = window.TownThemes;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Active theme: palette (deep-merged over today's) and art ---------- */
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  function merge(base, over) {
    const out = { ...base };
    if (!isObj(over)) return out;
    for (const k of Object.keys(over)) out[k] = isObj(base[k]) && isObj(over[k]) ? merge(base[k], over[k]) : over[k];
    return out;
  }
  let theme = null, C = null, ART = {};
  let ACC = '#ff6a3d'; // accent, refreshed from the palette on every theme change
  function usePalette(t) {
    const base = TT.get('today');
    theme = t;
    C = merge(base.palette, t.id === 'today' ? {} : t.palette);
    ART = { ...(t.art || {}) };
    ACC = C.accent;
  }

  /* ---------- Stops: one per building, in page order ---------- */
  const G = Object.fromEntries(AO.services.groups.map((g) => [g.id, g]));
  const doors = Object.fromEntries(AO.hero.doors.map((d) => [d.id, d]));
  const stops = [
    { id: 'home', name: 'Town square', target: 'home', nav: 'home', line: AO.hero.kicker },
    { id: 'build', name: 'Build studio', target: 'svc-build', nav: 'services', line: G.build.line, bx: 0, by: 0 },
    { id: 'grow', name: 'Growth tower', target: 'svc-grow', nav: 'services', line: G.grow.line, bx: 1, by: 0 },
    { id: 'design', name: 'Design atelier', target: 'svc-design', nav: 'services', line: G.design.line, bx: 2, by: 0 },
    { id: 'data', name: 'Data observatory', target: 'svc-data', nav: 'services', line: G.data.line, bx: 0, by: 1 },
    { id: 'care', name: 'Care depot', target: 'svc-care', nav: 'services', line: G.care.line, bx: 2, by: 1 },
    { id: 'aios', name: 'AI OS works', target: 'ai-os', nav: 'ai-os', line: doors['ai-os'].note, bx: 1, by: 1 },
    { id: 'how', name: 'How-we-work road', target: 'how', nav: 'how', line: doors.how.note },
    { id: 'work', name: 'Work gallery', target: 'work', nav: 'work', line: AO.work.lede, bx: 0, by: 2 },
    { id: 'about', name: 'About house', target: 'about', nav: 'about', line: AO.about.title, bx: 1, by: 2 },
    { id: 'talk', name: 'Front office', target: 'talk', nav: 'talk', line: AO.talk.title, bx: 2, by: 2 },
  ];
  const S = Object.fromEntries(stops.map((s) => [s.id, s]));
  const num = (s) => String(stops.indexOf(s)).padStart(2, '0');
  const colorOf = (id) => C.stops[id];

  /* ---------- Isometric drawing kit ----------
     Every shape gets a semantic class so theme CSS can restyle it:
     face-top / face-left / face-right (box faces), roof, win, door, detail,
     accent, pole, plate, ground-top, ground-side, road, road-how, road-cross,
     road-line, tree, tree-shadow, trunk, leaf, leaf-hi, glow, core, ring,
     beacon, flag, dome, van, halo, ms, ms-post, ms-sign, mtext, agent. */
  const T = 32, Z = 21;
  const P = (x, y, z = 0) => [(x - y) * T, (x + y) * T / 2 - z * Z];
  const pts = (a) => a.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  // Paint attributes for one shape: honours art.wireframe and art.outline
  function paint(fill, kind = 'fill') {
    const o = ART.outline;
    if (ART.wireframe) {
      if (kind === 'shadow') return ' fill="none"';
      const c = (o && o.color) || ACC, w = (o && o.width) || 1;
      return ` fill="none" stroke="${c}" stroke-width="${w}" stroke-linejoin="round"`;
    }
    if (kind === 'shadow' || !o) return ` fill="${fill}"`;
    return ` fill="${fill}" stroke="${o.color}" stroke-width="${o.width || 1}" stroke-linejoin="round"`;
  }
  const poly = (a, fill, cls = '') => `<polygon points="${pts(a)}"${paint(fill)}${cls ? ` class="${cls}"` : ''}/>`;
  function shade(hex, a) {
    if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    const n = parseInt(hex.slice(1), 16);
    const f = (c) => Math.max(0, Math.min(255, Math.round(a < 0 ? c * (1 + a) : c + (255 - c) * a)));
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('');
  }
  function box(x, y, w, d, h, c, z0 = 0, cls = '') {
    const top = [P(x, y, z0 + h), P(x + w, y, z0 + h), P(x + w, y + d, z0 + h), P(x, y + d, z0 + h)];
    const left = [P(x, y + d, z0), P(x + w, y + d, z0), P(x + w, y + d, z0 + h), P(x, y + d, z0 + h)];
    const right = [P(x + w, y, z0), P(x + w, y + d, z0), P(x + w, y + d, z0 + h), P(x + w, y, z0 + h)];
    const sh = C.shade;
    return `<g class="box${cls ? ' ' + cls : ''}">` + poly(left, shade(c, sh.left), 'face-left') + poly(right, shade(c, sh.right), 'face-right') + poly(top, shade(c, sh.top), 'face-top') + '</g>';
  }
  // quad on the south-west face (y = y+d), u along x, z up
  const qL = (x, y, d, u0, u1, z0, z1, fill, cls = 'detail') => poly([P(x + u0, y + d, z0), P(x + u1, y + d, z0), P(x + u1, y + d, z1), P(x + u0, y + d, z1)], fill, cls);
  // quad on the south-east face (x = x+w), v along y
  const qR = (x, y, w, v0, v1, z0, z1, fill, cls = 'detail') => poly([P(x + w, y + v0, z0), P(x + w, y + v1, z0), P(x + w, y + v1, z1), P(x + w, y + v0, z1)], fill, cls);
  function gable(x, y, w, d, h, hr, c) { // ridge along x
    const sh = C.shade;
    const back = [P(x, y, h), P(x + w, y, h), P(x + w, y + d / 2, h + hr), P(x, y + d / 2, h + hr)];
    const end = [P(x + w, y, h), P(x + w, y + d, h), P(x + w, y + d / 2, h + hr)];
    const front = [P(x, y + d, h), P(x + w, y + d, h), P(x + w, y + d / 2, h + hr), P(x, y + d / 2, h + hr)];
    return poly(back, shade(c, sh.roofBack), 'roof face-top') + poly(end, shade(c, sh.roofEnd), 'roof face-right') + poly(front, shade(c, sh.roofFront), 'roof face-left');
  }
  function tree(x, y, s = 1, c = C.tree.leaf) {
    const [tx, ty] = P(x, y, 0);
    return `<g class="tree"><ellipse class="tree-shadow" cx="${tx}" cy="${ty}" rx="${9 * s}" ry="${4.5 * s}"${paint(C.tree.shadow, 'shadow')}/>` +
      `<rect class="trunk" x="${tx - 1.5}" y="${ty - 14 * s}" width="3" height="${14 * s}"${paint(C.tree.trunk)}/>` +
      `<circle class="leaf" cx="${tx}" cy="${ty - 20 * s}" r="${10 * s}"${paint(c)}/>` +
      `<circle class="leaf-hi" cx="${tx - 3 * s}" cy="${ty - 23 * s}" r="${5 * s}"${paint(shade(c, C.tree.highlight))}/></g>`;
  }
  const plate = (x, y, c = C.plate.fill) => box(x + 0.15, y + 0.15, 3.7, 3.7, 0.18, c, 0, 'plate');
  function winRowsL(x, y, d, w, z0, z1, n, rows, rh, fill = C.win.left) {
    let s = ''; const gap = w / n;
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
      const za = z0 + r * ((z1 - z0) / rows) + 0.12;
      s += qL(x, y, d, i * gap + gap * 0.22, i * gap + gap * 0.78, za, za + rh, fill, 'win');
    }
    return s;
  }
  function winRowsR(x, y, w, d, z0, z1, n, rows, rh, fill = C.win.right) {
    let s = ''; const gap = d / n;
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
      const za = z0 + r * ((z1 - z0) / rows) + 0.12;
      s += qR(x, y, w, i * gap + gap * 0.22, i * gap + gap * 0.78, za, za + rh, fill, 'win');
    }
    return s;
  }
  const pole = (x1, y1, x2, y2, w = 2, color = C.metal, cap = '') => `<line class="pole" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ART.wireframe ? ((ART.outline && ART.outline.color) || ACC) : color}" stroke-width="${w}"${cap}/>`;

  // Each building drawn in block coordinates (x, y = block origin, block is 4 x 4 tiles)
  const DRAW = {
    build(x, y, c) {
      const D = C.details.build;
      let s = plate(x, y) + tree(x + 0.6, y + 3.4, 0.8) ;
      const bx = x + 0.6, by = y + 0.7, w = 2.8, d = 2.4, h = 1.4;
      s += box(bx, by, w, d, h, c);
      s += qL(bx, by, d, 0.3, 1.2, 0, 0.95, shade(c, -0.45), 'door');
      s += winRowsL(bx + 1.3, by, d, 1.4, 0.1, 1.2, 2, 1, 0.7);
      s += winRowsR(bx, by, w, d, 0.1, 1.2, 3, 1, 0.7);
      const tw = w / 3;
      for (let i = 0; i < 3; i++) {
        const x0 = bx + i * tw;
        s += poly([P(x0, by, h), P(x0 + tw, by, h + 0.75), P(x0 + tw, by + d, h + 0.75), P(x0, by + d, h)], shade(c, 0.22), 'roof face-top');
        s += poly([P(x0, by + d, h), P(x0 + tw, by + d, h), P(x0 + tw, by + d, h + 0.75)], shade(c, -0.1), 'roof face-left');
        s += poly([P(x0 + tw, by, h), P(x0 + tw, by + d, h), P(x0 + tw, by + d, h + 0.75), P(x0 + tw, by, h + 0.75)], D.skylight, 'win');
      }
      s += box(x + 3.05, y + 3.2, 0.45, 0.45, 0.45, D.crate, 0, 'detail') + box(x + 3.1, y + 3.25, 0.35, 0.35, 0.3, D.crateTop, 0.45, 'detail');
      return s;
    },
    grow(x, y, c) {
      const D = C.details.grow;
      let s = plate(x, y) + tree(x + 0.7, y + 3.3, 0.9) + tree(x + 3.3, y + 0.8, 0.8);
      s += box(x + 0.7, y + 0.7, 2.6, 2.6, 0.55, shade(c, 0.35), 0, 'base');
      const bx = x + 1.2, by = y + 1.2, w = 1.6, d = 1.6, h = 5.4;
      s += box(bx, by, w, d, h, c, 0.55);
      for (let z = 0.85; z < h; z += 0.62) {
        s += qL(bx, by, d, 0.14, w - 0.14, z, z + 0.3, D.winLeft, 'win');
        s += qR(bx, by, w, 0.14, d - 0.14, z, z + 0.3, D.winRight, 'win');
      }
      s += box(bx + 0.4, by + 0.4, 0.8, 0.8, 0.4, shade(c, -0.1), h + 0.55, 'roof');
      const [ax, ay] = P(bx + 0.8, by + 0.8, h + 0.95);
      s += pole(ax, ay, ax, ay - 26) + `<circle class="beacon accent" cx="${ax}" cy="${ay - 28}" r="3.5"${paint(D.beacon || ACC)}/>`;
      return s;
    },
    design(x, y, c) {
      const D = C.details.design;
      let s = plate(x, y) + tree(x + 3.4, y + 3.3, 0.85, C.tree.leaf2);
      const bx = x + 0.6, by = y + 0.9, w = 2.8, d = 2.2, h = 1.5;
      s += box(bx, by, w, d, h, c);
      for (let i = 0; i < 3; i++) s += qL(bx, by, d, 0.3 + i * 0.85, 0.8 + i * 0.85, 0.15, 1.2, D.winLeft, 'win');
      s += winRowsR(bx, by, w, d, 0.1, 1.3, 2, 1, 0.9, D.winRight);
      s += gable(bx - 0.05, by - 0.05, w + 0.1, d + 0.1, h, 1.05, D.roof);
      s += poly([P(bx + 0.5, by + d + 0.05, h + 0.1), P(bx + 1.6, by + d + 0.05, h + 0.1), P(bx + 1.6, by + d / 2 + 0.25, h + 0.92), P(bx + 0.5, by + d / 2 + 0.25, h + 0.92)], D.dormer, 'win');
      return s;
    },
    data(x, y, c) {
      const D = C.details.data;
      let s = plate(x, y) + tree(x + 0.6, y + 0.7, 0.75) + tree(x + 3.4, y + 3.4, 0.8);
      const bx = x + 0.9, by = y + 0.9, w = 2.2, d = 2.2, h = 1.3;
      s += box(bx, by, w, d, h, c);
      s += winRowsL(bx, by, d, w, 0.1, 1.2, 3, 1, 0.65, D.winLeft);
      s += winRowsR(bx, by, w, d, 0.1, 1.2, 3, 1, 0.65, D.winRight);
      const [cx, cy] = P(bx + w / 2, by + d / 2, h);
      const r = 46;
      s += `<path class="dome face-top" d="M${cx - r},${cy} A${r},${r * 0.95} 0 0 1 ${cx + r},${cy} A${r},${r / 2} 0 0 1 ${cx - r},${cy}Z"${paint(D.dome)}/>`;
      s += `<path class="dome face-right" d="M${cx + 8},${cy - r * 0.94} A${r},${r * 0.95} 0 0 1 ${cx + r},${cy} A${r},${r / 2} 0 0 1 ${cx + 12},${cy + r / 2} A${r * 0.7},${r} 0 0 0 ${cx + 8},${cy - r * 0.94}Z"${paint(D.domeShade)}/>`;
      s += `<path class="win" d="M${cx - 6},${cy - r * 0.93} L${cx + 6},${cy - r * 0.93} L${cx + 9},${cy + 14} L${cx - 9},${cy + 14}Z"${paint(D.slit)}/>`;
      s += pole(cx, cy - 20, cx + 30, cy - 62, 5, D.scope || C.metal, ' stroke-linecap="round"');
      return s;
    },
    care(x, y, c) {
      const D = C.details.care;
      let s = plate(x, y) + tree(x + 3.5, y + 0.6, 0.75);
      const bx = x + 0.5, by = y + 0.8, w = 3, d = 2.3, h = 1.35;
      s += box(bx, by, w, d, h, c);
      for (let i = 0; i < 2; i++) {
        s += qL(bx, by, d, 0.3 + i * 1.3, 1.3 + i * 1.3, 0, 0.95, shade(c, -0.4), 'door');
        for (let k = 1; k < 4; k++) s += qL(bx, by, d, 0.3 + i * 1.3, 1.3 + i * 1.3, k * 0.24, k * 0.24 + 0.03, shade(c, -0.25), 'door detail');
      }
      s += qR(bx, by, w, 0.75, 1.55, 0.35, 1.1, D.sign, 'sign');
      s += qR(bx, by, w, 1.05, 1.25, 0.45, 1.0, D.cross, 'sign-mark') + qR(bx, by, w, 0.85, 1.45, 0.64, 0.82, D.cross, 'sign-mark');
      s += box(bx + 0.4, by + 0.4, 0.7, 0.6, 0.35, D.roofBox, h, 'roof');
      // van
      s += box(x + 0.8, y + 3.3, 1.1, 0.5, 0.5, D.van, 0, 'van') + box(x + 1.9, y + 3.3, 0.35, 0.5, 0.35, D.van, 0, 'van');
      s += qL(x + 1.9, y + 3.3, 0.5, 0.03, 0.3, 0.2, 0.33, D.vanWindow, 'van van-window');
      s += qL(x + 0.8, y + 3.3, 0.5, 0.15, 0.95, 0.22, 0.3, D.vanStripe, 'van detail');
      return s;
    },
    aios(x, y, c) {
      const D = C.details.aios, acc = D.glow || ACC;
      let s = plate(x, y, C.plate.aios);
      const bx = x + 0.45, by = y + 0.45, w = 3.1, d = 3.1, h = 1.6;
      s += box(bx, by, w, d, h, c);
      s += qL(bx, by, d, 0.2, w - 0.2, 0.55, 0.75, acc, 'glow accent');
      s += qR(bx, by, w, 0.2, d - 0.2, 0.55, 0.75, shade(acc, -0.15), 'glow accent');
      s += qL(bx, by, d, 1.2, 1.9, 0, 0.42, D.door, 'door');
      s += box(bx + 0.7, by + 0.7, 1.7, 1.7, 0.95, D.top, h, 'roof');
      s += qL(bx + 0.7, by + 0.7, 1.7, 0.2, 1.5, h + 0.35, h + 0.55, D.glowTop, 'glow');
      s += qR(bx + 0.7, by + 0.7, 1.7, 0.2, 1.5, h + 0.35, h + 0.55, D.glowTopSide, 'glow');
      const [cx, cy] = P(bx + w / 2, by + d / 2, h + 0.95);
      const core = D.core || ACC;
      s += `<ellipse cx="${cx}" cy="${cy}" rx="22" ry="11"${paint(core)} class="core accent"/><ellipse cx="${cx}" cy="${cy}" rx="22" ry="11" fill="none" stroke="${core}" stroke-width="2" class="ring accent"/>`;
      s += `<ellipse class="core-inner" cx="${cx}" cy="${cy}" rx="10" ry="5"${paint(D.coreInner)}/>`;
      return s;
    },
    work(x, y, c) {
      const D = C.details.work;
      let s = plate(x, y) + tree(x + 3.4, y + 0.6, 0.8) + tree(x + 0.5, y + 3.5, 0.7, C.tree.leaf2);
      const bx = x + 0.6, by = y + 1.0, w = 2.8, d = 2.0, h = 1.35;
      s += box(bx, by, w, d, h, c);
      for (let i = 0; i < 6; i++) s += qL(bx, by, d, 0.2 + i * 0.47, 0.32 + i * 0.47, 0, h - 0.1, D.columns, 'column');
      s += qL(bx, by, d, 0.1, w - 0.1, h - 0.22, h - 0.08, D.band, 'detail');
      s += winRowsR(bx, by, w, d, 0.1, 1.2, 2, 1, 0.85, D.winRight);
      s += box(bx + 0.5, by + 0.85, 1.8, 0.14, 1.15, D.board, h, 'board');
      s += qL(bx + 0.5, by + 0.85, 0.14, 0.14, 1.66, h + 0.14, h + 1.0, D.boardFace, 'board-face');
      s += qL(bx + 0.5, by + 0.85, 0.14, 0.3, 0.9, h + 0.3, h + 0.82, D.boardAccent || ACC, 'accent');
      s += qL(bx + 0.5, by + 0.85, 0.14, 0.95, 1.5, h + 0.3, h + 0.6, D.boardBlue, 'detail');
      return s;
    },
    about(x, y, c) {
      const D = C.details.about;
      let s = plate(x, y, C.plate.about) + tree(x + 0.6, y + 0.7, 1) + tree(x + 3.3, y + 3.4, 0.75) + tree(x + 3.4, y + 0.8, 0.7, C.tree.leaf2);
      const bx = x + 1.0, by = y + 1.3, w = 2.0, d = 1.7, h = 1.1;
      s += box(bx, by, w, d, h, c);
      s += box(bx + 1.35, by + 0.3, 0.3, 0.3, 1.5, D.roof, h - 0.4, 'chimney');
      s += gable(bx - 0.1, by - 0.1, w + 0.2, d + 0.2, h, 0.95, D.roof);
      s += qL(bx, by, d, 0.8, 1.2, 0, 0.75, D.door, 'door');
      s += qL(bx, by, d, 0.2, 0.6, 0.35, 0.8, D.winLeft, 'win') + qL(bx, by, d, 1.4, 1.8, 0.35, 0.8, D.winLeft, 'win');
      s += qR(bx, by, w, 0.5, 1.2, 0.35, 0.8, D.winRight, 'win');
      for (let i = 0; i < 6; i++) { const [fx, fy] = P(x + 0.6 + i * 0.5, y + 3.55, 0); s += `<rect class="fence" x="${fx - 1}" y="${fy - 9}" width="2" height="9"${paint(D.fence)}/>`; }
      s += `<polyline class="fence" points="${pts([P(x + 0.6, y + 3.55, 0.3), P(x + 3.1, y + 3.55, 0.3)])}" stroke="${ART.wireframe ? ((ART.outline && ART.outline.color) || ACC) : D.fence}" stroke-width="2" fill="none"/>`;
      return s;
    },
    talk(x, y, c) {
      const D = C.details.talk, acc = D.awning || ACC;
      let s = plate(x, y) + tree(x + 3.5, y + 0.6, 0.8);
      const bx = x + 0.7, by = y + 0.7, w = 2.6, d = 2.3, h = 1.9;
      s += box(bx, by, w, d, h, c);
      s += winRowsL(bx, by, d, w, 0.95, h, 4, 1, 0.6, D.winLeft);
      s += winRowsR(bx, by, w, d, 0.2, h, 3, 2, 0.55, D.winRight);
      s += qL(bx, by, d, 0.9, 1.7, 0, 0.75, D.door, 'win door');
      s += poly([P(bx + 0.3, by + d, 0.95), P(bx + w - 0.3, by + d, 0.95), P(bx + w - 0.3, by + d + 0.45, 0.72), P(bx + 0.3, by + d + 0.45, 0.72)], acc, 'awning accent face-top');
      s += poly([P(bx + 0.3, by + d + 0.45, 0.72), P(bx + w - 0.3, by + d + 0.45, 0.72), P(bx + w - 0.3, by + d + 0.45, 0.6), P(bx + 0.3, by + d + 0.45, 0.6)], shade(acc, -0.2), 'awning accent face-left');
      const [fx, fy] = P(bx + 0.4, by + 0.4, h);
      s += pole(fx, fy, fx, fy - 40) + `<path class="flag accent" d="M${fx},${fy - 40} l20,5 l-20,7z"${paint(D.flag || ACC)}/>`;
      return s;
    },
  };
  const HEIGHT = { build: 2.4, grow: 7.6, design: 2.9, data: 3.9, care: 1.9, aios: 3.2, work: 2.8, about: 2.8, talk: 4.2, how: 2.4 };

  // Milestone post for the How road
  function milestone(gx, gy, n, label = '', stageId = '') {
    const M = C.milestone;
    const [px, py] = P(gx, gy, 0);
    const t = label ? `${n} ${label}` : n;
    const w = 12 + t.length * 7;
    return `<g class="ms"${stageId ? ` data-stage="${stageId}"` : ''}><ellipse class="ms-shadow" cx="${px}" cy="${py}" rx="9" ry="4.5"${paint(M.shadow, 'shadow')}/><line class="ms-post" x1="${px}" y1="${py}" x2="${px}" y2="${py - 44}" stroke="${M.post}" stroke-width="2.5"/>` +
      `<rect class="ms-sign" x="${px - 1}" y="${py - 60}" width="${w}" height="20" rx="4" fill="${M.sign}"/><text x="${px - 1 + w / 2}" y="${py - 46}" text-anchor="middle" class="mtext" fill="${M.text}">${t}</text></g>`;
  }

  /* ---------- The town ---------- */
  const N = 14;
  const roadsX = [4, 9]; // roads along x at gy=4 and gy=9 (gy=9 is the How road)
  const roadsY = [4, 9]; // roads along y at gx=4 and gx=9
  const blockX = [0, 5, 10];
  const HOW_MS = [[2, 9.5], [6.9, 9.5], [12, 9.5]];

  function groundSVG(mini) {
    const g = C.ground, rd = C.road;
    let s = '';
    const base = [P(0, 0), P(N, 0), P(N, N), P(0, N)];
    if (!mini) {
      s += poly([P(0, N), P(N, N), P(N, N, -0.8), P(0, N, -0.8)], g.left, 'ground-side face-left');
      s += poly([P(N, 0), P(N, N), P(N, N, -0.8), P(N, 0, -0.8)], g.right, 'ground-side face-right');
    }
    s += poly(base, mini ? g.mini : g.top, 'ground-top');
    for (const gy of roadsX) s += poly([P(0, gy), P(N, gy), P(N, gy + 1), P(0, gy + 1)], gy === 9 ? rd.how : rd.fill, gy === 9 ? 'road road-how' : 'road');
    for (const gx of roadsY) s += poly([P(gx, 0), P(gx + 1, 0), P(gx + 1, N), P(gx, N)], rd.fill, 'road');
    for (const gx of roadsY) s += poly([P(gx, 9), P(gx + 1, 9), P(gx + 1, 10), P(gx, 10)], rd.howCross, 'road road-cross');
    if (!mini) {
      const ln = (x1, y1, x2, y2) => `<line class="road-line" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${rd.line}" stroke-width="1.5" stroke-dasharray="7 9" opacity="${rd.lineOpacity}"/>`;
      for (const gy of roadsX) s += ln(P(0, gy + 0.5)[0], P(0, gy + 0.5)[1], P(N, gy + 0.5)[0], P(N, gy + 0.5)[1]);
      for (const gx of roadsY) s += ln(P(gx + 0.5, 0)[0], P(gx + 0.5, 0)[1], P(gx + 0.5, N)[0], P(gx + 0.5, N)[1]);
    }
    return s;
  }

  function townSVG() {
    let s = `<svg class="town" viewBox="-470 -70 940 560" role="group" aria-label="Town map. Each building opens its part of the page.">`;
    s += `<defs><radialGradient id="halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="${C.halo}" stop-opacity=".9"/><stop offset="1" stop-color="${C.halo}" stop-opacity="0"/></radialGradient></defs>`;
    s += `<ellipse class="halo" cx="0" cy="240" rx="520" ry="260" fill="url(#halo)"/>`;
    s += `<g class="town-art"${ART.filter && ART.filter.id ? ` filter="url(#${ART.filter.id})"` : ''}>`;
    s += `<g class="ground">${groundSVG(false)}</g>`;
    s += `<g class="agents" id="agents"></g>`;
    // Buildings, back to front
    const order = stops.filter((st) => st.bx !== undefined).sort((a, b) => (a.bx + a.by) - (b.bx + b.by) || a.bx - b.bx);
    for (const st of order) {
      const x = blockX[st.bx], y = blockX[st.by];
      s += `<g class="bld" data-stop="${st.id}" tabindex="0" role="link" aria-label="${esc(st.name)}: ${esc(st.line)}"><g class="lift">${DRAW[st.id](x, y, colorOf(st.id))}</g></g>`;
    }
    // How road milestones drawn last so they stay readable
    s += `<g class="bld bld-how" data-stop="how" tabindex="0" role="link" aria-label="${esc(S.how.name)}: ${esc(S.how.line)}">`;
    HOW_MS.forEach(([gx, gy], i) => { const st = AO.how.stages[i]; s += milestone(gx, gy, st.number, st.name, st.id); });
    s += `</g></g>`;
    s += `</svg>`;
    return s;
  }

  function iconSVG(id, cls = 'icon') {
    if (id === 'vault') return vaultSVG();
    if (id === 'home') {
      return `<svg class="${cls}" data-icon="home" viewBox="-200 -40 400 260" aria-hidden="true"><g transform="scale(.42) translate(0,-10)">${groundSVG(true)}</g></svg>`;
    }
    if (id === 'how') {
      let s = poly([P(0, 1.5), P(5, 1.5), P(5, 2.5), P(0, 2.5)], C.road.how, 'road road-how');
      s += `<line class="road-line" x1="${P(0, 2)[0]}" y1="${P(0, 2)[1]}" x2="${P(5, 2)[0]}" y2="${P(5, 2)[1]}" stroke="${C.road.line}" stroke-width="2" stroke-dasharray="7 9"/>`;
      [[0.8, 2], [2.5, 2], [4.2, 2]].forEach(([gx, gy], i) => { s += milestone(gx, gy, AO.how.stages[i].number); });
      return `<svg class="${cls}" data-icon="how" viewBox="-110 -40 260 200" aria-hidden="true">${s}</svg>`;
    }
    const top = -(HEIGHT[id] * Z) - 16;
    return `<svg class="${cls}" data-icon="${id}" data-stop="${id}" viewBox="-136 ${top} 272 ${-top + 140}" aria-hidden="true">${DRAW[id](0, 0, colorOf(id))}</svg>`;
  }

  // Work gallery art (the vault)
  function vaultSVG() {
    const V = C.details.vault;
    let s = box(0.6, 0.6, 2.8, 2.8, 2.2, V.body);
    s += qL(0.6, 0.6, 2.8, 0.3, 2.5, 0.25, 1.95, V.door, 'door');
    const c = P(2, 3.4, 1.1);
    s += `<ellipse class="accent" cx="${c[0]}" cy="${c[1]}" rx="18" ry="22" fill="none" stroke="${V.ring || ACC}" stroke-width="4" transform="skewY(-26.5) translate(0 ${Math.tan(26.5 * Math.PI / 180) * c[0]})"/>`;
    for (let i = 0; i < 4; i++) s += qR(0.6, 0.6, 2.8, 0.35, 2.45, 0.35 + i * 0.45, 0.6 + i * 0.45, V.shelf, 'detail');
    return `<svg class="work-art" data-icon="vault" viewBox="-136 -70 272 210" aria-hidden="true">${box(0.2, 0.2, 3.6, 3.6, 0.18, V.plate, 0, 'plate')}${s}</svg>`;
  }

  function miniSVG() {
    const M = C.mini;
    let s = `<svg class="mini" viewBox="-460 -20 920 490" role="group" aria-label="Mini map">`;
    s += groundSVG(true);
    for (const st of stops) {
      if (st.id === 'home') continue;
      if (st.id === 'how') {
        s += `<g class="mbld" data-stop="how" tabindex="0" role="link" aria-label="Go to ${esc(st.name)}"><polygon points="${pts([P(0, 9), P(N, 9), P(N, 10), P(0, 10)])}" fill="transparent"/>`;
        HOW_MS.forEach(([gx, gy]) => { const [px, py] = P(gx, gy); s += `<circle class="ms-sign" cx="${px}" cy="${py}" r="9" fill="${M.how}"/>`; });
        s += `</g>`;
        continue;
      }
      const x = blockX[st.bx] + 0.3, y = blockX[st.by] + 0.3;
      const h = Math.min(HEIGHT[st.id], 3) * 0.35;
      s += `<g class="mbld" data-stop="${st.id}" tabindex="0" role="link" aria-label="Go to ${esc(st.name)}">${box(x, y, 3.4, 3.4, h, colorOf(st.id))}</g>`;
    }
    const here = M.here || ACC;
    s += `<g id="here" class="here"><circle r="30" class="here-pulse" fill="${here}"/><circle class="here-dot-svg" r="13" fill="${here}" stroke="${M.hereRing}" stroke-width="5"/></g>`;
    s += `</svg>`;
    return s;
  }
  function stopCenter(id) {
    if (id === 'how') return P(6.9, 9.5);
    if (id === 'home') return P(9.5, 4.5);
    const st = S[id];
    return P(blockX[st.bx] + 2, blockX[st.by] + 2, 0.6);
  }

  // Pick the starting theme before anything is drawn
  const startId = TT.has(TT.initialId()) ? TT.initialId() : 'today';
  usePalette(TT.get(startId));
  document.documentElement.dataset.theme = startId;


  /* ---------- Header menu ---------- */
  const menu = $('#menu');
  menu.innerHTML = AO.nav.map((n) => `<a href="#${n.id}" data-nav="${n.id}">${esc(n.label)}</a>`).join('') +
    `<a href="#${AO.cta.id}" class="btn btn-accent" data-nav="talk">${esc(AO.cta.label)}</a>`;
  $('#menuBtn').addEventListener('click', (e) => {
    const open = e.currentTarget.getAttribute('aria-expanded') !== 'true';
    e.currentTarget.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('menu-open', open);
  });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) { document.body.classList.remove('menu-open'); $('#menuBtn').setAttribute('aria-expanded', 'false'); } });

  /* ---------- Hero ---------- */
  const H = AO.hero;
  $('#heroPanel').innerHTML = `
    <p class="kicker">${esc(H.kicker)}</p>
    <h1 id="hero-title">${esc(H.title)}</h1>
    <p class="lede">${esc(H.lede)}</p>
    <div class="actions">
      <a class="btn btn-accent btn-lg" href="#talk" data-go="talk">${esc(H.primary)}</a>
      <a class="btn btn-ghost btn-lg" href="#try" data-go="aios" data-target="try">${esc(H.secondary)}</a>
    </div>
    <ul class="doors">${H.doors.map((d) => `<li><a href="#${d.id}" class="door" data-go="${d.id === 'ai-os' ? 'aios' : d.id === 'services' ? 'build' : d.id}" ${d.id === 'services' ? 'data-target="services"' : ''}><span class="door-label">${esc(d.label)}</span><span class="door-note">${esc(d.note)}</span><span class="pill" aria-hidden="true">Open ↗</span></a></li>`).join('')}</ul>`;
  $('#townWrap').innerHTML = townSVG();
  $('#stripWrap').innerHTML = `<p class="strip-hint">Swipe, or tap a building</p><ul class="strip">${stops.filter((s) => s.id !== 'home').map((s) => `<li><a href="#${s.target}" data-go="${s.id}" class="strip-item"><span class="strip-num">${num(s)}</span>${iconSVG(s.id)}<span class="strip-name">${esc(s.name)}</span></a></li>`).join('')}</ul>`;

  /* ---------- Sections ---------- */
  const nextCue = (id, label = 'Next stop') => {
    const st = S[id];
    return `<a class="next" href="#${st.target}" data-go="${st.id}"><span class="next-label">${label}</span>${iconSVG(st.id, 'next-icon')}<span class="next-name">${esc(st.name)}</span><span class="next-arrow" aria-hidden="true">${id === 'home' ? '↑' : '↓'}</span></a>`;
  };
  const sectionHead = (stId, eyebrow, title, lede, tid) => `
    <div class="enter"><span class="enter-line"></span><span class="enter-tag">Stop ${num(S[stId])} · ${esc(S[stId].name)}</span><span class="enter-line"></span></div>
    <header class="shead">
      <div class="shead-art">${iconSVG(stId, 'head-icon')}</div>
      <div class="shead-text">
        <p class="eyebrow">${esc(eyebrow)}</p>
        <h2 id="${tid}">${esc(title)}</h2>
        ${lede ? `<p class="lede">${esc(lede)}</p>` : ''}
      </div>
    </header>`;

  // Services
  const SV = AO.services;
  const svcIds = ['build', 'grow', 'design', 'data', 'care'];
  $('#services').innerHTML = `<div class="wrap">
    <div class="enter"><span class="enter-line"></span><span class="enter-tag">Stops 01 to 05 · ${esc(SV.eyebrow)}</span><span class="enter-line"></span></div>
    <header class="shead shead-svc">
      <div class="shead-text">
        <p class="eyebrow">${esc(SV.eyebrow)}</p>
        <h2 id="services-title">${esc(SV.title)}</h2>
        <p class="lede">${esc(SV.lede)}</p>
      </div>
      <ul class="svc-row">${svcIds.map((id) => `<li><a href="#svc-${id}" data-go="${id}" class="svc-jump">${iconSVG(id, 'row-icon')}<span>${esc(S[id].name)}</span></a></li>`).join('')}</ul>
    </header>
    ${SV.groups.map((g, i) => `
      <article class="room" id="svc-${g.id}" aria-labelledby="h-${g.id}">
        <div class="room-side">
          ${iconSVG(g.id, 'room-icon')}
          <p class="room-stop">Stop ${num(S[g.id])} · ${esc(S[g.id].name)}</p>
          <h3 id="h-${g.id}">${esc(g.name)}</h3>
          <p class="room-line">${esc(g.line)}</p>
        </div>
        <div class="room-main">
          <ul class="items">${g.items.map((it) => `<li><strong>${esc(it.name)}</strong><span>${esc(it.line)}</span></li>`).join('')}</ul>
          <p class="ai-line"><span class="ai-tag">AI</span>${esc(g.ai)}</p>
          ${i < SV.groups.length - 1 ? `<a class="nextdoor" href="#svc-${SV.groups[i + 1].id}" data-go="${SV.groups[i + 1].id}">Next door: ${esc(S[SV.groups[i + 1].id].name)} <span aria-hidden="true">↓</span></a>` : ''}
        </div>
      </article>`).join('')}
    ${nextCue('aios')}
  </div>`;

  // AI OS
  const OS = AO.aiOs;
  $('#ai-os').innerHTML = `<div class="wrap">
    ${sectionHead('aios', OS.eyebrow, OS.title, OS.lede, 'ai-os-title')}
    <ul class="modules">${OS.modules.map((m) => `<li class="module"><h3>${esc(m.name)}</h3><p>${esc(m.line)}</p><span class="agent"><span class="agent-dot" aria-hidden="true"></span>${esc(m.agent)}</span></li>`).join('')}</ul>
    <ul class="modes">${OS.modes.map((m, i) => `<li class="mode-card"><span class="mode-n">${i + 1}</span><h3>${esc(m.name)}</h3><p>${esc(m.line)}</p></li>`).join('')}</ul>
    <div class="try" id="try">
      <div class="try-head">
        <h3>${esc(OS.tryTitle)}</h3>
        <p>${esc(OS.tryLede)}</p>
      </div>
      <div class="try-grid">
        <div class="try-controls">
          <fieldset><legend>Business</legend><div class="chips" id="typeChips">${OS.businessTypes.map((b) => `<button type="button" class="chip" data-type="${b.id}" aria-pressed="false">${esc(b.label)}</button>`).join('')}</div></fieldset>
          <fieldset><legend>Modules</legend><div class="chips" id="modChips">${OS.modules.map((m) => `<button type="button" class="chip chip-mod" data-mod="${m.id}" aria-pressed="false"><span class="tick" aria-hidden="true"></span>${esc(m.name)}</button>`).join('')}</div><p class="keep" id="keepNote" aria-live="polite"></p></fieldset>
          <fieldset><legend>Mode</legend><div class="seg" id="modeSeg">${OS.modes.map((m) => `<button type="button" data-mode="${m.id}" aria-pressed="false">${esc(m.name)}</button>`).join('')}</div>
            <p class="mode-line" id="modeLine"></p>
            <p class="modes-note small">${esc(OS.modesNote)}</p></fieldset>
        </div>
        <div class="screen" id="screen" aria-live="polite"></div>
      </div>
    </div>
    ${nextCue('how')}
  </div>`;

  // How
  const HW = AO.how;
  $('#how').innerHTML = `<div class="wrap">
    ${sectionHead('how', HW.eyebrow, HW.title, HW.lede, 'how-title')}
    <div class="how-grid">
      <ol class="stages">${HW.stages.map((st) => `
        <li class="stage" id="stage-${st.id}" data-i="${HW.stages.indexOf(st)}">
          <span class="post" aria-hidden="true">${st.number}</span>
          <p class="stage-meta"><span class="stage-num">${st.number}</span> ${esc(st.name)} · ${esc(st.when)}</p>
          <h3>${esc(st.title)}</h3>
          <p>${esc(st.body)}</p>
          <ul class="points">${st.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        </li>`).join('')}
      </ol>
      <aside class="dash" id="dash" aria-label="Stage dashboard">
        <div class="dash-top">
          <div class="markers" role="group" aria-label="Stages">${HW.stages.map((st, i) => `<button type="button" class="marker" data-i="${i}"><span>${st.number}</span>${esc(st.name)}</button>`).join('')}</div>
          <span class="sample">${esc(HW.sampleNote)}</span>
        </div>
        <div class="dash-body" id="dashBody">
          <p class="dash-title" id="dashTitle"></p>
          <div class="stat"><span class="stat-n" id="statN">0</span><span class="stat-of" id="statOf"></span><span class="stat-label" id="statLabel"></span></div>
          <ul class="dlist" id="dlist"></ul>
          <div class="chart" id="chart" hidden></div>
        </div>
      </aside>
    </div>
    ${nextCue('work')}
  </div>`;

  // Work
  const W = AO.work;
  const vault = vaultSVG();
  $('#work').innerHTML = `<div class="wrap">
    ${sectionHead('work', W.eyebrow, W.title, W.lede, 'work-title')}
    <ul class="gallery">${W.items.map((it) => `<li><a class="frame" href="${esc(it.href)}"><div class="frame-art">${vault}</div><div class="frame-text"><span class="tag">${esc(it.tag)}</span><h3>${esc(it.name)}</h3><p>${esc(it.line)}</p></div><span class="pill" aria-hidden="true">Open ↗</span></a></li>`).join('')}</ul>
    ${nextCue('about')}
  </div>`;

  // About
  const A = AO.about;
  $('#about').innerHTML = `<div class="wrap">
    ${sectionHead('about', A.eyebrow, A.title, A.lede, 'about-title')}
    <ul class="people">${A.people.map((p) => `<li class="person"><img src="${esc(p.photo)}" alt="Portrait of ${esc(p.name)}" width="120" height="120" loading="lazy"><h3>${esc(p.name)}</h3><p class="role">${esc(p.role)}</p><p>${esc(p.line)}</p></li>`).join('')}</ul>
    ${nextCue('talk')}
  </div>`;

  // Talk
  const TK = AO.talk, B = AO.brand;
  const fid = (f) => 'f-' + f.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '');
  $('#talk').innerHTML = `<div class="wrap">
    ${sectionHead('talk', TK.eyebrow, TK.title, TK.lede, 'talk-title')}
    <div class="talk-grid">
      <div class="talk-info">
        <p><span class="mono">Email</span><a href="mailto:${esc(B.email)}">${esc(B.email)}</a></p>
        <p><span class="mono">WhatsApp</span><a href="${esc(B.whatsappHref)}" target="_blank" rel="noopener">${esc(B.whatsapp)}</a></p>
        <p><span class="mono">Where</span>${esc(B.where)}</p>
        <a class="btn btn-ghost wa" href="${esc(B.whatsappHref)}" target="_blank" rel="noopener">${esc(TK.whatsapp)} <span aria-hidden="true">↗</span></a>
      </div>
      <form class="form" id="form" novalidate>
        ${TK.fields.map((f, i) => `<label for="${fid(f)}">${esc(f)}</label>${i === TK.fields.length - 1 ? `<textarea id="${fid(f)}" name="${fid(f)}" rows="4"></textarea>` : `<input id="${fid(f)}" name="${fid(f)}" type="${f === 'Email' ? 'email' : 'text'}" ${f === 'Email' ? 'autocomplete="email"' : f === 'Your name' ? 'autocomplete="name"' : ''}>`}`).join('')}
        <div class="form-row"><button type="submit" class="btn btn-accent btn-lg" id="sendBtn">${esc(TK.submit)}</button><p class="form-note" id="formNote" aria-live="polite"></p></div>
      </form>
    </div>
    ${nextCue('home', 'Back to')}
  </div>`;
  $('#form').addEventListener('submit', (e) => {
    e.preventDefault();
    $('#formNote').textContent = 'Mockup only: nothing was sent.';
  });

  // Footer
  $('#foot').innerHTML = `<div class="wrap foot-in"><p>${esc(AO.footer.line)}</p><p class="foot-note">${esc(AO.footer.note)}</p></div>`;

  /* ---------- Mini-map and bottom bar ---------- */
  $('#minimap').innerHTML = `<div class="mm-head"><span class="mono">Town map</span><span class="mm-help">Click to jump</span></div>${miniSVG()}<p class="mm-here"><span class="here-dot" aria-hidden="true"></span><span>You are here:</span> <strong id="mmHere">Town square</strong></p>`;
  $('#bottombar').innerHTML = `<p class="bb-here"><span class="here-dot" aria-hidden="true"></span><strong id="bbHere">Town square</strong></p><ul class="bb-list">${stops.map((s) => `<li><a href="#${s.target}" data-go="${s.id}" data-bb="${s.id}" aria-label="${esc(s.name)}"><span>${num(s)}</span></a></li>`).join('')}</ul>`;

  /* ---------- Tip card ---------- */
  const tip = $('#tip');
  function showTip(el) {
    const st = S[el.dataset.stop];
    tip.innerHTML = `<span class="tip-num">Stop ${num(st)}</span><strong>${esc(st.name)}</strong><span class="tip-line">${esc(st.line)}</span><span class="pill pill-on">Open ↗</span>`;
    const r = el.getBoundingClientRect();
    const mini = el.classList.contains('mbld');
    tip.classList.toggle('tip-left', mini);
    let x = r.left + r.width / 2, y = r.top + Math.min(40, r.height * 0.2);
    if (el.dataset.stop === 'how' && !mini) { y = r.top + 10; }
    if (mini) { x = $('#minimap').getBoundingClientRect().left - 12; y = r.top + r.height / 2; }
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
    tip.classList.add('show');
  }
  const hideTip = () => tip.classList.remove('show');
  // Called after every (re)render of the town and the mini-map
  const wireStops = () => $$('.town .bld, .mini .mbld').forEach((el) => {
    el.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') showTip(el); });
    el.addEventListener('pointerleave', hideTip);
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) showTip(el); });
    el.addEventListener('blur', hideTip);
    el.addEventListener('click', (e) => { hideTip(); const ms = e.target.closest('[data-stage]'); go(el.dataset.stop, { zoom: el.classList.contains('bld'), target: ms ? 'stage-' + ms.dataset.stage : undefined }); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hideTip(); go(el.dataset.stop, { zoom: el.classList.contains('bld') }); } });
  });
  wireStops();

  /* ---------- Navigation: zoom then move ---------- */
  const cam = $('#cam'), veil = $('#veil');
  let busy = false;
  function scrollToId(id, smooth) {
    const el = document.getElementById(id);
    if (!el) return;
    const y = id === 'home' ? 0 : el.getBoundingClientRect().top + window.scrollY - 76;
    window.scrollTo({ top: y, behavior: smooth && !reduce ? 'smooth' : 'auto' });
  }
  function go(stopId, opts = {}) {
    const st = S[stopId];
    const target = opts.target || st.target;
    if (!opts.zoom || reduce || busy || window.innerWidth < 760) { scrollToId(target, true); return; }
    busy = true;
    const el = $(`.town .bld[data-stop="${stopId}"]`);
    const r = el.getBoundingClientRect(), c = cam.getBoundingClientRect();
    const ox = r.left + r.width / 2 - c.left, oy = r.top + r.height * 0.6 - c.top;
    cam.style.transformOrigin = `${ox}px ${oy}px`;
    cam.style.setProperty('--tx', `${c.width / 2 - ox}px`);
    cam.style.setProperty('--ty', `${Math.min(c.height, window.innerHeight) / 2 - oy}px`);
    document.body.classList.add('zooming');
    cam.classList.add('zoom');
    setTimeout(() => veil.classList.add('on'), 380);
    setTimeout(() => {
      scrollToId(target, false);
      veil.classList.remove('on');
      setTimeout(() => { cam.classList.add('nozoomanim'); cam.classList.remove('zoom'); document.body.classList.remove('zooming'); void cam.offsetWidth; cam.classList.remove('nozoomanim'); busy = false; }, 450);
    }, 820);
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-go]');
    if (!a) return;
    e.preventDefault();
    go(a.dataset.go, { target: a.dataset.target });
  });

  /* ---------- Where am I ---------- */
  const anchors = stops.map((s) => ({ s, el: document.getElementById(s.target) }));
  let current = null;
  const navLinks = $$('#menu a');
  function locate() {
    const line = window.innerHeight * 0.35;
    let found = anchors[0];
    for (const a of anchors) if (a.el.getBoundingClientRect().top <= line) found = a;
    const st = found.s;
    let extra = '';
    if (st.id === 'how') {
      const stg = $$('.stage').filter((el) => el.getBoundingClientRect().top <= window.innerHeight * 0.48).pop();
      if (stg) extra = AO.how.stages[+stg.dataset.i].name;
    }
    const key = st.id + extra;
    if (key === current) return;
    current = key;
    $('#crumbRest').innerHTML = st.id === 'home' ? '' : ` <span aria-hidden="true">›</span> ${esc(st.name)}${extra ? ` <span aria-hidden="true">›</span> ${esc(extra)}` : ''}`;
    navLinks.forEach((a) => { if (a.dataset.nav === st.nav) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    $('#mmHere').textContent = st.name;
    $('#bbHere').textContent = st.name + (extra ? ' › ' + extra : '');
    $$('[data-bb]').forEach((a) => { if (a.dataset.bb === st.id) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    $$('.mbld').forEach((g) => g.classList.toggle('is-here', g.dataset.stop === st.id));
    $$('.town .bld').forEach((g) => g.classList.toggle('is-here', g.dataset.stop === st.id));
    const [hx, hy] = stopCenter(st.id);
    $('#here').setAttribute('transform', `translate(${hx} ${hy - (st.id === 'how' ? 0 : 12)})`);
    document.body.classList.toggle('on-hero', st.id === 'home');
    const bbA = $(`[data-bb="${st.id}"]`);
    if (bbA && window.innerWidth < 760) bbA.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  window.addEventListener('scroll', locate, { passive: true });
  window.addEventListener('resize', () => { current = null; locate(); });
  locate();

  /* ---------- The town lives: agent dots and lights ---------- */
  const routes = [
    [[4.5, 4.5], [9.5, 4.5], [9.5, 9.5], [4.5, 9.5], [4.5, 4.5]],
    [[0.2, 4.5], [13.8, 4.5]],
    [[9.5, 0.2], [9.5, 13.8]],
    [[4.5, 13.8], [4.5, 0.2]],
    [[13.8, 9.5], [0.2, 9.5]],
    [[4.5, 0.2], [4.5, 9.5], [13.8, 9.5]],
    [[9.5, 13.8], [9.5, 4.5], [0.2, 4.5]],
  ];
  const routeLen = (r) => r.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - r[i][0], p[1] - r[i][1]), 0);
  function at(r, d) {
    for (let i = 1; i < r.length; i++) {
      const L = Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]);
      if (d <= L) { const t = d / L; return [r[i - 1][0] + (r[i][0] - r[i - 1][0]) * t, r[i - 1][1] + (r[i][1] - r[i - 1][1]) * t]; }
      d -= L;
    }
    return r[r.length - 1];
  }
  const agents = [];
  routes.forEach((r, i) => {
    const L = routeLen(r);
    const count = i === 0 ? 3 : 1;
    for (let k = 0; k < count; k++) agents.push({ r, L, d: (L / count) * k + i * 1.7, v: 0.9 + (i % 3) * 0.25, pingpong: r.length === 2, dir: 1 });
  });
  let agEls = [];
  function drawAgents() {
    const ac = C.agent.color || ACC;
    $('#agents').innerHTML = agents.map((a, i) => `<g class="agent" id="ag${i}"><circle class="agent-halo" r="7" fill="${ac}" opacity=".22"/><circle class="agent-dot-svg" r="3.4" fill="${ac}"/><circle class="agent-core" r="1.4" fill="${C.agent.core}"/></g>`).join('');
    agEls = agents.map((_, i) => $('#ag' + i));
    place();
  }
  function place() {
    agents.forEach((a, i) => {
      const [gx, gy] = at(a.r, ((a.d % a.L) + a.L) % a.L);
      const [x, y] = P(gx, gy, 0.25);
      agEls[i].setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    });
  }
  let heroVisible = true, last = 0;
  new IntersectionObserver((en) => { heroVisible = en[0].isIntersecting; }).observe($('#home'));

  // Live pointer over the hero, shared with themes (ctx.pointer)
  const hero = $('#home');
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, px: 0, py: 0, active: false };
  hero.addEventListener('pointermove', (e) => {
    const r = hero.getBoundingClientRect();
    pointer.px = e.clientX - r.left; pointer.py = e.clientY - r.top; pointer.active = true;
    pointer.tx = Math.max(-1, Math.min(1, (pointer.px / r.width) * 2 - 1));
    pointer.ty = Math.max(-1, Math.min(1, (pointer.py / r.height) * 2 - 1));
    if (reduce) { pointer.x = pointer.tx; pointer.y = pointer.ty; }
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { pointer.active = false; pointer.tx = 0; pointer.ty = 0; if (reduce) { pointer.x = 0; pointer.y = 0; } });

  function tick(t) {
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    if (heroVisible) {
      agents.forEach((a) => {
        if (a.pingpong) { a.d += a.dir * a.v * dt; if (a.d > a.L) { a.d = a.L; a.dir = -1; } if (a.d < 0) { a.d = 0; a.dir = 1; } }
        else a.d += a.v * dt;
      });
      place();
      const k = Math.min(1, dt * 6);
      pointer.x += (pointer.tx - pointer.x) * k; pointer.y += (pointer.ty - pointer.y) * k;
    }
    requestAnimationFrame(tick);
  }
  drawAgents();
  let wins = [];
  function lightWindows() {
    wins = $$('.town .win');
    wins.forEach((w, i) => { if (i % 5 === 0) w.classList.add('on'); });
  }
  lightWindows();
  if (!reduce) {
    requestAnimationFrame(tick);
    setInterval(() => { if (!heroVisible || !wins.length) return; const w = wins[Math.floor(Math.random() * wins.length)]; w.classList.toggle('on'); }, 450);
  }

  /* ---------- Try your AI OS ---------- */
  const state = { type: 'clinic', mods: new Set(['support', 'bookings']), mode: 'assisted', res: {}, confirm: {} };
  const typeChips = $$('#typeChips .chip'), modChips = $$('#modChips .chip'), modeBtns = $$('#modeSeg button');
  function rowsFor(n, max) {
    const rows = Math.ceil(n / max); const sizes = [];
    for (let i = 0; i < rows; i++) sizes.push(Math.floor(n / rows) + (i < n % rows ? 1 : 0));
    if (n > 1 && sizes.includes(1)) { sizes.pop(); sizes[sizes.length - 1] += 1; }
    return sizes;
  }
  function renderScreen() {
    const bt = OS.businessTypes.find((b) => b.id === state.type);
    const mods = OS.modules.filter((m) => state.mods.has(m.id));
    const mode = OS.modes.find((m) => m.id === state.mode);
    const words = (t) => t.replace(/\{customers\}/g, bt.customers).replace(/\{customer\}/g, bt.customer);
    typeChips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.type === state.type)));
    modChips.forEach((c) => c.setAttribute('aria-pressed', String(state.mods.has(c.dataset.mod))));
    modeBtns.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.mode === state.mode)));
    $('#modeLine').textContent = mode.line;

    const items = [];
    mods.forEach((m) => m.queue.forEach((q, i) => items.push({ key: m.id + i, m, text: words(q.text), big: q.value === 'Needs you' })));
    const waiting = [], done = [], back = [];
    items.forEach((it) => {
      const r = state.res[it.key];
      if (r === 'done') done.push({ ...it, how: 'Approved' });
      else if (r === 'back') back.push(it);
      else if (state.mode === 'auto' && !it.big) done.push({ ...it, how: 'Done on its own' });
      else waiting.push(it);
    });

    const wide = $('#screen').clientWidth > 560;
    const sizes = rowsFor(mods.length, wide ? 3 : 2);
    let k = 0; const spans = [];
    sizes.forEach((n) => { for (let i = 0; i < n; i++) spans[k++] = 6 / n; });
    const kpis = mods.map((m, i) => `<div class="kpi" style="grid-column: span ${spans[i]}"><span class="kpi-label">${esc(m.kpi.label)}</span><span class="kpi-v">${esc(m.kpi.value)}</span><span class="sample-mini">Sample</span></div>`).join('');

    const row = (it) => {
      if (state.confirm[it.key]) return `<li class="q q-confirm"><span class="q-mod">${esc(it.m.agent)}</span><p>${state.confirm[it.key] === 'done' ? 'Approved. Moved to Done.' : 'Sent back to the agent.'}</p></li>`;
      const shadow = state.mode === 'shadow';
      return `<li class="q"><span class="q-mod">${esc(it.m.agent)}</span><p>${esc(it.text)}</p>
        <div class="q-act">${shadow ? `<span class="draft">Draft only · nothing sent</span>` : `<button type="button" class="btn btn-sm btn-accent" data-act="done" data-key="${it.key}">Approve</button><button type="button" class="btn btn-sm btn-ghost" data-act="back" data-key="${it.key}">Send back</button>`}</div></li>`;
    };
    $('#screen').innerHTML = `
      <div class="scr-bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="scr-title">${esc(bt.company)} · ${esc(OS.eyebrow)}</span><span class="scr-mode">${esc(mode.name)}</span></div>
      <div class="scr-body">
        <nav class="scr-side" aria-label="Sample modules"><p class="scr-co">${esc(bt.company)}</p><ul>${mods.map((m) => `<li><span class="agent-dot" aria-hidden="true"></span>${esc(m.name)}</li>`).join('')}</ul></nav>
        <div class="scr-main">
          <div class="kpis">${kpis}</div>
          <div class="queue"><h4>${esc(OS.queueTitle)} <span class="count">${waiting.length}</span></h4>
            ${waiting.length ? `<ul>${waiting.map(row).join('')}</ul>` : `<p class="empty">Nothing waiting.</p>`}
          </div>
          <div class="lists">
            <div><h4>Done <span class="count">${done.length}</span></h4><ul class="mini-list">${done.map((d) => `<li><span class="ok" aria-hidden="true">✓</span>${esc(d.text)} <em>${d.how}</em></li>`).join('') || '<li class="empty">None yet.</li>'}</ul></div>
            <div><h4>Sent back <span class="count">${back.length}</span></h4><ul class="mini-list">${back.map((d) => `<li><span class="bk" aria-hidden="true">↩</span>${esc(d.text)}</li>`).join('') || '<li class="empty">None yet.</li>'}</ul></div>
          </div>
        </div>
      </div>
      <p class="scr-note">${esc(OS.sampleNote)}</p>`;
  }
  $('#typeChips').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; state.type = b.dataset.type; renderScreen(); });
  $('#modChips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    const id = b.dataset.mod;
    if (state.mods.has(id)) {
      if (state.mods.size === 1) { $('#keepNote').textContent = 'Keep at least one module.'; return; }
      state.mods.delete(id);
    } else state.mods.add(id);
    $('#keepNote').textContent = '';
    renderScreen();
  });
  $('#modeSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.mode = b.dataset.mode; state.res = {}; state.confirm = {}; renderScreen(); });
  $('#screen').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const key = b.dataset.key, act = b.dataset.act;
    state.confirm[key] = act; renderScreen();
    setTimeout(() => { delete state.confirm[key]; state.res[key] = act; renderScreen(); }, 1300);
  });
  renderScreen();
  window.addEventListener('resize', renderScreen);

  /* ---------- How we work: sticky dashboard ---------- */
  let stageI = -1, token = 0;
  const stat = $('#statN');
  function chartSVG(series) {
    const w = 340, h = 150, l = 30, b = 22, t = 10, r = 8;
    const max = 60;
    const X = (i) => l + (i / (series.length - 1)) * (w - l - r);
    const Y = (v) => t + (1 - v / max) * (h - t - b);
    const line = series.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
    const area = `${line}L${X(series.length - 1)},${h - b}L${X(0)},${h - b}Z`;
    let g = '';
    [0, 20, 40, 60].forEach((v) => { g += `<line x1="${l}" x2="${w - r}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${l - 6}" y="${Y(v) + 3}" text-anchor="end" class="axis">${v}</text>`; });
    [0, 5, 11].forEach((i) => { g += `<text x="${X(i)}" y="${h - 6}" text-anchor="middle" class="axis">${i + 1}</text>`; });
    return `<svg viewBox="0 0 ${w} ${h}" class="chart-svg" role="img" aria-label="Sample chart: tasks handled by agents each week, rising from ${series[0]} to ${series[series.length - 1]}">
      <defs><linearGradient id="af" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="chart-stop" stop-color="${ACC}" stop-opacity=".35"/><stop offset="1" class="chart-stop" stop-color="${ACC}" stop-opacity="0"/></linearGradient><clipPath id="cl"><rect id="clipR" x="0" y="0" width="0" height="${h}"/></clipPath></defs>
      ${g}<line x1="${l}" x2="${l}" y1="${t}" y2="${h - b}" class="ax"/><line x1="${l}" x2="${w - r}" y1="${h - b}" y2="${h - b}" class="ax"/>
      <g clip-path="url(#cl)"><path d="${area}" fill="url(#af)"/><path d="${line}" class="chart-line" fill="none" stroke="${ACC}" stroke-width="2.5" stroke-linejoin="round"/></g>
      <line id="hovL" x1="0" x2="0" y1="${t}" y2="${h - b}" class="hov" visibility="hidden"/><circle id="hovC" class="chart-dot" r="4.5" fill="#fff" stroke="${ACC}" stroke-width="2.5" visibility="hidden"/>
      <rect x="${l}" y="${t}" width="${w - l - r}" height="${h - t - b}" fill="transparent" id="hovZone"/>
    </svg><p class="axis-cap">Week</p><div class="hov-card" id="hovCard" hidden></div>`;
  }
  function setStage(i) {
    if (i === stageI) return;
    stageI = i; const my = ++token;
    const d = HW.stages[i].dash;
    $$('.marker').forEach((m, k) => m.setAttribute('aria-current', k === i ? 'step' : 'false'));
    $$('.stage').forEach((s, k) => s.classList.toggle('active', k === i));
    const body = $('#dashBody');
    body.classList.add('swap');
    setTimeout(() => {
      if (my !== token) return;
      $('#dashTitle').textContent = d.title;
      $('#statLabel').textContent = d.stat.label;
      $('#statOf').textContent = d.stat.of ? `of ${d.stat.of}` : '';
      $('#dlist').innerHTML = d.list.map((li) => `<li class="di st-${li.state}"><span class="di-ic" aria-hidden="true"></span><span>${esc(li.label)}</span><span class="vh"> (${li.state})</span></li>`).join('');
      const ch = $('#chart');
      if (d.series) { ch.hidden = false; ch.innerHTML = chartSVG(d.series); wireChart(d.series); } else { ch.hidden = true; ch.innerHTML = ''; }
      body.classList.remove('swap');
      const fmt = (n) => Math.round(n).toLocaleString('en-GB');
      if (reduce) {
        stat.textContent = fmt(d.stat.to);
        $$('#dlist .di').forEach((el) => el.classList.add('in'));
        const cr = $('#clipR'); if (cr) cr.setAttribute('width', 400);
        return;
      }
      const t0 = performance.now(), dur = 1800;
      const step = (t) => {
        if (my !== token) return;
        const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        stat.textContent = fmt(d.stat.from + (d.stat.to - d.stat.from) * e);
        const cr = $('#clipR'); if (cr) cr.setAttribute('width', 400 * e);
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      $$('#dlist .di').forEach((el, k) => setTimeout(() => { if (my === token) el.classList.add('in'); }, 450 + k * 520));
    }, reduce ? 0 : 380);
  }
  function wireChart(series) {
    const zone = $('#hovZone'), card = $('#hovCard'), L = $('#hovL'), dot = $('#hovC');
    const svg = zone.ownerSVGElement;
    const w = 340, l = 30, r = 8, t = 10, h = 150, b = 22, max = 60;
    const show = (clientX) => {
      const box = svg.getBoundingClientRect();
      const sx = (clientX - box.left) * (w / box.width);
      const i = Math.max(0, Math.min(series.length - 1, Math.round(((sx - l) / (w - l - r)) * (series.length - 1))));
      const x = l + (i / (series.length - 1)) * (w - l - r), y = t + (1 - series[i] / max) * (h - t - b);
      L.setAttribute('x1', x); L.setAttribute('x2', x); L.setAttribute('visibility', 'visible');
      dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.setAttribute('visibility', 'visible');
      card.hidden = false; card.innerHTML = `<strong>Week ${i + 1}</strong> ${series[i]} <span class="sample-mini">Sample</span>`;
      card.style.left = (x / w) * 100 + '%'; card.style.top = (y / h) * box.height + 'px';
    };
    zone.addEventListener('pointermove', (e) => show(e.clientX));
    zone.addEventListener('pointerleave', () => { card.hidden = true; L.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); });
  }
  const stageEls = $$('.stage');
  const pickStage = () => {
    let i = 0;
    stageEls.forEach((el, k) => { if (el.getBoundingClientRect().top <= window.innerHeight * 0.48) i = k; });
    setStage(i);
  };
  window.addEventListener('scroll', pickStage, { passive: true });
  pickStage();
  $$('.marker').forEach((m) => m.addEventListener('click', () => {
    const el = $('#stage-' + HW.stages[+m.dataset.i].id);
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.3, behavior: reduce ? 'auto' : 'smooth' });
  }));

  /* ---------- Themes: apply, re-render, mount ---------- */
  const townWrap = $('#townWrap');
  let dispose = null, layers = [];
  // ctx.layer(name): a div covering the hero art area, behind ('back') or in front of ('front') the town
  function layer(name = 'front', where) {
    where = where || (name === 'back' ? 'back' : 'front');
    let el = layers.find((l) => l.dataset.layer === name);
    if (el) return el;
    el = document.createElement('div');
    el.className = `theme-layer theme-layer-${where}`;
    el.dataset.layer = name;
    el.setAttribute('aria-hidden', 'true');
    if (where === 'back') cam.insertBefore(el, townWrap); else cam.appendChild(el);
    layers.push(el);
    return el;
  }
  // Theme <defs> and filter live in one always-rendered SVG so every town, icon and mini-map can use them
  function defsHost() {
    let host = $('#themeDefs');
    if (!host) {
      host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      host.id = 'themeDefs';
      host.setAttribute('aria-hidden', 'true');
      host.setAttribute('width', '0'); host.setAttribute('height', '0');
      host.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
      document.body.prepend(host);
    }
    host.innerHTML = `<defs>${ART.defs || ''}${(ART.filter && ART.filter.markup) || ''}</defs>`;
  }
  function useFonts(t) {
    $$('link[data-theme-font]').forEach((l) => { if (l.dataset.themeFont !== t.id) l.remove(); });
    (t.fonts || []).forEach((href) => {
      if ($$('link[data-theme-font]').some((l) => l.href === new URL(href, location.href).href)) return;
      const l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = href; l.dataset.themeFont = t.id;
      document.head.appendChild(l);
    });
  }
  function renderArt() {
    hideTip();
    townWrap.innerHTML = townSVG();
    const mini = $('#minimap svg.mini');
    if (mini) mini.outerHTML = miniSVG();
    $$('svg[data-icon]').forEach((el) => { el.outerHTML = iconSVG(el.dataset.icon, el.getAttribute('class')); });
    wireStops();
    drawAgents();
    lightWindows();
    current = null;
    locate();
  }
  function makeCtx() {
    const svg = $('svg.town', townWrap);
    return {
      theme, palette: C, art: ART,
      hero, cam, townWrap, svg,
      buildings: new Map($$('.bld', svg).map((g) => [g.dataset.stop, g])),
      stops, pointer, reduced: reduce,
      isHeroVisible: () => heroVisible,
      layer,
      iso: P,
      // Town grid point (gx, gy, gz) to px inside the hero / layers (valid when not zooming)
      project(gx, gy, gz = 0) {
        const [sx, sy] = P(gx, gy, gz);
        const q = new DOMPoint(sx, sy).matrixTransform(svg.getScreenCTM());
        const h = hero.getBoundingClientRect();
        return { x: q.x - h.left, y: q.y - h.top };
      },
    };
  }
  function setTheme(id, opts = {}) {
    const t = TT.get(id) || TT.get('today');
    if (dispose) { try { dispose(); } catch (e) { console.error('Theme dispose failed', theme.id, e); } dispose = null; }
    layers.forEach((l) => l.remove()); layers = [];
    document.documentElement.dataset.theme = t.id;
    usePalette(t);
    useFonts(t);
    defsHost();
    if (opts.render !== false) renderArt();
    if (typeof t.mount === 'function') {
      try { const d = t.mount(makeCtx()); if (typeof d === 'function') dispose = d; } catch (e) { console.error('Theme mount failed', t.id, e); }
    }
    document.dispatchEvent(new CustomEvent('townthemechange', { detail: { id: t.id, name: t.name } }));
  }
  window.TownApp = { setTheme, get theme() { return theme.id; } };
  setTheme(theme.id, { render: false }); // the page was first drawn with this palette already
})();
