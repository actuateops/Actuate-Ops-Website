// What Dance OS does, used by its API, its WhatsApp pipeline, its jobs and
// its website alike: free trials and joining, enrolments and their first
// invoice, roll calls and make-up credits, the monthly fee run, a family's
// fee quote with the sibling discount, the choreography estimate, free
// studio times for hire, and what each instructor is owed for a month.

import type { Rec } from "../../../shared/schema.ts";
import { addDays, addMonths, daysBetween, formatDate, formatMonth, formatTime, fyOf, lastDayOfMonth, minutesOf, hhmm, weekdayKey } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import type { DanceChoreoEstimate, DanceQuote } from "../../../shared/products/dance/site.ts";
import { audit, bulkInsert, createRec, defOf, deleteRec, getRec, getSetting, listAll, mustGet, updateRec } from "../../db.ts";
import { cleanRecord, promote } from "../../../shared/schema.ts";
import { render } from "../../../shared/templates.ts";
import { linkToken } from "../../guards.ts";
import { nowIso, uid } from "../../http.ts";
import { originOf } from "../../settings.ts";
import { nowOf, todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, HttpError } from "../../http.ts";
import { firstName } from "../../settings.ts";
import type { Inv, Pay } from "../../billing.ts";
import { say } from "../../messaging.ts";
import { sendBatch, type Outgoing } from "../../queue.ts";
import { brandOf } from "../../settings.ts";
import {
  ageFits,
  ageOf,
  agesLabel,
  andList,
  batchesOf,
  contactOf,
  danceSettings,
  finished,
  isMinor,
  makeupBy,
  nextYm,
  pad2,
  roomOf,
  runs,
  sessionAt,
  sessionsOf,
  studentInvoice,
  timeRange,
  upcoming,
  whoseOf,
  worldOf,
  type Att,
  type Batch,
  type Choreo,
  type DanceSettings,
  type Enrol,
  type Hire,
  type Instructor,
  type Lesson,
  type Plan,
  type Session,
  type Show,
  type Student,
  type Trial,
  type World,
} from "./core.ts";

const P = "dance";

// ---------- Free trials ----------

export interface TrialInput {
  name: string;
  phone: string;
  child_name: string;
  age: number | null;
  batch_id: string;
  date: string;
  source: string;
  notes?: string;
}

/** Books a free trial into one class, if it's still to come and has a free place. The same booking twice is returned as it is. */
export async function bookTrial(env: Env, input: TrialInput, by: string | null): Promise<{ trial: Rec<Trial>; session: Session; again: boolean }> {
  const w = await worldOf(env, input.date, input.date);
  const b = w.batches.find((x) => x.id === input.batch_id);
  if (!b) throw bad("Choose a batch from the timetable.", "batch_id");
  const session = sessionAt(w, b.id, input.date);
  if (!session) throw bad(`${b.data.name} doesn't meet on ${formatDate(input.date, { weekday: true, noYear: true })}.`, "date");
  if (!runs(session)) throw new HttpError(409, `There's no ${b.data.name} class on ${formatDate(input.date, { weekday: true, noYear: true })}${session.note ? `: ${session.note}` : ""}. Choose another day.`, "date");
  const learner = input.child_name || input.name;
  const same = w.trials.find((t) => t.data.batch_id === b.id && t.data.date === input.date && t.data.phone === input.phone && (t.data.child_name || t.data.name).toLowerCase() === learner.toLowerCase());
  if (same) return { trial: same, session, again: true };
  if (!upcoming(session, w.now)) throw new HttpError(409, "That class has already started. Choose another day.", "date");
  if (session.free <= 0) throw new HttpError(409, `${b.data.name} is full on ${formatDate(input.date, { weekday: true, noYear: true })}. Choose another day.`, "date");
  if (input.age !== null && !ageFits(b.data, input.age)) throw bad(`${b.data.name} is for ${agesLabel(b.data).toLowerCase()}.`, "age");
  const trial = await createRec<Trial>(
    env.DB,
    "trial",
    { name: input.name, phone: input.phone, child_name: input.child_name, age: input.age, style: b.data.style, batch_id: b.id, date: input.date, time: session.start, source: input.source, follow_up: addDays(input.date, 1), notes: input.notes ?? "", status: "booked" },
    { user: by },
  );
  return { trial, session, again: false };
}

/** A trial that went well: the student, their enrolment and the first invoice. */
export async function joinFromTrial(env: Env, trialId: string, b: { plan_id: string; batches?: string[]; dob?: string; age?: number | null; start?: string; sibling?: boolean; bill?: boolean; relation?: string }, by: string | null) {
  const t = await mustGet<Trial>(env.DB, trialId, "trial");
  if (t.data.status === "joined" && t.data.student_id) throw new HttpError(409, "This trial has already joined.");
  const today = todayOf(env);
  const learner = t.data.child_name || t.data.name;
  const same = (await listAll<Student>(env.DB, "student", { match: { phone: t.data.phone } })).find((s) => s.data.name.toLowerCase() === learner.toLowerCase());
  const student =
    same ??
    (await createRec<Student>(
      env.DB,
      "student",
      {
        name: learner,
        dob: b.dob ?? "",
        age: b.age ?? t.data.age,
        guardian_name: t.data.child_name ? t.data.name : "",
        guardian_relation: t.data.child_name ? (b.relation ?? "guardian") : "",
        phone: t.data.phone,
        batches: [],
        styles: [],
        start_date: b.start || today,
        source: "free_trial",
        status: "active",
        birthday_wishes: true,
      },
      { user: by },
    ));
  const r = await createEnrolment(env, { student_id: student.id, plan_id: b.plan_id, batches: b.batches?.length ? b.batches : [t.data.batch_id], start: b.start || today, sibling: b.sibling, bill: b.bill }, by);
  await updateRec(env.DB, "trial", t.id, { status: "joined", student_id: student.id }, { user: by });
  return { student: (await getRec<Student>(env.DB, student.id, "student"))!, ...r };
}

// ---------- Enrolments ----------

