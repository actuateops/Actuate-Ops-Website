// Reading what visitors type into a client's website, without a model: the
// rules the website's assistant runs on while AI is off, and falls back to
// when it's on. Like shared/understand.ts, they handle the clear cases and
// hand anything unclear to a person. Medical and tax answers stay with
// facts: they point to the right visit or person, never a diagnosis or
// advice.

import { detectLanguage, findDay, findTime } from "./understand.ts";
import type { CaProfile, SiteFaq, SiteTheme, ToothInfo } from "./site.ts";

export type SiteLang = "en" | "hi";

/** Devanagari gets a Hindi reply; everything else (Hinglish included) English. */
export const siteLang = (text: string): SiteLang => (detectLanguage(text) === "hi" ? "hi" : "en");

const low = (text: string) => ` ${text.toLowerCase().replace(/\s+/g, " ").trim()} `;

// ---------- Words, and matching questions to the site's FAQs ----------

const STOP = new Set(
  "a an the is are am was were be been being do does did done you your yours i im me my mine we our ours us can could will would should shall may might must there their they them it its this that these those what whats how when where which who whom why to of in on at for with and or but if so as by from about any some much many more most also just than then too very please pls hi hello hey dear sir madam need want like get got know tell let have has had having ok okay thanks thank yes no not dont doesnt isnt one".split(" "),
);
const SAME: Record<string, string> = { teeth: "tooth", children: "child", kids: "child", kid: "child", instalments: "emi", instalment: "emi", installments: "emi", installment: "emi", timings: "hours", timing: "hours", open: "hours", opening: "hours", charges: "price", charge: "price", cost: "price", costs: "price", fee: "price", fees: "price", prices: "price", rates: "price", rate: "price", payment: "pay", payments: "pay", paying: "pay", nervous: "scared", afraid: "scared", anxious: "scared", fear: "scared", aligners: "braces", aligner: "braces", brace: "braces" };
const stem = (w: string) => SAME[w] ?? (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, "") : w);

/** The words that carry meaning, lightly stemmed. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\u0900-\u097f]+/g, " ")
    .split(" ")
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);
}

/** FAQs that answer a question, best first. A match needs a word from the FAQ's own question. */
export function matchFaqs(question: string, faqs: SiteFaq[], max = 2): (SiteFaq & { score: number })[] {
  const q = [...new Set(words(question))];
  if (!q.length) return [];
  return faqs
    .map((f) => {
      const inQ = new Set(words(f.q));
      const inA = new Set(words(f.a));
      const hits = q.filter((w) => inQ.has(w)).length;
      return { ...f, score: hits * 2 + q.filter((w) => !inQ.has(w) && inA.has(w)).length, hits };
    })
    .filter((f) => f.hits > 0 && f.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ hits: _hits, ...f }) => f);
}

// ---------- Dental OS ----------

/** Treatment words, in English and Hindi, most specific first. */
const TREATMENT_WORDS: [string, RegExp][] = [
  ["root canal", /root ?canal|\brct\b|रूट कैनाल|रूट केनाल/],
  ["wisdom", /wisdom|अक्ल ?दाढ़|अकल ?दाढ़/],
  ["extraction", /extract|pull(ed|ing)? (it |a tooth |my tooth |the tooth )?out|tooth (out|removal)|remov(e|al|ed|ing) (of )?(a |my |the |this )?tooth|दाँत निकल|दांत निकल|दाँत निकाल|दांत निकाल/],
  ["deep cleaning", /deep clean|root planing|gum (treatment|cleaning)/],
  ["cleaning", /clean|polish|\bscal(e|ing)\b|सफ़ाई|सफाई/],
  ["filling", /filling|cavit(y|ies)|\bholes?\b|भराई|फिलिंग|कैविटी|कीड़ा/],
  ["crown", /crown|\bcaps?\b|क्राउन|कैप/],
  ["bridge", /\bbridges?\b/],
  ["implant", /implant|इम्प्लांट|इंप्लांट/],
  ["denture", /denture|false teeth|बत्तीसी|डेन्चर/],
  ["braces", /\bbraces?\b|aligner|invisalign|orthodont|straighten|ब्रेसेस|तार लगव/],
  ["whitening", /whiten|bleach|सफ़ेद|सफेद/],
  ["x-ray", /x-?rays?\b|\bopg\b|\biopa\b|एक्स-?रे/],
  ["children", /\b(kids?|child|children|son|daughter|baby|toddler|paediatric|pediatric|fluoride|sealants?)\b|बच्चे|बच्चा|बच्ची|बेटा|बेटी/],
  ["check-up", /check ?-?up|\broutine\b|six-?monthly|जाँच|जांच|चेकअप|चेक-अप/],
  ["consultation", /consult|look at|see (a|the) (doctor|dentist)|first visit|examin|opinion/],
];

/** The treatment a message is about (a key like "root canal"), or null. */
export function treatmentWord(text: string): string | null {
  const t = low(text);
  return TREATMENT_WORDS.find(([, re]) => re.test(t))?.[0] ?? null;
}

/** Every treatment a message names ("a root canal and a crown"), most specific first, without the generic visits. */
export function treatmentWordsIn(text: string): string[] {
  const t = low(text);
  const out = TREATMENT_WORDS.filter(([w, re]) => re.test(t) && w !== "consultation" && w !== "check-up").map(([w]) => w);
  // "Deep cleaning" isn't also a cleaning, and a wisdom tooth removal isn't also an extraction.
  return out.filter((w) => !(w === "cleaning" && out.includes("deep cleaning")) && !(w === "extraction" && out.includes("wisdom")));
}

