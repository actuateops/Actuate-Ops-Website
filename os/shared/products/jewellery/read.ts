// Reading what customers write to a jewellery studio, without a model: the
// rules Jewellery OS's WhatsApp pipeline and website assistant run on while
// AI is off, and fall back to when it's on. They pick out what a message is
// about and the facts in it (a weight, a purity, a kind of piece, a budget);
// plain software then answers from the studio's own rates and records.
// Anything unclear goes to a person.

import { detectLanguage } from "../../understand.ts";
import type { PurityKey } from "./pricing.ts";

export type JewelIntent = "rate" | "price" | "status" | "design" | "consult" | "oldgold" | "ring" | "hallmark" | "care" | "rules" | "hours" | "repair" | "plan" | "search" | "thanks" | "other";

export interface JewelRead {
  intent: JewelIntent;
  /** Devanagari gets a Hindi reply; everything else (Hinglish too) English. */
  lang: "en" | "hi";
  /** Milligrams. */
  weight: number | null;
  /** A range, when one was given ("30 to 35 g"). */
  weight_range: [number, number] | null;
  purity: PurityKey | null;
  metal: "gold" | "silver" | "platinum" | null;
  /** A catalogue category value: chain, necklace, ring... */
  category: string | null;
  /** The word they used for it ("jhumkas", "choker"). */
  piece_word: string | null;
  /** A making percentage they named. */
  making: number | null;
  /** Paise. */
  budget: { min: number | null; max: number | null } | null;
  stones: string[];
  occasion: string | null;
  /** Style words: temple, antique, polki, kundan, layered, matte, minimal. */
  styles: string[];
  /** "Light", "delicate". */
  light: boolean;
  mode: "studio" | "video" | null;
  ring: { diameter?: number; circumference?: number; size?: number } | null;
  huid: string | null;
  summary: string;
}

const low = (text: string) => ` ${text.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim()} `;

const PURITY_RE = /\b(24|22|18|14)\s*-?\s*(?:k|kt|kts|karat|karats|carat|carats|caret|ct)\b|(24|22|18|14)\s*(?:कैरेट|कैरट|केरेट)/;

export function purityIn(text: string): PurityKey | null {
  const t = low(text);
  const m = PURITY_RE.exec(t);
  const n = m?.[1] ?? m?.[2];
  if (n) return `k${n}` as PurityKey;
  if (/\b916\b|\bkdm\b/.test(t)) return "k22";
  if (/\b999\b|\bpure gold\b|\bfine gold\b|\bbullion\b/.test(t)) return "k24";
  if (/\bplatinum\b|\bpt ?950\b|प्लैटिनम/.test(t)) return "platinum";
  if (/\b(silver|chandi|chaandi|sterling)\b|\b925\b|चाँदी|चांदी/.test(t)) return "silver";
  return null;
}

export function metalIn(text: string): "gold" | "silver" | "platinum" | null {
  const p = purityIn(text);
  if (p === "silver" || p === "platinum") return p;
  if (p || /\b(gold|golden|sona|sone|swarna|bangaram)\b|सोना|सोने|सोन/.test(low(text))) return "gold";
  return null;
}

/** Weights in grams, tolas or sovereigns, as milligrams. Ranges give both ends. */
export function weightIn(text: string): { weight: number | null; range: [number, number] | null } {
  const t = low(text).replace(PURITY_RE, " ");
  const G = "(?:g|gm|gms|gram|grams|gr|grm|grms|ग्राम|ग्रा)";
  const range = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(?:to|-|–|or|se)\\s*(\\d+(?:\\.\\d+)?)\\s*${G}(?![a-z])`).exec(t);
  if (range) {
    const a = Math.round(Number(range[1]) * 1000);
    const b = Math.round(Number(range[2]) * 1000);
    if (a > 0 && b > 0 && a <= 10_000_000 && b <= 10_000_000) {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      return { weight: Math.round((lo + hi) / 2), range: [lo, hi] };
    }
  }
  const g = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${G}(?![a-z])`).exec(t);
  const tola = /(\d+(?:\.\d+)?)\s*(?:tolas?|tole|tula|tulam)\b|(\d+(?:\.\d+)?)\s*तोला/.exec(t);
  const sov = /(\d+(?:\.\d+)?)\s*(?:sovereigns?|pavans?|pawans?|savaran)\b/.exec(t);
  const mg = g ? Number(g[1]) * 1000 : tola ? Number(tola[1] ?? tola[2]) * 11_664 : sov ? Number(sov[1]) * 8000 : null;
  if (mg === null || !(mg > 0) || mg > 10_000_000) return { weight: null, range: null };
  return { weight: Math.round(mg), range: null };
}