/** Covers a student's batches with a plan: their place in each batch, and (unless bill is false) the first invoice with the registration fee. */
export async function createEnrolment(
  env: Env,
  b: { student_id: string; plan_id: string; batches?: string[]; start?: string; sibling?: boolean; discount_pct?: number | null; price?: number | null; bill?: boolean; registration?: boolean; notes?: string },
  by: string | null,
): Promise<{ enrolment: Rec<Enrol>; invoice: Rec<Inv> | null }> {
  const [st, plan, s] = await Promise.all([mustGet<Student>(env.DB, b.student_id, "student"), mustGet<Plan>(env.DB, b.plan_id, "fee_plan"), danceSettings(env)]);
  if (st.data.status === "left") throw new HttpError(409, `${st.data.name} has left. Set them back to active first.`);
  if (plan.data.status === "archived") throw bad("That plan is archived. Choose one in use.", "plan_id");
  const today = todayOf(env);
  const start = b.start && /^\d{4}-\d{2}-\d{2}$/.test(b.start) ? b.start : today;
  const ids = [...new Set((b.batches ?? []).filter((x) => typeof x === "string" && x))];
  if (!ids.length && plan.data.kind !== "dropin") throw bad("Choose the batches this plan covers.", "batches");
  const w = await worldOf(env, start, start);
  const batches = ids.map((id) => {
    const bt = w.batches.find((x) => x.id === id);
    if (!bt || bt.data.status === "closed") throw bad("One of those batches doesn't exist or is closed.", "batches");
    return bt;
  });
  const mine = batchesOf(st.data);
  for (const bt of batches) {
    if (mine.includes(bt.id)) continue;
    const n = (w.members.get(bt.id) ?? []).length;
    if (n >= bt.data.capacity) throw new HttpError(409, `${bt.data.name} is full (${n} of ${bt.data.capacity}). Add places to the batch or choose another.`, "batches");
  }
  // A brother or sister on the same number already learning here gets the discount.
  let sibling = b.sibling;
  if (sibling === undefined) {
    const family = (await listAll<Student>(env.DB, "student", { match: { phone: st.data.phone } })).filter((x) => x.id !== st.id && ["active", "trial"].includes(x.data.status));
    const theirs = family.length ? await listAll<Enrol>(env.DB, "enrolment", { parents: family.map((x) => x.id), status: ["active"] }) : [];
    sibling = plan.data.sibling && theirs.length > 0;
  }
  const pct = sibling ? s.fees.sibling_pct : (b.discount_pct ?? 0);
  const price = b.price ?? plan.data.price;
  const ym = start.slice(0, 7);
  const validUntil = plan.data.kind === "pack" ? addDays(start, plan.data.valid_days ?? 90) : "";
  const renews = plan.data.kind === "monthly" ? `${nextYm(ym)}-${pad2(s.fees.invoice_day)}` : plan.data.kind === "quarterly" ? addMonths(start, plan.data.months ?? 3) : validUntil;
  const enrolment = await createRec<Enrol>(
    env.DB,
    "enrolment",
    { student_id: st.id, plan_id: plan.id, batches: batches.map((x) => x.id), start, renews_on: renews, price, sibling, discount_pct: pct, classes_left: plan.data.kind === "pack" ? (plan.data.classes ?? 10) : null, valid_until: validUntil, notes: b.notes ?? "", status: "active" },
    { user: by },
  );
  const styles = [...new Set([...(st.data.styles ?? []), ...batches.map((x) => s.styles.find((y) => y.id === x.data.style)?.label ?? x.data.style)])];
  await updateRec(env.DB, "student", st.id, { batches: [...new Set([...mine, ...batches.map((x) => x.id)])], styles, level: st.data.level || batches[0]?.data.level || "", status: "active", start_date: st.data.start_date || start }, { user: by, quiet: true });
  if (b.bill === false || plan.data.kind === "trial" || plan.data.kind === "dropin") return { enrolment, invoice: null };
  const names = andList(batches.map((x) => x.data.name));
  const forWho = isMinor(st.data, today) ? ` (${firstName(st.data.name)})` : "";
  const items: { desc: string; rate: number }[] = [];
  let billedUntil = "";
  if (plan.data.kind === "monthly") {
    items.push({ desc: `${plan.data.name}: ${names}, ${formatMonth(ym)}${forWho}`, rate: price });
    billedUntil = ym;
  } else if (plan.data.kind === "quarterly") {
    const last = addMonths(`${ym}-01`, (plan.data.months ?? 3) - 1).slice(0, 7);
    items.push({ desc: `${plan.data.name}: ${names}, ${formatMonth(ym)} to ${formatMonth(last)}${forWho}`, rate: price });
    billedUntil = last;
  } else {
    items.push({ desc: `${plan.data.name}${names ? `: ${names}` : ""}, valid until ${formatDate(validUntil)}${forWho}`, rate: price });
  }
  const register = b.registration !== false && !st.data.registration_billed && s.fees.registration > 0;
  if (register) items.push({ desc: `Registration${s.fees.registration_note ? ` (${s.fees.registration_note})` : ""}${forWho}`, rate: s.fees.registration });
  const dueDay = `${ym}-${pad2(s.fees.due_day)}`;
  const invoice = await studentInvoice(env, st, { items, date: today, due: dueDay > today ? dueDay : addDays(today, 5), discount: Math.round((price * pct) / 100), notes: sibling ? `${pct}% off for a brother or sister.` : "", link_id: enrolment.id, by });
  await updateRec(env.DB, "enrolment", enrolment.id, { billed_until: billedUntil }, { user: by, quiet: true });
  if (register) await updateRec(env.DB, "student", st.id, { registration_billed: true }, { user: by, quiet: true });
  return { enrolment: (await getRec<Enrol>(env.DB, enrolment.id, "enrolment"))!, invoice };
}

/** Ends (or pauses) an enrolment, taking the student out of batches no other active enrolment covers. */
export async function closeEnrolment(env: Env, id: string, status: "ended" | "paused", by: string | null): Promise<Rec<Enrol>> {
  const e = await mustGet<Enrol>(env.DB, id, "enrolment");
  const out = await updateRec<Enrol>(env.DB, "enrolment", id, { status }, { user: by });
  if (status === "ended") {
    const others = (await listAll<Enrol>(env.DB, "enrolment", { parent: e.data.student_id, status: ["active", "paused"] })).filter((x) => x.id !== id);
    const keep = new Set(others.flatMap((x) => x.data.batches ?? []));
    const st = await getRec<Student>(env.DB, e.data.student_id, "student");
    if (st) await updateRec(env.DB, "student", st.id, { batches: batchesOf(st.data).filter((b) => keep.has(b) || !(e.data.batches ?? []).includes(b)) }, { user: by, quiet: true });
  }
  return out;
}

// ---------- Roll calls ----------

export interface RollCall {
  session: Session;
  /** The class runs and it's today or past: it can be marked. */
  can_mark: boolean;
  /** What missing this class earns, in a sentence: the batches it can be made up in, or that it can't be. */
  makeup_rule: string;
  /** credits: missed classes each can still make up (one with no class left to use it in isn't counted). */
  students: { id: string; name: string; age: number | null; minor: boolean; medical: string; status: string; pack_left: number | null; credits: number; attendance: { id: string; status: string; note: string } | null }[];
  makeups: { id: string; student_id: string; name: string; age: number | null; from_batch: string; missed_date: string; status: string }[];
  trials: { id: string; name: string; age: number | null; booked_by: string; status: string; source: string }[];
  summary: { expected: number; marked: number; present: number; absent: number; excused: number; makeups: number; trials: number };
}

