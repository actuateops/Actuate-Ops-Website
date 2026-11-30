// Dance OS's API at /api/dance/ (answering only on Dance OS installs):
// Today, the timetable and sessions, roll calls, absences and make-ups,
// students and enrolments, the fee run, free trials, instructors and their
// pay, shows, choreography, private lessons and studio hire, and reports.
// Generic reads and writes of the records stay at /api/r/<entity>, with
// the rules in ./hooks.ts.
//
// Instructors see their own batches: their sessions, roll calls and the
// students in them (with medical notes and practice notes), never money.

import { Hono } from "hono";
import type { Rec } from "../../../shared/schema.ts";
import { addDays, addMonths, daysBetween, formatDate, formatMonth, formatTime, lastDayOfMonth, weekStart } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { normalisePhone, optionLabel } from "../../../shared/schema.ts";
import { ATTENDANCE, CHOREO_KINDS, TRIAL_STATUSES } from "../../../shared/products/dance/entities.ts";
import { readDance } from "../../../shared/products/dance/read.ts";
import { createRec, getRec, listAll, mustGet, updateRec } from "../../db.ts";
import { can, me, need, nowOf, todayOf, type AppEnv, type Ctx } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, body, HttpError } from "../../http.ts";
import { brandOf, businessOf, firstName } from "../../settings.ts";
import { conversationFor, say, sendNow } from "../../messaging.ts";
import { dueOf, type Inv, type Pay } from "../../billing.ts";
import { basicToday } from "../../today.ts";
import { danceHooks } from "./hooks.ts";
import { notifyChange, notifyHoliday, feeReminders } from "./jobs.ts";
import {
  bookMakeup,
  bookTrial,
  cancelMakeup,
  choreoEstimate,
  closeEnrolment,
  createEnrolment,
  creditsOf,
  excuse,
  familyQuote,
  feePreview,
  feeRun,
  freeTimes,
  joinFromTrial,
  leftOn,
  makeupOptions,
  payoutsFor,
  rollCall,
  saveRoll,
  usableCredits,
  whyNoMakeup,
  CHOREO_LABEL,
} from "./ops.ts";
import {
  ageFits,
  ageOf,
  agesLabel,
  batchesOf,
  contactOf,
  danceSettings,
  finished,
  isMinor,
  levelLabel,
  otherInvoice,
  planLabel,
  roomOf,
  runs,
  sessionAt,
  sessionLabel,
  sessionsOf,
  shortLabel,
  studentInvoice,
  styleLabel,
  upcoming,
  whenLabel,
  worldOf,
  type Att,
  type Batch,
  type Choreo,
  type Enrol,
  type Exam,
  type Hire,
  type Instructor,
  type Lesson,
  type Note,
  type Session,
  type Show,
  type ShowEntry,
  type ShowItem,
  type Student,
  type Trial,
  type World,
} from "./core.ts";

export const danceApi = new Hono<AppEnv>();

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const dateQ = (v: string | undefined, fallback: string) => (v && DATE.test(v) ? v : fallback);
const monthQ = (v: string | undefined, fallback: string) => (v && MONTH.test(v) ? v : fallback);
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "");

/** Who's asking: everyone with the Students module sees every batch; an instructor, their own (their team member is linked to an instructor). */
function scopeOf(c: Ctx) {
  const u = me(c);
  return { u, all: can(c, "students"), mine: u.link_id ?? "" };
}
type Scope = ReturnType<typeof scopeOf>;
const teaches = (s: Scope, x: Pick<Session, "instructor_id" | "batch_instructor_id">) => s.all || (!!s.mine && (x.instructor_id === s.mine || x.batch_instructor_id === s.mine));
const batchIsMine = (s: Scope, b: Rec<Batch>) => s.all || (!!s.mine && b.data.instructor_id === s.mine);

/** A student the asker may see: anyone for the front desk; for an instructor, students in their batches. */
async function studentFor(c: Ctx, id: string, w?: World): Promise<Rec<Student>> {
  const s = scopeOf(c);
  if (!s.all) need(c, "attendance");
  const st = await getRec<Student>(c.env.DB, id, "student");
  if (!st) throw new HttpError(404, "That student doesn't exist, or it was deleted.");
  if (s.all) return st;
  const world = w ?? (await worldOf(c.env, todayOf(c.env), todayOf(c.env)));
  const mine = world.batches.filter((b) => batchIsMine(s, b)).map((b) => b.id);
  if (!batchesOf(st.data).some((b) => mine.includes(b))) throw new HttpError(404, "That student doesn't exist, or it was deleted.");
  return st;
}

/** How many students are marked for each class in a date range: "batch|date" → count. */
async function markedCounts(env: Env, from: string, to: string): Promise<Map<string, number>> {
  const rows = await env.DB.prepare("SELECT ref_id AS batch, day, COUNT(*) AS n FROM records WHERE entity = 'attendance' AND deleted_at IS NULL AND day >= ? AND day <= ? AND status != 'booked' AND COALESCE(json_extract(data, '$.makeup_for'), '') = '' GROUP BY ref_id, day")
    .bind(from, to)
    .all<{ batch: string; day: string; n: number }>();
  return new Map(rows.results.map((r) => [`${r.batch}|${r.day}`, r.n]));
}

const lite = (w: World, b: Rec<Batch>) => ({
  id: b.id,
  name: b.data.name,
  style: b.data.style,
  style_label: styleLabel(w.s, b.data.style),
  level: b.data.level,
  level_label: b.data.level ? levelLabel(w.s, b.data.level) : "",
  ages_label: agesLabel(b.data),
  age_min: b.data.age_min,
  age_max: b.data.age_max,
  when_label: whenLabel(b.data.slots ?? []),
  short_label: shortLabel(b.data.slots ?? []),
  slots: b.data.slots ?? [],
  instructor_id: b.data.instructor_id,
  instructor: b.data.instructor_name,
  room: b.data.room,
  room_name: roomOf(w.s, b.data.room).name,
  capacity: b.data.capacity,
  students: (w.members.get(b.id) ?? []).length,
  free: Math.max(0, b.data.capacity - (w.members.get(b.id) ?? []).length),
  plan_id: b.data.plan_id,
  plan_name: b.data.plan_name,
  status: b.data.status,
});

// ---------- Lookups: what forms and filters need ----------

danceApi.get("/lookups", async (c) => {
  me(c);
  const today = todayOf(c.env);
  const w = await worldOf(c.env, today, today);
  return c.json({
    styles: w.s.styles,
    levels: w.s.levels,
    rooms: w.s.rooms.map((r) => ({ id: r.id, name: r.name, about: r.about, capacity: r.capacity, ...(can(c, "private") ? { hire_rate: r.hire_rate } : {}) })),
    hours: w.s.hours,
    holidays: w.s.holidays,
    makeup: w.s.makeup,
    plans: can(c, "fees") ? w.plans : w.plans.map((p) => ({ id: p.id, title: p.title, data: { name: p.data.name, kind: p.data.kind } })),
    instructors: w.instructors.map((i) => ({ id: i.id, name: i.data.name, styles: i.data.styles, user_id: i.data.user_id, status: i.data.status })),
    batches: w.batches.map((b) => lite(w, b)),
    fees: can(c, "fees") ? { invoice_day: w.s.fees.invoice_day, due_day: w.s.fees.due_day, sibling_pct: w.s.fees.sibling_pct, registration: w.s.fees.registration, registration_note: w.s.fees.registration_note } : null,
    choreo: can(c, "private") ? w.s.choreo : null,
    private_rate: can(c, "private") ? w.s.private_rate : null,
  });
});

// ---------- Today ----------

