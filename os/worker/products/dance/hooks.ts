// Dance OS's rules for generic writes (/api/r/<entity>): batches keep to
// the studio's styles, levels and rooms; a child always has a parent or
// guardian to message; a batch can't take more students than its places;
// free trials go only into classes with a free place; rooms can't be
// double-booked for hire or private lessons; choreography bookings get a
// price from the packages when none is given.

import type { Me } from "../../../shared/api.ts";
import type { Rec } from "../../../shared/schema.ts";
import { addDays } from "../../../shared/dates.ts";
import { createRec, deleteRec, getRec, listAll, mustGet, updateRec } from "../../db.ts";
import { todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, HttpError } from "../../http.ts";
import type { Hooks } from "../../hooks.ts";
import { bookTrial, choreoEstimate, clashIn, closeEnrolment, createEnrolment, hoursBetween } from "./ops.ts";
import { ageOf, batchesOf, danceSettings, sessionAt, worldOf, type Batch, type Choreo, type Hire, type Lesson, type Show, type ShowItem, type Student, type Trial } from "./core.ts";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const s_ = (v: unknown) => (typeof v === "string" ? v : "");

async function checkBatch(env: Env, d: Record<string, unknown>, id: string | null): Promise<Record<string, unknown>> {
  const s = await danceSettings(env);
  const out = { ...d };
  const style = s_(d.style).trim();
  const st = s.styles.find((x) => x.id === style || x.label.toLowerCase() === style.toLowerCase());
  if (!st) throw bad(`Choose a style from Settings: ${s.styles.map((x) => x.label).join(", ")}.`, "style");
  out.style = st.id;
  const level = s_(d.level).trim();
  if (level) {
    const lv = s.levels.find((x) => x.id === level || x.label.toLowerCase() === level.toLowerCase());
    if (!lv) throw bad(`Choose a level from Settings: ${s.levels.map((x) => x.label).join(", ")}.`, "level");
    out.level = lv.id;
  }
  const room = s_(d.room).trim();
  const r = s.rooms.find((x) => x.id === room || x.name.toLowerCase() === room.toLowerCase());
  if (!r) throw bad(`Choose a room from Settings: ${s.rooms.map((x) => x.name).join(", ")}.`, "room");
  out.room = r.id;
  const slots = Array.isArray(d.slots) ? (d.slots as { day?: string; start?: string; end?: string }[]) : [];
  if (!slots.length) throw bad("Add the days and times the batch meets.", "slots");
  for (const x of slots) if (!TIME.test(String(x.start)) || !TIME.test(String(x.end)) || String(x.start) >= String(x.end)) throw bad("Each class needs a start before its end, like 16:30 to 17:30.", "slots");
  const lo = d.age_min === null || d.age_min === undefined || d.age_min === "" ? null : Number(d.age_min);
  const hi = d.age_max === null || d.age_max === undefined || d.age_max === "" ? null : Number(d.age_max);
  if (lo !== null && hi !== null && hi < lo) throw bad("The upper age must be the same as or more than the lower one.", "age_max");
  if (typeof d.instructor_id === "string" && d.instructor_id) await mustGet(env.DB, d.instructor_id, "instructor");
  if (id && typeof d.capacity === "number") {
    const n = (await listAll<Student>(env.DB, "student", { status: ["active", "trial"] })).filter((x) => batchesOf(x.data).includes(id)).length;
    if (d.capacity < n) throw new HttpError(409, `The batch has ${n} students, so it needs at least ${n} places.`, "capacity");
  }
  return out;
}