export async function rollCall(env: Env, batchId: string, date: string): Promise<RollCall> {
  // From today to two months on as well, so the make-ups still open to each student can be checked against the classes left.
  const day = todayOf(env);
  const w = await worldOf(env, date < day ? date : day, addDays(date > day ? date : day, 62));
  const session = sessionAt(w, batchId, date);
  if (!session) throw new HttpError(404, "That batch doesn't meet on that day.");
  const rows = await listAll<Att>(env.DB, "attendance", { ref: batchId, from: date, to: date });
  const regular = rows.filter((r) => !r.data.makeup_for);
  const ids = new Set([...(w.members.get(batchId) ?? []).filter((st) => !st.data.start_date || st.data.start_date <= date).map((x) => x.id), ...regular.map((r) => r.data.student_id)]);
  const students = w.students.filter((x) => ids.has(x.id));
  const missingIds = [...ids].filter((id) => !students.some((x) => x.id === id));
  if (missingIds.length) students.push(...(await listAll<Student>(env.DB, "student", { ids: missingIds })));
  const packs = students.length ? await listAll<Enrol>(env.DB, "enrolment", { parents: students.map((x) => x.id), status: ["active"] }) : [];
  const credits = students.length ? await usableCredits(env, await listAll<Att>(env.DB, "attendance", { parents: students.map((x) => x.id), status: ["excused", "absent"], from: addDays(day, -45) }), students, w) : [];
  const today = w.today;
  const makeRows = rows.filter((r) => r.data.makeup_for);
  const missed = makeRows.length ? await listAll<Att>(env.DB, "attendance", { ids: makeRows.map((r) => r.data.makeup_for) }) : [];
  const makeStudents = makeRows.length ? await listAll<Student>(env.DB, "student", { ids: makeRows.map((r) => r.data.student_id) }) : [];
  const trials = w.trials.filter((t) => t.data.batch_id === batchId && t.data.date === date);
  const out: RollCall = {
    session,
    can_mark: runs(session) && date <= today,
    makeup_rule: makeupRule(w, session),
    students: students
      .sort((a, b) => a.data.name.localeCompare(b.data.name))
      .map((st) => {
        const r = regular.find((x) => x.data.student_id === st.id);
        const pack = packs.find((e) => e.data.student_id === st.id && e.data.classes_left !== null && (e.data.batches ?? []).includes(batchId));
        return {
          id: st.id,
          name: st.data.name,
          age: ageOf(st.data, today),
          minor: isMinor(st.data, today),
          medical: st.data.medical,
          status: st.data.status,
          pack_left: pack ? pack.data.classes_left : null,
          credits: credits.filter((c) => c.data.student_id === st.id).length,
          attendance: r ? { id: r.id, status: r.data.status, note: r.data.note } : null,
        };
      }),
    makeups: makeRows.map((r) => {
      const st = makeStudents.find((x) => x.id === r.data.student_id);
      const m = missed.find((x) => x.id === r.data.makeup_for);
      return { id: r.id, student_id: r.data.student_id, name: r.data.student_name, age: st ? ageOf(st.data, today) : null, from_batch: m?.data.batch_name ?? "", missed_date: m?.data.date ?? "", status: r.data.status };
    }),
    trials: trials.map((t) => ({ id: t.id, name: t.data.child_name || t.data.name, age: t.data.age, booked_by: t.data.name, status: t.data.status, source: t.data.source })),
    summary: { expected: 0, marked: 0, present: 0, absent: 0, excused: 0, makeups: 0, trials: 0 },
  };
  const marks = out.students.map((x) => x.attendance?.status).filter((x): x is string => !!x);
  out.summary = {
    expected: out.students.length + out.makeups.length + out.trials.filter((t) => t.status !== "no_show").length,
    marked: marks.length,
    present: marks.filter((x) => x === "present").length,
    absent: marks.filter((x) => x === "absent").length,
    excused: marks.filter((x) => x === "excused").length,
    makeups: out.makeups.filter((m) => m.status === "makeup").length,
    trials: out.trials.filter((t) => t.status === "attended").length,
  };
  return out;
}

/** What missing a class of this batch earns, for its roll call: the batches it can be made up in, or that it can't be. */
function makeupRule(w: World, x: Session): string {
  const m = w.s.makeup;
  if (!m.enabled) return "Make-up classes are switched off in Settings, Studio.";
  const others = w.batches.filter((b) => b.data.status === "open" && b.id !== x.batch_id && b.data.style === x.style && b.data.level === x.level);
  if (!others.length) return "No other batch has the same style and level, so a class missed here can't be made up.";
  return `${m.absent_earns ? "A class missed here, with or without notice," : "A class missed with notice"} can be made up in ${andList(others.map((b) => b.data.name))} ${m.window === "30_days" ? "within 30 days" : "in the same month"}, if their age fits and a class is left.`;
}

/** Whether a missed class earns a make-up, and until when. */
const creditFor = (s: DanceSettings, status: string, date: string) => (s.makeup.enabled && (status === "excused" || (status === "absent" && s.makeup.absent_earns)) ? makeupBy(s, date) : "");

/** One student's mark for one class: present, absent or excused, with the make-up credit and class packs kept right. */
export async function markOne(env: Env, b: { batch: Rec<Batch>; date: string; student: Rec<Student>; status: "present" | "absent" | "excused"; note?: string; by: string | null }, existing?: Rec<Att> | null): Promise<Rec<Att>> {
  const s = await danceSettings(env);
  const cur = existing === undefined ? (await listAll<Att>(env.DB, "attendance", { ref: b.batch.id, from: b.date, to: b.date, parent: b.student.id })).find((x) => !x.data.makeup_for) : existing;
  const until = creditFor(s, b.status, b.date);
  const patch: Record<string, unknown> = { status: b.status, note: b.note ?? cur?.data.note ?? "", marked_by: b.by ?? "", marked_at: nowOf(env).at };
  if (!cur?.data.used_by) patch.credit_until = until;
  const rec = cur ? await updateRec<Att>(env.DB, "attendance", cur.id, patch, { user: b.by, quiet: true }) : await createRec<Att>(env.DB, "attendance", { batch_id: b.batch.id, batch_name: b.batch.data.name, date: b.date, student_id: b.student.id, student_name: b.student.data.name, ...patch }, { user: b.by, quiet: true });
  // A class pack loses a class when its holder comes (and gets it back if that's undone).
  const was = cur?.data.status === "present";
  const now = b.status === "present";
  if (was !== now) {
    const pack = (await listAll<Enrol>(env.DB, "enrolment", { parent: b.student.id, status: ["active"] })).find((e) => e.data.classes_left !== null && (e.data.batches ?? []).includes(b.batch.id));
    if (pack) await updateRec(env.DB, "enrolment", pack.id, { classes_left: Math.max(0, (pack.data.classes_left ?? 0) + (now ? -1 : 1)) }, { user: b.by, quiet: true });
  }
  return rec;
}

export interface RollMarks {
  marks?: { student_id: string; status: string; note?: string }[];
  makeups?: { id: string; status: string }[];
  trials?: { id: string; status: string }[];
}

export async function saveRoll(env: Env, batchId: string, date: string, m: RollMarks, by: string | null): Promise<RollCall> {
  const roll = await rollCall(env, batchId, date);
  if (!roll.can_mark) throw new HttpError(409, roll.session.status === "holiday" || roll.session.status === "cancelled" ? "There's no class that day, so there's nothing to mark." : "This class hasn't happened yet. Mark it on the day.");
  const batch = await mustGet<Batch>(env.DB, batchId, "batch");
  const rows = await listAll<Att>(env.DB, "attendance", { ref: batchId, from: date, to: date });
  for (const x of (m.marks ?? []).slice(0, 300)) {
    if (!["present", "absent", "excused"].includes(x.status)) throw bad("Mark each student present, absent or excused.");
    const st = roll.students.find((y) => y.id === x.student_id);
    if (!st) throw bad("One of those students isn't in this class.");
    const student = await mustGet<Student>(env.DB, st.id, "student");
    await markOne(env, { batch, date, student, status: x.status as "present", note: typeof x.note === "string" ? x.note.slice(0, 200) : undefined, by }, rows.find((r) => r.data.student_id === st.id && !r.data.makeup_for) ?? null);
  }
  for (const x of (m.makeups ?? []).slice(0, 100)) {
    const r = rows.find((y) => y.id === x.id && y.data.makeup_for);
    if (!r) throw bad("One of those make-up classes isn't in this class.");
    if (!["present", "absent"].includes(x.status)) throw bad("Mark each make-up present or absent.");
    await updateRec(env.DB, "attendance", r.id, { status: x.status === "present" ? "makeup" : "absent", marked_by: by ?? "", marked_at: nowOf(env).at }, { user: by, quiet: true });
  }
  for (const x of (m.trials ?? []).slice(0, 50)) {
    const t = roll.trials.find((y) => y.id === x.id);
    if (!t) throw bad("One of those trials isn't in this class.");
    if (!["attended", "no_show"].includes(x.status)) throw bad("Mark each trial as came or didn't come.");
    await updateRec(env.DB, "trial", t.id, { status: x.status, follow_up: addDays(date, 1) }, { user: by });
  }
  return rollCall(env, batchId, date);
}

// ---------- Absences and make-ups ----------

