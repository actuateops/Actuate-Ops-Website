// Reading what patients write to OB/GYN OS, without a model: WhatsApp
// messages and the website's assistant. Like shared/understand.ts, these
// rules handle the clear cases and leave the rest to a person; with AI on,
// the model's reading is checked against the same shapes and the rules'
// danger signs and the baby's-sex question always count (worker/products/
// obgyn/ai.ts). Danger signs come first, whatever else a message says.

import { detectLanguage, findDay, findTime, type Lang } from "../../understand.ts";
import { addDays } from "../../dates.ts";

const low = (text: string) => ` ${text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim()} `;

// ---------- Danger signs ----------

export type DangerKey = "bleeding" | "pain" | "fluid" | "movement" | "headache" | "vision" | "fits" | "fever" | "vomiting" | "labour" | "emergency";

/** Each danger sign in the visitor's terms, for the reply and the team's queue item. */
export const DANGER_LABEL: Record<DangerKey, { en: string; hi: string }> = {
  bleeding: { en: "bleeding", hi: "ख़ून आना" },
  pain: { en: "severe pain", hi: "तेज़ दर्द" },
  fluid: { en: "leaking fluid", hi: "पानी आना" },
  movement: { en: "the baby moving less", hi: "बच्चे का कम हिलना" },
  headache: { en: "a headache", hi: "सिरदर्द" },
  vision: { en: "blurred vision", hi: "धुंधला दिखना" },
  fits: { en: "fits or fainting", hi: "दौरा या बेहोशी" },
  fever: { en: "a fever", hi: "बुख़ार" },
  vomiting: { en: "not keeping fluids down", hi: "पानी तक न रुकना" },
  labour: { en: "labour pains", hi: "प्रसव पीड़ा" },
  emergency: { en: "an emergency", hi: "इमरजेंसी" },
};

