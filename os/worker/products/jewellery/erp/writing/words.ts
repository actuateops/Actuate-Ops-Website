// The catalogue writer's rules, with no AI: a website description of 60 to
// 90 words, an Instagram caption with 3 to 6 hashtags, and the same
// description in Hindi, built only from a piece's record (metal and purity,
// weights, stones, work, occasions, its hallmark and certificate). The
// sentences are picked by a seed from the piece's id and the attempt, so a
// piece always gets the same draft, two pieces rarely read alike, and
// "Write again" gives another wording. Never a price, and never a claim the
// record doesn't make.
//
// `addedFacts` checks any draft (the model's above all) against the record:
// a number, stone, metal or claim that isn't there, a price, or an emoji
// the studio hasn't allowed.

import { CATEGORIES, CATEGORY_PLURAL, OCCASION_TAGS, STONE_TYPES, STYLES } from "../../../../../shared/products/jewellery/entities.ts";
import { optionLabel } from "../../../../../shared/schema.ts";
import { gramsShort, purityOf, PURITIES, stonesWeight, type PurityKey } from "../../../../../shared/products/jewellery/pricing.ts";
import type { Piece } from "../../core.ts";

// ---------- The facts ----------

export interface StoneFact {
  type: string;
  count: number;
  carat: number | null;
  weight: number | null;
}

/** All a draft may use: the piece's record, nothing else. */
export interface PieceFacts {
  id: string;
  tag: string;
  name: string;
  category: string;
  category_label: string;
  style: string;
  style_label: string;
  purity: PurityKey;
  metal: "gold" | "silver" | "platinum";
  /** "22K gold", "silver", "platinum". */
  metal_label: string;
  gross: number;
  net: number;
  stone_weight: number;
  stones: StoneFact[];
  hallmarked: boolean;
  huid: string;
  certificate: string;
  occasions: string[];
}

export function factsOf(id: string, p: Piece): PieceFacts {
  const pd = purityOf(p.purity);
  const metal = pd.metal as PieceFacts["metal"];
  const stones = (p.stones ?? []).filter((s) => s.type).map((s) => ({ type: s.type, count: Math.max(0, Math.round(s.count ?? 0)), carat: s.carat && s.carat > 0 ? s.carat : null, weight: s.weight && s.weight > 0 ? s.weight : null }));
  const stoneWeight = p.stone_weight ?? stonesWeight(stones.map((s) => ({ type: s.type, count: s.count, carat: s.carat, weight: s.weight, value: 0, note: "" })));
  const net = p.net && p.net > 0 ? p.net : Math.max(0, p.gross - stoneWeight);
  return {
    id,
    tag: p.tag ?? "",
    name: (p.name ?? "").trim(),
    category: p.category,
    category_label: optionLabel(CATEGORIES, p.category),
    style: p.style || "studio",
    style_label: optionLabel(STYLES, p.style || "studio"),
    purity: p.purity,
    metal,
    metal_label: metal === "gold" ? `${pd.label} gold` : metal,
    gross: p.gross,
    net,
    stone_weight: stoneWeight,
    stones,
    hallmarked: p.hallmarked !== false && metal === "gold",
    huid: (p.huid ?? "").trim(),
    certificate: (p.certificate ?? "").trim(),
    occasions: (p.occasions ?? []).filter((o) => OCCASION_TAGS.some((t) => t.value === o)),
  };
}

// ---------- A seeded pick ----------

/** FNV-1a: the same text, the same seed. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function picker(seed: string) {
  let a = hash(seed) || 1;
  const next = () => {
    // mulberry32
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, pick: <T>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)]!, chance: (p: number) => next() < p };
}

// ---------- Words ----------

const g = (mg: number) => gramsShort(mg);
const gNum = (mg: number) => gramsShort(mg).replace(/ g$/, "");
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const andList = (xs: string[], and = "and") => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} ${and} ${xs[xs.length - 1]}`);
export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Silver articles and "other" pieces: the name says what they are. */
const NAME_NOUNS: [RegExp, string][] = [
  [/jhumk/i, "pair of jhumkas"],
  [/earring|\bstuds?\b|huggies|chandbali/i, "pair of earrings"],
  [/anklet|payal/i, "pair of anklets"],
  [/bangles/i, "set of bangles"],
  [/bangle|\bkada/i, "bangle"],
  [/bracelet/i, "bracelet"],
  [/idol/i, "idol"],
  [/thali|pooja/i, "pooja set"],
  [/coin/i, "coin"],
  [/chain/i, "chain"],
  [/pendant|locket/i, "pendant"],
  [/necklace|choker/i, "necklace"],
  [/\brings?\b|\bband\b/i, "ring"],
];