/** The category a treatment word belongs to. */
export const WORD_CATEGORY: Record<string, string> = {
  "root canal": "endodontics",
  wisdom: "surgery",
  extraction: "surgery",
  "deep cleaning": "periodontics",
  cleaning: "preventive",
  filling: "restorative",
  crown: "prosthodontics",
  bridge: "prosthodontics",
  implant: "implants",
  denture: "prosthodontics",
  braces: "orthodontics",
  whitening: "cosmetic",
  "x-ray": "imaging",
  children: "paediatric",
  "check-up": "preventive",
  consultation: "consultation",
};

/** Plain-words names for treatment categories, for the website. */
export const CATEGORY_LABEL: Record<string, string> = {
  consultation: "Consultations",
  preventive: "Check-ups and cleaning",
  restorative: "Fillings",
  endodontics: "Root canals",
  prosthodontics: "Crowns, bridges and dentures",
  orthodontics: "Braces and aligners",
  periodontics: "Gum care",
  surgery: "Tooth removal",
  cosmetic: "Whitening and smile care",
  implants: "Implants",
  paediatric: "Children's dentistry",
  imaging: "X-rays",
};

/** Does a price-list item fit a treatment word? */
export function treatmentFits(word: string, t: { name: string; category: string }): boolean {
  const n = t.name.toLowerCase();
  switch (word) {
    case "root canal":
      return /root canal/.test(n) || t.category === "endodontics";
    case "wisdom":
      return /wisdom/.test(n);
    case "extraction":
      return /extraction/.test(n) || (t.category === "surgery" && !/wisdom/.test(n));
    case "deep cleaning":
      return /deep clean|root planing/.test(n);
    case "cleaning":
      return /clean/.test(n) && !/deep/.test(n);
    case "filling":
      return /filling/.test(n) || t.category === "restorative";
    case "crown":
      return /crown/.test(n);
    case "bridge":
      return /bridge/.test(n);
    case "implant":
      return /implant/.test(n) || t.category === "implants";
    case "denture":
      return /denture/.test(n);
    case "braces":
      return t.category === "orthodontics" || /brace|aligner/.test(n);
    case "whitening":
      return /whiten|bleach/.test(n) || t.category === "cosmetic";
    case "x-ray":
      return t.category === "imaging" || /x-ray|opg/.test(n);
    case "children":
      return t.category === "paediatric";
    case "check-up":
      return /check-?up/.test(n) || t.category === "preventive";
    case "consultation":
      return t.category === "consultation" && /consult/.test(n);
    default:
      return false;
  }
}

