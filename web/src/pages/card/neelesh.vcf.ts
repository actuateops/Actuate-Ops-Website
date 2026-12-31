// The contact file behind the card's Save contact button (/card/neelesh.vcf),
// built at build time from data/town/card.ts with the About page portrait as
// a small JPEG inside it. Content-Type and file name are set in public/_headers.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { APIRoute } from "astro";
import sharp from "sharp";
import { CARD_PERSON as P } from "../../data/town/card.ts";
import { buildVCard } from "../../lib/town/vcard.ts";
export const GET: APIRoute = async () => {
  const portrait = await readFile(join(process.cwd(), "public", P.photo));
  const jpeg = await sharp(portrait).resize(256, 256).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  const body = buildVCard({
    first: P.first,
    last: P.last,
    title: P.title,
    org: P.org,
    phoneDigits: P.phone.digits,
    email: P.email,
    website: P.website,
    city: P.city,
    country: P.country,
    photoJpegBase64: jpeg.toString("base64"),
  });
  return new Response(body, { headers: { "content-type": "text/vcard; charset=utf-8" } });
};
