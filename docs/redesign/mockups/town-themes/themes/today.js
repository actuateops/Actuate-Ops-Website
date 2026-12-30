/* Theme "today": the town as it is now (mockup A). This palette is the base
   every other theme is merged over, so it must list every key. */
TownThemes.register({
  id: 'today',
  name: 'Today',
  line: 'The town as it is now',
  palette: {
    accent: '#ff6a3d',
    // Main colour of each building (6-digit hex: the faces are shaded from it)
    stops: {
      build: '#e7b77a', grow: '#8fb3d9', design: '#e79a8f', data: '#b7acd9', care: '#8fcab0',
      aios: '#2c3344', how: '#f3c2ab', work: '#efe2c4', about: '#f2b8a0', talk: '#4a6fa5',
    },
    // Box shading: + lightens towards white, - darkens towards black (0 = flat)
    shade: { top: 0.16, left: -0.06, right: -0.24, roofBack: 0.1, roofEnd: -0.2, roofFront: 0.05 },
    halo: '#fff',
    ground: { top: '#dfe5d2', left: '#c9cfbd', right: '#b2b9a5', mini: '#e4e8da' },
    road: { fill: '#cfd1c8', how: '#f3c9b4', howCross: '#f0bea6', line: '#fff', lineOpacity: 0.85 },
    plate: { fill: '#ece6d6', aios: '#e4dfd2', about: '#e3ead6' },
    tree: { leaf: '#8fb889', leaf2: '#9cc28f', trunk: '#8a6f55', shadow: 'rgba(40,50,40,.12)', highlight: 0.25 },
    win: { left: '#cfe0ee', right: '#b9cfe2' },
    metal: '#4b5368',
    milestone: { post: '#1d2230', sign: '#1d2230', text: '#fff', shadow: 'rgba(0,0,0,.14)' },
    agent: { core: '#fff' }, // agent.color defaults to accent
    mini: { how: '#1d2230', hereRing: '#fff' }, // mini.here defaults to accent
    // Per-building details. Keys marked "accent" default to palette.accent when left out.
    details: {
      build: { skylight: '#cfe3f0', crate: '#c99a5b', crateTop: '#d8ae74' },
      grow: { winLeft: '#dbe8f3', winRight: '#b3c9de' /* beacon: accent */ },
      design: { winLeft: '#f4e3dc', winRight: '#e7cfc6', roof: '#c9675a', dormer: '#d9ecf5' },
      data: { winLeft: '#e6e1f5', winRight: '#cbc4e6', dome: '#f5f3fb', domeShade: '#dcd7ee', slit: '#4b5368', scope: '#4b5368' },
      care: { sign: '#ffffff', cross: '#3e9a75', roofBox: '#d5e8df', van: '#ffffff', vanWindow: '#9fb4c4', vanStripe: '#3e9a75' },
      aios: { door: '#11151e', top: '#3a4357', glowTop: '#ffb59b', glowTopSide: '#f0906d', coreInner: '#ffd7c8' /* glow, core: accent */ },
      work: { columns: '#c9b88f', band: '#2b2f3a', winRight: '#e0d3b1', board: '#2b2f3a', boardFace: '#f6efe0', boardBlue: '#8fb3d9' /* boardAccent: accent */ },
      about: { roof: '#b4705a', door: '#6b4a3a', winLeft: '#fff1d6', winRight: '#f0d9b5', fence: '#fff' },
      talk: { winLeft: '#d7e4f3', winRight: '#a9bfdb', door: '#e8f1fb' /* awning, flag: accent */ },
      vault: { body: '#2c3344', door: '#3a4357', shelf: '#e9e3d3', plate: '#ece6d6' /* ring: accent */ },
    },
  },
  art: {},
  fonts: [],
});
