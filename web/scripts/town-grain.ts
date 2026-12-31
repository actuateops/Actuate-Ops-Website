// Makes public/images/town/grain.png: a small tiled paper-grain image for the
// Paper cut look (warm brown specks on transparent). A tiny PNG costs less to
// paint than an SVG turbulence filter, so phones get the grain for free.
// Run once: `node scripts/town-grain.ts`. Deterministic (fixed seed).
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const SIZE = 96;
const out = fileURLToPath(new URL("../public/images/town/grain.png", import.meta.url));
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
// Grey + alpha rows, each with a filter byte. A few alpha levels keep it small.
const levels = [0, 0, 0, 10, 18, 30];
const raw = Buffer.alloc(SIZE * (1 + SIZE * 2));
for (let y = 0; y < SIZE; y++) {
  const row = y * (1 + SIZE * 2);
  raw[row] = 0;
  for (let x = 0; x < SIZE; x++) {
    raw[row + 1 + x * 2] = 58; // warm dark grey (multiplied over the paper)
    raw[row + 2 + x * 2] = levels[Math.floor(rand() * levels.length)]!;
  }
}
const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 4; // grey + alpha
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
mkdirSync(fileURLToPath(new URL("../public/images/town/", import.meta.url)), { recursive: true });
writeFileSync(out, png);
console.log(`grain.png: ${png.length} bytes`);