const NOUNS: Record<string, string> = { necklace: "necklace", earrings: "pair of earrings", ring: "ring", bangle: "bangle", bracelet: "bracelet", chain: "chain", pendant: "pendant", mangalsutra: "mangalsutra", nose_pin: "nose pin", silver: "piece", other: "piece" };

function nounOf(f: PieceFacts): string {
  const byName = NAME_NOUNS.find(([re]) => re.test(f.name))?.[1];
  if (f.category === "silver" || f.category === "other") return byName ?? "piece";
  if (f.category === "earrings" && byName?.startsWith("pair of")) return byName;
  if (f.category === "bangle" && /kada/i.test(f.name)) return "kada";
  return NOUNS[f.category] ?? "piece";
}

const STONE_ONE: Record<string, string> = { diamond: "diamond", polki: "polki stone", kundan: "kundan stone", ruby: "ruby", emerald: "emerald", sapphire: "sapphire", pearl: "pearl", cz: "CZ stone", other: "coloured stone" };
const STONE_MANY: Record<string, string> = { diamond: "diamonds", polki: "polki stones", kundan: "kundan stones", ruby: "rubies", emerald: "emeralds", sapphire: "sapphires", pearl: "pearls", cz: "CZ stones", other: "coloured stones" };

function stonePhrase(s: StoneFact): string {
  const one = s.count === 1;
  const word = one ? STONE_ONE[s.type] ?? "stone" : STONE_MANY[s.type] ?? "stones";
  if (one) return s.carat ? `a ${s.carat} ct ${word}` : `one ${word}`;
  const n = s.count > 1 ? `${s.count} ` : "";
  return s.carat ? `${n}${word} of ${s.carat} ct in all` : `${n}${word}`.trim();
}

const OCC_EN: Record<string, string> = { bridal: "bridal wear", engagement: "an engagement", festive: "festive occasions", daily: "everyday wear", gift: "giving as a gift", kids: "children" };

const STYLE_EN: Record<string, string[]> = {
  plain: ["in plain {mw} work", "in the plain {mw} style"],
  studio: ["made to one of the studio's own designs", "in one of the studio's own designs"],
  polki: ["in polki and temple work", "in the polki and temple style"],
};

/** A sentence about the kind of piece itself, true of every piece of that kind. */
const KIND_EN: Record<string, string[]> = {
  ring: ["Ring sizes can be checked in the studio before you buy.", "Bring a ring you already wear and we can match its size in the studio."],
  bangle: ["Bangle sizes can be checked in the studio before you buy.", "Try it on in the studio to check the size of your wrist."],
  chain: ["Its length can be checked in the studio before you buy.", "Pair it with a pendant from the catalogue, or wear it on its own."],
  pendant: ["Pair it with a chain from the catalogue.", "It can be worn on a chain you already have, or on one from the catalogue."],
  earrings: ["They come as a pair.", "The pair is sold together."],
  mangalsutra: ["It has the black beads of a mangalsutra.", "Its black beads are strung in the traditional way of a mangalsutra."],
  necklace: ["Try it on in the studio to see where it sits.", "See it in the studio to check how it sits."],
  bracelet: ["Its fit can be checked in the studio before you buy.", "Try it on in the studio to check the fit."],
  nose_pin: ["It is a small piece, easy to wear every day.", "Try it in the studio to see how it sits."],
};

export interface Drafts {
  website: string;
  caption: string;
  hashtags: string[];
  hindi: string;
}

export interface WriteOptions {
  /** 0 for the first draft; "Write again" adds one. */
  attempt: number;
  /** The studio allows an emoji in captions. */
  emojis: boolean;
  /** The studio's own hashtags (#KanakJewellery), and a city's (#HyderabadJewellery). */
  studioTags: string[];
}