danceApi.get("/today", async (c) => {
  need(c, "dashboard");
  const env = c.env;
  const scope = scopeOf(c);
  const now = nowOf(env);
  const today = now.date;
  const w = await worldOf(env, addDays(today, -1), addDays(today, 30));
  const marked = await markedCounts(env, today, today);
  const mineOnly = (x: Session) => teaches(scope, x);
  const todays = sessionsOf(w, today, today).filter(mineOnly);
  const sessions = todays.map((x) => ({ ...x, marked: marked.get(`${x.batch_id}|${x.date}`) ?? 0, state: !runs(x) ? x.status : finished(x, now) ? "done" : upcoming(x, now) ? "later" : "now", label: sessionLabel(x.date, x.start, today) }));
  const next = sessionsOf(w, today, addDays(today, 7)).filter((x) => runs(x) && upcoming(x, now) && mineOnly(x))[0] ?? null;
  const myBatchIds = new Set(w.batches.filter((b) => batchIsMine(scope, b)).map((b) => b.id));
  const trialRows = (t: Rec<Trial>) => ({ id: t.id, learner: t.data.child_name || t.data.name, age: t.data.age, booked_by: t.data.name, ...(can(c, "trials") ? { phone: t.data.phone } : {}), batch_id: t.data.batch_id, batch: t.data.batch_name, date: t.data.date, time: t.data.time, status: t.data.status, source: t.data.source });
  const trialsAll = (await listAll<Trial>(env.DB, "trial", { from: addDays(today, -1), to: addDays(today, 1), sort: "day" })).filter((t) => scope.all || myBatchIds.has(t.data.batch_id));
  const [absences, makeups, students] = await Promise.all([
    listAll<Att>(env.DB, "attendance", { from: today, to: today, status: ["excused"] }),
    listAll<Att>(env.DB, "attendance", { from: today, to: today, status: ["booked", "makeup"] }),
    Promise.resolve(w.students.filter((st) => ["active", "trial"].includes(st.data.status) && (scope.all || batchesOf(st.data).some((b) => myBatchIds.has(b))))),
  ]);
  const shows = (await listAll<Show>(env.DB, "show", { from: today, notStatus: ["cancelled", "done"], sort: "day" }))[0] ?? null;
  const rehearsal = shows ? (shows.data.rehearsals ?? []).filter((r) => r.date >= today).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`))[0] ?? null : null;
  const out: Record<string, unknown> = {
    today,
    now: now.at,
    scope: scope.all ? "all" : "mine",
    sessions,
    next,
    trials: { today: trialsAll.filter((t) => t.data.date === today).map(trialRows), tomorrow: trialsAll.filter((t) => t.data.date === addDays(today, 1)).map(trialRows), to_follow_up: can(c, "trials") ? trialsAll.filter((t) => t.data.date === addDays(today, -1) && ["attended", "no_show"].includes(t.data.status) && !t.data.followed_at).map(trialRows) : [] },
    absences: absences.filter((a) => scope.all || myBatchIds.has(a.data.batch_id)).map((a) => ({ id: a.id, student_id: a.data.student_id, student: a.data.student_name, batch_id: a.data.batch_id, batch: a.data.batch_name, note: a.data.note })),
    makeups: makeups.filter((a) => scope.all || myBatchIds.has(a.data.batch_id)).map((a) => ({ id: a.id, student_id: a.data.student_id, student: a.data.student_name, batch_id: a.data.batch_id, batch: a.data.batch_name, status: a.data.status })),
    birthdays: students.filter((st) => st.data.dob && st.data.dob.slice(5) === today.slice(5)).map((st) => ({ id: st.id, name: st.data.name, age: ageOf(st.data, today), wishes: st.data.birthday_wishes })),
    changes: w.changes.filter((x) => x.data.date >= today && x.data.date <= addDays(today, 7) && (scope.all || myBatchIds.has(x.data.batch_id) || x.data.cover_id === scope.mine)).map((x) => ({ id: x.id, batch_id: x.data.batch_id, batch: x.data.batch_name, date: x.data.date, kind: x.data.kind, reason: x.data.reason, cover: x.data.cover_name, notified: !!x.data.notified_at })),
    holidays: w.s.holidays.filter((h) => (h.end || h.date) >= today && h.date <= addDays(today, 30)),
    show: shows ? { id: shows.id, name: shows.data.name, date: shows.data.date, days_to_go: daysBetween(today, shows.data.date), venue: shows.data.venue, next_rehearsal: rehearsal } : null,
  };
  const basic = await basicToday(env);
  out.queue = basic.queue;
  out.unread = can(c, "messages") ? basic.unread : 0;
  if (can(c, "fees")) {
    const month = today.slice(0, 7);
    const [billed, open, pays, preview] = await Promise.all([
      listAll<Inv>(env.DB, "invoice", { from: `${month}-01`, to: lastDayOfMonth(month), notStatus: ["cancelled", "draft"] }),
      listAll<Inv>(env.DB, "invoice", { status: ["issued", "part_paid"] }),
      listAll<Pay>(env.DB, "payment", { from: `${month}-01`, to: today }),
      feePreview(env, month),
    ]);
    const fee = (i: Rec<Inv>) => i.data.party_entity === "student";
    const overdue = open.filter((i) => fee(i) && i.data.due_date < today && dueOf(i) > 0);
    out.fees = {
      month,
      billed: billed.filter(fee).reduce((t, i) => t + (i.amount ?? 0), 0),
      collected: pays.reduce((t, p) => t + p.data.amount, 0),
      outstanding: open.filter(fee).reduce((t, i) => t + dueOf(i), 0),
      overdue: { count: overdue.length, amount: overdue.reduce((t, i) => t + dueOf(i), 0) },
      run: { invoice_day: w.s.fees.invoice_day, due_day: w.s.fees.due_day, to_bill: preview.filter((l) => l.state === "new").length },
    };
    out.collected_today = basic.collected;
    const packs = (await listAll<Enrol>(env.DB, "enrolment", { status: ["active"] })).filter((e) => e.data.classes_left !== null && ((e.data.classes_left ?? 0) <= 2 || (e.data.valid_until && daysBetween(today, e.data.valid_until) <= 7)));
    out.packs = packs.map((e) => ({ id: e.id, student_id: e.data.student_id, student: e.data.student_name, plan: e.data.plan_name, left: e.data.classes_left, valid_until: e.data.valid_until }));
  }
  if (can(c, "private")) {
    const [lessons, hires, choreo] = await Promise.all([listAll<Lesson>(env.DB, "private_lesson", { from: today, to: today, status: ["booked", "done"] }), listAll<Hire>(env.DB, "hire", { from: today, to: today, status: ["booked", "done", "enquiry"] }), listAll<Choreo>(env.DB, "choreo", { status: ["confirmed"] })]);
    out.private = {
      lessons: lessons.map((l) => ({ id: l.id, name: l.data.name, instructor: l.data.instructor_name, start: l.data.start, end: l.data.end, room: roomOf(w.s, l.data.room).name, status: l.data.status })),
      hires: hires.map((h) => ({ id: h.id, name: h.data.name, purpose: h.data.purpose, start: h.data.start, end: h.data.end, room: roomOf(w.s, h.data.room).name, status: h.data.status })),
      choreo: choreo.flatMap((b) => (b.data.schedule ?? []).filter((x) => x.date === today || x.date === addDays(today, 1)).map((x) => ({ id: b.id, customer: b.data.customer, kind: b.data.kind, kind_label: CHOREO_LABEL[b.data.kind] ?? "", date: x.date, start: x.start, end: x.end, place: x.place, instructor: b.data.instructor_name }))),
    };
  }
  return c.json(out);
});

// ---------- The timetable ----------

danceApi.get("/timetable", async (c) => {
  need(c, "timetable");
  const today = todayOf(c.env);
  const from = dateQ(c.req.query("from"), weekStart(today));
  const days = Math.min(Math.max(Number(c.req.query("days")) || 7, 1), 42);
  const to = addDays(from, days - 1);
  const w = await worldOf(c.env, from, to);
  const scope = scopeOf(c);
  const marked = await markedCounts(c.env, from, to);
  const sessions = sessionsOf(w, from, to, { batch: c.req.query("batch") || undefined, instructor: c.req.query("instructor") || undefined }).map((x) => ({ ...x, mine: teaches(scope, x), marked: marked.get(`${x.batch_id}|${x.date}`) ?? 0 }));
  return c.json({ from, to, today, now: w.now.at, rooms: w.s.rooms.map((r) => ({ id: r.id, name: r.name })), holidays: w.s.holidays.filter((h) => (h.end || h.date) >= from && h.date <= to), batches: w.batches.filter((b) => b.data.status !== "closed").map((b) => lite(w, b)), sessions });
});

danceApi.get("/batches/:id", async (c) => {
  need(c, "timetable");
  const env = c.env;
  const today = todayOf(env);
  const w = await worldOf(env, addDays(today, -28), addDays(today, 21));
  const b = w.batches.find((x) => x.id === c.req.param("id"));
  if (!b) throw new HttpError(404, "That batch doesn't exist, or it was deleted.");
  const scope = scopeOf(c);
  const mine = batchIsMine(scope, b);
  const rows = await listAll<Att>(env.DB, "attendance", { ref: b.id, from: addDays(today, -28), to: today });
  const done = rows.filter((r) => !r.data.makeup_for && r.data.status !== "booked");
  const present = done.filter((r) => r.data.status === "present").length;
  const plan = b.data.plan_id ? w.plans.find((p) => p.id === b.data.plan_id) : null;
  return c.json({
    batch: b,
    summary: lite(w, b),
    plan: plan ? { id: plan.id, name: plan.data.name, label: planLabel(plan.data) } : null,
    students: mine || scope.all ? (w.members.get(b.id) ?? []).map((st) => ({ id: st.id, name: st.data.name, age: ageOf(st.data, today), minor: isMinor(st.data, today), status: st.data.status, start_date: st.data.start_date, medical: st.data.medical, ...(scope.all ? { phone: st.data.phone, contact: contactOf(st.data, today).name } : {}) })) : [],
    upcoming: sessionsOf(w, today, addDays(today, 21), { batch: b.id }).filter((x) => x.date > today || upcoming(x, w.now)).slice(0, 8),
    recent: sessionsOf(w, addDays(today, -28), today, { batch: b.id }).filter((x) => finished(x, w.now)).reverse().slice(0, 8),
    attendance: { from: addDays(today, -28), to: today, marked: done.length, present, rate: done.length ? Math.round((present / done.length) * 100) / 100 : null },
    trials: w.trials.filter((t) => t.data.batch_id === b.id && t.data.date >= today).map((t) => ({ id: t.id, learner: t.data.child_name || t.data.name, age: t.data.age, date: t.data.date, status: t.data.status })),
  });
});

/** Cancels one class (a class change), and by default tells the families now. */
danceApi.post("/batches/:id/cancel", async (c) => {
  const u = need(c, "timetable", "edit");
  const b = await body<{ date?: string; reason?: string; notify?: boolean }>(c.req.raw, 2000);
  const date = String(b.date ?? "");
  if (!DATE.test(date)) throw bad("Choose the date of the class.", "date");
  if (date < todayOf(c.env)) throw bad("That class has already happened.", "date");
  const change = await danceHooks.class_change!.create!(c.env, { batch_id: c.req.param("id"), batch_name: (await mustGet<Batch>(c.env.DB, c.req.param("id"), "batch")).data.name, date, kind: "cancelled", reason: str(b.reason) }, u);
  const notified = b.notify === false ? 0 : await notifyChange(c.env, change.id, u.id);
  return c.json({ change, notified });
});

danceApi.post("/class-changes/:id/notify", async (c) => {
  const u = need(c, "timetable", "edit");
  return c.json({ notified: await notifyChange(c.env, c.req.param("id"), u.id) });
});

danceApi.post("/holidays/notify", async (c) => {
  need(c, "timetable", "edit");
  const { date } = await body<{ date?: string }>(c.req.raw, 500);
  if (!DATE.test(String(date))) throw bad("Choose the holiday's date.", "date");
  const s = await danceSettings(c.env);
  if (!s.holidays.some((h) => h.date <= date! && date! <= (h.end || h.date))) throw bad("That date isn't a holiday in Settings.", "date");
  return c.json({ notified: await notifyHoliday(c.env, date!) });
});

// ---------- Roll calls ----------

danceApi.get("/sessions/:batch/:date", async (c) => {
  need(c, "attendance");
  const date = c.req.param("date");
  if (!DATE.test(date)) throw bad("That isn't a date.");
  const roll = await rollCall(c.env, c.req.param("batch"), date);
  const scope = scopeOf(c);
  if (!teaches(scope, roll.session)) throw new HttpError(403, "That's another instructor's class.");
  return c.json({ ...roll, mine: !!scope.mine && (roll.session.instructor_id === scope.mine || roll.session.batch_instructor_id === scope.mine) });
});

danceApi.put("/sessions/:batch/:date", async (c) => {
  const u = need(c, "attendance", "edit");
  const date = c.req.param("date");
  if (!DATE.test(date)) throw bad("That isn't a date.");
  const w = await worldOf(c.env, date, date);
  const x = sessionAt(w, c.req.param("batch"), date);
  if (!x) throw new HttpError(404, "That batch doesn't meet on that day.");
  if (!teaches(scopeOf(c), x)) throw new HttpError(403, "That's another instructor's class.");
  const b = await body<{ marks?: { student_id: string; status: string; note?: string }[]; makeups?: { id: string; status: string }[]; trials?: { id: string; status: string }[] }>(c.req.raw, 100_000);
  return c.json(await saveRoll(c.env, x.batch_id, date, b, u.id));
});

/** Classes in a range with how far each roll call got: the attendance page's list of rolls to take. */
danceApi.get("/attendance", async (c) => {
  need(c, "attendance");
  const today = todayOf(c.env);
  const from = dateQ(c.req.query("from"), addDays(today, -6));
  const to = dateQ(c.req.query("to"), today);
  if (daysBetween(from, to) > 62 || to < from) throw bad("Choose up to two months.");
  const w = await worldOf(c.env, from, to);
  const scope = scopeOf(c);
  const rows = await listAll<Att>(c.env.DB, "attendance", { from, to });
  const list = sessionsOf(w, from, to, { batch: c.req.query("batch") || undefined })
    .filter((x) => teaches(scope, x) && runs(x) && x.date <= today)
    .map((x) => {
      const mine = rows.filter((r) => r.data.batch_id === x.batch_id && r.data.date === x.date);
      const regular = mine.filter((r) => !r.data.makeup_for);
      return { ...x, done: finished(x, w.now), marked: regular.length, present: regular.filter((r) => r.data.status === "present").length + mine.filter((r) => r.data.status === "makeup").length, absent: regular.filter((r) => r.data.status === "absent").length, excused: regular.filter((r) => r.data.status === "excused").length, makeups: mine.filter((r) => r.data.makeup_for).length };
    });
  return c.json({ from, to, today, sessions: list.reverse(), to_take: list.filter((x) => x.done && x.marked < x.enrolled).length });
});

danceApi.post("/attendance/excuse", async (c) => {
  const u = need(c, "attendance", "edit");
  const b = await body<{ student_id?: string; date?: string; batch_id?: string; note?: string }>(c.req.raw, 2000);
  const date = String(b.date ?? todayOf(c.env));
  if (!DATE.test(date)) throw bad("Choose the date they'll miss.", "date");
  const st = await studentFor(c, String(b.student_id ?? ""));
  const r = await excuse(c.env, st, date, b.batch_id || null, str(b.note), u.id);
  if (!r) throw new HttpError(409, `${st.data.name} doesn't have a class on ${formatDate(date, { weekday: true, noYear: true })}.`, "date");
  const w = await worldOf(c.env, todayOf(c.env), addDays(date, 45));
  const fresh = (await getRec<Student>(c.env.DB, st.id, "student"))!;
  // why: null when it can be made up (perhaps once a place frees up), or why it can't, so the dialog never promises one.
  return c.json({ ...r, options: makeupOptions(w, fresh, r.attendance.data, 6), why: whyNoMakeup(w, fresh, r.attendance.data) });
});

