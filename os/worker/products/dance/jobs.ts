// Dance OS's scheduled work, run by the hourly cron at a fixed local hour:
// the month's fee invoices on the fee day, fee reminders after the due
// date, free trial reminders and follow-ups, holiday and class-change
// notices to the batch's families, birthday wishes (for students who said
// yes), rehearsal and choreography session reminders, and class packs
// running out. Messages go through the "fees" and "reminders" workflows
// (sent, kept as one batch to approve, or not made in shadow mode), and a
// small log means a re-run never sends the same message twice.

import type { Rec } from "../../../shared/schema.ts";
import { addDays, daysBetween, formatDate, formatTime } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { listAll, getRec, updateRec } from "../../db.ts";
import { todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { nowIso } from "../../http.ts";
import { brandOf, businessOf, firstName } from "../../settings.ts";
import { invoiceLink, type Inv } from "../../billing.ts";
import { queueItem, say } from "../../messaging.ts";
import { sendBatch, type Outgoing } from "../../queue.ts";
import type { JobDef } from "../../products.ts";
import { CHOREO_LABEL, feeRun, itemWords, leftOn } from "./ops.ts";
import { contactOf, danceSettings, holidayOn, plural, sentLog, sessionsOf, timeRange, whoseOf, worldOf, type Change, type Choreo, type Enrol, type Show, type ShowEntry, type Student, type Trial } from "./core.ts";

const P = "dance";
const langOf = (st: Student | null) => (st?.language === "hi" ? "hi" : "en");
const str = (v: Record<string, string | number | null | undefined>) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === null || x === undefined ? "" : String(x)])) as Record<string, string>;

async function message(env: Env, key: string, lang: "en" | "hi", to: { phone: string; name: string; link?: { entity: string; id: string } }, vars: Record<string, string | number | null | undefined>, after?: () => Promise<void>): Promise<Outgoing> {
  const v = str(vars);
  return { phone: to.phone, name: to.name, link: to.link, text: await say(env, P, key, lang, v), template: { key, lang, vars: v }, after };
}

// ---------- Fees ----------

/** On the fee day: this month's invoices for every active enrolment, sent to each family. */
export async function feeDayRun(env: Env): Promise<number> {
  const s = await danceSettings(env);
  const today = todayOf(env);
  if (Number(today.slice(8, 10)) !== s.fees.invoice_day) return 0;
  const r = await feeRun(env, today.slice(0, 7), { by: null, send: true });
  return r.created + r.issued;
}

/** Reminders on the days after the due date that Settings lists (by default the day after and a week after). */
export async function feeReminders(env: Env, only?: string[]): Promise<number> {
  const s = await danceSettings(env);
  const today = todayOf(env);
  const brand = await brandOf(env);
  const log = await sentLog(env);
  const invoices = (await listAll<Inv>(env.DB, "invoice", { status: ["issued", "part_paid"], sort: "day" })).filter((i) => i.data.party_entity === "student" && i.data.party_phone && leftOn(i) > 0 && (only ? only.includes(i.id) : true));
  const items: Outgoing[] = [];
  for (const inv of invoices) {
    const late = daysBetween(inv.data.due_date || inv.data.date, today);
    if (!only && !s.fees.reminders.includes(late)) continue;
    if (only && late < 0) continue;
    const key = `fee:${inv.id}:${only ? today : late}`;
    if (log.has(key)) continue;
    const st = await getRec<Student>(env.DB, inv.data.party_id, "student");
    const month = itemWords(inv.data.items?.[0]?.desc ?? "");
    items.push(await message(env, "fee_reminder", langOf(st?.data ?? null), { phone: inv.data.party_phone, name: inv.data.party_name, link: st ? { entity: "student", id: st.id } : undefined }, { name: firstName(inv.data.party_name), whose: st ? whoseOf(st.data, today) : "your", amount: money(leftOn(inv)), month, due: formatDate(inv.data.due_date, { noYear: true }), link: (await invoiceLink(env, inv.id)) ?? "", studio: brand.name }, async () => log.add(key)));
  }
  const n = await sendBatch(env, "fees", `Fee reminders to ${plural(items.length, "family", "families")}`, items);
  await log.save();
  return n;
}

// ---------- Free trials ----------

