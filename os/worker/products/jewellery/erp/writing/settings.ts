// Settings → Catalogue writing (key "jewellery_writing"): whether captions
// may have an emoji, and the studio's own hashtags (up to two). With none
// set, the studio's short name makes one (#KanakJewellery), and the city
// another (#HyderabadJewellery).
import { getSetting } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { bad } from "../../../../http.ts";
import { brandOf, businessOf } from "../../../../settings.ts";

export const WRITING_KEY = "jewellery_writing";

export interface WritingSettings {
  emojis: boolean;
  hashtags: string[];
}

export const DEFAULT_WRITING: WritingSettings = { emojis: false, hashtags: [] };

export const writingSettingsOf = async (env: Env): Promise<WritingSettings> => ({ ...DEFAULT_WRITING, ...(await getSetting<Partial<WritingSettings>>(env.DB, WRITING_KEY, DEFAULT_WRITING)) });

const TAG = /^#?[A-Za-z][A-Za-z0-9]{1,39}$/;

export function validateWriting(v: Record<string, unknown>): WritingSettings {
  const raw = Array.isArray(v.hashtags) ? v.hashtags : typeof v.hashtags === "string" ? v.hashtags.split(/[\s,]+/) : [];
  const tags = raw.map((t) => String(t).trim()).filter(Boolean);
  if (tags.length > 2) throw bad("Two hashtags of the studio's own at most.", "hashtags");
  if (tags.some((t) => !TAG.test(t))) throw bad("A hashtag is letters and digits, starting with a letter, like #KanakJewellery.", "hashtags");
  return { emojis: v.emojis === true, hashtags: tags.map((t) => (t.startsWith("#") ? t : `#${t}`)) };
}

const tagOf = (words: string) => {
  const t = words.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
  return /^[A-Za-z][A-Za-z0-9]{1,30}$/.test(t) ? `#${t}` : "";
};

/** The hashtags every caption ends with: the studio's own, else its short name's and its city's. */
export async function studioTags(env: Env, s: WritingSettings): Promise<string[]> {
  if (s.hashtags.length) return s.hashtags;
  const [brand, business] = await Promise.all([brandOf(env), businessOf(env)]);
  const own = tagOf(`${brand.short || brand.name.split(" ")[0] || ""} Jewellery`);
  const city = business.city ? tagOf(`${business.city} Jewellery`) : "";
  return [own, city].filter(Boolean);
}