// ---------- Students ----------

danceApi.get("/students", async (c) => {
  const scope = scopeOf(c);
  if (!scope.all) need(c, "attendance");
  const today = todayOf(c.env);
  const w = await worldOf(c.env, today, today);
  const q = (c.req.query("q") ?? "").trim().toLowerCase();
  const status = c.req.query("status");
  const batch = c.req.query("batch");
  const style = c.req.query("style");
  const mine = new Set(w.batches.filter((b) => batchIsMine(scope, b)).map((b) => b.id));
  const all = status === "left" ? await listAll<Student>(c.env.DB, "student", { status: ["left"], sort: "title" }) : w.students;
  const items = all
    .filter((st) => scope.all || batchesOf(st.data).some((b) => mine.has(b)))
    .filter((st) => !status || st.data.status === status)
    .filter((st) => !batch || batchesOf(st.data).includes(batch))
    .filter((st) => !style || batchesOf(st.data).some((id) => w.batches.find((b) => b.id === id)?.data.style === style))
    .filter((st) => !q || `${st.data.name} ${st.data.guardian_name} ${st.data.phone}`.toLowerCase().includes(q))
    .map((st) => {
      const c2 = contactOf(st.data, today);
      return {
        id: st.id,
        name: st.data.name,
        age: ageOf(st.data, today),
        minor: c2.minor,
        status: st.data.status,
        batches: batchesOf(st.data).map((id) => ({ id, name: w.batches.find((b) => b.id === id)?.data.name ?? "" })),
        styles: st.data.styles,
        medical: st.data.medical,
        ...(scope.all ? { contact: c2.name, phone: st.data.phone, start_date: st.data.start_date } : {}),
      };
    });
  return c.json({ items, total: items.length });
});