const whoseTrial = (t: Trial) => (t.child_name ? `${firstName(t.child_name)}'s` : "your");
const learnerOfTrial = (t: Trial) => (t.child_name ? firstName(t.child_name) : "you");

/** The evening before a free trial. */
export async function trialReminders(env: Env): Promise<number> {
  const tomorrow = addDays(todayOf(env), 1);
  const [brand, business] = await Promise.all([brandOf(env), businessOf(env)]);
  const trials = (await listAll<Trial>(env.DB, "trial", { from: tomorrow, to: tomorrow, status: ["booked"] })).filter((t) => !t.data.reminded_at);
  const items: Outgoing[] = [];
  for (const t of trials) {
    items.push(await message(env, "trial_reminder", "en", { phone: t.data.phone, name: t.data.name, link: { entity: "trial", id: t.id } }, { name: firstName(t.data.name), whose: whoseTrial(t.data), batch: t.data.batch_name, day: formatDate(tomorrow, { weekday: true, noYear: true }), time: formatTime(t.data.time || "00:00"), studio: brand.name, address: business.address }, async () => void (await updateRec(env.DB, "trial", t.id, { reminded_at: nowIso() }, { quiet: true }))));
  }
  return sendBatch(env, "reminders", `Free trial reminders for ${plural(items.length, "trial")} tomorrow`, items);
}

/** The day after a free trial: an invitation to join (or another day, when they didn't come). */
export async function trialFollowUps(env: Env): Promise<number> {
  const today = todayOf(env);
  const w = await worldOf(env, today, today);
  const brand = await brandOf(env);
  const trials = (await listAll<Trial>(env.DB, "trial", { from: addDays(today, -3), to: addDays(today, -1), status: ["attended", "no_show", "booked"] })).filter((t) => !t.data.followed_at);
  const items: Outgoing[] = [];
  let unmarked = 0;
  for (const t of trials) {
    if (t.data.status === "booked") {
      unmarked++;
      continue;
    }
    const batch = w.batches.find((b) => b.id === t.data.batch_id);
    const plan = batch ? w.plans.find((p) => p.id === batch.data.plan_id) : undefined;
    const fee = plan ? `${batch!.data.name} is ${money(plan.data.price)} a month${w.s.fees.registration ? `, with ${money(w.s.fees.registration)} registration once` : ""}.` : "";
    const key = t.data.status === "attended" ? "trial_follow_up" : "trial_missed";
    items.push(await message(env, key, "en", { phone: t.data.phone, name: t.data.name, link: { entity: "trial", id: t.id } }, { name: firstName(t.data.name), learner: learnerOfTrial(t.data), batch: t.data.batch_name, fee, studio: brand.name }, async () => void (await updateRec(env.DB, "trial", t.id, { followed_at: nowIso() }, { quiet: true }))));
  }
  if (unmarked) {
    const open = await env.DB.prepare("SELECT 1 FROM queue WHERE kind = 'follow_up' AND status = 'open' AND title LIKE 'Mark the free trials%'").first();
    if (!open) await queueItem(env.DB, { kind: "follow_up", title: `Mark the free trials from the last few days`, detail: `${plural(unmarked, "trial")} still ${unmarked === 1 ? "shows" : "show"} as booked. Mark who came in the roll call, so the follow-ups can go.` });
  }
  return (await sendBatch(env, "reminders", `Follow-ups after ${plural(items.length, "free trial")}`, items)) + (unmarked ? 1 : 0);
}

// ---------- Holidays and class changes ----------

/** The families of everyone expected at a batch's class on a date: its students, and make-ups booked into it. */
async function familiesOf(env: Env, batchId: string, date: string): Promise<Rec<Student>[]> {
  const w = await worldOf(env, date, date);
  const regular = (w.members.get(batchId) ?? []).filter((st) => !st.data.start_date || st.data.start_date <= date);
  const extra = w.makeups.filter((m) => m.data.batch_id === batchId && m.data.date === date).map((m) => m.data.student_id);
  const more = extra.length ? await listAll<Student>(env.DB, "student", { ids: extra }) : [];
  return [...regular, ...more].filter((st) => st.data.phone);
}

