// Reading messages and documents without a model: the rules every AI task
// falls back to, and what runs while AI is switched off. They handle the
// common, clear cases; anything unclear goes to a person. When AI is on, the
// model's answer is checked against the same shapes (worker/ai.ts).

import { addDays, formatDate, weekdayOf } from "./dates.ts";

export type Lang = "en" | "hi" | "kn" | "ta" | "te" | "ml" | "mr" | "gu" | "bn";

/** The script a message is written in decides the reply language. */
export function detectLanguage(text: string): Lang {
  if (/[\u0C80-\u0CFF]/.test(text)) return "kn";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u0C00-\u0C7F]/.test(text)) return "te";
  if (/[\u0D00-\u0D7F]/.test(text)) return "ml";
  if (/[\u0A80-\u0AFF]/.test(text)) return "gu";
  if (/[\u0980-\u09FF]/.test(text)) return "bn";
  return "en";
}

const has = (t: string, words: (string | RegExp)[]) => words.some((w) => (typeof w === "string" ? t.includes(w) : w.test(t)));

const WEEKDAY_WORDS: [number, (string | RegExp)[]][] = [
  [0, [/\bsun(day)?\b/, "ravivar", "रविवार", "ಭಾನುವಾರ"]],
  [1, [/\bmon(day)?\b/, "somvar", "सोमवार", "ಸೋಮವಾರ"]],
  [2, [/\btue(s|sday)?\b/, "mangalvar", "मंगलवार", "ಮಂಗಳವಾರ"]],
  [3, [/\bwed(nesday)?\b/, "budhvar", "बुधवार", "ಬುಧವಾರ"]],
  [4, [/\bthu(r|rs|rsday)?\b/, "guruvar", "गुरुवार", "ಗುರುವಾರ"]],
  [5, [/\bfri(day)?\b/, "shukravar", "शुक्रवार", "ಶುಕ್ರವಾರ"]],
  [6, [/\bsat(urday)?\b/, "shanivar", "शनिवार", "ಶನಿವಾರ"]],
];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** The last day a message points at, relative to today. */
export function findDay(text: string, today: string): string | null {
  const t = text.toLowerCase();
  const hits: [number, string][] = [];
  const push = (re: RegExp, day: string) => {
    const m = re.exec(t);
    if (m) hits.push([m.index, day]);
  };
  push(/\b(today|tonight|aaj)\b|आज|ಇಂದು/, today);
  push(/\b(day after tomorrow|parso)\b|परसों|ನಾಡಿದ್ದು/, addDays(today, 2));
  push(/\b(tomorrow|tmrw|tmw|kal|naale)\b|कल|ನಾಳೆ/, addDays(today, 1));
  for (const [wd, words] of WEEKDAY_WORDS) {
    for (const w of words) {
      const re = typeof w === "string" ? new RegExp(w) : w;
      const m = re.exec(t);
      if (m) {
        // "Thursday" (or "next Thursday") means the coming one; on a Thursday, next week's.
        let ahead = (wd - weekdayOf(today) + 7) % 7;
        if (ahead === 0) ahead = 7;
        hits.push([m.index, addDays(today, ahead)]);
      }
    }
  }
  // "28th", "28 Nov", "Nov 28", "28/11", "28-11-2026"
  const year = Number(today.slice(0, 4));
  const dm = /\b(\d{1,2})(?:st|nd|rd|th)?[\s/.-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:[\s,/-]*(\d{4}))?/.exec(t);
  const md = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?/.exec(t);
  const num = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/.exec(t);
  const make = (d: number, m: number, y?: number) => {
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    let yy = y ?? year;
    let iso = `${yy}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (!y && iso < today) {
      yy += 1;
      iso = `${yy}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    const check = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== iso ? null : iso;
  };
  if (dm) {
    const d = make(Number(dm[1]), MONTHS.indexOf(dm[2]!) + 1, dm[3] ? Number(dm[3]) : undefined);
    if (d) hits.push([dm.index, d]);
  } else if (md) {
    const d = make(Number(md[2]), MONTHS.indexOf(md[1]!) + 1, md[3] ? Number(md[3]) : undefined);
    if (d) hits.push([md.index, d]);
  } else if (num && !/\d{1,2}[:.]\d{2}\s*(am|pm)?/.test(num[0])) {
    const y = num[3] ? Number(num[3].length === 2 ? `20${num[3]}` : num[3]) : undefined;
    const d = make(Number(num[1]), Number(num[2]), y);
    if (d) hits.push([num.index, d]);
  } else {
    const nth = /\b(\d{1,2})(st|nd|rd|th)\b/.exec(t);
    if (nth) {
      const d = Number(nth[1]);
      let m = Number(today.slice(5, 7));
      let iso = make(d, m);
      if (iso && iso < today) {
        m = m === 12 ? 1 : m + 1;
        iso = make(d, m, m === 1 ? year + 1 : year);
      }
      if (iso) hits.push([nth.index, iso]);
    }
  }
  if (!hits.length) return null;
  hits.sort((a, b) => a[0] - b[0]);
  return hits[hits.length - 1]![1];
}