danceApi.get("/students/:id", async (c) => {
  const env = c.env;
  const today = todayOf(env);
  const w = await worldOf(env, addDays(today, -40), addDays(today, 40));
  const st = await studentFor(c, c.req.param("id"), w);
  const scope = scopeOf(c);
  const seesMoney = can(c, "fees") || can(c, "billing");
  const monthStart = `${today.slice(0, 7)}-01`;
  const [rows, enrols, invoices, entries, exams, notes, trials, family] = await Promise.all([
    listAll<Att>(env.DB, "attendance", { parent: st.id, from: addDays(today, -90), sort: "-day" }),
    seesMoney ? listAll<Enrol>(env.DB, "enrolment", { parent: st.id, sort: "-day" }) : Promise.resolve([]),
    seesMoney ? listAll<Inv>(env.DB, "invoice", { parent: st.id, sort: "-day" }) : Promise.resolve([]),
    listAll<ShowEntry>(env.DB, "show_entry", { ref: st.id }),
    listAll<Exam>(env.DB, "exam", { parent: st.id, sort: "-day" }),
    listAll<Note>(env.DB, "practice_note", { parent: st.id, sort: "-day" }),
    scope.all ? listAll<Trial>(env.DB, "trial", { match: { phone: st.data.phone }, sort: "-day" }) : Promise.resolve([]),
    scope.all ? listAll<Student>(env.DB, "student", { match: { phone: st.data.phone } }) : Promise.resolve([]),
  ]);
  const month = rows.filter((r) => r.data.date >= monthStart && r.data.status !== "booked");
  const marked = month.filter((r) => !r.data.makeup_for || r.data.status === "makeup");
  const credits = await usableCredits(env, rows, [st], w);
  const mineIds = batchesOf(st.data);
  const c2 = contactOf(st.data, today);
  return c.json({
    student: st,
    age: ageOf(st.data, today),
    minor: c2.minor,
    contact: { name: c2.name, phone: st.data.phone, relation: st.data.guardian_relation },
    batches: mineIds.map((id) => w.batches.find((b) => b.id === id)).filter((b): b is Rec<Batch> => !!b).map((b) => lite(w, b)),
    upcoming: sessionsOf(w, today, addDays(today, 14)).filter((x) => mineIds.includes(x.batch_id) && (x.date > today || upcoming(x, w.now))).slice(0, 6).map((x) => ({ ...x, mark: rows.find((r) => r.data.batch_id === x.batch_id && r.data.date === x.date)?.data.status ?? null })),
    attendance: {
      month: today.slice(0, 7),
      present: marked.filter((r) => r.data.status === "present").length,
      absent: marked.filter((r) => r.data.status === "absent").length,
      excused: marked.filter((r) => r.data.status === "excused").length,
      makeups: marked.filter((r) => r.data.status === "makeup").length,
      rate: marked.length ? Math.round((marked.filter((r) => r.data.status === "present" || r.data.status === "makeup").length / marked.length) * 100) / 100 : null,
      recent: rows.slice(0, 20).map((r) => ({ id: r.id, date: r.data.date, batch: r.data.batch_name, status: r.data.status, status_label: optionLabel(ATTENDANCE, r.data.status), note: r.data.note })),
    },
    credits: credits.map((cr) => ({ id: cr.id, missed: cr.data.date, batch: cr.data.batch_name, until: cr.data.credit_until, options: makeupOptions(w, st, cr.data, 4) })),
    makeups: rows.filter((r) => r.data.makeup_for && r.data.date >= today).map((r) => ({ id: r.id, date: r.data.date, batch: r.data.batch_name, status: r.data.status })),
    enrolments: enrols,
    invoices: invoices.map((i) => ({ id: i.id, number: i.data.number, date: i.data.date, due_date: i.data.due_date, label: i.data.items?.[0]?.desc ?? "", total: i.amount ?? 0, paid: i.data.paid ?? 0, due: leftOn(i), status: i.data.status })),
    balance: seesMoney ? invoices.reduce((t, i) => t + leftOn(i), 0) : null,
    shows: await Promise.all(
      entries.map(async (e) => {
        const show = await getRec<Show>(env.DB, e.data.show_id, "show");
        return { id: e.id, show_id: e.data.show_id, show: show?.data.name ?? "", date: show?.data.date ?? "", item: e.data.item_name, status: e.data.status, ...(seesMoney ? { costume_fee: e.data.costume_fee, billed: !!e.data.invoice_id } : {}) };
      }),
    ),
    exams,
    notes,
    trials,
    family: family.filter((x) => x.id !== st.id).map((x) => ({ id: x.id, name: x.data.name, status: x.data.status })),
  });
});

/** A practice note for a student (instructors write these; families see the shared ones on their page). */
danceApi.post("/students/:id/notes", async (c) => {
  const u = need(c, "attendance", "edit");
  const st = await studentFor(c, c.req.param("id"));
  const b = await body<{ text?: string; batch_id?: string; shared?: boolean; date?: string }>(c.req.raw, 6000);
  const text = str(b.text, 2000);
  if (!text) throw bad("Write the note first.", "text");
  const batch = b.batch_id ? await mustGet<Batch>(c.env.DB, b.batch_id, "batch") : null;
  if (batch && !batchesOf(st.data).includes(batch.id)) throw bad("That student isn't in that batch.", "batch_id");
  return c.json(await createRec<Note>(c.env.DB, "practice_note", { student_id: st.id, student_name: st.data.name, batch_id: batch?.id ?? "", batch_name: batch?.data.name ?? "", date: b.date && DATE.test(b.date) ? b.date : todayOf(c.env), text, shared: b.shared !== false, author: u.id }, { user: u.id }), 201);
});

danceApi.get("/students/:id/makeups", async (c) => {
  need(c, "attendance");
  const st = await studentFor(c, c.req.param("id"));
  const today = todayOf(c.env);
  const w = await worldOf(c.env, today, addDays(today, 62));
  const credits = await creditsOf(c.env, st, w);
  return c.json({ credits: credits.map((cr) => ({ id: cr.id, missed: cr.data.date, batch: cr.data.batch_name, until: cr.data.credit_until, options: makeupOptions(w, st, cr.data, 8) })) });
});

danceApi.post("/makeups", async (c) => {
  const u = need(c, "attendance", "edit");
  const b = await body<{ student_id?: string; credit_id?: string; batch_id?: string; date?: string }>(c.req.raw, 2000);
  const st = await studentFor(c, String(b.student_id ?? ""));
  if (!DATE.test(String(b.date))) throw bad("Choose the make-up class.", "date");
  return c.json(await bookMakeup(c.env, st, String(b.credit_id ?? ""), String(b.batch_id ?? ""), String(b.date), u.id), 201);
});

danceApi.delete("/makeups/:id", async (c) => {
  const u = need(c, "attendance", "edit");
  await cancelMakeup(c.env, c.req.param("id"), u.id);
  return c.json({ ok: true });
});

// ---------- Enrolments and fees ----------

danceApi.post("/enrolments", async (c) => {
  const u = need(c, "fees", "edit");
  const b = await body<{ student_id?: string; plan_id?: string; batches?: string[]; start?: string; sibling?: boolean; discount_pct?: number; price?: number; bill?: boolean; registration?: boolean; notes?: string }>(c.req.raw, 8000);
  const r = await createEnrolment(c.env, { student_id: String(b.student_id ?? ""), plan_id: String(b.plan_id ?? ""), batches: Array.isArray(b.batches) ? b.batches : [], start: b.start, sibling: typeof b.sibling === "boolean" ? b.sibling : undefined, discount_pct: typeof b.discount_pct === "number" ? b.discount_pct : null, price: Number.isInteger(b.price) ? b.price : null, bill: b.bill !== false, registration: b.registration !== false, notes: str(b.notes) }, u.id);
  return c.json(r, 201);
});

danceApi.post("/enrolments/:id/end", async (c) => {
  const u = need(c, "fees", "edit");
  const { status } = await body<{ status?: string }>(c.req.raw, 500);
  return c.json(await closeEnrolment(c.env, c.req.param("id"), status === "paused" ? "paused" : "ended", u.id));
});

danceApi.get("/fees", async (c) => {
  need(c, "fees");
  const env = c.env;
  const today = todayOf(env);
  const month = monthQ(c.req.query("month"), today.slice(0, 7));
  const s = await danceSettings(env);
  const [preview, invoices, open, pays] = await Promise.all([
    feePreview(env, month),
    listAll<Inv>(env.DB, "invoice", { from: `${month}-01`, to: lastDayOfMonth(month), sort: "day" }),
    listAll<Inv>(env.DB, "invoice", { status: ["issued", "part_paid"], sort: "day" }),
    listAll<Pay>(env.DB, "payment", { from: `${month}-01`, to: lastDayOfMonth(month) }),
  ]);
  const fees = invoices.filter((i) => i.data.party_entity === "student" && i.data.status !== "cancelled");
  const overdue = open.filter((i) => i.data.party_entity === "student" && i.data.due_date < today && dueOf(i) > 0);
  const row = (i: Rec<Inv>) => ({ id: i.id, number: i.data.number, student_id: i.data.party_id, billed_to: i.data.party_name, phone: i.data.party_phone, label: i.data.items?.[0]?.desc ?? "", date: i.data.date, due_date: i.data.due_date, total: i.amount ?? 0, paid: i.data.paid ?? 0, due: dueOf(i), status: i.data.status, days_late: i.data.due_date < today ? daysBetween(i.data.due_date, today) : 0 });
  return c.json({
    month,
    month_label: formatMonth(month),
    invoice_day: s.fees.invoice_day,
    due_day: s.fees.due_day,
    reminders: s.fees.reminders,
    preview,
    to_bill: preview.filter((l) => l.state === "new").length,
    totals: { billed: fees.filter((i) => i.data.status !== "draft").reduce((t, i) => t + (i.amount ?? 0), 0), drafts: fees.filter((i) => i.data.status === "draft").length, collected: pays.reduce((t, p) => t + p.data.amount, 0), outstanding: fees.reduce((t, i) => t + dueOf(i), 0), overdue: overdue.reduce((t, i) => t + dueOf(i), 0) },
    invoices: fees.map(row),
    overdue: overdue.map(row),
  });
});

