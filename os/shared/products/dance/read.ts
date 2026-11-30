// Reading what students, parents and website visitors write to a dance
// studio, without a model: who a class is for (ages, a child or an adult),
// the style, which days and times suit, absences ("Aarav can't come
// today"), fees, timings and holidays, choreography enquiries (people,
// songs, sessions, the date and place) and studio hire. Like
// shared/understand.ts, the rules handle the clear cases; the Worker hands
// anything unclear to a person. With AI on, a model answers in this shape
// first (worker/products/dance/ai.ts) and these rules are the fallback.

import { detectLanguage, findDay, findTime } from "../../understand.ts";
import type { Weekday } from "../../dates.ts";

export type DanceIntent = "find" | "trial" | "absent" | "makeup" | "fees" | "timings" | "holidays" | "sangeet" | "hire" | "show" | "wear" | "thanks" | "other";

export const DANCE_INTENTS: DanceIntent[] = ["find", "trial", "absent", "makeup", "fees", "timings", "holidays", "sangeet", "hire", "show", "wear", "thanks", "other"];

export interface DanceRead {
  intent: DanceIntent;
  lang: "en" | "hi";
  /** Ages mentioned for the dancers ("my 7-year-old", "7 and 11"). */
  ages: number[];
  /** The class is for an adult ("for me", "adults", "I'm 32"). */
  adult: boolean;
  /** It's for a child ("my daughter", "kids"). */
  child: boolean;
  /** A style id from the studio's styles, or null. */
  style: string | null;
  styles: string[];
  days: "weekdays" | "weekends" | null;
  weekdays: Weekday[];
  /** A date they named ("today", "Monday", "19 Dec"), YYYY-MM-DD. */
  day: string | null;
  today: boolean;
  /** The earliest time that suits: "after school" is 16:00. */
  after: string | null;
  window: "morning" | "afternoon" | "evening" | null;
  /** "1", "2", "the first one". */
  choice: number | null;
  /** "Yes", "ok", "haan". */
  yes: boolean;
  /** Choreography: how many dancers, songs and sessions, and when. */
  people: number | null;
  songs: number | null;
  sessions: number | null;
  weeks: number | null;
  kind: "sangeet" | "first_dance" | "wedding" | null;
  location: "home" | "studio" | "venue" | null;
  /** A place they named ("Khar", "Sea Princess, Juhu"). */
  place: string | null;
  /** Names they gave: theirs, the child's, and every capitalised name in order. */
  names: { parent: string | null; child: string | null; all: string[] };
  /** How many children they mention ("two kids", "both"): 0 when not said. */
  children: number;
  /** Why someone can't come: "unwell", "exams", "travelling", "a family function". */
  reason: string | null;
  summary: string;
}

export interface StyleWord {
  id: string;
  label: string;
}

const low = (text: string) => ` ${text.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").trim()} `;
const has = (t: string, re: RegExp) => re.test(t);

/** Built-in ways of naming the usual styles; any other style is matched by its label. */
const ALIASES: Record<string, RegExp> = {
  bollywood: /\bbollywood\b|\bfilmi\b|\bfilm dance\b|बॉलीवुड|बालीवुड/,
  bharatanatyam: /\bbharat ?a?natyam\b|\bbharata ?natyam\b|\bbharatnatyam\b|भरतनाट्यम/,
  kathak: /\bkathak\b|कथक/,
  hip_hop: /\bhip[ -]?hop\b|\bstreet dance\b|\bbreak ?danc\w*|हिप ?-?हॉप|हिपहॉप/,
  contemporary: /\bcontemporary\b|\blyrical\b|कंटेम्पररी|कंटेंपररी/,
  salsa: /\bsalsa\b|\bbachata\b|\bcouples? dance\b|सालसा/,
  dance_fitness: /\bdance fitness\b|\bfitness\b|\bzumba\b|\bworkout\b|\baerobics?\b|फ़िटनेस|फिटनेस|ज़ुम्बा|जुम्बा/,
};

/** Every style a message names, as ids from the studio's list. */
export function stylesIn(text: string, styles: StyleWord[]): string[] {
  const t = low(text);
  const out: string[] = [];
  for (const s of styles) {
    const alias = ALIASES[s.id];
    const label = new RegExp(`\\b${s.label.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[ -]/g, "[ -]?")}\\b`);
    if ((alias && alias.test(t)) || label.test(t)) out.push(s.id);
  }
  // "Dance fitness" also says "dance"; "fitness" on its own is still fitness.
  return out;
}