/** "Can't come": the student's class on that date marked excused, with a make-up credit. Null when they have no class then. */
export async function excuse(env: Env, st: Rec<Student>, date: string, batchId: string | null, note: string, by: string | null): Promise<{ attendance: Rec<Att>; session: Session } | null> {
  const w = await worldOf(env, date, date);
  const mine = batchesOf(st.data).filter((b) => !batchId || b === batchId);
  const session = mine.map((b) => sessionAt(w, b, date)).find((x): x is Session => !!x && runs(x) && !finished(x, w.now)) ?? mine.map((b) => sessionAt(w, b, date)).find((x): x is Session => !!x && runs(x));
  if (!session) return null;
  const batch = w.batches.find((b) => b.id === session.batch_id)!;
  const rows = await listAll<Att>(env.DB, "attendance", { ref: batch.id, from: date, to: date, parent: st.id });
  const cur = rows.find((r) => !r.data.makeup_for) ?? null;
  if (cur?.data.status === "present") return { attendance: cur, session };
  const attendance = await markOne(env, { batch, date, student: st, status: "excused", note: note.slice(0, 200), by }, cur);
  return { attendance, session };
}

/** A missed class as make-ups see it: its batch and date, and the last day to make it up once it's marked ("" when it earned none). */
export type Missed = Pick<Att, "batch_id" | "date"> & { credit_until?: string };

/** Why a missed class can't be made up: make-ups are off, the absence didn't earn one, the time has run out, the month's make-ups are used, or no class is left that it could be made up in. */
export type NoMakeup = "off" | "not_earned" | "too_late" | "limit" | "no_class";

/**
 * Every class a missed one could still be made up in, full or not: the
 * same style and level in another batch (not one of the student's),
 * still to come, after the missed class and by its last day, at the
 * student's age with the leeway. With none left (a class missed on the
 * last class day of the month when make-ups run by the month, or a style
 * with one batch), it can't be made up, and nobody is told it can.
 */
function makeupCheck(w: World, st: Rec<Student>, missed: Missed): { classes: Session[]; why: NoMakeup | null } {
  const none = (why: NoMakeup) => ({ classes: [], why });
  if (!w.s.makeup.enabled) return none("off");
  const until = missed.credit_until ?? makeupBy(w.s, missed.date);
  if (!until) return none("not_earned");
  if (until < w.today) return none("too_late");
  const from = w.batches.find((b) => b.id === missed.batch_id);
  if (!from) return none("no_class");
  const month = missed.date.slice(0, 7);
  const used = w.makeups.filter((m) => m.data.student_id === st.id && m.data.date.slice(0, 7) === month).length;
  if (used >= w.s.makeup.per_month) return none("limit");
  const age = ageOf(st.data, w.today);
  const mine = batchesOf(st.data);
  const classes = sessionsOf(w, w.today, until)
    .filter((x) => runs(x) && upcoming(x, w.now) && x.date > missed.date && x.style === from.data.style && x.level === from.data.level && x.batch_id !== from.id && !mine.includes(x.batch_id) && ageFits(x, age, w.s.makeup.age_leeway))
    .filter((x) => !w.makeups.some((m) => m.data.student_id === st.id && m.data.batch_id === x.batch_id && m.data.date === x.date));
  return classes.length ? { classes, why: null } : none("no_class");
}

/** Classes that would do for a make-up now: the ones it could be made up in that have a free place. */
export function makeupOptions(w: World, st: Rec<Student>, missed: Missed, limit = 3): Session[] {
  return makeupCheck(w, st, missed)
    .classes.filter((x) => x.free > 0)
    .slice(0, limit);
}

/** Null when a missed class can still be made up (once a place frees up, perhaps), or why it can't. The world should run to its last day. */
export const whyNoMakeup = (w: World, st: Rec<Student>, missed: Missed): NoMakeup | null => makeupCheck(w, st, missed).why;

/**
 * Of these marks, the missed classes that can still be made up: not made
 * up yet, still in time, and with a class left to make them up in. A
 * credit with no class left isn't counted on the roll call or offered to
 * the family. `w` is used when its dates run to the last credit's last
 * day; otherwise the sessions are read here.
 */
export async function usableCredits(env: Env, marks: Rec<Att>[], students: Rec<Student>[], w?: World): Promise<Rec<Att>[]> {
  const today = todayOf(env);
  const open = marks.filter((a) => (a.data.status === "excused" || a.data.status === "absent") && !a.data.makeup_for && !!a.data.credit_until && a.data.credit_until >= today && !a.data.used_by);
  if (!open.length) return [];
  const until = open.reduce((m, a) => (a.data.credit_until > m ? a.data.credit_until : m), today);
  const world = w && w.from <= today && w.to >= until ? w : await worldOf(env, today, until);
  return open.filter((a) => {
    const st = students.find((x) => x.id === a.data.student_id);
    return !!st && whyNoMakeup(world, st, a.data) === null;
  });
}

/** When a class missed on a date has to be made up, in a sentence: "by the end of November" when make-ups run by the month, or "by 30 Dec" ("30 Dec तक"). */
export function makeupByWords(w: World, date: string, lang: "en" | "hi" = "en"): string {
  const until = makeupBy(w.s, date);
  if (lang === "hi") return `${formatDate(until, { noYear: true })} तक`;
  return w.s.makeup.window === "month" ? `by the end of ${formatMonth(date.slice(0, 7)).split(" ")[0]}` : `by ${formatDate(until, { noYear: true })}`;
}

/** Missed classes a student can still make up, oldest first. */
export async function creditsOf(env: Env, st: Rec<Student>, w?: World): Promise<Rec<Att>[]> {
  const today = todayOf(env);
  return usableCredits(env, await listAll<Att>(env.DB, "attendance", { parent: st.id, status: ["excused", "absent"], from: addDays(today, -60), sort: "day" }), [st], w);
}

/** Books a make-up class against a credit. */
export async function bookMakeup(env: Env, st: Rec<Student>, creditId: string, batchId: string, date: string, by: string | null): Promise<{ attendance: Rec<Att>; session: Session }> {
  const credit = await getRec<Att>(env.DB, creditId, "attendance");
  // Someone else's credit looks the same as one that doesn't exist.
  if (!credit || credit.data.student_id !== st.id) throw new HttpError(404, "That missed class isn't on this student's record.");
  if (credit.data.used_by) throw new HttpError(409, "That missed class has already been made up.");
  if (!credit.data.credit_until || credit.data.credit_until < todayOf(env)) throw new HttpError(409, "The time to make up that class has run out.");
  const w = await worldOf(env, todayOf(env), credit.data.credit_until);
  const option = makeupOptions(w, st, credit.data, 200).find((x) => x.batch_id === batchId && x.date === date);
  if (!option) throw new HttpError(409, "That class can't be used for this make-up. Choose one of the classes offered.");
  const attendance = await createRec<Att>(
    env.DB,
    "attendance",
    { batch_id: option.batch_id, batch_name: option.batch, date, student_id: st.id, student_name: st.data.name, makeup_for: credit.id, note: `Make-up for ${credit.data.batch_name} on ${formatDate(credit.data.date, { noYear: true })}`, status: "booked" },
    { user: by },
  );
  await updateRec(env.DB, "attendance", credit.id, { used_by: attendance.id }, { user: by, quiet: true });
  return { attendance, session: option };
}

/** Cancels a make-up that hasn't happened, so the credit can be used again. */
export async function cancelMakeup(env: Env, id: string, by: string | null): Promise<void> {
  const a = await mustGet<Att>(env.DB, id, "attendance");
  if (!a.data.makeup_for) throw bad("That's not a make-up class.");
  if (a.data.status !== "booked") throw new HttpError(409, "This make-up has been marked already, so it can't be cancelled.");
  await deleteRec(env.DB, "attendance", id, { user: by });
  const credit = await getRec<Att>(env.DB, a.data.makeup_for, "attendance");
  if (credit && credit.data.used_by === id) await updateRec(env.DB, "attendance", credit.id, { used_by: "" }, { user: by, quiet: true });
}

// ---------- The monthly fee run ----------

