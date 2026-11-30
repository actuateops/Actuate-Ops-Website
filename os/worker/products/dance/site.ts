// Dance OS's website and student pages. The site's live data (this week's
// timetable with free places, the next classes, plans and fees, the
// instructors, the show countdown, holidays, choreography packages and
// studio hire), its assistant (find a class, book a free trial in the
// chat, fees with the sibling discount, the choreography estimate,
// timings and holidays, in English and Hindi), a student's own page (the
// next class, attendance this month, fees with the UPI link, make-up
// credits, the show and costume fee, practice notes) and its own-records
// assistant. Nothing on the public site is about one person: free places
// are counts, and the trial form answers the same whoever books.

import { Hono } from "hono";
import type { Brand, Business } from "../../../shared/api.ts";
import type { Rec } from "../../../shared/schema.ts";
import { normalisePhone } from "../../../shared/schema.ts";
import { addDays, daysBetween, formatDate, formatMonth, formatTime, minutesOf, weekStart, weekdayKey, WEEKDAYS, type Weekday } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { initials } from "../../../shared/format.ts";
import { matchFaqs, siteLang } from "../../../shared/ask.ts";
import type { AskContext, Card, Contact, InvoiceItem, MePage, SiteAction, SiteAnswer, SiteContent } from "../../../shared/site.ts";
import type { DanceBatchSummary, DanceChoreoCard, DanceChoreoFacts, DanceClassesCard, DanceFeesCard, DanceHoursCard, DancePlanItem, DanceSessionItem, DanceShowSummary, DanceTrialCard, DanceWeekCard, DanceTrialRequest, MeDance, SiteDance } from "../../../shared/products/dance/site.ts";
import { ATTENDANCE, STUDENT_STATUSES, EXAM_RESULTS } from "../../../shared/products/dance/entities.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { createRec, getRec, listAll } from "../../db.ts";
import { nowOf, todayOf, type AppEnv } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, body, HttpError } from "../../http.ts";
import { clientIp, expiringToken, rateLimit } from "../../guards.ts";
import { brandOf, businessOf, firstName, originOf } from "../../settings.ts";
import { queueItem } from "../../messaging.ts";
import { runTask } from "../../ai.ts";
import { contactActions, contactOf as siteContact, liveSite } from "../../site.ts";
import { openState } from "../../site.ts";
import { personFromToken } from "../../customer.ts";
import type { MeBody, Person, PersonDef, SiteDraft } from "../../products.ts";
import type { Inv } from "../../billing.ts";
import { clean } from "../../website.ts";
import { danceTask, tidyRead } from "./ai.ts";
import { confirmTrial } from "./api.ts";
import { batchesFor } from "./whatsapp.ts";
import { bookMakeup, bookTrial, choreoEstimate, creditsOf, excuse, familyQuote, makeupByWords, makeupOptions, whyNoMakeup, CHOREO_LABEL } from "./ops.ts";
import {
  ageOf,
  agesLabel,
  andList,
  batchesOf,
  DAY_LONG,
  daysLabel,
  hoursWords,
  isMinor,
  levelLabel,
  planLabel,
  roomOf,
  runs,
  sessionLabel,
  sessionsOf,
  shortLabel,
  styleLabel,
  timeRange,
  upcoming,
  finished,
  whenLabel,
  worldOf,
  type Att,
  type Batch,
  type Choreo,
  type Enrol,
  type Exam,
  type Note,
  type Session,
  type Show,
  type ShowEntry,
  type Student,
  type World,
} from "./core.ts";