const DANGER: [DangerKey, RegExp][] = [
  ["bleeding", /\bbleed\w*|\bspotting\b|\bblood\b(?!\s*(tests?|reports?|groups?|pressure|sugar|counts?|samples?|work|bank|donat\w*|type|levels?))|\bkhoon\b|\bkhun\b|ख़ून|खून|ब्लीडिंग|रक्तस्राव/],
  [
    "pain",
    /\b(severe|bad|unbearable|terrible|extreme|intense|sharp|strong|very bad|too much|so much|lot of|lots of|heavy)\b[^.?!]{0,25}\b(pains?|ache|aching|cramps?|cramping)\b|\b(pains?|cramps?|cramping)\b[^.?!]{0,30}\b(severe|unbearable|can'?t bear|cannot bear|won'?t stop|not stopping|getting worse|a lot|so much|too much)\b|\bbahut (zyada |jyada |tez )?dard\b|\btez dard\b|तेज़ दर्द|तेज दर्द|बहुत (ज़्यादा |ज्यादा )?दर्द|असहनीय/,
  ],
  ["fluid", /\bleak\w*|\bwaters? (broke|has broken|have broken|breaking|broken|break|gone)\b|\b(water|fluid|liquid)\b[^.?!]{0,25}\b(coming out|coming|leaking|flowing|discharg\w*|gushing|trickling)\b|पानी (आ|निकल|गिर|बह)/],
  [
    "movement",
    /\b(baby|bachcha|bacha|bump)\b[^.?!]{0,30}\b(not moving|isn'?t moving|moving less|less movement|stopped moving|no movement|not kicking|stopped kicking|fewer kicks|less kicks|hasn'?t moved|not felt|can'?t feel)\b|\b(no|less|reduced|fewer|decreased|very few)\s+(foetal |fetal |baby )?(movements?|kicks)\b|\b(can'?t|cannot|not able to)\s+feel\s+(the\s+|my\s+)?baby\b|(बच्चा|बच्चे).{0,20}(नहीं हिल|कम हिल|हलचल नहीं|हलचल कम)|हलचल (कम|नहीं)/,
  ],
  ["headache", /\bheadaches?\b|\bhead (is )?(aching|paining|hurting)\b|\bsar ?dard\b|सिरदर्द|सिर में (तेज़ |बहुत )?दर्द/],
  ["vision", /\bblur\w*|\bvision\b|\bseeing (spots|stars|flashes|double)\b|\bspots before\b|\bcan'?t see (properly|clearly)\b|धुंधला/],
  ["fits", /\b(had|having|got|getting|has|have) (a |an )?(fit|fits|seizures?|convulsions?)\b|\bfits? (started|again|came)\b|\bseizures?\b|\bconvuls\w*|\b(fainted|fainting|passed out|unconscious|collapsed|blacked out)\b|\bjhatke\b|\bbehosh\w*|दौरा|दौरे|झटके|बेहोश/],
  ["fever", /\bfever\w*|\bhigh temperature\b|\bbukh(a)?ar\b|बुख़ार|बुखार/],
  [
    "vomiting",
    /\b(can'?t|cannot|unable to|not able to)\s+(keep|hold)\b[^.?!]{0,25}\b(down|anything|water|fluids?|food)\b|\b(vomit\w*|throwing up)\b[^.?!]{0,30}\b(everything|all day|all night|non-?stop|continuous\w*|again and again|can'?t stop|won'?t stop|every time)\b|उल्टी.{0,15}(रुक नहीं|बंद नहीं|बार-बार|बार बार|लगातार)/,
  ],
  ["labour", /\bcontractions?\b|\blabou?r pains?\b|\bin labou?r\b|\bdelivery pains?\b|प्रसव (पीड़ा|पीडा|दर्द)|लेबर पेन/],
  ["emergency", /\bemergenc\w*|\bambulance\b|इमरजेंसी|आपातकाल/],
];

/** The danger signs in a message, in the order of the list. */
export function dangerSigns(text: string): DangerKey[] {
  const t = low(text);
  return DANGER.filter(([, re]) => re.test(t)).map(([k]) => k);
}

// ---------- The baby's sex: the one thing nobody answers ----------

const SEX =
  /\b(boy or (a )?girl|girl or (a )?boy|boy (or|ya) girl|baby'?s (sex|gender)|sex of (the |my |our )?(baby|child|foetus|fetus)|gender of (the |my |our )?(baby|child|foetus|fetus)|gender|(is|will) it (be )?a (boy|girl)|(if|whether) (it'?s|it is|it will be) a (boy|girl)|it'?s a (boy|girl)|having a (boy|girl)|(boy|girl) (hoga|hogi|hai kya)|ladka (hai|hoga|ya|kya)|ladki (hai|hogi|ya|kya)|beta ya beti|baby (boy|girl))\b|लड़का (है|होगा|या)|लड़की (है|होगी|या)|बेटा या बेटी|बेटा होगा|बेटी होगी|लिंग|मुलगा की मुलगी|मुलगा होणार|मुलगी होणार/;
const SEX_NEAR = /\b(boy|girl)\b[^.?!]{0,40}\b(heartbeat|bump|pregnan\w*|foetus|fetus|womb)\b|\b(heartbeat|bump|pregnan\w*|foetus|fetus|womb)\b[^.?!]{0,40}\b(boy|girl)\b/;

/** Does a message ask (or hint at) the baby's sex? */
export const asksSex = (text: string) => {
  const t = low(text);
  return SEX.test(t) || SEX_NEAR.test(t);
};

// ---------- Services ----------

export type ServiceWord =
  | "nt"
  | "anomaly"
  | "growth"
  | "dating"
  | "follicle"
  | "pelvic"
  | "hpv_vaccine"
  | "pap"
  | "hpv"
  | "tdap"
  | "gtt"
  | "blood"
  | "scan"
  | "postnatal"
  | "laparoscopy"
  | "fertility"
  | "pcos"
  | "menopause"
  | "contraception"
  | "delivery"
  | "package"
  | "pregnant"
  | "visit"
  | "consult";

/** Service words, most specific first. */
const SERVICE: [ServiceWord, RegExp][] = [
  ["nt", /\bnt\b|nuchal|double marker/],
  ["anomaly", /anomal\w*|\blevel ?(2|ii)\b|\btiffa\b|anatomy scan|\b20 ?(week|wk)s? scan|target scan|एनॉमली/],
  ["growth", /\bgrowth\b|doppler|third trimester scan|well-?being scan/],
  ["dating", /\bdating\b|viability|early (pregnancy )?scan|first (pregnancy )?scan|confirm\w* (the )?(pregnancy|heartbeat)|heartbeat scan/],
  ["follicle", /follic\w*|ovulation (scan|study|tracking)|egg (growth|scan)/],
  ["pelvic", /pelvic|\btvs\b|transvaginal|fibroids?|\bcysts?\b|ovar(y|ies) scan|uterus scan/],
  ["hpv_vaccine", /hpv (vaccin\w*|jab|shot|injection|dose)|cervical cancer (vaccin\w*|jab|injection)/],
  ["pap", /\bpap\b|pap smear|cervical (screening|smear|check)|smear test/],
  ["hpv", /\bhpv\b/],
  ["tdap", /\btdap\b|whooping cough|tetanus|\btt (injection|shot|vaccine)\b|\btd (injection|vaccine)\b/],
  ["gtt", /\bgtt\b|\bogtt\b|glucose|sugar test/],
  ["blood", /blood tests?|blood work|bloodwork|antenatal profile|thyroid test|\btsh\b|ha?emoglobin|\bhb test\b|\bcbc\b/],
  ["scan", /\bscans?\b|ultrasound|sonograph\w*|\busg\b|\bsono\b|सोनोग्राफी|स्कैन|अल्ट्रासाउंड/],
  ["postnatal", /post-?natal|post ?partum|after (my |the )?(delivery|birth)|(six|6) ?weeks? (check|after)/],
  ["laparoscopy", /laparoscop\w*|keyhole/],
  ["fertility", /fertility|trying (for a baby|to conceive|for baby)|\bconceiv\w*|\bivf\b|\biui\b|infertil\w*|not getting pregnant|can'?t get pregnant/],
  ["pcos", /\bpcos\b|\bpcod\b|polycystic|irregular (periods?|cycles?|menses)|periods? (are |is )?(irregular|not regular)|heavy periods?|painful periods?|period (problems?|pain)|पीरियड/],
  ["menopause", /menopaus\w*|hot flush\w*|hot flash\w*|periods? (have )?stopped/],
  ["contraception", /contracepti\w*|copper ?t\b|\biud\b|\bcu-?t\b|family planning|birth control|morning after|emergency pill|i-?pill/],
  ["delivery", /\bdeliver(y|ies)\b|caesarean|c-?section|normal delivery|labou?r room|डिलीवरी|प्रसव/],
  ["package", /\bpackages?\b|पैकेज/],
  ["pregnant", /\bpregnan\w*|\bexpecting\b|positive (pregnancy )?test|test (is |came )?positive|missed (my )?period|late period|गर्भवती|प्रेग्नेंट|गर्भ/],
  ["visit", /antenatal|\banc\b|check ?-?up|routine (visit|check)|monthly (visit|check)|pregnancy (visit|check)|follow ?-?up|जाँच|जांच|चेकअप/],
  ["consult", /consult\w*|see (a |the )?doctor|meet (the )?doctor|\bopd\b|gyn(a|ae)?ec?\w*|appointment with (dr|doctor)/],
];

/** The service a message is about, or null. */
export function serviceWord(text: string): ServiceWord | null {
  const t = low(text);
  return SERVICE.find(([, re]) => re.test(t))?.[0] ?? null;
}

/** Scan words as the scan records name them. */
export const SCAN_WORD: Partial<Record<ServiceWord, string>> = { dating: "dating", nt: "nt", anomaly: "anomaly", growth: "growth", pelvic: "pelvic", follicle: "follicle" };

// ---------- Dates and weeks ----------

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const HI_MONTHS: [RegExp, number][] = [
  [/जनवरी/, 1],
  [/फ़रवरी|फरवरी/, 2],
  [/मार्च/, 3],
  [/अप्रैल|एप्रिल/, 4],
  [/मई/, 5],
  [/जून/, 6],
  [/जुलाई|जुलै/, 7],
  [/अगस्त|ऑगस्ट/, 8],
  [/सितंबर|सितम्बर|सप्टेंबर/, 9],
  [/अक्टूबर|अक्तूबर|ऑक्टोबर/, 10],
  [/नवंबर|नवम्बर|नोव्हेंबर/, 11],
  [/दिसंबर|दिसम्बर|डिसेंबर/, 12],
];

function makeDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2200) return null;
  const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const check = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== iso ? null : iso;
}

/** Without a year: the latest such date on or before today. */
function pastOf(m: number, d: number, today: string): string | null {
  const y = Number(today.slice(0, 4));
  const iso = makeDate(y, m, d);
  if (iso && iso <= today) return iso;
  return makeDate(y - 1, m, d);
}

/**
 * A date in the past, as people write the first day of their last period:
 * "8 July 2026", "July 8", "8/7/2026", "2026-07-08", "8 जुलाई", "6 weeks
 * ago". A date without a year is the latest one on or before today.
 */
export function pastDateIn(text: string, today: string): string | null {
  const t = low(text);
  let m = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/.exec(t);
  if (m) return makeDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/.exec(t);
  if (m) return makeDate(m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]), Number(m[2]), Number(m[1]));
  m = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?(?:\s+(\d{4}))?\b/.exec(t);
  if (m) {
    const mo = MONTHS.indexOf(m[2]!) + 1;
    return m[3] ? makeDate(Number(m[3]), mo, Number(m[1])) : pastOf(mo, Number(m[1]), today);
  }
  m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b,?(?:\s+(\d{4}))?/.exec(t);
  if (m) {
    const mo = MONTHS.indexOf(m[1]!) + 1;
    return m[3] ? makeDate(Number(m[3]), mo, Number(m[2])) : pastOf(mo, Number(m[2]), today);
  }
  for (const [re, mo] of HI_MONTHS) {
    const hm = new RegExp(`(\\d{1,2})\\s*(?:${re.source})(?:\\s*,?\\s*(\\d{4}))?`).exec(t);
    if (hm) return hm[2] ? makeDate(Number(hm[2]), mo, Number(hm[1])) : pastOf(mo, Number(hm[1]), today);
  }
  m = /\b(\d{1,2})[/.](\d{1,2})\b(?!\s*(am|pm))/.exec(t);
  if (m && !/\d[:.]\d{2}\s*(am|pm)/.test(m[0])) return pastOf(Number(m[2]), Number(m[1]), today);
  m = /\b(\d{1,2})\s+weeks?\s+ago\b/.exec(t);
  if (m) return addDays(today, -7 * Number(m[1]));
  m = /\b(\d{1,2})\s+days?\s+ago\b/.exec(t);
  if (m) return addDays(today, -Number(m[1]));
  return null;
}