/** A time of day: "after 6" → after 18:00; "6:30" → 18:30; "11 am" → 11:00. */
export function findTime(text: string): { at: string | null; after: string | null; window: "morning" | "afternoon" | "evening" | null } {
  const t = text.toLowerCase();
  let window: "morning" | "afternoon" | "evening" | null = null;
  if (/\bmorning\b|subah|सुबह|ಬೆಳಿಗ್ಗೆ/.test(t)) window = "morning";
  else if (/\bafternoon\b|\blunch\b|dopahar|दोपहर|ಮಧ್ಯಾಹ್ನ/.test(t)) window = "afternoon";
  else if (/\bevening\b|\bnight\b|shaam|शाम|ಸಂಜೆ/.test(t)) window = "evening";
  const toHhmm = (h: number, m: number, ap: string | undefined) => {
    let hh = h;
    if (ap === "pm" && hh < 12) hh += 12;
    if (ap === "am" && hh === 12) hh = 0;
    // A clinic or venue time without am/pm: 1 to 8 means the afternoon or evening.
    if (!ap && hh >= 1 && hh <= 8) hh += 12;
    return hh < 24 && m < 60 ? `${String(hh).padStart(2, "0")}:${String(m).padStart(2, "0")}` : null;
  };
  const after = /\b(?:after|post|from|baad)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/.exec(t);
  if (after) return { at: null, after: toHhmm(Number(after[1]), Number(after[2] ?? 0), after[3]), window };
  const at = /\b(\d{1,2})[:.](\d{2})\s*(am|pm)?\b|\b(\d{1,2})\s*(am|pm)\b|\bat\s+(\d{1,2})\b/.exec(t);
  if (at) {
    if (at[1]) return { at: toHhmm(Number(at[1]), Number(at[2]), at[3]), after: null, window };
    if (at[4]) return { at: toHhmm(Number(at[4]), 0, at[5]), after: null, window };
    if (at[6]) return { at: toHhmm(Number(at[6]), 0, undefined), after: null, window };
  }
  return { at: null, after: null, window };
}

// ---------- Dental OS: what a patient's message is about ----------

export type DentalIntentKind = "book" | "move" | "cancel" | "confirm" | "choose" | "question" | "clinical" | "thanks" | "other";

export interface DentalIntent {
  intent: DentalIntentKind;
  urgent: boolean;
  day: string | null;
  at: string | null;
  after: string | null;
  window: "morning" | "afternoon" | "evening" | null;
  choice: number | null;
  treatment: string | null;
  language: Lang;
  summary: string;
}

const CLINICAL = [/\bpain\w*\b/, /\bache\b/, /\bhurt\w*\b/, /\bswell\w*\b/, /\bswollen\b/, /\bbleed\w*\b/, /\bblood\b/, /\bpus\b/, /\bfever\b/, /\bbroke\w*\b/, /\bchipped\b/, /\bcame out\b/, /\bfell out\b/, /\bfallen\b/, /\bloose\b/, /\binfection\b/, /\bdard\b/, "दर्द", "सूजन", "खून", "ನೋವು", "ಊತ", "ರಕ್ತ", /\bnovu\b/, /\bemergency\b/, /\burgent\b/];
const URGENT = [/\bpain\w*\b/, /\bswell\w*\b/, /\bswollen\b/, /\bbleed\w*\b/, /\bfever\b/, /\bpus\b/, /\bemergency\b/, /\bunbearable\b/, /\bsevere\b/, "दर्द", "सूजन", "ನೋವು", /\bdard\b/];
const TREATMENTS: [RegExp, string][] = [
  [/clean|scal|polish/, "cleaning"],
  [/root canal|\brct\b/, "root canal"],
  [/filling|cavity/, "filling"],
  [/extract|pull out|remove (my|the) tooth|wisdom/, "extraction"],
  [/brace|aligner|invisalign|ortho/, "orthodontics"],
  [/implant/, "implant"],
  [/whiten|bleach/, "whitening"],
  [/crown|cap\b/, "crown"],
  [/denture/, "denture"],
  [/check ?up|consult|look at|see the doctor|see doctor|first visit/, "consultation"],
  [/\bkid|child|son|daughter/, "paediatric"],
];