/** The website description, 60 to 90 words. */
function website(f: PieceFacts, r: ReturnType<typeof picker>): string {
  const noun = nounOf(f);
  const mw = f.metal;
  const style = r.pick(STYLE_EN[f.style] ?? STYLE_EN.studio!).replace("{mw}", mw);
  const pair = noun.startsWith("pair of") || noun.startsWith("set of");
  const be = pair ? "are" : "is";
  const it = pair ? "They" : "It";
  const plural = /[^s]s$/i.test(f.name.trim());
  const opening = r.pick([
    `This ${noun} is made in ${f.metal_label}, ${style}.`,
    `Here is a ${noun} in ${f.metal_label}, ${style}.`,
    `${cap(f.name)} ${plural ? "are" : "is"} a ${noun} in ${f.metal_label}, ${style}.`,
    `This ${f.metal_label} ${noun} is ${style.replace(/^in /, "made in ")}.`,
  ]);
  const has = f.stones.length > 0 && f.stone_weight > 0;
  const weight = has
    ? r.pick([`${it} weigh${pair ? "" : "s"} ${g(f.gross)} in all, with ${g(f.net)} of ${mw} once the stones are taken out.`, `The gross weight is ${g(f.gross)}, and the ${mw} in ${pair ? "them" : "it"} weighs ${g(f.net)}.`, `Its ${mw} weighs ${g(f.net)}, or ${g(f.gross)} with the stones.`])
    : r.pick([`${it} weigh${pair ? "" : "s"} ${g(f.net)}, all ${mw}.`, `The net weight is ${g(f.net)} of ${mw}.`, `There is ${g(f.net)} of ${mw} in ${pair ? "them" : "it"}.`]);
  const list = andList(f.stones.map(stonePhrase));
  const oneStone = f.stones.length === 1 && f.stones[0]!.count <= 1;
  const stones = f.stones.length ? r.pick([`${it} ${be} set with ${list}.`, oneStone ? `The stone is ${list}.` : /\bstones?\b/.test(list) ? `${it} ${be} set with ${list}.` : `The stones are ${list}.`]) : r.pick([`There are no stones in ${pair ? "them" : "it"}.`, `${it} ${pair ? "have" : "has"} no stones.`]);
  const marks: string[] = [];
  if (f.hallmarked && f.huid) marks.push(r.pick([`${it} ${be} BIS hallmarked, with the HUID ${f.huid}.`, `${it} ${pair ? "carry" : "carries"} a BIS hallmark with the HUID ${f.huid}.`]));
  else if (f.hallmarked) marks.push(`${it} ${be} hallmarked.`);
  if (f.certificate) marks.push(`${it} ${pair ? "come" : "comes"} with a certificate, ${f.certificate}.`);
  const occ = f.occasions.map((o) => OCC_EN[o]!).filter(Boolean);
  const occasion = occ.length ? r.pick([`${it} ${pair ? "suit" : "suits"} ${andList(occ)}.`, `${it} ${be} a good choice for ${andList(occ)}.`]) : "";
  const kind = KIND_EN[f.category] ? r.pick(KIND_EN[f.category]!) : "";
  const light = f.net > 0 && f.net < (["ring", "earrings", "nose_pin", "pendant"].includes(f.category) ? 3000 : 8000) ? `At ${g(f.net)}, ${pair ? "they are" : "it is"} light to wear.` : f.net >= 60000 ? `At ${g(f.net)} of ${mw}, ${pair ? "they are" : "it is"} a substantial piece.` : "";
  const fillers = [
    `${pair ? "Their" : "Its"} price is worked out at the day's ${mw} rate, with the making${f.stones.length ? ", the stones" : ""} and GST shown line by line.`,
    `Every piece is weighed and tagged in the studio, and this one's tag is ${f.tag}.`,
    `You can see ${pair ? "them" : "it"} in the studio, or ask about ${pair ? "them" : "it"} on WhatsApp.`,
  ].sort(() => r.next() - 0.5);
  const core = r.chance(0.5) ? [opening, weight, stones] : [opening, stones, weight];
  const optional = [light, kind, ...fillers].filter(Boolean);
  const out = [...core, ...marks, occasion].filter(Boolean);
  const words = () => wordCount(out.join(" "));
  for (const s of optional) {
    if (words() >= 60) break;
    if (words() + wordCount(s) <= 90) out.push(s);
  }
  // Long records (many stones): drop the occasion before going over.
  while (words() > 90 && occasion && out.includes(occasion)) out.splice(out.indexOf(occasion), 1);
  return out.join(" ");
}