/** Kinds of piece, most specific first: [category, words]. */
const CATEGORY_WORDS: [string, RegExp, string][] = [
  ["mangalsutra", /\bmangal ?sutras?\b|\bnalla ?pusalu\b|\bblack beads?\b|मंगलसूत्र/, "mangalsutra"],
  ["nose_pin", /\bnose ?(pin|ring|stud)s?\b|\bnath(ni)?\b|\blaung\b|नथ/, "nose pin"],
  ["earrings", /\bear ?rings?\b|\bjhumk(a|as|i|is)\b|\bstuds?\b|\bbaa?lis?\b|\bchand ?balis?\b|\btops\b|\bdrops\b|\bhoops?\b|\bkammal\w*\b|झुमक|बाली|कान के/, "earrings"],
  ["necklace", /\bnecklaces?\b|\bchokers?\b|\bhaa?rs?\b|\bharam\b|\brani haar\b|\bguttapusalu\b|\bkanthi\b|\bbridal set\b|\bnecklace set\b|हार/, "necklace"],
  ["bangle", /\bbangles?\b|\bkadas?\b|\bkaras?\b|\bchoo?di(yan)?\b|\bchu?ri(yan)?\b|\bkangan\b|कंगन|चूड़ी|कड़ा/, "bangle"],
  ["bracelet", /\bbracelets?\b|\bbraclet\b/, "bracelet"],
  ["pendant", /\bpendants?\b|\blockets?\b|लॉकेट|पेंडेंट/, "pendant"],
  ["chain", /\bchains?\b|चेन/, "chain"],
  ["ring", /\brings?\b|\banguthi\b|\bwedding band\b|\bband\b|अंगूठी/, "ring"],
  ["silver", /\b(anklets?|payal|pajeb|kolusu|silver (idol|bowl|glass|plate|lamp|diya|coin|gift)s?|pooja items?)\b|पायल/, "silver"],
];

export function categoryIn(text: string): { category: string | null; word: string | null } {
  const t = low(text);
  for (const [cat, re] of CATEGORY_WORDS) {
    const m = re.exec(t);
    // "Ring size" is about a size, not a ring to buy.
    if (m && !(cat === "ring" && /\bring ?size|size of (my |a |the )?ring/.test(t) && !/\b(buy|want|looking|show|price|cost|make|design)\b/.test(t))) return { category: cat, word: m[0].trim() };
  }
  return { category: null, word: null };
}

const STONE_WORDS: [string, RegExp][] = [
  ["diamond", /\bdiamonds?\b|\bsolitaires?\b|\bheera\b|हीरा|हीरे|डायमंड/],
  ["polki", /\bpolki\b/],
  ["kundan", /\bkundan\b/],
  ["ruby", /\brub(y|ies)\b|\bmanik\b|माणिक/],
  ["emerald", /\bemeralds?\b|\bpanna\b|पन्ना/],
  ["sapphire", /\bsapphires?\b|\bneelam\b/],
  ["pearl", /\bpearls?\b|\bmoti\b|मोती/],
  ["cz", /\bcz\b|\bamerican diamonds?\b|\bzircon\w*\b/],
];

export const stonesIn = (text: string): string[] => STONE_WORDS.filter(([, re]) => re.test(low(text))).map(([s]) => s);