export interface FeeLine {
  enrolment_id: string;
  student_id: string;
  student: string;
  plan: string;
  desc: string;
  qty: number;
  rate: number;
  discount: number;
  amount: number;
  sibling: boolean;
  /** "new", or "billed" when this month is already invoiced. */
  state: "new" | "billed" | "draft";
}

/** What the fee run would bill for a month (or has billed). */
export async function feePreview(env: Env, month: string): Promise<FeeLine[]> {
  const [s, enrols, plans, batches] = await Promise.all([danceSettings(env), listAll<Enrol>(env.DB, "enrolment", { status: ["active"] }), listAll<Plan>(env.DB, "fee_plan"), listAll<Batch>(env.DB, "batch")]);
  const students = enrols.length ? await listAll<Student>(env.DB, "student", { ids: [...new Set(enrols.map((e) => e.data.student_id))] }) : [];
  const last = lastDayOfMonth(month);
  const prev = addMonths(`${month}-01`, -1).slice(0, 7);
  const out: FeeLine[] = [];
  const dropinIds = enrols.filter((e) => plans.find((p) => p.id === e.data.plan_id)?.data.kind === "dropin").map((e) => e.data.student_id);
  const attended = dropinIds.length ? await listAll<Att>(env.DB, "attendance", { parents: dropinIds, from: `${prev}-01`, to: lastDayOfMonth(prev), status: ["present", "makeup"] }) : [];
  const today = todayOf(env);
  for (const e of enrols) {
    const st = students.find((x) => x.id === e.data.student_id);
    const plan = plans.find((p) => p.id === e.data.plan_id);
    if (!st || !plan || !["active", "trial"].includes(st.data.status)) continue;
    const names = andList((e.data.batches ?? []).map((id) => batches.find((b) => b.id === id)?.data.name ?? "").filter(Boolean));
    const forWho = isMinor(st.data, today) ? ` (${firstName(st.data.name)})` : "";
    const price = e.data.price ?? plan.data.price;
    const pct = e.data.discount_pct ?? (e.data.sibling ? s.fees.sibling_pct : 0);
    const billed = (e.data.billed_until || "") >= month;
    let desc = "";
    let qty = 1;
    if (plan.data.kind === "monthly") {
      if (e.data.start > last) continue;
      desc = `${plan.data.name}: ${names}, ${formatMonth(month)}${forWho}`;
    } else if (plan.data.kind === "quarterly") {
      const months = plan.data.months ?? 3;
      // A quarter is billed in the month it starts; the months inside it don't show.
      if (billed) {
        if (addMonths(`${e.data.billed_until}-01`, -(months - 1)).slice(0, 7) !== month) continue;
      } else if ((e.data.renews_on || e.data.start).slice(0, 7) > month) continue;
      const end = addMonths(`${month}-01`, months - 1).slice(0, 7);
      desc = `${plan.data.name}: ${names}, ${formatMonth(month)} to ${formatMonth(end)}${forWho}`;
    } else if (plan.data.kind === "dropin") {
      qty = attended.filter((a) => a.data.student_id === st.id && (e.data.batches ?? []).includes(a.data.batch_id)).length;
      if (!qty) continue;
      desc = `${plan.data.name}: ${qty} ${qty === 1 ? "class" : "classes"} in ${formatMonth(prev)}${forWho}`;
    } else continue;
    const amount = price * qty;
    const discount = Math.round((amount * pct) / 100);
    out.push({ enrolment_id: e.id, student_id: st.id, student: st.data.name, plan: plan.data.name, desc, qty, rate: price, discount, amount: amount - discount, sibling: e.data.sibling, state: billed ? "billed" : "new" });
  }
  return out.sort((a, b) => a.student.localeCompare(b.student));
}

/** Many records' new data at once: checked and indexed like any write, in batches (one D1 query each), without the audit log. */
async function bulkUpdate(env: Env, entity: string, rows: { id: string; data: Record<string, unknown> }[]): Promise<void> {
  const def = defOf(entity, env.DB);
  const at = nowIso();
  const stmts = rows.map((r) => {
    const res = cleanRecord(def, r.data);
    if (!res.ok) throw bad(res.error.message, res.error.field);
    const p = promote(def, res.data);
    return env.DB.prepare("UPDATE records SET parent_id = ?, ref_id = ?, status = ?, title = ?, day = ?, start_at = ?, end_at = ?, amount = ?, search = ?, data = ?, updated_at = ? WHERE id = ? AND entity = ?").bind(p.parent_id, p.ref_id, p.status, p.title, p.day, p.start_at, p.end_at, p.amount, p.search, JSON.stringify(res.data), at, r.id, entity);
  });
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
}

/** The next n invoice numbers for a date's financial year, reserved in one query (the same series the platform numbers from). */
async function reserveNumbers(env: Env, date: string, n: number): Promise<string[]> {
  if (!n) return [];
  const fy = fyOf(date);
  const row = await env.DB.prepare("INSERT INTO counters (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = value + ? RETURNING value").bind(`INV:${fy}`, n, n).first<{ value: number }>();
  const last = row?.value ?? n;
  return Array.from({ length: n }, (_, i) => `INV/${fy}/${String(last - n + 1 + i).padStart(4, "0")}`);
}

/**
 * The month's fee invoices, one per enrolment: issued (and sent, when
 * `send`) for this month or earlier, drafts for a later month (the fee day
 * issues them). Anything already billed for the month is skipped, so it's
 * safe to run twice. Written in batches, so a studio's whole month stays
 * well inside D1's queries for one request.
 */