const CATEGORY_TAG: Record<string, string> = Object.fromEntries(Object.entries(CATEGORY_PLURAL).map(([k, v]) => [k, `#${v.replace(/[^A-Za-z]/g, "")}`]));
const OCC_TAG: Record<string, string> = { bridal: "#BridalJewellery", engagement: "#EngagementJewellery", festive: "#FestiveJewellery", daily: "#DailyWear", gift: "#JewelleryGift", kids: "#KidsJewellery" };
const STONE_TAG: Record<string, string> = { diamond: "#DiamondJewellery", ruby: "#Rubies", emerald: "#Emeralds", sapphire: "#Sapphires", pearl: "#PearlJewellery", polki: "#PolkiJewellery", kundan: "#KundanJewellery" };

export function hashtagsFor(f: PieceFacts, studioTags: string[]): string[] {
  const metal = f.metal === "gold" ? `#${purityOf(f.purity).label}Gold` : f.metal === "silver" ? "#SilverJewellery" : "#PlatinumJewellery";
  const tags = [
    f.category === "silver" || f.category === "other" ? "" : CATEGORY_TAG[f.category] ?? "",
    metal,
    f.style === "polki" ? "#TempleJewellery" : "",
    f.occasions[0] ? OCC_TAG[f.occasions[0]] ?? "" : "",
    f.stones[0] ? STONE_TAG[f.stones[0].type] ?? "" : "",
    f.metal === "gold" && f.hallmarked && f.huid ? "#HallmarkedGold" : "",
    ...studioTags,
  ].filter(Boolean);
  const out = [...new Set(tags)];
  // Keep the studio's own tags: drop from the middle when there are more than six.
  while (out.length > 6) out.splice(Math.max(1, out.length - studioTags.length - 1), 1);
  return out;
}

function caption(f: PieceFacts, r: ReturnType<typeof picker>, o: WriteOptions): string {
  const s = f.stones.length ? `, with ${andList(f.stones.map(stonePhrase))}` : "";
  // "Silver chain in silver" says it twice: a name with its metal in it keeps only the purity, if any.
  const named = new RegExp(`\\b${f.metal}\\b`, "i").test(f.name);
  const metal = named ? (f.metal === "gold" ? f.metal_label : "") : f.metal_label;
  const first = r.pick([`${cap(f.name)}${metal ? ` in ${metal}` : ""}, ${g(f.net)}${s}.`, `${cap(f.name)}: ${metal ? `${metal}, ` : ""}${g(f.net)} net${s}.`]);
  const occ = f.occasions.map((x) => OCC_EN[x]!).filter(Boolean);
  const second = occ.length ? r.pick([`Made for ${andList(occ)}.`, `For ${andList(occ)}.`]) : `${cap(f.style_label)}.`;
  const mark = f.hallmarked && f.huid ? " BIS hallmarked." : "";
  const third = r.pick(["Message us on WhatsApp for today's price.", "Ask us for today's price on WhatsApp.", `See ${/^(pair|set) of/.test(nounOf(f)) || /[^s]s$/i.test(f.name.trim()) ? "them" : "it"} in the studio, or message us for today's price.`]);
  return `${o.emojis ? "✨ " : ""}${first} ${second}${mark} ${third}`;
}

// ---------- Hindi ----------