const NUM_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, twenty: 20, dono: 2 };
const numOf = (s: string) => (/^\d+$/.test(s) ? Number(s) : (NUM_WORDS[s] ?? NaN));
const NUM = "(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen)";

/** Ages of the dancers: "7-year-old", "7 yrs", "aged 9", "7 and 11", "7 साल". */
export function agesIn(text: string): number[] {
  const t = low(text);
  const out: number[] = [];
  const push = (n: number) => {
    if (Number.isInteger(n) && n >= 2 && n <= 90 && !out.includes(n)) out.push(n);
  };
  for (const m of t.matchAll(new RegExp(`\\b${NUM}(?:\\s*(?:and|&|,)\\s*${NUM})?[ -]?(?:years?|yrs?|yr)[ -]?(?:old|olds)?\\b`, "g"))) {
    push(numOf(m[1]!));
    if (m[2]) push(numOf(m[2]));
  }
  for (const m of t.matchAll(new RegExp(`\\baged? ${NUM}\\b`, "g"))) push(numOf(m[1]!));
  for (const m of t.matchAll(/\b(\d{1,2})\s*yo\b/g)) push(Number(m[1]));
  for (const m of t.matchAll(/(\d{1,2})\s*(?:साल|वर्ष)/g)) push(Number(m[1]));
  // "my two kids, 7 and 11"
  const pair = /\b(?:kids|children|sons|daughters|boys|girls|them|both)\b[^.?!\d]{0,20}\b(\d{1,2})\s*(?:and|&|,)\s*(\d{1,2})\b(?!\s*(?:am|pm|:))/.exec(t);
  if (pair) {
    push(Number(pair[1]));
    push(Number(pair[2]));
  }
  // "I'm 32", "I am 45"
  const self = /\b(?:i am|i'm|im)\s+(\d{2})\b(?!\s*(?:kg|cm|minutes?|mins?))/.exec(t);
  if (self) push(Number(self[1]));
  return out;
}

const WEEK_WORDS: [Weekday, RegExp][] = [
  ["mon", /\bmon(day)?s?\b|सोमवार/],
  ["tue", /\btue(s|sday)?s?\b|मंगलवार/],
  ["wed", /\bwed(nesday)?s?\b|बुधवार/],
  ["thu", /\bthu(r|rs|rsday)?s?\b|गुरुवार/],
  ["fri", /\bfri(day)?s?\b|शुक्रवार/],
  ["sat", /\bsat(urday)?s?\b|शनिवार/],
  ["sun", /\bsun(day)?s?\b|रविवार/],
];

export const weekdaysIn = (text: string): Weekday[] => {
  const t = low(text);
  return WEEK_WORDS.filter(([, re]) => re.test(t)).map(([d]) => d);
};

const NOT_NAMES =
  /^(looking|planning|from|and|or|here|we|i|me|us|you|your|writing|interested|getting|contacting|reaching|a|an|the|to|in|for|with|having|calling|messaging|enquiring|inquiring|hoping|trying|very|so|really|sorry|not|unwell|sick|fine|ok|okay|good|free|busy|available|coming|going|asking|new|her|his|my|our|also|just|still|back|sure|glad|happy|keen|unable|able|down|out|home|late|on|at|is|am|are|was|be|been|she|he|they|it|this|that|there|both|mother|father|mom|mum|mummy|papa|dad|parent|guardian|daughter|son|baby|one|two|three|name|names|named|called|call|bollywood|kathak|salsa|bharatanatyam|contemporary|hip|hop|fitness|zumba|dance|dancing|class|classes|batch|trial|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|please|thanks|thank|hi|hello|hey|namaste|dear|yes|no|haan|ji|sir|madam|maam|kids|kid|child|children|age|years|year|old|book|booked|booking|lovely|great|perfect|monday's|first|second|option|weekday|weekend|weekdays|weekends|evening|morning|after|school|office|both|any|all)$/i;
const cap = (w: string) => w[0]!.toUpperCase() + w.slice(1).toLowerCase();
const nameOk = (s: string | undefined): string | null => (s && /^[a-z]{2,20}$/i.test(s) && !NOT_NAMES.test(s) ? cap(s) : null);

/** Names in a message: "I'm Neha", "she's Diya", and every capitalised name in order. */
export function namesIn(text: string): DanceRead["names"] {
  const parentM = /\b(?:i am|i'm|im|this is|my name is|myself)\s+([a-z]+)(?:\s+([a-z]+))?/i.exec(text);
  let parent = parentM ? nameOk(parentM[1]) : null;
  if (parent && parentM![2] && /^[A-Z]/.test(parentM![2]) && nameOk(parentM![2])) parent = `${parent} ${cap(parentM![2])}`;
  const childM = /\b(?:she'?s|he'?s|she is|he is|daughter|son)\s+([A-Z][a-z]+)/.exec(text) ?? /\b(?:her name is|his name is|child'?s name is|kid'?s name is|named|called)\s+([a-z]+)/i.exec(text);
  const child = childM ? nameOk(childM[1]) : null;
  const all = [...new Set([...text.matchAll(/\b([A-Z][a-z]{1,20})\b/g)].map((m) => nameOk(m[1])).filter((x): x is string => !!x))];
  return { parent, child: child && child !== parent ? child : null, all };
}

/** Names typed plainly when they were asked for: "Neha, Diya", "neha and diya", "I'm Neha, she's Diya". */
export function listNames(text: string): string[] {
  return text
    .split(/,|&|\+|\band\b|\n|\/|;/i)
    .map((s) =>
      s
        .trim()
        .split(/\s+/)
        .filter((w) => /^[a-z]{2,20}$/i.test(w) && !NOT_NAMES.test(w))
        .slice(0, 2)
        .map(cap)
        .join(" "),
    )
    .filter(Boolean)
    .slice(0, 4);
}

const ABSENT = /\b(can'?t|cannot|won'?t|will not|wont|unable to|not able to|isn'?t|is not|not)\s+(come|make it|attend|be (able to )?(come|attend|there|joining)|coming|join)\b|\b(absent|skip(ping)?|will miss|is missing|going to miss|off today|leave today|on leave)\b|\bnot (feeling )?well\b|\bunwell\b|\bsick\b|\bfever\b|\bdown with\b|नहीं आ|नहीं आएगा|नहीं आएगी|नहीं आ पाएगा|नहीं आ पाएगी|छुट्टी चाहिए|बुखार|बीमार/;
const WHAT_IF = /\bwhat if\b|\bif (he|she|they|i|we|you|my \w+) (miss|can'?t come|skip)|\bwhat happens (if|when)\b|\bin case\b/;
const MAKEUP = /\bmake[- ]?ups?\b|\bmissed (a |the |his |her |their |my )?class(es)?\b|\bcompensat\w*|\breplacement class\b|\bextra class\b|\bmiss (a|any) class\b|मेक-?अप/;
const MONEY = /\b(fees?|cost\w*|price\w*|pricing|how much|charges?|pay|paid|paying|payment|owe|owing|due|balance|outstanding|upi|invoice|bill|kitna|kitne|rates?|discount|sibling|registration|admission fee)\b|फ़ीस|फीस|कितना|कितने|पैसे|भुगतान/;
const TIMINGS = /\b(timings?|times?|when|what time|schedule|timetable|time ?table|which days?|this week|next class|class (is|on)|batch(es)? (on|at)|open|hours|opening)\b|समय|टाइम|कब|टाइमटेबल/;
const HOLIDAYS = /\b(holidays?|closed|diwali|christmas|new year|vacation|break|off on|open on|festival|holi|ganpati|ganesh)\b|छुट्टी|छुट्टियाँ|छुट्टियां|बंद/;
const SANGEET = /\b(sangeet|sangit|first dance|couples? (first )?dance|wedding (dance|choreograph\w*|performance|routine)|choreograph\w*|bride|groom|mehendi (dance|performance)|haldi (dance|performance)|reception (dance|performance)|ladies sangeet)\b|संगीत|शादी/;
const FIRST_DANCE = /\bfirst dance\b|\bcouples? (first )?dance\b|\bbride and groom\b|\bour (wedding )?dance\b/;
const HIRE = /\b(hire|hiring|rent|renting|rental|on rent|book (the |your )?(studio|hall|room|space)|studio (space|for)|space for (a |an |our )?(rehearsal|shoot|workshop|class|practice)|per hour|hourly|photo ?shoot|video shoot|workshop space|rehearsal space)\b|किराए|किराया/;
const SHOW = /\b(annual (show|day|function)|the show|\brang\b|recital|stage show|costume\w*|rehears\w*|competition\w*)\b|कॉस्ट्यूम|रिहर्सल/;
const WEAR = /\b(wear|bring|dress|clothes|shoes|uniform|outfit|carry)\b|पहन|कपड़े|कपडे/;
const THANKS = /\b(thank\w*|thx|ty|dhanyavad|shukriya)\b|धन्यवाद|शुक्रिया/;
const TRIAL = /\b(free )?trials?\b|\bdemo class\b|\btry (a |the |it |out |one )?class\b|\btry (it|out)\b|\bfirst class\b|ट्रायल|डेमो/;
const FIND = /\b(class(es)?|batch(es)?|learn|lessons?|join|admission|enrol\w*|enroll\w*|sign up|start dancing|courses?)\b|क्लास|सीख|बैच/;
/** Asking to join (not just when a class is). */
const JOIN = /\b(learn|join|admission|enrol\w*|enroll\w*|sign up|start|courses?|for my|for a|for an|for me|looking for|do you have|is there|any (class|batch))\b|सीख|के लिए/;
const CHILD = /\b(daughter|son|kids?|child(ren)?|boy|girl|little one|toddler|grandson|granddaughter|nephew|niece|my (\d{1,2})[ -]?(year|yr))\b|बेटी|बेटा|बच्चे|बच्चा|बच्ची/;
const ADULT = /\b(adults?|myself|for me|i want to (learn|join|try)|i'?d like to (learn|join|try)|grown[- ]?ups?|working professionals?|ladies batch|for us|me and my (husband|wife|partner|fianc\w*)|my (husband|wife|partner) and i)\b/;

export function readDance(text: string, today: string, styles: StyleWord[]): DanceRead {
  const t = low(text);
  const lang: "en" | "hi" = detectLanguage(text) === "hi" ? "hi" : "en";
  const ages = agesIn(text);
  const st = stylesIn(text, styles);
  const time = findTime(t);
  const weekdays = weekdaysIn(text);
  const day = findDay(t, today);
  const words = t.trim().split(" ").filter(Boolean);
  const childWords = has(t, CHILD);
  const adult = has(t, ADULT) || (ages.length > 0 && ages.every((a) => a >= 18));
  const days: DanceRead["days"] = /\bweekends?\b|सप्ताहांत|वीकेंड/.test(t) ? "weekends" : /\bweekdays?\b|\bafter school\b|\bweek ?days\b|स्कूल के बाद/.test(t) ? "weekdays" : weekdays.length && weekdays.every((d) => d === "sat" || d === "sun") ? "weekends" : null;
  let after = time.after;
  if (!after && /\bafter school\b|स्कूल के बाद/.test(t)) after = "16:00";
  if (!after && /\bafter (office|work)\b/.test(t)) after = "18:30";
  const choiceM = /^\s*(?:option\s*|no\.?\s*)?([1-4])\s*(?:[.),:-]|$|\s)/.exec(t) ?? /\b(first|1st|second|2nd|third|3rd|pehla|pehli|doosra|doosri)\b(?: one| option| day| class)?/.exec(t);
  const choice = choiceM ? (/^\d$/.test(choiceM[1]!) ? Number(choiceM[1]) : /first|1st|pehl/.test(choiceM[1]!) ? 1 : /third|3rd/.test(choiceM[1]!) ? 3 : 2) : null;
  const yes = words.length <= 6 && /\b(yes|yeah|yep|yup|ok|okay|sure|done|please|haan|ha|ji|confirm\w*|book it|go ahead|perfect|great)\b|हाँ|हां|ठीक|👍/.test(t);
  const peopleM = /\b(\d{1,3})\s*(?:people|persons?|dancers?|of us|members|family members|ladies|girls|boys|friends|cousins|couples?)\b|\bwe are (\d{1,3})\b|\bgroup of (\d{1,3})\b|(\d{1,3})\s*लोग/.exec(t);
  const people = peopleM ? Number(peopleM[1] ?? peopleM[2] ?? peopleM[3] ?? peopleM[4]) : null;
  const songsM = new RegExp(`\\b${NUM}\\s*(?:songs?|tracks?|numbers|dances)\\b|(\\d{1,2})\\s*गाने`).exec(t);
  const songs = songsM ? numOf(songsM[1] ?? songsM[2]!) : null;
  const sessionsM = new RegExp(`\\b${NUM}\\s*(?:sessions?|practices?|practice sessions?|rehearsals?)\\b`).exec(t);
  const sessions = sessionsM ? numOf(sessionsM[1]!) : null;
  const weeksM = new RegExp(`\\b(?:in|within|about|around)\\s+${NUM}\\s+weeks?\\b|\\b${NUM}\\s+weeks?\\s+(?:away|from now|left|to go)\\b`).exec(t);
  const weeks = weeksM ? numOf(weeksM[1] ?? weeksM[2]!) : null;
  const location: DanceRead["location"] = /\b(at (our|my|their) (home|place|house|flat|building|society)|at home|home sessions?|come (home|to us|to our)|our place|my place)\b|घर पर|घर में/.test(t) ? "home" : /\b(at|in) (the |your )?studio\b/.test(t) ? "studio" : /\bat the venue\b/.test(t) ? "venue" : null;
  const placeM = /\b(?:in|at)\s+((?:[A-Z][\w'&-]+)(?:,?\s+[A-Z][\w'&-]+){0,3})/.exec(text);
  const MONTHS_OR_DAYS = /^(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|I|The|Our|My|Your|Laya)\b/;
  const place = placeM && !MONTHS_OR_DAYS.test(placeM[1]!) ? placeM[1]!.replace(/[,.]+$/, "") : null;
  const kidsM = new RegExp(`\\b${NUM}\\s+(?:kids|children|daughters|sons|boys|girls)\\b`).exec(t);
  const children = kidsM ? numOf(kidsM[1]!) : /\b(both|brother|sister|siblings?|twins)\b|दोनों/.test(t) ? 2 : ages.filter((a) => a < 18).length;
  const reason = /\b(fever|sick|unwell|ill|cold|cough|not well|not feeling well|hospital|doctor)\b|बुखार|बीमार|तबीयत/.test(t) ? "unwell" : /\b(exams?|tests?|tuition)\b|परीक्षा|एग्ज़ाम/.test(t) ? "exams" : /\b(travel\w*|out of town|trip|holiday|vacation|going to|flight)\b/.test(t) ? "travelling" : /\b(wedding|function|puja|pooja|family event)\b/.test(t) ? "a family function" : null;
  const kind: DanceRead["kind"] = has(t, SANGEET) ? (has(t, FIRST_DANCE) ? "first_dance" : /\bsangeet|sangit|संगीत/.test(t) ? "sangeet" : "wedding") : null;

  const base = { lang, ages, adult, child: childWords || ages.some((a) => a < 18), style: st[0] ?? null, styles: st, days, weekdays, day, today: /\b(today|tonight|aaj)\b|आज/.test(t), after, window: time.window, choice, yes, people, songs, sessions, weeks, kind, location, place, names: namesIn(text), children, reason };
  const out = (intent: DanceIntent, summary: string): DanceRead => ({ ...base, intent, summary });

  if (kind) return out("sangeet", `${kind === "first_dance" ? "A couple's first dance" : kind === "sangeet" ? "Sangeet choreography" : "Wedding choreography"}${people ? ` for ${people}` : ""}.`);
  if (has(t, HIRE)) return out("hire", "Wants to hire the studio.");
  if (has(t, ABSENT) && !has(t, WHAT_IF)) return out("absent", `Can't come${reason ? ` (${reason})` : ""}.`);
  if (has(t, MAKEUP) || (has(t, WHAT_IF) && /\bmiss\w*\b|\bcan'?t come\b/.test(t))) return out("makeup", "Asks about making up a class.");
  if (has(t, HOLIDAYS) && !st.length) return out("holidays", "Asks about holidays or when the studio is open.");
  if (has(t, SHOW)) return out("show", "Asks about the show.");
  if (has(t, WEAR) && !has(t, MONEY)) return out("wear", "Asks what to wear or bring.");
  if (has(t, MONEY)) return out("fees", "Asks about fees.");
  if (has(t, TRIAL)) return out("trial", `Wants a free trial${st.length ? ` of ${st.join(", ")}` : ""}.`);
  const asksTime = has(t, TIMINGS) && !ages.length && !has(t, JOIN);
  if (asksTime) return out("timings", "Asks about class timings.");
  if (st.length || ages.length || has(t, FIND) || days || (childWords && /\b(teach|dance|dancing)\b|डांस/.test(t)) || (adult && /\b(dance|dancing)\b/.test(t))) return out("find", "Looking for a class.");
  if (has(t, THANKS) && words.length <= 8) return out("thanks", "Said thanks.");
  return out("other", "Not clear what they need.");
}
