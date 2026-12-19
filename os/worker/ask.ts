// The website's assistant. The rules (shared/ask.ts, shared/understand.ts)
// read what a visitor types; plain software answers from live data: real
// free times, the price list, the clinic's own notes, the compliance rules,
// the event calendar. With AI on, the same reading tasks run through a model
// first, and the reply's wording (or an open question) goes to the
// "site.reply" task, with the rules' reply as the fallback. Medical and tax
// answers state facts and point to the right visit or person; anything the
// rules can't answer goes to a person.

import type { Rec } from "../shared/schema.ts";
import { optionLabel } from "../shared/schema.ts";
import { addDays, dayName, daysBetween, formatDate, formatTime, minutesOf, weekdayKey, type Weekday } from "../shared/dates.ts";
import { money, moneyShort, waLink } from "../shared/format.ts";
import { checkGstin, panHolder, QRMP_22, stateName } from "../shared/gst.ts";
import { dueInMonth, type ClientLike } from "../shared/compliance.ts";
import { DOC_KINDS, ENTITIES } from "../shared/entities.ts";
import { dayIn } from "../shared/templates.ts";
import type { Hours, Slot } from "../shared/slots.ts";
import { CATEGORY_LABEL, matchFaqs, noticeAbout, readCa, readCaProfile, readDental, readEvents, siteLang, teethIn, tidyNotice, treatmentFits, urgentReasons, visitRoute, WORD_CATEGORY, words, type VisitRoute } from "../shared/ask.ts";
import type { AftercareCard, AskContext, AskResponse, BillCard, CaProfile, Card, ComplianceCard, Contact, DentistCard, DueDate, EnquiryPrefill, FaqCard, GstinCard, HandoffCard, HoursCard, LeadCard, MePage, MeCa, MeDental, MeEvents, Money, NoticeCard, PhotoCard, PlanCard, PriceCard, SiteAction, SiteAnswer, SiteContent, SlotOption, SlotsCard, UrgentCard } from "../shared/site.ts";
import { PHOTO_TYPES, SITE_LIMITS } from "../shared/site.ts";
import { DATE, TIME } from "../shared/schema.ts";
import { nowOf, product, todayOf } from "./context.ts";
import type { Env } from "./env.ts";
import { aiLive, dentalTask, docTask, enquiryTask, noticeTask, runTask, siteReplyTask, type SiteReplyInput } from "./ai.ts";
import { brandOf, businessOf } from "./settings.ts";
import { clinicSettings, hoursText, resources, slotsOver, type ClinicSettings, type Treatment } from "./clinic.ts";
import { eventWord } from "./events.ts";
import { serverOf, type SiteDraft } from "./products.ts";
import { andList, bookable, bookedDates, budgetCard, budgetFor, contactActions, contactOf, dayCounts, dueDate, estimateCard, eventTypeLabel, functionsFor, genericDates, hoursDays, ideasCard, inHouse, openState, packageGroups, packagesOf, portfolioItems, priceItem, serviceItems, siteOf, slotOption, specialtyLabel, visitFor, visitingDays, visitTreatment, type DentalRes } from "./site.ts";
type Lang = "en" | "hi";

type Draft = SiteDraft;

const PROFILE_KEYS = ["entity", "turnover", "gst", "tds"] as const;