type Lang = "en" | "hi";
const ORDER: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const SHORT: Record<Weekday, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
const m = (amount: number) => ({ amount, label: money(amount) });
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
/** "Today, 4:30 pm" inside a sentence; other words keep their capitals ("Bollywood"). */
const lowerFirst = (s: string) => (/^(Today|Tomorrow|A|An|The|Up|One|Two|Bare|Hair|Comfortable|Come|From|Weekends|Weekdays|Earlier)\b/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
const inSentence = (label: string) => (/^(Today|Tomorrow)\b/.test(label) ? label[0]!.toLowerCase() + label.slice(1) : label);

// ---------- Pieces ----------

export function sessionItem(w: World, x: Session): DanceSessionItem {
  return { batch_id: x.batch_id, batch: x.batch, date: x.date, start: x.start, end: x.end, label: sessionLabel(x.date, x.start, w.today), time_label: formatTime(x.start), instructor: x.instructor, room: x.room_name, ages_label: agesLabel(x), free: x.free, status: x.status, note: x.note };
}

export function batchSummary(w: World, b: Rec<Batch>): DanceBatchSummary {
  const slots = [...(b.data.slots ?? [])].sort((x, y) => ORDER.indexOf(x.day) - ORDER.indexOf(y.day) || x.start.localeCompare(y.start));
  const days = ORDER.filter((d) => slots.some((s) => s.day === d));
  const free = Math.max(0, b.data.capacity - (w.members.get(b.id) ?? []).length);
  const ins = w.instructors.find((i) => i.id === b.data.instructor_id);
  const plan = w.plans.find((p) => p.id === b.data.plan_id);
  const next = sessionsOf(w, w.today, addDays(w.today, 21), { batch: b.id }).find((x) => runs(x) && upcoming(x, w.now) && x.free > 0);
  return {
    id: b.id,
    name: b.data.name,
    style: b.data.style,
    style_label: styleLabel(w.s, b.data.style),
    level: b.data.level,
    level_label: b.data.level ? levelLabel(w.s, b.data.level) : "",
    ages_label: agesLabel(b.data),
    age_min: b.data.age_min,
    age_max: b.data.age_max,
    days,
    days_label: daysLabel(days),
    when_label: whenLabel(slots),
    short_label: shortLabel(slots),
    slots: slots.map((s) => ({ day: s.day, start: s.start, end: s.end, label: `${SHORT[s.day]} ${timeRange(s.start, s.end)}` })),
    instructor: { name: b.data.instructor_name, first: firstName(b.data.instructor_name), styles_label: andList((ins?.data.styles ?? []).map((x) => styleLabel(w.s, x))) },
    room: { name: roomOf(w.s, b.data.room).name, about: roomOf(w.s, b.data.room).about },
    capacity: b.data.capacity,
    free,
    free_label: free ? `${free} ${free === 1 ? "place" : "places"} left` : "Full",
    fee: plan ? { plan: plan.data.name, amount: plan.data.price, label: planLabel(plan.data) } : null,
    next: next ? sessionItem(w, next) : null,
    trial: b.data.online_trials !== false && w.s.trials.online,
    about: b.data.about,
  };
}

const plansOf = (w: World): DancePlanItem[] => w.plans.filter((p) => p.data.status !== "archived" && p.data.online !== false).map((p) => ({ id: p.id, name: p.data.name, kind: p.data.kind, amount: p.data.price, label: planLabel(p.data), about: p.data.about }));

async function nextShow(env: Env, w: World): Promise<DanceShowSummary | null> {
  const show = (await listAll<Show>(env.DB, "show", { from: w.today, notStatus: ["cancelled", "done"], sort: "day" })).find((s) => s.data.on_site !== false);
  if (!show) return null;
  const reh = [...(show.data.rehearsals ?? [])].sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
  const ahead = reh.filter((r) => r.date >= w.today);
  // "On Sundays from February", when all but perhaps a dress rehearsal fall on one day of the week.
  const sameDay = reh.length > 2 && reh.filter((r) => weekdayKey(r.date) === weekdayKey(reh[0]!.date)).length >= reh.length - 1;
  const first = reh[0];
  const label = !first ? "" : sameDay ? `Rehearsals on ${DAY_LONG[weekdayKey(first.date)]}s from ${formatMonth(first.date.slice(0, 7)).split(" ")[0]}.` : `Rehearsals from ${formatDate(first.date, { weekday: true, noYear: true })}.`;
  return {
    name: show.data.name,
    kind: show.data.kind,
    kind_label: show.data.kind === "annual" ? "The annual show" : show.data.kind === "competition" ? "Competition" : "Performance",
    date: show.data.date,
    date_label: formatDate(show.data.date, { weekday: true, long: true }),
    time_label: show.data.time ? formatTime(show.data.time) : "",
    venue: show.data.venue,
    days_to_go: daysBetween(w.today, show.data.date),
    rehearsals_label: label,
    next_rehearsal: ahead[0] ? { date: ahead[0].date, label: `${sessionLabel(ahead[0].date, ahead[0].start, w.today)} to ${formatTime(ahead[0].end)}`, place: ahead[0].place } : null,
    costume_fee: show.data.costume_fee ? m(show.data.costume_fee) : null,
    about: show.data.about,
  };
}

const makeupRule = (w: World) => (w.s.makeup.enabled ? `A missed class can be made up in another batch of the same style and level, ${w.s.makeup.window === "30_days" ? "within 30 days" : "within the same month"}.` : "");

function weekBlock(w: World, from: string): SiteDance["week"] {
  const to = addDays(from, 6);
  const list = sessionsOf(w, from, to);
  const days = ORDER.map((d, i) => {
    const date = addDays(from, i);
    const h = w.s.holidays.find((x) => x.date <= date && date <= (x.end || x.date));
    return { date, weekday: d, label: `${SHORT[d]} ${Number(date.slice(8, 10))}`, holiday: h?.name ?? null };
  });
  const classes = w.batches
    .filter((b) => b.data.status === "open")
    .map((b) => ({
      batch_id: b.id,
      name: b.data.name,
      ages_label: agesLabel(b.data),
      time_label: shortLabel(b.data.slots ?? []).replace(/^(?:[A-Z][a-z]{2}, )*[A-Z][a-z]{2} /, ""),
      days: days.map((d) => {
        const x = list.find((y) => y.batch_id === b.id && y.date === d.date);
        const state: "off" | "on" | "done" | "later" | "now" | "cancelled" | "holiday" = !x ? "off" : x.status === "cancelled" ? "cancelled" : x.status === "holiday" ? "holiday" : finished(x, w.now) ? "done" : d.date === w.today ? (upcoming(x, w.now) ? "later" : "now") : "on";
        return { date: d.date, state };
      }),
    }));
  return { from, to, today: w.today, days, classes };
}

function weekCard(w: World, from: string): DanceWeekCard {
  const to = addDays(from, 6);
  const list = sessionsOf(w, from, to);
  return {
    type: "dance_week",
    title: from === weekStart(w.today) ? "This week's timetable" : `The week of ${formatDate(from, { noYear: true })}`,
    from,
    to,
    today: w.today,
    days: ORDER.map((d, i) => {
      const date = addDays(from, i);
      const h = w.s.holidays.find((x) => x.date <= date && date <= (x.end || x.date));
      return { date, label: formatDate(date, { weekday: true, noYear: true }), weekday: d, holiday: h?.name ?? null, sessions: list.filter((x) => x.date === date).map((x) => sessionItem(w, x)) };
    }),
  };
}

const hoursList = (w: World) => ORDER.map((d) => ({ day: d, name: DAY_LONG[d], label: (w.s.hours[d] ?? []).map(([a, b]) => timeRange(a, b)).join(" and ") || "Closed", closed: !(w.s.hours[d] ?? []).length }));

function openNow(w: World): SiteDance["open"] {
  const h = w.s.holidays.find((x) => x.date <= w.today && w.today <= (x.end || x.date));
  if (h) return { open_now: false, label: `Closed today for ${h.name}`, until: null, next: null };
  return openState(w.s.hours, w.now);
}

// ---------- GET /api/public/site: the "dance" block ----------

export async function danceLive(env: Env, site: SiteContent): Promise<SiteDance> {
  const today = todayOf(env);
  const w = await worldOf(env, addDays(weekStart(today), -1), addDays(today, 45));
  const batches = w.batches.filter((b) => b.data.status === "open");
  const minAge = Math.max(3, Math.min(17, ...batches.map((b) => b.data.age_min ?? 17)));
  const ages = Array.from({ length: 18 - minAge }, (_, i) => minAge + i).map((a) => ({ value: String(a), label: `${[8, 11, 18].includes(a) ? "an" : "a"} ${a}-year-old` }));
  return {
    open: openNow(w),
    hours: hoursList(w),
    hours_text: hoursWords(w.s.hours),
    week: weekBlock(w, weekStart(today)),
    batches: batches.map((b) => batchSummary(w, b)),
    next: sessionsOf(w, today, addDays(today, 14)).filter((x) => runs(x) && upcoming(x, w.now) && x.free > 0).slice(0, 6).map((x) => sessionItem(w, x)),
    plans: plansOf(w),
    sibling_pct: w.s.fees.sibling_pct,
    first_free: w.s.trials.online || w.plans.some((p) => p.data.kind === "trial"),
    registration: { amount: w.s.fees.registration, label: money(w.s.fees.registration), note: w.s.fees.registration_note },
    due_day: w.s.fees.due_day,
    due_label: `Fees are due by the ${ordinal(w.s.fees.due_day)}.`,
    instructors: w.instructors
      .filter((i) => i.data.status !== "left" && i.data.on_site !== false)
      .map((i) => ({ name: i.data.name, first: firstName(i.data.name), initials: initials(i.data.name), styles_label: andList((i.data.styles ?? []).map((s) => styleLabel(w.s, s))), bio: i.data.bio, batches: batches.filter((b) => b.data.instructor_id === i.id).map((b) => b.data.name) })),
    show: await nextShow(env, w),
    holidays: w.s.holidays.filter((h) => (h.end || h.date) >= today && h.date <= addDays(today, 120)).map((h) => ({ date: h.date, end: h.end || h.date, label: h.end && h.end !== h.date ? `${formatDate(h.date, { weekday: true, noYear: true })} to ${formatDate(h.end, { weekday: true, noYear: true })}` : formatDate(h.date, { weekday: true, noYear: true }), name: h.name })),
    choreo: { packages: w.s.choreo.packages.map((p) => ({ id: p.id, name: p.name, kind: p.kind, songs: p.songs, sessions: p.sessions, price: m(p.price), about: p.about })), extra_song: m(w.s.choreo.extra_song), extra_session: m(w.s.choreo.extra_session), note: w.s.choreo.note },
    hire: { rooms: w.s.rooms.filter((r) => r.hire_rate > 0).map((r) => ({ name: r.name, about: r.about, rate: m(r.hire_rate) })), note: "By the hour, for rehearsals, workshops and shoots. Ask for the free times." },
    makeup: makeupRule(w),
    styles: w.s.styles.filter((s) => batches.some((b) => b.data.style === s.id)).map((s) => ({ id: s.id, label: s.label })),
    ages: [...ages, { value: "adult", label: "an adult" }],
    wear: site.dance?.wear ?? [],
    rules: site.dance?.rules ?? [],
  };
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

// ---------- The content the owner edits ----------

export const DANCE_WEAR = ["Comfortable clothes to move in, like a T-shirt and track pants or leggings", "Bare feet or socks in the studio, no outdoor shoes", "A water bottle and a small towel", "Hair tied back, and no dangling jewellery", "Come 10 minutes early for the first class"];

export function danceDefaults(_env: Env, base: SiteContent, brand: Brand, business: Business): SiteContent {
  const city = business.city;
  return {
    ...base,
    headline: city ? `Dance classes in ${city} for children and adults, with your first class free` : "Dance classes for children and adults, with your first class free",
    intro: `Say who the class is for and when you're free. ${brand.name}'s assistant finds a batch with free places and books the free trial here, in the chat.`,
    about: `${brand.name} is a dance studio${city ? ` in ${city}` : ""} teaching classical and contemporary styles to children and adults. The timetable, free places and fees on this site come straight from the studio's own records.`,
    highlights: ["Your first class is free", "Free places shown live", "Missed a class? Make it up in another batch", "Fees and reminders on WhatsApp"],
    faqs: [
      { q: "Is the first class free?", a: "Yes. Book a free trial here or on WhatsApp, and come 10 minutes early to meet the instructor." },
      { q: "What if my child misses a class?", a: "Tell us on WhatsApp. A missed class can be made up in another batch of the same style and level within the month." },
    ],
    seo_description: `${brand.name}${city ? `, ${city}` : ""}: dance classes for children and adults. See the timetable and free places, and book a free trial online.`,
    dance: { wear: DANCE_WEAR, rules: [] },
  };
}

/** The owner's "dance" content: what to wear, and the rules. */
export function danceClean(_env: Env, pick: (k: keyof SiteContent) => unknown, out: SiteContent): void {
  const v = pick("dance");
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const lines = (x: unknown, label: string) => {
    if (x === undefined || x === null) return [];
    if (!Array.isArray(x)) throw bad(`${label} must be a list.`);
    if (x.length > 12) throw bad(`${label}: 12 at most.`);
    return x.map((s) => {
      const t = typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f]/g, " ").trim() : "";
      if (!t) throw bad(`${label}: a line is empty.`);
      if (t.length > 200) throw bad(`${label}: each line is 200 characters at most.`);
      return t;
    });
  };
  out.dance = { wear: lines(o.wear, "What to wear and bring"), rules: lines(o.rules, "Good to know") };
}

// ---------- The assistant ----------

const SUGGEST = { find: "Bollywood for my 7-year-old", weekend: "Weekend classes for adults", sangeet: "Sangeet for 8 people in 3 weeks", fees: "What does it cost?", week: "Show me this week's timetable", miss: "What if they miss a class?", show: "Tell me about the annual show" };

function handoffCard(contact: Contact, lang: Lang, who: string, extra: SiteAction[] = []): Card {
  return { type: "handoff", title: lang === "hi" ? "टीम से बात करें" : `Talk to ${who}`, text: lang === "hi" ? "WhatsApp पर लिखें या फ़ोन करें, टीम मदद करेगी।" : "Message us on WhatsApp or call, and a person will help.", contact, actions: [...contactActions(contact, lang), ...extra] };
}