/** "I'm 12 weeks pregnant", "12 weeks 3 days", "12+3", "3 months pregnant", "12 हफ़्ते": weeks and days, or null. */
export function weeksIn(text: string): { weeks: number; days: number; approx: boolean } | null {
  const t = low(text);
  let m = /\b(\d{1,2})\s*\+\s*(\d)\b/.exec(t);
  if (m && Number(m[1]) <= 42) return { weeks: Number(m[1]), days: Number(m[2]), approx: false };
  m = /\b(?:i'?m|i am|am|currently|now|at|she'?s|she is|about|around|nearly|almost)\s+(\d{1,2})\s*(?:weeks?|wks?)\b(?:\s*(?:and\s*)?(\d)\s*days?)?/.exec(t) ?? /\b(\d{1,2})\s*(?:weeks?|wks?)\s*(?:(?:and\s*)?(\d)\s*days?\s*)?(?:pregnant|along|gone|of pregnancy)\b/.exec(t);
  if (m && Number(m[1]) <= 42) return { weeks: Number(m[1]), days: m[2] ? Number(m[2]) : 0, approx: false };
  m = /(\d{1,2})\s*(?:हफ़्ते|हफ्ते|सप्ताह|आठवडे|आठवड्यांची)/.exec(t);
  if (m && Number(m[1]) <= 42) return { weeks: Number(m[1]), days: 0, approx: false };
  m = /\b(\d)\s*(?:months?|mahine|mahina)\s*(?:pregnant|along|gone|of pregnancy)?\b/.exec(t);
  if (m && /pregnan|along|gone|\bi'?m\b|\bi am\b|mahine|mahina/.test(t) && Number(m[1]) >= 1 && Number(m[1]) <= 9) return { weeks: Math.round(Number(m[1]) * 4.35), days: 0, approx: true };
  return null;
}

// ---------- WhatsApp: what a patient's message is about ----------

export type ObgynIntentKind = "book" | "move" | "cancel" | "confirm" | "choose" | "week" | "report" | "rx" | "info" | "price" | "clinical" | "thanks" | "other";

export interface ObgynIntent {
  intent: ObgynIntentKind;
  /** Danger signs: always answered first, with "call now". */
  danger: DangerKey[];
  /** Asks the baby's sex. */
  sex: boolean;
  service: ServiceWord | null;
  day: string | null;
  at: string | null;
  after: string | null;
  window: "morning" | "afternoon" | "evening" | null;
  choice: number | null;
  language: Lang;
  summary: string;
}

const has = (t: string, words: (string | RegExp)[]) => words.some((w) => (typeof w === "string" ? t.includes(w) : w.test(t)));

const WEEK = /\b(what|which|how many)\s+(week|weeks|month|months)\b|\bweeks? (am i|pregnant am i|along am i)\b|\bhow far (along|gone)\b|\bdue date\b|\bwhen (is|am) (my |i )?(baby )?(due)\b|\bwhen am i due\b|\bmy edd\b|\bedd\b|kitne (hafte|week|mahine)|kitna (hafta|week)|कितने (हफ़्ते|हफ्ते|महीने)|कौन सा (हफ़्ता|हफ्ता)|डिलीवरी (की तारीख|कब)|ड्यू डेट|कितवा आठवडा/;
const REPORT = /\b(reports?|results?)\b|रिपोर्ट|रिज़ल्ट|रिजल्ट/;
const RX = /\b(prescriptions?|medicines?|medications?|tablets?|dose|dosage|rx)\b|दवा|दवाई|पर्चा|औषध|गोळ्या/;
const CLINICAL = /\b(pain\w*|ache\w*|cramp\w*|swell\w*|swollen|itch\w*|discharge|nausea|vomit\w*|dizz\w*|giddy|bp|blood pressure|sugar|breathless\w*|cough|cold|rash|burning|uti|infection|constipat\w*|piles|acidity|heartburn)\b|दर्द|सूजन|उल्टी|चक्कर|खुजली/;
const INFO = /\b(timings?|hours|open|opening|close|closing|closed|sunday|holiday|address|where|location|map|parking|reach|directions?)\b|कब खुल|पता|कहाँ|कहां/;
const MONEY = /\b(price\w*|cost\w*|how much|fees?|charges?|rates?|kitna|kitne|package|insurance|cashless|emi|discount)\b|कितना|कितने|कीमत|फ़ीस|फीस|खर्च|ख़र्च|बीमा/;

export function readObgyn(text: string, today: string): ObgynIntent {
  const t = low(text);
  const language = detectLanguage(text);
  const danger = dangerSigns(t);
  const sex = asksSex(t);
  const day = findDay(t, today);
  const time = findTime(t);
  const service = serviceWord(t);
  const words = t.trim().split(" ").filter(Boolean);
  const base = { danger, sex, service, day, at: time.at, after: time.after, window: time.window, language, choice: null as number | null };

  if (danger.length) return { ...base, intent: "clinical", summary: `Danger signs: ${danger.map((d) => DANGER_LABEL[d].en).join(", ")}.` };
  if (sex) return { ...base, intent: "other", summary: "Asked about the baby's sex." };
  const choiceMatch = /^\s*(?:option\s*)?([1-3])\s*[.)]?\s*$/.exec(t) ?? /\b(first|1st|second|2nd|pehla|doosra|पहला|दूसरा)\b/.exec(t);
  if (choiceMatch && words.length <= 4) {
    const c = choiceMatch[1]!;
    const choice = /^\d$/.test(c) ? Number(c) : /first|1st|pehla|पहला/.test(c) ? 1 : 2;
    return { ...base, intent: "choose", choice, summary: `Picked option ${choice}.` };
  }
  if (WEEK.test(t) && !has(t, [/\bbook\w*\b/, /\bappointment\b/])) return { ...base, intent: "week", summary: "Asked which week she's in or her due date." };
  if (has(t, [/\bcancel\w*\b/, /can'?t (come|make)/, /cannot (come|make)/, /won'?t (come|be able)/, /not (be )?coming/, /nahi aa/, "रद्द", "नहीं आ"])) return { ...base, intent: "cancel", summary: "Wants to cancel." };
  if (has(t, [/re-?schedul\w*/, /\bmove\b/, /\bchange\b/, /\bshift\b/, /postpone/, /prepone/, /another (day|time|date)/, /other (day|time|date)/, /\binstead\b/, /\bbadal/, "बदल"])) {
    return { ...base, intent: "move", summary: `Wants to move an appointment${day ? "" : " (no day given)"}.` };
  }
  if (words.length <= 3 && has(t, [/\b(yes|yeah|yep|confirm\w*|ok|okay|sure|done|haan|ha|ji)\b/, "हाँ", "हां", "होय", "👍"])) {
    if (time.at) return { ...base, intent: "choose", summary: `Picked ${time.at}.` };
    return { ...base, intent: "confirm", summary: "Confirmed." };
  }
  if (has(t, [/\bconfirm\w*\b/])) return { ...base, intent: "confirm", summary: "Confirmed." };
  if (words.length <= 4 && time.at && !has(t, [/\bbook\b/, /appointment/])) return { ...base, intent: "choose", summary: `Picked ${time.at}.` };
  if (REPORT.test(t) && !has(t, [/\bbook\w*\b/])) return { ...base, intent: "report", summary: "Asked about a report." };
  if (RX.test(t) && !has(t, [/\bbook\w*\b/])) return { ...base, intent: "rx", summary: "Asked about her prescription or medicines." };
  if (CLINICAL.test(t)) return { ...base, intent: "clinical", summary: "A health question for a doctor." };
  const bookish = has(t, [/\bbook\w*\b/, /appoint\w*/, /\bslots?\b/, /\bavailab\w*/, /\bvisit\b/, /come (in|over|by)/, /can i come/, /when can/, /\bfree\b/, "अपॉइंटमेंट", "बुक", "वेळ"]);
  if (bookish || (service && service !== "delivery" && service !== "package" && (day || time.at || time.after || time.window))) return { ...base, intent: "book", summary: `Wants to book${service ? ` (${service})` : ""}.` };
  if (MONEY.test(t)) return { ...base, intent: "price", summary: "Asked about a price." };
  if (INFO.test(t)) return { ...base, intent: "info", summary: "Asked about timings or the address." };
  if (has(t, [/\bthank\w*\b/, /\bthx\b/, /\bdhanyavad\b/, /\bshukriya\b/, "धन्यवाद", "शुक्रिया"])) return { ...base, intent: "thanks", summary: "Said thanks." };
  if (service && service !== "delivery" && service !== "package") return { ...base, intent: "book", summary: `Mentioned ${service}.` };
  return { ...base, intent: "other", summary: "Not clear what she needs." };
}