const OCCASIONS: [string, RegExp][] = [
  ["bridal", /\b(bridal|bride|wedding|shaadi|shadi|marriage|dulhan|vivah|muhurtham|pelli)\b|शादी|दुल्हन/],
  ["engagement", /\b(engagement|sagai|roka|ring ceremony|nischitartham)\b|सगाई/],
  ["festive", /\b(festive|festival|diwali|deepavali|dussehra|dasara|ugadi|sankranti|akshaya|dhanteras|pooja|puja|karva|teej|navratri|bathukamma)\b|दिवाली|त्योहार/],
  ["daily", /\b(daily|everyday|every day|office|work|regular|casual)\b|रोज़|रोज/],
  ["gift", /\b(gift|present|birthday|anniversary)\b|तोहफ़ा|तोहफा|उपहार/],
  ["kids", /\b(baby|babies|kids?|child|children|naming|cradle|first birthday)\b|बच्चे/],
];

export const occasionIn = (text: string): string | null => OCCASIONS.find(([, re]) => re.test(low(text)))?.[0] ?? null;

const STYLE_WORDS: [string, RegExp][] = [
  ["temple", /\btemple\b/],
  ["antique", /\bantique\b/],
  ["polki", /\bpolki\b/],
  ["kundan", /\bkundan\b/],
  ["layered", /\blayer(ed|s)?\b|\bstep\b/],
  ["matte", /\bmatte?\b/],
  ["minimal", /\b(minimal|simple|plain|sleek|modern)\b/],
  ["enamel", /\b(enamel|meenakari|meena)\b/],
];

export const stylesIn = (text: string): string[] => STYLE_WORDS.filter(([, re]) => re.test(low(text))).map(([s]) => s);

const LAKH = 100_000 * 100;
const unitOf = (u: string | undefined) => (!u ? 100 : /^(lakh|lakhs|lac|lacs|l|लाख)$/.test(u) ? LAKH : /^(k|thousand|हज़ार|हजार)$/.test(u) ? 100_000 : /^(cr|crore|crores)$/.test(u) ? LAKH * 100 : 100);

/** A budget in paise: "under ₹50,000" is a most, "above 1 lakh" a least, "1 to 1.5 lakh" both. */
export function budgetIn(text: string): { min: number | null; max: number | null } | null {
  // Purities and weights first, so "22k" isn't ₹22,000 and "10 g" isn't money.
  const t = low(text).replace(PURITY_RE, " ").replace(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|grams?|ग्राम)(?![a-z])/g, " ").replace(/(\d+(?:\.\d+)?)\s*(?:%|percent|mm|cm)/g, " ");
  const NUM = "(?:₹|rs\\.?|inr|rupees?)?\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(lakhs?|lacs?|l|k|thousand|crores?|cr|लाख|हज़ार|हजार)?(?![a-z\\d])";
  const val = (n: string, u: string | undefined) => {
    const x = Number(n.replace(/,/g, ""));
    return Number.isFinite(x) && x > 0 ? Math.round(x * unitOf(u)) : null;
  };
  const between = new RegExp(`${NUM}\\s*(?:to|-|–|and|se)\\s*${NUM}`).exec(t);
  if (between && (between[2] || between[4] || /₹|rs|inr|rupee|budget/.test(between[0]))) {
    const a = val(between[1]!, between[2] ?? between[4]);
    const b = val(between[3]!, between[4]);
    if (a && b && a >= 10_000 && b >= 10_000) return { min: Math.min(a, b), max: Math.max(a, b) };
  }
  const max = new RegExp(`\\b(?:under|below|less than|within|upto|up to|max(?:imum)?|not more than|budget(?: is| of)?|around|about|approx(?:imately)?)\\s*(?:of\\s*)?${NUM}`).exec(t) ?? new RegExp(`${NUM}\\s*(?:se kam|तक|से कम|ke andar|budget)`).exec(t);
  if (max) {
    const v = val(max[1]!, max[2]);
    if (v && v >= 10_000) return { min: null, max: v };
  }
  const min = new RegExp(`\\b(?:above|over|more than|at least|minimum|min)\\s*${NUM}`).exec(t);
  if (min) {
    const v = val(min[1]!, min[2]);
    if (v && v >= 10_000) return { min: v, max: null };
  }
  const plain = new RegExp(`(?:₹|rs\\.?|inr)\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(lakhs?|lacs?|l|k|thousand)?(?![a-z\\d])|(\\d[\\d,]*(?:\\.\\d+)?)\\s*(lakhs?|lacs?|k|thousand|लाख|हज़ार|हजार)(?![a-z\\d])`).exec(t);
  if (plain) {
    const v = val(plain[1] ?? plain[3]!, plain[2] ?? plain[4]);
    if (v && v >= 100_000) return { min: null, max: v };
  }
  return null;
}