export function dentalIntent(text: string, today: string): DentalIntent {
  const t = ` ${text.toLowerCase().replace(/\s+/g, " ").trim()} `;
  const language = detectLanguage(text);
  const day = findDay(t, today);
  const time = findTime(t);
  const treatment = TREATMENTS.find(([re]) => re.test(t))?.[1] ?? null;
  const words = t.trim().split(" ").filter(Boolean);
  const base = { day, at: time.at, after: time.after, window: time.window, treatment, language, choice: null as number | null, urgent: false };

  const choiceMatch = /^\s*(?:option\s*)?([1-3])\s*[.)]?\s*$/.exec(t) ?? /\b(first|1st|second|2nd|pehla|doosra)\b/.exec(t);
  if (choiceMatch && words.length <= 4) {
    const c = choiceMatch[1]!;
    const choice = /^\d$/.test(c) ? Number(c) : /first|1st|pehla/.test(c) ? 1 : 2;
    return { ...base, intent: "choose", choice, summary: `Picked option ${choice}.` };
  }
  if (has(t, CLINICAL)) {
    const urgent = has(t, URGENT);
    return { ...base, intent: "clinical", urgent, summary: urgent ? "Clinical problem that sounds urgent." : "Clinical question." };
  }
  if (has(t, [/\bcancel\w*\b/, /can'?t (come|make)/, /cannot (come|make)/, /won'?t (come|be able)/, /not (be )?coming/, /nahi aa/, "रद्द", "ಬರಲು ಆಗುವುದಿಲ್ಲ"])) {
    return { ...base, intent: "cancel", summary: "Wants to cancel." };
  }
  if (has(t, [/re-?schedul\w*/, /\bmove\b/, /\bchange\b/, /\bshift\b/, /postpone/, /prepone/, /another (day|time|date)/, /other (day|time|date)/, /\binstead\b/, /\bbadal/, /\bpush\b/, "बदल", "ಬದಲಾಯಿಸ"])) {
    return { ...base, intent: "move", summary: `Wants to move an appointment${day ? "" : " (no day given)"}.` };
  }
  if (words.length <= 3 && has(t, [/\b(yes|yeah|yep|confirm\w*|ok|okay|sure|done|haan|ha|ji)\b/, "हाँ", "हां", "ಹೌದು", "👍"])) {
    if (time.at) return { ...base, intent: "choose", summary: `Picked ${time.at}.` };
    return { ...base, intent: "confirm", summary: "Confirmed." };
  }
  if (has(t, [/\bconfirm\w*\b/])) return { ...base, intent: "confirm", summary: "Confirmed." };
  if (words.length <= 4 && time.at && !has(t, [/\bbook\b/, /appointment/])) return { ...base, intent: "choose", summary: `Picked ${time.at}.` };
  if (has(t, [/\bbook\w*\b/, /appoint\w*/, /\bslot\b/, /\bavailab\w*/, /\bvisit\b/, /come (in|over|by)/, /\bcheck ?up\b/, /\bconsult\w*\b/, /can i come/, /when can/, "अपॉइंटमेंट", "ಅಪಾಯಿಂಟ್ಮೆಂಟ್"]) || (treatment && (day || time.at || time.after || time.window))) {
    return { ...base, intent: "book", summary: `Wants to book${treatment ? ` (${treatment})` : ""}.` };
  }
  if (has(t, [/\bprice\b/, /\bcost\w*\b/, /how much/, /\bfees?\b/, /\bcharges?\b/, /\btiming\w*\b/, /\bopen\b/, /\baddress\b/, /\bwhere\b/, /\blocation\b/, /\bparking\b/, /\bkitna\b/, /\binsurance\b/, /\?\s*$/])) {
    return { ...base, intent: "question", summary: "Has a question." };
  }
  if (has(t, [/\bthank\w*\b/, /\bthx\b/, /\bdhanyavad\b/, /\bshukriya\b/, "धन्यवाद", "ಧನ್ಯವಾದ"])) return { ...base, intent: "thanks", summary: "Said thanks." };
  return { ...base, intent: "other", summary: "Not clear what they need." };
}