danceApi.post("/fees/run", async (c) => {
  const u = need(c, "fees", "edit");
  const b = await body<{ month?: string; send?: boolean }>(c.req.raw, 1000);
  const today = todayOf(c.env);
  const month = monthQ(b.month, today.slice(0, 7));
  if (month > addMonths(`${today.slice(0, 7)}-01`, 1).slice(0, 7)) throw bad("Bill this month or next month only.", "month");
  if (month < addMonths(`${today.slice(0, 7)}-01`, -2).slice(0, 7)) throw bad("That month is too far back to bill now.", "month");
  const r = await feeRun(c.env, month, { by: u.id, send: b.send !== false });
  return c.json({ month: r.month, created: r.created, issued: r.issued, skipped: r.skipped, total: r.total, sent: r.sent, invoices: r.invoices.map((i) => ({ id: i.id, number: i.data.number, billed_to: i.data.party_name, total: i.amount ?? 0, status: i.data.status })) });
});

danceApi.post("/fees/remind", async (c) => {
  need(c, "fees", "edit");
  const b = await body<{ invoice_ids?: string[] }>(c.req.raw, 20_000);
  const ids = Array.isArray(b.invoice_ids) ? b.invoice_ids.filter((x) => typeof x === "string").slice(0, 300) : [];
  if (!ids.length) throw bad("Choose the invoices to remind about.", "invoice_ids");
  return c.json({ sent: await feeReminders(c.env, ids) });
});

/** A family's monthly fees: children's ages (and styles), with the sibling discount. */
danceApi.post("/fees/quote", async (c) => {
  need(c, "fees");
  const b = await body<{ kids?: { age?: number; style?: string }[] }>(c.req.raw, 4000);
  const kids = (Array.isArray(b.kids) ? b.kids : []).slice(0, 6).map((k) => ({ age: Number.isInteger(k.age) && k.age! >= 2 && k.age! <= 90 ? k.age! : null, style: typeof k.style === "string" && k.style ? k.style : null }));
  if (!kids.length) throw bad("Add at least one dancer.", "kids");
  const today = todayOf(c.env);
  return c.json(familyQuote(await worldOf(c.env, today, today), kids));
});

// ---------- Free trials ----------

danceApi.get("/trials", async (c) => {
  need(c, "trials");
  const today = todayOf(c.env);
  const from = dateQ(c.req.query("from"), addDays(today, -14));
  const to = dateQ(c.req.query("to"), addDays(today, 14));
  const status = c.req.query("status");
  const items = await listAll<Trial>(c.env.DB, "trial", { from, to, status: status ? status.split(",") : undefined, sort: "day" });
  const recent = await listAll<Trial>(c.env.DB, "trial", { from: addDays(today, -90), to: today });
  const past = recent.filter((t) => t.data.date < today || t.data.status !== "booked");
  const came = past.filter((t) => ["attended", "joined", "not_joined"].includes(t.data.status)).length;
  const joined = past.filter((t) => t.data.status === "joined").length;
  const bySource: Record<string, { source: string; booked: number; joined: number }> = {};
  for (const t of recent) {
    const r = (bySource[t.data.source] ??= { source: t.data.source, booked: 0, joined: 0 });
    r.booked++;
    if (t.data.status === "joined") r.joined++;
  }
  return c.json({
    from,
    to,
    items: items.map((t) => ({ ...t, learner: t.data.child_name || t.data.name, status_label: optionLabel(TRIAL_STATUSES, t.data.status) })),
    // held: of those booked, the ones whose class has been (or that were marked); the rest are still to come today.
    stats: { days: 90, booked: recent.length, held: past.length, came, no_show: past.filter((t) => t.data.status === "no_show").length, joined, show_rate: past.length ? Math.round((came / past.length) * 100) / 100 : null, conversion: came ? Math.round((joined / came) * 100) / 100 : null, by_source: Object.values(bySource).sort((a, b) => b.booked - a.booked) },
  });
});

/** Batches that fit someone (age, style, days, after a time), each with its next classes with a free place. */
danceApi.get("/trials/options", async (c) => {
  need(c, "trials");
  const today = todayOf(c.env);
  const w = await worldOf(c.env, today, addDays(today, 21));
  const age = Number(c.req.query("age")) || null;
  const style = c.req.query("style") || null;
  const days = c.req.query("days");
  const after = c.req.query("after") ?? "";
  const fits = w.batches.filter((b) => b.data.status === "open" && (!style || b.data.style === style) && ageFits(b.data, age) && (!days || (b.data.slots ?? []).some((x) => (days === "weekends" ? ["sat", "sun"] : ["mon", "tue", "wed", "thu", "fri"]).includes(x.day))) && (!after || (b.data.slots ?? []).some((x) => x.start >= after)));
  return c.json({ items: fits.map((b) => ({ batch: lite(w, b), sessions: sessionsOf(w, today, addDays(today, 21), { batch: b.id }).filter((x) => runs(x) && upcoming(x, w.now) && x.free > 0).slice(0, 4) })) });
});

danceApi.post("/trials", async (c) => {
  const u = need(c, "trials", "edit");
  const b = await body<{ name?: string; phone?: string; child_name?: string; age?: number; batch_id?: string; date?: string; source?: string; notes?: string; send?: boolean }>(c.req.raw, 4000);
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter their mobile number.", "phone");
  const name = str(b.name, 80);
  if (name.length < 2) throw bad("Enter the name of the person booking.", "name");
  const r = await bookTrial(c.env, { name, phone, child_name: str(b.child_name, 80), age: Number.isInteger(b.age) ? b.age! : null, batch_id: String(b.batch_id ?? ""), date: String(b.date ?? ""), source: str(b.source, 20) || "walk_in", notes: str(b.notes, 500) }, u.id);
  let sent = false;
  if (b.send !== false && !r.again) sent = await confirmTrial(c.env, r.trial, r.session, u.id);
  return c.json({ trial: r.trial, session: r.session, sent }, 201);
});

/** The free trial's confirmation on WhatsApp (a template: it may start the conversation). */
export async function confirmTrial(env: Env, t: Rec<Trial>, x: Session, by: string | null): Promise<boolean> {
  const [brand, business] = await Promise.all([brandOf(env), businessOf(env)]);
  const vars = { name: firstName(t.data.name), whose: t.data.child_name ? `${firstName(t.data.child_name)}'s` : "your", batch: x.batch, day: formatDate(x.date, { weekday: true, noYear: true }), time: formatTime(x.start), instructor: x.instructor, studio: brand.name, address: business.address };
  const conv = await conversationFor(env.DB, t.data.phone, t.data.name, { entity: "trial", id: t.id });
  const m = await sendNow(env, conv, await say(env, "dance", "trial_booked", "en", vars), { by, meta: { trial_id: t.id }, template: { key: "trial_booked", lang: "en", vars } });
  return m.status !== "failed";
}

danceApi.post("/trials/:id/join", async (c) => {
  const u = need(c, "trials", "edit");
  need(c, "fees", "edit");
  const b = await body<{ plan_id?: string; batches?: string[]; dob?: string; age?: number; start?: string; sibling?: boolean; bill?: boolean; relation?: string }>(c.req.raw, 4000);
  if (!b.plan_id) throw bad("Choose the fee plan.", "plan_id");
  return c.json(await joinFromTrial(c.env, c.req.param("id"), { plan_id: b.plan_id, batches: Array.isArray(b.batches) ? b.batches : undefined, dob: b.dob && DATE.test(b.dob) ? b.dob : undefined, age: Number.isInteger(b.age) ? b.age : undefined, start: b.start, sibling: b.sibling, bill: b.bill !== false, relation: b.relation }, u.id), 201);
});

// ---------- Instructors and their pay ----------

danceApi.get("/instructors", async (c) => {
  need(c, "instructors");
  const today = todayOf(c.env);
  const month = today.slice(0, 7);
  const w = await worldOf(c.env, `${month}-01`, lastDayOfMonth(month));
  const taught = sessionsOf(w, `${month}-01`, today).filter((x) => runs(x) && finished(x, w.now));
  const pay = can(c, "payouts");
  return c.json({
    items: w.instructors.map((i) => ({
      ...i,
      // Without Instructor pay, who teaches what, not what they're paid.
      data: pay ? i.data : { name: i.data.name, user_id: i.data.user_id, phone: i.data.phone, styles: i.data.styles, bio: i.data.bio, on_site: i.data.on_site, status: i.data.status },
      batches: w.batches.filter((b) => b.data.instructor_id === i.id && b.data.status !== "closed").map((b) => lite(w, b)),
      classes_this_month: taught.filter((x) => x.instructor_id === i.id).length,
      students: new Set(w.batches.filter((b) => b.data.instructor_id === i.id).flatMap((b) => (w.members.get(b.id) ?? []).map((st) => st.id))).size,
    })),
  });
});