type Gender = "m" | "f" | "pl" | "fpl";
const HI_NOUN: Record<string, [string, Gender]> = { necklace: ["हार", "m"], earrings: ["झुमके", "pl"], ring: ["अंगूठी", "f"], bangle: ["चूड़ी", "f"], bracelet: ["ब्रेसलेट", "m"], chain: ["चेन", "f"], pendant: ["लॉकेट", "m"], mangalsutra: ["मंगलसूत्र", "m"], nose_pin: ["नथ", "f"], silver: ["गहना", "m"], other: ["गहना", "m"] };
const HI_BY_NAME: [RegExp, [string, Gender]][] = [
  [/jhumk|chandbali/i, ["झुमके", "pl"]],
  [/earring|\bstuds?\b|huggies/i, ["बालियाँ", "fpl"]],
  [/anklet|payal/i, ["पायल", "f"]],
  [/bangles/i, ["चूड़ियाँ", "fpl"]],
  [/bangle|\bkada/i, ["कड़ा", "m"]],
  [/idol/i, ["मूर्ति", "f"]],
  [/thali|pooja/i, ["पूजा सेट", "m"]],
  [/chain/i, ["चेन", "f"]],
  [/pendant|locket/i, ["लॉकेट", "m"]],
];
const HI_STONE: Record<string, [string, string]> = { diamond: ["हीरा", "हीरे"], polki: ["पोल्की", "पोल्की"], kundan: ["कुंदन", "कुंदन"], ruby: ["माणिक", "माणिक"], emerald: ["पन्ना", "पन्ने"], sapphire: ["नीलम", "नीलम"], pearl: ["मोती", "मोती"], cz: ["CZ पत्थर", "CZ पत्थर"], other: ["रंगीन पत्थर", "रंगीन पत्थर"] };
const HI_OCC: Record<string, string> = { bridal: "शादी", engagement: "सगाई", festive: "त्योहारों", daily: "रोज़ पहनने", gift: "तोहफ़े", kids: "बच्चों" };

function hindi(f: PieceFacts, r: ReturnType<typeof picker>): string {
  const [noun, gen] = (["silver", "other", "earrings", "bangle"].includes(f.category) ? HI_BY_NAME.find(([re]) => re.test(f.name))?.[1] : undefined) ?? HI_NOUN[f.category] ?? ["गहना", "m"];
  const many = gen === "pl" || gen === "fpl";
  const fem = gen === "f" || gen === "fpl";
  const of = fem ? "की" : many ? "के" : "का";
  const good = fem ? "अच्छी" : many ? "अच्छे" : "अच्छा";
  const thisOne = many ? "ये" : "यह";
  const is = many ? "हैं" : "है";
  const its = many ? "इनका" : "इसका";
  const within = many ? "इनमें" : "इसमें";
  const itIs = thisOne;
  const pd = PURITIES.find((p) => p.key === f.purity)!;
  const metalOf = f.metal === "gold" ? `${pd.hi} सोने` : f.metal === "silver" ? "चाँदी" : "प्लैटिनम";
  const metalWord = f.metal === "gold" ? "सोने" : f.metal === "silver" ? "चाँदी" : "प्लैटिनम";
  const style = f.style === "plain" ? `${within} सादा काम है।` : f.style === "polki" ? `${within} पोल्की और टेंपल का काम है।` : `${its} डिज़ाइन स्टूडियो का अपना है।`;
  const out: string[] = [`${thisOne} ${metalOf} ${of} ${noun} ${is}।`, style];
  const has = f.stones.length > 0 && f.stone_weight > 0;
  out.push(has ? r.pick([`${its} कुल वज़न ${gNum(f.gross)} ग्राम है, और पत्थरों के बिना ${metalWord} का वज़न ${gNum(f.net)} ग्राम है।`, `${metalWord} का वज़न ${gNum(f.net)} ग्राम है, और पत्थरों के साथ ${gNum(f.gross)} ग्राम।`]) : `${its} वज़न ${gNum(f.net)} ग्राम है।`);
  if (f.stones.length) {
    const list = f.stones.map((s) => {
      const [one, many] = HI_STONE[s.type] ?? ["पत्थर", "पत्थर"];
      const n = s.count === 1 ? `1 ${one}` : `${s.count > 1 ? `${s.count} ` : ""}${many}`;
      return s.carat ? `${n} (${s.count === 1 ? "" : "कुल "}${s.carat} कैरेट)` : n;
    });
    const single = f.stones.length === 1 && f.stones[0]!.count <= 1;
    out.push(`${within} ${andList(list, "और")} ${single ? "जड़ा है" : "जड़े हैं"}।`);
  } else out.push(`${within} कोई पत्थर नहीं है।`);
  const marked = fem ? "वाली" : many ? "वाले" : "वाला";
  if (f.hallmarked && f.huid) out.push(`${itIs} BIS हॉलमार्क ${marked} ${is}, और ${its} HUID ${f.huid} है।`);
  else if (f.hallmarked) out.push(`${itIs} हॉलमार्क ${marked} ${is}।`);
  if (f.certificate) out.push(`${its} सर्टिफ़िकेट ${f.certificate} है।`);
  const occ = f.occasions.map((o) => HI_OCC[o]!).filter(Boolean);
  if (occ.length) out.push(`${thisOne} ${andList(occ, "और")} के लिए ${good} ${is}।`);
  out.push(r.pick([`${many ? "इनकी" : "इसकी"} क़ीमत उस दिन के भाव पर, बनवाई${f.stones.length ? ", पत्थर" : ""} और GST के साथ, लाइन-दर-लाइन बताई जाती है।`, `स्टूडियो में आकर देखें, या WhatsApp पर पूछें। ${its} टैग ${f.tag} है।`]));
  return out.join(" ");
}

