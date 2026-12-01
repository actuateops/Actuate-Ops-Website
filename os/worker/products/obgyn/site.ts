// OB/GYN OS's website and patient pages: the live data (doctors with their
// next free times, prices and packages, hours and the labour room, the
// schedule for the due-date tool), the assistant (rules on that live data,
// reworded by AI when it's on), the due-date endpoint, and a patient's own
// page. Her page is sensitive, so the link from WhatsApp opens a locked
// page and her date of birth opens the rest:
//
//   GET  /api/public/me/:token               the locked page (shared route)
//   POST /api/public/me/:token/obgyn/open    { dob } → { key, page }
//   POST /api/public/me/:token/obgyn/page    { key } → page
//   POST /api/public/me/:token/obgyn/ask     { key, message } → answer
//
// The key is signed for her, that link and her date of birth, and works
// until the end of the next day. The assistant never diagnoses, never
// discusses the baby's sex, and answers danger signs with "call now".

import { Hono } from "hono";
import type { Brand, Business } from "../../../shared/api.ts";
import type { Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { addDays, dayName, daysBetween, formatDate, formatTime, fromDmy, minutesOf, relativeDay, weekdayKey } from "../../../shared/dates.ts";
import { duration as durationLabel, initials, money, waLink } from "../../../shared/format.ts";
import { matchFaqs } from "../../../shared/ask.ts";
import type { Slot } from "../../../shared/slots.ts";
import { dayIn } from "../../../shared/templates.ts";
import type { AskContext, Card, Contact, FaqCard, HandoffCard, HoursCard, InvoiceItem, MePage, Money, SiteAction, SiteAnswer, SiteContent, SlotOption, SlotsCard } from "../../../shared/site.ts";
import type {
  MeObgyn,
  ObgynDangerCard,
  ObgynDoctorCard,
  ObgynDueCard,
  ObgynExplain,
  ObgynExplainCard,
  ObgynLawCard,
  ObgynPackage,
  ObgynPackagesCard,
  ObgynPriceItem,
  ObgynPricesCard,
  ReportItem,
  SiteObgyn,
  StepItem,
  VaccineItem,
} from "../../../shared/products/obgyn/site.ts";
import { OBGYN_CATEGORIES } from "../../../shared/products/obgyn/index.ts";
import { datesOf, nextStep, timelineOf, TRIMESTERS, weeksLabel, weeksText, windowLabel, type ScheduleStep, type TimelineStep } from "../../../shared/products/obgyn/pregnancy.ts";
import { asksSex, DANGER_LABEL, pastDateIn, readSite, SCAN_WORD, type ServiceWord } from "../../../shared/products/obgyn/read.ts";
import { getRec, listAll } from "../../db.ts";
import { nowOf, todayOf, type AppEnv } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, body, HttpError } from "../../http.ts";
import { clientIp, expiringToken, rateLimit, readExpiring } from "../../guards.ts";
import { brandOf, businessOf, originOf } from "../../settings.ts";
import { clinicSettings, hoursText, resources, serviceAsk, slotsOver, upcomingOf, visitItem, type Appt, type ClinicResources, type Treatment } from "../../clinic.ts";
import { contactActions, contactOf, dayCounts, hoursDays, liveSite, openState, siteOf, slotOption, visitingDays } from "../../site.ts";
import { personFromToken, type Person } from "../../customer.ts";
import { cancelOwn } from "../../clinic-site.ts";
import type { MeBody, SiteDraft, WebParts } from "../../products.ts";
import { dueOf, type Inv } from "../../billing.ts";
import { say } from "../../messaging.ts";
import { readMessage } from "./ai.ts";
import { EXPLAIN_KEYS, EXPLAIN_OF, LAW_LINE, LAW_LINE_HI, OBGYN_EXPLAIN, PREGNANCY_SCAN_KEYS, obgynDefaults } from "./content.ts";
import { doctorFor, evidenceOf, focusOf, isDoctor, isRadiologist, labLabel, obgynSettings, providersFor, scanLabel, serviceFor, specialtyLabel, vaccineLabel, visitService, worldOf, type Lab, type ObgynSettings, type PatientFull, type Preg, type Scan, type Vax } from "./data.ts";