export function makingIn(text: string): number | null {
  const t = low(text);
  const m = /(\d{1,2}(?:\.\d{1,2})?)\s*%\s*(?:making|mc|making charges?|va|wastage and making)/.exec(t) ?? /\b(?:making|mc|making charges?)\s*(?:of|at|@|is|:)?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/.exec(t);
  const n = m ? Number(m[1]) : null;
  return n !== null && n >= 0 && n <= 60 ? n : null;
}

/** A ring measurement: "17.3 mm" across, "54 mm round", or "size 14". */
export function ringIn(text: string): JewelRead["ring"] {
  const t = low(text);
  const mm = /(\d{2}(?:\.\d)?)\s*(?:mm|millimet(?:er|re)s?|मिमी)/.exec(t);
  if (mm) {
    const v = Number(mm[1]);
    const round = /\b(round|around|circumference|length|strip|thread|string|wrap\w*)\b/.test(t);
    if (!round && v >= 12 && v <= 25) return { diameter: v };
    if (v >= 38 && v <= 80) return { circumference: v };
  }
  const size = /\bsize\s*(?:no\.?|number)?\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:no\.?|number)?\s*size\b/.exec(t);
  if (size) {
    const n = Number(size[1] ?? size[2]);
    if (n >= 1 && n <= 30) return { size: n };
  }
  return null;
}

const HUID_RE = /\b(?=[a-z0-9]*\d)(?=[a-z0-9]*[a-z])[a-z0-9]{6}\b/;

