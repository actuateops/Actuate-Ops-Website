// Makes the shareable images of Neelesh's card QR code from the QR itself
// (public/card/neelesh-qr.svg), into docs/card/ at the repo root:
// - neelesh-card-phone.png: 1080 x 1920, to keep in Photos or set as the lock
//   screen and show people when you meet them. Also copied to
//   public/card/neelesh-card.png, the card page's Save the QR image link.
// - neelesh-qr-print.png: 1200 px square, for printing (the SVG is the vector copy)
//
// The QR was made once, with the free qrcode tool (not a site dependency):
//   npx -y qrcode@1.5.4 -t svg -e M -m 2 -d "#1f2f52ff" -l "#ffffffff" \
//     -o public/card/neelesh-qr.svg "https://actuateops.com/card/neelesh?src=qr"
// It must keep pointing at CARD_URL in src/data/town/card.ts; printed copies
// rely on that address never changing. Run by hand: node scripts/make-card-qr.ts
// Uses sharp, which Astro already installs for its image service.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { CARD_PERSON as P, CARD_WORDS as W } from "../src/data/town/card.ts";
const qrFile = fileURLToPath(new URL("../public/card/neelesh-qr.svg", import.meta.url));
const outDir = fileURLToPath(new URL("../../docs/card/", import.meta.url));
mkdirSync(outDir, { recursive: true });
const qrSvg = readFileSync(qrFile);
const qrPng = (size: number) => sharp(qrSvg, { density: 1200 }).resize(size, size, { kernel: "nearest" }).png().toBuffer();
// Print copy: the QR alone.
await sharp(await qrPng(1200)).toFile(`${outDir}neelesh-qr-print.png`);
// Phone copy: paper background, the mark, name, role, the QR on a white card, and a line.
const W_ = 1080;
const H = 1920;
const qrSize = 720;
const qrTop = 760;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const bg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W_}" height="${H}">
  <rect width="100%" height="100%" fill="#f3ead8"/>
  <rect x="${(W_ - qrSize - 80) / 2 + 16}" y="${qrTop - 40 + 16}" width="${qrSize + 80}" height="${qrSize + 80}" fill="#93a9cf"/>
  <rect x="${(W_ - qrSize - 80) / 2}" y="${qrTop - 40}" width="${qrSize + 80}" height="${qrSize + 80}" fill="#ffffff"/>
  <g transform="translate(${W_ / 2 - 60} 300) scale(3.75)">
    <path d="M16 3 28 10 16 17 4 10Z" fill="#b8492b"/>
    <path d="M4 10v12l12 7V17Z" fill="#1f2f52"/>
    <path d="M28 10v12l-12 7V17Z" fill="#e3a940"/>
  </g>
  <text x="50%" y="560" text-anchor="middle" font-family="Georgia, serif" font-size="88" font-weight="600" fill="#1f2f52">${esc(`${P.first} ${P.last}`)}</text>
  <text x="50%" y="640" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="40" fill="#4a5470">${esc(W.role)}</text>
  <text x="50%" y="${qrTop + qrSize + 140}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="44" font-weight="700" fill="#1f2f52">${esc(W.image.scan)}</text>
  <text x="50%" y="${qrTop + qrSize + 210}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="34" fill="#4a5470">${esc(W.image.address)}</text>
</svg>`;
const phone = await sharp(Buffer.from(bg))
  .composite([{ input: await qrPng(qrSize), left: (W_ - qrSize) / 2, top: qrTop }])
  .png({ compressionLevel: 9 })
  .toBuffer();
const publicCopy = fileURLToPath(new URL("../public/card/neelesh-card.png", import.meta.url));
writeFileSync(`${outDir}neelesh-card-phone.png`, phone);
writeFileSync(publicCopy, phone);
console.log(`Wrote ${outDir}neelesh-card-phone.png, neelesh-qr-print.png and ${publicCopy}`);
