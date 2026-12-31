// Makes the raster icons in public/ from the Actuate Ops mark:
// - favicon.ico (16, 32 and 48 px) for Safari, older browsers and search results
// - apple-touch-icon.png (180 px, mark on the paper colour) for iPhone home screens
// public/favicon.svg is the main icon; keep its three paths in step with
// components/town/BrandMark.astro. Run by hand after changing the mark:
//   node scripts/make-icons.ts
// Uses sharp, which Astro already installs for its image service.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const out = (name: string) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));

const PATHS = `
  <path d="M16 3 28 10 16 17 4 10Z" fill="#b8492b"/>
  <path d="M4 10v12l12 7V17Z" fill="#1f2f52"/>
  <path d="M28 10v12l-12 7V17Z" fill="#e3a940"/>`;

// Transparent, mark filling the square (as in favicon.svg).
const tight = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="2 2 28 28">${PATHS}</svg>`;
// On the paper colour with room around it: iOS rounds the corners itself.
const padded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 38 38"><rect x="-3" y="-3" width="38" height="38" fill="#f3ead8"/>${PATHS}</svg>`;

const png = (svg: string, size: number) =>
  sharp(Buffer.from(svg), { density: 72 * (size / 28) * 4 }).resize(size, size).png().toBuffer();

// An .ico file is a small header plus PNG images (supported since Windows Vista).
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const at = 6 + 16 * i;
    header.writeUInt8(size, at);
    header.writeUInt8(size, at + 1);
    header.writeUInt8(0, at + 2);
    header.writeUInt8(0, at + 3);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(data.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.data)]);
}

const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(async (size) => ({ size, data: await png(tight, size) })));
writeFileSync(out("favicon.ico"), ico(images));
writeFileSync(out("apple-touch-icon.png"), await png(padded, 180));
console.log("Wrote public/favicon.ico and public/apple-touch-icon.png");