/** What makes a message urgent, in the visitor's terms. */
const URGENT: [string, RegExp][] = [
  [
    "severe pain",
    /\b(severe|unbearable|terrible|extreme|intense|excruciating|throbbing|worst|really bad|very bad|so much|too much|killing)\b[^.?!]{0,30}\b(pain|ache|aching|toothache|hurts?|hurting)\b|\b(pain|ache|toothache|hurts?|hurting)\b[^.?!]{0,40}\b(severe|unbearable|so much|too much|can'?t sleep|cannot sleep|couldn'?t sleep|all night|killing|getting worse|painkillers?)\b|बहुत (ज़्यादा |ज्यादा |तेज़ |तेज )?दर्द|तेज़ दर्द|तेज दर्द|असहनीय|सहन नहीं/,
  ],
  ["swelling", /\bswell\w*|\bswollen\b|सूजन|सूज /],
  [
    "bleeding that won't stop",
    /\bbleed\w*[^.?!]{0,40}\b(won'?t|will not|doesn'?t|does not|isn'?t|is not|not|hasn'?t|has not)\s+stop\w*|\b(won'?t|not)\s+stop\w*\s+bleed|\b(heavy|heavily|non-?stop|continuous\w*|a lot of|lots of)\s+(bleed\w*|blood)|\bbleed\w*\s+(heavily|a lot|non-?stop|for hours)|(ख़ून|खून) (रुक|बंद) (नहीं|ही नहीं)|(ख़ून|खून) नहीं रुक/,
  ],
  ["a broken tooth", /\b(broke|broken|cracked|fractured|snapped|knocked out|split)\b[^.?!]{0,25}\b(tooth|teeth|molar|front)|\b(tooth|teeth)\b[^.?!]{0,25}\b(broke|broken|cracked|fractured|fell out|came out|knocked out|split)\b|दाँत टूट|दांत टूट/],
  ["an accident", /\baccident\b|\binjur(y|ed|ies)\b|\btrauma\b|\bhit (in|on) the (mouth|face|jaw)\b|\bfell (down|off|over|on)\b|चोट|दुर्घटना|एक्सीडेंट/],
  ["a fever", /\bfever\w*\b|बुख़ार|बुखार/],
  ["pus or an abscess", /\bpus\b|\babscess\w*\b|\bdischarge\b|मवाद/],
  ["trouble opening the mouth, swallowing or breathing", /\b(can'?t|cannot|unable to|hard to|difficult\w* to|trouble|difficulty)\s+(open\w*|swallow\w*|breath\w*)|\block(ed)? jaw\b|साँस|सांस|निगल/],
  ["an emergency", /\bemergenc\w*\b|\burgent\w*\b|इमरजेंसी|आपातकाल/],
];

export const urgentReasons = (text: string): string[] => {
  const t = low(text);
  return URGENT.filter(([, re]) => re.test(t)).map(([w]) => w);
};

export interface VisitRoute {
  /** The specialist to see, or null for whoever is free. */
  specialty: "endodontist" | "orthodontist" | "prosthodontist" | null;
  /** The visit to book: a treatment word. */
  visit: "consultation" | "braces" | "check-up";
  reason: string;
  reason_hi: string;
}

const PAIN = /\b(pain\w*|ache\w*|aching|toothache|hurt\w*|sensitiv\w*|throb\w*|tender|twinge\w*)\b|दर्द|झनझनाहट|सेंसिटिव|ठंडा लग|गर्म लग|ठंडा-गर्म/;
const ENDO = /\b(root canal|rct|nerve|abscess|cold (water|drinks?|food|things)|hot (water|drinks?|food|tea|coffee|things)|sweets?|deep cavity|decay\w*)\b|रूट कैनाल/;
const BRACES = /\b(braces?|aligners?|invisalign)\b|ब्रेसेस/;
const ORTHO = /\b(crooked|crowded|overbite|underbite|overlap\w*|protrud\w*|buck teeth|gaps? between|spac(ing|es) between|straighten\w*|orthodont\w*)\b|टेढ़े|टेढे/;
const DENTURE = /\b(dentures?|false teeth)\b|बत्तीसी/;
const PROSTHO = /\b(crowns?|caps?|implants?|bridges?|missing (tooth|teeth)|lost (a |my |two |some )?(tooth|teeth)|replac\w* (a |my |the )?(tooth|teeth|missing)|gap where|crown (fell|came) (off|out))\b|इम्प्लांट|क्राउन|दाँत नहीं है|दांत नहीं है/;
const CHECK = /\b(clean\w*|stain\w*|yellow|tartar|plaque|bad breath|smell\w*|bleeding gums?|gums? bleed\w*|check ?-?up|routine)\b|सफ़ाई|सफाई|मसूड़/;
const OTHER_SYMPTOM = /\b(loose|wobbly|chipped|chip|cavit(y|ies)|holes?|black (spot|mark)s?|broken filling|filling (fell|came) out|jaw|clicking|ulcers?|sores?|grinding)\b|हिल रहा|हिलता/;
const WHICH = /\bwhich (visit|dentist|doctor|treatment|appointment|specialist)\b|\bwhat (visit|treatment|appointment|kind of appointment) (do|should|would)\b|\bwho should i see\b|\bneed to see\b|\bwhat do i (need|book)\b|कौन सा डॉक्टर|किस डॉक्टर/;

/** Which dentist suits what someone describes. Never a diagnosis: just where to start. */
export function visitRoute(text: string): VisitRoute | null {
  const t = low(text);
  if (BRACES.test(t)) return { specialty: "orthodontist", visit: "braces", reason: "Braces and aligners are looked after by an orthodontist, a dentist who specialises in straightening teeth.", reason_hi: "ब्रेसेस और एलाइनर के लिए ऑर्थोडॉन्टिस्ट (दाँत सीधे करने वाले विशेषज्ञ) सही रहेंगे।" };
  if (DENTURE.test(t)) return { specialty: "prosthodontist", visit: "consultation", reason: "Dentures are made and fitted by a prosthodontist, a dentist who specialises in repairing and replacing teeth.", reason_hi: "डेन्चर के लिए प्रोस्थोडॉन्टिस्ट (दाँत ठीक करने और बदलने वाले विशेषज्ञ) सही रहेंगे।" };
  if (PAIN.test(t) || ENDO.test(t)) return { specialty: "endodontist", visit: "consultation", reason: "For pain or sensitivity, start with an endodontist, a dentist who specialises in the inside of the tooth and root canals.", reason_hi: "दर्द या झनझनाहट के लिए एंडोडॉन्टिस्ट (दाँत की जड़ और रूट कैनाल के विशेषज्ञ) से शुरुआत करें।" };
  if (ORTHO.test(t)) return { specialty: "orthodontist", visit: "braces", reason: "For crooked teeth or gaps, the right person is an orthodontist, a dentist who specialises in straightening teeth.", reason_hi: "टेढ़े दाँत या गैप के लिए ऑर्थोडॉन्टिस्ट (दाँत सीधे करने वाले विशेषज्ञ) सही रहेंगे।" };
  if (PROSTHO.test(t)) return { specialty: "prosthodontist", visit: "consultation", reason: "Crowns, bridges and implants are the work of a prosthodontist, a dentist who specialises in repairing and replacing teeth.", reason_hi: "क्राउन, ब्रिज और इम्प्लांट के लिए प्रोस्थोडॉन्टिस्ट (दाँत ठीक करने और बदलने वाले विशेषज्ञ) सही रहेंगे।" };
  if (CHECK.test(t)) return { specialty: null, visit: "check-up", reason: "A check-up and cleaning is the right first visit: the dentist looks at your teeth and gums and cleans them.", reason_hi: "पहली बार के लिए जाँच और सफ़ाई ठीक रहेगी: डॉक्टर दाँत और मसूड़े देखेंगे और सफ़ाई करेंगे।" };
  if (OTHER_SYMPTOM.test(t) || WHICH.test(t)) return { specialty: null, visit: "consultation", reason: "A consultation is the right first visit: the dentist looks, tells you what they find and what it would cost.", reason_hi: "पहली बार के लिए कंसल्टेशन ठीक रहेगा: डॉक्टर देखकर बताएँगे कि क्या करना है और कितना ख़र्च होगा।" };
  return null;
}

export type DentalTopic = "urgent" | "aftercare" | "price" | "payment" | "explain" | "nervous" | "visit" | "book" | "hours" | "language" | "other";

export interface DentalRead {
  topic: DentalTopic;
  /** The treatment word, if any. */
  word: string | null;
  route: VisitRoute | null;
  urgent: string[];
  /** "Do you do implants?" */
  offer: boolean;
  /** Also asks about paying (EMI, insurance, UPI). */
  payment: boolean;
  /** Mentions a day or a time. */
  when: boolean;
  lang: SiteLang;
}

const AFTER = /\b(after|since|post)\b[^.?!]{0,40}\b(extract\w*|remov\w*|pulled|root canal|rct|filling|clean\w*|scaling|implant\w*|crown\w*|whiten\w*|surgery|treatment|procedure|braces|wisdom|tooth out|check ?-?up)\b|\baftercare\b|\bafter-care\b|\bafter care\b|\bpost-?op\w*|\brecover\w*|\bheal\w*|के बाद/;
const MONEY = /\b(price\w*|cost\w*|how much|fee|fees|charge\w*|rates?|kitna|kitne|expensive|cheap\w*|afford\w*|quote|estimate|budget)\b|कितना|कितने|कीमत|दाम|ख़र्च|खर्च|फ़ीस|फीस|पैसे|रुपये/;
const PAYMENT = /\b(emi|instal+ments?|pay (in|by|with|later|monthly)|payment (plan|options?|modes?)|insurance|cashless|credit card|debit card|cards?|upi|gpay|google pay|paytm|phonepe|cash|cheque)\b|किस्त|किश्त|बीमा/;
const EXPLAIN = /^ (what|whats|what's|how|why|is|are|does|explain|tell me)\b|\b(what (is|are|does|happens)|how (does|do|long|is|are)|explain|tell me about|meaning of|is it (painful|safe|necessary|needed)|does it hurt|will it hurt)\b|क्या (है|होता|होती)|कैसे (होता|होती|किया)|समझा|बताइए|बताएँ|बताएं/;
const FIRST = /\b(i|i'm|im|i've|ive|my|me|mine)\b|मेरे|मेरा|मेरी|मुझे/;
const SYMPTOM = /\b(pain\w*|ache\w*|aching|hurt\w*|sensitiv\w*|bleed\w*|swell\w*|loose|broken|chipped|throb\w*)\b|दर्द|सूजन|ख़ून|खून/;
const NERVOUS = /\b(nervous|scared|afraid|anxious|anxiety|fear\w*|phobia|frighten\w*|terrified|panic\w*|worried|dread\w*)\b|डर|घबरा/;
const OFFER = /\b(do you (do|offer|have|provide|treat|fit|place)|is there|can you (do|fix|treat|fit))\b|करते हैं|होता है क्या/;
const BOOK = /\b(book\w*|appoint\w*|slots?|availab\w*|free (time|slot)s?|come in|come by|schedule|reserve|earliest|next free|soonest)\b|अपॉइंटमेंट|अपोइंटमेंट|बुक|समय (चाहिए|मिलेगा|है)|टाइम/;
const HOURS = /\b(timings?|hours|open\w*|clos(e|ed|ing)|when are you|sundays?|holidays?|address|where|locat\w*|directions?|maps?|parking|park|reach|how (do|can) i get|landmark|near)\b|कब खुल|कब बंद|खुला|पता|कहाँ|कहां/;
/** Asking for a time without saying "book": "Find me a time after 6 pm", "Any evening times this week?". */
const TIME_ASK = /\b(a time|any times?|free times?|times|a slot|slots?)\b|समय|टाइम/;
/** Asking to carry on in Hindi: "हिंदी में बात करें", "Talk in Hindi", "Explain in Hindi". */
const HINDI_ASK = /(हिंदी|हिन्दी) में (बात|बोल|समझा|बता|लिख|जवाब)|\b(talk|speak|chat|reply|answer|explain|say|tell me|continue)\b[^.?!]{0,30}\bin hindi\b|\bhindi (me|mein|main) (baat|bolo|bol|samjha\w*|batao)\b|^\s*(hindi|हिंदी|हिन्दी)\s*(please|pls|plz)?\s*[.?!]?\s*$/;

export function readDental(text: string, today: string): DentalRead {
  const t = low(text);
  const lang = siteLang(text);
  const word = treatmentWord(t);
  const time = findTime(t);
  const when = !!(findDay(t, today) || time.at || time.after || time.window);
  const base = { word, route: null as VisitRoute | null, urgent: [] as string[], offer: false, payment: PAYMENT.test(t), when, lang };
  const urgent = urgentReasons(t);
  if (urgent.length) return { ...base, topic: "urgent", urgent, route: visitRoute(t) };
  if (AFTER.test(t)) return { ...base, topic: "aftercare" };
  if (!word && !when && HINDI_ASK.test(t)) return { ...base, topic: "language" };
  const money = MONEY.test(t);
  if (base.payment && !(money && word)) return { ...base, topic: "payment" };
  if (money) return { ...base, topic: "price" };
  if (word && EXPLAIN.test(t) && !when && !BOOK.test(t) && !(FIRST.test(t) && SYMPTOM.test(t))) return { ...base, topic: OFFER.test(t) ? "price" : "explain", offer: OFFER.test(t) };
  if (NERVOUS.test(t)) return { ...base, topic: "nervous" };
  if (word && OFFER.test(t)) return { ...base, topic: "price", offer: true };
  const route = visitRoute(t);
  const booking = BOOK.test(t) || (!!word && when) || (when && TIME_ASK.test(t) && !/\b(open\w*|clos\w*|timings?|hours)\b|खुल|बंद/.test(t));
  if (route && !(booking && !SYMPTOM.test(t))) return { ...base, topic: "visit", route };
  if (booking) return { ...base, topic: "book", route };
  if (HOURS.test(t)) return { ...base, topic: "hours" };
  return { ...base, topic: "other" };
}

// ---------- Teeth (FDI numbers) ----------

const ADULT = ["central incisor", "lateral incisor", "canine", "first premolar", "second premolar", "first molar", "second molar", "third molar (wisdom tooth)"];
const MILK = ["central incisor", "lateral incisor", "canine", "first molar", "second molar"];

/** "36" → the lower left first molar, a back tooth. Null for anything that isn't an FDI number. */
export function toothInfo(raw: string): ToothInfo | null {
  const s = raw.trim();
  if (!/^[1-8][1-8]$/.test(s)) return null;
  const q = Number(s[0]);
  const p = Number(s[1]);
  const child = q >= 5;
  if (child && p > 5) return null;
  const quadrant = child ? q - 4 : q;
  const jaw = quadrant <= 2 ? "upper" : "lower";
  const side = quadrant === 1 || quadrant === 4 ? "right" : "left";
  const name = `${jaw === "upper" ? "Upper" : "Lower"} ${side} ${child ? "milk " : ""}${(child ? MILK : ADULT)[p - 1]}`;
  return { number: s, name, jaw, side, area: p <= 3 ? "front" : "back", child };
}

/** FDI numbers named in a message ("tooth 36", "36 and 37 need crowns"). */
export function teethIn(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\b(?:tooth|teeth|tooth no\.?|tooth number)\s*#?\s*((?:[1-4][1-8]|[5-8][1-5])(?:\s*(?:,|and|&)\s*(?:[1-4][1-8]|[5-8][1-5]))*)\b/gi)) for (const n of m[1]!.match(/\d{2}/g) ?? []) out.add(n);
  for (const m of text.matchAll(/\b((?:[1-4][1-8]|[5-8][1-5]))\s+(?:tooth|molar|premolar)\b/gi)) out.add(m[1]!);
  return [...out].filter((n) => toothInfo(n));
}

/** What's usually done on a tooth in that part of the mouth, as treatment words. */
export function usualFor(t: ToothInfo): string[] {
  if (t.child) return ["children", "filling", "extraction"];
  if (t.number.endsWith("8")) return ["wisdom", "filling", "x-ray"];
  return t.area === "front" ? ["filling", "root canal", "crown", "whitening"] : ["filling", "root canal", "crown", "extraction"];
}

// ---------- CA OS ----------

/** 15-character codes that look like GSTINs (valid or not), upper case. */
export function gstinsIn(text: string): string[] {
  return [...new Set([...text.toUpperCase().matchAll(/\b\d{2}[A-Z0-9]{13}\b/g)].map((m) => m[0]).filter((g) => /[A-Z].*[A-Z].*[A-Z]/.test(g)))];
}

const NOTICE = /\b(asmt|drc|reg|adt|cmp)[\s-]?\d{2}a?\b|\bgstr-?3a\b|\b(section|u\/s|under section|sec\.?)\s*(143|148a?|139|142|245|270a|271|156|73|74)\b|\b143\s*\(\s*[12]\s*\)|\bintimation\b|\bshow cause\b|\bscrutiny\b|\bnotices?\b|नोटिस/;

/** Puts form names the way the notice rules read them: "asmt 10" → "ASMT-10", "143(1)" → "section 143(1)". */
export function tidyNotice(text: string): string {
  return text
    .replace(/\b(asmt|drc|reg|adt|cmp)[\s-]?(\d{2}a?)\b/gi, (_, f: string, n: string) => `${f.toUpperCase()}-${n.toUpperCase()}`)
    .replace(/\bgstr[\s-]?3a\b/gi, "GSTR-3A")
    .replace(/(^|[^a-z\s]\s*|\s)(?<!section\s)(143|148a?|139|142)\s*\((\d)\)/gi, (_, pre: string, s: string, n: string) => `${pre}section ${s}(${n})`);
}

const NOTICE_ABOUT: [RegExp, string][] = [
  [/^ASMT-10/, "a scrutiny notice: the GST officer found differences in the returns and asks for an explanation"],
  [/^DRC-01A/, "an intimation before a show cause notice: the officer has worked out tax they say is payable, and it can be paid or answered"],
  [/^DRC-01/, "a show cause notice with a demand: the officer says tax was short paid and asks why it shouldn't be recovered"],
  [/^DRC-07/, "a summary of a demand order: the amount the officer has confirmed as payable"],
  [/^REG-03/, "a notice asking for more details or documents on a GST registration application"],
  [/^REG-17/, "a notice asking why a GST registration shouldn't be cancelled"],
  [/^REG-31/, "an intimation that a GST registration may be suspended"],
  [/^GSTR-3A/, "a notice for a GST return that wasn't filed"],
  [/^ADT-/, "a GST audit notice"],
  [/^Section 143\(1\)/i, "an intimation after the income tax return was processed: it shows any change to the income or tax, and any demand or refund"],
  [/^Section 143\(2\)/i, "a scrutiny notice: the income tax return has been picked for a detailed check"],
  [/^Section 148/i, "a notice about income the department believes wasn't assessed (reassessment)"],
  [/^Section 139\(9\)/i, "a defective return notice: the return has a mistake that needs correcting"],
  [/^Section 142/i, "a notice asking for information or documents before the assessment"],
  [/^Section 245/i, "an intimation that a refund may be set off against an earlier demand"],
  [/^Section (270A|271)/i, "a penalty notice"],
  [/^Section 156/i, "a notice of demand for tax, interest or penalty"],
];

/** What a kind of notice is, in plain words (no advice). */
export function noticeAbout(form: string, authority: string): string {
  return NOTICE_ABOUT.find(([re]) => re.test(form))?.[1] ?? (authority === "Other" ? "a notice from a government department" : `a notice from the ${authority === "GST" ? "GST" : authority === "ROC" ? "Registrar of Companies" : "income tax"} department`);
}

const BILL = /\b(tax invoice|invoice no|invoice number|invoice date|bill no|bill number|bill of supply|bill date)\b/;
const TAXES = /\b(cgst|sgst|igst|utgst)\b/;

const FORMS: [RegExp, RegExp][] = [
  [/gstr[\s-]?3b/, /^GSTR-3B/],
  [/gstr[\s-]?1\b/, /^GSTR-1/],
  [/gstr[\s-]?9/, /^GSTR-9/],
  [/\biff\b/, /^IFF/],
  [/pmt[\s-]?06/, /^PMT-06/],
  [/\btds\b/, /^TDS/],
  [/advance tax/, /^Advance tax/],
  [/\bitr\b|income tax return|tax return/, /^Income tax return/],
  [/tax audit|\b3cd\b|\b3ca\b|\b3cb\b/, /^Tax audit/],
  [/aoc[\s-]?4/, /^AOC-4/],
  [/mgt[\s-]?7/, /^MGT-7/],
  [/dir[\s-]?3/, /^DIR-3/],
  [/adt[\s-]?1\b/, /^ADT-1/],
  [/form 11\b/, /^LLP Form 11/],
  [/form 8\b/, /^LLP Form 8/],
];
const WHEN = /\b(when|due|last date|deadline|by when|kab|due date)\b|कब|आख़िरी तारीख|आखिरी तारीख/;
const COMPLIANCE = /\b(what|which) (do|should|must|have to|will) (i|we)\b[^.?]{0,30}\b(file|pay|submit)\b|\bwhat (returns|filings)\b|\bwhich (returns|filings)\b|\b(my|our) (due dates|deadlines|filing dates|compliance|filings)\b|\bdue dates\b|\bdeadlines\b|\bcompliance (calendar|dates)\b|\bfiling (calendar|dates)\b|\bwhat'?s due\b|\bwhat is due\b|\bremind me\b|\bwhat (do|should) (i|we) file\b/;
const FEES = /\b(fees?|charges?|cost\w*|price\w*|how much|pricing|rates?|retainer|kitna|quote)\b|कितना|फ़ीस|फीस/;
const SERVICES = /\b(services?|do you (do|handle|offer|file|help)|can you (do|handle|help|file)|gst registration|company registration|incorporat\w*|bookkeeping|book-keeping|accounting|payroll|tds returns?|itr filing|file (my|our) (itr|returns?|gst))\b/;
const CLIENT = /\b(become a client|sign (me )?up|onboard\w*|hire you|engage you|work with you|switch\w* (my |our )?(ca|accountant)|new client|take (me|us) on|start working)\b/;
const PORTAL = /\b(portal|upload\w*|send (my |our )?(documents|bills|papers|files)|my page|my account|log ?in|sign in)\b/;

export type CaTopic = "notice" | "bill" | "gstin" | "dates" | "compliance" | "fees" | "services" | "client" | "portal" | "other";

export interface CaRead {
  topic: CaTopic;
  gstins: string[];
  /** For "dates": the form asked about, as the compliance rules name it. */
  form: RegExp | null;
}

export function readCa(text: string): CaRead {
  const t = low(text);
  const gstins = gstinsIn(text);
  const form = FORMS.find(([q]) => q.test(t))?.[1] ?? null;
  const out = (topic: CaTopic): CaRead => ({ topic, gstins, form: topic === "dates" ? form : null });
  const billish = BILL.test(t) || (TAXES.test(t) && /\btotal\b/.test(t) && /\d/.test(t));
  if (billish && !NOTICE.test(t)) return out("bill");
  if (NOTICE.test(t) && !(form && WHEN.test(t) && !/\bnotice|intimation\b/.test(t))) return out("notice");
  if (gstins.length || /\bgstins?\b|\bgst (number|no)\b/.test(t)) return out("gstin");
  // "What are my due dates?" is about them; "When is GSTR-3B due?" is the standard date.
  if (COMPLIANCE.test(t)) return out("compliance");
  if (form && WHEN.test(t)) return out("dates");
  if (CLIENT.test(t)) return out("client");
  if (FEES.test(t)) return out("fees");
  if (PORTAL.test(t)) return out("portal");
  if (SERVICES.test(t)) return out("services");
  return out("other");
}

const CRORE = 1e7 * 100;
const LAKH = 1e5 * 100;

/** An amount like "80 lakh", "1.5 crore" or "₹2 cr" in paise; ranges give the middle. */
export function amountIn(text: string): number | null {
  const t = low(text);
  const unit = (u: string) => (/^(crore|cr)/.test(u) ? CRORE : /^(lakh|lac|l)/.test(u) ? LAKH : 100_000);
  const re = /(\d+(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|l\b|k\b|thousand)/g;
  const found = [...t.matchAll(re)].map((m) => Number(m[1]) * unit(m[2]!));
  if (!found.length) return null;
  if (found.length >= 2 && /\bto\b|-|–/.test(t)) return Math.round((found[0]! + found[1]!) / 2);
  const n = found[0]!;
  if (/\b(under|below|less than|upto|up to|within)\b/.test(t)) return Math.round(n * 0.8);
  if (/\b(over|above|more than|beyond)\b/.test(t)) return Math.round(n * 1.2);
  return Math.round(n);
}

/** What someone says about their business, for their filing calendar. `asked` is the question just put to them. */
export function readCaProfile(text: string, asked?: string): Partial<CaProfile> {
  const t = low(text);
  const out: Partial<CaProfile> = {};
  if (/\b(private limited|pvt\.? ?ltd|pvt|limited company|ltd|company|opc)\b/.test(t)) out.entity = "company";
  else if (/\bllp\b/.test(t)) out.entity = "llp";
  else if (/\b(partnership|partnership firm)\b/.test(t)) out.entity = "partnership";
  else if (/\b(proprietor\w*|sole trader|shop|shopkeeper|small business)\b/.test(t)) out.entity = "proprietorship";
  else if (/\b(trust|ngo|society)\b/.test(t)) out.entity = "trust";
  else if (/\bhuf\b/.test(t)) out.entity = "huf";
  else if (/\b(individual|salaried|salary|freelanc\w*|myself|personal|employee|pensioner|retired)\b/.test(t)) out.entity = "individual";

  if (/\b(salary only|only salary|no business|just salary)\b/.test(t)) out.turnover = 0;
  else {
    const n = amountIn(t);
    if (n !== null && (asked === "turnover" || /\b(turnover|sales|revenue|receipts|business)\b/.test(t))) out.turnover = n;
  }

  if (/\b(not registered|unregistered|no gst|without gst|don'?t have (a )?gst\w*|do not have (a )?gst\w*|not under gst|gst nahi|no gstin|not gst registered)\b/.test(t)) out.gst = "none";
  else if (/\b(qrmp|quarterly)\b/.test(t)) out.gst = "qrmp";
  else if (/\bmonthly\b/.test(t) && (asked === "gst" || /\b(gst|gstr|returns?|file|filing)\b/.test(t))) out.gst = "monthly";
  else if (/\b(gst ?(registered|registration|number|returns?)|registered (for|under) gst|have (a )?gst\w*|file gst|gst filing)\b/.test(t)) out.gst = "yes";

  if (/\b(no tds|not deduct\w*|don'?t deduct|do not deduct|without tds|no tax deduct\w*|tds nahi)\b/.test(t)) out.tds = false;
  else if (/\btds\b|deduct\w* (tax|tds)|tax deducted|at source/.test(t)) out.tds = true;

  if (/\b(no (tax )?audit|not (under )?(a )?(tax )?audit\w*|without (a )?(tax )?audit|not audited)\b/.test(t)) out.audit = "no";
  else if (/\b(not sure|don'?t know|no idea|unsure|maybe)\b/.test(t) && asked === "audit") out.audit = "unsure";
  else if (/\b(tax audit|audited|under (a )?(tax )?audit|have an audit|audit applies)\b/.test(t)) out.audit = "yes";

  // Plain yes or no to the question just asked.
  const yes = /^ (yes|yeah|yep|haan|ha|ji|sure|we do|i do)\b/.test(t);
  const no = /^ (no|nope|nahi|nahin|we don'?t|i don'?t|none)\b/.test(t);
  if (asked === "tds" && out.tds === undefined && (yes || no)) out.tds = yes;
  if (asked === "gst" && out.gst === undefined && (yes || no)) out.gst = yes ? "yes" : "none";
  if (asked === "audit" && out.audit === undefined && (yes || no)) out.audit = yes ? "yes" : "no";
  return out;
}

// ---------- Event OS ----------

export type EventsTopic = "plan" | "availability" | "budget" | "ideas" | "packages" | "portfolio" | "other";

const AVAIL = /\b(free|available|availability|vacant|booked|taken|any dates?|is the date|that date|this date)\b|खाली|उपलब्ध/;
const BUDGET = /\b(budget|cost\w*|how much|price\w*|spend|estimate|expens\w*|per head|kitna)\b|कितना|बजट|ख़र्च|खर्च/;
const IDEAS = /\b(themes?|d[eé]cor\w*|decorat\w*|colou?rs?|palettes?|ideas?|looks?|vibes?|styles?|mood|flowers?|floral|mandap|backdrops?|aesthetic)\b|थीम|सजावट/;
const PACKAGES = /\b(price list|prices|packages?|rates?|per plate|menu|rate card|charges?|charging|fees?|tariffs?)\b/;
const PORTFOLIO = /\b(portfolio|past (events|weddings|work)|your work|previous (events|weddings)|photos|pictures|gallery|examples?|done before|recent (events|weddings))\b/;

/**
 * What an Event OS visitor is after. `facts` are what the enquiry rules
 * found (an event type, date, guests or budget).
 */
export function readEvents(text: string, facts: { event_type: string | null; date: string | null; guests: number | null; budget: number | null }): EventsTopic {
  const t = low(text);
  if (PORTFOLIO.test(t) && !facts.guests && !facts.date) return "portfolio";
  if (IDEAS.test(t) && !BUDGET.test(t) && !PACKAGES.test(t)) return "ideas";
  if (facts.event_type) return "plan";
  if (PACKAGES.test(t) && !facts.guests) return "packages";
  if (BUDGET.test(t) && (facts.guests || /\bguests?|people|pax\b/.test(t))) return "budget";
  if (facts.date && (AVAIL.test(t) || t.trim().split(" ").length <= 6)) return "availability";
  if (facts.guests && (facts.date || facts.budget)) return "plan";
  if (BUDGET.test(t) || PACKAGES.test(t)) return "packages";
  return "other";
}

/** The functions an event of each type usually has, and what's served. */
export const EVENT_FUNCTIONS: Record<string, { name: string; about: string; meal: "dinner" | "lunch" | "tea" | "none"; evening: boolean }[]> = {
  wedding: [
    { name: "Mehendi", about: "Afternoon mehendi with music and high tea", meal: "tea", evening: false },
    { name: "Haldi", about: "Morning haldi with a brunch", meal: "lunch", evening: false },
    { name: "Sangeet", about: "Family performances, then a DJ, with dinner", meal: "dinner", evening: true },
    { name: "Wedding", about: "Baraat, varmala and pheras, with dinner", meal: "dinner", evening: true },
    { name: "Reception", about: "Reception and dinner for the wider circle", meal: "dinner", evening: true },
  ],
  engagement: [{ name: "Ring ceremony and dinner", about: "Ring ceremony, then dinner and music", meal: "dinner", evening: true }],
  reception: [{ name: "Reception", about: "Stage, dinner and music", meal: "dinner", evening: true }],
  corporate: [
    { name: "Arrival and welcome", about: "Registration and welcome tea", meal: "tea", evening: false },
    { name: "Main programme", about: "Talks or activities, with lunch", meal: "lunch", evening: false },
    { name: "Dinner and entertainment", about: "Dinner with a DJ or a performance", meal: "dinner", evening: true },
  ],
  conference: [
    { name: "Registration and sessions", about: "Registration, sessions, tea and lunch", meal: "lunch", evening: false },
    { name: "Awards night", about: "Awards on stage, then dinner", meal: "dinner", evening: true },
    { name: "Day two sessions", about: "Sessions and lunch", meal: "lunch", evening: false },
  ],
  birthday: [{ name: "Celebration dinner", about: "Decor, cake and dinner with music", meal: "dinner", evening: true }],
  social: [{ name: "Get-together", about: "Dinner and music for family and friends", meal: "dinner", evening: true }],
  concert: [{ name: "Show", about: "Stage, sound and lighting for the show", meal: "none", evening: true }],
  other: [{ name: "Main event", about: "The main function, with dinner", meal: "dinner", evening: true }],
};

const THEME_SAME: Record<string, string[]> = {
  royal: ["rajputana", "palace", "regal", "heritage", "maharaja", "rajasthani", "jaipur", "gold"],
  pastel: ["soft", "blush", "peach", "mint", "light", "pastel"],
  minimal: ["simple", "modern", "clean", "white", "minimal", "elegant"],
  boho: ["rustic", "earthy", "bohemian", "boho", "dried"],
  floral: ["flower", "floral", "bloom", "garden", "rose", "marigold"],
  mehendi: ["green", "marigold", "yellow", "folk", "mehendi", "mehndi"],
  haldi: ["yellow", "marigold", "genda", "haldi"],
  pink: ["pink", "blush", "rose", "rani"],
  red: ["red", "maroon", "crimson", "sindoori"],
  gold: ["gold", "golden", "brass"],
  white: ["white", "ivory", "cream", "pearl"],
  green: ["green", "emerald", "mint", "sage"],
  blue: ["blue", "navy", "teal", "indigo"],
  night: ["night", "fairy", "lights", "candle", "evening", "starry"],
  corporate: ["corporate", "brand", "conference", "launch", "awards"],
};

/** The idea theme closest to what someone asked for, or null when nothing is close. */
export function matchTheme(query: string, themes: SiteTheme[]): SiteTheme | null {
  const q = new Set(words(query));
  for (const [k, same] of Object.entries(THEME_SAME)) if (q.has(k) || same.some((s) => q.has(s))) for (const s of [k, ...same]) q.add(s);
  let best: { t: SiteTheme; score: number } | null = null;
  for (const t of themes) {
    const name = new Set(words(t.name));
    const body = new Set(words(t.lines.join(" ")));
    let score = 0;
    for (const w of q) score += name.has(w) ? 3 : body.has(w) ? 1 : 0;
    if (score > (best?.score ?? 0)) best = { t, score };
  }
  return best?.t ?? null;
}