export async function feeRun(env: Env, month: string, o: { by: string | null; send: boolean }): Promise<{ month: string; created: number; issued: number; skipped: number; total: number; invoices: Rec<Inv>[]; sent: number }> {
  const s = await danceSettings(env);
  const today = todayOf(env);
  const issue = month <= today.slice(0, 7);
  const date = issue ? today : `${month}-${pad2(s.fees.invoice_day)}`;
  const dueDay = `${month}-${pad2(s.fees.due_day)}`;
  const due = dueDay < date ? addDays(date, 5) : dueDay;
  const lines = await feePreview(env, month);
  const [drafts, students, enrols, plans] = await Promise.all([
    listAll<Inv>(env.DB, "invoice", { status: ["draft"] }),
    lines.length ? listAll<Student>(env.DB, "student", { ids: [...new Set(lines.map((l) => l.student_id))] }) : Promise.resolve([]),
    lines.length ? listAll<Enrol>(env.DB, "enrolment", { ids: lines.map((l) => l.enrolment_id) }) : Promise.resolve([]),
    listAll<Plan>(env.DB, "fee_plan"),
  ]);
  let skipped = 0;
  const toIssue: Rec<Inv>[] = [];
  const toCreate: FeeLine[] = [];
  for (const l of lines) {
    const draft = drafts.find((i) => i.data.link_id === l.enrolment_id && (i.data.items ?? []).some((it) => it.desc === l.desc));
    if (draft) {
      if (issue) toIssue.push(draft);
      else skipped++;
    } else if (l.state === "billed") skipped++;
    else toCreate.push(l);
  }
  const numbers = issue ? await reserveNumbers(env, date, toIssue.length + toCreate.length) : [];
  // Drafts made earlier for this month: issued today, numbered in order.
  const issued = toIssue.map((inv, i) => ({ ...inv, data: { ...inv.data, number: numbers[i]!, status: "issued", date, due_date: due } }));
  await bulkUpdate(env, "invoice", issued.map((i) => ({ id: i.id, data: i.data as unknown as Record<string, unknown> })));
  const made: { entity: string; id: string; data: Record<string, unknown> }[] = [];
  const enrolPatch: { id: string; data: Record<string, unknown> }[] = [];
  for (const [i, l] of toCreate.entries()) {
    const st = students.find((x) => x.id === l.student_id)!;
    const c = contactOf(st.data, date);
    const data: Record<string, unknown> = {
      ...(issue ? { number: numbers[toIssue.length + i] } : {}),
      party_entity: "student",
      party_id: st.id,
      party_name: c.name,
      party_phone: st.data.phone,
      link_id: l.enrolment_id,
      date,
      due_date: due,
      items: [{ desc: l.desc, hsn: s.fees.hsn, qty: l.qty, rate: l.rate, tax: s.fees.tax }],
      discount: l.discount,
      notes: l.sibling ? `${Math.round((l.discount / Math.max(1, l.rate * l.qty)) * 100)}% off for a brother or sister.` : "",
      paid: 0,
      status: issue ? "issued" : "draft",
    };
    made.push({ entity: "invoice", id: uid("inv_"), data });
    const e = enrols.find((x) => x.id === l.enrolment_id)!;
    const plan = plans.find((p) => p.id === e.data.plan_id);
    const months = plan?.data.kind === "quarterly" ? (plan.data.months ?? 3) : 1;
    const until = plan?.data.kind === "dropin" ? addMonths(`${month}-01`, -1).slice(0, 7) : addMonths(`${month}-01`, months - 1).slice(0, 7);
    enrolPatch.push({ id: e.id, data: { ...(e.data as unknown as Record<string, unknown>), billed_until: until > (e.data.billed_until || "") ? until : e.data.billed_until, renews_on: plan?.data.kind === "dropin" ? e.data.renews_on : `${nextYm(until)}-${pad2(s.fees.invoice_day)}` } });
  }
  await bulkInsert(env.DB, made, o.by);
  await bulkUpdate(env, "enrolment", enrolPatch);
  if (made.length || issued.length) await audit(env.DB, o.by, "fees", "invoice", null, `${formatMonth(month)} fees: ${made.length} ${issue ? "invoices" : "drafts"}${issued.length ? `, ${issued.length} drafts issued` : ""}`);
  const invoices = [...issued, ...(made.length ? await listAll<Inv>(env.DB, "invoice", { ids: made.map((x) => x.id) }) : [])];
  const sent = o.send ? await sendFees(env, invoices.filter((i) => i.data.status !== "draft"), month) : 0;
  return { month, created: made.length, issued: issued.length, skipped, total: invoices.reduce((t, i) => t + (i.amount ?? 0), 0), invoices, sent };
}

/** Each family's fee invoice on WhatsApp, through the "fees" workflow: the settings, the wording and the students read once. */
export async function sendFees(env: Env, invoices: Rec<Inv>[], month: string): Promise<number> {
  const list = invoices.filter((i) => i.data.party_phone);
  if (!list.length) return 0;
  const [brand, overrides, origin] = await Promise.all([brandOf(env), getSetting<Record<string, Partial<Record<string, string>>>>(env.DB, "templates", {}), originOf(env)]);
  const studentIds = [...new Set(list.filter((i) => i.data.party_entity === "student").map((i) => i.data.party_id))];
  const students = studentIds.length ? await listAll<Student>(env.DB, "student", { ids: studentIds }) : [];
  const links = !!env.LINK_SECRET && env.LINK_SECRET.length >= 16;
  const today = todayOf(env);
  const items: Outgoing[] = [];
  for (const inv of list) {
    const st = students.find((x) => x.id === inv.data.party_id) ?? null;
    const lang = st?.data.language === "hi" ? "hi" : "en";
    const vars = { name: firstName(inv.data.party_name), whose: st ? whoseOf(st.data, today) : "your", month: formatMonth(month), amount: money(inv.amount ?? 0), due: formatDate(inv.data.due_date, { noYear: true }), link: links ? `${origin}/p/invoice/${await linkToken(env, "invoice", inv.id)}` : "", studio: brand.name };
    items.push({ phone: inv.data.party_phone, name: inv.data.party_name, link: st ? { entity: "student", id: st.id } : undefined, text: render(P, "fee_invoice", lang, vars, overrides), template: { key: "fee_invoice", lang, vars } });
  }
  return sendBatch(env, "fees", `${formatMonth(month)} fees to ${items.length} ${items.length === 1 ? "family" : "families"}`, items);
}

/**
 * A family's monthly fees for dancers of these ages (and styles), the
 * second child on with the sibling discount. Each dancer is priced on the
 * monthly plan of the batch, of their style if one is given, with the
 * most dancers their age (a child within a year of it, an adult among the
 * adults): the plan most families at that age join. A to Z only breaks a
 * tie.
 */
export function familyQuote(w: World, kids: { age: number | null; style: string | null }[]): DanceQuote {
  type Kid = { age: number | null; style: string | null };
  const plans = w.plans.filter((p) => p.data.status !== "archived");
  const monthly = plans.filter((p) => p.data.kind === "monthly");
  const planOf = (b: Rec<Batch>) => plans.find((p) => p.id === b.data.plan_id && p.data.kind === "monthly") ?? null;
  const pick = (k: Kid): { plan: Rec<Plan>; batch: Rec<Batch> | null } | null => {
    // Dancers about this age: within a year of a child's age, any adult for an adult, any child when the age isn't known.
    const near = (st: Rec<Student>) => {
      const a = ageOf(st.data, w.today);
      if (k.age === null) return isMinor(st.data, w.today);
      return a !== null && (k.age >= 18 ? a >= 18 : Math.abs(a - k.age) <= 1);
    };
    const best = w.batches
      .filter((b) => b.data.status === "open" && (!k.style || b.data.style === k.style) && ageFits(b.data, k.age) && planOf(b))
      .map((b) => ({ b, near: (w.members.get(b.id) ?? []).filter(near).length, all: (w.members.get(b.id) ?? []).length }))
      .sort((x, y) => y.near - x.near || y.all - x.all || x.b.data.name.localeCompare(y.b.data.name))[0];
    if (best) return { plan: planOf(best.b)!, batch: best.b };
    const adult = k.age !== null && k.age >= 18;
    const plan = monthly.find((p) => (!k.style || !p.data.styles.length || p.data.styles.includes(k.style)) && (p.data.audience === "any" || p.data.audience === (adult ? "adults" : "kids"))) ?? monthly[0] ?? null;
    return plan ? { plan, batch: null } : null;
  };
  const rows = kids.map((k) => ({ k, ...pick(k) })).filter((r): r is { k: Kid; plan: Rec<Plan>; batch: Rec<Batch> | null } => !!r.plan);
  rows.sort((a, b) => b.plan.data.price - a.plan.data.price);
  const pct = w.s.fees.sibling_pct;
  const children = rows.filter((r) => r.k.age === null || r.k.age < 18).length;
  let seenChild = 0;
  const lines = rows.map((r) => {
    const child = r.k.age === null || r.k.age < 18;
    if (child) seenChild++;
    const off = child && seenChild > 1 && children > 1 && r.plan.data.sibling ? Math.round((r.plan.data.price * pct) / 100) : 0;
    const label = r.k.age === null ? "Your child" : r.k.age >= 18 ? "You" : `Your ${r.k.age}-year-old`;
    return {
      label: off ? `${label}, ${pct}% off` : label,
      age: r.k.age,
      plan: r.plan.data.name,
      batch: r.batch?.data.name ?? "",
      likely: !r.k.style && !!r.batch,
      price: { amount: r.plan.data.price, label: money(r.plan.data.price) },
      discount: off ? { amount: off, label: money(off) } : null,
      amount: { amount: r.plan.data.price - off, label: money(r.plan.data.price - off) },
    };
  });
  const total = lines.reduce((t, l) => t + l.amount.amount, 0);
  const reg = w.s.fees.registration * Math.max(1, lines.length);
  return { lines, monthly: { amount: total, label: money(total) }, registration: { amount: reg, label: money(reg) }, registration_note: w.s.fees.registration_note, first_free: plans.some((p) => p.data.kind === "trial") || w.s.trials.online };
}