danceApi.get("/payouts", async (c) => {
  need(c, "payouts");
  const today = todayOf(c.env);
  const month = monthQ(c.req.query("month"), today.slice(0, 7));
  const s = await danceSettings(c.env);
  const rows = await payoutsFor(c.env, month);
  return c.json({ month, month_label: formatMonth(month), basis: s.payouts, rows, total: rows.reduce((t, r) => t + r.amount, 0), paid: rows.filter((r) => r.recorded?.status === "paid").reduce((t, r) => t + (r.recorded?.amount ?? 0), 0) });
});

/** Records an instructor's pay for a month as paid (the amount worked out, unless another is given). */
danceApi.post("/payouts/:instructor/:month/pay", async (c) => {
  const u = need(c, "payouts", "edit");
  const month = c.req.param("month");
  if (!MONTH.test(month)) throw bad("That isn't a month.");
  const b = await body<{ amount?: number; mode?: string; reference?: string; paid_on?: string }>(c.req.raw, 2000);
  const row = (await payoutsFor(c.env, month)).find((r) => r.instructor_id === c.req.param("instructor"));
  if (!row) throw new HttpError(404, "That instructor doesn't exist, or it was deleted.");
  const amount = Number.isInteger(b.amount) && b.amount! >= 0 ? b.amount! : row.amount;
  const data = { instructor_id: row.instructor_id, instructor_name: row.instructor, month, classes: row.classes, basis: row.basis_label.slice(0, 120), amount, breakdown: { sessions: row.sessions.length, extras: row.extras, fees: row.fees }, paid_on: b.paid_on && DATE.test(b.paid_on) ? b.paid_on : todayOf(c.env), mode: ["upi", "cash", "card", "bank", "cheque"].includes(String(b.mode)) ? b.mode : "bank", reference: str(b.reference, 60), status: "paid" };
  const rec = row.recorded ? await updateRec(c.env.DB, "payout", row.recorded.id, data, { user: u.id }) : await createRec(c.env.DB, "payout", data, { user: u.id });
  return c.json(rec, row.recorded ? 200 : 201);
});

// ---------- Shows ----------

danceApi.get("/shows", async (c) => {
  need(c, "shows");
  const today = todayOf(c.env);
  const shows = await listAll<Show>(c.env.DB, "show", { sort: "day" });
  const entries = await listAll<ShowEntry>(c.env.DB, "show_entry", { status: ["in"] });
  const items = await listAll<ShowItem>(c.env.DB, "show_item");
  return c.json({ items: shows.map((s) => ({ ...s, days_to_go: daysBetween(today, s.data.date), dances: items.filter((i) => i.data.show_id === s.id).length, dancers: new Set(entries.filter((e) => e.data.show_id === s.id).map((e) => e.data.student_id)).size, next_rehearsal: (s.data.rehearsals ?? []).filter((r) => r.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null })) });
});

danceApi.get("/shows/:id", async (c) => {
  need(c, "shows");
  const show = await mustGet<Show>(c.env.DB, c.req.param("id"), "show");
  const [items, entries] = await Promise.all([listAll<ShowItem>(c.env.DB, "show_item", { parent: show.id }), listAll<ShowEntry>(c.env.DB, "show_entry", { parent: show.id })]);
  const fees = can(c, "fees");
  const invoices = fees && entries.some((e) => e.data.invoice_id) ? await listAll<Inv>(c.env.DB, "invoice", { ids: [...new Set(entries.map((e) => e.data.invoice_id).filter(Boolean))] }) : [];
  const today = todayOf(c.env);
  return c.json({
    show,
    days_to_go: daysBetween(today, show.data.date),
    items: items.sort((a, b) => (a.data.order ?? 99) - (b.data.order ?? 99)).map((i) => ({ ...i, dancers: entries.filter((e) => e.data.item_id === i.id && e.data.status === "in").map((e) => ({ id: e.id, student_id: e.data.student_id, name: e.data.student_name, ...(fees ? { costume_fee: e.data.costume_fee, billed: !!e.data.invoice_id, paid: invoices.find((x) => x.id === e.data.invoice_id)?.data.status === "paid" } : {}) })) })),
    rehearsals: (show.data.rehearsals ?? []).slice().sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)),
    costumes: fees ? { total: entries.filter((e) => e.data.status === "in").reduce((t, e) => t + (e.data.costume_fee ?? 0), 0), billed: entries.filter((e) => e.data.invoice_id).reduce((t, e) => t + (e.data.costume_fee ?? 0), 0), paid: invoices.reduce((t, i) => t + (i.data.paid ?? 0), 0), to_bill: entries.filter((e) => e.data.status === "in" && !e.data.invoice_id && (e.data.costume_fee ?? 0) > 0).length } : null,
  });
});

danceApi.post("/shows/:id/dancers", async (c) => {
  const u = need(c, "shows", "edit");
  const show = await mustGet<Show>(c.env.DB, c.req.param("id"), "show");
  const b = await body<{ item_id?: string; student_ids?: string[] }>(c.req.raw, 20_000);
  const item = await mustGet<ShowItem>(c.env.DB, String(b.item_id ?? ""), "show_item");
  if (item.data.show_id !== show.id) throw bad("That dance is in another show.", "item_id");
  const ids = Array.isArray(b.student_ids) ? [...new Set(b.student_ids.filter((x) => typeof x === "string"))].slice(0, 200) : [];
  if (!ids.length) throw bad("Choose the dancers.", "student_ids");
  let added = 0;
  for (const id of ids) {
    const before = (await listAll(c.env.DB, "show_entry", { parent: show.id, match: { item_id: item.id, student_id: id } })).length;
    await danceHooks.show_entry!.create!(c.env, { show_id: show.id, item_id: item.id, item_name: item.data.name, student_id: id, student_name: (await mustGet<Student>(c.env.DB, id, "student")).data.name, status: "in" }, u);
    if (!before) added++;
  }
  return c.json({ added });
});

/** Costume fees: one invoice per dancer for every dance not billed yet. */
danceApi.post("/shows/:id/bill", async (c) => {
  const u = need(c, "shows", "edit");
  need(c, "fees", "edit");
  const show = await mustGet<Show>(c.env.DB, c.req.param("id"), "show");
  const entries = (await listAll<ShowEntry>(c.env.DB, "show_entry", { parent: show.id, status: ["in"] })).filter((e) => !e.data.invoice_id && (e.data.costume_fee ?? 0) > 0);
  const today = todayOf(c.env);
  const byStudent = new Map<string, Rec<ShowEntry>[]>();
  for (const e of entries) byStudent.set(e.data.student_id, [...(byStudent.get(e.data.student_id) ?? []), e]);
  const out: { id: string; billed_to: string; total: number }[] = [];
  for (const [sid, list] of byStudent) {
    const st = await getRec<Student>(c.env.DB, sid, "student");
    if (!st) continue;
    const forWho = isMinor(st.data, today) ? ` (${firstName(st.data.name)})` : "";
    const inv = await studentInvoice(c.env, st, { items: list.map((e) => ({ desc: `Costume for ${e.data.item_name}, ${show.data.name}${forWho}`, rate: e.data.costume_fee ?? 0 })), date: today, due: addDays(today, 14), notes: `${show.data.name} on ${formatDate(show.data.date, { weekday: true })}${show.data.venue ? ` at ${show.data.venue}` : ""}.`, link_id: show.id, by: u.id });
    for (const e of list) await updateRec(c.env.DB, "show_entry", e.id, { invoice_id: inv.id }, { user: u.id, quiet: true });
    out.push({ id: inv.id, billed_to: inv.data.party_name, total: inv.amount ?? 0 });
  }
  return c.json({ created: out.length, total: out.reduce((t, i) => t + i.total, 0), invoices: out });
});

// ---------- Choreography, private lessons and studio hire ----------

danceApi.get("/choreo", async (c) => {
  need(c, "private");
  const today = todayOf(c.env);
  const [bookings, lessons, hires] = await Promise.all([listAll<Choreo>(c.env.DB, "choreo", { sort: "day" }), listAll<Lesson>(c.env.DB, "private_lesson", { from: addDays(today, -30), sort: "day" }), listAll<Hire>(c.env.DB, "hire", { from: addDays(today, -30), sort: "day" })]);
  const s = await danceSettings(c.env);
  return c.json({
    bookings: bookings.map((b) => ({ ...b, kind_label: optionLabel(CHOREO_KINDS, b.data.kind), sessions_done: (b.data.schedule ?? []).filter((x) => x.done || x.date < today).length, next_session: (b.data.schedule ?? []).filter((x) => x.date >= today && !x.done).sort((x, y) => x.date.localeCompare(y.date))[0] ?? null })),
    pipeline: Object.fromEntries(["enquiry", "quoted", "confirmed", "done", "lost"].map((st) => [st, { count: bookings.filter((b) => b.data.status === st).length, value: bookings.filter((b) => b.data.status === st).reduce((t, b) => t + (b.data.price ?? 0), 0) }])),
    sessions: bookings.filter((b) => b.data.status === "confirmed").flatMap((b) => (b.data.schedule ?? []).filter((x) => x.date >= today && x.date <= addDays(today, 14)).map((x) => ({ booking_id: b.id, customer: b.data.customer, kind: b.data.kind, ...x, instructor: b.data.instructor_name }))).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)),
    lessons,
    hires: hires.map((h) => ({ ...h, room_name: roomOf(s, h.data.room).name })),
  });
});