const R = {
  thanks: /^ (ok |okay |great |)?(thanks?|thank you|thank u|thx|ty|dhanyavad|dhanyawad|shukriya|noted|ok|okay|👍|🙏)( (so much|very much|a lot))?[ .!]*$|^ धन्यवाद|^ शुक्रिया/,
  status: /\b(is|are) my\b[^?.]{0,40}\b(ready|done|resized|repaired|fixed|polished|finished|complete\w*)\b|\bmy (order|ring|chain|repair|necklace|bangle|earrings?|jhumkas?|piece|set|bracelet|pendant|mangalsutra)\b[^?.]{0,40}\b(ready|done|status|when|update|resiz\w*|repair\w*)|\b(order|repair) status\b|\bstatus of my\b|\b(when|by when) (will|can|is) (my|it|the)\b[^?.]{0,30}\b(ready|done|collect|deliver\w*|come)\b|\bwhen can i (collect|pick)\b|\b(ready|done) yet\b|\bkab (tak|milega|ready|hoga|aayega)\b|\bready ho\b|\bmera (order|ring|repair|set)\b|मेरा ऑर्डर|कब तक|तैयार हो/,
  ring: /\bring ?size\b|\bfinger size\b|\bsize of (my |a |the |her |his )?(ring|finger)\b|\bwhat size\b|\bmeasure (my |her |his )?(finger|ring)\b|\bring sizer\b|\banguthi (ka )?size\b|अंगूठी का साइज़|अंगूठी का साइज/,
  hallmark: /\bhall ?mark\w*\b|\bhuid\b|\bbis\b|\bbis care\b|\bpurity (check|test|certificate)\b|\bis (it|this|the gold) (real|pure|genuine)\b|हॉलमार्क/,
  rules: /\bpan( card| number| no)?\b|\bform ?60\b|\bcash (limit|payment|only)\b|\bpay (in|by|with) cash\b|\b269 ?st\b|\bkyc\b|पैन/,
  oldgold: /\bold (gold|jewel\w*|ornaments?|chain|necklace|bangles?|rings?)\b|\bexchange\b|\bpurana sona\b|\bpurane (gehne|zewar)\b|\bmelt\w*\b|\bre-?make\b|\bscrap gold\b|\bsell (my )?(old )?gold\b|\bbuy ?back\b|\bgold (exchange|buyback)\b|पुराना सोना|पुराने गहने|पुराना गहना|एक्सचेंज/,
  consult: /\bconsult\w*\b|\bappointment\b|\bbook (a |an )?(visit|time|slot|meeting|session)\b|\bvideo call\b|\bvideo consult\w*\b|\bmeet (the |your |a )?designer\b|\bcome (to|in|by|over to) (the |your )?(studio|store|shop|showroom)\b|\bvisit (the |your )?(studio|store|shop|showroom)\b|\btry (them|it|these|those) on\b|\bbook a visit\b|अपॉइंटमेंट|मिलना है/,
  design: /\bcan (you|u) make\b|\bcould (you|u) make\b|\bmake (this|it|the same|something like|one like|me one)\b|\bmake (this|it) in\b|\bcustom\w*\b|\bbespoke\b|\bdesign (this|it|for me|my own|something|one)\b|\bmy own design\b|\bsimilar (to this|one|design)\b|\blike (this|the one in the photo|the picture)\b|\bcopy (of )?(this|the photo|a photo)\b|\breplica\b|\bget (this|it) made\b|\bbanwana\b|\bbana (sakte|do)\b|बना सकते|बनवाना/,
  rate: /\b(gold|silver|platinum|sona|sone|chandi|24k|22k|18k|14k|today'?s|todays|current|aaj ka|aaj ke|live|market)\b[^?.]{0,24}\b(rates?|bhav|bhaav|bhao|price)\b|\brates? (today|now|for today|of gold|of silver)\b|\b(rate|bhav|bhaav)\b\s*(kya|batao|bata do|please|pls)?\s*[?.]*\s*$|\bwhat'?s the rate\b|आज का भाव|सोने का भाव|भाव क्या|का रेट|रेट क्या/,
  price: /\b(price|cost\w*|how much|kitna|kitne|quote|estimate|charges?|rate for)\b|\bprice (it|a|an|my)\b|कितना|कितने|क़ीमत|कीमत|दाम/,
  search: /\b(show me|do you have|have you got|looking for|want (a|an|some|to buy)|i'?d like (a|an|some)|options?|designs?|collection|catalogue|catalog|in stock|available|recommend|suggest)\b|दिखाइए|दिखाओ|चाहिए/,
  care: /\b(clean\w*|care|store|storing|storage|tarnish\w*|black(en\w*)?|dull|shine|polish (at home|it myself))\b[^?.]{0,30}\b(gold|silver|jewel\w*|pearls?|diamonds?|ring|chain|necklace|it)\b|\bhow (do|should|can) i (clean|store|look after|care)\b|\bcare tips\b/,
  repair: /\brepair\w*\b|\bresiz\w*\b|\bfix\w*\b|\bbroken\b|\bbroke\b|\bsolder\w*\b|\bclasp\b|\bhook\b|\brhodium\b|\bre-?polish\w*\b|\bpolishing\b|\bstone (fell|came|is) (out|missing|loose)\b|\bloose stone\b|ठीक कर|मरम्मत/,
  plan: /\bsavings? (plan|scheme)\b|\bgold (plan|scheme|savings)\b|\bmonthly (plan|scheme|instal\w*)\b|\b11 ?\+ ?1\b|\bkitty\b|\bscheme\b|\binstal+ments?\b|\bemi\b|स्कीम|किस्त/,
  hours: /\b(timings?|hours|open\w*|clos(e|ed|ing)|sundays?|mondays?|holidays?|address|where (are|is) (you|the studio|your)|located|location|directions?|maps?|parking|landmark|how (do|can) i (get|reach))\b|कब खुल|पता|कहाँ|कहां/,
};

/** What a message is about, and the facts in it. `hasPhoto`: it came with a picture. */
export function readJewellery(text: string, hasPhoto = false): JewelRead {
  const t = low(text);
  const lang = detectLanguage(text) === "hi" ? "hi" : "en";
  const { weight, range } = weightIn(text);
  const purity = purityIn(text);
  const metal = metalIn(text);
  const { category, word } = categoryIn(text);
  const budget = budgetIn(text);
  const stones = stonesIn(text);
  const occasion = occasionIn(text);
  const styles = stylesIn(text);
  const mode = /\b(video|online|zoom|google meet|meet link|virtual|from home|whatsapp video)\b|वीडियो/.test(t) ? "video" : /\b(in person|in the studio|at the studio|visit|come (in|by|over)|walk ?in|showroom|store)\b/.test(t) ? "studio" : null;
  const ring = ringIn(text);
  const huidHit = /\bhuid\b/.test(t) ? HUID_RE.exec(t.replace(/\bhuid\b/g, " ")) : null;
  const light = /\b(light|lighter|lightweight|light-weight|delicate|dainty|thin|less weight)\b|हल्क/.test(t);
  const base = { lang, weight, weight_range: range, purity, metal, category, piece_word: word, making: makingIn(text), budget, stones, occasion, styles, light, mode, ring, huid: huidHit ? huidHit[0].toUpperCase() : null } as const;
  const out = (intent: JewelIntent, summary: string): JewelRead => ({ ...base, intent, summary });
  const words = t.trim().split(" ").filter(Boolean);
  if (!hasPhoto && words.length <= 5 && R.thanks.test(t)) return out("thanks", "Said thanks.");
  if (R.status.test(t)) return out("status", "Asked about their order or repair.");
  if (R.ring.test(t) || (ring && (/\bring\b|अंगूठी/.test(t) || (words.length <= 5 && !weight)))) return out("ring", "Asked about ring sizes.");
  if (R.hallmark.test(t)) return out("hallmark", "Asked about hallmarks.");
  if (R.rules.test(t) && !weight) return out("rules", "Asked about PAN or cash rules.");
  if (R.oldgold.test(t)) return out("oldgold", "Asked about old gold.");
  if (R.consult.test(t) && !(hasPhoto && R.design.test(t))) return out("consult", "Wants a consultation.");
  if (hasPhoto || R.design.test(t)) return out("design", hasPhoto ? "Sent a photo of a design." : "Asked about a custom design.");
  const asksPrice = R.price.test(t);
  // "A 10 g 22K chain" is a price; "a lighter temple choker in 22K with small rubies, about 35 g" is a design to brief.
  if (weight && (purity || metal || category || asksPrice) && (asksPrice || (!styles.length && !stones.length))) return out("price", "Asked for a price.");
  if (category && weight && (styles.length || stones.length) && !asksPrice && !budget) return out("design", "Described a piece to have made.");
  if (R.rate.test(t) && !category) return out("rate", "Asked for today's rates.");
  if (R.price.test(t) && (category || purity) && !budget && !stones.length) return out("price", "Asked for a price without a weight.");
  if (R.care.test(t)) return out("care", "Asked about care.");
  if (R.repair.test(t)) return out("repair", "Asked about a repair.");
  if (R.plan.test(t)) return out("plan", "Asked about savings plans.");
  if (category || stones.length || budget || occasion || R.search.test(t)) return out("search", "Looking for a piece.");
  if (R.rate.test(t)) return out("rate", "Asked for today's rates.");
  if (R.hours.test(t)) return out("hours", "Asked about timings or the address.");
  return out("other", "Not clear what they need.");
}

/** Plain words for a piece's style, for briefs: "temple-style", "antique-finish". */
const STYLE_TEXT: Record<string, string> = { temple: "temple-style", antique: "antique-finish", layered: "layered", matte: "matte-finish", minimal: "minimal", enamel: "enamel" };
const STONE_PLURAL: Record<string, string> = { diamond: "diamonds", polki: "polki stones", kundan: "kundan stones", ruby: "rubies", emerald: "emeralds", sapphire: "sapphires", pearl: "pearls", cz: "CZ stones" };
const CATEGORY_NOUN: Record<string, string> = { necklace: "necklace", earrings: "pair of earrings", ring: "ring", bangle: "pair of bangles", bracelet: "bracelet", chain: "chain", pendant: "pendant", mangalsutra: "mangalsutra", nose_pin: "nose pin", silver: "silver piece", other: "piece" };
/** Words that name the piece better than its category does. */
const NOUNS: [RegExp, string][] = [
  [/\bchokers?\b/, "choker"],
  [/\bjhumk(a|as|i|is)\b/, "pair of jhumkas"],
  [/\bchand ?balis?\b/, "pair of chandbalis"],
  [/\bstuds?\b/, "pair of studs"],
  [/\bhoops?\b/, "pair of hoops"],
  [/\brani haar\b/, "rani haar"],
  [/\b(long )?haram\b/, "long haram"],
  [/\bguttapusalu\b/, "guttapusalu necklace"],
  [/\bkadas?\b/, "kada"],
  [/\bbridal set\b|\bnecklace set\b/, "necklace set"],
];

/** The making range a brief falls in, by its style: polki and temple work, plain gold, or the studio's own designs. */
export const styleOf = (r: Pick<JewelRead, "styles" | "stones">): "plain" | "studio" | "polki" =>
  r.styles.some((s) => ["temple", "polki", "kundan", "antique"].includes(s)) || r.stones.some((s) => s === "polki" || s === "kundan") ? "polki" : r.styles.includes("minimal") && !r.stones.length ? "plain" : "studio";

/** The kind of work a quote's making falls in, for the range customers are told: a chain at 10% is plain gold. */
export function styleFor(r: Pick<JewelRead, "styles" | "stones">, making: { kind: string; value: number }, ranges: Record<"plain" | "studio" | "polki", [number, number]>): "plain" | "studio" | "polki" {
  const s = styleOf(r);
  if (s === "polki") return s;
  if (s === "plain" || (making.kind === "percent" && !r.stones.length && making.value <= ranges.plain[1])) return "plain";
  return "studio";
}

const gramsText = (mg: number) => String(Math.round(mg / 100) / 10).replace(/\.0$/, "");

/**
 * A design brief in a sentence, from what someone described: "A lighter
 * temple-style choker in 22K, with small rubies. About 35 g, making 18 to
 * 22%." Empty when there's nothing to go on.
 */
export function briefOf(r: JewelRead, text: string, making: Record<"plain" | "studio" | "polki", [number, number]>): string {
  if (!r.category && !r.stones.length && !r.styles.length) return "";
  const t = low(text);
  const noun = NOUNS.find(([re]) => re.test(t))?.[1] ?? CATEGORY_NOUN[r.category ?? "other"] ?? "piece";
  const adj = [r.light ? "lighter" : "", ...r.styles.map((s) => STYLE_TEXT[s] ?? "").filter((s) => s && !(s === "minimal" && r.stones.length))].filter(Boolean);
  const words = [...adj, noun].join(" ");
  const head = `${/^[aeiou]/.test(words) ? "An" : "A"} ${words}`;
  const metalText = r.purity ? ` in ${r.purity === "silver" ? "silver" : r.purity === "platinum" ? "platinum" : `${r.purity.slice(1)}K`}` : r.metal === "gold" ? " in gold" : "";
  const small = /\b(small|tiny|little)\s+(stones?|diamonds?|rub(y|ies)|emeralds?|pearls?|sapphires?|polki)\b/.test(t) ? "small " : "";
  const stones = r.stones.length ? `, with ${small}${r.stones.map((s) => STONE_PLURAL[s] ?? s).join(" and ")}` : "";
  const w = r.weight_range ? `About ${gramsText(r.weight_range[0])} to ${gramsText(r.weight_range[1])} g` : r.weight ? `About ${gramsText(r.weight)} g` : "";
  const m = making[styleOf(r)];
  const tail = [w, m && r.metal !== "silver" ? `${w ? "making" : "Making"} ${m[0]} to ${m[1]}%` : ""].filter(Boolean).join(", ");
  return `${head}${metalText}${stones}.${tail ? ` ${tail}.` : ""}`;
}

/** What a design brief still needs before a consultation: the metal, a budget and the date it's needed by. */
export function briefMissing(r: JewelRead, hasDate: boolean): ("metal" | "budget" | "date")[] {
  return [!r.purity && !r.metal ? "metal" : null, !r.budget ? "budget" : null, !hasDate ? "date" : null].filter((x): x is "metal" | "budget" | "date" => !!x);
}