// ---------- Event OS: enquiries and RSVPs ----------

export interface EnquiryFacts {
  event_type: string | null;
  date: string | null;
  city: string | null;
  guests: number | null;
  budget: number | null;
  name: string | null;
}

const CITIES = ["Jaipur", "Udaipur", "Jodhpur", "Delhi", "New Delhi", "Gurugram", "Gurgaon", "Noida", "Mumbai", "Pune", "Goa", "Bengaluru", "Bangalore", "Mysuru", "Mysore", "Hyderabad", "Chennai", "Kolkata", "Ahmedabad", "Surat", "Vadodara", "Indore", "Lucknow", "Agra", "Chandigarh", "Amritsar", "Kochi", "Jim Corbett", "Rishikesh", "Mussoorie", "Shimla", "Pushkar", "Alibaug", "Lonavala", "Coorg"];

export function enquiryFacts(text: string, today: string): EnquiryFacts {
  const t = text.toLowerCase();
  const type = /wedding|shaadi|shadi|marriage|vivah|sangeet|mehendi|mehndi|haldi|baraat/.test(t)
    ? "wedding"
    : /engagement|sagai|roka|ring ceremony/.test(t)
      ? "engagement"
      : /reception/.test(t)
        ? "reception"
        : /conference|summit|seminar|conclave|expo/.test(t)
          ? "conference"
          : /corporate|offsite|off-site|annual day|townhall|town hall|product launch|team outing|dealer meet|award/.test(t)
            ? "corporate"
            : /birthday|bday|b'day/.test(t)
              ? "birthday"
              : /concert|gig|show/.test(t)
                ? "concert"
                : /anniversary|party|get together|get-together|baby shower|naming ceremony|griha pravesh|housewarming/.test(t)
                  ? "social"
                  : null;
  const g = /(\d[\d,]*)\s*(?:\+\s*)?(?:guests?|people|persons?|pax|log|members|attendees|delegates|heads)/.exec(t) ?? /(?:around|about|approx\.?|approximately|nearly)\s*(\d[\d,]*)\b(?!\s*(?:lakh|lac|l\b|k\b|cr|crore))/.exec(t);
  const guests = g ? Number(g[1]!.replace(/,/g, "")) : null;
  let budget: number | null = null;
  const b = /(?:budget|spend|around|upto|up to|within|max|maximum)?\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|crores?|cr\b|k\b|thousand)/.exec(t);
  if (b) {
    const n = Number(b[1]);
    const unit = b[2]!;
    budget = Math.round(n * (/^(crore|cr)/.test(unit) ? 1e7 : /^(lakh|lac|l)/.test(unit) ? 1e5 : 1e3) * 100);
  } else {
    const r = /(?:budget|spend)\D{0,12}(?:₹|rs\.?|inr)?\s*([\d,]{4,})/.exec(t) ?? /(?:₹|rs\.?|inr)\s*([\d,]{4,})/.exec(t);
    if (r) budget = Number(r[1]!.replace(/,/g, "")) * 100;
  }
  const city = CITIES.find((c) => new RegExp(`\\b${c.toLowerCase()}\\b`).test(t)) ?? null;
  // "I'm Neha. Looking for…" is Neha; "I am looking for…" has no name in it.
  const NOT_NAMES = /^(looking|planning|from|and|here|we|i|writing|interested|getting|contacting|reaching|a|an|the|to|in|for|with|having|organising|organizing|calling|messaging|enquiring|inquiring|hoping|trying|very|so|really)$/i;
  const n = /(?:\bi am|\bi'm|\bim|\bthis is|\bmy name is|\bmyself)\s+([a-z]+)(?: ([a-z]+))?/i.exec(text);
  const cap = (w: string) => w[0]!.toUpperCase() + w.slice(1).toLowerCase();
  let name: string | null = null;
  if (n && !NOT_NAMES.test(n[1]!)) name = [n[1]!, ...(n[2] && !NOT_NAMES.test(n[2]) ? [n[2]] : [])].map(cap).join(" ");
  const date = findDay(t, today);
  return { event_type: type, date: date && date > today ? date : date, city: city === "Bangalore" ? "Bengaluru" : city === "Gurgaon" ? "Gurugram" : city, guests, budget, name };
}

export interface RsvpAnswer {
  answer: "yes" | "no" | "maybe" | "unclear";
  pax: number | null;
}