danceApi.post("/choreo/estimate", async (c) => {
  need(c, "private");
  const b = await body<Record<string, unknown>>(c.req.raw, 4000);
  const n = (v: unknown, hi: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= hi ? (v as number) : null);
  const s = await danceSettings(c.env);
  return c.json(choreoEstimate(s, { kind: typeof b.kind === "string" ? b.kind : "sangeet", dancers: n(b.dancers, 500), songs: n(b.songs, 50), sessions: n(b.sessions, 100), date: typeof b.date === "string" && DATE.test(b.date) ? b.date : null, weeks: n(b.weeks, 52), location: typeof b.location === "string" ? b.location : null }, todayOf(c.env)));
});

danceApi.get("/choreo/:id", async (c) => {
  need(c, "private");
  const b = await mustGet<Choreo>(c.env.DB, c.req.param("id"), "choreo");
  const s = await danceSettings(c.env);
  const invoices = await listAll<Inv>(c.env.DB, "invoice", { ref: b.id, sort: "day" });
  // Once sessions are in the diary, they are the plan: no estimated pace from today ("six sessions in two weeks") beside them.
  const planned = (b.data.schedule ?? []).length > 0;
  return c.json({ booking: b, estimate: choreoEstimate(s, { kind: b.data.kind, dancers: b.data.dancers, songs: b.data.songs, sessions: b.data.sessions, date: planned ? null : b.data.event_date || null, weeks: null, location: b.data.location }, todayOf(c.env)), invoices: invoices.map((i) => ({ id: i.id, number: i.data.number, date: i.data.date, label: i.data.items?.[0]?.desc ?? "", total: i.amount ?? 0, paid: i.data.paid ?? 0, due: dueOf(i), status: i.data.status })), billed: invoices.filter((i) => i.data.status !== "cancelled").reduce((t, i) => t + (i.amount ?? 0), 0) });
});

/** Sends the quote on WhatsApp and marks the booking quoted. */
danceApi.post("/choreo/:id/quote", async (c) => {
  const u = need(c, "private", "edit");
  const b = await mustGet<Choreo>(c.env.DB, c.req.param("id"), "choreo");
  if (!b.data.phone) throw bad("Add the customer's mobile number first.", "phone");
  const s = await danceSettings(c.env);
  const e = choreoEstimate(s, { kind: b.data.kind, dancers: b.data.dancers, songs: b.data.songs, sessions: b.data.sessions, date: b.data.event_date || null, weeks: null, location: b.data.location }, todayOf(c.env));
  const total = b.data.price ?? e.total.amount;
  const advance = b.data.advance ?? Math.round(total / 2 / 100_000) * 100_000;
  const vars = { name: firstName(b.data.customer), what: `${e.kind_label.toLowerCase()}${b.data.event_date ? ` on ${formatDate(b.data.event_date, { weekday: true, noYear: true })}` : ""}`, lines: e.lines.map((l) => `${l.label}, ${l.amount.label}`).join("; "), total: money(total), advance: money(advance) };
  const conv = await conversationFor(c.env.DB, b.data.phone, b.data.customer, { entity: "choreo", id: b.id });
  const m = await sendNow(c.env, conv, await say(c.env, "dance", "choreo_quote", "en", vars), { by: u.id, meta: { choreo_id: b.id }, template: { key: "choreo_quote", lang: "en", vars } });
  const rec = await updateRec(c.env.DB, "choreo", b.id, { status: b.data.status === "enquiry" ? "quoted" : b.data.status, price: total, advance }, { user: u.id });
  return c.json({ ok: m.status !== "failed", booking: rec, conversation_id: conv.id });
});

/** The advance, the balance, or an amount, as an invoice to the customer. */
danceApi.post("/choreo/:id/bill", async (c) => {
  const u = need(c, "private", "edit");
  const ch = await mustGet<Choreo>(c.env.DB, c.req.param("id"), "choreo");
  const b = await body<{ what?: string; amount?: number }>(c.req.raw, 1000);
  const total = ch.data.price ?? 0;
  const billed = (await listAll<Inv>(c.env.DB, "invoice", { ref: ch.id })).filter((i) => i.data.status !== "cancelled").reduce((t, i) => t + (i.amount ?? 0), 0);
  const what = b.what === "balance" ? "balance" : b.what === "amount" ? "amount" : "advance";
  const amount = what === "amount" ? Number(b.amount) : what === "balance" ? total - billed : (ch.data.advance ?? Math.round(total / 2));
  if (!Number.isInteger(amount) || amount <= 0) throw bad(what === "balance" ? "Nothing is left to bill." : "Enter the amount in paise.", "amount");
  if (billed + amount > total && total > 0) throw bad(`That's more than the ${money(total - billed)} left to bill.`, "amount");
  const today = todayOf(c.env);
  const label = `${CHOREO_LABEL[ch.data.kind] ?? "Choreography"}${ch.data.event_date ? ` for ${formatDate(ch.data.event_date)}` : ""}`;
  const inv = await otherInvoice(c.env, { entity: "choreo", id: ch.id, name: ch.data.customer, phone: ch.data.phone, items: [{ desc: `${what === "advance" ? "Advance" : what === "balance" ? "Balance" : "Payment"}: ${label}`, rate: amount }], date: today, due: what === "balance" && ch.data.event_date ? addDays(ch.data.event_date, -3) : addDays(today, 3), by: u.id });
  if (ch.data.status === "quoted" && what === "advance") await updateRec(c.env.DB, "choreo", ch.id, { status: "confirmed" }, { user: u.id });
  return c.json(inv, 201);
});

danceApi.get("/hire/free", async (c) => {
  need(c, "private");
  const date = dateQ(c.req.query("date"), todayOf(c.env));
  return c.json({ date, rooms: await freeTimes(c.env, date) });
});

/** Bills a private lesson, a studio hire or an exam fee. */
danceApi.post("/bill/:kind/:id", async (c) => {
  const kind = c.req.param("kind");
  if (!["private_lesson", "hire", "exam"].includes(kind)) throw new HttpError(404, "Not found.");
  const u = need(c, kind === "exam" ? "exams" : "private", "edit");
  need(c, "billing", "edit");
  const today = todayOf(c.env);
  const s = await danceSettings(c.env);
  if (kind === "exam") {
    const e = await mustGet<Exam>(c.env.DB, c.req.param("id"), "exam");
    if (e.data.invoice_id) throw new HttpError(409, "This exam fee is already billed.");
    if (!e.data.fee) throw bad("Add the exam fee first.", "fee");
    const st = await mustGet<Student>(c.env.DB, e.data.student_id, "student");
    const inv = await studentInvoice(c.env, st, { items: [{ desc: `${e.data.board} ${e.data.grade} exam fee${e.data.exam_date ? `, ${formatDate(e.data.exam_date)}` : ""}${isMinor(st.data, today) ? ` (${firstName(st.data.name)})` : ""}`, rate: e.data.fee }], date: today, due: addDays(today, 7), link_id: e.id, by: u.id });
    await updateRec(c.env.DB, "exam", e.id, { invoice_id: inv.id }, { user: u.id, quiet: true });
    return c.json(inv, 201);
  }
  if (kind === "hire") {
    const h = await mustGet<Hire>(c.env.DB, c.req.param("id"), "hire");
    if (h.data.invoice_id) throw new HttpError(409, "This hire is already billed.");
    const inv = await otherInvoice(c.env, { entity: "hire", id: h.id, name: h.data.name, phone: h.data.phone, items: [{ desc: `Studio hire: ${roomOf(s, h.data.room).name}, ${formatDate(h.data.date, { weekday: true })}, ${h.data.start} to ${h.data.end}${h.data.purpose ? ` (${h.data.purpose})` : ""}`, rate: h.data.price ?? 0 }], date: today, due: h.data.date > today ? h.data.date : today, by: u.id });
    await updateRec(c.env.DB, "hire", h.id, { invoice_id: inv.id }, { user: u.id, quiet: true });
    return c.json(inv, 201);
  }
  const l = await mustGet<Lesson>(c.env.DB, c.req.param("id"), "private_lesson");
  if (l.data.invoice_id) throw new HttpError(409, "This lesson is already billed.");
  const desc = `Private lesson with ${l.data.instructor_name}, ${formatDate(l.data.date, { weekday: true })}, ${l.data.start} to ${l.data.end}`;
  const st = l.data.student_id ? await getRec<Student>(c.env.DB, l.data.student_id, "student") : null;
  const inv = st ? await studentInvoice(c.env, st, { items: [{ desc, rate: l.data.price ?? 0 }], date: today, due: today, link_id: l.id, by: u.id }) : await otherInvoice(c.env, { entity: "private_lesson", id: l.id, name: l.data.name, phone: l.data.phone, items: [{ desc, rate: l.data.price ?? 0 }], date: today, due: today, by: u.id });
  await updateRec(c.env.DB, "private_lesson", l.id, { invoice_id: inv.id }, { user: u.id, quiet: true });
  return c.json(inv, 201);
});

