/* Theme "glass-light": light frosted glass over a warm flowing wallpaper.
   Uses the shared builder window.GlassTown from glass-dark.js (loaded first):
   same wallpaper shapes in a lighter key, pale frosted glass town, and the
   same pointer parallax and sheen. Structure CSS is shared in
   glass-dark.css; glass-light.css sets this theme's tokens. */
(() => {
  'use strict';
  if (!window.GlassTown) return; // glass-dark.js failed to load: the picker falls back to today
  const ACC = '#ee8a2b';
  const stops = {
    build: '#f3c08a', grow: '#f2a582', design: '#f09c92', data: '#c9aaea', care: '#9cd2b6',
    aios: '#f59a3a', work: '#eccf9e', about: '#f3aa8a', talk: '#aab2f2',
  };
  TownThemes.register(GlassTown.make({
    id: 'glass-light',
    name: 'Glass light',
    line: 'Light frosted glass over a warm flowing wallpaper',
    stops,
    vault: '#f0b47a',
    glass: {
      deep: '#8a4636',
      top: [0.62, 0.74, 0.12, 0.56],
      left: [0.55, 0.66, 0.06, 0.52, 0.22, 0.58],
      right: [0.3, 0.6, 0.18, 0.56, 0.36, 0.64],
      glow: 0.7, light: 0.6, lightTint: '#fff1de', pool: ACC,
    },
    wall: {
      base: '#f3d9d4',
      blobs: [[230, 90, 430, '#ffc66e', 0.95], [760, 470, 380, '#f68c5c', 0.55], [1080, 900, 430, '#e27ca8', 0.5], [1480, 1000, 330, '#b392e0', 0.5], [1500, 120, 280, '#f8e6e4', 1]],
      shadow: '#7a2a40', shadowOp: 0.26, edge: '#fff7ea', edgeOp: 0.85,
      petals: [
        { tip: [1040, -220], up: 560, c: ['#ffe4a4', '#ffc070', '#f69c4a'] },
        { tip: [1560, 40], up: 500, c: ['#ffcf8a', '#f9a35c', '#ee7e4c'] },
        { tip: [1820, 360], up: 450, c: ['#ffb690', '#f47e62', '#d95e6e'] },
        { tip: [1840, 690], up: 400, c: ['#f6a6c4', '#e074a2', '#bd5e9c'] },
        { tip: [1760, 1000], up: 330, c: ['#d8bcf4', '#ae8ee0', '#9070cc'] },
      ],
    },
    palette: {
      accent: ACC,
      stops,
      halo: '#ffffff',
      ground: { top: '#fbeae4', left: '#f3d6cc', right: '#e6bfb4', mini: '#fbeae4' },
      road: { fill: '#e9cfc6', how: '#f8c79a', howCross: '#f5b880', line: '#ffffff', lineOpacity: 0.85 },
      plate: { fill: '#fff4ef', aios: '#fff4ef', about: '#fff4ef' },
      tree: { leaf: '#ffcaa8', leaf2: '#f8b8b0', trunk: '#a8765e', shadow: 'rgba(120,50,40,.12)', highlight: 0.4 },
      win: { left: '#ffffff', right: '#fbe6dc' },
      metal: '#5a3d30',
      milestone: { post: '#5a3d30', sign: '#fff6ee', text: '#2b1a14', shadow: 'rgba(90,40,30,.16)' },
      agent: { core: '#ffffff' },
      mini: { how: '#5a3d30', hereRing: '#ffffff' },
      details: {
        build: { skylight: '#ffffff', crate: '#e8a86a', crateTop: '#f4c08c' },
        grow: { winLeft: '#ffffff', winRight: '#fbe6dc' },
        design: { winLeft: '#ffffff', winRight: '#fbe6dc', roof: '#f09c92', dormer: '#ffffff' },
        data: { winLeft: '#ffffff', winRight: '#fbe6dc', dome: '#efe4fb', domeShade: '#cdb8ec', slit: '#5a3d30', scope: '#5a3d30' },
        care: { sign: '#ffffff', cross: '#2f8a62', roofBox: '#cdeedd', van: '#ffffff', vanWindow: '#a8bccb', vanStripe: '#2f8a62' },
        aios: { door: '#5a2a14', top: '#f8b060', glowTop: '#ffd8a8', glowTopSide: '#ffbc78', coreInner: '#fff4e4' },
        work: { columns: '#fff0dc', band: '#5a3d30', winRight: '#ffffff', board: '#5a3d30', boardFace: '#ffffff', boardBlue: '#aab2f2' },
        about: { roof: '#f3aa8a', door: '#7a4a38', winLeft: '#fff6e8', winRight: '#fbe6dc', fence: '#ffffff' },
        talk: { winLeft: '#ffffff', winRight: '#fbe6dc', door: '#ffffff' },
        vault: { body: '#f0b47a', door: '#c87a40', shelf: '#ffffff', plate: '#fff4ef' },
      },
    },
  }));
})();
