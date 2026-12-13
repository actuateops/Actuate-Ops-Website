// Where the case study's machine draws each part and pipe. Two layouts: a
// wide one for laptops and tablets, a tall one for phones. Coordinates are
// in the SVG's own units ([x, y, width, height]); pipes are SVG paths drawn
// from the first part named to the second, which is the way a bill travels.

type Box = [number, number, number, number];

export interface MachineLayout {
  view: [number, number];
  captions: boolean;
  zones: Record<"region" | "backend" | "data", Box>;
  labels: Record<"devices" | "outside", [number, number]>;
  parts: Record<string, Box>;
  pipes: Record<string, string>;
}

export const LAYOUTS: Record<"wide" | "tall", MachineLayout> = {
  wide: {
    view: [1000, 724],
    captions: true,
    zones: { region: [290, 16, 696, 694], backend: [312, 64, 652, 300], data: [312, 400, 652, 262] },
    labels: { devices: [20, 34], outside: [20, 556] },
    parts: {
      phone: [20, 64, 220, 118],
      dashboard: [20, 226, 220, 118],
      connector: [20, 404, 220, 110],
      accounting: [20, 572, 220, 110],
      signin: [334, 104, 608, 74],
      upload: [334, 206, 190, 136],
      queue: [543, 206, 190, 136],
      reading: [752, 206, 190, 136],
      vault: [334, 446, 294, 192],
      database: [648, 446, 294, 192],
    },
    pipes: {
      "phone-signin": "M240 110 C 290 110, 290 141, 334 141",
      "dashboard-signin": "M240 262 C 300 262, 300 160, 334 160",
      "phone-upload": "M240 150 C 290 150, 300 274, 334 274",
      "upload-queue": "M524 274 L 543 274",
      "queue-reading": "M733 274 L 752 274",
      "upload-vault": "M429 342 L 429 446",
      "reading-database": "M847 342 L 847 446",
      "database-dashboard": "M700 638 L 700 676 L 272 676 C 262 676, 262 310, 240 310",
      "database-connector": "M760 638 L 760 694 L 282 694 C 268 694, 268 460, 240 460",
      "connector-accounting": "M130 514 L 130 572",
    },
  },
  tall: {
    view: [500, 1010],
    captions: false,
    zones: { region: [8, 196, 484, 644], backend: [22, 242, 456, 300], data: [22, 572, 456, 238] },
    labels: { devices: [14, 30], outside: [264, 870] },
    parts: {
      phone: [14, 46, 226, 112],
      dashboard: [260, 46, 226, 112],
      connector: [14, 886, 226, 108],
      accounting: [260, 886, 226, 108],
      signin: [38, 282, 424, 66],
      upload: [38, 376, 130, 146],
      queue: [185, 376, 130, 146],
      reading: [332, 376, 130, 146],
      vault: [38, 612, 206, 180],
      database: [256, 612, 206, 180],
    },
    pipes: {
      "phone-signin": "M127 158 L 127 282",
      "dashboard-signin": "M373 158 L 373 282",
      "phone-upload": "M40 158 L 40 250 C 40 262, 30 262, 30 276 L 30 440 L 38 440",
      "upload-queue": "M168 449 L 185 449",
      "queue-reading": "M315 449 L 332 449",
      "upload-vault": "M103 522 L 103 612",
      "reading-database": "M397 522 L 397 612",
      "database-dashboard": "M462 700 L 484 700 L 484 176 C 484 166, 470 166, 440 166 L 440 158",
      "database-connector": "M330 792 L 330 850 C 330 866, 127 862, 127 886",
      "connector-accounting": "M240 940 L 260 940",
    },
  },
};

/** Line icons (24×24) for each part. */
export const ICONS: Record<string, string> = {
  phone: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2",
  dashboard: "M3 4h18v12H3zM8 20h8M12 16v4",
  connector: "M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5",
  accounting: "M5 4h10a3 3 0 0 1 3 3v14H8a3 3 0 0 1-3-3zM5 18a3 3 0 0 1 3-3h10M9 8h5",
  signin: "M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5zM9 12l2 2 4-4",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  queue: "M4 6h16M4 12h16M4 18h10",
  reading: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 12h8",
  vault: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  database: "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
};

/** Splits a name into lines of at most `max` characters, at spaces. */
export function wrapWords(name: string, max: number): string[] {
  const lines = [""];
  for (const w of name.split(" ")) {
    const last = lines[lines.length - 1]!;
    if (last && `${last} ${w}`.length > max) lines.push(w);
    else lines[lines.length - 1] = last ? `${last} ${w}` : w;
  }
  return lines;
}