async function checkStudent(env: Env, d: Record<string, unknown>, cur: Rec<Student> | null): Promise<Record<string, unknown>> {
  const out = { ...d };
  const today = todayOf(env);
  const merged = { ...(cur?.data ?? {}), ...d } as Student;
  const age = ageOf(merged, today);
  if (age !== null && age < 18 && !s_(merged.guardian_name).trim()) throw bad("Add a parent or guardian for anyone under 18: they're who we message.", "guardian_name");
  if (age !== null && age < 18 && !s_(merged.phone)) throw bad("Add the parent's or guardian's mobile number.", "phone");
  if ("batches" in d) {
    const ids = Array.isArray(d.batches) ? [...new Set((d.batches as unknown[]).filter((x): x is string => typeof x === "string" && !!x))] : [];
    if (ids.length > 12) throw bad("That's too many batches for one student.", "batches");
    const w = await worldOf(env, today, today);
    const before = cur ? batchesOf(cur.data) : [];
    const s = w.s;
    const styles = new Set<string>(Array.isArray(merged.styles) ? merged.styles : []);
    for (const id of ids) {
      const b = w.batches.find((x) => x.id === id);
      if (!b) throw bad("One of those batches doesn't exist.", "batches");
      if (!before.includes(id)) {
        const n = (w.members.get(id) ?? []).length;
        if (n >= b.data.capacity) throw new HttpError(409, `${b.data.name} is full (${n} of ${b.data.capacity}).`, "batches");
      }
      styles.add(s.styles.find((x) => x.id === b.data.style)?.label ?? b.data.style);
    }
    out.batches = ids;
    if (!("styles" in d)) out.styles = [...styles];
  }
  if (cur && d.status === "left" && cur.data.status !== "left") out.left_on = today;
  if (cur && d.status && d.status !== "left" && cur.data.status === "left") out.left_on = "";
  return out;
}

async function priceHire(env: Env, d: Record<string, unknown>, id: string | null): Promise<Record<string, unknown>> {
  const s = await danceSettings(env);
  const out = { ...d };
  const room = s.rooms.find((r) => r.id === d.room || r.name.toLowerCase() === s_(d.room).toLowerCase());
  if (!room) throw bad(`Choose a room: ${s.rooms.map((r) => r.name).join(", ")}.`, "room");
  out.room = room.id;
  if (!TIME.test(s_(d.start)) || !TIME.test(s_(d.end)) || s_(d.start) >= s_(d.end)) throw bad("The hire needs a start before its end.", "end");
  if (["booked", "done", undefined, ""].includes(d.status as string)) {
    const clash = await clashIn(env, room.id, s_(d.date), s_(d.start), s_(d.end), id);
    if (clash) throw new HttpError(409, `That clashes: ${clash}`, "start");
  }
  if (d.price === null || d.price === undefined || d.price === "") out.price = Math.round(room.hire_rate * hoursBetween(s_(d.start), s_(d.end)));
  return out;
}

async function priceLesson(env: Env, d: Record<string, unknown>, id: string | null): Promise<Record<string, unknown>> {
  const s = await danceSettings(env);
  const out = { ...d };
  if (!TIME.test(s_(d.start)) || !TIME.test(s_(d.end)) || s_(d.start) >= s_(d.end)) throw bad("The lesson needs a start before its end.", "end");
  if (s_(d.room)) {
    const room = s.rooms.find((r) => r.id === d.room || r.name.toLowerCase() === s_(d.room).toLowerCase());
    if (!room) throw bad(`Choose a room: ${s.rooms.map((r) => r.name).join(", ")}.`, "room");
    out.room = room.id;
    if (d.status !== "cancelled") {
      const clash = await clashIn(env, room.id, s_(d.date), s_(d.start), s_(d.end), id);
      if (clash) throw new HttpError(409, `That clashes: ${clash}`, "start");
    }
  }
  if (d.price === null || d.price === undefined || d.price === "") out.price = Math.round(s.private_rate * hoursBetween(s_(d.start), s_(d.end)));
  if (typeof d.student_id === "string" && d.student_id) {
    const st = await getRec<Student>(env.DB, d.student_id, "student");
    if (st) {
      out.name ||= st.data.name;
      out.phone ||= st.data.phone;
    }
  }
  return out;
}

async function priceChoreo(env: Env, d: Record<string, unknown>): Promise<Record<string, unknown>> {
  const out = { ...d };
  if (d.price === null || d.price === undefined || d.price === "") {
    const s = await danceSettings(env);
    const e = choreoEstimate(s, { kind: s_(d.kind) || "sangeet", dancers: typeof d.dancers === "number" ? d.dancers : null, songs: typeof d.songs === "number" ? d.songs : null, sessions: typeof d.sessions === "number" ? d.sessions : null, date: s_(d.event_date) || null, weeks: null, location: s_(d.location) || null }, todayOf(env));
    out.price = e.total.amount;
    out.package ||= e.package.id;
    out.songs ??= e.songs;
    out.sessions ??= e.sessions;
  }
  return out;
}

