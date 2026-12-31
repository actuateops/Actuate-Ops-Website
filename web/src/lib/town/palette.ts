// The Paper cut palette for the town drawing (riso inks on cream card).
// Ported from docs/redesign/mockups/town-themes/themes/paper.js merged over
// today.js. The SVG is drawn at build time with these colours; CSS only adds
// effects (lift, glow, lit windows), see src/styles/town/town.css.
export const PAPER = {
  accent: "#b8492b",
  shadow: "#3a2614",
  misreg: "#d9776a",
  stops: {
    build: "#e3a940", grow: "#6e9bae", design: "#e3a39b", data: "#93a9cf", care: "#93ab84",
    aios: "#24375e", how: "#ebbcab", work: "#efe0c0", about: "#d98a6a", talk: "#3f5f96",
  } as Record<string, string>,
  // Card faces: nearly flat colour, the shadows do the depth
  shade: { top: 0.12, left: -0.05, right: -0.17, roofBack: 0.1, roofEnd: -0.16, roofFront: 0.02 },
  halo: "#fbf4e4",
  ground: { top: "#e8d9b9", left: "#cbb184", right: "#b4986c", mini: "#ecdfc2" },
  road: { fill: "#d6c19a", how: "#ebbcab", howCross: "#e5ae9a", line: "#fbf4e4", lineOpacity: 0.95 },
  plate: { fill: "#f6eedb", aios: "#ece3d0", about: "#f3e6d0" },
  tree: { leaf: "#6f8f62", leaf2: "#a3b26a", trunk: "#7a5a3e", highlight: 0.22, vein: "#fbf4e4" },
  win: { left: "#f6eedb", right: "#e9dcc0" },
  metal: "#24375e",
  milestone: { post: "#24375e", sign: "#24375e", text: "#fbf4e4" },
  mini: { how: "#24375e", here: "#b8492b", hereRing: "#fbf4e4" },
  details: {
    build: { skylight: "#f6eedb", crate: "#c4532f", crateTop: "#d9765a" },
    grow: { winLeft: "#f6eedb", winRight: "#dcd0b4", beacon: "#b8492b" },
    design: { winLeft: "#f8ece0", winRight: "#eed7cc", roof: "#b8492b", dormer: "#f6eedb" },
    data: { winLeft: "#f2eee6", winRight: "#d9dcea", dome: "#f8f1e2", domeShade: "#e3d6bd", slit: "#24375e", scope: "#24375e" },
    care: { sign: "#fbf4e4", cross: "#b8492b", roofBox: "#dfe5cf", van: "#fbf4e4", vanWindow: "#93a9cf", vanStripe: "#b8492b" },
    aios: { door: "#141f38", top: "#3a5285", glowTop: "#f0b08f", glowTopSide: "#d9765a", glow: "#e07a52", core: "#e07a52", coreInner: "#f6d6b8" },
    work: { columns: "#d8c59a", band: "#24375e", winRight: "#e3d3ad", board: "#24375e", boardFace: "#fbf4e4", boardBlue: "#93a9cf", boardAccent: "#b8492b" },
    about: { roof: "#8f3f2a", door: "#5a3a2a", winLeft: "#fbf0d6", winRight: "#efd9b3", fence: "#fbf4e4" },
    talk: { winLeft: "#f6eedb", winRight: "#d8d2c4", door: "#f6eedb", awning: "#b8492b", flag: "#b8492b" },
    vault: { body: "#24375e", door: "#3a5285", shelf: "#efe0c0", plate: "#f6eedb", ring: "#b8492b" },
  },
};