type Lang = "en" | "hi";
/** Days and months keep their capital ("Next: the glucose test, Sun 27 Dec to Sun 24 Jan"). */
const PROPER = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b/;
const lowerFirst = (s: string) => (/^(A\s|[A-Z][a-z])/.test(s) && !PROPER.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const andList = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const atLabel = (o: SlotOption) => (/^(Today|Tomorrow)/.test(o.label) ? lowerFirst(o.label) : `on ${o.label}`);
const bookLabel = (o: SlotOption) => `Book ${/^(Today|Tomorrow)/.test(o.label) ? lowerFirst(o.label) : o.label}`;
const longDate = (d: string) => formatDate(d, { weekday: true, long: true });
const shortDate = (d: string, today: string) => formatDate(d, { weekday: true, noYear: d.slice(0, 4) === today.slice(0, 4) });
const LABOUR_ROOM = "The labour room is open 24 hours, every day.";
const LABOUR_ROOM_HI = "लेबर रूम हर दिन 24 घंटे खुला है।";
/** "Bleeding needs a doctor straight away", "Bleeding and severe pain need…", or "This needs…" when no sign was named. */
const needsDoctor = (reasons: string[]) => `${reasons.length ? cap(andList(reasons)) : "This"} ${reasons.length > 1 ? "need" : "needs"} a doctor straight away, not a chat.`;
const CATEGORY_LABEL: Record<string, string> = { consultation: "Consultations", antenatal_care: "Pregnancy care", scan: "Scans", lab_tests: "Tests", gynaecology: "Gynaecology", fertility: "Fertility", procedure: "Procedures", delivery: "Deliveries", postnatal_care: "After the birth", vaccination: "Vaccines", counselling: "Counselling" };
const CATEGORY_ORDER = OBGYN_CATEGORIES.map((o) => o.value);

// ---------- Prices, packages and the schedule ----------

const isPackage = (t: Rec<Treatment>) => t.data.category === "delivery" || /package/i.test(t.data.name);

/** The plain-words note a service has (its schedule step's record, else by its name), or "". */
function explainKeyOf(t: Rec<Treatment>, step: ScheduleStep | undefined): string {
  if (step?.record && EXPLAIN_KEYS[step.record]) return step.record;
  if (step?.after_birth) return "postnatal";
  const n = t.data.name;
  if (/pap/i.test(n)) return "pap";
  if (/hpv/i.test(n)) return t.data.category === "vaccination" ? "hpv_vaccine" : "hpv";
  if (/pregnancy blood/i.test(n)) return "blood";
  if (/pelvic/i.test(n)) return "pelvic";
  if (/follicle/i.test(n)) return "follicle";
  if (/laparoscop/i.test(n)) return "laparoscopy";
  return "";
}

function priceItem(t: Rec<Treatment>, s: ObgynSettings): ObgynPriceItem {
  // Its place in the schedule: scans, tests, vaccines and the check after the birth (visits happen all through).
  const step = s.schedule.find((x) => x.service_id === t.id && (x.kind !== "visit" || x.after_birth));
  const label = step ? weeksLabel(step) : /pap|hpv/i.test(t.data.name) ? "Cervical screening" : /pregnancy blood/i.test(t.data.name) ? "At the first visit" : "";
  return { id: t.id, name: t.data.name, category: t.data.category, price: t.data.price, price_label: money(t.data.price), duration: t.data.duration, duration_label: durationLabel(t.data.duration), weeks_label: label, key: explainKeyOf(t, step) };
}

function priceGroups(res: ClinicResources, s: ObgynSettings): ObgynPricesCard["groups"] {
  const priced = res.treatments.filter((t) => t.data.price > 0 && !isPackage(t));
  return [...new Set(priced.map((t) => t.data.category))]
    .sort((a, b) => (CATEGORY_ORDER.indexOf(a) < 0 ? 99 : CATEGORY_ORDER.indexOf(a)) - (CATEGORY_ORDER.indexOf(b) < 0 ? 99 : CATEGORY_ORDER.indexOf(b)))
    .map((category) => ({ category, label: CATEGORY_LABEL[category] ?? "Other services", items: priced.filter((t) => t.data.category === category).sort((a, b) => a.data.price - b.data.price).map((t) => priceItem(t, s)) }));
}

/** Packages: the pregnancy care package, deliveries and the private room. "Normal delivery package (2 days, ward bed)" → its name and what it includes. */
function packagesOf(res: ClinicResources): ObgynPackage[] {
  // The care package first, then deliveries by price, and extras (a private room) last.
  const order = (t: Rec<Treatment>) => (t.data.category === "antenatal_care" ? 0 : /extra|private room/i.test(t.data.name) ? 2 : 1);
  return res.treatments
    .filter((t) => isPackage(t) && t.data.price > 0)
    .sort((a, b) => order(a) - order(b) || a.data.price - b.data.price)
    .map((t) => {
      const m = /^(.*?)\s*\((.*)\)\s*$/.exec(t.data.name);
      return { id: t.id, name: m ? m[1]! : t.data.name, includes: m ? m[2]! : "", price: t.data.price, price_label: money(t.data.price) };
    });
}

/** The site's own answer about cashless insurance, else the standard line. */
const insuranceLine = (site: SiteContent) => matchFaqs("insurance cashless delivery policy", site.faqs, 1)[0]?.a ?? "Deliveries are cashless with most insurers. The desk checks your policy for you.";

function scheduleView(s: ObgynSettings, res: ClinicResources): SiteObgyn["schedule"] {
  return s.schedule.map((x) => {
    const t = res.treatments.find((y) => y.id === x.service_id);
    return { id: x.id, name: x.name, kind: x.kind, from: x.from, to: x.to, every: x.every, after_birth: x.after_birth, weeks_label: weeksLabel(x), service: t ? { id: t.id, name: t.data.name, price_label: money(t.data.price) } : null };
  });
}

// ---------- Free times ----------

interface Found {
  slots: Slot[];
  day: string | null;
  why: "" | "closed" | "full" | "away" | "none";
  days: ReturnType<typeof dayCounts>;
}

/** Times spread through the day: at most six, at least 40 minutes apart where possible. */
function spread(slots: Slot[], n = 6): Slot[] {
  if (slots.length <= n) return slots;
  const out: Slot[] = [];
  for (const x of slots) {
    const last = out[out.length - 1];
    if (!last || x.start.slice(0, 10) !== last.start.slice(0, 10) || minutesOf(x.start.slice(11, 16)) - minutesOf(last.start.slice(11, 16)) >= 40) out.push(x);
    if (out.length >= n) break;
  }
  for (const x of slots) if (out.length < n && !out.includes(x)) out.push(x);
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

async function freeTimes(env: Env, res: ClinicResources, svc: Rec<Treatment>, providers: string[], q: { day: string | null; after: string | null; window: "morning" | "afternoon" | "evening" | null }): Promise<Found> {
  const now = nowOf(env);
  const clinic = await clinicSettings(env);
  const ask = { duration: svc.data.duration, after: q.after, window: q.window, limit: 80, each: true, only: providers, chairs: serviceAsk(svc).chairs };
  if (q.day && q.day >= now.date) {
    const exact = (await slotsOver(env, { ...ask, from: q.day, days: 1 }))[0]?.slots ?? [];
    if (exact.length) return { slots: spread(exact), day: q.day, why: "", days: [] };
  }
  const from = q.day && q.day >= now.date ? addDays(q.day, 1) : now.hour >= 19 ? addDays(now.date, 1) : now.date;
  const over = await slotsOver(env, { ...ask, from, days: 21 });
  const first = over.find((d) => d.slots.length);
  const days = dayCounts(over, clinic.hours).filter((d) => d.free > 0).slice(0, 5);
  if (!first) return { slots: [], day: q.day, why: "none", days: [] };
  let why: Found["why"] = "";
  if (q.day) {
    const closed = !(clinic.hours[weekdayKey(q.day)] ?? []).length;
    const away = providers.every((id) => {
      const h = res.providers.find((p) => p.id === id)?.data.hours;
      return h ? !(h[weekdayKey(q.day!)] ?? []).length : false;
    });
    why = closed ? "closed" : away ? "away" : "full";
  }
  return { slots: spread(first.slots), day: q.day, why, days };
}

const nameOf = (res: ClinicResources, id: string) => res.providers.find((p) => p.id === id)?.data.name ?? "";

function slotsCard(res: ClinicResources, svc: Rec<Treatment>, f: Found, today: string, lang: Lang, doctor: { id: string; name: string } | null): SlotsCard {
  const hi = lang === "hi";
  const firstDay = f.slots[0]?.start.slice(0, 10) ?? null;
  const away = doctor?.name ?? (f.slots[0] ? nameOf(res, f.slots[0].provider_id) : "");
  const note =
    f.why === "closed" && f.day
      ? hi
        ? "उस दिन क्लिनिक बंद रहता है। ये सबसे नज़दीकी खाली समय हैं।"
        : `The clinic is closed on ${dayName(f.day)}s. These are the nearest free times.`
      : f.why === "away" && f.day
        ? hi
          ? `${away || "डॉक्टर"} उस दिन नहीं आते। ये सबसे नज़दीकी समय हैं।`
          : `${away || "The doctor"} isn't in on ${dayName(f.day)}s. These are the nearest free times${firstDay ? ` (${formatDate(firstDay, { weekday: true, noYear: true })})` : ""}.`
        : f.why === "full" && f.day
          ? hi
            ? "उस दिन कोई समय खाली नहीं है। ये सबसे नज़दीकी समय हैं।"
            : `Nothing is free on ${formatDate(f.day, { weekday: true, noYear: true })}. These are the nearest free times.`
          : "";
  return {
    type: "slots",
    title: hi ? `${svc.data.name} के लिए खाली समय` : `Free times: ${lowerFirst(svc.data.name)}`,
    treatment: { id: svc.id, name: svc.data.name, duration: svc.data.duration, duration_label: `${svc.data.duration} min`, price: svc.data.price, price_label: money(svc.data.price) },
    day: f.day,
    day_label: f.day ? formatDate(f.day, { weekday: true, noYear: true }) : "",
    dentist: doctor,
    slots: f.slots.map((x) => slotOption(x, today, nameOf(res, x.provider_id), svc.id)),
    note,
    days: f.days,
    actions: [],
  };
}

const bookAction = (o: SlotOption, lang: Lang): SiteAction => ({ kind: "book", label: lang === "hi" ? `${o.time_label} बुक करें` : bookLabel(o), treatment_id: o.treatment_id, start: o.start, provider_id: o.provider_id });

// ---------- Cards ----------

function handoff(contact: Contact, lang: Lang, who: string, extra: SiteAction[] = []): HandoffCard {
  return { type: "handoff", title: lang === "hi" ? "टीम से बात करें" : `Talk to ${who}`, text: lang === "hi" ? "WhatsApp पर लिखें या फ़ोन करें, टीम मदद करेगी।" : "Message us on WhatsApp or call, and a person will help.", contact, actions: [...contactActions(contact, lang), ...extra] };
}

const handoffReply = (contact: Contact, lang: Lang, who: string) =>
  lang === "hi" ? `इसका जवाब यहाँ नहीं है। WhatsApp पर लिखें${contact.phone ? ` या ${contact.phone_label} पर फ़ोन करें` : ""}, ${who} की टीम मदद करेगी।` : `We can't answer that here. Message us on WhatsApp${contact.phone ? ` or call ${contact.phone_label}` : ""}, and someone from ${who} will help.`;

export function dangerCard(contact: Contact, reasons: string[], lang: Lang, text: string): ObgynDangerCard {
  const hi = lang === "hi";
  const c = { ...contact, whatsapp: contact.phone ? waLink(contact.phone, `Hello, I need help now. ${text}`.slice(0, 300)) : "" };
  return {
    type: "obgyn_danger",
    title: hi ? "अभी फ़ोन करें" : "Call now",
    text: hi ? "ख़ून आना, तेज़ दर्द, पानी आना, बच्चे का कम हिलना, तेज़ सिरदर्द या धुंधला दिखना, दौरा, तेज़ बुख़ार या पानी तक न रुकना: इनके लिए तुरंत डॉक्टर ज़रूरी है, चैट नहीं।" : "Bleeding, severe pain, leaking fluid, the baby moving less, a bad headache or blurred vision, fits, a high fever or not keeping fluids down need a doctor now, not a chat.",
    reasons,
    contact: c,
    labour_room: hi ? LABOUR_ROOM_HI : LABOUR_ROOM,
    note: hi ? "फ़ोन न लगे तो सीधे लेबर रूम आ जाइए। एम्बुलेंस के लिए 108 पर फ़ोन करें।" : `If you can't get through, come straight to the labour room${contact.address ? `: ${contact.address}` : ""}. For an ambulance, call 108.`,
    actions: ([{ kind: "call", label: hi ? "अभी फ़ोन करें" : `Call ${contact.phone_label}`, href: contact.call }, ...(c.whatsapp ? [{ kind: "whatsapp", label: hi ? "WhatsApp पर लिखें" : "Message us on WhatsApp", href: c.whatsapp }] : [])] as SiteAction[]).filter((a) => "href" in a && a.href),
  };
}

export function lawCard(lang: Lang, brand: string): ObgynLawCard {
  const hi = lang === "hi";
  return {
    type: "obgyn_pcpndt",
    title: hi ? "क़ानून और क्लिनिक का नियम" : "The law, and the clinic's rule",
    text: hi
      ? `यह एक बात ${brand} में कोई नहीं बता सकता: भारत का क़ानून (PCPNDT Act) जन्म से पहले बच्चे का लिंग जाँचने या बताने की अनुमति नहीं देता। बाक़ी सब कुछ ख़ुशी से: बच्चा कैसे बढ़ रहा है, हर स्कैन में क्या देखा जाता है और आगे क्या है।`
      : `That's the one thing nobody at ${brand} can help with: Indian law, the PCPNDT Act, doesn't allow anyone to find out or tell a baby's sex before birth. Everything else, gladly: how your baby is growing, what each scan checks and what comes next.`,
    law: "The PCPNDT Act",
    actions: hi
      ? [{ kind: "ask", label: "डिलीवरी की तारीख़", message: "मेरी डिलीवरी की तारीख़ कब है?" }]
      : [
          { kind: "ask", label: "What the anomaly scan checks", message: "What happens at the anomaly scan?" },
          { kind: "ask", label: "When is my baby due?", message: "When is my baby due?" },
        ],
  };
}

/** A schedule step for someone working out dates on the site (no records: past, now or later), or from her own timeline. */
function stepItem(x: TimelineStep, res: ClinicResources, today: string, own: boolean): StepItem {
  const svc = x.service_id ? res.treatments.find((t) => t.id === x.service_id) : undefined;
  const status = own ? x.status : x.window.to < today ? "past" : x.window.from <= today ? "now" : "later";
  const labels: Record<string, string> = { past: "Past", now: "Now", later: "Later" };
  const booked = own && x.booked ? { id: x.booked.appointment_id, start: x.booked.start, end: x.booked.start, label: `${relativeDay(x.booked.start.slice(0, 10), today)} at ${formatTime(x.booked.start)}`, dentist: nameOf(res, x.booked.provider_id), treatment: svc?.data.name ?? x.name, status: "booked", status_label: "Booked", can_cancel: x.booked.start > `${today}T00:00` } : null;
  const note = own ? [x.count ? `${x.count.done} done` : x.done.length ? `Done ${shortDate(x.done[x.done.length - 1]!.date, today)}` : "", booked ? `Booked: ${booked.label}${booked.dentist ? `, ${booked.dentist}` : ""}` : ""].filter(Boolean).join(". ") : "";
  return {
    id: x.id,
    name: x.name,
    kind: x.kind,
    weeks_label: x.weeks_label,
    from: x.window.from,
    to: x.window.to,
    window_label: windowLabel(own ? x : { ...x, status: "later", next_due: null }, today),
    status,
    status_label: own ? x.status_label : labels[status]!,
    note,
    booked,
    service: svc ? { id: svc.id, name: svc.data.name, price: svc.data.price, price_label: money(svc.data.price) } : null,
  };
}

/** The due date, week and the schedule from a last period (the due-date tool and the assistant). */
function dueCard(lmp: string, s: ObgynSettings, res: ClinicResources, today: string, lang: Lang, by: "lmp" | "weeks"): ObgynDueCard {
  const d = datesOf({ lmp }, today)!;
  const steps = timelineOf({ status: "ongoing", lmp }, s.schedule, { visits: [], scans: [], labs: [], vaccines: [], appointments: [] }, `${today}T00:00`);
  const items = steps.map((x) => stepItem(x, res, today, false));
  const coming = steps.filter((x) => x.window.to >= today && !x.every && !x.after_birth).sort((a, b) => a.window.to.localeCompare(b.window.to));
  const nx = coming.find((x) => x.window.from <= today) ?? coming[0] ?? null;
  const hi = lang === "hi";
  return {
    type: "obgyn_due",
    title: hi ? "आपकी तारीख़ें" : "Your dates",
    lmp,
    lmp_label: formatDate(lmp, { long: true }),
    edd: d.edd,
    edd_label: longDate(d.edd),
    week: d.week,
    day: d.day,
    label: d.label,
    trimester: d.trimester,
    trimester_label: TRIMESTERS[d.trimester],
    progress: d.progress,
    counted: by === "weeks" ? (hi ? "आपके बताए हफ़्तों से गिना गया।" : `Counted from ${d.week} weeks today, as you said.`) : hi ? "आख़िरी पीरियड के पहले दिन से 280 दिन गिने गए।" : "Counted as 280 days from your last period.",
    next: nx ? stepItem(nx, res, today, false) : null,
    steps: items,
    note: hi ? "यह सामान्य जानकारी है। आपकी डॉक्टर आपकी सही तारीख़ पक्की करेंगी।" : "General dates from the clinic's schedule. Your doctor confirms your own dates, usually with the dating scan.",
    actions: [],
  };
}

function explainCard(note: ObgynExplain, res: ClinicResources, s: ObgynSettings, lang: Lang, svc: Rec<Treatment> | null): ObgynExplainCard {
  const step = svc ? s.schedule.find((x) => x.service_id === svc.id && !x.every) : s.schedule.find((x) => x.record === note.key);
  const law = PREGNANCY_SCAN_KEYS.includes(note.key) ? (lang === "hi" ? LAW_LINE_HI : LAW_LINE) : "";
  return {
    type: "obgyn_explain",
    key: note.key,
    title: lang === "hi" ? `${note.title}: आसान शब्दों में` : `${note.title}, in plain words`,
    text: note.text,
    hi: note.hi,
    weeks_label: step ? weeksLabel(step) : "",
    price_label: svc ? money(svc.data.price) : "",
    law,
    note: lang === "hi" ? "यह सामान्य जानकारी है, निदान नहीं। आपकी डॉक्टर आपकी अपनी रिपोर्ट समझाएँगी।" : "General information, not a diagnosis. Your doctor explains your own results.",
    actions: svc ? [{ kind: "ask", label: lang === "hi" ? "बुक करें" : `Book the ${lowerFirst(note.title)}`, message: `Book the ${lowerFirst(note.title)}` }] : [],
  };
}

function hoursCard(env: Env, clinic: Awaited<ReturnType<typeof clinicSettings>>, contact: Contact, lang: Lang): HoursCard {
  const open = openState(clinic.hours, nowOf(env));
  return { type: "hours", open_now: open.open_now, label: open.label, days: hoursDays(clinic.hours), text: `${hoursText(clinic.hours)}. ${LABOUR_ROOM}`, contact, actions: [...(contact.maps ? [{ kind: "link" as const, label: lang === "hi" ? "नक़्शे पर देखें" : "Directions", href: contact.maps }] : []), ...contactActions(contact, lang)] };
}

// ---------- GET /api/public/site: the "obgyn" block ----------

export async function obgynLive(env: Env, site: SiteContent): Promise<SiteObgyn> {
  const [res, clinic, s] = await Promise.all([resources(env), clinicSettings(env), obgynSettings(env)]);
  const now = nowOf(env);
  const doctors: SiteObgyn["doctors"] = [];
  // In the order Settings lists them (the owner first), then by name.
  const rank = (id: string) => {
    const i = s.doctors.findIndex((d) => d.provider_id === id);
    return i < 0 ? 99 : i;
  };
  for (const p of res.providers.filter(isDoctor).sort((a, b) => rank(a.id) - rank(b.id) || a.data.name.localeCompare(b.data.name))) {
    const visiting = p.data.kind === "visiting";
    const vd = visiting ? visitingDays(p.data.hours) : { days: [], label: "" };
    const obstetric = ["obstetrician_and_gynaecologist", "obstetrician"].includes(p.data.specialty ?? "");
    const visit = isRadiologist(p) ? [...res.treatments].filter((t) => t.data.category === "scan" && providersFor(t, res).some((x) => x.id === p.id)).sort((a, b) => a.data.duration - b.data.duration)[0] : obstetric ? (visitService(res, s, "antenatal") ?? visitService(res, s, "consultation")) : visitService(res, s, "consultation");
    let next: SlotOption | null = null;
    if (visit) {
      const first = (await slotsOver(env, { from: now.date, days: 21, duration: visit.data.duration, provider_id: p.id, chairs: serviceAsk(visit).chairs, limit: 5 })).flatMap((d) => d.slots)[0];
      next = first ? slotOption(first, now.date, p.data.name, visit.id) : null;
    }
    doctors.push({ id: p.id, name: p.data.name, initials: initials(p.data.name.replace(/^Dr\.?\s+/, "")), specialty: p.data.specialty ?? "", specialty_label: specialtyLabel(p.data.specialty), focus: focusOf(s, p), kind: visiting ? "visiting" : "in_house", days: vd.days, days_label: vd.label, visit: visit ? { treatment_id: visit.id, name: visit.data.name, duration: visit.data.duration, price_label: money(visit.data.price) } : null, next });
  }
  const scansTests = res.treatments
    .filter((t) => t.data.price > 0 && (t.data.category === "scan" || t.data.category === "lab_tests" || /pap|hpv/i.test(t.data.name)))
    .map((t) => priceItem(t, s))
    .sort((a, b) => {
      const sa = s.schedule.find((x) => x.service_id === a.id);
      const sb = s.schedule.find((x) => x.service_id === b.id);
      return (sa ? sa.from : 99) - (sb ? sb.from : 99) || a.price - b.price;
    });
  return {
    doctors,
    board: doctors
      .map((d) => d.next)
      .filter((x): x is SlotOption => !!x)
      .sort((a, b) => a.start.localeCompare(b.start)),
    prices: priceGroups(res, s),
    scans_tests: scansTests,
    packages: packagesOf(res),
    hours: hoursDays(clinic.hours),
    hours_text: hoursText(clinic.hours),
    open: openState(clinic.hours, now),
    labour_room: { open: true, label: "Open 24 hours, every day", text: "Labour room and emergencies: open 24 hours, every day." },
    schedule: scheduleView(s, res),
    rule: "Counted as 280 days from the first day of the last period.",
    insurance: insuranceLine(site),
    law: LAW_LINE,
  };
}

// ---------- The assistant ----------

export async function askObgyn(env: Env, site: SiteContent, text: string, ctx: AskContext): Promise<SiteDraft> {
  const now = nowOf(env);
  const today = now.date;
  const [res, clinic, business, brand, s] = await Promise.all([resources(env), clinicSettings(env), businessOf(env), brandOf(env), obgynSettings(env)]);
  const it = await readMessage(env, text, today);
  const read = readSite(text, today, ctx.topic);
  const danger = [...new Set([...read.danger, ...it.danger])];
  const topic = danger.length ? "urgent" : it.sex || asksSex(text) ? "pcpndt" : read.topic;
  const lang: Lang = topic === "hindi" || read.inHindi ? "hi" : read.lang;
  const hi = lang === "hi";
  const contact = contactOf(business, site);
  const base: AskContext = { lang, turns: (ctx.turns ?? 0) + 1 };
  const done = (reply: string, cards: Card[], suggestions: string[], context: AskContext, answered = true): SiteDraft => ({ reply, cards, suggestions, context: { ...base, ...context }, answered, lang });
  const handOff = () => done(handoffReply(contact, lang, brand.name), [handoff(contact, lang, brand.name, [{ kind: "lead", label: hi ? "मुझे फ़ोन करें" : "Ask the clinic to call me", lead: "callback", message: text.slice(0, 500), details: {} }])], hi ? [] : ["When is my baby due?", "Book a scan", "Which doctor do I need?"], { topic: "handoff" }, false);
  const service = it.service ?? read.service;
  const ctxSvc = ctx.treatment_id ? (res.treatments.find((t) => t.id === ctx.treatment_id) ?? null) : null;
  const when = { day: it.day && it.day >= today ? it.day : null, after: it.after, window: it.window };

  /** Free times for a service with whoever gives it (her doctor first when there is one). */
  const times = async (svc: Rec<Treatment>, prefer: string | null = null) => {
    const ids = providersFor(svc, res).map((p) => p.id);
    const order = prefer && ids.includes(prefer) ? [prefer] : ids;
    const f = await freeTimes(env, res, svc, order, when);
    return f.slots.length || !prefer ? f : await freeTimes(env, res, svc, ids, when);
  };
  const svcFor = (word: ServiceWord | null): Rec<Treatment> | null => {
    const scan = word ? SCAN_WORD[word] : undefined;
    if (scan) return serviceFor(res, s, "scan", scan);
    if (word === "pap" || word === "hpv") return serviceFor(res, s, "test", word);
    if (word === "gtt") return serviceFor(res, s, "test", "gtt");
    if (word === "blood") return serviceFor(res, s, "test", "anc_profile");
    if (word === "tdap") return serviceFor(res, s, "vaccine", "tdap");
    if (word === "postnatal") return visitService(res, s, "postnatal");
    if (word === "visit" || word === "pregnant") return visitService(res, s, "antenatal");
    if (word === "scan") return serviceFor(res, s, "scan", "dating");
    return null;
  };

  switch (topic) {
    case "urgent": {
      const reasons = danger.map((d) => DANGER_LABEL[d][lang]);
      const reply = hi
        ? `कृपया अभी${contact.phone ? ` ${contact.phone_label} पर` : ""} फ़ोन करें। ${cap(andList(reasons))} के लिए तुरंत डॉक्टर ज़रूरी है। ${LABOUR_ROOM_HI} फ़ोन न लगे तो सीधे आ जाइए, या एम्बुलेंस के लिए 108 पर फ़ोन करें।`
        : `Please call us now${contact.phone ? ` on ${contact.phone_label}` : ""}. ${needsDoctor(reasons)} ${LABOUR_ROOM} If you can't get through, come straight in, or call 108 for an ambulance.`;
      return done(reply, [dangerCard(contact, reasons, lang, text)], [], { topic: "urgent" });
    }

    case "pcpndt": {
      const card = lawCard(lang, brand.name);
      return done(card.text, [card], hi ? [] : ["What happens at the anomaly scan?", "When is my baby due?"], { topic: "pcpndt" });
    }

    case "hindi":
      return done("ज़रूर। आप हिंदी में पूछ सकती हैं: आपकी डिलीवरी की तारीख़, अगला स्कैन, या सही डॉक्टर।", [], ["मैं 12 हफ़्ते की गर्भवती हूँ, आगे क्या?", "स्कैन बुक करना है", "डिलीवरी का ख़र्च कितना है?"], { topic: "hindi", lang: "hi" });

    case "due":
    case "weeks": {
      // A date in her message is her last period, never a day to book: free times start from today.
      when.day = null;
      // From her last period (typed now, or carried from the last turn), or from the weeks she says.
      let lmp = read.lmp ?? (topic === "weeks" && (ctx.topic === "due" || ctx.topic === "weeks") && ctx.day && ctx.day <= today ? ctx.day : null);
      let by: "lmp" | "weeks" = "lmp";
      if (read.weeks) {
        lmp = addDays(today, -(read.weeks.weeks * 7 + read.weeks.days));
        by = "weeks";
      }
      if (!lmp) {
        return done(
          hi ? "अपने आख़िरी पीरियड का पहला दिन बताइए, जैसे 8 जुलाई। मैं डिलीवरी की तारीख़, आपका हफ़्ता और आगे क्या है, बता दूँगी।" : "Tell me the first day of your last period, like 8 July, and I'll work out your due date, your week and what comes next. The clinic counts the due date as 280 days after it.",
          [],
          hi ? [] : ["8 July", "I'm 12 weeks pregnant"],
          { topic: "due" },
        );
      }
      if (lmp > today) return done(hi ? "यह तारीख़ अभी आई नहीं है। साल एक बार देख लीजिए।" : "That date is still to come. Check the year?", [], [], { topic: "due" });
      if (daysBetween(lmp, today) > 300) return done(hi ? "यह 42 हफ़्तों से ज़्यादा पहले की तारीख़ है। कृपया क्लिनिक को फ़ोन करें।" : `That's more than 42 weeks ago. Please call the clinic${contact.phone ? ` on ${contact.phone_label}` : ""}.`, [handoff(contact, lang, brand.name)], [], { topic: "due" });
      const card = dueCard(lmp, s, res, today, lang, by);
      const cards: Card[] = [card];
      const nx = card.next;
      const svc = nx?.service ? (res.treatments.find((t) => t.id === nx.service!.id) ?? null) : null;
      let slotLine = "";
      if (svc && nx && nx.status === "now") {
        const f = await times(svc);
        if (f.slots.length) {
          cards.push(slotsCard(res, svc, f, today, lang, null));
          const first = slotOption(f.slots[0]!, today, nameOf(res, f.slots[0]!.provider_id), svc.id);
          slotLine = hi ? ` सबसे जल्दी खाली समय: ${first.label}।` : ` The earliest free time is ${atLabel(first)} with ${first.dentist}.`;
        }
      }
      const coming = card.steps.filter((x) => x.status === "now" || x.status === "later").slice(0, 3);
      const nextLine = nx ? (hi ? ` आगे: ${nx.name}, ${nx.window_label}।` : ` Next: the ${lowerFirst(nx.name)}, ${lowerFirst(nx.window_label)}${nx.service ? `, ${nx.service.price_label}` : ""}.`) : "";
      const reply =
        by === "weeks"
          ? hi
            ? `${card.week} हफ़्तों पर, ${brand.name} के शेड्यूल में आगे: ${coming.map((x) => x.name).join(", ")}।${slotLine}`
            : `At ${card.week} weeks, this is what comes next in ${brand.name}'s schedule: ${andList(coming.map((x) => `${lowerFirst(x.name)} (${lowerFirst(x.weeks_label)})`))}.${slotLine} Tell me the first day of your last period and I'll put exact dates on every step.`
          : hi
            ? `आज आप ${card.week} हफ़्ते ${card.day} दिन की हैं, और डिलीवरी की तारीख़ ${dayIn("hi", card.edd)} ${card.edd.slice(0, 4)} है।${nextLine}${slotLine}`
            : `From ${formatDate(lmp, { long: true })}: ${weeksText(card.week * 7 + card.day)} today, due on ${card.edd_label}.${nextLine}${slotLine}`;
      return done(reply, cards, hi ? [] : nx?.service ? [`Book the ${lowerFirst(nx.name)}`, `What is the ${lowerFirst(nx.name)}?`] : ["Book a visit"], { topic, day: lmp, ...(svc ? { treatment_id: svc.id } : {}) });
    }

    case "insurance": {
      const answer = insuranceLine(site);
      const card: ObgynPackagesCard = { type: "obgyn_packages", title: hi ? "डिलीवरी पैकेज" : "Delivery packages", items: packagesOf(res), insurance: answer, note: hi ? "ये क्लिनिक की अपनी कीमतें हैं।" : "The clinic's own prices. The desk confirms what your policy covers.", actions: [{ kind: "lead", label: hi ? "डेस्क से पॉलिसी चेक करवाएँ" : "Ask the desk to check my policy", lead: "insurance", message: text.slice(0, 500), details: {} }] };
      return done(answer, [card], hi ? [] : ["What does a delivery cost?", "Book a visit"], { topic: "insurance" });
    }

    case "packages": {
      const items = packagesOf(res);
      if (!items.length) return handOff();
      const card: ObgynPackagesCard = { type: "obgyn_packages", title: hi ? "डिलीवरी पैकेज" : "Delivery packages", items, insurance: insuranceLine(site), note: hi ? "ये क्लिनिक की अपनी कीमतें हैं। स्कैन और जाँच अलग से हैं।" : "The clinic's own prices. Scans and tests are extra.", actions: [{ kind: "lead", label: hi ? "डेस्क से पॉलिसी चेक करवाएँ" : "Ask the desk to check my policy", lead: "insurance", message: text.slice(0, 500), details: {} }] };
      const reply = hi ? `${items.map((p) => `${p.name}${p.includes ? ` (${p.includes})` : ""}: ${p.price_label}`).join(", ")}। ${card.insurance}` : `${cap(andList(items.map((p) => `the ${lowerFirst(p.name)}${p.includes ? ` (${p.includes})` : ""} is ${p.price_label}`)))}. ${card.insurance}`;
      return done(reply, [card], hi ? [] : ["Is delivery cashless with insurance?", "Book a visit"], { topic: "packages" });
    }

    case "explain": {
      const key = (service ? EXPLAIN_OF[service] : undefined) ?? (/caesarean|c-?section/i.test(text) ? "caesarean" : undefined) ?? (ctx.topic === "explain" && ctxSvc ? Object.entries(EXPLAIN_OF).find(([w]) => svcFor(w as ServiceWord)?.id === ctxSvc.id)?.[1] : undefined);
      const note = (site.obgyn_explain ?? OBGYN_EXPLAIN).find((x) => x.key === key);
      if (!note) return handOff();
      const svc = (service ? svcFor(service) : null) ?? (key === "package" ? (res.treatments.find((t) => t.data.category === "antenatal_care" && /package/i.test(t.data.name)) ?? null) : null) ?? (ctx.topic === "explain" ? ctxSvc : null);
      const card = explainCard(note, res, s, lang, svc);
      const reply = hi && note.hi ? `${note.hi}${card.law ? ` ${card.law}` : ""}` : `${note.text}${card.weeks_label ? ` It's at ${lowerFirst(card.weeks_label)}` : ""}${card.price_label ? `${card.weeks_label ? ", " : " It's "}${card.price_label}` : ""}${card.weeks_label || card.price_label ? "." : ""}${card.law ? ` ${card.law}` : ""}`;
      return done(reply, [card], hi ? [] : [...(svc ? [`Book the ${lowerFirst(note.title)}`] : []), "Explain in Hindi"], { topic: "explain", lang: hi && note.hi ? "hi" : "en", ...(svc ? { treatment_id: svc.id } : {}) });
    }

    case "price": {
      const svc = service ? svcFor(service) : null;
      if (svc) {
        const item = priceItem(svc, s);
        const card: ObgynPricesCard = { type: "obgyn_prices", title: hi ? "कीमत" : svc.data.name, groups: [{ category: svc.data.category, label: CATEGORY_LABEL[svc.data.category] ?? "Services", items: [item] }], note: hi ? "ये क्लिनिक की अपनी कीमतें हैं।" : "The clinic's own price.", actions: [{ kind: "ask", label: hi ? "बुक करें" : `Book the ${lowerFirst(svc.data.name)}`, message: `Book the ${lowerFirst(svc.data.name)}` }] };
        return done(hi ? `${svc.data.name}: ${item.price_label}।` : `The ${lowerFirst(svc.data.name)} is ${item.price_label}${item.weeks_label && item.weeks_label !== "Cervical screening" ? `, at ${lowerFirst(item.weeks_label)}` : ""}.`, [card], hi ? [] : [`Book the ${lowerFirst(svc.data.name)}`, "What does a delivery cost?"], { topic: "price", treatment_id: svc.id });
      }
      const card: ObgynPricesCard = { type: "obgyn_prices", title: hi ? `${brand.name} की कीमतें` : `${brand.name}'s prices`, groups: priceGroups(res, s), note: hi ? "ये क्लिनिक की अपनी कीमतें हैं। डिलीवरी पैकेज अलग से हैं।" : "The clinic's own prices. Delivery packages are separate.", actions: [{ kind: "ask", label: hi ? "डिलीवरी पैकेज" : "Delivery packages", message: "What does a delivery cost?" }] };
      return done(hi ? "क्लिनिक की कीमतें नीचे हैं।" : "Here are the clinic's prices for visits, scans and tests. Delivery packages are separate.", [card], hi ? [] : ["What does a delivery cost?", "Book a scan"], { topic: "price" });
    }

    case "more":
    case "book": {
      // "Book a scan": the scan her dates say is next, when an earlier turn gave them; otherwise she chooses.
      let named = service && service !== "scan" ? svcFor(service) : null;
      if (service === "scan" && !named) {
        const lmp = (ctx.topic === "due" || ctx.topic === "weeks") && ctx.day && ctx.day <= today ? ctx.day : null;
        if (lmp) {
          const steps = timelineOf({ status: "ongoing", lmp }, s.schedule, { visits: [], scans: [], labs: [], vaccines: [], appointments: [] }, `${today}T00:00`).filter((x) => x.kind === "scan" && x.service_id && x.window.to >= today);
          const step = steps.find((x) => x.window.from <= today) ?? steps[0];
          named = step ? (res.treatments.find((x) => x.id === step.service_id) ?? null) : null;
        }
        if (!named) {
          const rad = res.providers.find(isRadiologist);
          const vd = rad?.data.kind === "visiting" ? visitingDays(rad.data.hours) : null;
          const scans = res.treatments.filter((x) => x.data.category === "scan" && x.data.price > 0).sort((a, b) => (s.schedule.find((y) => y.service_id === a.id)?.from ?? 99) - (s.schedule.find((y) => y.service_id === b.id)?.from ?? 99));
          return done(
            hi ? "कौन-सा स्कैन बुक करना है? नीचे से चुनें।" : `Which scan would you like?${rad ? ` Scans are with ${rad.data.name}${vd?.label ? `, on ${vd.label}` : ""}.` : ""} Tell me your weeks or the first day of your last period, and I'll say which one is next.`,
            [{ type: "obgyn_prices", title: hi ? "स्कैन" : "Scans", groups: [{ category: "scan", label: "Scans", items: scans.map((x) => priceItem(x, s)) }], note: hi ? "ये क्लिनिक की अपनी कीमतें हैं।" : "The clinic's own prices.", actions: scans.slice(0, 5).map((x) => ({ kind: "ask" as const, label: `Book the ${lowerFirst(x.data.name)}`, message: `Book the ${lowerFirst(x.data.name)}` })) }],
            scans.slice(0, 4).map((x) => `Book the ${lowerFirst(x.data.name)}`),
            { topic: "book" },
          );
        }
      }
      if (topic === "more" && ctx.topic === "book" && ctx.day && ctx.day >= today) when.day = addDays(ctx.day, 1);
      const svc = named ?? (topic === "more" || !service ? ctxSvc : null) ?? (service && ["pcos", "fertility", "menopause", "contraception", "laparoscopy", "consult"].includes(service) ? visitService(res, s, "consultation") : null) ?? visitService(res, s, "consultation");
      if (!svc) return handOff();
      const topicDoctor = service && ["pcos", "fertility", "menopause", "contraception", "laparoscopy"].includes(service) ? doctorFor(service as "pcos", res, s) : null;
      const prefer = topicDoctor?.id ?? (ctx.provider_id && providersFor(svc, res).some((p) => p.id === ctx.provider_id) ? ctx.provider_id : null);
      const f = await times(svc, prefer);
      const cards: Card[] = [slotsCard(res, svc, f, today, lang, prefer ? { id: prefer, name: nameOf(res, prefer) } : null)];
      const first = f.slots[0] ? slotOption(f.slots[0], today, nameOf(res, f.slots[0].provider_id), svc.id) : null;
      if (!first) {
        cards.push(handoff(contact, lang, brand.name));
        return done(hi ? "अगले तीन हफ़्तों में कोई समय खाली नहीं है। WhatsApp पर लिखें, टीम समय ढूँढ देगी।" : "There's nothing free in the next three weeks. Message us on WhatsApp and the desk will find you a time.", cards, [], { topic: "book", treatment_id: svc.id }, false);
      }
      const doc = res.providers.find((p) => p.id === first.provider_id);
      const vd = doc?.data.kind === "visiting" ? visitingDays(doc.data.hours) : null;
      const whyLine = f.why === "closed" ? "The clinic is closed that day. " : f.why === "away" ? `${first.dentist} isn't in that day. ` : f.why === "full" ? "That day is fully booked. " : "";
      const reply = hi
        ? `${svc.data.name} (${money(svc.data.price)}) के लिए सबसे जल्दी खाली समय ${first.label} है, ${first.dentist} के साथ।`
        : `${whyLine}The ${lowerFirst(svc.data.name)} is with ${first.dentist}, ${money(svc.data.price)}.${vd?.label ? ` ${first.dentist} sees patients only on ${vd.label}.` : ""} The earliest free time is ${atLabel(first)}. Tap a time to book it.`;
      return done(reply, cards, hi ? [] : ["Show me more free times", ...(svc.data.category === "scan" ? [`What is the ${lowerFirst(svc.data.name)}?`] : ["Which doctor do I need?"])], { topic: "book", treatment_id: svc.id, provider_id: first.provider_id, day: first.date, ...(when.window ? { window: when.window } : {}), ...(when.after ? { after: when.after } : {}) }, true);
    }

    case "doctor": {
      type Route = { topic: Parameters<typeof doctorFor>[0]; reason: string; reason_hi: string; visit: "antenatal" | "consultation" };
      const ROUTES: Partial<Record<ServiceWord, Route>> = {
        pregnant: { topic: "pregnancy", visit: "antenatal", reason: "Congratulations. Your first visit is with the obstetrician, between 6 and 10 weeks, usually with the dating scan.", reason_hi: "बधाई हो। आपकी पहली विज़िट 6 से 10 हफ़्तों के बीच प्रसूति विशेषज्ञ के साथ होगी, आमतौर पर डेटिंग स्कैन के साथ।" },
        pcos: { topic: "pcos", visit: "consultation", reason: "Period problems have many causes, so this doesn't guess at yours. The gynaecologist who sees period problems and PCOS is the right person to start with.", reason_hi: "पीरियड की परेशानी के कई कारण होते हैं, इसलिए यहाँ अंदाज़ा नहीं लगाया जाता। पीरियड और पीसीओएस देखने वाली डॉक्टर से शुरुआत करें।" },
        fertility: { topic: "fertility", visit: "consultation", reason: "Fertility starts with a consultation, for both of you if you can. If it helps, follicle monitoring tracks a cycle by ultrasound.", reason_hi: "गर्भधारण की कोशिश में शुरुआत कंसल्टेशन से होती है। ज़रूरत हो तो फ़ॉलिकल मॉनिटरिंग से एक चक्र देखा जाता है।" },
        menopause: { topic: "menopause", visit: "consultation", reason: "For changes around the menopause, start with a consultation with the gynaecologist.", reason_hi: "मेनोपॉज़ के आसपास के बदलावों के लिए गायनेकोलॉजिस्ट से कंसल्टेशन करें।" },
        contraception: { topic: "contraception", visit: "consultation", reason: "For contraception, a consultation goes through the options that suit you.", reason_hi: "गर्भनिरोध के लिए कंसल्टेशन में आपके लिए सही विकल्प बताए जाते हैं।" },
        laparoscopy: { topic: "laparoscopy", visit: "consultation", reason: "A laparoscopy starts with a consultation, where the doctor explains whether it's needed and what happens on the day.", reason_hi: "लैप्रोस्कोपी की शुरुआत कंसल्टेशन से होती है।" },
      };
      const route = service ? ROUTES[service] : undefined;
      if (!route) {
        return done(hi ? "बताइए क्या हो रहा है, अपने शब्दों में, मैं बता दूँगी किससे मिलना है। मैं निदान नहीं करती।" : "Tell me what's going on, in your own words, and I'll suggest who to see. I won't diagnose anything.", [], hi ? [] : ["I think I'm pregnant", "My periods are irregular", "We're trying for a baby"], { topic: "doctor" });
      }
      const doc = doctorFor(route.topic, res, s);
      const svc = visitService(res, s, route.visit) ?? visitService(res, s, "consultation");
      if (!doc || !svc) return handOff();
      const f = await times(svc, doc.id);
      const first = f.slots[0] ? slotOption(f.slots[0], today, nameOf(res, f.slots[0].provider_id), svc.id) : null;
      const vd = doc.data.kind === "visiting" ? visitingDays(doc.data.hours) : { days: [], label: "" };
      const card: ObgynDoctorCard = {
        type: "obgyn_doctor",
        id: doc.id,
        name: doc.data.name,
        specialty_label: specialtyLabel(doc.data.specialty),
        focus: focusOf(s, doc),
        kind: doc.data.kind === "visiting" ? "visiting" : "in_house",
        days_label: vd.label,
        visit: { treatment_id: svc.id, name: svc.data.name, duration_label: `${svc.data.duration} min`, price_label: money(svc.data.price) },
        reason: hi ? route.reason_hi : route.reason,
        next: first,
        note: hi ? "यह निदान नहीं है। बहुत ज़्यादा ख़ून या तेज़ दर्द हो तो अभी फ़ोन करें।" : "This isn't a diagnosis. Very heavy bleeding or severe pain? Call us now instead.",
        actions: first ? [bookAction(first, lang)] : [],
      };
      const cards: Card[] = [card, slotsCard(res, svc, f, today, lang, { id: doc.id, name: doc.data.name })];
      const reply = hi
        ? `${route.reason_hi} ${doc.data.name} से मिलें। ${first ? `सबसे जल्दी खाली समय: ${first.label}।` : ""} यह निदान नहीं है।`
        : `${route.reason} At ${brand.name}, that's ${doc.data.name} (${lowerFirst(focusOf(s, doc))}). ${cap(lowerFirst(svc.data.name))} is ${money(svc.data.price)}${first ? `, and the next free time is ${atLabel(first)}` : ""}. This isn't a diagnosis: very heavy bleeding or severe pain, call us now instead.`;
      return done(reply, cards, hi ? [] : ["Show me more free times", "What are your timings?"], { topic: "book", treatment_id: svc.id, provider_id: doc.id });
    }

    case "hours": {
      const card = hoursCard(env, clinic, contact, lang);
      const reply = hi ? `${card.open_now ? "अभी खुला है।" : "अभी बंद है।"} ${LABOUR_ROOM_HI}${business.address ? ` पता: ${business.address}।` : ""}` : `${card.label}. Our hours: ${hoursText(clinic.hours)}. ${LABOUR_ROOM}${business.address ? ` We're at ${business.address}.` : ""}`;
      const f = matchFaqs(text, site.faqs);
      const cards: Card[] = [card];
      if (f.length && /park|parking|reach|bus|lift|wheelchair|visit(ing)? hours|husband|partner/i.test(text)) cards.push({ type: "faq", items: f.map(({ q, a }) => ({ q, a })) } satisfies FaqCard);
      return done(reply, cards, hi ? [] : ["Book a visit", "Is delivery cashless with insurance?"], { topic: "hours" });
    }

    default: {
      const f = matchFaqs(text, site.faqs);
      if (f.length) return done(f[0]!.a, [{ type: "faq", items: f.map(({ q, a }) => ({ q, a })) }], hi ? [] : ["When is my baby due?", "Book a scan"], { topic: "faq" });
      return handOff();
    }
  }
}

/** Facts the AI may use when it rewords an answer: hours, the labour room, prices, packages, the schedule and the clinic's notes. */
export async function obgynFacts(env: Env, site: SiteContent): Promise<string[]> {
  const [res, clinic, business, s] = await Promise.all([resources(env), clinicSettings(env), businessOf(env), obgynSettings(env)]);
  const lines = [`Hours: ${hoursText(clinic.hours)}. ${LABOUR_ROOM} Address: ${business.address}.`];
  for (const t of res.treatments.filter((x) => x.data.price > 0)) lines.push(`Price: ${t.data.name} ${money(t.data.price)}.`);
  for (const x of s.schedule) lines.push(`Schedule: ${x.name}, ${weeksLabel(x)}.`);
  for (const p of res.providers.filter(isDoctor)) lines.push(`Doctor: ${p.data.name}, ${specialtyLabel(p.data.specialty)}: ${focusOf(s, p)}${p.data.kind === "visiting" ? `, visiting ${visitingDays(p.data.hours).label}` : ""}.`);
  for (const n of site.obgyn_explain ?? []) lines.push(`About the ${n.title}: ${n.text}`);
  lines.push(`Insurance: ${insuranceLine(site)}`);
  return lines;
}

// ---------- A patient's page ----------

const OPEN = "obgyn-open";
const DOB = /^\d{4}-\d{2}-\d{2}$/;
const m = (amount: number): Money => ({ amount, label: money(amount) });

/** Her page before her date of birth opens it: her first name, and what opens it. */
function lockedPage(person: Person, dob: string): MeBody {
  const page: MeObgyn = {
    product: "obgyn",
    first_name: person.first,
    locked: true,
    check: dob ? { kind: "dob", label: "Your date of birth", hint: "As it is on your records at the clinic. It keeps your page private." } : { kind: "call", label: "Call the clinic to open your page", hint: "Your date of birth isn't on our records yet. Call the clinic, and they'll add it." },
    pregnancy: null,
    postnatal: null,
    upcoming: [],
    recent: [],
    reports: [],
    prescriptions: [],
    vaccines: [],
    invoices: [],
    balance: m(0),
    // Nothing that hints at what the page is about until it's open.
    reminder: null,
    reminder_rule: "",
    law: "",
  };
  return page;
}

/** What every reminder keeps to, on her page. */
const REMINDER_RULE = "Private by design. Reminders say when and where, never a test or a condition.";

/** The day-before reminder for her next visit, in the clinic's own words (the same template the reminder job sends). */
async function reminderFor(env: Env, person: Person, next: Rec<Appt> | undefined, doctor: string): Promise<MeObgyn["reminder"]> {
  if (!next) return null;
  const day = next.data.start.slice(0, 10);
  if (day <= todayOf(env)) return null;
  const [brand, pt] = await Promise.all([brandOf(env), getRec<PatientFull>(env.DB, person.id, "patient")]);
  const lang = pt?.data.language || "en";
  const text = await say(env, "obgyn", "reminder", lang, { name: person.first, doctor: doctor || brand.name, day: formatDate(day, { weekday: true, noYear: true }), time: formatTime(next.data.start), clinic: brand.name });
  return { when_label: `${formatDate(addDays(day, -1), { weekday: true, noYear: true })}, the day before`, text };
}

async function docLink(env: Env, purpose: "invoice" | "rx", id: string, expires: string): Promise<string | null> {
  if (!env.LINK_SECRET || env.LINK_SECRET.length < 16) return null;
  const { token } = await expiringToken(env, purpose, id, Math.max(0, daysBetween(todayOf(env), expires)));
  return `${await originOf(env)}/p/${purpose}/${token}`;
}

function invoiceItem(inv: Rec<Inv>, link: string | null): InvoiceItem {
  const total = inv.amount ?? 0;
  const first = inv.data.items?.[0]?.desc ?? "";
  const more = (inv.data.items?.length ?? 0) - 1;
  return {
    number: inv.data.number ?? "",
    date: inv.data.date,
    date_label: formatDate(inv.data.date),
    label: `${first}${more > 0 ? ` and ${more} more` : ""}`,
    total: m(total),
    paid: m(inv.data.paid ?? 0),
    due: m(dueOf(inv)),
    due_date: inv.data.due_date || inv.data.date,
    due_date_label: formatDate(inv.data.due_date || inv.data.date),
    status: inv.data.status,
    status_label: inv.data.status === "paid" ? "Paid" : inv.data.status === "part_paid" ? "Part paid" : "To pay",
    link,
  };
}

/** Her whole page, once her date of birth has opened it. */
async function fullPage(env: Env, person: Person, expires: string): Promise<MeObgyn> {
  const now = nowOf(env);
  const today = now.date;
  const [res, s, appts, pregs, labs, scans, vaccines, invoices, rxs] = await Promise.all([
    resources(env),
    obgynSettings(env),
    listAll<Appt>(env.DB, "appointment", { parent: person.id, sort: "-start" }),
    listAll<Preg>(env.DB, "pregnancy", { parent: person.id, sort: "-day" }),
    listAll<Lab>(env.DB, "lab_test", { parent: person.id, sort: "-day", limit: 20 }),
    listAll<Scan>(env.DB, "scan", { parent: person.id, sort: "-day", limit: 20 }),
    listAll<Vax>(env.DB, "vaccine", { parent: person.id, sort: "day" }),
    listAll<Inv>(env.DB, "invoice", { parent: person.id, sort: "-day" }),
    listAll<{ provider_id: string; date: string; items: unknown[] }>(env.DB, "prescription", { parent: person.id, sort: "-day", limit: 10 }),
  ]);
  const who = (id: string) => nameOf(res, id);
  const current = pregs.find((p) => p.data.status === "ongoing") ?? null;
  const lastBirth = pregs.find((p) => p.data.status === "delivered" && p.data.outcome_on && daysBetween(p.data.outcome_on, today) <= 84) ?? null;
  const world = await worldOf(env, [current, lastBirth].filter((x): x is Rec<Preg> => !!x));
  let pregnancy: MeObgyn["pregnancy"] = null;
  let vaccineSteps: TimelineStep[] = [];
  if (current) {
    const d = datesOf(current.data, today)!;
    const steps = timelineOf(current.data, s.schedule, evidenceOf(current, world, today), now.at);
    vaccineSteps = steps.filter((x) => x.kind === "vaccine");
    const nx = nextStep(steps);
    const notes = s.weekly.on && current.data.weekly ? s.weekly.notes.filter((n) => n.week <= d.week).sort((a, b) => b.week - a.week) : [];
    pregnancy = {
      id: current.id,
      week: d.week,
      day: d.day,
      label: d.label,
      trimester: d.trimester,
      trimester_label: TRIMESTERS[d.trimester],
      progress: d.progress,
      lmp: d.lmp,
      lmp_label: formatDate(d.lmp, { long: true }),
      edd: d.edd,
      edd_label: longDate(d.edd),
      counted: d.by === "scan" ? "Your due date is from your dating scan." : "Counted as 280 days from your last period.",
      doctor: who(current.data.doctor_id),
      steps: steps.map((x) => stepItem(x, res, today, true)),
      next: nx ? stepItem(nx, res, today, true) : null,
      week_note: notes[0]?.text ?? null,
    };
  }
  let postnatal: StepItem | null = null;
  if (!current && lastBirth) {
    const step = timelineOf(lastBirth.data, s.schedule, evidenceOf(lastBirth, world, today), now.at).find((x) => x.after_birth);
    postnatal = step ? stepItem(step, res, today, true) : null;
  }
  const reports: ReportItem[] = [
    ...labs.filter((l) => l.data.date >= addDays(today, -365)).map((l): ReportItem => {
      const status: ReportItem["status"] = l.data.status === "ordered" || l.data.status === "sample" ? "waiting" : l.data.abnormal && l.data.status !== "reviewed" ? "doctor" : "ready";
      return { id: l.id, kind: "lab", name: labLabel(l.data.test), date: l.data.date, date_label: formatDate(l.data.date), status, status_label: status === "waiting" ? "Not back yet" : status === "doctor" ? "Your doctor goes through it with you" : "Ready" };
    }),
    ...scans.filter((x) => x.data.date >= addDays(today, -365)).map((x): ReportItem => ({ id: x.id, kind: "scan", name: scanLabel(x.data.type), date: x.data.date, date_label: formatDate(x.data.date), status: x.data.status === "reported" ? "ready" : "waiting", status_label: x.data.status === "reported" ? "Ready" : "Report being written" })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const vax: VaccineItem[] = [
    ...vaccines.filter((v) => v.data.status !== "skipped").map((v): VaccineItem => ({ name: vaccineLabel(v.data.vaccine), dose_label: (v.data.dose ?? 1) > 1 || v.data.vaccine === "hpv" ? `Dose ${v.data.dose ?? 1}` : "", status: v.data.status === "given" ? "given" : "due", status_label: v.data.status === "given" ? "Given" : "Due", date: v.data.given_on || v.data.due_on, date_label: formatDate(v.data.given_on || v.data.due_on) })),
    ...vaccineSteps.filter((x) => !["done", "missed", "skipped"].includes(x.status)).map((x): VaccineItem => ({ name: vaccineLabel(x.record), dose_label: "", status: x.status === "later" ? "later" : "due", status_label: x.status === "later" ? `${shortDate(x.window.from, today)} to ${shortDate(x.window.to, today)}` : x.status === "booked" ? "Booked" : "Due now", date: x.window.from, date_label: formatDate(x.window.from) })),
  ];
  const items: InvoiceItem[] = [];
  for (const inv of invoices.filter((i) => i.data.status !== "cancelled" && i.data.status !== "draft")) items.push(invoiceItem(inv, await docLink(env, "invoice", inv.id, expires)));
  const prescriptions = [];
  for (const rx of rxs) prescriptions.push({ date: rx.data.date, date_label: formatDate(rx.data.date), dentist: who(rx.data.provider_id), medicines: rx.data.items?.length ?? 0, link: await docLink(env, "rx", rx.id, expires) });
  const coming = upcomingOf(appts, now.at);
  const nextAppt = coming.find((a) => a.data.status !== "cancelled");
  return {
    product: "obgyn",
    first_name: person.first,
    locked: false,
    check: null,
    pregnancy,
    postnatal,
    reminder: await reminderFor(env, person, nextAppt, nextAppt ? who(nextAppt.data.provider_id) : ""),
    reminder_rule: REMINDER_RULE,
    law: LAW_LINE,
    upcoming: coming.map((a) => visitItem(env, a, who(a.data.provider_id), now)),
    recent: appts.filter((a) => a.data.status === "done").slice(0, 5).map((a) => visitItem(env, a, who(a.data.provider_id), now)),
    reports,
    prescriptions,
    vaccines: vax,
    invoices: items,
    balance: m(items.reduce((sum, i) => sum + i.due.amount, 0)),
  };
}

/** Her page with the shared parts (brand, contact, expiry, suggestions), as the shared GET gives them. */
async function pageWith(env: Env, body: MeObgyn, expires: string): Promise<MePage> {
  const [brand, business, site] = await Promise.all([brandOf(env), businessOf(env), siteOf(env)]);
  return { ...body, brand, contact: contactOf(business, site), expires, suggestions: body.locked ? [] : ME_SUGGESTIONS } as MePage;
}

const ME_SUGGESTIONS = ["What week am I?", "When is my next visit?", "Is my report ready?", "What do I still owe?", "Which vaccines are due?"];

/** The key her date of birth gives: signed for her, this link and that date of birth, until the end of the next day. */
async function keyFor(env: Env, person: Person, token: string, dob: string) {
  return expiringToken(env, OPEN, person.id, 1, `${token}|${dob}`);
}

async function checkKey(env: Env, person: Person, token: string, key: unknown): Promise<void> {
  const pt = await getRec<PatientFull>(env.DB, person.id, "patient");
  const dob = pt?.data.dob ?? "";
  try {
    if (typeof key !== "string" || !dob) throw new Error();
    const { id } = await readExpiring(env, OPEN, key, () => `${token}|${dob}`);
    if (id !== person.id) throw new Error();
  } catch {
    throw new HttpError(401, "Your page has locked again. Enter your date of birth to open it.");
  }
}

/** "1994-03-12", "12/03/1994" or "12-3-1994" → YYYY-MM-DD, or "". */
const dobOf = (v: unknown) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (DOB.test(s)) return s;
  return fromDmy(s) ?? "";
};

const siteMe = new Hono<AppEnv>();

/** Opens her page with her date of birth: { dob } → { ok, key, key_expires, page }. Five tries an hour. */
siteMe.post("/:token/obgyn/open", async (c) => {
  await liveSite(c.env);
  const token = c.req.param("token");
  const { person, expires } = await personFromToken(c.env, token);
  await rateLimit(c.env, clientIp(c.req.raw), "obgyn-open-ip", 30);
  await rateLimit(c.env, `me|${person.id}`, "obgyn-open", 5);
  const b = await body<{ dob?: unknown }>(c.req.raw, 500);
  const given = dobOf(b.dob);
  if (!given) throw bad("Enter your date of birth, like 12/03/1994.", "dob");
  const pt = await getRec<PatientFull>(c.env.DB, person.id, "patient");
  const dob = pt?.data.dob ?? "";
  if (!dob) throw new HttpError(403, "Your date of birth isn't on our records yet. Call the clinic, and they'll add it.");
  if (given !== dob) throw new HttpError(403, "That date of birth doesn't match our records. Check it, or call the clinic.", "dob");
  const k = await keyFor(c.env, person, token, dob);
  return c.json({ ok: true, key: k.token, key_expires: k.expires, page: await pageWith(c.env, await fullPage(c.env, person, expires), expires) });
});

/** Her page again (after a refresh): { key } → page. */
siteMe.post("/:token/obgyn/page", async (c) => {
  await liveSite(c.env);
  const token = c.req.param("token");
  const { person, expires } = await personFromToken(c.env, token);
  const b = await body<{ key?: unknown }>(c.req.raw, 1000);
  await rateLimit(c.env, `me|${person.id}`, "obgyn-page", 120);
  await checkKey(c.env, person, token, b.key);
  return c.json(await pageWith(c.env, await fullPage(c.env, person, expires), expires));
});

/** Questions about her own records: { key, message } → answer. */
siteMe.post("/:token/obgyn/ask", async (c) => {
  await liveSite(c.env);
  const token = c.req.param("token");
  const { person, expires } = await personFromToken(c.env, token);
  const b = await body<{ key?: unknown; message?: unknown }>(c.req.raw, 4000);
  await checkKey(c.env, person, token, b.key);
  await rateLimit(c.env, `me|${person.id}`, "me-ask", 60);
  const message = typeof b.message === "string" ? b.message.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, 1000) : "";
  if (!message) throw bad("Type a question first.", "message");
  const page = await pageWith(c.env, await fullPage(c.env, person, expires), expires);
  const site = await siteOf(c.env);
  return c.json((await ownAnswer(c.env, page, message, site)) ?? (await offAnswer(c.env, page, message)));
});

/** She cancels one of her own future visits: { key, reason? } → { ok, reply, appointment }. The front desk is told. */
siteMe.post("/:token/obgyn/appointments/:id/cancel", async (c) => {
  await liveSite(c.env);
  const token = c.req.param("token");
  const { person } = await personFromToken(c.env, token);
  await rateLimit(c.env, `me|${person.id}`, "me-cancel", 10);
  const b = await body<{ key?: unknown; reason?: unknown }>(c.req.raw, 2000);
  await checkKey(c.env, person, token, b.key);
  const reason = typeof b.reason === "string" ? b.reason.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, 300) : "";
  const visit = await cancelOwn(c.env, person, c.req.param("id"), reason);
  const when = /^(Today|Tomorrow)/.test(visit.label) ? lowerFirst(visit.label) : `on ${visit.label}`;
  return c.json({ ok: true, reply: `Your visit ${when} is cancelled, and the clinic has been told. Book another time whenever you're ready.`, appointment: visit });
});

async function offAnswer(_env: Env, page: MePage, text: string): Promise<SiteAnswer> {
  const lang: Lang = /[\u0900-\u097f]/.test(text) ? "hi" : "en";
  return { reply: handoffReply(page.contact, lang, page.brand.name), cards: [handoff(page.contact, lang, page.brand.name)], suggestions: page.suggestions };
}

/** Answers from her own records (null: a person answers). */
export async function ownAnswer(env: Env, page: MePage, text: string, site: SiteContent): Promise<SiteAnswer | null> {
  const p = page as MeObgyn & MePage;
  const lang: Lang = /[\u0900-\u097f]/.test(text) ? "hi" : "en";
  const hi = lang === "hi";
  const read = readSite(text, todayOf(env));
  if (read.danger.length) {
    const reasons = read.danger.map((d) => DANGER_LABEL[d][lang]);
    return { reply: hi ? `कृपया अभी ${p.contact.phone_label} पर फ़ोन करें। ${LABOUR_ROOM_HI}` : `Please call us now on ${p.contact.phone_label}. ${needsDoctor(reasons)} ${LABOUR_ROOM}`, cards: [dangerCard(p.contact, reasons, lang, text)], suggestions: [] };
  }
  if (asksSex(text)) {
    const card = lawCard(lang, p.brand.name);
    return { reply: card.text, cards: [card], suggestions: p.suggestions };
  }
  if (p.locked) return { reply: hi ? "पहले अपनी जन्मतिथि डालकर पेज खोलें, फिर मैं आपके रिकॉर्ड से जवाब दूँगी।" : "Open your page with your date of birth first, and I'll answer from your records.", cards: [], suggestions: [] };
  const t = ` ${text.toLowerCase()} `;
  const visits = (title: string): Card => ({ type: "visits", title, items: p.upcoming, actions: p.upcoming.filter((v) => v.can_cancel).map((v) => ({ kind: "cancel" as const, label: `Cancel ${/^(Today|Tomorrow)/.test(v.label) ? lowerFirst(v.label) : v.label}`, appointment_id: v.id })) });
  if (/\b(cancel\w*|can'?t (come|make it)|not coming)\b|रद्द/.test(t)) {
    if (!p.upcoming.length) return { reply: "You don't have a visit booked, so there's nothing to cancel.", cards: [], suggestions: p.suggestions };
    return { reply: "Tap Cancel on the visit you can't make. The desk is told straight away.", cards: [visits("Your visits")], suggestions: ["When is my next visit?"] };
  }
  if (/\b(what week|which week|how many weeks|due date|when am i due|what'?s next|next step|schedule)\b|कितने हफ़्ते|डिलीवरी की तारीख|आगे क्या/.test(t)) {
    if (!p.pregnancy) return { reply: p.postnatal ? `Your next step is the ${lowerFirst(p.postnatal.name)}: ${lowerFirst(p.postnatal.window_label)}.` : "There's no pregnancy on your page. Call the clinic if you think there should be.", cards: [], suggestions: p.suggestions };
    const g = p.pregnancy;
    const nx = g.next;
    const card: ObgynDueCard = { type: "obgyn_due", title: "Your dates", lmp: g.lmp, lmp_label: g.lmp_label, edd: g.edd, edd_label: g.edd_label, week: g.week, day: g.day, label: g.label, trimester: g.trimester, trimester_label: g.trimester_label, progress: g.progress, counted: g.counted, next: nx, steps: g.steps, note: "From your records at the clinic.", actions: [] };
    const nextLine = nx ? (nx.booked ? ` Next: the ${lowerFirst(nx.name)}, booked for ${lowerFirst(nx.booked.label)}.` : ` Next: the ${lowerFirst(nx.name)}, ${lowerFirst(nx.window_label)}.`) : "";
    return { reply: hi ? `आज आप ${g.week} हफ़्ते ${g.day} दिन की हैं। डिलीवरी की तारीख़: ${dayIn("hi", g.edd)} ${g.edd.slice(0, 4)}।` : `You're ${g.label} today, and your due date is ${g.edd_label}.${nextLine}`, cards: [card], suggestions: nx?.service && !nx.booked ? [`Book the ${lowerFirst(nx.name)}`, ...p.suggestions.slice(1, 3)] : p.suggestions };
  }
  if (/\b(reports?|results?|ready)\b|रिपोर्ट/.test(t)) {
    if (!p.reports.length) return { reply: "There are no reports on your page yet.", cards: [], suggestions: p.suggestions };
    const r = p.reports[0]!;
    const line = r.status === "ready" ? `Your ${lowerFirst(r.name)} from ${r.date_label} is ready: collect a copy from the desk, and your doctor goes through it at your next visit.` : r.status === "doctor" ? `Your doctor goes through your ${lowerFirst(r.name)} from ${r.date_label} with you in person. The clinic will call you to fix a time.` : `Your ${lowerFirst(r.name)} from ${r.date_label} isn't back yet.`;
    return { reply: line, cards: [{ type: "obgyn_reports", items: p.reports, note: "Results are explained by your doctor. This page shows only whether each one is ready." }], suggestions: p.suggestions };
  }
  if (/\b(prescriptions?|medicines?|tablets?)\b|दवा|पर्चा/.test(t)) {
    if (!p.prescriptions.length) return { reply: "There are no prescriptions on your page. Call the clinic if you were expecting one.", cards: [], suggestions: p.suggestions };
    return { reply: "Your prescriptions are below. For any question about your medicines, call the clinic.", cards: [{ type: "prescriptions", items: p.prescriptions, note: "Take medicines only as your doctor prescribed. Call the clinic with any question." }], suggestions: p.suggestions };
  }
  if (/\b(vaccin\w*|tdap|injection|jab)\b|टीका/.test(t)) {
    return { reply: p.vaccines.length ? `${p.vaccines.map((v) => `${v.name}${v.dose_label ? ` (${v.dose_label.toLowerCase()})` : ""}: ${v.status_label.toLowerCase()}`).join("; ")}.` : "There are no vaccines on your page.", cards: [{ type: "obgyn_vaccines", items: p.vaccines, note: "From the clinic's schedule and your records." }], suggestions: p.suggestions };
  }
  if (/\b(owe|due|balance|pay\w*|bills?|invoices?|how much)\b|बिल|बाक़ी|बाकी/.test(t)) {
    const n = p.invoices.filter((i) => i.due.amount > 0);
    return { reply: p.balance.amount > 0 ? `You have ${p.balance.label} left to pay${n.length > 1 ? ` across ${n.length} bills` : ""}. Each bill opens with a UPI link to pay it.` : "Nothing is due. Thank you.", cards: [{ type: "money", title: "Your bills", items: p.invoices, balance: p.balance, actions: [] }], suggestions: p.suggestions };
  }
  if (/\b(next|upcoming|appointment|visit|booked)\b|अगली/.test(t) && !/\bbook\b/.test(t)) {
    const v = p.upcoming[0];
    return { reply: v ? `Your next visit is ${/^(Today|Tomorrow)/.test(v.label) ? lowerFirst(v.label) : `on ${v.label}`} with ${v.dentist}.` : "You don't have a visit booked. Book one on the website or message us on WhatsApp.", cards: [visits("Your visits")], suggestions: p.suggestions };
  }
  // Booking and plain-words questions: the site's assistant, with her dates where they help.
  if (read.topic === "book" || read.topic === "explain" || read.topic === "more") {
    // From her own dates when the question is about her next scan.
    const r = await askObgyn(env, site, text, p.pregnancy ? { topic: "due", day: p.pregnancy.lmp } : {});
    return { reply: r.reply, cards: r.cards, suggestions: r.suggestions };
  }
  return null;
}

/** On the shared routes (GET /api/public/me/:token and its /ask) the page stays locked until her date of birth opens it. */
async function obgynPage(env: Env, person: Person): Promise<MeBody> {
  const pt = await getRec<PatientFull>(env.DB, person.id, "patient");
  return lockedPage(person, pt?.data.dob ?? "");
}

// ---------- POST /api/public/site/due-date ----------

const siteRoutes = new Hono<AppEnv>();

/** The due date, her week and the clinic's schedule from her last period: { lmp } (a date, or as typed) or { weeks, days }. With the next step's free times. */
siteRoutes.post("/due-date", async (c) => {
  const site = await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-due", 60);
  const b = await body<{ lmp?: unknown; weeks?: unknown; days?: unknown }>(c.req.raw, 2000);
  const today = todayOf(c.env);
  let lmp = typeof b.lmp === "string" ? (DOB.test(b.lmp.trim()) ? b.lmp.trim() : pastDateIn(b.lmp.slice(0, 100), today)) : null;
  const weeks = Number(b.weeks);
  if (!lmp && Number.isInteger(weeks) && weeks >= 0 && weeks <= 42) {
    const days = Number.isInteger(Number(b.days)) ? Math.min(6, Math.max(0, Number(b.days))) : 0;
    lmp = addDays(today, -(weeks * 7 + days));
  }
  if (!lmp) throw bad("Enter the first day of your last period, like 8 July 2026.", "lmp");
  if (lmp > today) throw bad("That date is still to come. Check the year?", "lmp");
  if (daysBetween(lmp, today) > 300) throw bad("That's more than 42 weeks ago. Please call the clinic.", "lmp");
  const message = Number.isInteger(weeks) && !b.lmp ? `I'm ${weeks} weeks${b.days ? ` ${Number(b.days)} days` : ""} pregnant` : `My last period started on ${formatDate(lmp, { long: true })}`;
  const r = await askObgyn(c.env, site, message, { topic: "due" });
  const answer: SiteAnswer & { context: AskContext } = { reply: r.reply, cards: r.cards, suggestions: r.suggestions, context: r.context };
  return c.json(answer);
});

// ---------- The website's parts ----------

export const obgynWeb: WebParts = {
  suggestions: () => ["When is my baby due?", "I'm 12 weeks pregnant, what's next?", "Book a scan", "My periods are irregular", "What does a delivery cost?"],
  live: (env, site) => obgynLive(env, site),
  defaults: (env, base, brand: Brand, business: Business) => obgynDefaults(env, base, brand, business),
  clean: (_env, pick, out) => {
    const raw = pick("obgyn_explain");
    const list = raw === undefined || raw === null ? [] : raw;
    if (!Array.isArray(list)) throw bad("The plain-words notes must be a list.", "obgyn_explain");
    if (list.length > 24) throw bad("Plain-words notes: 24 at most.", "obgyn_explain");
    const seen = new Set<string>();
    const clean = (v: unknown, max: number, label: string, required = false) => {
      const s = typeof v === "string" ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim() : "";
      if (required && !s) throw bad(`${label} is needed.`, "obgyn_explain");
      if (s.length > max) throw bad(`${label} is too long (${max} characters at most).`, "obgyn_explain");
      return s;
    };
    out.obgyn_explain = list.map((x) => {
      const o = x && typeof x === "object" ? (x as Record<string, unknown>) : {};
      const key = typeof o.key === "string" ? o.key : "";
      if (!EXPLAIN_KEYS[key]) throw bad("Each plain-words note must be about one of the scans, tests or visits on the list.", "obgyn_explain");
      if (seen.has(key)) throw bad(`There are two notes about the ${EXPLAIN_KEYS[key]!.toLowerCase()}.`, "obgyn_explain");
      seen.add(key);
      return { key, title: clean(o.title, 80, "A note's title") || EXPLAIN_KEYS[key]!, text: clean(o.text, 1500, "A note", true), hi: clean(o.hi, 600, "A note's Hindi line") };
    });
  },
  ask: askObgyn,
  facts: obgynFacts,
  guard: "Never diagnose or say what someone has, and never give medical advice beyond calling the clinic or coming in. Never discuss, guess or hint at a baby's sex: the PCPNDT Act forbids it. Point people to the right visit or doctor.",
  own: (env, page, text, site) => ownAnswer(env, page, text, site),
  page: (env, person) => obgynPage(env, person),
  // None on the locked page (they'd say what it's about); the open page carries its own (pageWith).
  meSuggestions: [],
  // Cancelling goes through /obgyn/appointments/:id/cancel, with the key her date of birth opens.
  pageLocked: true,
  leads: {
    callback: { title: (n) => `${n} asked the clinic to call back`, reply: "Thank you. The clinic will call you back.", hint: "Call them back today." },
    insurance: { title: (n) => `${n} asked the desk to check their insurance policy`, reply: "Thank you. The desk will check your policy and call you back.", hint: "Check the policy for a cashless delivery and call them back." },
  },
  siteRoutes,
  meRoutes: siteMe,
};
