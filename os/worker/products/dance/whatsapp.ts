// Dance OS on WhatsApp. The rules (or a model, with AI on) read each
// message; plain software answers from the live timetable, fees and
// records: classes that fit someone's age, style and days, then a free
// trial (the parent's name and the child's name and age); "my child can't
// come today" marked excused with the make-up classes on offer; what a
// family owes, with the UPI link, or the plans for a new family with the
// sibling discount; timings and holidays; a sangeet or first-dance enquiry
// with an estimate from the packages, for the owner; studio hire, for a
// person with the free times. Everything else goes to a person.
//
// Replies follow the "replies" workflow's mode (shadow, assisted or
// within limits); a reply that changes something (a trial booked, an
// absence marked, a make-up booked) carries an action that runs only when
// it's sent. A child's messages are their parent's: we only ever write to
// the contact number on the student's record.

import type { Rec } from "../../../shared/schema.ts";
import { addDays, daysBetween, formatDate, weekdayKey } from "../../../shared/dates.ts";
import { money, phone as phoneText } from "../../../shared/format.ts";
import { listNames, type DanceRead } from "../../../shared/products/dance/read.ts";
import { createRec, getRec, listAll, mustGet, updateRec } from "../../db.ts";
import { nowOf, todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { HttpError } from "../../http.ts";
import { brandOf, businessOf, firstName } from "../../settings.ts";
import { linkConversation, respond, say, setState, type Conv, type Reply } from "../../messaging.ts";
import { runAction } from "../../assistant.ts";
import { runTask } from "../../ai.ts";
import { invoiceLink } from "../../billing.ts";
import type { ActionFn, IncomingMessage } from "../../products.ts";
import type { FileRow } from "../../files.ts";
import { siteOf } from "../../site.ts";
import { danceTask, tidyRead } from "./ai.ts";
import { bookMakeup, bookTrial, choreoEstimate, creditsOf, excuse, familyQuote, freeTimes, invoiceWords, makeupByWords, makeupOptions, openInvoices, whyNoMakeup, CHOREO_LABEL } from "./ops.ts";
import { ageFits, ageOf, agesLabel, andList, batchesOf, contactOf, dayWords, hoursWords, isMinor, orList, planLabel, roomOf, runs, sessionsOf, studentsByPhone, timeIn, upcoming, whenLabel, worldOf, type Batch, type Choreo, type Session, type Show, type Student, type World } from "./core.ts";

const P = "dance";

interface Offered {
  batch_id: string;
  batch: string;
  date: string;
  start: string;
  instructor: string;
}

interface DanceState {
  purpose?: "trial" | "makeup";
  offer?: Offered[];
  /** The option picked, while we wait for the names. */
  pick?: number | null;
  for_child?: boolean;
  ages?: number[];
  parent?: string | null;
  child?: string | null;
  student_id?: string;
  credit_id?: string;
  at?: string;
}

const fresh = (s: DanceState): DanceState | null => (s.offer?.length && s.at && Date.now() - Date.parse(s.at) < 24 * 3_600_000 ? s : null);
const offered = (x: Session): Offered => ({ batch_id: x.batch_id, batch: x.batch, date: x.date, start: x.start, instructor: x.instructor });
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** "Mon 30 Nov at 4:30 pm" (or "today at 7 pm"), in the reply's language. */
const at = (o: { date: string; start: string }, today: string, lang: "en" | "hi") => (lang === "hi" ? `${dayWords(o.date, today, "hi")} ${timeIn(o.start, "hi")}` : `${dayWords(o.date, today)} at ${timeIn(o.start, "en")}`);

/** Which offered class a reply picks: "1", "Monday", a date, or "yes" to a single offer. */
function pickFrom(offer: Offered[], r: DanceRead): number | null {
  if (r.choice && r.choice >= 1 && r.choice <= offer.length) return r.choice - 1;
  if (r.day) {
    const i = offer.findIndex((o) => o.date === r.day);
    if (i >= 0) return i;
  }
  if (r.weekdays.length === 1) {
    const hits = offer.map((o, i) => (weekdayKey(o.date) === r.weekdays[0] ? i : -1)).filter((i) => i >= 0);
    if (hits.length === 1) return hits[0]!;
  }
  if (r.yes && offer.length === 1) return 0;
  return null;
}

async function ownerFirst(env: Env): Promise<string | null> {
  const row = await env.DB.prepare("SELECT name FROM users WHERE role = 'owner' AND status = 'active' ORDER BY created_at LIMIT 1").first<{ name: string }>();
  return row ? firstName(row.name) : null;
}

/** Batches that fit: the age (any of them), the style, the days and the earliest time, with free places first; and the near misses. */
export function batchesFor(w: World, q: { ages: number[]; adult: boolean; style: string | null; days: "weekdays" | "weekends" | null; after: string | null }): { fits: Rec<Batch>[]; near: { batch: Rec<Batch>; why: string }[] } {
  const ages = q.ages.length ? q.ages : q.adult ? [30] : [];
  const weekend = (d: string) => d === "sat" || d === "sun";
  const dayOk = (b: Rec<Batch>) => !q.days || (b.data.slots ?? []).some((x) => (q.days === "weekends" ? weekend(x.day) : !weekend(x.day)));
  const timeOk = (b: Rec<Batch>) => !q.after || (b.data.slots ?? []).some((x) => x.start >= q.after!);
  const ageOk = (b: Rec<Batch>) => !ages.length || ages.some((a) => ageFits(b.data, a));
  const open = w.batches.filter((b) => b.data.status === "open" && b.data.online_trials !== false);
  const free = (b: Rec<Batch>) => b.data.capacity - (w.members.get(b.id) ?? []).length;
  const fits = open.filter((b) => (!q.style || b.data.style === q.style) && ageOk(b) && dayOk(b) && timeOk(b)).sort((a, b) => Number(free(b) > 0) - Number(free(a) > 0) || (a.data.age_min ?? 0) - (b.data.age_min ?? 0));
  const near: { batch: Rec<Batch>; why: string }[] = [];
  for (const b of open) {
    if (fits.includes(b)) continue;
    // Close but not quite, in any style: a year or two too young, or on other days.
    if (!ageOk(b)) {
      if (ages.length && ages.every((a) => b.data.age_min !== null && a < b.data.age_min && a >= b.data.age_min - 2)) near.push({ batch: b, why: `From age ${b.data.age_min}` });
      continue;
    }
    if (!dayOk(b)) near.push({ batch: b, why: q.days === "weekdays" ? "Weekends only" : "Weekdays only" });
    else if (!timeOk(b)) near.push({ batch: b, why: "Earlier in the day" });
  }
  return { fits, near: near.slice(0, 3) };
}

/** A batch in a sentence: "Bollywood kids (6 to 9 years) fits: Mon and Wed, 4:30 to 5:30 pm, with Tanvi Shah. 3 places left." */
function batchLine(w: World, b: Rec<Batch>, lang: "en" | "hi"): string {
  const free = Math.max(0, b.data.capacity - (w.members.get(b.id) ?? []).length);
  const when = whenLabel(b.data.slots ?? []);
  if (lang === "hi") return `${b.data.name} (${agesLabel(b.data)}) सही रहेगा: ${when}, ${b.data.instructor_name} के साथ।${free ? ` ${free} जगह बाक़ी ${free === 1 ? "है" : "हैं"}।` : " अभी भरा हुआ है।"}`;
  return `${b.data.name} (${agesLabel(b.data).toLowerCase()}) fits: ${when}, with ${b.data.instructor_name}.${free ? ` ${free} ${free === 1 ? "place" : "places"} left.` : " It's full at the moment."}`;
}

export async function danceInbound(env: Env, conv: Conv, m: IncomingMessage, file: FileRow | null): Promise<string> {
  const now = nowOf(env);
  const today = now.date;
  const text = m.text.trim();
  const [brand, business] = await Promise.all([brandOf(env), businessOf(env)]);
  const kids = await studentsByPhone(env, conv.phone);
  if (kids.length && (conv.entity !== "student" || !kids.some((k) => k.id === conv.entity_id))) await linkConversation(env.DB, conv.id, "student", kids[0]!.id, contactOf(kids[0]!.data, today).name);
  const family = kids.length ? contactOf(kids[0]!.data, today) : null;
  const who = family?.name || conv.name || phoneText(conv.phone);
  const link = kids.length ? { entity: "student", entity_id: kids[0]!.id } : {};
  const reply = (r: Reply) => respond(env, conv, "replies", { ...link, ...r }, (a) => runAction(env, conv.id, a, null));

  if (!text) {
    const what = m.kind === "audio" ? "a voice note" : m.kind === "image" ? "a photo" : "a file";
    await reply({ text: await say(env, P, "handover", "en", { name: firstName(who), studio: brand.name }), title: `${who} sent ${what}`, detail: file ? `${file.name} is in the WhatsApp inbox.` : "Open the WhatsApp inbox to see it.", routine: false });
    return "handover";
  }

  const w = await worldOf(env, addDays(today, -1), addDays(today, 45));
  const { out } = await runTask(env, danceTask, { text, today, styles: w.s.styles });
  const rd = tidyRead(out, w.s.styles);
  const lang = rd.lang;
  const greet = family?.first ?? firstName(rd.names.parent ?? conv.name);
  const t = (key: string, vars: Record<string, string | number | null | undefined> = {}) => say(env, P, key, lang, { name: greet, studio: brand.name, ...vars });
  const handover = async (title = `${who} wrote`): Promise<string> => {
    await reply({ text: await t("handover"), title, detail: text, routine: false });
    return "handover";
  };
  const state = fresh(conv.stateObj as DanceState);

  // ---------- Finding a class, then a free trial ----------
  const findClass = async (): Promise<string> => {
    const known = kids.length && !rd.ages.length && !rd.adult ? kids.map((k) => ageOf(k.data, today)).filter((a): a is number => a !== null) : [];
    const ages = rd.ages.length ? rd.ages : known.length === 1 ? known : [];
    if (!ages.length && !rd.adult && !rd.style && !rd.child) {
      await reply({ text: await t("trial_ask"), routine: true, title: `${who} asked about classes`, detail: text });
      return "find_ask";
    }
    const { fits, near } = batchesFor(w, { ages, adult: rd.adult, style: rd.style, days: rd.days, after: rd.after });
    const withPlace = fits.filter((b) => b.data.capacity > (w.members.get(b.id) ?? []).length);
    if (!withPlace.length) {
      await reply({ text: await t("no_fit"), routine: false, title: `No batch fits what ${who} asked for`, detail: `${text}${near.length ? `\nClose: ${near.map((n) => `${n.batch.data.name} (${n.why.toLowerCase()})`).join(", ")}.` : ""}` });
      return "no_fit";
    }
    const best = withPlace[0]!;
    const sessions = sessionsOf(w, today, addDays(today, 21), { batch: best.id }).filter((x) => runs(x) && upcoming(x, now) && x.free > 0).slice(0, 2);
    const forChild = rd.child || ages.some((a) => a < 18);
    const others = withPlace.slice(1, 3).map((b) => `${b.data.name} (${lang === "hi" ? agesLabel(b.data) : agesLabel(b.data).toLowerCase()}), ${whenLabel(b.data.slots ?? [])}`);
    const also = others.length ? (lang === "hi" ? ` और भी: ${others.join("; ")}।` : ` There's also ${andList(others)}.`) : "";
    const classes = `${batchLine(w, best, lang)}${also}`;
    if (!sessions.length) {
      await reply({ text: await t("classes", { classes, offer: lang === "hi" ? "अगली ट्रायल के लिए हम आपको बताएँगे।" : "We'll message you with the next free trial." }), routine: false, title: `${best.data.name} fits ${who}, but there's no free trial in the next three weeks`, detail: text });
      return "no_trial";
    }
    const opts = sessions.map(offered);
    const whose = forChild ? (lang === "hi" ? "अपना और बच्चे का नाम" : "your name and your child's name") : lang === "hi" ? "अपना नाम" : "your name";
    const offer = lang === "hi" ? `${opts.map((o, i) => `${at(o, today, "hi")} के लिए ${i + 1}`).join(" या ")} लिखें, साथ में ${whose}, हम मुफ़्त ट्रायल बुक कर देंगे।` : `Reply ${opts.map((o, i) => `${i + 1} for ${at(o, today, "en")}`).join(" or ")}, with ${whose}, and we'll book the free trial.`;
    await reply({
      text: await t("classes", { classes, offer }),
      action: { type: "trial_offer", offer: opts, for_child: forChild, ages, parent: rd.names.parent, child: rd.names.child, pick: null },
      routine: true,
      title: `Free trial for ${who}: offer ${best.data.name} ${orList(opts.map((o) => at(o, today, "en")))}`,
      detail: text,
    });
    return "offer";
  };

  // ---------- "Aarav can't come today" ----------
  const absent = async (): Promise<string> => {
    const date = rd.day ?? today;
    const lowText = text.toLowerCase();
    const named = kids.filter((k) => lowText.includes(firstName(k.data.name).toLowerCase()));
    const onDate = (k: Rec<Student>) => sessionsOf(w, date, date).filter((x) => runs(x) && batchesOf(k.data).includes(x.batch_id));
    const candidates = named.length ? named : kids.length === 1 ? kids : kids.filter((k) => onDate(k).length);
    if (candidates.length !== 1) return handover(`${who} says a child can't come ${dayWords(date, today)}: which one?`);
    const st = candidates[0]!;
    const learner = firstName(st.data.name);
    const classes = onDate(st);
    const x = classes.find((s) => !(s.date === today && s.end <= now.time)) ?? classes[0];
    if (!x) {
      const next = sessionsOf(w, date, addDays(date, 14)).find((s) => runs(s) && batchesOf(st.data).includes(s.batch_id) && upcoming(s, now));
      await reply({ text: await t("no_class_day", { learner, day: dayWords(date, today, lang), next: next ? `${next.batch}, ${at(next, today, lang)}` : lang === "hi" ? "अभी तय नहीं" : "not on the timetable yet" }), routine: false, title: `${st.data.name} can't come ${dayWords(date, today)}, but has no class then`, detail: text, entity: "student", entity_id: st.id });
      return "no_class";
    }
    const missed = { batch_id: x.batch_id, date: x.date };
    const options = makeupOptions(w, st, missed, 2);
    const wish = rd.reason === "unwell" ? (lang === "hi" ? `${learner} जल्दी ठीक हो जाए। ` : `Get well soon, ${learner}. `) : "";
    // Never promise a make-up there's no class left for: say why instead.
    const why = whyNoMakeup(w, st, missed);
    const by = makeupByWords(w, x.date, lang);
    const makeup =
      !w.s.makeup.enabled || why === "off"
        ? ""
        : options.length
          ? lang === "hi"
            ? `मेक-अप क्लास के लिए ${options.map((o, i) => `${o.batch}, ${at(o, today, "hi")} के लिए ${i + 1}`).join(" या ")} लिखें।`
            : `${learner} can make it up in ${options.length === 1 ? `${options[0]!.batch} ${at(options[0]!, today, "en")}: reply 1 to book it` : `another class: reply ${options.map((o, i) => `${i + 1} for ${o.batch} ${at(o, today, "en")}`).join(" or ")}`}.`
          : why === "limit"
            ? lang === "hi"
              ? `${isMinor(st.data, today) ? `${learner} के` : "आपके"} इस महीने के मेक-अप हो चुके हैं, इसलिए इसका मेक-अप नहीं हो पाएगा।`
              : `${isMinor(st.data, today) ? `${learner} has` : "You've"} had this month's make-up classes already, so this one can't be made up.`
            : why
              ? lang === "hi"
                ? `इसका मेक-अप नहीं हो पाएगा: ${by} इसी स्टाइल और लेवल की कोई और क्लास नहीं है।`
                : `There's no other class of the same style and level ${isMinor(st.data, today) ? learner : "you"} can join ${by}, so this one can't be made up.`
              : lang === "hi"
                ? `${by} मेक-अप के लिए अभी किसी क्लास में जगह नहीं है, फ़्रंट डेस्क मदद करेगा।`
                : `Every class it could be made up in ${by} is full for now, so the front desk will help.`;
    await reply({
      text: await t("excused", { wish, whose: isMinor(st.data, today) ? `${learner}'s` : "your", batch: x.batch, day: lang === "hi" ? dayWords(x.date, today, "hi") : x.date === today ? "today" : `on ${dayWords(x.date, today)}`, makeup }),
      action: { type: "excuse", student_id: st.id, batch_id: x.batch_id, date: x.date, note: rd.reason ? `${rd.reason[0]!.toUpperCase()}${rd.reason.slice(1)}, from WhatsApp` : "From WhatsApp", offer: options.map(offered) },
      routine: true,
      title: `${st.data.name} can't come to ${x.batch} ${dayWords(x.date, today)}${rd.reason ? ` (${rd.reason})` : ""}`,
      detail: text,
      entity: "student",
      entity_id: st.id,
    });
    return "excused";
  };

  // ---------- Making up a missed class ----------
  const makeup = async (): Promise<string> => {
    const rule = `A missed class can be made up in another batch of the same style and level, ${w.s.makeup.window === "30_days" ? "within 30 days" : "within the same month"}.`;
    for (const st of kids) {
      for (const cr of await creditsOf(env, st, w)) {
        const options = makeupOptions(w, st, cr.data, 2);
        if (!options.length) continue;
        const learner = firstName(st.data.name);
        const opts = options.map(offered);
        await reply({
          text: await t("makeup_offer", {
            credits: lang === "hi" ? `${learner} की ${formatDate(cr.data.date, { noYear: true })} की ${cr.data.batch_name} क्लास का मेक-अप ${formatDate(cr.data.credit_until, { noYear: true })} तक हो सकता है।` : `${learner} can make up the ${cr.data.batch_name} class from ${formatDate(cr.data.date, { weekday: true, noYear: true })} by ${formatDate(cr.data.credit_until, { noYear: true })}.`,
            options: lang === "hi" ? `${opts.map((o, i) => `${o.batch}, ${at(o, today, "hi")} के लिए ${i + 1}`).join(" या ")} लिखें।` : `Reply ${opts.map((o, i) => `${i + 1} for ${o.batch} ${at(o, today, "en")}`).join(" or ")}.`,
          }),
          action: { type: "makeup_offer", offer: opts, student_id: st.id, credit_id: cr.id },
          routine: true,
          title: `Make-up for ${st.data.name}: offer ${orList(opts.map((o) => `${o.batch} ${at(o, today, "en")}`))}`,
          detail: text,
          entity: "student",
          entity_id: st.id,
        });
        return "makeup_offer";
      }
    }
    await reply({ text: `${lang === "hi" ? `नमस्ते ${greet}।` : `Hi ${greet}.`} ${rule} ${kids.length ? "Tell us which class was missed, and the front desk will find one." : "Just tell us which class, here or at the desk."}`, routine: !kids.length, title: `${who} asked about make-up classes`, detail: text });
    return "makeup_rule";
  };

  // ---------- Fees ----------
  const fees = async (): Promise<string> => {
    if (kids.length) {
      const open = await openInvoices(env, kids.map((k) => k.id));
      if (!open.length) {
        await reply({ text: await t("fees_clear", { learners: andList(kids.map((k) => firstName(k.data.name))) }), routine: false, title: `${who} asked about fees: nothing is due`, detail: text });
        return "fees";
      }
      const parts: string[] = [];
      for (const inv of open.slice(0, 4)) {
        const st = kids.find((k) => k.id === inv.data.party_id);
        const link = await invoiceLink(env, inv.id);
        const whose = st && isMinor(st.data, today) ? `${firstName(st.data.name)}'s fees` : "Your fees";
        parts.push(`${whose}: ${invoiceWords(inv, today)}.${link ? ` Pay by UPI here: ${link}` : ""}`);
      }
      const total = open.reduce((t2, i) => t2 + Math.max(0, (i.amount ?? 0) - (i.data.paid ?? 0)), 0);
      // The detail shows under "They wrote", so it's only their message; what's due is in the drafted reply.
      await reply({ text: await t("fees_due", { lines: parts.join(" ") }), routine: false, title: `${who} asked what they owe: ${money(total)}`, detail: text });
      return "fees";
    }
    const plans = w.plans.filter((p) => p.data.status !== "archived" && p.data.online !== false && p.data.kind !== "trial");
    const list = plans.map((p) => `${lowerFirst(p.data.name)}, ${planLabel(p.data)}`).join("; ");
    const asked = rd.ages.length ? rd.ages.map((a) => ({ age: a as number | null, style: rd.style })) : rd.children >= 2 ? Array.from({ length: rd.children }, () => ({ age: null as number | null, style: rd.style })) : [];
    let quote = "";
    if (asked.length >= 2) {
      const q = familyQuote(w, asked);
      quote = lang === "hi" ? `आपके ${q.lines.length} बच्चों के लिए: ${q.lines.map((l) => l.amount.label).join(" + ")} = ${q.monthly.label} महीना।` : `For your ${q.lines.length}, that's ${q.lines.map((l) => l.amount.label).join(" + ")} = ${q.monthly.label} a month.`;
    }
    await reply({ text: await t("fees_plans", { plans: list, sibling: `${w.s.fees.sibling_pct}%`, registration: `${money(w.s.fees.registration)} once${w.s.fees.registration_note ? `, ${w.s.fees.registration_note}` : ""}`, due: ordinal(w.s.fees.due_day), quote }), routine: false, title: `${who} asked about fees`, detail: text });
    return "fees";
  };

  // ---------- Timings and holidays ----------
  const timings = async (): Promise<string> => {
    const holidays = w.s.holidays.filter((h) => (h.end || h.date) >= today && h.date <= addDays(today, 60));
    const hl = holidays.length ? (lang === "hi" ? `छुट्टियाँ: ${holidays.map((h) => `${formatDate(h.date, { weekday: true, noYear: true })} (${h.name})`).join(", ")}।` : `We're closed on ${andList(holidays.map((h) => `${formatDate(h.date, { weekday: true, noYear: true })} for ${h.name}`))}.`) : lang === "hi" ? "अगले दो महीने कोई छुट्टी नहीं है।" : "There are no holidays in the next two months.";
    const hours = lang === "hi" ? `स्टूडियो का समय: ${hoursWords(w.s.hours)}।` : `The studio is open ${hoursWords(w.s.hours)}.`;
    if (rd.intent === "holidays") {
      await reply({ text: await t("holidays", { holidays: hl, hours }), routine: true, title: `${who} asked about holidays`, detail: text });
      return "holidays";
    }
    const mine = kids.flatMap((k) => batchesOf(k.data));
    const chosen = rd.style ? w.batches.filter((b) => b.data.style === rd.style && b.data.status === "open") : mine.length ? w.batches.filter((b) => mine.includes(b.id)) : [];
    const open = w.batches.filter((b) => b.data.status === "open");
    const classes = chosen.length
      ? chosen.map((b) => (lang === "hi" ? `${b.data.name}: ${whenLabel(b.data.slots ?? [])}, ${b.data.instructor_name} के साथ।` : `${b.data.name} is on ${whenLabel(b.data.slots ?? [])}, with ${b.data.instructor_name}.`)).join(" ")
      : lang === "hi"
        ? `हमारी क्लासें: ${open.map((b) => `${b.data.name} ${whenLabel(b.data.slots ?? [])}`).join("; ")}।`
        : `Our classes: ${open.map((b) => `${b.data.name}, ${whenLabel(b.data.slots ?? [])}`).join("; ")}.`;
    const off = sessionsOf(w, today, addDays(today, 7)).filter((x) => (x.status === "cancelled" || x.status === "holiday") && chosen.some((b) => b.id === x.batch_id));
    const extra = off.length ? (lang === "hi" ? ` ध्यान दें: ${off.map((x) => `${x.batch} ${dayWords(x.date, today, "hi")} नहीं होगी`).join(", ")}।` : ` Please note: there's no ${andList(off.map((x) => `${x.batch} ${dayWords(x.date, today)}`))}${off[0]!.note ? ` (${off[0]!.note})` : ""}.`) : "";
    await reply({ text: await t("timings", { classes: `${classes}${extra}`, hours: chosen.length ? "" : hours }), routine: true, title: `${who} asked about class timings`, detail: text });
    return "timings";
  };

  // ---------- Sangeet and first dance enquiries ----------
  const sangeet = async (): Promise<string> => {
    const date = rd.day && rd.day > today ? rd.day : null;
    const est = choreoEstimate(w.s, { kind: rd.kind, dancers: rd.people, songs: rd.songs, sessions: rd.sessions, date, weeks: rd.weeks, location: rd.location }, today);
    const customer = rd.names.parent ?? (conv.name || family?.name || `WhatsApp ${phoneText(conv.phone)}`);
    const existing = (await listAll<Choreo>(env.DB, "choreo", { match: { phone: conv.phone }, status: ["enquiry", "quoted"] }))[0];
    const data = { customer, phone: conv.phone, kind: est.kind, event_date: date ?? (rd.weeks ? addDays(today, rd.weeks * 7) : ""), venue: rd.location === "home" ? "" : (rd.place ?? ""), address: rd.location === "home" ? (rd.place ?? "") : "", dancers: rd.people, songs: est.songs, sessions: est.sessions, location: rd.location ?? "studio", package: est.package.id, price: est.total.amount, source: "whatsapp", message: text.slice(0, 4000), status: "enquiry" };
    const rec = existing ? await updateRec<Choreo>(env.DB, "choreo", existing.id, { ...data, customer: existing.data.customer || customer, status: existing.data.status }, { user: null }) : await createRec<Choreo>(env.DB, "choreo", data, { user: null });
    if (!kids.length) await linkConversation(env.DB, conv.id, "choreo", rec.id, customer);
    const bits = [rd.people ? `${rd.people} ${rd.people === 1 ? "dancer" : "people"}` : "", `${est.songs} ${est.songs === 1 ? "song" : "songs"}`].filter(Boolean);
    const when = date ? ` on ${formatDate(date, { weekday: true, noYear: true })}` : rd.weeks ? ` in ${rd.weeks} ${rd.weeks === 1 ? "week" : "weeks"}` : "";
    const where = rd.place ? (rd.location === "home" ? `, at your home in ${rd.place}` : `, at ${rd.place}`) : rd.location === "home" ? ", at your home" : "";
    const facts = lang === "hi" ? `${est.kind_label}: ${bits.join(", ")}${when ? `, ${date ? formatDate(date, { noYear: true }) : `${rd.weeks} हफ़्ते में`}` : ""}।` : `For ${andList(bits)}${when}${where}, the ${est.package.name.toLowerCase()} package fits:`;
    const pkg = lang === "hi" ? `${est.package.name} पैकेज: ${est.package.about}, ${est.package.price.label}।` : `${lowerFirst(est.package.about)}, ${est.package.price.label}.${est.pace ? ` ${est.pace}` : ""}`;
    const extras = est.lines.length > 1 ? `${lang === "hi" ? "और" : "Plus"} ${est.lines.slice(1).map((l) => `${l.label} (${l.amount.label})`).join(lang === "hi" ? " और " : " and ")}. ` : "";
    const owner = (await ownerFirst(env)) ?? (lang === "hi" ? `${brand.name} से कोई` : `Someone from ${brand.name}`);
    await reply({
      text: await t("sangeet", { name: firstName(customer), facts, package: pkg, extras, total: est.total.label, owner }),
      routine: false,
      title: `${CHOREO_LABEL[est.kind] ?? "Choreography"} enquiry from ${customer}: ${[rd.people ? `${rd.people} dancers` : "", `${est.songs} songs`, date ? formatDate(date, { noYear: true }) : ""].filter(Boolean).join(", ")}, about ${est.total.label}`,
      detail: `${est.lines.map((l) => `${l.label}: ${l.amount.label}`).join("; ")}. They wrote: "${text.slice(0, 300)}"`,
      entity: "choreo",
      entity_id: rec.id,
    });
    return "sangeet";
  };

  // ---------- Studio hire ----------
  const hire = async (): Promise<string> => {
    const date = rd.day && rd.day >= today ? rd.day : today;
    const free = await freeTimes(env, date);
    const rates = andList(w.s.rooms.filter((r) => r.hire_rate > 0).map((r) => `${money(r.hire_rate)} an hour for ${r.name}${r.about ? ` (${r.about})` : ""}`));
    const lines = free.map((r) => `${r.room.name}: ${r.free.length ? r.free.map((f) => f.label).join(", ") : "nothing free"}`).join("; ");
    await reply({ text: await t("hire", { rates: rates || "by the hour" }), routine: false, title: `${who} asked to hire the studio${rd.day ? ` on ${formatDate(date, { weekday: true, noYear: true })}` : ""}`, detail: `Free on ${formatDate(date, { weekday: true, noYear: true })}: ${lines}. They wrote: "${text.slice(0, 300)}"` });
    return "hire";
  };

  // ---------- The show ----------
  const show = async (): Promise<string> => {
    const next = (await listAll<Show>(env.DB, "show", { from: today, notStatus: ["cancelled", "done"], sort: "day" }))[0];
    if (!next) return handover(`${who} asked about a show`);
    const reh = (next.data.rehearsals ?? []).filter((r) => r.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    const fee = next.data.costume_fee ? ` The costume is ${money(next.data.costume_fee)} for each dance.` : "";
    const about = `${next.data.name} is on ${formatDate(next.data.date, { weekday: true, long: true })}${next.data.venue ? ` at ${next.data.venue}` : ""}: ${daysBetween(today, next.data.date)} days from today.${reh ? ` The next rehearsal is ${at({ date: reh.date, start: reh.start }, today, "en")}${reh.place ? `, ${reh.place}` : ""}.` : ""}${fee}`;
    await reply({ text: await t("show_info", { show: about }), routine: true, title: `${who} asked about ${next.data.name}`, detail: text });
    return "show";
  };

  const wear = async (): Promise<string> => {
    const site = await siteOf(env);
    const items = site.dance?.wear?.length ? site.dance.wear : ["Comfortable clothes to move in", "Bare feet or socks in the studio", "A water bottle and a small towel", "Hair tied back"];
    await reply({ text: await t("wear", { wear: `${items.map((i) => i.replace(/[.]$/, "")).join("; ")}.` }), routine: true, title: `${who} asked what to wear`, detail: text });
    return "wear";
  };

  // ---------- A reply to classes we offered ----------
  if (state?.offer?.length) {
    const idx = pickFrom(state.offer, rd) ?? state.pick ?? null;
    if (idx !== null && state.purpose === "makeup" && state.student_id && state.credit_id) {
      const o = state.offer[idx]!;
      const st = kids.find((k) => k.id === state.student_id);
      if (st) {
        await reply({ text: await t("makeup_booked", { whose: isMinor(st.data, today) ? `${firstName(st.data.name)}'s` : "your", batch: o.batch, day: dayWords(o.date, today, lang), time: timeIn(o.start, lang), instructor: o.instructor }), action: { type: "makeup_book", student_id: st.id, credit_id: state.credit_id, batch_id: o.batch_id, date: o.date }, routine: true, title: `Make-up for ${st.data.name}: ${o.batch} ${at(o, today, "en")}`, detail: text, entity: "student", entity_id: st.id });
        return "makeup";
      }
    }
    if (idx !== null && state.purpose === "trial") {
      const o = state.offer[idx]!;
      const forChild = state.for_child !== false;
      const plain = listNames(text.replace(/^\s*(?:option\s*)?\d\s*[.),:-]?\s*/i, ""));
      let parent: string | null = rd.names.parent ?? state.parent ?? null;
      let child: string | null = forChild ? (rd.names.child ?? state.child ?? null) : "";
      const loose = plain.filter((n) => n !== parent && n !== child);
      if (forChild) {
        if (!parent && !child && loose.length >= 2) [parent, child] = [loose[0]!, loose[1]!];
        else if (!child && loose.length) child = loose[0]!;
        else if (!parent && loose.length) parent = loose[0]!;
      } else if (!parent && loose.length) parent = loose[0]!;
      const parentName = parent ?? (conv.name || null);
      if (!parentName || (forChild && !child)) {
        const ask = forChild ? (lang === "hi" ? "आपका नाम और बच्चे का नाम क्या है?" : "What's your name, and your child's name?") : lang === "hi" ? "किस नाम से बुक करें?" : "What name should we book it under?";
        await reply({ text: await t("trial_names", { session: `${o.batch}, ${at(o, today, lang)}`, ask }), action: { type: "trial_offer", offer: state.offer, for_child: forChild, ages: state.ages ?? [], pick: idx, parent: parentName, child: child || null }, routine: true, title: `Free trial for ${who}: ${o.batch} ${at(o, today, "en")}, waiting for the names`, detail: text });
        return "trial_names";
      }
      const age = state.ages?.length === 1 ? state.ages[0]! : (rd.ages[0] ?? null);
      await reply({
        text: await t("trial_booked", { name: firstName(parentName), whose: forChild ? `${child}'s` : "your", batch: o.batch, day: dayWords(o.date, today, lang), time: timeIn(o.start, lang), instructor: o.instructor, address: business.address }),
        action: { type: "trial_book", batch_id: o.batch_id, date: o.date, name: parentName, child_name: forChild ? child : "", age },
        routine: true,
        title: `Book a free trial: ${forChild ? `${child} (${parentName})` : parentName}, ${o.batch} ${at(o, today, "en")}`,
        detail: text,
      });
      return "trial";
    }
  }

  switch (rd.intent) {
    case "absent":
      if (!kids.length) return rd.styles.length || rd.ages.length ? findClass() : handover();
      return absent();
    case "makeup":
      return makeup();
    case "fees":
      return fees();
    case "timings":
    case "holidays":
      return timings();
    case "sangeet":
      return sangeet();
    case "hire":
      return hire();
    case "show":
      return show();
    case "wear":
      return wear();
    case "find":
    case "trial":
      return findClass();
    case "thanks":
      return "noted";
    default:
      return handover();
  }
}

// ---------- What approved replies do ----------

export const danceActions: Record<string, ActionFn> = {
  /** The classes offered are kept with the chat, so "1" or "Monday" picks one. */
  trial_offer: async (env, conv, a) => {
    await setState(env.DB, conv.id, { purpose: "trial", offer: a.offer, for_child: a.for_child !== false, ages: a.ages ?? [], parent: a.parent ?? null, child: a.child ?? null, pick: typeof a.pick === "number" ? a.pick : null, at: new Date().toISOString() });
  },
  trial_book: async (env, conv, a, by) => {
    const r = await bookTrial(env, { name: String(a.name ?? conv.name ?? "").slice(0, 80) || "WhatsApp", phone: conv.phone, child_name: String(a.child_name ?? "").slice(0, 80), age: typeof a.age === "number" ? a.age : null, batch_id: String(a.batch_id), date: String(a.date), source: "whatsapp" }, by);
    if (!conv.entity_id) await linkConversation(env.DB, conv.id, "trial", r.trial.id, r.trial.data.name);
    await setState(env.DB, conv.id, null);
  },
  excuse: async (env, conv, a, by) => {
    const st = await mustGet<Student>(env.DB, String(a.student_id), "student");
    if (st.data.phone !== conv.phone) throw new HttpError(409, "This chat isn't from that student's contact number.");
    const r = await excuse(env, st, String(a.date), String(a.batch_id), String(a.note ?? ""), by);
    const offer = Array.isArray(a.offer) ? a.offer : [];
    await setState(env.DB, conv.id, r && offer.length ? { purpose: "makeup", offer, student_id: st.id, credit_id: r.attendance.id, at: new Date().toISOString() } : null);
  },
  makeup_offer: async (env, conv, a) => {
    await setState(env.DB, conv.id, { purpose: "makeup", offer: a.offer, student_id: a.student_id, credit_id: a.credit_id, at: new Date().toISOString() });
  },
  makeup_book: async (env, conv, a, by) => {
    const st = await mustGet<Student>(env.DB, String(a.student_id), "student");
    if (st.data.phone !== conv.phone) throw new HttpError(409, "This chat isn't from that student's contact number.");
    await bookMakeup(env, st, String(a.credit_id), String(a.batch_id), String(a.date), by);
    await setState(env.DB, conv.id, null);
  },
};

// ---------- Beside a chat in the inbox ----------

export const danceAbout = {
  student: async (env: Env, rec: Rec<Record<string, unknown>>) => {
    const today = todayOf(env);
    const st = rec as unknown as Rec<Student>;
    const family = await studentsByPhone(env, st.data.phone);
    const w = await worldOf(env, today, addDays(today, 14));
    const next = (k: Rec<Student>) => sessionsOf(w, today, addDays(today, 14)).find((x) => runs(x) && batchesOf(k.data).includes(x.batch_id) && upcoming(x, w.now));
    const open = await openInvoices(env, family.map((k) => k.id));
    return {
      family: family.map((k) => {
        const n = next(k);
        return { id: k.id, name: k.data.name, age: ageOf(k.data, today), batches: batchesOf(k.data).map((b) => w.batches.find((x) => x.id === b)?.data.name ?? "").filter(Boolean), next: n ? { batch: n.batch, date: n.date, start: n.start } : null, medical: k.data.medical };
      }),
      owes: open.reduce((t2, i) => t2 + Math.max(0, (i.amount ?? 0) - (i.data.paid ?? 0)), 0),
    };
  },
  trial: async (env: Env, rec: Rec<Record<string, unknown>>) => {
    const d = rec.data as { batch_id: string; date: string; time: string };
    const b = await getRec<Batch>(env.DB, d.batch_id, "batch");
    const s = (await worldOf(env, d.date, d.date)).s;
    return { trial: { batch: b?.data.name ?? "", date: d.date, time: d.time, room: b ? roomOf(s, b.data.room).name : "" } };
  },
};