/** The trial form's action for some classes. */
const trialAction = (label: string, xs: DanceSessionItem[], forChild: boolean, ages: number[]): SiteAction => ({ kind: "dance_trial", label, sessions: xs.map((x) => ({ batch_id: x.batch_id, date: x.date, start: x.start, label: x.label })), for_child: forChild, ages });

const forChildBatch = (b: Pick<Batch, "age_min" | "age_max">) => b.age_max !== null && b.age_max < 18;

export async function askDance(env: Env, site: SiteContent, text: string, ctx: AskContext): Promise<SiteDraft> {
  const today = todayOf(env);
  const w = await worldOf(env, addDays(weekStart(today), -1), addDays(today, 45));
  const [brand, business] = await Promise.all([brandOf(env), businessOf(env)]);
  const contact = siteContact(business, site);
  const { out } = await runTask(env, danceTask, { text, today, styles: w.s.styles });
  const rd = tidyRead(out, w.s.styles);
  const lang: Lang = siteLang(text);
  const hi = lang === "hi";
  const done = (reply: string, cards: Card[], suggestions: string[], topic: string, answered = true): SiteDraft => ({ reply, cards, suggestions, context: { topic, lang, turns: (ctx.turns ?? 0) + 1 }, answered, lang });
  const handOff = () => done(hi ? `इसका जवाब यहाँ नहीं है। WhatsApp पर लिखें${contact.phone ? ` या ${contact.phone_label} पर फ़ोन करें` : ""}, ${brand.name} की टीम मदद करेगी।` : `We can't answer that here. Message us on WhatsApp${contact.phone ? ` or call ${contact.phone_label}` : ""}, and someone from ${brand.name} will help.`, [handoffCard(contact, lang, brand.name)], [SUGGEST.find, SUGGEST.fees], "handoff", false);
  const low = text.toLowerCase();
  const open = w.batches.filter((b) => b.data.status === "open");
  // A batch named in full ("Tell me about Bollywood kids"), longest names first.
  const named = open.filter((b) => low.includes(b.data.name.toLowerCase())).sort((a, b) => b.data.name.length - a.data.name.length);
  const namedBatches = named.filter((b) => !named.some((o) => o !== b && o.data.name.toLowerCase().includes(b.data.name.toLowerCase())));
  const style = rd.style ?? (ctx.topic?.startsWith("find_") ? (w.s.styles.find((s) => s.id === ctx.topic!.slice(5))?.id ?? null) : null);

  if (/\b(in )?hindi\b|हिंदी|हिन्दी/.test(low) && !rd.style && !rd.ages.length) return done("ज़रूर। बताइए क्लास किसके लिए है, उम्र क्या है, और कौन से दिन ठीक रहेंगे।", [], ["मेरी 7 साल की बेटी के लिए बॉलीवुड", "फ़ीस कितनी है?"], "lang");

  // ---------- A free trial of a named batch ----------
  if (namedBatches.length && (rd.intent === "trial" || /\b(book|try|trial|join)\b|ट्रायल|बुक/.test(low))) {
    const picks: DanceSessionItem[] = [];
    for (const b of namedBatches.slice(0, 3)) {
      const xs = sessionsOf(w, today, addDays(today, 21), { batch: b.id }).filter((x) => runs(x) && upcoming(x, w.now) && x.free > 0);
      const onDay = rd.day ? xs.find((x) => x.date === rd.day) : rd.weekdays.length ? xs.find((x) => rd.weekdays.includes(weekdayKey(x.date))) : undefined;
      const x = onDay ?? xs[0];
      if (x) picks.push(sessionItem(w, x));
    }
    if (!picks.length) return done(`${andList(namedBatches.map((b) => b.data.name))} ${namedBatches.length === 1 ? "has" : "have"} no free place for a trial in the next three weeks. Message us and we'll tell you when one opens.`, [handoffCard(contact, lang, brand.name)], [SUGGEST.find], "trial", false);
    const forChild = namedBatches.some((b) => forChildBatch(b.data)) || rd.child;
    const first = picks[0]!;
    const card: DanceTrialCard = { type: "dance_trial", state: "ask", title: picks.length === 1 ? `Free trial: ${first.label}` : `Free trials: ${andList(picks.map((p) => `${p.batch} ${p.label}`))}`, sessions: picks, for_child: forChild, ages: rd.ages, text: "We'll confirm on WhatsApp, with what to bring.", actions: [trialAction(picks.length === 1 ? "Confirm the free trial" : "Confirm the free trials", picks, forChild, rd.ages)] };
    const b0 = namedBatches[0]!;
    const reply =
      picks.length === 1
        ? hi
          ? `${first.batch} की पहली क्लास मुफ़्त है। अगली क्लास ${first.label} है, ${first.instructor} के साथ ${first.room} में। ${first.free} जगह बाक़ी।`
          : `The first class of ${first.batch} is free. The next one is ${inSentence(first.label)}, with ${first.instructor} in ${first.room}. ${first.free} ${first.free === 1 ? "place" : "places"} left.`
        : `${picks.every((p) => p.date === first.date) ? `Both on ${formatDate(first.date, { weekday: true, long: true, noYear: true })}` : "Here they are"}: ${andList(picks.map((p) => `${p.batch} at ${p.time_label}`))}${picks.every((p) => p.instructor === first.instructor) ? `, with ${first.instructor}` : ""}${picks.every((p) => p.room === first.room) ? ` in ${first.room}` : ""}.`;
    return done(reply, [card], [SUGGEST.fees, `Tell me about ${b0.data.name}`, SUGGEST.miss], "trial");
  }

  // ---------- One batch, in detail ----------
  if (namedBatches.length === 1 && rd.intent !== "fees") {
    const b = namedBatches[0]!;
    const sum = batchSummary(w, b);
    const ins = w.instructors.find((i) => i.id === b.data.instructor_id);
    const sessions = sessionsOf(w, today, addDays(today, 14), { batch: b.id }).filter((x) => runs(x) && upcoming(x, w.now)).slice(0, 3).map((x) => sessionItem(w, x));
    const reply = hi ? `${sum.name}, ${sum.ages_label}: ${sum.when_label}, ${sum.instructor.name} के साथ ${sum.room.name} में। ${sum.free_label === "Full" ? "अभी भरा हुआ है।" : `${sum.free} जगह बाक़ी।`}${sum.fee ? ` ${sum.fee.label}।` : ""}` : `${sum.name}, ${sum.ages_label.toLowerCase()}: ${sum.when_label}, with ${sum.instructor.name} in ${sum.room.name}. ${sum.free_label}.${sum.fee ? ` ${sum.fee.label}.` : ""}`;
    const actions: SiteAction[] = sum.trial && sum.next ? [trialAction("Try it free", [sum.next], forChildBatch(b.data), [])] : [];
    return done(reply, [{ type: "dance_batch", batch: sum, instructor: { name: sum.instructor.name, styles_label: sum.instructor.styles_label, bio: ins?.data.bio ?? "" }, sessions, actions }], [`Book a free trial of ${b.data.name}`, SUGGEST.fees, SUGGEST.week], "batch");
  }

  // A question the FAQs answer word for word beats the rules.
  const strong = matchFaqs(text, site.faqs).filter((x) => x.score >= 4);
  if (strong.length && ["other", "timings", "holidays", "wear"].includes(rd.intent)) return done(strong[0]!.a, [{ type: "faq", items: strong.map(({ q, a }) => ({ q, a })) }], [SUGGEST.find, SUGGEST.fees], "faq");

  switch (rd.intent) {
    case "find":
    case "trial":
    case "absent": {
      if (rd.intent === "absent" && !rd.ages.length && !rd.style) {
        return done(hi ? "अगर कोई क्लास छूट रही है, तो WhatsApp पर बताइए या अपने पेज से। मेक-अप क्लास उसी महीने दूसरे बैच में हो सकती है।" : `If a class is going to be missed, tell us on WhatsApp or from your own page. ${makeupRule(w)}`, [handoffCard(contact, lang, brand.name, [{ kind: "me", label: "Get my page" }])], [SUGGEST.miss], "absent");
      }
      const ages = rd.ages;
      if (!ages.length && !rd.adult && !style && !rd.days) return done(hi ? "बताइए क्लास किसके लिए है, उम्र क्या है, और कौन से दिन ठीक रहेंगे। या “कोई भी डांस” लिखें, मैं सबसे नज़दीकी बैच ढूँढूँगी।" : "Tell me a little more: who it's for, their age, and which days and times work. Or try “any style” or “any day”, and I'll find the nearest batch.", [], [SUGGEST.find, SUGGEST.weekend, "For a 12-year-old, hip-hop, on weekdays"], "find");
      const { fits, near } = batchesFor(w, { ages, adult: rd.adult, style, days: rd.days, after: rd.after });
      const items = fits.map((b) => batchSummary(w, b));
      const label = [ages.length ? `For ${andList(ages.map((a) => `${[8, 11, 18].includes(a) ? "an" : "a"} ${a}-year-old`))}` : rd.adult ? "For an adult" : "For anyone", style ? styleLabel(w.s, style) : "any style", rd.days ? `on ${rd.days}` : "on any day"].join(", ");
      if (!items.length) {
        const alt = near.map((n) => ({ batch: batchSummary(w, n.batch), why: n.why }));
        return done(hi ? "अभी टाइमटेबल में ऐसी कोई क्लास नहीं है। कोई और दिन या डांस चुनें, या स्टूडियो से पूछें।" : `Nothing on the timetable fits all of that yet.${alt.length ? ` The nearest: ${andList(alt.map((a) => `${a.batch.name} (${lowerFirst(a.why)})`))}.` : ""} Try “any day” or “any style”, or ask the studio to tell you when a batch opens.`, [{ type: "dance_classes", title: "Nothing fits yet", query: { ages, adult: rd.adult, style, style_label: style ? styleLabel(w.s, style) : "", days: rd.days, after: rd.after, label }, items: [], also: alt, sessions: [], actions: [{ kind: "lead", label: "Ask the studio", lead: "callback", message: text.slice(0, 500), details: { asked: label } }] }], [SUGGEST.weekend, "What could fit instead?"], style ? `find_${style}` : "find", false);
      }
      const best = items.find((x) => x.free > 0) ?? items[0]!;
      const sessions = sessionsOf(w, today, addDays(today, 21), { batch: best.id }).filter((x) => runs(x) && upcoming(x, w.now) && x.free > 0).slice(0, 2).map((x) => sessionItem(w, x));
      const forChild = rd.child || ages.some((a) => a < 18) || (best.age_max !== null && best.age_max < 18);
      const also = near.map((n) => ({ batch: batchSummary(w, n.batch), why: n.why }));
      const card: DanceClassesCard = {
        type: "dance_classes",
        title: items.length === 1 ? "The batch that fits" : `${items.length} batches fit`,
        query: { ages, adult: rd.adult, style, style_label: style ? styleLabel(w.s, style) : "", days: rd.days, after: rd.after, label },
        items,
        also,
        sessions,
        actions: sessions.map((x) => trialAction(`${x.label}, free trial`, [x], forChild, ages)),
      };
      const others = items.filter((x) => x.id !== best.id).slice(0, 2);
      let reply: string;
      if (rd.adult && !ages.length && items.length > 1) reply = hi ? `बड़ों के लिए: ${items.slice(0, 4).map((x) => `${x.name}, ${x.when_label}`).join("; ")}। पहली क्लास मुफ़्त है।` : `For adults${rd.days ? ` at ${rd.days === "weekends" ? "the weekend" : "weekdays"}` : ""}: ${items.slice(0, 4).map((x) => `${x.name}, ${x.when_label}, with ${x.instructor.name}. ${x.free_label}`).join("; ")}. The first class is free.`;
      else
        reply = hi
          ? `${best.name} (${best.ages_label}) सही रहेगा: ${best.when_label}, ${best.instructor.name} के साथ। ${best.free ? `${best.free} जगह बाक़ी हैं` : "अभी भरा हुआ है"}, और पहली क्लास मुफ़्त है।${others.length ? ` और भी: ${others.map((o) => `${o.name}, ${o.short_label}`).join("; ")}।` : ""}`
          : `${best.name} (${best.ages_label.toLowerCase()}) fits: ${best.when_label}, with ${best.instructor.name}. ${best.free ? `There ${best.free === 1 ? "is 1 place" : `are ${best.free} places`} left` : "It's full at the moment"}, and the first class is free.${others.length ? ` There's also ${andList(others.map((o) => `${o.name}, for ${lowerFirst(o.ages_label)}: ${o.short_label}`))}.` : ""}${!others.length && also.some((a) => a.why === "Weekends only") ? ` At weekends there's also ${andList(also.filter((a) => a.why === "Weekends only").map((a) => `${a.batch.name}, for ${lowerFirst(a.batch.ages_label)}: ${a.batch.short_label}`))}.` : ""}`;
      return done(reply, [card], [best.trial ? `Book a free trial of ${best.name}` : SUGGEST.fees, SUGGEST.fees, SUGGEST.miss], style ? `find_${style}` : "find");
    }

    case "fees": {
      const kids = rd.ages.length ? rd.ages.map((a) => ({ age: a as number | null, style })) : rd.children >= 2 ? Array.from({ length: rd.children }, () => ({ age: null as number | null, style })) : [];
      const quote = kids.length ? familyQuote(w, kids) : null;
      const card: DanceFeesCard = { type: "dance_fees", title: hi ? "फ़ीस" : quote && quote.lines.length > 1 ? "Your family's fees each month" : "Fees", plans: plansOf(w), quote, sibling_pct: w.s.fees.sibling_pct, due_label: `Fees are due by the ${ordinal(w.s.fees.due_day)}.`, note: `The first class is free, and a brother or sister gets ${w.s.fees.sibling_pct}% off.`, actions: [] };
      let reply: string;
      if (quote && quote.lines.length > 1) {
        const ids = fitsFor(w, kids);
        if (ids.length) card.actions.push({ kind: "ask", label: "Book both free trials", message: `Book free trials of ${andList(ids)}` });
        const samePlan = quote.lines.every((l) => l.plan === quote.lines[0]!.plan && l.price.amount === quote.lines[0]!.price.amount);
        const sum = `${quote.lines.map((l) => l.amount.label).join(" + ")} = ${quote.monthly.label} a month`;
        const all = quote.lines.length === 2 ? "both" : `all ${quote.lines.length}`;
        const head = samePlan ? `${cap(quote.lines[0]!.plan.toLowerCase())} is ${quote.lines[0]!.price.label} a month each, and a brother or sister gets ${w.s.fees.sibling_pct}% off: ${sum}.` : `${quote.lines.map((l, i) => `${i ? lowerFirst(l.label) : l.label}, ${l.plan.toLowerCase()}: ${l.amount.label}`).join("; ")}. That's ${sum}.`;
        reply = hi ? `${quote.lines.map((l) => `${l.label}: ${l.amount.label}`).join(", ")}, यानी ${quote.monthly.label} महीना। रजिस्ट्रेशन ${money(w.s.fees.registration)} हर बच्चे का, एक बार। फ़ीस ${ordinal(w.s.fees.due_day)} तक देनी होती है।` : `${head} Registration is ${money(w.s.fees.registration)} each, once${w.s.fees.registration_note ? `, ${w.s.fees.registration_note}` : ""}. Fees are due by the ${ordinal(w.s.fees.due_day)}, and the first class is free for ${all}.`;
      } else reply = hi ? `पहली क्लास मुफ़्त है, और भाई या बहन को ${w.s.fees.sibling_pct}% की छूट मिलती है। पूरी फ़ीस नीचे है।` : `The first class is free, and a brother or sister gets ${w.s.fees.sibling_pct}% off. Every plan is below. Fees are due by the ${ordinal(w.s.fees.due_day)}.`;
      return done(reply, [card], quote && quote.lines.length > 1 ? [SUGGEST.miss, SUGGEST.weekend, SUGGEST.sangeet] : ["What does it cost for my two kids, 7 and 11?", SUGGEST.find], "fees");
    }

    case "sangeet": {
      const facts: DanceChoreoFacts = { kind: rd.kind ?? "sangeet", dancers: rd.people, songs: rd.songs, sessions: rd.sessions, date: rd.day && rd.day > today ? rd.day : null, weeks: rd.weeks, venue: rd.place, location: rd.location, message: text.slice(0, 1000) };
      const card = choreoCard(w, facts, today);
      const e = card.estimate;
      const couple = w.s.choreo.packages.find((p) => p.kind === "first_dance");
      const forWhom = [e.dancers ? `${e.dancers} people` : "", e.weeks ? `in ${e.weeks} ${e.weeks === 1 ? "week" : "weeks"}` : e.date ? `on ${e.date_label}` : ""].filter(Boolean).join(" ");
      const reply = hi
        ? `${e.package.name} पैकेज: ${e.package.about}, ${e.package.price.label}। कुल लगभग ${e.total.label}।`
        : `${forWhom ? `For ${forWhom}, the` : "The"} ${e.package.name.toLowerCase()} package fits: ${lowerFirst(e.package.about)}.${e.pace ? ` ${e.pace}` : ""}${e.lines.length > 1 ? ` With ${andList(e.lines.slice(1).map((l) => lowerFirst(l.label)))}, it comes to ${e.total.label}.` : ""} Each extra song is ${money(w.s.choreo.extra_song)} and each extra session ${money(w.s.choreo.extra_session)}.${couple && e.kind !== "first_dance" ? ` A couple's first dance is ${money(couple.price)}.` : ""}`;
      return done(reply, [card], ["A couple's first dance", "10 people, 5 songs", SUGGEST.fees], "sangeet");
    }

    case "timings": {
      const card = weekCard(w, weekStart(today));
      const later = sessionsOf(w, today, today).filter((x) => runs(x) && upcoming(x, w.now) && (!style || x.style === style))[0];
      const styleBatches = style ? open.filter((b) => b.data.style === style) : [];
      const reply = styleBatches.length
        ? styleBatches.map((b) => (hi ? `${b.data.name}: ${whenLabel(b.data.slots ?? [])}, ${b.data.instructor_name} के साथ।` : `${b.data.name} is on ${whenLabel(b.data.slots ?? [])}, with ${b.data.instructor_name}.`)).join(" ")
        : later
          ? hi
            ? `आज आगे: ${later.batch} ${formatTime(later.start)} पर, ${later.instructor} के साथ।`
            : `Later today: ${later.batch} at ${formatTime(later.start)}, with ${later.instructor}. ${later.free ? `${later.free} ${later.free === 1 ? "place" : "places"} left, and the first class is free.` : "It's full today."}`
          : hi
            ? "इस हफ़्ते का टाइमटेबल नीचे है।"
            : "Here's this week's timetable.";
      return done(reply, [card], later ? [`Book a free trial of ${later.batch}`, SUGGEST.fees] : [SUGGEST.find, SUGGEST.fees], style ? `find_${style}` : "timings");
    }

    case "holidays": {
      const upcomingH = w.s.holidays.filter((h) => (h.end || h.date) >= today && h.date <= addDays(today, 120));
      const card: DanceHoursCard = { type: "dance_hours", open: openNow(w), hours: hoursList(w), holidays: upcomingH.map((h) => ({ date: h.date, end: h.end || h.date, label: formatDate(h.date, { weekday: true, noYear: true }), name: h.name })), text: makeupRule(w) };
      const reply = hi ? `स्टूडियो का समय: ${hoursWords(w.s.hours)}।${upcomingH.length ? ` छुट्टियाँ: ${upcomingH.map((h) => `${formatDate(h.date, { weekday: true, noYear: true })} (${h.name})`).join(", ")}।` : ""}` : `The studio is open ${hoursWords(w.s.hours).replace(/; /g, ", and ")}.${upcomingH.length ? ` We're closed on ${andList(upcomingH.slice(0, 3).map((h) => `${formatDate(h.date, { weekday: true, noYear: true })} for ${h.name}`))}.` : ""} If a class can't run, you hear on WhatsApp, and you can make it up in another batch that month.`;
      return done(reply, [card], [SUGGEST.week, SUGGEST.miss], "holidays");
    }

    case "makeup":
      return done(hi ? "छूटी हुई क्लास उसी महीने उसी स्टाइल और लेवल के दूसरे बैच में की जा सकती है। बस WhatsApp पर बताइए।" : `${makeupRule(w)} Just tell us which one, here or on WhatsApp.`, [{ type: "dance_notes", title: "Missed a class?", items: [makeupRule(w), "Tell us on WhatsApp or from your own page, and we'll book it."] }], [SUGGEST.fees, SUGGEST.week], "makeup");

    case "show": {
      const show = await nextShow(env, w);
      if (!show) return handOff();
      const reply = `${show.name}, ${lowerFirst(show.kind_label)}, is on ${show.date_label}${show.venue ? ` at ${show.venue}` : ""}: ${show.days_to_go} days from today.${show.rehearsals_label ? ` ${show.rehearsals_label.replace("Rehearsals on", "Rehearsals are on")}` : ""}${show.costume_fee ? ` The costume is ${show.costume_fee.label} for each dance you're in.` : ""}`;
      return done(reply, [{ type: "dance_show", show, actions: [{ kind: "me", label: "See your dances and costume fee" }] }], [SUGGEST.find, SUGGEST.fees], "show");
    }

    case "wear": {
      const items = site.dance?.wear?.length ? site.dance.wear : DANCE_WEAR;
      const short = items.slice(0, 4).map((i, n) => (n ? lowerFirst(i.split(",")[0]!) : i.split(",")[0]!));
      return done(hi ? "आरामदायक कपड़े, नंगे पैर या मोज़े, पानी की बोतल और छोटा तौलिया, और बाल बँधे हुए। पहली बार 10 मिनट पहले आएँ।" : `${andList(short)}.${items[4] ? ` ${items[4].replace(/[.]?$/, ".")}` : ""}`, [{ type: "dance_notes", title: "What to wear and bring", items }], [SUGGEST.find, SUGGEST.fees], "wear");
    }

    case "hire": {
      const rates = w.s.rooms.filter((r) => r.hire_rate > 0).map((r) => `${r.name} ${money(r.hire_rate)} an hour`);
      return done(`Studio hire is by the hour${rates.length ? `: ${andList(rates)}` : ""}. Leave your number and the date you have in mind, and the studio will confirm the free times.`, [{ type: "lead", lead: "studio_hire", state: "ask", title: "Hire the studio", text: "Tell us the date, the time and what it's for.", actions: [{ kind: "lead", label: "Ask about studio hire", lead: "studio_hire", message: text.slice(0, 500), details: { date: rd.day ?? null } }] }], [SUGGEST.week], "hire");
    }

    default: {
      const fq = matchFaqs(text, site.faqs);
      if (fq.length) return done(fq[0]!.a, [{ type: "faq", items: fq.map(({ q, a }) => ({ q, a })) }], [SUGGEST.find, SUGGEST.fees], "faq");
      if (/\b(talk|speak|person|human|call me|someone)\b/.test(low)) return done(`Of course. Message ${brand.name} on WhatsApp or call, and a person will help.`, [handoffCard(contact, lang, brand.name)], [], "handoff");
      return handOff();
    }
  }
}

/** The batch names that would suit each child, for "book both". */
function fitsFor(w: World, kids: { age: number | null; style: string | null }[]): string[] {
  const out: string[] = [];
  for (const k of kids) {
    const b = batchesFor(w, { ages: k.age !== null ? [k.age] : [], adult: false, style: k.style, days: null, after: null }).fits.find((x) => !out.includes(x.data.name));
    if (b) out.push(b.data.name);
  }
  return out;
}

export function choreoCard(w: World, facts: DanceChoreoFacts, today: string): DanceChoreoCard {
  const e = choreoEstimate(w.s, { kind: facts.kind, dancers: facts.dancers, songs: facts.songs, sessions: facts.sessions, date: facts.date, weeks: facts.weeks, location: facts.location }, today);
  return { type: "dance_choreo", title: `${e.kind_label} estimate`, estimate: e, packages: w.s.choreo.packages.map((p) => ({ id: p.id, name: p.name, price: m(p.price), about: p.about })), actions: [{ kind: "dance_choreo", label: "Send this to the studio", facts }] };
}

/** Facts the AI may use when it rewords an answer. */
export async function danceFacts(env: Env, site: SiteContent): Promise<string[]> {
  const today = todayOf(env);
  const w = await worldOf(env, today, addDays(today, 14));
  const [business] = await Promise.all([businessOf(env)]);
  const lines = [`Hours: ${hoursWords(w.s.hours)}. Address: ${business.address}.`];
  for (const b of w.batches.filter((x) => x.data.status === "open")) lines.push(`Batch: ${b.data.name}, ${agesLabel(b.data).toLowerCase()}, ${whenLabel(b.data.slots ?? [])}, with ${b.data.instructor_name}.`);
  for (const p of plansOf(w)) lines.push(`Fee: ${p.name}, ${p.label}.`);
  lines.push(`Registration ${money(w.s.fees.registration)} once. A brother or sister gets ${w.s.fees.sibling_pct}% off. Fees are due by the ${ordinal(w.s.fees.due_day)}.`);
  for (const p of w.s.choreo.packages) lines.push(`Choreography: ${p.name}, ${p.about}, ${money(p.price)}.`);
  lines.push(`Extra song ${money(w.s.choreo.extra_song)}, extra session ${money(w.s.choreo.extra_session)}.`);
  if (makeupRule(w)) lines.push(makeupRule(w));
  for (const h of w.s.holidays.filter((x) => x.date >= today)) lines.push(`Closed on ${formatDate(h.date, { weekday: true })} for ${h.name}.`);
  for (const x of site.dance?.wear ?? []) lines.push(`Wear and bring: ${x}.`);
  return lines;
}

// ---------- A student's own page ----------

export const dancePerson: PersonDef = {
  entity: "student",
  goneStatus: "left",
  // A child's page greets their parent or guardian.
  greet: (d) => String(d.guardian_name || d.name || ""),
};

async function docLink(env: Env, id: string, expires: string): Promise<string | null> {
  if (!env.LINK_SECRET || env.LINK_SECRET.length < 16) return null;
  const { token } = await expiringToken(env, "invoice", id, Math.max(0, daysBetween(todayOf(env), expires)));
  return `${await originOf(env)}/p/invoice/${token}`;
}

export async function dancePage(env: Env, person: Person, expires: string): Promise<MeBody> {
  const today = todayOf(env);
  const st = await getRec<Student>(env.DB, person.id, "student");
  if (!st) throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  const monthStart = `${today.slice(0, 7)}-01`;
  const w = await worldOf(env, addDays(today, -1), addDays(today, 45));
  const [rows, invoices, entries, notes, exams, enrols, credits] = await Promise.all([
    listAll<Att>(env.DB, "attendance", { parent: st.id, from: addDays(today, -60), sort: "-day" }),
    listAll<Inv>(env.DB, "invoice", { parent: st.id, sort: "-day" }),
    listAll<ShowEntry>(env.DB, "show_entry", { ref: st.id, status: ["in"] }),
    listAll<Note>(env.DB, "practice_note", { parent: st.id, sort: "-day", limit: 10 }),
    listAll<Exam>(env.DB, "exam", { parent: st.id, sort: "-day" }),
    listAll<Enrol>(env.DB, "enrolment", { parent: st.id, status: ["active"] }),
    creditsOf(env, st, w),
  ]);
  const mine = batchesOf(st.data);
  const upcomingList = sessionsOf(w, today, addDays(today, 21))
    .filter((x) => (mine.includes(x.batch_id) || rows.some((r) => r.data.batch_id === x.batch_id && r.data.date === x.date && r.data.makeup_for)) && (x.date > today || upcoming(x, w.now)))
    .slice(0, 6)
    .map((x) => ({ ...sessionItem(w, x), mark: rows.find((r) => r.data.batch_id === x.batch_id && r.data.date === x.date)?.data.status ?? null }));
  const month = rows.filter((r) => r.data.date >= monthStart && r.data.status !== "booked");
  const present = month.filter((r) => r.data.status === "present").length;
  const makeups = month.filter((r) => r.data.status === "makeup").length;
  const items: InvoiceItem[] = [];
  for (const inv of invoices.filter((i) => i.data.status !== "cancelled" && i.data.status !== "draft")) {
    const due = Math.max(0, (inv.amount ?? 0) - (inv.data.paid ?? 0));
    items.push({ number: inv.data.number, date: inv.data.date, date_label: formatDate(inv.data.date), label: inv.data.items?.[0]?.desc ?? "", total: m(inv.amount ?? 0), paid: m(inv.data.paid ?? 0), due: m(due), due_date: inv.data.due_date, due_date_label: formatDate(inv.data.due_date), status: inv.data.status, status_label: inv.data.status === "paid" ? "Paid" : inv.data.status === "part_paid" ? "Part paid" : inv.data.due_date < today ? "Overdue" : "Due", link: await docLink(env, inv.id, expires) });
  }
  const shows: MeDance["shows"] = [];
  for (const showId of [...new Set(entries.map((e) => e.data.show_id))]) {
    const show = await getRec<Show>(env.DB, showId, "show");
    if (!show || show.data.date < today || show.data.status === "cancelled") continue;
    const mineE = entries.filter((e) => e.data.show_id === showId);
    const reh = (show.data.rehearsals ?? []).filter((r) => r.date >= today).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`))[0];
    shows.push({
      name: show.data.name,
      date: show.data.date,
      date_label: formatDate(show.data.date, { weekday: true, long: true }),
      venue: show.data.venue,
      days_to_go: daysBetween(today, show.data.date),
      items: mineE.map((e) => ({ name: e.data.item_name, costume_fee: m(e.data.costume_fee ?? 0), billed: !!e.data.invoice_id, paid: invoices.find((i) => i.id === e.data.invoice_id)?.data.status === "paid" })),
      costume_total: m(mineE.reduce((t, e) => t + (e.data.costume_fee ?? 0), 0)),
      next_rehearsal: reh ? { date: reh.date, label: `${sessionLabel(reh.date, reh.start, today)} to ${formatTime(reh.end)}`, place: reh.place } : null,
    });
  }
  const users = await env.DB.prepare("SELECT id, name FROM users").all<{ id: string; name: string }>();
  const pack = enrols.find((e) => e.data.classes_left !== null);
  const minor = isMinor(st.data, today);
  const body2: MeDance = {
    product: "dance",
    first_name: person.first,
    student: { name: st.data.name, first: firstName(st.data.name), age: ageOf(st.data, today), minor, status: st.data.status, status_label: optionLabel(STUDENT_STATUSES, st.data.status), batches: mine.map((id) => w.batches.find((b) => b.id === id)).filter((b): b is Rec<Batch> => !!b).map((b) => ({ id: b.id, name: b.data.name, when_label: whenLabel(b.data.slots ?? []), instructor: b.data.instructor_name })) },
    next: upcomingList[0] ?? null,
    upcoming: upcomingList,
    attendance: {
      month: today.slice(0, 7),
      month_label: formatMonth(today.slice(0, 7)),
      present,
      missed: month.filter((r) => r.data.status === "absent").length,
      excused: month.filter((r) => r.data.status === "excused").length,
      makeups,
      total: month.length,
      rate: month.length ? Math.round(((present + makeups) / month.length) * 100) / 100 : null,
      items: month.slice(0, 20).map((r) => ({ date: r.data.date, date_label: formatDate(r.data.date, { weekday: true, noYear: true }), batch: r.data.batch_name, status: r.data.status, status_label: optionLabel(ATTENDANCE, r.data.status) })),
    },
    invoices: items,
    balance: m(items.reduce((t, i) => t + i.due.amount, 0)),
    credits: credits.map((cr) => ({ id: cr.id, missed: cr.data.date, missed_label: formatDate(cr.data.date, { weekday: true, noYear: true }), batch: cr.data.batch_name, until: cr.data.credit_until, until_label: formatDate(cr.data.credit_until, { noYear: true }), options: makeupOptions(w, st, cr.data, 3).map((x) => sessionItem(w, x)) })),
    makeups: rows.filter((r) => r.data.makeup_for && r.data.date >= today).map((r) => ({ id: r.id, date: r.data.date, label: formatDate(r.data.date, { weekday: true, noYear: true }), batch: r.data.batch_name, status: r.data.status, status_label: optionLabel(ATTENDANCE, r.data.status) })),
    shows,
    notes: notes.filter((n) => n.data.shared).map((n) => ({ date: n.data.date, date_label: formatDate(n.data.date, { noYear: true }), batch: n.data.batch_name, text: n.data.text, by: firstName(users.results.find((u) => u.id === n.data.author)?.name ?? "") })),
    exams: exams.map((e) => ({ style: e.data.style, board: e.data.board, grade: e.data.grade, date: e.data.exam_date, date_label: formatDate(e.data.exam_date), status: e.data.status, status_label: optionLabel(EXAM_RESULTS, e.data.status) })),
    pack: pack ? { left: pack.data.classes_left ?? 0, until: pack.data.valid_until, until_label: formatDate(pack.data.valid_until, { noYear: true }) } : null,
  };
  return body2;
}