/** Tells the batch's families about a cancelled class (or a new time, room or instructor), once. */
export async function notifyChange(env: Env, changeId: string, by: string | null = null): Promise<number> {
  const ch = await getRec<Change>(env.DB, changeId, "class_change");
  if (!ch || ch.data.notified_at) return 0;
  const today = todayOf(env);
  const [s, brand] = await Promise.all([danceSettings(env), brandOf(env)]);
  const w = await worldOf(env, ch.data.date, ch.data.date);
  const batch = w.batches.find((b) => b.id === ch.data.batch_id);
  if (!batch) return 0;
  const slot = (batch.data.slots ?? []).find((x) => x.day === ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date(`${ch.data.date}T00:00:00Z`).getUTCDay()]);
  const items: Outgoing[] = [];
  for (const st of await familiesOf(env, batch.id, ch.data.date)) {
    const c = contactOf(st.data, today);
    const lang = langOf(st.data);
    const base = { name: c.first, batch: batch.data.name, day: formatDate(ch.data.date, { weekday: true, noYear: true }), time: slot ? formatTime(slot.start) : "", studio: brand.name };
    if (ch.data.kind === "cancelled") {
      const makeup = s.makeup.enabled ? `${c.minor ? `${c.learner} can` : "You can"} make it up in another class this month: reply here and we'll book it.` : "";
      items.push(await message(env, "class_cancelled", lang, { phone: st.data.phone, name: c.name, link: { entity: "student", id: st.id } }, { ...base, reason: ch.data.reason ? ` (${ch.data.reason.replace(/[.]$/, "")})` : "", makeup }));
    } else {
      const change = ch.data.kind === "cover" ? `${ch.data.cover_name || "another instructor"} will take the class${ch.data.reason ? ` (${ch.data.reason.replace(/[.]$/, "")})` : ""}` : [ch.data.start && ch.data.end ? `it's at ${timeRange(ch.data.start, ch.data.end)}` : "", ch.data.room ? `in ${s.rooms.find((r) => r.id === ch.data.room)?.name ?? ch.data.room}` : ""].filter(Boolean).join(", ");
      items.push(await message(env, "class_changed", lang, { phone: st.data.phone, name: c.name, link: { entity: "student", id: st.id } }, { ...base, change }));
    }
  }
  // Free trials booked into a cancelled class need a new day: that's for a person.
  const trials = w.trials.filter((t) => t.data.batch_id === batch.id && t.data.date === ch.data.date && t.data.status === "booked");
  if (ch.data.kind === "cancelled" && trials.length) await queueItem(env.DB, { kind: "follow_up", title: `Rebook ${plural(trials.length, "free trial")} from the cancelled ${batch.data.name} class`, detail: `${trials.map((t) => `${t.data.child_name || t.data.name} (${t.data.phone})`).join(", ")} ${trials.length === 1 ? "was" : "were"} booked for ${formatDate(ch.data.date, { weekday: true, noYear: true })}. Offer another day.`, entity: "class_change", entity_id: ch.id });
  const n = await sendBatch(env, "reminders", `${batch.data.name} on ${formatDate(ch.data.date, { weekday: true, noYear: true })}: ${ch.data.kind === "cancelled" ? "cancelled" : "a change"}, to ${plural(items.length, "family", "families")}`, items);
  await updateRec(env.DB, "class_change", ch.id, { notified_at: nowIso() }, { user: by, quiet: true });
  return n;
}

/** Tells the families of every class on a holiday that the studio is closed, once. */
export async function notifyHoliday(env: Env, date: string): Promise<number> {
  const s = await danceSettings(env);
  const h = holidayOn(s, date);
  if (!h) return 0;
  const log = await sentLog(env);
  const today = todayOf(env);
  const brand = await brandOf(env);
  const w = await worldOf(env, date, date);
  const items: Outgoing[] = [];
  for (const x of sessionsOf(w, date, date).filter((y) => y.status === "holiday")) {
    for (const st of await familiesOf(env, x.batch_id, date)) {
      const key = `holiday:${date}:${x.batch_id}:${st.id}`;
      if (log.has(key)) continue;
      const c = contactOf(st.data, today);
      const makeup = s.makeup.enabled ? `${c.minor ? `${c.learner} can` : "You can"} make it up in another class this month: reply here and we'll book it.` : "";
      items.push(await message(env, "holiday_notice", langOf(st.data), { phone: st.data.phone, name: c.name, link: { entity: "student", id: st.id } }, { name: c.first, studio: brand.name, day: formatDate(date, { weekday: true, noYear: true }), holiday: h.name, batch: x.batch, makeup }, async () => log.add(key)));
    }
  }
  const n = await sendBatch(env, "reminders", `Closed on ${formatDate(date, { weekday: true, noYear: true })} for ${h.name}: ${plural(items.length, "family", "families")} told`, items);
  await log.save();
  return n;
}