/** The context the app sent back, checked: it comes from the browser, so nothing in it is trusted. */
export function cleanContext(raw: unknown): AskContext {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const s = (v: unknown, re: RegExp) => (typeof v === "string" && v.length <= 64 && re.test(v) ? v : undefined);
  const out: AskContext = {};
  const topic = s(o.topic, /^[a-z_]{2,24}$/);
  if (topic) out.topic = topic;
  if (o.lang === "hi" || o.lang === "en") out.lang = o.lang;
  if (Number.isInteger(o.turns) && (o.turns as number) >= 0) out.turns = Math.min(o.turns as number, 500);
  const id = /^[a-z0-9_]{3,64}$/i;
  if (s(o.treatment_id, id)) out.treatment_id = o.treatment_id as string;
  if (s(o.provider_id, id)) out.provider_id = o.provider_id as string;
  if (s(o.day, DATE)) out.day = o.day as string;
  if (o.window === "morning" || o.window === "afternoon" || o.window === "evening") out.window = o.window;
  if (s(o.after, TIME)) out.after = o.after as string;
  if (["entity", "gst", "turnover", "audit", "tds"].includes(String(o.asked))) out.asked = String(o.asked);
  const p = o.profile && typeof o.profile === "object" ? (o.profile as Record<string, unknown>) : null;
  if (p) {
    const profile: Partial<CaProfile> = {};
    if (["individual", "proprietorship", "partnership", "llp", "company", "trust", "huf"].includes(String(p.entity))) profile.entity = String(p.entity);
    if (typeof p.turnover === "number" && Number.isFinite(p.turnover) && p.turnover >= 0 && p.turnover <= 1e15) profile.turnover = Math.round(p.turnover);
    if (["monthly", "qrmp", "yes", "none"].includes(String(p.gst))) profile.gst = p.gst as CaProfile["gst"];
    if (typeof p.tds === "boolean") profile.tds = p.tds;
    if (["yes", "no", "unsure"].includes(String(p.audit))) profile.audit = p.audit as CaProfile["audit"];
    if (Object.keys(profile).length) out.profile = profile;
  }
  const f = o.facts && typeof o.facts === "object" ? (o.facts as Record<string, unknown>) : null;
  if (f) {
    const facts: NonNullable<AskContext["facts"]> = {};
    if (typeof f.event_type === "string" && /^[a-z]{2,20}$/.test(f.event_type)) facts.event_type = f.event_type;
    if (s(f.date, DATE)) facts.date = f.date as string;
    if (typeof f.city === "string" && f.city.length <= 60) facts.city = f.city.replace(/[^\p{L}\p{N} .'-]/gu, "").trim() || null;
    if (Number.isInteger(f.guests) && (f.guests as number) > 0 && (f.guests as number) <= 100_000) facts.guests = f.guests as number;
    if (Number.isInteger(f.budget) && (f.budget as number) > 0 && (f.budget as number) <= 1e13) facts.budget = f.budget as number;
    if (Object.keys(facts).length) out.facts = facts;
  }
  return out;
}

// ---------- Cards everyone uses ----------

function handoff(contact: Contact, lang: Lang, who: string, text?: string, extra: SiteAction[] = []): HandoffCard {
  return {
    type: "handoff",
    title: lang === "hi" ? "टीम से बात करें" : `Talk to ${who}`,
    text: text ?? (lang === "hi" ? "WhatsApp पर लिखें या फ़ोन करें, टीम मदद करेगी।" : "Message us on WhatsApp or call, and a person will help."),
    contact,
    actions: [...contactActions(contact, lang), ...extra],
  };
}

const handoffReply = (contact: Contact, lang: Lang, who: string) =>
  lang === "hi"
    ? `इसका जवाब यहाँ नहीं है। WhatsApp पर लिखें${contact.phone ? ` या ${contact.phone_label} पर फ़ोन करें` : ""}, ${who} की टीम मदद करेगी।`
    : `We can't answer that here. Message us on WhatsApp${contact.phone ? ` or call ${contact.phone_label}` : ""}, and someone from ${who} will help.`;

const faqCard = (items: { q: string; a: string }[]): FaqCard => ({ type: "faq", items: items.map(({ q, a }) => ({ q, a })) });

const a = (s: string) => (/^(a|e|i|o|u|x-ray|opg|iopa|hour)/i.test(s) ? "an" : "a");
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
const withArticle = (name: string) => (/s\)?$/.test(name) && !/ and /.test(name) ? lowerFirst(name) : `${a(name)} ${lowerFirst(name)}`);
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
/** A slot's label inside a sentence: "tomorrow at 10 am", "on Tue 1 Dec at 5 pm". */
const atLabel = (o: SlotOption) => (/^(Today|Tomorrow)/.test(o.label) ? lowerFirst(o.label) : `on ${o.label}`);
const bookLabel = (o: SlotOption) => `Book ${/^(Today|Tomorrow)/.test(o.label) ? lowerFirst(o.label) : o.label}`;
const DAYS_PLURAL: Record<string, string> = { mon: "Mondays", tue: "Tuesdays", wed: "Wednesdays", thu: "Thursdays", fri: "Fridays", sat: "Saturdays", sun: "Sundays" };
/** "Yes, we do ..." for each treatment word. */
const OFFERS: Record<string, string> = { implant: "implants", crown: "crowns", filling: "fillings", "root canal": "root canals", braces: "braces and aligners", whitening: "teeth whitening", extraction: "extractions", wisdom: "wisdom tooth removal", "deep cleaning": "deep cleaning", cleaning: "cleaning", bridge: "bridges", denture: "dentures", "x-ray": "X-rays", children: "children's dentistry", "check-up": "check-ups", consultation: "consultations" };
/** Ways to ask about aftercare that the rules understand, by category. */
const AFTER_ASK: Record<string, string> = { surgery: "After an extraction", endodontics: "After a root canal", restorative: "After a filling", preventive: "After a cleaning", periodontics: "After a deep cleaning", prosthodontics: "After a crown", implants: "After an implant", cosmetic: "After whitening", orthodontics: "After braces are adjusted", paediatric: "After fluoride treatment" };

/** "आज", "कल" or "शनिवार 5 Dec". */
const dayHi = (date: string, today: string) => (date === today ? "आज" : date === addDays(today, 1) ? "कल" : dayIn("hi", date));
/** The same inside a sentence: "आज", "कल", "शनिवार 5 Dec को". */
const onDayHi = (date: string, today: string) => (date === today || date === addDays(today, 1) ? dayHi(date, today) : `${dayIn("hi", date)} को`);

function timeHi(hhmm: string): string {
  const h = Number(hhmm.slice(0, 2));
  const mm = hhmm.slice(3, 5);
  const part = h < 12 ? "सुबह" : h < 16 ? "दोपहर" : h < 20 ? "शाम" : "रात";
  return `${part} ${h % 12 || 12}${mm === "00" ? "" : `:${mm}`} बजे`;
}

const WEEK_WORDS: [Weekday, RegExp][] = [
  ["mon", /\bmondays?\b|सोमवार/i],
  ["tue", /\btuesdays?\b|मंगलवार/i],
  ["wed", /\bwednesdays?\b|बुधवार/i],
  ["thu", /\bthursdays?\b|गुरुवार/i],
  ["fri", /\bfridays?\b|शुक्रवार/i],
  ["sat", /\bsaturdays?\b|शनिवार/i],
  ["sun", /\bsundays?\b|रविवार/i],
];

const HI_DAYS: Record<Weekday, string> = { mon: "सोमवार", tue: "मंगलवार", wed: "बुधवार", thu: "गुरुवार", fri: "शुक्रवार", sat: "शनिवार", sun: "रविवार" };

function hoursHi(hours: Hours): string {
  const order: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const text = (d: Weekday) => (hours[d] ?? []).map(([x, y]) => `${timeHi(x)} से ${timeHi(y)} तक`).join(" और ");
  const groups: { from: Weekday; to: Weekday; text: string }[] = [];
  for (const d of order) {
    const t = text(d);
    const last = groups[groups.length - 1];
    if (last && last.text === t) last.to = d;
    else groups.push({ from: d, to: d, text: t });
  }
  return groups.map((g) => `${g.from === g.to ? HI_DAYS[g.from] : `${HI_DAYS[g.from]} से ${HI_DAYS[g.to]}`}: ${g.text || "बंद"}`).join("; ");
}

// ---------- Dental OS ----------

interface DentalWorld {
  env: Env;
  site: SiteContent;
  res: DentalRes;
  clinic: ClinicSettings;
  contact: Contact;
  brand: string;
  today: string;
  lang: Lang;
}

const dentistName = (w: DentalWorld, id: string) => w.res.providers.find((p) => p.id === id)?.data.name ?? "";

/** Times spread through the day: at most six, at least 45 minutes apart where possible. */
function spread(slots: Slot[], n = 6): Slot[] {
  if (slots.length <= n) return slots;
  const out: Slot[] = [];
  for (const s of slots) {
    const last = out[out.length - 1];
    if (!last || s.start.slice(0, 10) !== last.start.slice(0, 10) || minutesOf(s.start.slice(11, 16)) - minutesOf(last.start.slice(11, 16)) >= 45) out.push(s);
    if (out.length >= n) break;
  }
  for (const s of slots) if (out.length < n && !out.includes(s)) out.push(s);
  return out.sort((x, y) => x.start.localeCompare(y.start));
}

interface Found {
  slots: Slot[];
  /** The day asked about. */
  day: string | null;
  /** Why the times shown are on another day ("closed", "full"), or "". */
  why: "" | "closed" | "full" | "none";
  days: ReturnType<typeof dayCounts>;
}

async function freeTimes(w: DentalWorld, t: Rec<Treatment>, q: { day: string | null; after: string | null; window: "morning" | "afternoon" | "evening" | null; at: string | null; provider_id: string | null }): Promise<Found> {
  const now = nowOf(w.env);
  // The clinic's own dentists, unless one is named: visiting consultants are booked for their own specialty only.
  const ask = { duration: t.data.duration, after: q.after, window: q.window, provider_id: q.provider_id, limit: 80, each: true, only: q.provider_id ? undefined : inHouse(w.res).map((p) => p.id) };
  if (q.day && q.day >= w.today) {
    const exact = (await slotsOver(w.env, { ...ask, from: q.day, days: 1 }))[0]?.slots ?? [];
    if (exact.length) {
      const at = q.at ? exact.find((s) => s.start.slice(11, 16) === q.at) : undefined;
      const picked = spread(exact);
      return { slots: at && !picked.includes(at) ? [at, ...picked.slice(0, 5)].sort((x, y) => x.start.localeCompare(y.start)) : picked, day: q.day, why: "", days: [] };
    }
  }
  const from = q.day && q.day >= w.today ? addDays(q.day, 1) : now.hour >= 19 ? addDays(w.today, 1) : w.today;
  const over = await slotsOver(w.env, { ...ask, from, days: 14 });
  const first = over.find((d) => d.slots.length);
  const closed = q.day ? !(w.clinic.hours[weekdayKey(q.day)] ?? []).length : false;
  const days = dayCounts(over, w.clinic.hours).filter((d) => d.free > 0).slice(0, 5);
  if (!first) return { slots: [], day: q.day, why: "none", days: [] };
  return { slots: spread(first.slots), day: q.day, why: q.day ? (closed ? "closed" : "full") : "", days };
}

function slotsCard(w: DentalWorld, t: Rec<Treatment>, f: Found, dentist: { id: string; name: string } | null, title?: string): SlotsCard {
  const hi = w.lang === "hi";
  const firstDay = f.slots[0]?.start.slice(0, 10) ?? null;
  return {
    type: "slots",
    title: title ?? (hi ? `${t.data.name} के लिए खाली समय` : `Free times for ${withArticle(t.data.name)}`),
    treatment: { id: t.id, name: t.data.name, duration: t.data.duration, duration_label: `${t.data.duration} min`, price: t.data.price, price_label: money(t.data.price) },
    day: f.day,
    day_label: f.day ? formatDate(f.day, { weekday: true, noYear: true }) : "",
    dentist,
    slots: f.slots.map((s) => slotOption(s, w.today, dentistName(w, s.provider_id), t.id)),
    note:
      f.why === "closed" && f.day
        ? hi
          ? `उस दिन क्लिनिक बंद रहता है। ये ${dayHi(firstDay!, w.today)} के समय हैं।`
          : `The clinic is closed on ${dayName(f.day)}s. These are the nearest free times.`
        : f.why === "full" && f.day
          ? hi
            ? "उस दिन कोई समय खाली नहीं है। ये सबसे नज़दीकी समय हैं।"
            : `Nothing is free on ${formatDate(f.day, { weekday: true, noYear: true })}. These are the nearest free times.`
          : "",
    days: f.days,
    actions: [],
  };
}

function bookReply(w: DentalWorld, t: Rec<Treatment>, f: Found, window: string | null): string {
  const first = f.slots[0];
  const hi = w.lang === "hi";
  if (!first) return hi ? "अगले दो हफ़्तों में कोई समय खाली नहीं है। WhatsApp पर लिखें, टीम आपके लिए समय ढूँढ देगी।" : "There's nothing free in the next two weeks. Message us on WhatsApp and the front desk will find you a time.";
  const d = first.start.slice(0, 10);
  const onDay = d === w.today ? "today" : d === addDays(w.today, 1) ? "tomorrow" : `on ${formatDate(d, { weekday: true, long: true, noYear: true })}`;
  if (hi) {
    if (f.why === "closed") return `उस दिन क्लिनिक बंद रहता है। सबसे नज़दीकी खाली समय ${onDayHi(d, w.today)} है।`;
    if (f.why === "full") return `उस दिन कोई समय खाली नहीं है। सबसे नज़दीकी खाली समय ${onDayHi(d, w.today)} है।`;
    return `${onDayHi(d, w.today)} ${t.data.name} के लिए ये समय खाली हैं। जो ठीक लगे, उसे चुनें।`;
  }
  if (f.why === "closed" && f.day) return `The clinic is closed on ${dayName(f.day)}s. The nearest free times for ${withArticle(t.data.name)} are ${onDay}.`;
  if (f.why === "full" && f.day) return `${formatDate(f.day, { weekday: true, long: true, noYear: true })} is fully booked${window ? ` in the ${window}` : ""}. The nearest free times are ${onDay}.`;
  if (f.day) return `Here are free times for ${withArticle(t.data.name)} ${onDay}${window ? ` in the ${window}` : ""}. Tap one to book it.`;
  return `The earliest free ${window ? `${window} ` : ""}times for ${withArticle(t.data.name)} are ${onDay}. Tap one to book it.`;
}

/** What someone can book for a treatment word: the treatment itself if it's bookable online, else a consultation with the right dentist. */
function bookableFor(w: DentalWorld, word: string | null): { t: Rec<Treatment> | null; route: VisitRoute | null; instead: string | null } {
  const ok = bookable(w.res.treatments, w.clinic);
  if (!word) return { t: null, route: null, instead: null };
  const direct = ok.find((t) => treatmentFits(word, t.data));
  if (direct) return { t: direct, route: null, instead: null };
  const route = visitRoute(word) ?? null;
  const t = visitTreatment(route?.visit ?? "consultation", w.res.treatments, w.clinic);
  const named = w.res.treatments.find((x) => treatmentFits(word, x.data));
  return { t, route, instead: named ? named.data.name : word };
}

function urgentCard(w: DentalWorld, reasons: string[], earliest: SlotOption | null, text: string): UrgentCard {
  const hi = w.lang === "hi";
  const contact = { ...w.contact, whatsapp: w.contact.phone ? waLink(w.contact.phone, `Hello, I need an urgent appointment. ${text}`.slice(0, 300)) : "" };
  const actions = contactActions(contact, w.lang);
  if (earliest) actions.push({ kind: "book", label: hi ? `${earliest.time_label} बुक करें` : bookLabel(earliest), treatment_id: earliest.treatment_id, start: earliest.start, provider_id: earliest.provider_id });
  return {
    type: "urgent",
    title: hi ? "यह ज़रूरी लगता है" : "This sounds urgent",
    text: hi ? "अभी क्लिनिक को फ़ोन करें, ताकि डॉक्टर जल्दी देख सकें।" : "Call the clinic now so a dentist can see you as soon as possible.",
    reasons,
    contact,
    earliest,
    note: hi ? "अगर सूजन फैल रही हो, या साँस लेने या निगलने में दिक़्क़त हो, तो तुरंत अस्पताल की इमरजेंसी में जाएँ।" : "If the swelling is spreading, or it's hard to breathe or swallow, go to a hospital emergency department now.",
    actions,
  };
}

function aftercareCard(w: DentalWorld, categories: string[]): AftercareCard | null {
  const items = w.site.aftercare.filter((x) => categories.includes(x.category)).map((x) => ({ category: x.category, category_label: CATEGORY_LABEL[x.category] ?? x.category, text: x.text }));
  if (!items.length) return null;
  return {
    type: "aftercare",
    items,
    contact_note: w.lang === "hi" ? "अगर ख़ून न रुके, दर्द या सूजन कम होने के बजाय बढ़े, या बुख़ार हो, तो तुरंत क्लिनिक को फ़ोन करें।" : "Call the clinic straight away if bleeding doesn't stop, if pain or swelling gets worse instead of better, or if you get a fever.",
    contact: w.contact,
    actions: contactActions(w.contact, w.lang),
  };
}

const photoCard = (lang: Lang): PhotoCard => ({
  type: "photo",
  state: "ask",
  title: lang === "hi" ? "डॉक्टर को फ़ोटो भेजें" : "Send a photo to the dentist",
  text: lang === "hi" ? "डॉक्टर फ़ोटो देखकर WhatsApp पर जवाब देंगे। यह निदान नहीं है।" : "A dentist will look and reply on WhatsApp. It isn't a diagnosis.",
  accept: [...PHOTO_TYPES],
  max_bytes: SITE_LIMITS.photoBytes,
  actions: [{ kind: "photo", label: lang === "hi" ? "फ़ोटो भेजें" : "Send a photo" }],
});

function priceCard(w: DentalWorld, items: Rec<Treatment>[], title: string, alternatives: boolean): PriceCard {
  const sorted = [...items].sort((x, y) => x.data.price - y.data.price);
  const low = sorted[0]?.data.price ?? 0;
  const high = sorted[sorted.length - 1]?.data.price ?? 0;
  return {
    type: "price",
    title,
    items: sorted.map(priceItem),
    range: alternatives && sorted.length > 1 && high > low ? { low, high, label: `${money(low)} to ${money(high)}` } : null,
    note: w.lang === "hi" ? "ये क्लिनिक की अपनी कीमतें हैं। डॉक्टर देखने के बाद ही ख़र्च पक्का करेंगे।" : "These are the clinic's own prices. The dentist confirms the cost after looking.",
    actions: [{ kind: "estimate", label: w.lang === "hi" ? "अनुमान देखें" : "Get an estimate", treatment_ids: sorted.slice(0, 1).map((t) => t.id) }],
  };
}

export async function askDental(env: Env, site: SiteContent, text: string, ctx: AskContext): Promise<Draft> {
  const today = todayOf(env);
  const [res, clinic, business, brand] = await Promise.all([resources(env), clinicSettings(env), businessOf(env), brandOf(env)]);
  const read = readDental(text, today);
  const lang: Lang = read.lang;
  const hi = lang === "hi";
  const w: DentalWorld = { env, site, res, clinic, contact: contactOf(business, site), brand: brand.name, today, lang };
  const { out: it } = await runTask(env, dentalTask, { text, today });
  const day = it.day && it.day >= today ? it.day : null;
  // A day carried over from an earlier turn counts only while it's still ahead.
  const ctxDay = ctx.day && ctx.day >= today ? ctx.day : null;
  const when = { day: day ?? (read.topic === "other" ? ctxDay : null), after: it.after ?? null, window: it.window ?? null, at: it.at ?? null };
  const ctxTreatment = ctx.treatment_id ? (res.treatments.find((t) => t.id === ctx.treatment_id) ?? null) : null;
  const priced = res.treatments.filter((t) => t.data.price > 0);
  const base: AskContext = { lang, turns: (ctx.turns ?? 0) + 1 };
  const done = (reply: string, cards: Card[], suggestions: string[], context: AskContext, answered = true): Draft => ({ reply, cards, suggestions, context: { ...base, ...context }, answered, lang });
  const callBack: SiteAction = { kind: "lead", label: hi ? "मुझे फ़ोन करें" : "Ask the clinic to call me", lead: "callback", message: text.slice(0, 500), details: {} };
  const handOff = () => done(handoffReply(w.contact, lang, brand.name), [handoff(w.contact, lang, brand.name, undefined, [callBack])], hi ? ["कल शाम को समय चाहिए", "रूट कैनाल क्या होता है?"] : ["Book a check-up", "How much is a root canal?", "Are you open on Sunday?"], { topic: "handoff" }, false);
  const faqs = (q = text) => matchFaqs(q, site.faqs);

  // Follow-ups that only change the day or time ("what about Monday?").
  let topic = read.topic;
  const following = (ctx.topic === "book" || ctx.topic === "visit") && !!ctxTreatment;
  if (topic === "other" && following && (day || it.after || it.window || it.at)) topic = "book";
  // "Another day": the days after the one just shown.
  if (topic === "other" && following && /\b(another|other|different|next) (day|date)s?\b|\blater\b|\bother days\b/i.test(text)) {
    topic = "book";
    when.day = addDays(ctxDay ?? today, 1);
  }

  switch (topic) {
    case "urgent": {
      const route = read.route;
      const spec = route?.specialty ? res.providers.find((p) => p.data.specialty === route.specialty) : undefined;
      const t = visitTreatment("consultation", res.treatments, clinic);
      let earliest: SlotOption | null = null;
      if (t) {
        // The earliest time with anyone: urgent comes before the right specialist.
        const f = await freeTimes(w, t, { day: null, after: null, window: null, at: null, provider_id: null });
        const s = f.slots[0];
        if (s) earliest = slotOption(s, today, dentistName(w, s.provider_id), t.id);
      }
      const cards: Card[] = [urgentCard(w, read.urgent, earliest, text)];
      const care = read.word ? aftercareCard(w, [WORD_CATEGORY[read.word] ?? ""]) : null;
      if (care && /after|since|post|के बाद/i.test(text)) cards.push(care);
      const reply = hi
        ? `यह ज़रूरी लगता है। अभी क्लिनिक को${w.contact.phone ? ` ${w.contact.phone_label} पर` : ""} फ़ोन करें, ताकि डॉक्टर जल्दी देख सकें।${earliest ? ` सबसे जल्दी खाली समय: ${dayHi(earliest.date, today)} ${timeHi(earliest.time)}।` : ""} अगर सूजन फैल रही हो या साँस लेने या निगलने में दिक़्क़त हो, तो तुरंत अस्पताल की इमरजेंसी में जाएँ।`
        : `This sounds urgent. Please call us now${w.contact.phone ? ` on ${w.contact.phone_label}` : ""} so a dentist can see you soon.${earliest ? ` The earliest free time is ${atLabel(earliest)}.` : ""} If the swelling is spreading, or it's hard to breathe or swallow, go to a hospital emergency department now.`;
      return done(reply, cards, hi ? [] : ["Send a photo to the dentist", "Where are you?"], { topic: "urgent", ...(spec ? { provider_id: spec.id } : {}), ...(t ? { treatment_id: t.id } : {}) });
    }

    case "aftercare": {
      const word = read.word ?? (ctxTreatment ? Object.keys(WORD_CATEGORY).find((k) => treatmentFits(k, ctxTreatment.data)) ?? null : null);
      const category = word ? WORD_CATEGORY[word] : null;
      const card = category ? aftercareCard(w, [category]) : null;
      if (!card) {
        if (!site.aftercare.length) return handOff();
        const options = site.aftercare.map((x) => AFTER_ASK[x.category]).filter((x): x is string => !!x).slice(0, 4);
        return done(hi ? "आपका कौन-सा इलाज हुआ था? उसके हिसाब से सलाह बताएँगे।" : "Which treatment did you have? The clinic's advice depends on it.", [], options, { topic: "aftercare" });
      }
      const label = card.items[0]!.category_label.toLowerCase();
      const reply = hi ? `क्लिनिक की सलाह नीचे है। ${card.contact_note}` : `Here's the clinic's advice after ${word === "extraction" || word === "wisdom" ? "a tooth is taken out" : withArticle(word === "root canal" ? "root canal" : label.replace(/s$/, ""))}. ${card.contact_note}`;
      return done(reply, [card], hi ? [] : ["Book a check-up", "Where are you?"], { topic: "aftercare" });
    }

    case "price":
    case "payment": {
      // "Estimate for tooth 36", "estimate for a crown": the estimate itself.
      if (topic === "price" && (/\bestimate\b/i.test(text) || teethIn(text).length)) {
        try {
          const e = estimateCard(res.treatments, { ids: [], text, tooth: "" });
          e.actions = [{ kind: "ask", label: "Book a consultation", message: "Book a consultation" }];
          const reply = e.lines.length
            ? `This comes to ${e.range ? e.range.label : e.total.label}${e.tax.amount ? `, including ${e.tax.label} GST` : ""}${e.visits_label ? `, over ${e.visits_label.toLowerCase()}` : ""}. The dentist confirms the plan and the cost after looking.`
            : `For tooth ${e.tooth!.number}, the ${lowerFirst(e.tooth!.name)}, the usual treatments are ${andList(e.tooth!.usual.map((u) => lowerFirst(u.name)))}. The dentist tells you what, if anything, it needs after looking.`;
          return done(reply, [e], ["Book a consultation", "What is a root canal?"], { topic: "estimate" });
        } catch {
          // Nothing to estimate: fall through to the price list.
        }
      }
      const payment = topic === "payment" || read.payment;
      const word = read.word ?? (topic === "price" && ctxTreatment && /\b(it|that|this)\b/i.test(text) ? Object.keys(WORD_CATEGORY).find((k) => treatmentFits(k, ctxTreatment.data)) ?? null : null);
      const cards: Card[] = [];
      let reply = "";
      if (word) {
        const items = priced.filter((t) => treatmentFits(word, t.data));
        if (!items.length) return done(hi ? `क्लिनिक की कीमत सूची में ${word} नहीं है। WhatsApp पर पूछें।` : `There's no ${word} on the clinic's price list. Message us and the clinic will tell you what it offers.`, [handoff(w.contact, lang, brand.name)], ["See all prices"], { topic: "price" }, false);
        const sorted = [...items].sort((x, y) => x.data.price - y.data.price);
        cards.push(priceCard(w, sorted, hi ? "कीमतें" : `${cap(OFFERS[word] ?? word)}: prices`, true));
        const parts = sorted.slice(0, 4).map((t) => (hi ? `${t.data.name}: ${money(t.data.price)}${t.data.tax ? ` + ${t.data.tax}% GST` : ""}` : `${withArticle(t.data.name)} is ${money(t.data.price)}${t.data.tax ? ` plus ${t.data.tax}% GST` : ""}`));
        reply = hi ? `${parts.join(", ")}। डॉक्टर देखने के बाद ही ख़र्च पक्का करेंगे।` : `${read.offer ? `Yes, we do ${OFFERS[word] ?? word}. ` : ""}${cap(andList(parts))}. The dentist confirms the cost after looking.`;
      } else if (!payment) {
        const common = ["consultation", "check-up", "filling", "root canal", "crown"].map((k) => priced.filter((t) => treatmentFits(k, t.data)).sort((x, y) => x.data.price - y.data.price)[0]).filter((t): t is Rec<Treatment> => !!t);
        cards.push(priceCard(w, [...new Set(common)], hi ? "आम इलाज की कीमतें" : "Common treatments", false));
        reply = hi ? "आम इलाज की कीमतें नीचे हैं। पूरी सूची इस पेज पर है।" : "Here are prices for the most common treatments. The full price list is on this page, and the dentist confirms the cost after looking.";
      }
      if (payment) {
        const pay = faqs(`${text} pay payment emi instalment insurance card upi`).slice(0, 2);
        if (pay.length) {
          cards.push(faqCard(pay));
          reply = reply ? `${reply} ${pay[0]!.a}` : pay[0]!.a;
        } else if (!reply) return handOff();
      }
      const t0 = cards.find((c): c is PriceCard => c.type === "price")?.items[0];
      return done(reply, cards, hi ? ["कल शाम को समय चाहिए"] : [word && word !== "consultation" && word !== "check-up" ? `What is ${withArticle(word)}?` : "What is a root canal?", "Book a consultation", "Estimate for tooth 36"], { topic: payment && !word ? "payment" : "price", ...(t0 ? { treatment_id: t0.id } : {}) });
    }

    case "explain": {
      const category = read.word ? WORD_CATEGORY[read.word] : null;
      const note = site.explain.find((x) => x.category === category);
      if (!note) return handOff();
      const items = priced.filter((t) => t.data.category === category || (read.word ? treatmentFits(read.word, t.data) : false));
      const reply = hi && note.hi ? note.hi : note.text;
      const card: Card = {
        type: "explain",
        category: note.category,
        category_label: CATEGORY_LABEL[note.category] ?? note.category,
        title: hi ? `${read.word} आसान शब्दों में` : `${read.word ? read.word[0]!.toUpperCase() + read.word.slice(1) : "This treatment"}, in plain words`,
        text: note.text,
        hi: note.hi,
        treatments: items.map((t) => ({ id: t.id, name: t.data.name, price_label: money(t.data.price) })),
        actions: items.length ? [{ kind: "estimate", label: "Get an estimate", treatment_ids: [items[0]!.id] }] : [],
      };
      return done(reply, [card], hi ? ["कल शाम को समय चाहिए"] : [`How much is ${withArticle(read.word ?? "treatment")}?`, "Book a consultation"], { topic: "explain", lang: hi && note.hi ? "hi" : "en", ...(items[0] ? { treatment_id: items[0].id } : {}) });
    }

    case "nervous": {
      const f = faqs(`${text} nervous scared anxious`);
      const reply = hi
        ? "डर लगना आम बात है। बुकिंग के समय बता दें: डॉक्टर हर कदम पहले समझाएँगे, और आप कभी भी रुकने को कह सकते हैं।"
        : (f[0]?.a ?? "Lots of people feel nervous about the dentist. Mention it when you book: the dentist will explain each step before starting, and you can ask to pause at any time.");
      return done(reply, f.length ? [faqCard(f)] : [], hi ? ["कल शाम को समय चाहिए"] : ["Book a consultation", "What happens at a consultation?"], { topic: "nervous" });
    }

    case "visit":
    case "book": {
      let route = topic === "visit" ? read.route : null;
      // No such specialist here: the first visit is a consultation with whoever is free.
      if (route?.specialty && !res.providers.some((p) => p.data.specialty === route!.specialty)) route = visitRoute("which dentist");
      let t: Rec<Treatment> | null = null;
      let instead: string | null = null;
      if (route) t = visitTreatment(route.visit, res.treatments, clinic);
      else {
        let b = bookableFor(w, read.word);
        if (!read.word && ctxTreatment) {
          // A treatment carried over from a price or explain answer is booked only if patients may book it themselves; otherwise it starts with a consultation.
          const ok = bookable(res.treatments, clinic).some((x) => x.id === ctxTreatment.id);
          b = ok ? { t: ctxTreatment, route: null, instead: null } : bookableFor(w, Object.keys(WORD_CATEGORY).find((k) => treatmentFits(k, ctxTreatment.data)) ?? "consultation");
        }
        t = b.t;
        route = b.route;
        instead = b.instead;
        if (!t) t = visitTreatment("consultation", res.treatments, clinic);
      }
      if (!t) return handOff();
      const spec = route?.specialty ? res.providers.find((p) => p.data.specialty === route.specialty) : undefined;
      // The dentist from the last turn stays, but a visiting consultant only for their own kind of visit.
      const kept = topic === "book" && !read.word && ctx.provider_id ? res.providers.find((p) => p.id === ctx.provider_id) : undefined;
      const keepDentist = kept && (kept.data.kind !== "visiting" || visitTreatment(visitFor(kept.data.specialty), res.treatments, clinic)?.id === t.id) ? kept.id : null;
      const providerId = spec?.id ?? keepDentist ?? null;
      const f = await freeTimes(w, t, { day: when.day, after: when.after ?? (topic === "book" && !day && ctx.after ? ctx.after : null), window: when.window ?? (topic === "book" && !day && ctx.window ? ctx.window : null), at: when.at, provider_id: providerId });
      const dentist = providerId ? { id: providerId, name: dentistName(w, providerId) } : null;
      const cards: Card[] = [];
      let reply = bookReply(w, t, f, when.window);
      if (route && topic === "visit") {
        const p = spec ?? null;
        const next = f.slots[0] ? slotOption(f.slots[0], today, dentistName(w, f.slots[0].provider_id), t.id) : null;
        const visiting = p?.data.kind === "visiting";
        const vd = visiting ? visitingDays(p?.data.hours) : { days: [], label: "" };
        if (p) {
          const card: DentistCard = {
            type: "dentist",
            id: p.id,
            name: p.data.name,
            specialty: p.data.specialty ?? "",
            specialty_label: specialtyLabel(p.data.specialty),
            kind: visiting ? "visiting" : "in_house",
            days_label: vd.label,
            visit: { treatment_id: t.id, name: t.data.name, duration_label: `${t.data.duration} min`, price_label: money(t.data.price) },
            reason: hi ? route.reason_hi : route.reason,
            next,
            note: hi ? "यह निदान नहीं है। डॉक्टर देखकर ही बताएँगे कि क्या करना है।" : "This isn't a diagnosis. The dentist will look and tell you what's needed.",
            actions: next ? [{ kind: "book", label: hi ? `${next.time_label} बुक करें` : bookLabel(next), treatment_id: t.id, start: next.start, provider_id: next.provider_id }] : [],
          };
          cards.push(card);
        }
        const who = p ? (hi ? `${p.data.name} से मिलें` : ` At ${brand.name}, that's ${p.data.name}${visiting && vd.days.length ? `, who sees patients on ${andList(vd.days.map((d) => DAYS_PLURAL[d] ?? d))}` : ""}.`) : "";
        reply = hi
          ? `${route.reason_hi} ${p ? `${who}। ` : ""}${next ? `सबसे जल्दी खाली समय: ${dayHi(next.date, today)} ${timeHi(next.time)}।` : "अगले दो हफ़्तों में कोई समय खाली नहीं है।"} यह निदान नहीं है, डॉक्टर देखकर ही बताएँगे कि क्या करना है।`
          : `${route.reason}${who} ${next ? `The earliest free time for ${withArticle(t.data.name)} is ${atLabel(next)}.` : "There's nothing free in the next two weeks, so message us and the front desk will fit you in."} This isn't a diagnosis: the dentist will look and tell you what's needed.`;
      } else if (instead && !hi) {
        reply = `${instead[0]!.toUpperCase()}${instead.slice(1)} starts with ${withArticle(t.data.name)}, so these are times for that${spec ? ` with ${spec.data.name}` : ""}. ${reply}`;
      }
      cards.push(slotsCard(w, t, f, dentist));
      if (topic === "visit") cards.push(photoCard(lang));
      if (!f.slots.length) cards.push(handoff(w.contact, lang, brand.name));
      const context: AskContext = { topic, treatment_id: t.id, ...(providerId ? { provider_id: providerId } : {}), ...(f.day ? { day: f.day } : {}), ...(when.window ? { window: when.window } : {}), ...(when.after ? { after: when.after } : {}) };
      return done(reply, cards, hi ? ["कल शाम को समय चाहिए", "अगले हफ़्ते समय चाहिए"] : ["Another day", "Any evening times?", `How much is ${withArticle(t.data.name)}?`], context, f.slots.length > 0);
    }

    case "hours": {
      const now = nowOf(env);
      const open = openState(clinic.hours, now);
      const card: HoursCard = { type: "hours", open_now: open.open_now, label: open.label, days: hoursDays(clinic.hours), text: hoursText(clinic.hours), contact: w.contact, actions: [...(w.contact.maps ? [{ kind: "link" as const, label: hi ? "नक़्शे पर देखें" : "Directions", href: w.contact.maps }] : []), ...contactActions(w.contact, lang)] };
      const f = faqs();
      const cards: Card[] = [card];
      if (f.length && f[0]!.score >= 2 && /park|parking|reach|bus|metro|landmark|wheelchair|lift/i.test(text)) cards.push(faqCard(f));
      const openHi = open.open_now ? `अभी खुला है, ${timeHi(open.until!.slice(11, 16))} तक।` : open.next ? `अभी बंद है। ${dayHi(open.next.slice(0, 10), today)} ${timeHi(open.next.slice(11, 16))} खुलेगा।` : "अभी बंद है।";
      const lead = cards.length > 1 ? `${(cards[1] as FaqCard).items[0]!.a} ` : "";
      const named = WEEK_WORDS.find(([, re]) => re.test(text))?.[0];
      const sessions = named ? (clinic.hours[named] ?? []) : [];
      const dayLine = named ? (sessions.length ? `On ${DAYS_PLURAL[named]} we're open ${andList(sessions.map(([x, y]) => `${formatTime(x)} to ${formatTime(y)}`))}. ` : `We're closed on ${DAYS_PLURAL[named]}. `) : "";
      const reply = hi ? `${openHi} समय: ${hoursHi(clinic.hours)}।${business.address ? ` पता: ${business.address}।` : ""}` : `${lead}${dayLine}${open.label}.${named || lead ? "" : ` Our hours: ${hoursText(clinic.hours)}.`}${business.address ? ` We're at ${business.address}.` : ""}`;
      return done(reply, cards, hi ? ["कल शाम को समय चाहिए"] : ["Book a check-up", "Is there parking?"], { topic: "hours" });
    }

    case "language": {
      // "Explain in Hindi" after a treatment: the clinic's own Hindi line for it.
      const category = ctxTreatment?.data.category ?? null;
      const note = category ? site.explain.find((x) => x.category === category && x.hi) : undefined;
      const hiDraft = (d: Draft): Draft => ({ ...d, lang: "hi", context: { ...d.context, lang: "hi" } });
      if (note) {
        const items = priced.filter((t) => t.data.category === note.category);
        const card: Card = {
          type: "explain",
          category: note.category,
          category_label: CATEGORY_LABEL[note.category] ?? note.category,
          title: `${ctxTreatment!.data.name}, आसान शब्दों में`,
          text: note.text,
          hi: note.hi,
          treatments: items.map((t) => ({ id: t.id, name: t.data.name, price_label: money(t.data.price) })),
          actions: items.length ? [{ kind: "estimate", label: "ख़र्च का अंदाज़ा", treatment_ids: [items[0]!.id] }] : [],
        };
        return hiDraft(done(`${note.hi} यह सामान्य जानकारी है, निदान नहीं: डॉक्टर देखकर ही बताएँगे कि क्या ज़रूरी है।`, [card], ["कल शाम को समय चाहिए", "दाँत में दर्द है"], { topic: "explain", treatment_id: ctxTreatment!.id }));
      }
      return hiDraft(
        done(
          `ज़रूर, हिंदी में बात करते हैं। अपनी बात अपने शब्दों में लिखें: दाँत में दर्द, किसी इलाज का ख़र्च, या खाली समय। मैं डॉक्टर नहीं हूँ, इसलिए निदान नहीं करूँगा; ज़रूरी लगे तो ${brand.name} की टीम से बात करवा दूँगा।`,
          [],
          ["दाँत में दर्द है", "रूट कैनाल क्या होता है?", "कल शाम को समय चाहिए"],
          { topic: "language" },
        ),
      );
    }

    default: {
      if (/\b(photo|photos|picture|pic|image|selfie)\b|फ़ोटो|फोटो|तस्वीर/i.test(text))
        return done(hi ? "फ़ोटो भेजें, डॉक्टर देखकर WhatsApp पर जवाब देंगे। यह निदान नहीं है।" : "Send a photo and a dentist will look and reply on WhatsApp. It isn't a diagnosis: if it needs a closer look, they'll suggest a visit.", [photoCard(lang)], hi ? [] : ["Book a consultation"], { topic: "photo" });
      const f = faqs();
      if (f.length) return done(f[0]!.a, [faqCard(f)], hi ? [] : ["Book a check-up", "See the prices"], { topic: "faq" });
      return handOff();
    }
  }
}

// ---------- CA OS ----------

const CRORE = 1e9;
const LAKH = 1e7;
const KINDS = ENTITIES.client!.fields.find((f) => f.key === "kind")!.options ?? [];
const isBusiness = (p: Partial<CaProfile>) => p.entity !== "individual" || (p.turnover ?? 0) > 0;
/** Between these turnovers a tax audit depends on more than turnover (cash, profession), so we ask. */
const auditOpen = (p: Partial<CaProfile>) => isBusiness(p) && (p.turnover ?? 0) > 50 * LAKH && (p.turnover ?? 0) <= 10 * CRORE;
/** Whether the dates assume a tax audit: when they said so, or above ₹10 crore. */
const taxAudit = (p: Partial<CaProfile>) => isBusiness(p) && (p.audit === "yes" || (p.turnover ?? 0) > 10 * CRORE);

function profileLabels(p: CaProfile) {
  return {
    ...p,
    entity_label: optionLabel(KINDS, p.entity ?? ""),
    turnover_label: p.turnover === 0 ? "Salary only" : p.turnover ? `About ${moneyShort(p.turnover)} a year` : "",
    gst_label: p.gst === "monthly" ? "GST every month" : p.gst === "qrmp" ? "GST every quarter (QRMP)" : p.gst === "none" ? "Not registered for GST" : p.gst === "yes" ? "Registered for GST" : "",
    tds_label: p.tds ? "Deducts TDS" : p.tds === false ? "No TDS" : "",
    tax_audit: taxAudit(p),
  };
}

function nextQuestion(p: Partial<CaProfile>): string | null {
  if (!p.entity) return "entity";
  if (p.gst === undefined || p.gst === null || p.gst === "yes") return "gst";
  const salaried = p.entity === "individual" && p.gst === "none";
  if ((p.turnover === undefined || p.turnover === null) && !salaried) return "turnover";
  if (auditOpen(p) && !p.audit) return "audit";
  if ((p.tds === undefined || p.tds === null) && !(salaried && !p.turnover)) return "tds";
  return null;
}

const QUESTIONS: Record<string, { q: (p: Partial<CaProfile>) => string; chips: (p: Partial<CaProfile>) => string[] }> = {
  entity: { q: () => "To list your dates: do you file as an individual, a proprietorship, a partnership, an LLP or a company?", chips: () => ["Individual", "Proprietorship", "Partnership", "LLP", "Company"] },
  gst: {
    q: (p) => (p.gst === "yes" ? "Do you file GST every month, or every quarter (QRMP)?" : "Are you registered for GST? If you are, do you file every month or every quarter (QRMP)?"),
    chips: (p) => (p.gst === "yes" ? ["GST monthly", "GST quarterly (QRMP)"] : ["GST monthly", "GST quarterly (QRMP)", "Not registered for GST"]),
  },
  turnover: { q: () => "Roughly what's your turnover in a year?", chips: (p) => ["Under ₹1 crore", "₹1 crore to ₹2 crore", "₹2 crore to ₹5 crore", "Over ₹5 crore", ...(p.entity === "individual" ? ["Salary only"] : [])] },
  audit: { q: () => "Do your accounts have a tax audit? It changes some of the dates.", chips: () => ["Yes, we have a tax audit", "No tax audit", "Not sure"] },
  tds: { q: () => "Do you deduct TDS, for example on rent, salaries or contractors' bills?", chips: () => ["Yes, we deduct TDS", "No TDS"] },
};

async function complianceFor(env: Env, p: CaProfile, today: string): Promise<ComplianceCard> {
  const L = profileLabels(p);
  const registered = p.gst === "monthly" || p.gst === "qrmp";
  const services = ["itr", "advance_tax", ...(registered ? ["gst"] : []), ...(registered && (p.turnover ?? 0) > 2 * CRORE ? ["gstr9"] : []), ...(p.tds ? ["tds"] : []), ...(L.tax_audit ? ["tax_audit"] : []), ...(p.entity === "company" || p.entity === "llp" ? ["roc"] : [])];
  // The quarterly GSTR-3B date depends on the visitor's state, which we don't know: it's shown as the 22nd, with both dates explained.
  const c: ClientLike = { id: "site", name: "", kind: p.entity ?? "individual", services, gstins: registered ? [{ gstin: "24AAAAA0000A1Z0", filing: p.gst! }] : [], audit: L.tax_audit };
  const end = addDays(today, 90);
  const items: DueDate[] = [];
  for (let ym = today.slice(0, 7); ym <= end.slice(0, 7); ym = addDays(`${ym}-28`, 7).slice(0, 7))
    for (const d of dueInMonth(c, ym)) if (d.due >= today && d.due <= end) items.push(dueDate(d, today, /GSTR-3B \(quarterly\)/.test(d.form) ? "The 22nd or the 24th, depending on your state" : ""));
  items.sort((x, y) => x.due.localeCompare(y.due));
  const notes = ["These are the standard dates. The government sometimes extends them, and we tell our clients when it does.", "Advance tax applies when your tax for the year, after TDS, is ₹10,000 or more."];
  if (L.tax_audit && p.audit !== "yes") notes.push("With a turnover over ₹10 crore a tax audit applies, so these dates assume one.");
  if (!L.tax_audit && auditOpen(p)) notes.push("If your accounts need a tax audit, the income tax return is due on 31 October instead of 31 July, and the audit report by 30 September. We confirm which applies when we see your accounts.");
  if (p.gst === "qrmp") notes.push(`The quarterly GSTR-3B is due on the 22nd for businesses registered in ${andList([...QRMP_22].map((x) => stateName(x)))}, and on the 24th everywhere else.`);
  if (p.gst === "qrmp" && (p.turnover ?? 0) > 5 * CRORE) notes.push("The quarterly (QRMP) scheme is for turnovers up to ₹5 crore.");
  return {
    type: "compliance",
    title: "Your due dates for the next three months",
    profile: L,
    items,
    notes,
    actions: [
      { kind: "lead", label: "Remind me of these dates", lead: "remind", message: "Please remind me of my due dates.", details: { entity: p.entity, turnover: p.turnover, gst: p.gst, tds: p.tds, audit: p.audit ?? null } },
      { kind: "lead", label: "Have us file them", lead: "become_client", message: "I'd like you to handle my filings.", details: { entity: p.entity, turnover: p.turnover, gst: p.gst, tds: p.tds, audit: p.audit ?? null } },
    ],
  };
}

function profileSentence(p: CaProfile): string {
  const entity = optionLabel(KINDS, p.entity ?? "").toLowerCase();
  const bits = [p.gst === "monthly" ? "filing GST every month" : p.gst === "qrmp" ? "filing GST every quarter" : "not registered for GST", p.tds ? "with TDS" : ""].filter(Boolean);
  return `${entity === "llp" ? "an LLP" : entity === "huf" ? "an HUF" : `${a(entity)} ${entity}`} ${bits.join(", ")}`;
}

export async function askCa(env: Env, site: SiteContent, text: string, ctx: AskContext): Promise<Draft> {
  const today = todayOf(env);
  const [business, brand] = await Promise.all([businessOf(env), brandOf(env)]);
  const contact = contactOf(business, site);
  const lang: Lang = "en";
  const base: AskContext = { lang, turns: (ctx.turns ?? 0) + 1 };
  const done = (reply: string, cards: Card[], suggestions: string[], context: AskContext, answered = true): Draft => ({ reply, cards, suggestions, context: { ...base, ...context }, answered, lang });
  const handOff = () => done(handoffReply(contact, "en", brand.name), [handoff(contact, "en", brand.name)], ["What do I need to file?", "Check a GSTIN", "What are your fees?"], { topic: "handoff" }, false);
  const read = readCa(text);
  const said = readCaProfile(text, ctx.asked);
  const continuing = ctx.topic === "compliance" && (Object.keys(said).length > 0 || /^\s*(yes|no|yeah|nope|haan|nahi)\b/i.test(text));
  const topic = continuing && ["other", "compliance", "client", "fees"].includes(read.topic) ? "compliance" : read.topic;

  switch (topic) {
    case "notice": {
      const tidy = tidyNotice(text);
      const { out: found } = await runTask(env, noticeTask, { text: tidy, today });
      // "I got a GST notice": the department is named even when no form is.
      const named = found.authority === "Other" ? (/\bgst\b/i.test(text) ? "GST" : /\bincome[- ]?tax\b|\bitr\b/i.test(text) ? "Income tax" : null) : null;
      const s = named ? { ...found, authority: named as typeof found.authority, form: `${named} notice` } : found;
      const about = noticeAbout(s.form, s.authority);
      const days = s.reply_by ? daysBetween(today, s.reply_by) : null;
      const card: NoticeCard = {
        type: "notice",
        authority: s.authority,
        form: s.form,
        about,
        period: s.period,
        demand: s.demand ? { amount: s.demand, label: money(s.demand) } : null,
        reply_by: s.reply_by,
        reply_by_label: s.reply_by ? formatDate(s.reply_by, { weekday: true }) : "",
        days_left: days,
        days_label: days === null ? "" : days < 0 ? `${-days} ${days === -1 ? "day" : "days"} ago` : days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`,
        summary: s.summary,
        note: "This says what kind of notice it is. It isn't advice on the reply: a partner reads every notice we handle.",
        actions: [
          { kind: "lead", label: "Ask us to handle this notice", lead: "notice", message: `${s.form}${s.period ? ` for ${s.period}` : ""}${s.reply_by ? `, reply by ${formatDate(s.reply_by)}` : ""}`, details: { form: s.form, authority: s.authority, period: s.period, reply_by: s.reply_by, demand: s.demand } },
          ...contactActions(contact),
        ],
      };
      const due = s.reply_by ? (days !== null && days < 0 ? ` The reply date on it, ${formatDate(s.reply_by)}, has passed, so it needs attention now.` : ` The reply is due by ${formatDate(s.reply_by, { weekday: true })}, ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}.`) : " The notice itself gives the date the reply is due.";
      const formPart = s.form === "Notice" || /notice$/i.test(s.form) ? "" : `${s.form}, `;
      const reply = `This looks like ${formPart}${about}.${s.demand ? ` It mentions a demand of ${money(s.demand)}.` : ""}${due} We can handle the reply for you.`;
      return done(reply, [card], ["What do I need to file?", "What are your fees?"], { topic: "notice" });
    }

    case "bill": {
      const { out: x, provider } = await runTask(env, docTask, { text, own: [] });
      const card = billCard(x, provider === "model" ? "model" : "rules", true);
      const what = x.kind === "credit_note" ? "a credit note" : x.kind === "debit_note" ? "a debit note" : "a tax invoice";
      const sum = (x.taxable ?? 0) + (x.cgst ?? 0) + (x.sgst ?? 0) + (x.igst ?? 0);
      const reply = `This is ${what}${x.party ? ` from ${x.party}` : ""}${x.date ? ` dated ${formatDate(x.date)}` : ""}${x.total ? ` for ${money(x.total)}` : ""}.${card.adds_up === true ? " The taxable value and the tax add up to the total." : card.adds_up === false ? ` The taxable value and the tax come to ${money(sum)}, not ${money(x.total)}.` : ""}${card.gstin_valid === false ? " The GSTIN on it doesn't pass the check, so it may have a typo." : ""} Our clients send bills like this to us and we check every one.`;
      return done(reply, [card], ["Check a GSTIN", "Become a client"], { topic: "bill" });
    }

    case "gstin": {
      if (!read.gstins.length) return done("Type or paste the GSTIN, the 15-character GST number, and we'll check it.", [], [], { topic: "gstin" });
      const cards = read.gstins.slice(0, 3).map(gstinCard);
      const g = cards[0]!;
      const reply = g.valid
        ? `${g.gstin} is a correctly formed GSTIN. It's registered in ${g.state}, and the PAN in it is ${g.pan}, held by ${g.holder === "Individual" ? "an individual" : g.holder === "Unknown" ? "an unknown kind of holder" : `a ${lowerFirst(g.holder)}`}. This check can't show whether the registration is active: the GST portal's search does.`
        : `${g.gstin} isn't a valid GSTIN. ${g.problem}`;
      return done(cards.length > 1 ? `${reply} The others are below.` : reply, cards, ["What do I need to file?", "I got a GST notice"], { topic: "gstin" });
    }

    case "dates": {
      const items = (await genericDates(env, { from: today, to: addDays(today, 365), form: read.form })).slice(0, 3);
      if (!items.length) return handOff();
      const card: ComplianceCard = { type: "compliance", title: `When ${items[0]!.form.replace(/ \(.*\)$/, "")} is due`, profile: null, items, notes: ["These are the standard dates. The government sometimes extends them."], actions: [{ kind: "ask", label: "My own dates", message: "What do I need to file?" }] };
      const [d1, d2] = items;
      const reply = `${d1!.form} for ${d1!.period} is due on ${d1!.due_label}${d1!.who ? ` (${lowerFirst(d1!.who)})` : ""}.${d2 ? ` After that, ${d2.form} for ${d2.period} is due on ${d2.due_label}.` : ""} These are the standard dates; the government sometimes extends them.`;
      return done(reply, [card], ["What do I need to file?", "Remind me of my dates"], { topic: "dates" });
    }

    case "compliance": {
      const profile: Partial<CaProfile> = { ...(ctx.profile ?? {}), ...said };
      const ask = nextQuestion(profile);
      if (ask) {
        const q = QUESTIONS[ask]!;
        return done(q.q(profile), [], q.chips(profile), { topic: "compliance", profile, asked: ask });
      }
      const full: CaProfile = { entity: profile.entity ?? "individual", turnover: profile.turnover ?? 0, gst: profile.gst ?? "none", tds: profile.tds ?? false, audit: profile.audit ?? null };
      const card = await complianceFor(env, full, today);
      const next = card.items[0];
      const reply = `Here are your due dates for the next three months, as ${profileSentence(full)}.${next ? ` The first is ${next.form} for ${next.period}, on ${next.due_label}.` : ""} These are the standard dates; the government sometimes extends them.`;
      return done(reply, [card], ["Remind me of these dates", "What are your fees?"], { topic: "compliance_done", profile: full });
    }

    case "client":
      return done(
        "Leave your name and number, and tell us a little about your business. We'll call you to talk it through.",
        [{ type: "lead", lead: "become_client", state: "ask", title: "Become a client", text: "We'll call you back to understand your work and quote a fee.", actions: [{ kind: "lead", label: "Call me back", lead: "become_client", message: text.slice(0, 500), details: {} }] }],
        ["What do I need to file?", "What are your fees?"],
        { topic: "client" },
      );

    case "fees":
    case "services": {
      const items = serviceItems(site);
      if (!items.length) return handOff();
      const q = new Set(words(text));
      const hit = topic === "services" ? items.map((s) => ({ s, n: words(`${s.name} ${s.about}`).filter((x) => q.has(x)).length })).sort((x, y) => y.n - x.n)[0] : undefined;
      const priced = items.some((s) => s.from_fee);
      const reply =
        hit && hit.n > 0
          ? `Yes, we handle ${lowerFirst(hit.s.name)}. ${hit.s.about}${hit.s.from_fee ? ` ${hit.s.from_label}.` : ""}`
          : topic === "fees"
            ? priced
              ? "Our fees start from the amounts below. We confirm the fee after a short call about your work."
              : "We quote after a short call about your work. Leave your number and we'll call you."
            : "Here's what we do for our clients.";
      return done(reply, [{ type: "services", items, note: "Fees depend on the volume of work. We confirm them in writing before starting.", actions: [{ kind: "lead", label: "Get a quote", lead: "become_client", message: "I'd like a quote.", details: {} }] }], ["What do I need to file?", "Become a client"], { topic });
    }

    case "portal":
      return done("Clients have their own page, with their upload link, due dates and invoices. Enter your mobile number and we'll send the link on WhatsApp.", [handoff(contact, "en", brand.name, "Enter your mobile number and we'll send your page's link on WhatsApp.", [{ kind: "me", label: "Get my page" }])], ["What do I need to file?"], { topic: "portal" });

    default: {
      const f = matchFaqs(text, site.faqs);
      if (f.length) return done(f[0]!.a, [faqCard(f)], ["What do I need to file?", "Check a GSTIN"], { topic: "faq" });
      return handOff();
    }
  }
}

export function gstinCard(raw: string): GstinCard {
  const g = raw.toUpperCase();
  const c = checkGstin(g);
  const state = c.state ?? (/^\d{2}/.test(g) ? g.slice(0, 2) : "");
  return { type: "gstin", gstin: g, valid: c.ok, problem: c.problem ?? "", state_code: c.ok ? state : "", state: c.ok ? stateName(state) : "", pan: c.pan ?? "", holder: c.pan ? panHolder(c.pan) : "", note: "This checks the format, the state code and the check digit. Whether the registration is active is shown on the GST portal." };
}

export function billCard(x: { kind: string | null; party: string | null; gstin: string | null; number: string | null; date: string | null; taxable: number | null; cgst: number | null; sgst: number | null; igst: number | null; total: number | null }, by: string, read: boolean): BillCard {
  const mm = (n: number | null): Money | null => (n === null || n === undefined ? null : { amount: n, label: money(n) });
  const sum = (x.taxable ?? 0) + (x.cgst ?? 0) + (x.sgst ?? 0) + (x.igst ?? 0);
  const adds = x.total !== null && x.taxable !== null ? Math.abs(sum - x.total) <= 100 : null;
  const notes: string[] = [];
  if (adds === false) notes.push("The taxable value plus the tax doesn't match the total.");
  if (x.gstin && !checkGstin(x.gstin).ok) notes.push("The GSTIN doesn't pass the check digit test.");
  if (!read) notes.push("Nothing could be read from it here.");
  return {
    type: "bill",
    read,
    read_by: by,
    kind: x.kind ?? "",
    kind_label: x.kind ? optionLabel(DOC_KINDS, x.kind) : "",
    party: x.party ?? "",
    gstin: x.gstin ?? "",
    gstin_valid: x.gstin ? checkGstin(x.gstin).ok : null,
    number: x.number ?? "",
    date: x.date ?? "",
    date_label: x.date ? formatDate(x.date) : "",
    taxable: mm(x.taxable),
    cgst: mm(x.cgst),
    sgst: mm(x.sgst),
    igst: mm(x.igst),
    total: mm(x.total),
    adds_up: adds,
    notes,
    actions: [{ kind: "lead", label: "Have us check your bills every month", lead: "become_client", message: "I'd like you to check my bills.", details: {} }],
  };
}

// ---------- Event OS ----------

const PER_PLATE = /(?:₹|rs\.?|inr)?\s*([\d,]{3,6})\s*(?:per|a|\/)\s*(?:plate|head|person|guest)/i;

/** Event OS: the Hindi words people plan with, in English, so the same rules read "जयपुर में शादी, 300 मेहमान" (answers stay in English for now). */
const EVENTS_HI: [RegExp, string][] = [
  [/शादी|विवाह/g, "wedding"],
  [/सगाई/g, "engagement"],
  [/रिसेप्शन/g, "reception"],
  [/जन्मदिन/g, "birthday"],
  [/संगीत/g, "sangeet"],
  [/मेहं?दी|मेहन्दी/g, "mehendi"],
  [/हल्दी/g, "haldi"],
  [/मेहमानों|मेहमान|गेस्ट|लोगों|लोग/g, "guests"],
  [/लाख/g, "lakh"],
  [/प्लानर से बात|किसी से बात/g, "talk to a planner"],
  [/प्रपोज़ल|प्रपोजल|कोटेशन/g, "proposal"],
  [/तारीख़|तारीख/g, "date"],
  [/आइडिया|आईडिया/g, "ideas"],
  [/जनवरी/g, "January"],
  [/फ़रवरी|फरवरी/g, "February"],
  [/मार्च/g, "March"],
  [/अप्रैल/g, "April"],
  [/जुलाई/g, "July"],
  [/अगस्त/g, "August"],
  [/सितंबर|सितम्बर/g, "September"],
  [/अक्टूबर/g, "October"],
  [/नवंबर|नवम्बर/g, "November"],
  [/दिसंबर|दिसम्बर/g, "December"],
  [/जयपुर/g, "Jaipur"],
  [/उदयपुर/g, "Udaipur"],
  [/जोधपुर/g, "Jodhpur"],
  [/पुष्कर/g, "Pushkar"],
  [/जैसलमेर/g, "Jaisalmer"],
  [/ में /g, " in "],
];

export async function askEvents(env: Env, site: SiteContent, said: string, ctx: AskContext): Promise<Draft> {
  const text = /[\u0900-\u097f]/.test(said) ? EVENTS_HI.reduce((t, [re, en]) => t.replace(re, en), said) : said;
  const today = todayOf(env);
  const [business, brand] = await Promise.all([businessOf(env), brandOf(env)]);
  const contact = contactOf(business, site);
  const lang: Lang = "en";
  const base: AskContext = { lang, turns: (ctx.turns ?? 0) + 1 };
  const done = (reply: string, cards: Card[], suggestions: string[], context: AskContext, answered = true): Draft => ({ reply, cards, suggestions, context: { ...base, ...context }, answered, lang });
  const handOff = () => done(handoffReply(contact, "en", brand.name), [handoff(contact, "en", brand.name)], ["Plan a wedding for 300 guests", "Are you free on 14 February?", "Show me decor ideas"], { topic: "handoff" }, false);
  // "Show me Pastel garden" names a look, not a show.
  const themeHit = site.themes.find((t) => text.toLowerCase().includes(t.name.toLowerCase())) ?? null;
  const { out: f0 } = await runTask(env, enquiryTask, { text: text.replace(/\bshow (me|us)\b/gi, " "), today });
  const plate = PER_PLATE.exec(text);
  const perPlate = plate ? Number(plate[1]!.replace(/,/g, "")) * 100 : null;
  const f = { ...f0, budget: perPlate && f0.budget === perPlate ? null : f0.budget, date: f0.date && f0.date < today ? null : f0.date };
  const prior = ctx.facts ?? {};
  const facts = { event_type: f.event_type ?? prior.event_type ?? null, date: f.date ?? prior.date ?? null, city: f.city ?? prior.city ?? null, guests: f.guests ?? prior.guests ?? null, budget: f.budget ?? prior.budget ?? null };
  let topic: string = readEvents(text, f);
  if (topic === "other" && (ctx.topic === "plan" || ctx.topic === "budget") && (f.date || f.guests || f.budget || f.city)) topic = ctx.topic === "budget" && !f.date ? "budget" : "plan";
  // "Simple decor" after a budget is the same budget, simpler.
  if (ctx.topic === "budget" && facts.guests && /\b(simple|classic|premium|luxury|minimal|basic|lavish|grand)\b/i.test(text)) topic = "budget";
  if (/\b(proposal|quote|quotation|go ahead|get started|book (you|your team))\b/i.test(text) && !f.date && !f.guests) topic = "proposal";
  if (topic === "other" && /\b(date|dates|free|available|availability)\b/i.test(text)) topic = "availability";
  if (themeHit) topic = "ideas";
  // "Talk to a planner": a planner calls them back (the enquiry form), or they call or message now.
  if (/\b(talk|speak|chat)\b.{0,20}\b(planner|person|someone|somebody|human|team|agent|manager)\b|\bcall (me|us) back\b|\bcall ?back\b/i.test(text) && !f.date && !f.guests) topic = "person";
  const items = await packagesOf(env);
  const ctxOut = (t: string): AskContext => ({ topic: t, facts });
  // A question the site's FAQs answer word for word ("Do you plan destination weddings?") beats a plan.
  const strong = matchFaqs(text, site.faqs).filter((x) => x.score >= 4);
  if (strong.length && !f.date && !f.guests && !f.budget && ["plan", "other", "portfolio"].includes(topic)) return done(strong[0]!.a, [faqCard(strong)], ["Plan a wedding for 300 guests", "Are you free on 14 February?"], ctxOut("faq"));

  const availability = async (date: string) => {
    const booked = new Set(await bookedDates(env, addDays(date, -7), addDays(date, 7)));
    const near = Array.from({ length: 15 }, (_, i) => addDays(date, i - 7)).filter((d) => d !== date && d >= today && !booked.has(d));
    near.sort((x, y) => Math.abs(daysBetween(date, x)) - Math.abs(daysBetween(date, y)));
    return { free: !booked.has(date), nearby: near.slice(0, 3).sort() };
  };
  const prefill = (message: string, fns: string[] = []): EnquiryPrefill => ({ event_type: facts.event_type, date: facts.date, city: facts.city, guests: facts.guests, budget: facts.budget, functions: fns, message: message.slice(0, 1000) });

  switch (topic) {
    case "plan": {
      const type = facts.event_type ?? "other";
      const fns = functionsFor(type, []);
      const guests = facts.guests ?? (type === "wedding" ? 250 : 120);
      const b = budgetFor(items, { guests, functions: fns.map((x) => x.name), type, decor: "classic" });
      const mids = b.lines.map((l) => (l.low + l.high) / 2);
      const total = mids.reduce((s, x) => s + x, 0) || 1;
      const pot = facts.budget ?? Math.round(total);
      const split = b.lines.map((l, i) => {
        const share = mids[i]! / total;
        const amount = Math.round((pot * share) / 100_000) * 100_000;
        return { category: l.category, label: l.label, amount, amount_label: money(amount), share: Math.round(share * 100) / 100 };
      });
      const avail = facts.date ? await availability(facts.date) : null;
      const range = `${moneyShort(b.low)} to ${moneyShort(b.high)}`;
      const budgetNote = !facts.budget
        ? `A plan like this usually costs ${range}.`
        : facts.budget < b.low
          ? `A plan like this usually costs ${range}, so ${moneyShort(facts.budget)} would mean fewer guests, fewer functions or simpler decor.`
          : facts.budget > b.high
            ? `Your budget of ${moneyShort(facts.budget)} is above the usual ${range}, which leaves room for more.`
            : `Your budget of ${moneyShort(facts.budget)} fits a plan like this (usually ${range}).`;
      const missing = [!facts.date && "date", !facts.guests && "guests", !facts.city && "city", !facts.budget && "budget"].filter((x): x is string => !!x);
      const dateLabel = facts.date ? formatDate(facts.date, { weekday: true, long: true }) : "";
      const card: PlanCard = {
        type: "plan",
        title: `A starting plan for your ${eventWord(type)}`,
        event_type: facts.event_type,
        event_label: eventTypeLabel(type),
        date: facts.date,
        date_label: dateLabel,
        city: facts.city,
        guests: facts.guests,
        budget: facts.budget ? { amount: facts.budget, label: moneyShort(facts.budget) } : null,
        functions: fns.map((x) => ({ name: x.name, about: x.about })),
        split,
        estimate: { low: b.low, high: b.high, label: range },
        budget_note: `${budgetNote}${facts.guests ? "" : ` This assumes about ${guests} guests.`}`,
        availability: avail && facts.date ? { date: facts.date, free: avail.free, label: avail.free ? "Free in our calendar" : "We have an event that day" } : null,
        missing,
        actions: [{ kind: "enquiry", label: "Get a proposal", facts: prefill(text, fns.map((x) => x.name)) }, ...(facts.date ? [] : [{ kind: "ask" as const, label: "Check a date", message: "Which dates are free?" }])],
      };
      const intro = `Here's a starting plan for ${a(eventWord(type))} ${eventWord(type)}${facts.city ? ` in ${facts.city}` : ""}${facts.guests ? ` for ${facts.guests} guests` : ""}${facts.date ? ` on ${dateLabel}` : ""}.`;
      const dateLine = avail && facts.date ? (avail.free ? ` ${formatDate(facts.date, { noYear: true })} is free in our calendar.` : ` We already have an event on ${formatDate(facts.date, { noYear: true })}, so a planner will check whether we can take yours too.`) : "";
      const ask = !facts.date ? " Tell us the date and we'll check it." : !facts.guests ? " Tell us roughly how many guests for a closer figure." : "";
      return done(`${intro}${dateLine} ${budgetNote}${ask}`, [card], ["Show me decor ideas", "What does catering cost per plate?", facts.date ? "Get a proposal" : "Are you free on 14 February?"], ctxOut("plan"));
    }

    case "availability": {
      const date = facts.date;
      if (!date) return done("Which date are you thinking of?", [], ["14 February", "Next Saturday"], ctxOut("availability"));
      const avail = await availability(date);
      const label = formatDate(date, { weekday: true, long: true });
      const card: Card = {
        type: "availability",
        date,
        date_label: label,
        free: avail.free,
        label: avail.free ? "Free in our calendar" : "We have an event that day",
        nearby: avail.nearby.map((d) => ({ date: d, label: formatDate(d, { weekday: true, noYear: true }) })),
        actions: [{ kind: "enquiry", label: "Get a proposal", facts: prefill(text) }],
      };
      const reply = avail.free ? `We're free on ${label}. Tell us a little about the event and a planner will send you a proposal.` : `We already have an event on ${label}. A planner can check whether we can take yours too.${avail.nearby.length ? ` These dates nearby are free: ${andList(avail.nearby.map((d) => formatDate(d, { weekday: true, noYear: true })))}.` : ""}`;
      return done(reply, [card], ["Plan a wedding for 300 guests", "What's the budget for 300 guests?"], ctxOut("availability"));
    }

    case "budget": {
      const guests = facts.guests;
      if (!guests) return done("Roughly how many guests are you expecting?", [], ["100 guests", "300 guests", "500 guests"], ctxOut("budget"));
      const decor = /\b(simple|minimal|basic|small|intimate)\b/i.test(text) ? "simple" : /\b(premium|luxury|luxurious|grand|lavish|royal)\b/i.test(text) ? "premium" : "classic";
      const card = budgetCard(items, { guests, per_plate: perPlate, decor, functions: [], type: facts.event_type });
      card.actions = [{ kind: "enquiry", label: "Get a proposal", facts: prefill(text, card.functions) }];
      const reply = `For ${guests} guests over ${card.functions.length} ${card.functions.length === 1 ? "function" : "functions"}, a typical budget is ${card.range_label} (${card.per_guest_label.toLowerCase()}). Here's how it splits.`;
      return done(reply, [card], ["Simple decor", "Premium decor", "Get a proposal"], ctxOut("budget"));
    }

    case "ideas": {
      const card = themeHit ? { ...ideasCard(site, themeHit.name)!, name: themeHit.name, palette: themeHit.palette, lines: themeHit.lines, fallback: false, others: site.themes.filter((x) => x !== themeHit).map((x) => x.name).slice(0, 5) } : ideasCard(site, text);
      if (!card) return handOff();
      card.actions = [{ kind: "enquiry", label: "Plan with this look", facts: prefill(`I like the ${card.name} look.`) }];
      const line = card.lines[0] ? ` ${card.lines[0].replace(/[.]?$/, ".")}` : "";
      return done(`${card.fallback ? "Here's one of our favourite looks" : "Here's a look that fits"}: ${card.name}.${line}`, [card], card.others.slice(0, 3).map((o) => `Show me ${o}`), ctxOut("ideas"));
    }

    case "packages": {
      const section = /cater|food|plate|menu|meal/i.test(text) ? "catering" : /decor|d[eé]cor|flower|mandap/i.test(text) ? "decor" : /venue|lawn|hall|banquet/i.test(text) ? "venue" : /photo|film|video/i.test(text) ? "photography" : /dj|music|band|entertain|sound|light/i.test(text) ? "entertainment" : undefined;
      const groups = packageGroups(items, section);
      if (!groups.length) return handOff();
      const label = groups.length === 1 ? groups[0]!.label.toLowerCase() : "";
      return done(`Here's our price list${label ? ` for ${label}` : ""}. A proposal puts the exact figures together for your event.`, [{ type: "packages", groups, note: "Prices before GST. A proposal sets out exactly what's included.", actions: [{ kind: "enquiry", label: "Get a proposal", facts: prefill(text) }] }], ["What's the budget for 300 guests?", "Show me decor ideas"], ctxOut("packages"));
    }

    case "person": {
      const text2 = "Leave your name and number, and a planner will call you today.";
      const card: LeadCard = { type: "lead", lead: "enquiry", state: "ask", title: "Talk to a planner", text: text2, actions: [{ kind: "enquiry", label: "Ask a planner to call", facts: prefill(text) }] };
      return done(`${text2}${contact.phone_label ? ` Or call or WhatsApp us on ${contact.phone_label}.` : ""}`, [card], ["Show me decor ideas", "Are you free on 14 February?"], ctxOut("person"));
    }

    case "proposal": {
      const card: LeadCard = { type: "lead", lead: "enquiry", state: "ask", title: "Get a proposal", text: "Leave your name and number, and a planner will call you today to put a proposal together.", actions: [{ kind: "enquiry", label: "Get a proposal", facts: prefill(text) }] };
      return done("Leave your name and number, and a planner will call you today to put a proposal together.", [card], ["Show me decor ideas"], ctxOut("proposal"));
    }

    case "portfolio": {
      const all = portfolioItems(site);
      const mine = facts.event_type ? all.filter((p) => p.type === facts.event_type) : all;
      const list = mine.length ? mine : all;
      if (!list.length) return done("We're adding past events here soon. Message us on WhatsApp and we'll share photos.", [handoff(contact, "en", brand.name)], ["Show me decor ideas"], ctxOut("portfolio"), false);
      return done(`Here are some events we've planned${mine.length && facts.event_type ? `: ${eventTypeLabel(facts.event_type).toLowerCase()}s` : ""}.`, [{ type: "portfolio", items: list.slice(0, 8), actions: [{ kind: "enquiry", label: "Plan yours", facts: prefill(text) }] }], ["Plan a wedding for 300 guests", "Show me decor ideas"], ctxOut("portfolio"));
    }

    default: {
      const fq = matchFaqs(text, site.faqs);
      if (fq.length) return done(fq[0]!.a, [faqCard(fq)], ["Plan a wedding for 300 guests", "Are you free on 14 February?"], { ...ctxOut("faq") });
      return handOff();
    }
  }
}

// ---------- The wording (AI on) ----------

async function factsFor(env: Env, site: SiteContent): Promise<string> {
  const lines = site.faqs.map((f) => `Q: ${f.q} A: ${f.a}`);
  const own = serverOf(env).web.facts;
  if (own) lines.push(...(await own(env, site)));
  return lines.join("\n");
}

/** Dental OS: hours, the address, prices and aftercare notes. */
export async function dentalFacts(env: Env, site: SiteContent): Promise<string[]> {
  const lines: string[] = [];
  const [res, clinic, business] = await Promise.all([resources(env), clinicSettings(env), businessOf(env)]);
  lines.push(`Hours: ${hoursText(clinic.hours)}. Address: ${business.address}.`);
  for (const t of res.treatments.filter((x) => x.data.price > 0)) lines.push(`Price: ${t.data.name} ${money(t.data.price)}${t.data.tax ? ` plus ${t.data.tax}% GST` : ""}.`);
  for (const x of site.aftercare) lines.push(`Aftercare (${CATEGORY_LABEL[x.category] ?? x.category}): ${x.text}`);
  return lines;
}

/** CA OS: the services and their fees. */
export async function caFacts(_env: Env, site: SiteContent): Promise<string[]> {
  return serviceItems(site).map((s) => `Service: ${s.name}. ${s.about} ${s.from_label}.`);
}

/** Event OS: the price list. */
export async function eventsFacts(env: Env): Promise<string[]> {
  const lines: string[] = [];
  for (const g of packageGroups(await packagesOf(env))) for (const i of g.items) lines.push(`Price: ${i.name} ${i.price_label}.`);
  return lines;
}

/** Answers whose exact words matter (urgent care, which dentist, aftercare, notices, due dates) keep the rules' wording. */
const KEEP_WORDING = ["urgent", "visit", "aftercare", "notice", "dates", "compliance", "compliance_done", "pcpndt"];

async function polish(env: Env, site: SiteContent, question: string, d: Draft): Promise<Draft> {
  if (!aiLive(env) || KEEP_WORDING.includes(String(d.context.topic))) return d;
  const brand = await brandOf(env);
  const input: SiteReplyInput = { question, draft: d.reply, answered: d.answered, lang: d.lang, business: brand.name, product: product(env).id, guard: serverOf(env).web.guard, facts: await factsFor(env, site) };
  const r = await runTask(env, siteReplyTask(input), input);
  if (r.provider !== "model") return d;
  return { ...d, reply: r.out.reply.trim(), answered: r.out.answered };
}

/** One turn of the website's assistant. */
export async function askSite(env: Env, site: SiteContent, message: string, context: AskContext): Promise<AskResponse> {
  const text = message.slice(0, SITE_LIMITS.message);
  const ask = serverOf(env).web.ask ?? askNobody;
  const draft = await ask(env, site, text, context);
  const d = await polish(env, site, text, draft);
  return { reply: d.reply, cards: d.cards, suggestions: d.suggestions.slice(0, 6), context: d.context, lang: d.lang };
}

/** A product without its own assistant: every question goes to a person. */
async function askNobody(env: Env, site: SiteContent, text: string): Promise<Draft> {
  const [brand, business] = await Promise.all([brandOf(env), businessOf(env)]);
  const lang: Lang = siteLang(text);
  const contact = contactOf(business, site);
  const faqs = matchFaqs(text, site.faqs);
  if (faqs.length) return { reply: faqs[0]!.a, cards: [faqCard(faqs)], suggestions: [], context: { topic: "faq" }, answered: true, lang };
  return { reply: handoffReply(contact, lang, brand.name), cards: [handoff(contact, lang, brand.name)], suggestions: [], context: { topic: "other" }, answered: false, lang };
}

// ---------- The customer area: questions about their own records ----------

const OWN = {
  next: /\b(next|upcoming|when (is|'s) my|my (next )?(appointment|visit|booking)|appointment|visit|booked)\b|अगली|कब है/i,
  cancel: /\b(cancel\w*|can'?t (come|make it)|cannot (come|make it)|not coming)\b|रद्द/i,
  move: /\b(move|reschedul\w*|change (the |my )?(date|time|day)|another (day|time)|postpone|prepone)\b/i,
  money: /\b(owe|due|balance|pay\w*|bill\w*|invoice\w*|outstanding|how much|fees?|money|instal\w*)\b|बिल|बाक़ी|बाकी|कितना/i,
  plan: /\b(plan|treatment plan|progress|next step|what'?s next|remaining)\b|योजना/i,
  aftercare: /\b(aftercare|after care|after|care|eat|avoid|heal\w*|recover\w*|is it normal)\b|के बाद/i,
  rx: /\b(prescription\w*|medicine\w*|tablets?|dose|rx|medication\w*)\b|दवा|पर्चा/i,
  schedule: /\b(when|date|dates|schedule|timings?|functions?|venue|where|time|programme|program)\b/i,
  rsvp: /\b(rsvps?|guests?|coming|replied|yes|attend\w*)\b/i,
  proposal: /\bproposal\b/i,
  needed: /\b(need|needed|missing|documents?|upload\w*|send|pending|papers)\b/i,
  dates: /\b(due|dates?|deadlines?|filing|returns?|when|calendar)\b/i,
  portal: /\b(portal|upload|link)\b/i,
};

export async function askOwn(env: Env, page: MePage, message: string): Promise<SiteAnswer> {
  const text = message.slice(0, 1000);
  const site = await siteOf(env);
  const lang: Lang = siteLang(text);
  const off = (): SiteAnswer => ({ reply: handoffReply(page.contact, lang, page.brand.name), cards: [handoff(page.contact, lang, page.brand.name)], suggestions: page.suggestions });
  const own = serverOf(env).web.own;
  return (own ? await own(env, page, text, site) : null) ?? off();
}

/** Dental OS: a patient's visits, bills, plans, prescriptions and aftercare. */
export async function dentalOwn(env: Env, page: MePage, text: string, site: SiteContent): Promise<SiteAnswer | null> {
  const lang: Lang = siteLang(text);
  const hi = lang === "hi";
  const contact = page.contact;
  const who = page.brand.name;
  const d = page as MeDental & MePage;
  const urgent = urgentReasons(text);
  if (urgent.length) {
    const r = await askDental(env, site, text, {});
    return { reply: r.reply, cards: r.cards.filter((c) => c.type === "urgent" || c.type === "aftercare"), suggestions: [] };
  }
  const visits = (title: string, cancel: boolean): Card => ({ type: "visits", title, items: d.upcoming, actions: cancel ? d.upcoming.filter((v) => v.can_cancel).map((v) => ({ kind: "cancel" as const, label: `Cancel ${/^(Today|Tomorrow)/.test(v.label) ? lowerFirst(v.label) : v.label}`, appointment_id: v.id })) : [] });
  if (OWN.cancel.test(text)) {
    if (!d.upcoming.length) return { reply: hi ? "आपकी कोई विज़िट बुक नहीं है।" : "You don't have a visit booked, so there's nothing to cancel.", cards: [], suggestions: page.suggestions };
    return { reply: hi ? "जिस विज़िट पर नहीं आ सकते, उस पर रद्द करें दबाएँ। क्लिनिक को तुरंत पता चल जाएगा।" : "Tap Cancel on the visit you can't make. The front desk is told straight away, and the time goes to someone else.", cards: [visits("Your visits", true)], suggestions: ["When is my next visit?"] };
  }
  if (OWN.move.test(text)) return { reply: "Tap Change the time on your next visit to pick a new free time with the same dentist, or message us on WhatsApp and the front desk will move it.", cards: [visits("Your visits", true), handoff(contact, lang, who)], suggestions: ["When is my next visit?"] };
  if (OWN.rx.test(text)) {
    if (!d.prescriptions.length) return { reply: hi ? "आपके पेज पर कोई पर्चा नहीं है।" : "There are no prescriptions on your page. Call the clinic if you were expecting one.", cards: [handoff(contact, lang, who)], suggestions: page.suggestions };
    return { reply: hi ? "आपके पर्चे नीचे हैं। दवा के बारे में सवाल हों तो क्लिनिक को फ़ोन करें।" : "Your prescriptions are below. For any question about your medicines, call the clinic.", cards: [{ type: "prescriptions", items: d.prescriptions, note: "Take medicines only as your dentist prescribed. Call the clinic with any question." }], suggestions: page.suggestions };
  }
  if (OWN.aftercare.test(text) && !OWN.next.test(text)) {
    const items = d.aftercare.length ? d.aftercare : [];
    if (!items.length) return { reply: hi ? "आपकी हाल की विज़िट के लिए कोई ख़ास सलाह नहीं है। कुछ ठीक न लगे तो क्लिनिक को फ़ोन करें।" : "Your recent visits don't have aftercare notes. If anything feels wrong, call the clinic.", cards: [handoff(contact, lang, who)], suggestions: page.suggestions };
    const card: AftercareCard = { type: "aftercare", items, contact_note: "Call the clinic straight away if bleeding doesn't stop, if pain or swelling gets worse instead of better, or if you get a fever.", contact, actions: contactActions(contact, lang) };
    return { reply: `Here's the clinic's advice after your recent treatment. ${card.contact_note}`, cards: [card], suggestions: page.suggestions };
  }
  if (OWN.money.test(text)) {
    const n = d.invoices.filter((i) => i.due.amount > 0);
    return { reply: d.balance.amount > 0 ? `You have ${d.balance.label} left to pay${n.length > 1 ? ` across ${n.length} bills` : ""}. Each bill opens with a UPI link to pay it.` : "Nothing is due. Thank you.", cards: [{ type: "money", title: "Your bills", items: d.invoices, balance: d.balance, actions: [] }], suggestions: page.suggestions };
  }
  if (OWN.plan.test(text) && d.plans.length) {
    const p = d.plans.find((x) => x.status === "in_progress" || x.status === "accepted") ?? d.plans[0]!;
    const next = p.items.find((i) => !i.done);
    return { reply: `Your plan "${p.title}" has ${p.done} of ${p.total} treatments done${next ? `. Next is ${lowerFirst(next.desc)}${next.tooth ? ` (tooth ${next.tooth})` : ""}.` : "."}`, cards: [{ type: "plans", items: d.plans }], suggestions: page.suggestions };
  }
  if (OWN.next.test(text) || OWN.schedule.test(text)) {
    const v = d.upcoming[0];
    return { reply: v ? (hi ? `आपकी अगली विज़िट ${v.label} है, ${v.dentist} के साथ।` : `Your next visit is ${/^(Today|Tomorrow)/.test(v.label) ? lowerFirst(v.label) : `on ${v.label}`} with ${v.dentist}, for ${withArticle(v.treatment)}.`) : hi ? "आपकी कोई विज़िट बुक नहीं है।" : "You don't have a visit booked. Book one on the website or message us on WhatsApp.", cards: [visits("Your visits", true)], suggestions: page.suggestions };
  }
  return null;
}

/** Event OS: a customer's payments, RSVPs, proposal and schedule. */
export async function eventsOwn(env: Env, page: MePage, text: string): Promise<SiteAnswer | null> {
  const e = page as MeEvents & MePage;
  const ev = e.events.find((x) => (x.end || x.start) >= todayOf(env)) ?? e.events[e.events.length - 1];
  if (!ev) return null;
  if (OWN.money.test(text)) {
    const next = ev.payments.find((p) => p.status !== "upcoming" && p.due.amount > 0) ?? ev.payments.find((p) => p.status === "upcoming");
    const reply = !next ? "Everything is paid. Thank you." : next.status === "upcoming" ? `The next payment, ${next.due.label} for ${lowerFirst(next.label)}, is due on ${next.due_date_label}. We'll send the invoice before then.` : `Your next payment is ${next.due.label} for ${lowerFirst(next.label)}, due on ${next.due_date_label}. The invoice has a UPI link to pay it.`;
    return { reply, cards: [{ type: "money", title: `Payments for ${ev.name}`, items: ev.payments, balance: ev.due, actions: [] }], suggestions: page.suggestions };
  }
  if (OWN.rsvp.test(text)) {
    const r = ev.rsvp;
    return { reply: `${r.yes} ${r.yes === 1 ? "person has" : "people have"} said yes, ${r.maybe} maybe and ${r.no} no. ${r.waiting === 0 ? "Everyone has replied." : `${r.waiting} ${r.waiting === 1 ? "person hasn't" : "haven't"} replied yet.`}`, cards: [{ type: "rsvp", event: ev.name, counts: r, text: "Counts are people, including the family members each guest is bringing." }], suggestions: page.suggestions };
  }
  if (OWN.proposal.test(text) && ev.proposal) return { reply: `Your proposal ${ev.proposal.number} is ${ev.proposal.status_label.toLowerCase()}.`, cards: [{ type: "event", event: ev }], suggestions: page.suggestions };
  if (OWN.schedule.test(text) || OWN.next.test(text)) {
    return { reply: `${ev.name} is on ${ev.dates_label}${ev.venue ? ` at ${ev.venue}` : ""}${ev.functions.length ? `, with ${ev.functions.length} ${ev.functions.length === 1 ? "function" : "functions"}: ${andList(ev.functions.map((f) => f.name))}` : ""}.`, cards: [{ type: "event", event: ev }], suggestions: page.suggestions };
  }
  return null;
}

/** CA OS: a client's fees, what's still needed and their due dates. */
export async function caOwn(_env: Env, page: MePage, text: string): Promise<SiteAnswer | null> {
  const c = page as MeCa & MePage;
  // "What's due" is about filings; fees are fees, invoices, paying or owing.
  if (/\b(fees?|invoices?|owe|pay\w*|bills?|outstanding|balance|amount)\b/i.test(text) && !OWN.needed.test(text)) {
    return { reply: c.balance.amount > 0 ? `You have ${c.balance.label} in fees due. Each invoice opens with a UPI link to pay it.` : "No fees are due. Thank you.", cards: [{ type: "money", title: "Your invoices", items: c.invoices, balance: c.balance, actions: [] }], suggestions: page.suggestions };
  }
  if (OWN.needed.test(text) || OWN.portal.test(text)) {
    const now = c.needed[0];
    const reply = now && now.missing.length ? `For ${now.label} we still need: ${andList(now.missing.map(lowerFirst))}. You can upload them on your page.` : "We have what we need for now. Thank you.";
    return { reply, cards: [{ type: "needed", months: c.needed, portal: c.portal, actions: c.portal ? [{ kind: "link", label: "Upload documents", href: c.portal }] : [] }], suggestions: page.suggestions };
  }
  if (OWN.dates.test(text)) {
    const next = c.due[0];
    return { reply: next ? `Next is ${next.form} for ${next.period}, due on ${next.due_label} (${(next.status_label ?? "").toLowerCase()}).` : "Nothing falls due in the next two months.", cards: [{ type: "compliance", title: "Your due dates", profile: null, items: c.due, notes: ["Dates can move when the government extends them. We'll tell you."], actions: [] }], suggestions: page.suggestions };
  }
  return null;
}
