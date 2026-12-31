// The contact file behind each card's Save contact button (/card/<id>.vcf),
// built at build time from data/town/card.ts with the person's About page
// portrait as a small JPEG inside it. Content-Type and file name are set in
// public/_headers.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { APIRoute, GetStaticPaths } from "astro";
import sharp from "sharp";
import { CARDS, ORG, card } from "../../data/town/card.ts";
import { buildVCard } from "../../lib/town/vcard.ts";
export const getStaticPaths = (() => CARDS.map((p) => ({ params: { id: p.id } }))) satisfies GetStaticPaths;
export const GET: APIRoute = async ({ params }) => {
  const p = card(params.id!);
  const portrait = await readFile(join(process.cwd(), "public", p.photo.src));
  const jpeg = await sharp(portrait).resize(256, 256).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  const body = buildVCard({
    first: p.first,
    last: p.last,
    title: p.title,
    org: ORG.name,
    phoneDigits: p.phone.digits,
    email: p.email,
    website: ORG.website,
    city: p.city,
    country: p.country,
    photoJpegBase64: jpeg.toString("base64"),
  });
  return new Response(body, { headers: { "content-type": "text/vcard; charset=utf-8" } });
};