/** Each morning: class changes in the next two days, and holidays starting in the next two days, not yet told. */
export async function classNotices(env: Env): Promise<number> {
  const today = todayOf(env);
  const s = await danceSettings(env);
  let n = 0;
  for (const ch of await listAll<Change>(env.DB, "class_change", { from: today, to: addDays(today, 2) })) if (!ch.data.notified_at) n += await notifyChange(env, ch.id);
  for (const h of s.holidays) for (let d = h.date; d <= (h.end || h.date); d = addDays(d, 1)) if (d >= addDays(today, 1) && d <= addDays(today, 2)) n += await notifyHoliday(env, d);
  return n;
}

// ---------- Birthdays, rehearsals, choreography, packs ----------

export async function birthdays(env: Env): Promise<number> {
  const s = await danceSettings(env);
  if (!s.birthdays) return 0;
  const today = todayOf(env);
  const brand = await brandOf(env);
  const log = await sentLog(env);
  const students = (await listAll<Student>(env.DB, "student", { status: ["active", "trial"] })).filter((st) => st.data.birthday_wishes && st.data.dob && st.data.dob.slice(5) === today.slice(5) && st.data.phone);
  const items: Outgoing[] = [];
  for (const st of students) {
    const key = `birthday:${st.id}:${today.slice(0, 4)}`;
    if (log.has(key)) continue;
    const c = contactOf(st.data, today);
    items.push(await message(env, "birthday", langOf(st.data), { phone: st.data.phone, name: c.name, link: { entity: "student", id: st.id } }, { name: c.first, learner: c.minor ? c.learner : "you", studio: brand.name }, async () => log.add(key)));
  }
  const n = await sendBatch(env, "reminders", `Birthday wishes for ${plural(items.length, "student")}`, items);
  await log.save();
  return n;
}

/** The day before each rehearsal: the dancers in it (one message per family and rehearsal). */
export async function rehearsalReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const tomorrow = addDays(today, 1);
  const log = await sentLog(env);
  const shows = await listAll<Show>(env.DB, "show", { notStatus: ["cancelled", "done"] });
  const items: Outgoing[] = [];
  for (const show of shows) {
    for (const r of (show.data.rehearsals ?? []).filter((x) => x.date === tomorrow)) {
      const entries = await listAll<ShowEntry>(env.DB, "show_entry", { parent: show.id, status: ["in"] });
      const filter = r.items ? r.items.toLowerCase() : "";
      const chosen = entries.filter((e) => !filter || filter.split(/,|\band\b/).some((part) => part.trim() && e.data.item_name.toLowerCase().includes(part.trim())));
      const studentIds = [...new Set(chosen.map((e) => e.data.student_id))];
      const students = studentIds.length ? await listAll<Student>(env.DB, "student", { ids: studentIds }) : [];
      for (const st of students.filter((x) => x.data.phone && x.data.status !== "left")) {
        const key = `rehearsal:${show.id}:${r.id}:${st.id}`;
        if (log.has(key)) continue;
        const c = contactOf(st.data, today);
        const dances = chosen.filter((e) => e.data.student_id === st.id).map((e) => e.data.item_name);
        items.push(await message(env, "rehearsal", langOf(st.data), { phone: st.data.phone, name: c.name, link: { entity: "student", id: st.id } }, { name: c.first, learner: c.minor ? c.learner : "you", show: show.data.name, day: formatDate(tomorrow, { weekday: true, noYear: true }), time: timeRange(r.start, r.end), place: r.place || show.data.venue, items: dances.length ? ` (${dances.join(", ")})` : "" }, async () => log.add(key)));
      }
    }
  }
  const n = await sendBatch(env, "reminders", `Rehearsal reminders for tomorrow to ${plural(items.length, "family", "families")}`, items);
  await log.save();
  return n;
}