// ---------- Reports ----------

danceApi.get("/reports", async (c) => {
  need(c, "reports");
  const env = c.env;
  const today = todayOf(env);
  const month = monthQ(c.req.query("month"), today.slice(0, 7));
  const w = await worldOf(env, addDays(today, -28), today);
  const [allStudents, rows, trials, invoices, payments, choreo, hires, lessons] = await Promise.all([
    listAll<Student>(env.DB, "student"),
    listAll<Att>(env.DB, "attendance", { from: addDays(today, -28), to: today }),
    listAll<Trial>(env.DB, "trial", { from: addDays(today, -90), to: today }),
    listAll<Inv>(env.DB, "invoice", { from: `${addMonths(`${month}-01`, -5).slice(0, 7)}-01`, to: lastDayOfMonth(month), notStatus: ["cancelled", "draft"] }),
    listAll<Pay>(env.DB, "payment", { from: `${addMonths(`${month}-01`, -5).slice(0, 7)}-01`, to: lastDayOfMonth(month) }),
    listAll<Choreo>(env.DB, "choreo"),
    listAll<Hire>(env.DB, "hire", { from: `${month}-01`, to: lastDayOfMonth(month), status: ["booked", "done"] }),
    listAll<Lesson>(env.DB, "private_lesson", { from: `${month}-01`, to: lastDayOfMonth(month), status: ["booked", "done"] }),
  ]);
  const active = allStudents.filter((s) => ["active", "trial"].includes(s.data.status));
  const byStyle = w.s.styles.map((st) => ({ style: st.id, label: st.label, students: new Set(active.filter((s) => batchesOf(s.data).some((b) => w.batches.find((x) => x.id === b)?.data.style === st.id)).map((s) => s.id)).size })).filter((x) => x.students > 0);
  const byBatch = w.batches.filter((b) => b.data.status !== "closed").map((b) => {
    const n = (w.members.get(b.id) ?? []).length;
    const marked = rows.filter((r) => r.data.batch_id === b.id && !r.data.makeup_for && r.data.status !== "booked");
    const present = marked.filter((r) => r.data.status === "present").length;
    return { batch_id: b.id, name: b.data.name, students: n, capacity: b.data.capacity, fill: b.data.capacity ? Math.round((n / b.data.capacity) * 100) / 100 : null, attendance: marked.length ? Math.round((present / marked.length) * 100) / 100 : null, marked: marked.length };
  });
  const marked = rows.filter((r) => r.data.status !== "booked" && (!r.data.makeup_for || r.data.status === "makeup"));
  const months = Array.from({ length: 6 }, (_, i) => addMonths(`${month}-01`, i - 5).slice(0, 7));
  const fee = (i: Rec<Inv>) => i.data.party_entity === "student";
  const studentInvIds = new Set(invoices.filter(fee).map((i) => i.id));
  const retention = months.map((m) => {
    const end = lastDayOfMonth(m);
    const joined = allStudents.filter((s) => (s.data.start_date || s.created_at.slice(0, 10)).slice(0, 7) === m).length;
    const left = allStudents.filter((s) => s.data.left_on && s.data.left_on.slice(0, 7) === m).length;
    const activeAt = allStudents.filter((s) => (s.data.start_date || s.created_at.slice(0, 10)) <= end && (!s.data.left_on || s.data.left_on > end)).length;
    return { month: m, joined, left, active: activeAt };
  });
  const three = addMonths(today, -3);
  const then = allStudents.filter((s) => (s.data.start_date || s.created_at.slice(0, 10)) <= three && (!s.data.left_on || s.data.left_on > three));
  const still = then.filter((s) => !s.data.left_on);
  const past = trials.filter((t) => t.data.date < today || t.data.status !== "booked");
  const came = past.filter((t) => ["attended", "joined", "not_joined"].includes(t.data.status)).length;
  const bySource: Record<string, { source: string; booked: number; came: number; joined: number }> = {};
  for (const t of trials) {
    const r = (bySource[t.data.source] ??= { source: t.data.source, booked: 0, came: 0, joined: 0 });
    r.booked++;
    if (["attended", "joined", "not_joined"].includes(t.data.status)) r.came++;
    if (t.data.status === "joined") r.joined++;
  }
  const open = await listAll<Inv>(env.DB, "invoice", { status: ["issued", "part_paid"] });
  const overdue = open.filter((i) => fee(i) && i.data.due_date < today && dueOf(i) > 0);
  const out: Record<string, unknown> = {
    month,
    students: { active: active.filter((s) => s.data.status === "active").length, trial: active.filter((s) => s.data.status === "trial").length, paused: allStudents.filter((s) => s.data.status === "paused").length, by_style: byStyle, by_batch: byBatch },
    attendance: { from: addDays(today, -28), to: today, marked: marked.length, rate: marked.length ? Math.round((marked.filter((r) => r.data.status === "present" || r.data.status === "makeup").length / marked.length) * 100) / 100 : null, excused: marked.filter((r) => r.data.status === "excused").length, absent: marked.filter((r) => r.data.status === "absent").length, makeups: marked.filter((r) => r.data.status === "makeup").length },
    retention: { months: retention, three_months: then.length ? Math.round((still.length / then.length) * 100) / 100 : null },
    trials: { days: 90, booked: trials.length, came, no_show: past.filter((t) => t.data.status === "no_show").length, joined: trials.filter((t) => t.data.status === "joined").length, conversion: came ? Math.round((trials.filter((t) => t.data.status === "joined").length / came) * 100) / 100 : null, by_source: Object.values(bySource).sort((a, b) => b.booked - a.booked) },
    fees: {
      months: months.map((m) => ({ month: m, billed: invoices.filter((i) => fee(i) && i.data.date.slice(0, 7) === m).reduce((t, i) => t + (i.amount ?? 0), 0), collected: payments.filter((p) => studentInvIds.has(p.data.invoice_id) && p.data.date.slice(0, 7) === m).reduce((t, p) => t + p.data.amount, 0) })),
      overdue: { count: overdue.length, amount: overdue.reduce((t, i) => t + dueOf(i), 0), items: overdue.slice(0, 50).map((i) => ({ id: i.id, number: i.data.number, billed_to: i.data.party_name, phone: i.data.party_phone, due_date: i.data.due_date, due: dueOf(i), days_late: daysBetween(i.data.due_date, today) })) },
    },
    private: {
      choreo: Object.fromEntries(["enquiry", "quoted", "confirmed", "done", "lost"].map((st) => [st, { count: choreo.filter((b) => b.data.status === st).length, value: choreo.filter((b) => b.data.status === st).reduce((t, b) => t + (b.data.price ?? 0), 0) }])),
      hire: { bookings: hires.length, hours: hires.reduce((t, h) => t + Math.max(0, (Number(h.data.end.slice(0, 2)) * 60 + Number(h.data.end.slice(3)) - Number(h.data.start.slice(0, 2)) * 60 - Number(h.data.start.slice(3))) / 60), 0), value: hires.reduce((t, h) => t + (h.data.price ?? 0), 0) },
      lessons: { count: lessons.length, value: lessons.reduce((t, l) => t + (l.data.price ?? 0), 0) },
    },
    payouts: null,
  };
  // Instructor pay only for those who may see it.
  if (can(c, "payouts")) {
    const rows2 = await payoutsFor(env, month);
    out.payouts = { month, total: rows2.reduce((t, r) => t + r.amount, 0), rows: rows2.map((r) => ({ instructor_id: r.instructor_id, instructor: r.instructor, classes: r.classes, basis: r.basis_label, amount: r.amount, paid: r.recorded?.status === "paid" })) };
  }
  if (!can(c, "fees") && !can(c, "billing")) out.fees = null;
  return c.json(out);
});

// ---------- Reading a message (the simulator and tests: what the rules understand) ----------

danceApi.post("/read", async (c) => {
  need(c, "messages");
  const { text } = await body<{ text?: string }>(c.req.raw, 8000);
  const s = await danceSettings(c.env);
  return c.json(readDance(String(text ?? "").slice(0, 4000), todayOf(c.env), s.styles));
});