export function rsvpAnswer(text: string): RsvpAnswer {
  const t = ` ${text.toLowerCase()} `;
  const paxMatch = /\b(?:we are|we're|total|party of|family of)\s*(\d{1,2})\b/.exec(t) ?? /\b(\d{1,2})\s*(?:of us|people|persons|pax|members|log)\b/.exec(t) ?? /\+\s*(\d{1,2})\b/.exec(t);
  let pax = paxMatch ? Number(paxMatch[1]) : null;
  if (paxMatch && /\+\s*\d/.test(paxMatch[0])) pax = Number(paxMatch[1]) + 1;
  if (/\b(not coming|can'?t (come|make|attend)|cannot (come|make|attend)|won'?t (be able|come|make)|unable|regret|sorry,? (we|i) (can|won)|nahi|nahin)\b|नहीं|ಬರುವುದಿಲ್ಲ/.test(t) || /^\s*no\b/.test(t)) return { answer: "no", pax: null };
  if (/\b(maybe|might|not sure|try|tentative|will let you know|dekhte)\b/.test(t)) return { answer: "maybe", pax };
  if (/\b(yes|yeah|yep|coming|will come|we will be there|attending|sure|definitely|confirm\w*|haan|ha|zaroor|aa rahe|aayenge|count us in)\b|हाँ|हां|ಬರುತ್ತೇವೆ|ಹೌದು|👍|🙏/.test(t)) return { answer: "yes", pax };
  return { answer: "unclear", pax };
}

// ---------- CA OS: notices and documents ----------

export interface NoticeSummary {
  authority: "GST" | "Income tax" | "ROC" | "Other";
  form: string;
  period: string;
  demand: number | null;
  reply_by: string | null;
  summary: string;
  actions: string[];
}

export function noticeSummary(text: string, today: string): NoticeSummary {
  const t = text.replace(/\s+/g, " ");
  const low = t.toLowerCase();
  const authority: NoticeSummary["authority"] = /\b(gstin|cgst|sgst|igst|gstr|asmt|drc-|reg-|goods and services tax)/i.test(t)
    ? "GST"
    : /income[- ]tax|\b(143|148a?|139|142|245|270a|271)\b|assessment year|\bpan\b/i.test(t)
      ? "Income tax"
      : /registrar of companies|\bmca\b|companies act/i.test(t)
        ? "ROC"
        : "Other";
  const form =
    /\b(ASMT-\d{2}|DRC-\d{2}A?|REG-\d{2}|GSTR-3A|ADT-\d{2}|CMP-\d{2})\b/i.exec(t)?.[1]?.toUpperCase() ??
    (/section\s+(\d{2,3}[a-z]?(?:\(\d+\))?)/i.exec(t) ? `Section ${/section\s+(\d{2,3}[a-z]?(?:\(\d+\))?)/i.exec(t)![1]}` : authority === "Other" ? "Notice" : `${authority} notice`);
  const fy = /\b(?:fy|financial year)[\s:]*(20\d{2}\s*[-–]\s*\d{2,4})/i.exec(t)?.[1];
  const ay = /\b(?:ay|assessment year)[\s:]*(20\d{2}\s*[-–]\s*\d{2,4})/i.exec(t)?.[1];
  const period = (fy ? `FY ${fy}` : ay ? `AY ${ay}` : null) ?? /tax period[:\s]+([a-z]+\s*\d{4}(?:\s*(?:to|-)\s*[a-z]+\s*\d{4})?)/i.exec(t)?.[1] ?? "";
  let demand: number | null = null;
  const amounts = [...t.matchAll(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/gi)].map((m) => Math.round(Number(m[1]!.replace(/,/g, "")) * 100));
  // A money word, then a rupee amount close after it (so "payable under section 73" isn't ₹73).
  const near = /(?:demand|payable|liability|amount of|outstanding|short paid|excess (?:itc|credit|input tax credit)|ascertained as)[^₹]{0,60}?(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(t);
  if (near) demand = Math.round(Number(near[1]!.replace(/,/g, "")) * 100);
  else if (amounts.length) demand = Math.max(...amounts);
  let reply_by: string | null = null;
  const within = /within\s+(\d{1,2})\s+days/i.exec(t);
  const by = /(?:on or before|reply by|respond by|latest by|due date|by)\s*[:-]?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i.exec(t);
  if (by) {
    const [d, m, y] = by[1]!.split(/[/.-]/).map(Number) as [number, number, number];
    const yy = y < 100 ? 2000 + y : y;
    reply_by = `${yy}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  } else if (within) reply_by = addDays(today, Number(within[1]));
  const actions: string[] = [];
  if (/reconcil|mismatch|difference|discrepanc/i.test(low)) actions.push("Reconcile the figures the notice questions and prepare a working.");
  if (/itc|input tax credit/i.test(low)) actions.push("Check the input tax credit claimed against GSTR-2B for the period.");
  if (/document|evidence|produce|furnish/i.test(low)) actions.push("Collect the documents the notice asks for from the client.");
  if (/hearing|personal appearance|appear/i.test(low)) actions.push("Note the hearing date and who will attend.");
  if (demand) actions.push("Confirm the demand with the client before replying.");
  if (!actions.length) actions.push("Read the notice in full and decide the reply.");
  const summary = `${authority === "Other" ? "A" : `A ${authority}`} notice (${form})${period ? ` for ${period}` : ""}${demand ? ` with a demand of ₹${(demand / 100).toLocaleString("en-IN")}` : ""}${reply_by ? `, reply by ${formatDate(reply_by)}` : ""}.`;
  return { authority, form, period, demand, reply_by, summary, actions };
}

export interface DocFacts {
  kind: string | null;
  party: string | null;
  gstin: string | null;
  number: string | null;
  date: string | null;
  taxable: number | null;
  cgst: number | null;
  sgst: number | null;
  igst: number | null;
  total: number | null;
}

const money = (s: string | undefined) => (s ? Math.round(Number(s.replace(/,/g, "")) * 100) : null);

/** Facts from a document's text (when it has one). `own` is the client's GSTIN, so the other party's is found. */
export function docFacts(text: string, own: string[] = []): DocFacts {
  const t = text.replace(/\r/g, "");
  const gstins = [...t.toUpperCase().matchAll(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g)].map((m) => m[0]);
  const ownSet = new Set(own.map((g) => g.toUpperCase()));
  const other = gstins.find((g) => !ownSet.has(g)) ?? null;
  const firstIsOwn = gstins.length > 0 && ownSet.has(gstins[0]!);
  const kind = /credit note/i.test(t) ? "credit_note" : /debit note/i.test(t) ? "debit_note" : /statement of account|bank statement|opening balance/i.test(t) ? "bank_statement" : /tax invoice|invoice|bill/i.test(t) ? (firstIsOwn ? "sales_invoice" : "purchase_bill") : null;
  const number = /(?:invoice|inv|bill|note)\s*(?:no\.?|number|#)\s*[:-]?\s*([A-Z0-9][A-Z0-9/\-_.]{1,30})/i.exec(t)?.[1] ?? null;
  const dateRaw = /(?:invoice|bill|note)?\s*date\s*[:-]?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})/i.exec(t)?.[1] ?? /\b(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})\b/.exec(t)?.[1];
  let date: string | null = null;
  if (dateRaw) {
    const [d, m, y] = dateRaw.split(/[/.-]/).map(Number) as [number, number, number];
    date = `${y < 100 ? 2000 + y : y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }
  // "CGST @ 2.5%: 6,300.00": the rate is skipped, the amount kept.
  const amt = (label: RegExp) => money(new RegExp(`(?:${label.source})[^\\d\\n]{0,24}(?:\\d{1,2}(?:\\.\\d{1,2})?\\s*%[^\\d\\n]{0,12})?([\\d,]+(?:\\.\\d{1,2})?)`, "i").exec(t)?.[1]);
  // The other party: the buyer on a sale, the supplier on anything else.
  const party =
    (kind === "sales_invoice" ? /(?:bill(?:ed)? to|buyer|customer|sold to|ship(?:ped)? to)\s*[:-]?\s*([A-Z][A-Za-z0-9&.,' -]{2,60})/i.exec(t)?.[1] : /(?:from|supplier|sold by|billed by|seller)\s*[:-]?\s*([A-Z][A-Za-z0-9&.,' -]{2,60})/i.exec(t)?.[1])?.trim() ?? null;
  // The most specific label wins: "Grand total" over "Sub total".
  const first = (...labels: RegExp[]) => {
    for (const l of labels) {
      const v = amt(l);
      if (v !== null) return v;
    }
    return null;
  };
  return {
    kind,
    party,
    gstin: other,
    number,
    date,
    taxable: first(/taxable value/, /taxable amount/, /taxable/),
    cgst: amt(/cgst/),
    sgst: amt(/sgst|utgst/),
    igst: amt(/igst/),
    total: first(/grand total/, /invoice total/, /total amount/, /amount payable/, /\btotal\b/),
  };
}