/** Questions on someone's own page, answered from their records only (null hands it to a person). */
export async function danceOwn(env: Env, page: MePage, text: string): Promise<SiteAnswer | null> {
  const d = page as unknown as MeDance;
  const t = text.toLowerCase();
  const who = d.student.minor ? d.student.first : "you";
  const whose = d.student.minor ? `${d.student.first}'s` : "your";
  const sessionsCard = (title: string, withExcuse: boolean): Card => ({ type: "dance_sessions", title, items: d.upcoming, actions: withExcuse ? d.upcoming.filter((x) => (x.status === "on" || x.status === "changed") && x.mark !== "excused").slice(0, 3).map((x) => ({ kind: "dance_excuse" as const, label: `Can't come ${/^(Today|Tomorrow)/.test(x.label) ? lowerFirst(x.label) : x.label}`, batch_id: x.batch_id, date: x.date })) : [] });
  if (/\b(can'?t|cannot|won'?t|not) (come|make it|attend)|\bmiss(ing)? (the |a |next |today'?s )?class\b|\babsent\b|\bsick\b|\bunwell\b|\bfever\b|नहीं आ|छुट्टी/.test(t)) {
    if (!d.upcoming.length) return { reply: `There's no class coming up for ${who}.`, cards: [], suggestions: page.suggestions };
    return { reply: `Tap "Can't come" on the class ${who === "you" ? "you'll" : `${who} will`} miss. It's marked as missed with notice, and the make-up classes appear here.`, cards: [sessionsCard(`${cap(whose)} classes`, true)], suggestions: ["Can it be made up?"] };
  }
  if (/\bmake[- ]?up|\bmissed\b|मेक/.test(t)) {
    if (!d.credits.length) return { reply: `${cap(who === "you" ? "you have" : `${who} has`)} no missed classes to make up right now.${d.makeups.length ? ` ${d.makeups.length === 1 ? "One make-up is" : `${d.makeups.length} make-ups are`} booked.` : ""}`, cards: [], suggestions: page.suggestions };
    const c0 = d.credits[0]!;
    return { reply: `${cap(who === "you" ? "you can" : `${who} can`)} make up the ${c0.batch} class from ${c0.missed_label} by ${c0.until_label}.${c0.options.length ? " Tap a class to book it." : " There isn't another class with a free place yet, so the studio will help."}`, cards: [{ type: "dance_credits", title: "Classes to make up", credits: d.credits, text: "A missed class can be made up in another batch of the same style and level." }], suggestions: page.suggestions };
  }
  if (/\b(show|costume|rehears\w*|rang|perform\w*|competition)\b|कॉस्ट्यूम/.test(t)) {
    const s0 = d.shows[0];
    if (!s0) return { reply: `${cap(who === "you" ? "you aren't" : `${who} isn't`)} in a show yet. The studio tells you when the dances are chosen.`, cards: [], suggestions: page.suggestions };
    return { reply: `${s0.name} is on ${s0.date_label}${s0.venue ? ` at ${s0.venue}` : ""}: ${s0.days_to_go} days to go. ${cap(who === "you" ? "you're" : `${who}'s`)} in ${andList(s0.items.map((i) => i.name))}, and the costume fee is ${s0.costume_total.label}${s0.items.every((i) => i.paid) ? ", paid" : s0.items.some((i) => i.billed) ? ", on the invoice" : ""}.${s0.next_rehearsal ? ` The next rehearsal is ${lowerFirst(s0.next_rehearsal.label)}${s0.next_rehearsal.place ? `, ${s0.next_rehearsal.place}` : ""}.` : ""}`, cards: [], suggestions: page.suggestions };
  }
  if (/\b(owe|due|balance|pay\w*|bill\w*|invoice\w*|outstanding|how much|fees?)\b|फ़ीस|फीस|कितना|बाक़ी|बाकी/.test(t)) {
    const n = d.invoices.filter((i) => i.due.amount > 0);
    return { reply: d.balance.amount > 0 ? `${cap(whose)} fees: ${d.balance.label} left to pay${n.length > 1 ? ` across ${n.length} invoices` : ""}. Each invoice opens with a UPI link to pay it.` : "Nothing is due. Thank you.", cards: [{ type: "money", title: `${cap(whose)} fees`, items: d.invoices, balance: d.balance, actions: [] }], suggestions: page.suggestions };
  }
  if (/\b(attendance|how many classes|classes this month|present|came|attended)\b|हाज़िरी|हाजिरी/.test(t)) {
    const a = d.attendance;
    return { reply: a.total ? `In ${a.month_label}, ${who === "you" ? "you've" : `${who} has`} been to ${a.present + a.makeups} of ${a.total} classes${a.excused ? `, with ${a.excused} missed with notice` : ""}${a.makeups ? ` and ${a.makeups} made up` : ""}.` : `No classes are marked yet for ${a.month_label}.`, cards: [{ type: "dance_attendance", title: `Attendance in ${a.month_label}`, attendance: a }], suggestions: page.suggestions };
  }
  if (/\b(notes?|practi\w*|homework|feedback|improve|teacher said)\b/.test(t)) {
    if (!d.notes.length) return { reply: "There are no practice notes yet.", cards: [], suggestions: page.suggestions };
    return { reply: `The latest note, from ${d.notes[0]!.by || "the instructor"} on ${d.notes[0]!.date_label}: ${d.notes[0]!.text}`, cards: [{ type: "dance_notes", title: "Practice notes", items: d.notes.map((n) => `${n.date_label}${n.by ? `, ${n.by}` : ""}: ${n.text}`) }], suggestions: page.suggestions };
  }
  if (/\b(exams?|grade|result)\b|परीक्षा/.test(t)) {
    if (!d.exams.length) return { reply: "There are no exam entries.", cards: [], suggestions: page.suggestions };
    const e = d.exams[0]!;
    return { reply: `${e.board} ${e.grade}${e.date ? `, ${e.date_label}` : ""}: ${e.status_label.toLowerCase()}.`, cards: [{ type: "dance_notes", title: "Exams", items: d.exams.map((x) => `${x.board} ${x.grade}${x.date ? `, ${x.date_label}` : ""}: ${x.status_label}`) }], suggestions: page.suggestions };
  }
  if (/\b(next|when|class|timings?|schedule|today|tomorrow)\b|अगली|कब/.test(t)) {
    const n = d.upcoming[0] ?? null;
    return { reply: n ? `${cap(whose)} next class is ${n.batch}, ${lowerFirst(n.label)}, with ${n.instructor} in ${n.room}.${n.mark === "excused" ? " It's marked as missed with notice." : ""}` : `There's no class coming up for ${who}.`, cards: [sessionsCard(`${cap(whose)} classes`, true)], suggestions: page.suggestions };
  }
  return null;
}

// ---------- Website routes (/api/public/site/, Dance OS only) ----------

export const danceSite = new Hono<AppEnv>();

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Books free trials from the chat's form. The answer is the same whoever books, known number or not. */
danceSite.post("/trial", async (c) => {
  const env = c.env;
  await liveSite(env);
  await rateLimit(env, clientIp(c.req.raw), "site-trial", 5);
  const b = await body<DanceTrialRequest>(c.req.raw, 4000);
  const name = clean(b.name, 80);
  if (name.length < 2) throw bad("Enter your name.", "name");
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter your mobile number, so we can confirm on WhatsApp.", "phone");
  const asks = Array.isArray(b.trials) ? b.trials.slice(0, 3) : [];
  if (!asks.length) throw bad("Choose a class for the free trial.", "trials");
  const today = todayOf(env);
  const w = await worldOf(env, today, addDays(today, 30));
  if (!w.s.trials.online) throw new HttpError(404, "Free trials can't be booked online here. Message the studio instead.");
  const checked = asks.map((a) => {
    const batch = w.batches.find((x) => x.id === a.batch_id && x.data.status === "open" && x.data.online_trials !== false);
    if (!batch) throw bad("Choose a class from the timetable.", "trials");
    if (!DATE.test(String(a.date)) || a.date < today || a.date > addDays(today, 30)) throw bad("Choose a date in the next 30 days.", "trials");
    const child = clean(a.child_name, 80);
    const age = Number.isInteger(a.age) && a.age! >= 2 && a.age! <= 90 ? a.age! : null;
    if (forChildBatch(batch.data) && child.length < 2) throw bad("Enter your child's name.", "child_name");
    return { batch, date: a.date, child, age };
  });
  const sent: DanceTrialCard = { type: "dance_trial", state: "booked", title: "Free trial booked", sessions: [], for_child: checked.some((x) => !!x.child), ages: [], text: "", actions: [] };
  if (b.website) return c.json({ ok: true, reply: "Thank you. We'll confirm on WhatsApp.", cards: [{ ...sent, text: "We'll confirm on WhatsApp, with what to bring." }], suggestions: [] });
  await rateLimit(env, phone, "site-trial-phone", 4);
  for (const x of checked) {
    const r = await bookTrial(env, { name, phone, child_name: x.child, age: x.age, batch_id: x.batch.id, date: x.date, source: "website" }, null);
    sent.sessions.push(sessionItem(w, r.session));
    if (!r.again) {
      await confirmTrial(env, r.trial, r.session, null);
      await queueItem(env.DB, { kind: "info", title: `Free trial booked on the website: ${x.child ? `${x.child} (${name})` : name}`, detail: `${r.session.batch}, ${sessionLabel(r.session.date, r.session.start, today)}, with ${r.session.instructor}.${x.age ? ` Age ${x.age}.` : ""} The confirmation went on WhatsApp.`, entity: "trial", entity_id: r.trial.id });
    }
  }
  const first = sent.sessions[0]!;
  sent.text = sent.sessions.length === 1 ? `${first.batch}, ${inSentence(first.label)}, with ${first.instructor}. The details are on their way on WhatsApp.` : `${andList(sent.sessions.map((s) => `${s.batch} ${inSentence(s.label)}`))}. The details are on their way on WhatsApp.`;
  return c.json({ ok: true, reply: `You're booked: ${sent.text}`, cards: [sent], suggestions: [SUGGEST.fees, SUGGEST.miss] });
});

danceSite.post("/fees", async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-fees", 60);
  const b = await body<{ kids?: { age?: number; style?: string }[] }>(c.req.raw, 2000);
  const today = todayOf(c.env);
  const w = await worldOf(c.env, today, today);
  const kids = (Array.isArray(b.kids) ? b.kids : []).slice(0, 6).map((k) => ({ age: Number.isInteger(k.age) && k.age! >= 2 && k.age! <= 90 ? k.age! : null, style: typeof k.style === "string" && w.s.styles.some((s) => s.id === k.style) ? k.style : null }));
  if (!kids.length) throw bad("Add at least one dancer.", "kids");
  const quote = familyQuote(w, kids);
  const card: DanceFeesCard = { type: "dance_fees", title: "Your fees", plans: plansOf(w), quote, sibling_pct: w.s.fees.sibling_pct, due_label: `Fees are due by the ${ordinal(w.s.fees.due_day)}.`, note: `The first class is free, and a brother or sister gets ${w.s.fees.sibling_pct}% off.`, actions: [] };
  return c.json({ reply: `${quote.lines.length > 1 ? `${quote.lines.map((l) => l.amount.label).join(" + ")} = ` : ""}${quote.monthly.label} a month, and ${quote.registration.label} registration once.`, cards: [card], suggestions: [SUGGEST.find] } satisfies SiteAnswer);
});

danceSite.post("/choreo/estimate", async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-choreo", 60);
  const facts = choreoFacts(await body<Record<string, unknown>>(c.req.raw, 2000));
  const today = todayOf(c.env);
  const w = await worldOf(c.env, today, today);
  const card = choreoCard(w, facts, today);
  return c.json({ reply: `${card.estimate.package.name}: about ${card.estimate.total.label}.${card.estimate.pace ? ` ${card.estimate.pace}` : ""}`, cards: [card], suggestions: ["A couple's first dance", SUGGEST.sangeet] } satisfies SiteAnswer);
});

function choreoFacts(b: Record<string, unknown>): DanceChoreoFacts {
  const n = (v: unknown, hi: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= hi ? (v as number) : null);
  const kind = ["sangeet", "first_dance", "wedding", "other"].includes(String(b.kind)) ? (String(b.kind) as DanceChoreoFacts["kind"]) : "sangeet";
  const location = ["home", "studio", "venue"].includes(String(b.location)) ? (String(b.location) as DanceChoreoFacts["location"]) : null;
  return { kind, dancers: n(b.dancers, 500), songs: n(b.songs, 50), sessions: n(b.sessions, 100), date: typeof b.date === "string" && DATE.test(b.date) ? b.date : null, weeks: n(b.weeks, 52), venue: clean(b.venue, 120) || null, location, message: clean(b.message, 1000) };
}

/** The choreography enquiry: an enquiry for the owner, with the estimate. */
danceSite.post("/choreo", async (c) => {
  const env = c.env;
  await liveSite(env);
  await rateLimit(env, clientIp(c.req.raw), "site-choreo-lead", 5);
  const b = await body<Record<string, unknown>>(c.req.raw, 6000);
  const sentCard: Card = { type: "lead", lead: "choreography", state: "sent", title: "Thank you", text: "The studio will call you to confirm the dates and the details.", actions: [] };
  const answer = { ok: true, reply: "Thank you. The studio will call you to confirm the dates and the details.", cards: [sentCard], suggestions: [] };
  if (b.website) return c.json(answer);
  const name = clean(b.name, 80);
  if (name.length < 2) throw bad("Enter your name.", "name");
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter your mobile number, so the studio can call you.", "phone");
  const facts = choreoFacts(b.facts && typeof b.facts === "object" && !Array.isArray(b.facts) ? (b.facts as Record<string, unknown>) : {});
  const today = todayOf(env);
  const w = await worldOf(env, today, today);
  const e = choreoEstimate(w.s, { kind: facts.kind, dancers: facts.dancers, songs: facts.songs, sessions: facts.sessions, date: facts.date, weeks: facts.weeks, location: facts.location }, today);
  const rec = await createRec<Choreo>(env.DB, "choreo", { customer: name, phone, kind: e.kind, event_date: facts.date ?? (facts.weeks ? addDays(today, facts.weeks * 7) : ""), venue: facts.location === "home" ? "" : (facts.venue ?? ""), address: facts.location === "home" ? (facts.venue ?? "") : "", dancers: facts.dancers, songs: e.songs, sessions: e.sessions, location: facts.location ?? "studio", package: e.package.id, price: e.total.amount, source: "website", message: facts.message, status: "enquiry" }, { user: null });
  await queueItem(env.DB, { kind: "follow_up", title: `${CHOREO_LABEL[e.kind] ?? "Choreography"} enquiry from ${name} on the website`, detail: `${[facts.dancers ? `${facts.dancers} dancers` : "", `${e.songs} songs`, `${e.sessions} sessions`, facts.date ? formatDate(facts.date, { weekday: true }) : facts.weeks ? `in ${facts.weeks} weeks` : ""].filter(Boolean).join(", ")}: about ${e.total.label}.${facts.message ? ` They wrote: "${facts.message.slice(0, 300)}".` : ""} Call them on ${phone}.`, entity: "choreo", entity_id: rec.id });
  return c.json(answer);
});

/** Another week's timetable (up to eight weeks ahead). */
danceSite.get("/week", async (c) => {
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-week", 120);
  const today = todayOf(c.env);
  const asked = c.req.query("from");
  const from = asked && DATE.test(asked) ? weekStart(asked) : weekStart(today);
  if (from < weekStart(addDays(today, -7)) || from > addDays(today, 56)) throw bad("Choose a week in the next two months.", "from");
  const w = await worldOf(c.env, from, addDays(from, 6));
  return c.json({ card: weekCard(w, from), week: weekBlock(w, from) });
});

// ---------- A student's page: absences and make-ups (/api/public/me/) ----------

export const danceMe = new Hono<AppEnv>();

danceMe.post("/:token/excuse", async (c) => {
  await liveSite(c.env);
  const { person } = await personFromToken(c.env, c.req.param("token"));
  await rateLimit(c.env, `me|${person.id}`, "me-excuse", 10);
  const b = await body<{ date?: string; batch_id?: string; reason?: string }>(c.req.raw, 1000);
  const today = todayOf(c.env);
  const date = String(b.date ?? "");
  if (!DATE.test(date) || date < today || date > addDays(today, 30)) throw bad("Choose a class in the next 30 days.", "date");
  const st = await getRec<Student>(c.env.DB, person.id, "student");
  if (!st) throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  // Only the student's own classes: anything else looks like no class at all.
  if (b.batch_id && !batchesOf(st.data).includes(b.batch_id)) throw new HttpError(404, "That class isn't on your page.");
  const r = await excuse(c.env, st, date, b.batch_id || null, clean(b.reason, 200) || "From their page", null);
  if (!r) throw new HttpError(404, "That class isn't on your page.");
  await queueItem(c.env.DB, { kind: "info", title: `${st.data.name} can't come to ${r.session.batch} ${formatDate(date, { weekday: true, noYear: true })}`, detail: `Marked as missed with notice from their page.${b.reason ? ` They wrote: "${clean(b.reason, 200)}".` : ""}`, entity: "student", entity_id: st.id });
  const w = await worldOf(c.env, today, addDays(date, 45));
  const fresh = (await getRec<Student>(c.env.DB, st.id, "student"))!;
  const options = makeupOptions(w, fresh, r.attendance.data, 3).map((x) => sessionItem(w, x));
  const who = isMinor(st.data, today) ? firstName(st.data.name) : "you";
  // Only a make-up there's a class left for is promised; otherwise the reply says why not.
  const why = whyNoMakeup(w, fresh, r.attendance.data);
  const by = makeupByWords(w, r.session.date);
  const after = options.length
    ? ` ${cap(who === "you" ? "you can" : `${who} can`)} make it up in one of these classes.`
    : why === "limit"
      ? ` ${cap(who === "you" ? "you've" : `${who} has`)} had this month's make-up classes already, so this one can't be made up.`
      : why && why !== "off"
        ? ` There's no other class of the same style and level ${who} can join ${by}, so this one can't be made up.`
        : why
          ? ""
          : ` Every class it could be made up in ${by} is full for now, so the studio will help.`;
  return c.json({ ok: true, reply: `Done: ${r.session.batch} ${formatDate(date, { weekday: true, noYear: true })} is marked as missed with notice.${after}`, credit_id: r.attendance.id, options });
});

danceMe.post("/:token/makeup", async (c) => {
  await liveSite(c.env);
  const { person } = await personFromToken(c.env, c.req.param("token"));
  await rateLimit(c.env, `me|${person.id}`, "me-makeup", 10);
  const b = await body<{ credit_id?: string; batch_id?: string; date?: string }>(c.req.raw, 1000);
  const st = await getRec<Student>(c.env.DB, person.id, "student");
  if (!st) throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  if (!DATE.test(String(b.date))) throw bad("Choose the make-up class.", "date");
  const r = await bookMakeup(c.env, st, String(b.credit_id ?? ""), String(b.batch_id ?? ""), String(b.date), null);
  await queueItem(c.env.DB, { kind: "info", title: `${st.data.name} booked a make-up: ${r.session.batch} ${formatDate(r.session.date, { weekday: true, noYear: true })}`, detail: `From their page, for the class they missed. ${r.session.instructor} will see them on the roll call.`, entity: "student", entity_id: st.id });
  return c.json({ ok: true, reply: `Booked: ${r.session.batch}, ${sessionLabel(r.session.date, r.session.start, todayOf(c.env))}, with ${r.session.instructor}.`, makeup: { id: r.attendance.id, date: r.session.date, batch: r.session.batch, start: r.session.start } });
});