// ---------- Choreography ----------

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const numWord = (n: number) => WORDS[n] ?? String(n);
const capFirst = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
export const CHOREO_LABEL: Record<string, string> = { sangeet: "Sangeet", first_dance: "Couple's first dance", wedding: "Wedding performance", other: "Choreography" };

/** The estimate from the studio's packages: the package, then extra songs and sessions at the settings' rates. */
export function choreoEstimate(s: DanceSettings, f: { kind: string | null; dancers: number | null; songs: number | null; sessions: number | null; date: string | null; weeks: number | null; location: string | null }, today: string): DanceChoreoEstimate {
  const kind = f.kind === "first_dance" ? "first_dance" : f.kind === "wedding" ? "wedding" : f.kind === "other" ? "other" : "sangeet";
  const pkgs = s.choreo.packages;
  const pkg = pkgs.find((p) => p.kind === kind) ?? (kind === "wedding" ? pkgs.find((p) => p.kind === "sangeet") : undefined) ?? pkgs[0] ?? { id: "custom", name: "Choreography", kind: "other" as const, songs: 1, sessions: 1, price: 0, about: "" };
  const songs = Math.max(f.songs ?? pkg.songs, 1);
  const sessions = Math.max(f.sessions ?? pkg.sessions, 1);
  const extraSongs = Math.max(0, songs - pkg.songs);
  const extraSessions = Math.max(0, sessions - pkg.sessions);
  const lines = [{ label: `${pkg.name}: ${pkg.songs === 1 ? "1 song" : `up to ${pkg.songs} songs`}, ${pkg.sessions} sessions`, amount: { amount: pkg.price, label: money(pkg.price) } }];
  if (extraSongs) lines.push({ label: `${plural(extraSongs, "extra song")} at ${money(s.choreo.extra_song)}`, amount: { amount: extraSongs * s.choreo.extra_song, label: money(extraSongs * s.choreo.extra_song) } });
  if (extraSessions) lines.push({ label: `${plural(extraSessions, "extra session")} at ${money(s.choreo.extra_session)}`, amount: { amount: extraSessions * s.choreo.extra_session, label: money(extraSessions * s.choreo.extra_session) } });
  const total = lines.reduce((t, l) => t + l.amount.amount, 0);
  const days = f.date ? daysBetween(today, f.date) : null;
  const weeks = f.weeks ?? (days !== null && days > 0 ? Math.max(1, Math.round(days / 7)) : null);
  const perWeek = weeks ? Math.ceil(sessions / weeks) : null;
  const pace = weeks && perWeek ? `${capFirst(numWord(sessions))} ${sessions === 1 ? "session" : "sessions"} in ${numWord(weeks)} ${weeks === 1 ? "week" : "weeks"} is ${perWeek === 1 ? "one" : numWord(perWeek)} a week, the last one a full run-through.` : "";
  const notes: string[] = [];
  if (perWeek && perWeek > 3) notes.push("That's a lot of sessions a week: the studio may suggest fewer songs or an extra session on a weekend.");
  if (days !== null && days >= 0 && days < 14) notes.push("That's soon. The studio will confirm it can fit every session in first.");
  if ((f.dancers ?? 0) > 15) notes.push("With more than 15 dancers, the choreographer may teach in two groups.");
  if (s.choreo.note) notes.push(s.choreo.note);
  return {
    kind,
    kind_label: CHOREO_LABEL[kind] ?? "Choreography",
    package: { id: pkg.id, name: pkg.name, songs: pkg.songs, sessions: pkg.sessions, price: { amount: pkg.price, label: money(pkg.price) }, about: pkg.about },
    dancers: f.dancers,
    songs,
    sessions,
    extra_songs: extraSongs,
    extra_sessions: extraSessions,
    lines,
    total: { amount: total, label: money(total) },
    date: f.date,
    date_label: f.date ? formatDate(f.date, { weekday: true, long: true }) : "",
    weeks,
    pace,
    location: f.location === "home" ? "At your home" : f.location === "studio" ? "At the studio" : f.location === "venue" ? "At the venue" : null,
    notes,
  };
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

// ---------- Rooms: free times and clashes ----------

export interface Busy {
  room: string;
  start: string;
  end: string;
  what: string;
  /** The hire or private lesson it is, so a booking never clashes with itself. */
  id?: string;
}

/** Everything using the studio's rooms on a date: classes, private lessons, hires, rehearsals and choreography at the studio. */
export async function busyOn(env: Env, date: string, w?: World): Promise<Busy[]> {
  const world = w ?? (await worldOf(env, date, date));
  const [hires, lessons, shows, choreo] = await Promise.all([
    listAll<Hire>(env.DB, "hire", { from: date, to: date, status: ["booked", "done"] }),
    listAll<Lesson>(env.DB, "private_lesson", { from: date, to: date, status: ["booked", "done"] }),
    listAll<Show>(env.DB, "show", { notStatus: ["cancelled", "done"] }),
    listAll<Choreo>(env.DB, "choreo", { status: ["confirmed"] }),
  ]);
  const room = (name: string) => world.s.rooms.find((r) => r.name.toLowerCase() === name.trim().toLowerCase() || r.id === name.trim())?.id ?? null;
  const out: Busy[] = [];
  for (const x of sessionsOf(world, date, date)) if (runs(x)) out.push({ room: x.room, start: x.start, end: x.end, what: x.batch });
  for (const h of hires) out.push({ room: h.data.room, start: h.data.start, end: h.data.end, what: `A studio hire (${h.data.purpose || h.data.name})`, id: h.id });
  for (const l of lessons) if (l.data.room) out.push({ room: l.data.room, start: l.data.start, end: l.data.end, what: `A private lesson (${l.data.name})`, id: l.id });
  for (const s of shows) for (const r of s.data.rehearsals ?? []) if (r.date === date && room(r.place)) out.push({ room: room(r.place)!, start: r.start, end: r.end, what: `${s.data.name} rehearsal` });
  for (const c of choreo) for (const x of c.data.schedule ?? []) if (x.date === date && x.start && x.end && c.data.location === "studio" && room(x.place || "")) out.push({ room: room(x.place)!, start: x.start, end: x.end, what: `${CHOREO_LABEL[c.data.kind] ?? "Choreography"}: ${c.data.customer}` });
  return out;
}

/** What a booking would clash with in a room, or null. `self` is the booking being changed. */
export async function clashIn(env: Env, roomId: string, date: string, start: string, end: string, self: string | null = null): Promise<string | null> {
  const a = minutesOf(start);
  const z = minutesOf(end);
  const hit = (await busyOn(env, date)).find((b) => b.room === roomId && (!self || b.id !== self) && minutesOf(b.start) < z && a < minutesOf(b.end));
  return hit ? `${hit.what} is in that room from ${timeRange(hit.start, hit.end)}.` : null;
}

/** Free stretches of an hour or more in each room on a date, inside opening hours. */
export async function freeTimes(env: Env, date: string): Promise<{ room: { id: string; name: string; rate: number }; free: { start: string; end: string; label: string }[] }[]> {
  const w = await worldOf(env, date, date);
  const holiday = w.s.holidays.find((h) => h.date <= date && date <= (h.end || h.date));
  const open = holiday ? [] : (w.s.hours[weekdayKey(date)] ?? []);
  const busy = await busyOn(env, date, w);
  const now = nowOf(env);
  return w.s.rooms.map((r) => {
    const taken = busy.filter((b) => b.room === r.id).map((b) => [minutesOf(b.start), minutesOf(b.end)] as const).sort((x, y) => x[0] - y[0]);
    const free: { start: string; end: string; label: string }[] = [];
    for (const [o, c] of open) {
      let at = minutesOf(o);
      if (date === now.date) at = Math.max(at, Math.ceil((minutesOf(now.time) + 1) / 30) * 30);
      const close = minutesOf(c);
      for (const [x, y] of taken) {
        if (y <= at || x >= close) continue;
        if (x - at >= 60) free.push({ start: hhmm(at), end: hhmm(x), label: timeRange(hhmm(at), hhmm(x)) });
        at = Math.max(at, y);
      }
      if (close - at >= 60) free.push({ start: hhmm(at), end: hhmm(close), label: timeRange(hhmm(at), hhmm(close)) });
    }
    return { room: { id: r.id, name: r.name, rate: r.hire_rate }, free };
  });
}

/** Hours between two times, for hire and private lesson prices. */
export const hoursBetween = (start: string, end: string) => Math.max(0, minutesOf(end) - minutesOf(start)) / 60;

// ---------- Instructor pay ----------

export interface PayRow {
  instructor_id: string;
  instructor: string;
  basis: "per_class" | "share" | "none";
  rate: number;
  share_pct: number;
  classes: number;
  sessions: { date: string; batch: string; start: string }[];
  extras: { private_lessons: number; choreo_sessions: number };
  /** Fees collected in the month for their batches (for a share). */
  fees: number;
  amount: number;
  basis_label: string;
  recorded: { id: string; amount: number; status: string; paid_on: string } | null;
}

/** What each instructor is owed for a month: classes taught (covers go to whoever took them) or a share of the fees collected for their batches. */
export async function payoutsFor(env: Env, month: string): Promise<PayRow[]> {
  const first = `${month}-01`;
  const last = lastDayOfMonth(month);
  const w = await worldOf(env, first, last);
  const now = w.now;
  const taught = sessionsOf(w, first, last).filter((x) => runs(x) && finished(x, now));
  const [lessons, choreo, payments, recorded] = await Promise.all([
    listAll<Lesson>(env.DB, "private_lesson", { from: first, to: last, status: ["done"] }),
    listAll<Choreo>(env.DB, "choreo", { status: ["confirmed", "done"] }),
    listAll<Pay>(env.DB, "payment", { from: first, to: last }),
    listAll<{ instructor_id: string; month: string; amount: number; status: string; paid_on: string }>(env.DB, "payout", { match: { month } }),
  ]);
  const invoices = payments.length ? await listAll<Inv>(env.DB, "invoice", { ids: [...new Set(payments.map((p) => p.data.invoice_id))] }) : [];
  const enrols = invoices.length ? await listAll<Enrol>(env.DB, "enrolment", { ids: [...new Set(invoices.map((i) => i.data.link_id).filter(Boolean))] }) : [];
  const feesFor = (instructorId: string) => {
    let sum = 0;
    for (const p of payments) {
      const inv = invoices.find((i) => i.id === p.data.invoice_id);
      const e = inv ? enrols.find((x) => x.id === inv.data.link_id) : undefined;
      if (!e) continue;
      const bs = (e.data.batches ?? []).map((id) => w.batches.find((b) => b.id === id)).filter((b): b is Rec<Batch> => !!b);
      if (!bs.length) continue;
      sum += Math.round((p.data.amount * bs.filter((b) => b.data.instructor_id === instructorId).length) / bs.length);
    }
    return sum;
  };
  return w.instructors
    .filter((i) => i.data.status !== "left" || taught.some((x) => x.instructor_id === i.id))
    .map((i) => {
      const basis = i.data.pay_basis === "none" ? "none" : i.data.pay_basis === "share" ? "share" : i.data.pay_basis === "per_class" ? "per_class" : w.s.payouts.basis;
      const mine = taught.filter((x) => x.instructor_id === i.id);
      const pl = w.s.payouts.extras ? lessons.filter((l) => l.data.instructor_id === i.id).length : 0;
      const cs = w.s.payouts.extras ? choreo.filter((c) => c.data.instructor_id === i.id).flatMap((c) => (c.data.schedule ?? []).filter((x) => x.date >= first && x.date <= last && (x.done || x.date < now.date))).length : 0;
      const rate = i.data.per_class ?? w.s.payouts.per_class;
      const share = i.data.share_pct ?? w.s.payouts.share_pct;
      const fees = basis === "share" ? feesFor(i.id) : 0;
      const classes = mine.length + pl + cs;
      const amount = basis === "none" ? 0 : basis === "share" ? Math.round((fees * share) / 100) + (pl + cs) * rate : classes * rate;
      const rec = recorded.find((r) => r.data.instructor_id === i.id);
      return {
        instructor_id: i.id,
        instructor: i.data.name,
        basis,
        rate,
        share_pct: share,
        classes,
        sessions: mine.map((x) => ({ date: x.date, batch: x.batch, start: x.start })),
        extras: { private_lessons: pl, choreo_sessions: cs },
        fees,
        amount,
        // Private lessons and choreography sessions are named, not folded into "classes", so the count matches the timetable.
        basis_label:
          basis === "none"
            ? "Not paid per class"
            : basis === "share"
              ? `${share}% of ${money(fees)} in fees${pl + cs ? `, and ${andList([pl ? plural(pl, "private lesson") : "", cs ? plural(cs, "choreography session") : ""].filter(Boolean))} at ${money(rate)}` : ""}`
              : `${andList([`${mine.length} ${mine.length === 1 ? "class" : "classes"}`, pl ? plural(pl, "private lesson") : "", cs ? plural(cs, "choreography session") : ""].filter(Boolean))} at ${money(rate)}`,
        recorded: rec ? { id: rec.id, amount: rec.data.amount, status: rec.data.status, paid_on: rec.data.paid_on } : null,
      };
    });
}

// ---------- Small things the rest uses ----------

/** The open fee invoices (issued, part paid) of these students, oldest first. */
export async function openInvoices(env: Env, studentIds: string[]): Promise<Rec<Inv>[]> {
  if (!studentIds.length) return [];
  return (await listAll<Inv>(env.DB, "invoice", { parents: studentIds, status: ["issued", "part_paid"], sort: "day" })).filter((i) => (i.amount ?? 0) - (i.data.paid ?? 0) > 0);
}

/** What's left to pay on an invoice. */
export const leftOn = (inv: Rec<Inv>) => (inv.data.status === "draft" || inv.data.status === "cancelled" ? 0 : Math.max(0, (inv.amount ?? 0) - (inv.data.paid ?? 0)));

/** "₹3,000 for December 2026, due by 5 Dec" (or "was due on 5 Dec" once it's late). */
export function invoiceWords(inv: Rec<Inv>, today: string): string {
  const what = itemWords(inv.data.items?.[0]?.desc ?? "");
  const late = inv.data.due_date < today;
  return `${money(leftOn(inv))}${what ? ` for ${what}` : ""}, ${late ? "was due on" : "due by"} ${formatDate(inv.data.due_date, { noYear: true })}`;
}

/** What an invoice is for, in a sentence: "December 2026 (Bollywood kids)", "the exam fee", "the costume for Street medley". */
export function itemWords(desc: string): string {
  const d = desc.replace(/ \([^)]*\)$/, "");
  const m = /^[^:]+: (.+), ((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4}(?: to [A-Za-z]+ \d{4})?)$/.exec(d);
  if (m) return `${m[2]} (${m[1]})`;
  if (/exam fee/i.test(d)) return "the exam fee";
  if (/^Costume for /.test(d)) return `the costume for ${d.slice(12).replace(/, .*$/, "")}`;
  if (/^Registration/.test(d)) return "registration";
  return /^[A-Z][a-z]+ [a-z]/.test(d) ? d[0]!.toLowerCase() + d.slice(1) : d;
}

export { formatTime, roomOf };