export async function choreoReminders(env: Env): Promise<number> {
  const tomorrow = addDays(todayOf(env), 1);
  const log = await sentLog(env);
  const bookings = await listAll<Choreo>(env.DB, "choreo", { status: ["confirmed"] });
  const business = await businessOf(env);
  const items: Outgoing[] = [];
  for (const b of bookings) {
    if (!b.data.phone) continue;
    for (const x of (b.data.schedule ?? []).filter((y) => y.date === tomorrow && !y.done)) {
      const key = `choreo:${b.id}:${x.id}`;
      if (log.has(key)) continue;
      const place = x.place || (b.data.location === "home" ? (b.data.address ? `at ${b.data.address}` : "at your home") : `at the studio, ${business.address}`);
      items.push(await message(env, "choreo_session", "en", { phone: b.data.phone, name: b.data.customer, link: { entity: "choreo", id: b.id } }, { name: firstName(b.data.customer), kind: (CHOREO_LABEL[b.data.kind] ?? "choreography").toLowerCase(), day: formatDate(tomorrow, { weekday: true, noYear: true }), time: x.start ? (x.end ? timeRange(x.start, x.end) : formatTime(x.start)) : "the agreed time", place, instructor: b.data.instructor_name || "your choreographer" }, async () => log.add(key)));
    }
  }
  const n = await sendBatch(env, "reminders", `Choreography session reminders for tomorrow`, items);
  await log.save();
  return n;
}

/** Packs with two classes or fewer left, or a week or less to run. */
export async function packReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const brand = await brandOf(env);
  const log = await sentLog(env);
  const packs = (await listAll<Enrol>(env.DB, "enrolment", { status: ["active"] })).filter((e) => e.data.classes_left !== null && ((e.data.classes_left ?? 0) <= 2 || (e.data.valid_until && e.data.valid_until >= today && daysBetween(today, e.data.valid_until) <= 7)));
  const items: Outgoing[] = [];
  for (const e of packs) {
    const st = await getRec<Student>(env.DB, e.data.student_id, "student");
    if (!st?.data.phone) continue;
    const key = `pack:${e.id}:${e.data.classes_left}:${e.data.valid_until}`;
    if (log.has(key)) continue;
    const c = contactOf(st.data, today);
    items.push(await message(env, "pack_expiring", langOf(st.data), { phone: st.data.phone, name: c.name, link: { entity: "student", id: st.id } }, { name: c.first, whose: whoseOf(st.data, today), left: plural(e.data.classes_left ?? 0, "class", "classes"), until: formatDate(e.data.valid_until, { noYear: true }), studio: brand.name }, async () => log.add(key)));
  }
  const n = await sendBatch(env, "reminders", `Class packs running out: ${plural(items.length, "student")}`, items);
  await log.save();
  return n;
}

export const danceJobs: JobDef[] = [
  { id: "fee_run", label: "This month's fee invoices, on the fee day", when: "Every day at 8 am; it bills on the fee day in Settings", due: (now) => now.hour === 8, run: feeDayRun },
  { id: "fee_reminders", label: "Fee reminders after the due date", when: "Every day at 10 am", due: (now) => now.hour === 10, run: (env) => feeReminders(env) },
  { id: "trial_follow_ups", label: "Follow-ups the day after a free trial", when: "Every day at 11 am", due: (now) => now.hour === 11, run: trialFollowUps },
  { id: "trial_reminders", label: "Free trial reminders the day before", when: "Every day at 6 pm", due: (now) => now.hour === 18, run: trialReminders },
  { id: "class_notices", label: "Holidays and class changes, to the families", when: "Every day at 9 am", due: (now) => now.hour === 9, run: classNotices },
  { id: "birthdays", label: "Birthday wishes, for students who said yes", when: "Every day at 9 am", due: (now) => now.hour === 9, run: birthdays },
  { id: "rehearsals", label: "Rehearsal reminders the day before", when: "Every day at 5 pm", due: (now) => now.hour === 17, run: rehearsalReminders },
  { id: "choreo_sessions", label: "Choreography session reminders the day before", when: "Every day at 5 pm", due: (now) => now.hour === 17, run: choreoReminders },
  { id: "packs", label: "Class packs running out", when: "Mondays at 10 am", due: (now) => now.weekday === 1 && now.hour === 10, run: packReminders },
];