// ---------- The website: what a visitor is after ----------

export type SiteTopic = "urgent" | "pcpndt" | "hindi" | "due" | "weeks" | "insurance" | "packages" | "explain" | "price" | "more" | "book" | "doctor" | "hours" | "other";

export interface SiteRead {
  topic: SiteTopic;
  service: ServiceWord | null;
  danger: DangerKey[];
  /** A past date: the first day of her last period. */
  lmp: string | null;
  weeks: { weeks: number; days: number; approx: boolean } | null;
  /** Mentions a day or a time. */
  when: boolean;
  lang: "en" | "hi";
  /** "Explain in Hindi". */
  inHindi: boolean;
}

const DUE = /\b(due date|due on|when (is|will) (my |the )?baby (be )?(due|born|come)|when am i due|how many weeks|what week|which week|how far (along|gone)|edd|last period|lmp|first day of (my |the )?(last )?period|my period started|period (was|started|came) on)\b|डिलीवरी (की तारीख|कब)|कितने (हफ़्ते|हफ्ते)|ड्यू डेट|आख़िरी पीरियड|आखिरी पीरियड|पिछला पीरियड|पिछले पीरियड/;
const NEXT = /\b(what'?s next|what is next|what comes next|what next|next steps?|what do i (do|need) next|what should i (do|book) next)\b|आगे क्या/;
const EXPLAIN = /^ (what|whats|what's|how|why|is|are|does|explain|tell me)\b|\b(what (is|are|does|happens)|how (does|do|long|is|are)|explain|tell me about|meaning of|is it (painful|safe|necessary|needed)|does it hurt|will it hurt|why (do|is|should))\b|क्या (है|होता|होती)|कैसे (होता|होती)|समझा|बताइए|बताएँ/;
const SITE_MONEY = /\b(price\w*|cost\w*|how much|fees?|charges?|rates?|kitna|expensive|cheap\w*|afford\w*|quote|estimate|budget|rupees)\b|कितना|कितने|कीमत|ख़र्च|खर्च|फ़ीस|फीस|पैसे/;
const INSURANCE = /\b(insurance|insurer|insured|cashless|mediclaim|tpa|claims?)\b|बीमा|इंश्योरेंस|कैशलेस/;
const PACKAGE_WORDS = /\b(deliver(y|ies)|caesarean|c-?section|packages?|maternity|private room|ward bed|labou?r room charges?)\b|डिलीवरी|प्रसव|पैकेज/;
const BOOK = /\b(book\w*|appoint\w*|slots?|availab\w*|free (time|slot)s?|come in|come by|schedule|reserve|earliest|next free|soonest)\b|अपॉइंटमेंट|अपोइंटमेंट|बुक|समय (चाहिए|मिलेगा)/;
const MORE = /\b(more|other|another|different|later) (free )?(times?|slots?|days?|dates?)\b|\bshow me more\b|\bany other (time|day)\b/;
const WHICH = /\bwhich (doctor|visit|specialist)\b|\bwho (should|do|can) i see\b|\bwhat (doctor|visit|kind of doctor) do i need\b|\bneed to see\b|कौन सा डॉक्टर|किस डॉक्टर/;
const HOURS = /\b(timings?|hours|open\w*|clos(e|ed|ing)|when are you|sundays?|holidays?|address|where|locat\w*|directions?|maps?|parking|park|reach|how (do|can) i get|landmark|24 hours|night)\b|कब खुल|कब बंद|खुला|पता|कहाँ|कहां/;
const HINDI = /\bin hindi\b|\bhindi (me|mein|please)\b|हिंदी में|हिन्दी में|हिंदी|हिन्दी/;
const DOCTOR_TOPICS: ServiceWord[] = ["pcos", "fertility", "menopause", "contraception", "pregnant", "laparoscopy"];
const EXPLAINABLE: ServiceWord[] = ["nt", "anomaly", "growth", "dating", "follicle", "pelvic", "pap", "hpv", "hpv_vaccine", "tdap", "gtt", "blood", "postnatal", "laparoscopy", "visit", "package", "delivery"];

/** What a website visitor is after. `ctxTopic` is what the last answer was about. */
export function readSite(text: string, today: string, ctxTopic?: string): SiteRead {
  const t = low(text);
  const lang: "en" | "hi" = detectLanguage(text) === "hi" ? "hi" : "en";
  const danger = dangerSigns(t);
  const service = serviceWord(t);
  const lmp = pastDateIn(t, today);
  const weeks = weeksIn(t);
  const time = findTime(t);
  const when = !!(findDay(t, today) || time.at || time.after || time.window);
  const inHindi = /explain (it |this )?in hindi|हिंदी में समझा|हिंदी में बताइए|हिंदी में बताएँ/.test(t);
  const base = { service, danger, lmp, weeks, when, lang, inHindi };
  const out = (topic: SiteTopic): SiteRead => ({ ...base, topic });
  if (danger.length) return out("urgent");
  if (asksSex(t)) return out("pcpndt");
  if (inHindi) return out(EXPLAINABLE.includes(service as ServiceWord) || ctxTopic === "explain" ? "explain" : "hindi");
  if (HINDI.test(t) && t.trim().split(" ").length <= 5 && !service) return out("hindi");
  // A date with a period word, after the due-date question, or on its own (the site's main tool) is her last period.
  if (lmp && (DUE.test(t) || /period|पीरियड|lmp/.test(t) || ctxTopic === "due" || t.trim().split(" ").length <= 4)) return out("due");
  if (weeks && !BOOK.test(t)) return out("weeks");
  if (DUE.test(t) && !BOOK.test(t)) return out("due");
  if (NEXT.test(t) && (ctxTopic === "due" || ctxTopic === "weeks")) return out("weeks");
  if (INSURANCE.test(t)) return out("insurance");
  if (PACKAGE_WORDS.test(t) && (SITE_MONEY.test(t) || /\bpackages?\b|पैकेज/.test(t))) return out("packages");
  if (service && EXPLAINABLE.includes(service) && EXPLAIN.test(t) && !BOOK.test(t) && !SITE_MONEY.test(t)) return out("explain");
  if (SITE_MONEY.test(t)) return out(service === "delivery" ? "packages" : "price");
  if (MORE.test(t)) return out("more");
  if (BOOK.test(t) || (service && when)) return out("book");
  if (WHICH.test(t) || (service && DOCTOR_TOPICS.includes(service))) return out("doctor");
  if (HOURS.test(t)) return out("hours");
  if (service && EXPLAINABLE.includes(service)) return out("explain");
  if (lmp && ctxTopic === "weeks") return out("due");
  return out("other");
}