export const danceHooks: Record<string, Hooks> = {
  batch: {
    create: async (env, data, u) => createRec(env.DB, "batch", await checkBatch(env, data, null), { user: u.id }),
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Batch>(env.DB, id, "batch");
      const merged = await checkBatch(env, { ...cur.data, ...patch }, id);
      const out: Record<string, unknown> = { ...patch };
      for (const k of ["style", "level", "room"]) if (k in patch || k === "style") out[k] = merged[k];
      return updateRec(env.DB, "batch", id, out, { user: u.id });
    },
  },
  student: {
    create: async (env, data, u) => createRec(env.DB, "student", await checkStudent(env, { start_date: todayOf(env), ...data }, null), { user: u.id }),
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Student>(env.DB, id, "student");
      const out = await checkStudent(env, patch, cur);
      const rec = await updateRec(env.DB, "student", id, out, { user: u.id });
      // Someone who leaves stops being billed.
      if (patch.status === "left" && cur.data.status !== "left") for (const e of await listAll(env.DB, "enrolment", { parent: id, status: ["active", "paused"] })) await closeEnrolment(env, e.id, "ended", u.id);
      return rec;
    },
  },
  enrolment: {
    // A generic create sets up the enrolment without billing; POST /api/dance/enrolments bills the first month and registration.
    create: async (env, data, u) => (await createEnrolment(env, { student_id: s_(data.student_id), plan_id: s_(data.plan_id), batches: Array.isArray(data.batches) ? (data.batches as string[]) : [], start: s_(data.start), sibling: typeof data.sibling === "boolean" ? data.sibling : undefined, discount_pct: typeof data.discount_pct === "number" ? data.discount_pct : null, price: typeof data.price === "number" ? data.price : null, bill: false, notes: s_(data.notes) }, u.id)).enrolment,
    update: async (env, id, patch, u) => {
      const { status, ...rest } = patch;
      let rec: Rec<unknown> = Object.keys(rest).length ? await updateRec(env.DB, "enrolment", id, rest, { user: u.id }) : await mustGet(env.DB, id, "enrolment");
      if (status === "ended" || status === "paused") rec = await closeEnrolment(env, id, status, u.id);
      else if (status) rec = await updateRec(env.DB, "enrolment", id, { status }, { user: u.id });
      return rec;
    },
  },
  trial: {
    create: async (env, data, u) => (await bookTrial(env, { name: s_(data.name), phone: s_(data.phone), child_name: s_(data.child_name), age: typeof data.age === "number" ? data.age : null, batch_id: s_(data.batch_id), date: s_(data.date), source: s_(data.source) || "walk_in", notes: s_(data.notes) }, u.id)).trial,
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Trial>(env.DB, id, "trial");
      const moved = ("batch_id" in patch && patch.batch_id !== cur.data.batch_id) || ("date" in patch && patch.date !== cur.data.date);
      if (moved) {
        const w = await worldOf(env, s_(patch.date) || cur.data.date, s_(patch.date) || cur.data.date);
        const x = sessionAt(w, s_(patch.batch_id) || cur.data.batch_id, s_(patch.date) || cur.data.date);
        if (!x || x.status === "cancelled" || x.status === "holiday") throw bad("That batch doesn't have a class on that day.", "date");
        if (x.free <= 0) throw new HttpError(409, `${x.batch} is full that day.`, "date");
        return updateRec(env.DB, "trial", id, { ...patch, time: x.start, style: w.batches.find((b) => b.id === x.batch_id)?.data.style ?? cur.data.style, follow_up: addDays(x.date, 1) }, { user: u.id });
      }
      return updateRec(env.DB, "trial", id, patch, { user: u.id });
    },
  },
  class_change: {
    create: async (env, data, u) => {
      const date = s_(data.date);
      const w = await worldOf(env, date, date);
      const x = sessionAt(w, s_(data.batch_id), date);
      if (!x) throw bad("That batch doesn't meet on that day.", "date");
      if (data.kind === "cover" && !s_(data.cover_id)) throw bad("Choose who takes the class.", "cover_id");
      if (data.kind === "moved" && !s_(data.room) && !(TIME.test(s_(data.start)) && TIME.test(s_(data.end)))) throw bad("Give the new time or the new room.", "start");
      const dup = w.changes.find((c) => c.data.batch_id === x.batch_id && c.data.date === date);
      if (dup) throw new HttpError(409, "That class already has a change. Edit that one instead.");
      if (s_(data.room)) {
        const room = w.s.rooms.find((r) => r.id === data.room || r.name.toLowerCase() === s_(data.room).toLowerCase());
        if (!room) throw bad("Choose a room from Settings.", "room");
        data = { ...data, room: room.id };
      }
      return createRec(env.DB, "class_change", data, { user: u.id });
    },
  },
  hire: {
    create: async (env, data, u) => createRec(env.DB, "hire", await priceHire(env, data, null), { user: u.id }),
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Hire>(env.DB, id, "hire");
      const merged = { ...cur.data, ...patch } as unknown as Record<string, unknown>;
      const touched = ["room", "date", "start", "end", "status"].some((k) => k in patch);
      const out = touched ? await priceHire(env, { ...merged, price: "price" in patch ? patch.price : cur.data.price }, id) : merged;
      return updateRec(env.DB, "hire", id, { ...patch, room: out.room, price: out.price }, { user: u.id });
    },
  },
  private_lesson: {
    create: async (env, data, u) => createRec(env.DB, "private_lesson", await priceLesson(env, data, null), { user: u.id }),
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Lesson>(env.DB, id, "private_lesson");
      const out = await priceLesson(env, { ...cur.data, ...patch, price: "price" in patch ? patch.price : cur.data.price } as unknown as Record<string, unknown>, id);
      return updateRec(env.DB, "private_lesson", id, { ...patch, room: out.room, price: out.price }, { user: u.id });
    },
  },
  choreo: {
    create: async (env, data, u) => createRec(env.DB, "choreo", await priceChoreo(env, data), { user: u.id }),
    update: async (env, id, patch, u) => {
      const cur = await mustGet<Choreo>(env.DB, id, "choreo");
      const changes = ["kind", "songs", "sessions"].some((k) => k in patch);
      const out = changes && !("price" in patch) ? await priceChoreo(env, { ...cur.data, ...patch, price: null } as unknown as Record<string, unknown>) : patch;
      return updateRec(env.DB, "choreo", id, changes && !("price" in patch) ? { ...patch, price: out.price } : patch, { user: u.id });
    },
  },
  show_entry: {
    create: async (env, data, u) => {
      const item = await mustGet<ShowItem>(env.DB, s_(data.item_id), "show_item");
      const show = await mustGet<Show>(env.DB, item.data.show_id, "show");
      await mustGet(env.DB, s_(data.student_id), "student");
      const dup = (await listAll(env.DB, "show_entry", { parent: show.id, match: { item_id: item.id, student_id: s_(data.student_id) } }))[0];
      if (dup) return dup;
      return createRec(env.DB, "show_entry", { ...data, show_id: show.id, costume_fee: typeof data.costume_fee === "number" ? data.costume_fee : (item.data.costume_fee ?? show.data.costume_fee ?? 0) }, { user: u.id });
    },
  },
  attendance: {
    create: async (env, data, u) => {
      await mustGet(env.DB, s_(data.student_id), "student");
      await mustGet(env.DB, s_(data.batch_id), "batch");
      return createRec(env.DB, "attendance", data, { user: u.id });
    },
    remove: async (env, id, u: Me) => {
      const a = await mustGet<{ makeup_for: string; status: string }>(env.DB, id, "attendance");
      await deleteRec(env.DB, "attendance", id, { user: u.id });
      if (a.data.makeup_for) {
        const credit = await getRec<{ used_by: string }>(env.DB, a.data.makeup_for, "attendance");
        if (credit?.data.used_by === id) await updateRec(env.DB, "attendance", credit.id, { used_by: "" }, { user: u.id, quiet: true });
      }
    },
  },
};