/** The three drafts from the rules alone. Deterministic for a piece and an attempt. */
export function writeFromRecord(f: PieceFacts, o: WriteOptions): Drafts {
  const r = picker(`${f.id}:${o.attempt}`);
  const site = website(f, r);
  const cap_ = caption(f, r, o);
  return { website: site, caption: cap_, hashtags: hashtagsFor(f, o.studioTags), hindi: hindi(f, r) };
}

// ---------- The check: nothing added ----------

const DEVANAGARI = "०१२३४५६७८९";
const latinDigits = (s: string) => s.replace(/[०-९]/g, (d) => String(DEVANAGARI.indexOf(d)));
const numbersIn = (s: string) => (latinDigits(s).match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ""));

/** Stones by what a draft may call them, in English and Hindi. */
const STONE_WORDS: [RegExp, string][] = [
  [/\bdiamonds?\b|solitaire|हीर/i, "diamond"],
  [/\brub(y|ies)\b|माणिक|रूबी/i, "ruby"],
  [/\bemeralds?\b|पन्न/i, "emerald"],
  [/\bsapphires?\b|नीलम/i, "sapphire"],
  [/\bpearls?\b|मोती/i, "pearl"],
  [/\bpolki\b|पोल्की/i, "polki"],
  [/\bkundan\b|कुंदन/i, "kundan"],
  [/\bcz\b|zircon/i, "cz"],
  [/\b(topaz|amethyst|garnet|opal|onyx|turquoise|coral|spinel|tourmaline|moissanite|tanzanite|citrine|peridot|gemstones?)\b/i, "other"],
];

const METAL_WORDS: [RegExp, PieceFacts["metal"]][] = [
  [/\bgold\b|सोन/i, "gold"],
  [/\bsilver\b|चाँदी|चांदी/i, "silver"],
  [/\bplatinum\b|प्लैटिनम/i, "platinum"],
];

/** Words that claim more than a record can say. */
const CLAIMS = /\b(best|finest|purest|pure|genuine|authentic|guaranteed|guarantee|100%|hand[- ]?made|hand[- ]?crafted|artisanal|exclusive|limited edition|one of a kind|unique|rare|premium|luxury|luxurious|lowest|cheapest|discount|natural|conflict[- ]free|lab[- ]grown|certified|award)/i;
const PRICE = /₹|\brs\.?\s?\d|\brupees?\b|\binr\b|\blakhs?\b|\bcrores?\b|रुपय|रुपये|लाख|करोड़/i;
const EMOJI = /\p{Extended_Pictographic}/u;

export interface CheckOptions {
  emojis: boolean;
}

/**
 * What a draft says that the record doesn't: numbers, stones, metals and
 * claims it adds, a price, an emoji the studio hasn't allowed, or an
 * exclamation mark. Empty when it keeps to the facts.
 */
export function addedFacts(f: PieceFacts, text: string, o: CheckOptions): string[] {
  const errs: string[] = [];
  const name = f.name.toLowerCase();
  const stoneWeights = f.stones.map((s) => s.weight).filter((w): w is number => !!w);
  const known = [f.tag, f.huid, f.certificate, f.name, g(f.gross), g(f.net), f.stone_weight ? g(f.stone_weight) : "", ...stoneWeights.map(g), ...f.stones.flatMap((s) => [String(s.count), s.carat ? String(s.carat) : ""]), purityOf(f.purity).label, String(purityOf(f.purity).fineness)].join(" ");
  const allowed = new Set(numbersIn(known));
  // Whole numbers inside a tag, HUID or certificate ("TAG-0012" gives 0012 and 12).
  for (const n of [...allowed]) allowed.add(String(Number(n)));
  const made = [...new Set(numbersIn(text).filter((n) => !allowed.has(n) && !allowed.has(String(Number(n)))))];
  if (made.length) errs.push(`these numbers aren't on the piece's record: ${made.join(", ")}`);
  if (PRICE.test(text)) errs.push("it mentions a price or an amount; prices change with the day's rate and are never written into a description");
  const have = new Set(f.stones.map((s) => s.type));
  if (f.style === "polki") have.add("polki");
  for (const [re, type] of STONE_WORDS) if (re.test(text) && !have.has(type) && !re.test(name)) errs.push(`it mentions ${type === "other" ? "a stone" : STONE_MANY[type] ?? type} the piece doesn't have`);
  for (const [re, metal] of METAL_WORDS) if (re.test(text) && metal !== f.metal && !re.test(name)) errs.push(`it calls the piece ${metal}, but it's ${f.metal_label}`);
  if (/\b(rose|white|yellow)\s+gold\b/i.test(text) && !/\b(rose|white|yellow)\s+gold\b/i.test(name)) errs.push("it names a colour of gold the record doesn't give");
  const claim = CLAIMS.exec(text);
  if (claim && !(claim[0].toLowerCase() === "certified" && f.certificate)) errs.push(`"${claim[0]}" is a claim the record doesn't make`);
  if (/\bhuid\b/i.test(text) && !f.huid) errs.push("it mentions a HUID, but none is recorded");
  if (/hallmark|हॉलमार्क|\bbis\b/i.test(text) && !f.hallmarked) errs.push("it says the piece is hallmarked, but the record doesn't");
  if (/certificat|सर्टिफ़िकेट|सर्टिफिकेट/i.test(text) && !f.certificate) errs.push("it mentions a certificate, but none is recorded");
  if (!o.emojis && EMOJI.test(text)) errs.push("no emojis: the studio's setting doesn't allow them");
  if (/!/.test(text)) errs.push("no exclamation marks");
  return errs;
}

/** Everything a set of drafts adds, labelled by draft. */
export function checkDrafts(f: PieceFacts, d: Drafts, o: CheckOptions): string[] {
  const errs: string[] = [];
  const n = wordCount(d.website);
  if (n < 60 || n > 90) errs.push(`the website description must be 60 to 90 words (it has ${n})`);
  if (!Array.isArray(d.hashtags) || d.hashtags.length < 3 || d.hashtags.length > 6 || !d.hashtags.every((t) => /^#[A-Za-z0-9]{2,40}$/.test(t))) errs.push("give 3 to 6 hashtags, each a # and letters or digits");
  if (typeof d.caption !== "string" || d.caption.length > 600) errs.push("the caption must be text of 600 characters at most");
  if (typeof d.hindi !== "string" || !/[\u0900-\u097f]/.test(d.hindi)) errs.push("the Hindi description must be in Devanagari");
  for (const [k, v] of [["website description", d.website], ["caption", `${d.caption} ${(d.hashtags ?? []).join(" ")}`], ["Hindi description", d.hindi]] as const) for (const e of addedFacts(f, String(v ?? ""), o)) errs.push(`${k}: ${e}`);
  return errs;
}

/** The facts as the model is given them: plain lines, nothing else. */
export function factLines(f: PieceFacts): string {
  const lines = [
    `Name: ${f.name}`,
    `Kind of piece: ${f.category_label}`,
    `Work: ${f.style_label}`,
    `Metal: ${f.metal_label}`,
    `Gross weight: ${g(f.gross)}`,
    `Net weight of metal: ${g(f.net)}`,
    f.stone_weight ? `Stones' weight: ${g(f.stone_weight)}` : "Stones: none",
    ...f.stones.map((s) => `Stone: ${optionLabel(STONE_TYPES, s.type)}, ${s.count} ${s.count === 1 ? "stone" : "stones"}${s.carat ? `, ${s.carat} ct in all` : ""}`),
    f.metal === "gold" ? (f.hallmarked ? `Hallmarked: yes${f.huid ? `, HUID ${f.huid}` : ", HUID not recorded"}` : "Hallmarked: no") : "",
    f.certificate ? `Certificate: ${f.certificate}` : "Certificate: none",
    f.occasions.length ? `Good for: ${f.occasions.map((o) => optionLabel(OCCASION_TAGS, o)).join(", ")}` : "",
    `Tag: ${f.tag}`,
  ];
  return lines.filter(Boolean).join("\n");
}
