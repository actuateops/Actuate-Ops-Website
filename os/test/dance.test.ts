// Dance OS: the Laya demo, the back office's API, roles, the WhatsApp
// pipeline through to approval, the website's assistant and trial booking,
// a student's own page, the jobs and the reading rules. Dates come from
// the demo itself, so these pass on any day.

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Boot, QueueItem } from "../shared/api.ts";
import type { Rec } from "../shared/schema.ts";
import { readDance } from "../shared/products/dance/read.ts";
import { DEFAULT_DANCE } from "../worker/products/dance/core.ts";
import { PHONES } from "../worker/products/dance/seed.ts";

const { env } = makeEnv("dance");
const b = browser(env);
const STYLES = DEFAULT_DANCE.styles;

type Session = { batch_id: string; batch: string; date: string; start: string; end: string; status: string; instructor_id: string; free: number; enrolled: number; marked: number };
type Item = QueueItem & { draft?: string };

async function queue(): Promise<Item[]> {
  return (await b.get<{ items: Item[] }>("/api/queue")).json.items;
}

describe("Dance OS demo: Laya Dance Studio", () => {
  let boot: Boot;
  beforeAll(async () => {
    boot = (await b.get<Boot>("/api/boot")).json;
    await b.as("owner");
  });

  it("seeds the studio, its team and about 120 students", async () => {
    expect(boot.brand.name).toBe("Laya Dance Studio");
    expect(boot.demoUsers?.map((u) => `${u.role}:${u.name}`)).toEqual(["owner:Tanvi Shah", "instructor:Arjun Fernandes", "frontdesk:Riya Fernandes"]);
    const students = await b.get<{ total: number }>("/api/r/student?limit=1");
    expect(students.json.total).toBeGreaterThanOrEqual(110);
    const batches = await b.get<{ items: Rec<{ name: string }>[] }>("/api/r/batch");
    expect(batches.json.items.map((x) => x.data.name).sort()).toEqual(["Bharatanatyam", "Bollywood adults", "Bollywood juniors", "Bollywood kids", "Contemporary", "Dance fitness", "Hip-hop", "Kathak", "Salsa"]);
    const settings = await b.get<{ dance: { rooms: { name: string; hire_rate: number }[]; fees: { registration: number; sibling_pct: number; due_day: number } } }>("/api/admin/settings");
    expect(settings.json.dance.rooms.map((r) => `${r.name} ${r.hire_rate}`)).toEqual(["Studio A 120000", "Studio B 80000"]);
    expect(settings.json.dance.fees).toMatchObject({ registration: 100000, sibling_pct: 10, due_day: 5 });
  });

  it("answers Today for the owner, with money", async () => {
    const t = await b.get<{ today: string; scope: string; sessions: Session[]; fees: { billed: number; overdue: { count: number } }; show: { name: string; days_to_go: number } }>("/api/dance/today");
    expect(t.status, t.text).toBe(200);
    expect(t.json.scope).toBe("all");
    expect(t.json.fees.billed).toBeGreaterThan(0);
    expect(t.json.show?.name).toMatch(/Rang|Championship/);
  });

  it("derives the week's sessions from the batches, with holidays and changes", async () => {
    const t = await b.get<{ from: string; to: string; sessions: Session[]; holidays: { name: string }[] }>(`/api/dance/timetable?from=${boot.today}&days=14`);
    expect(t.status, t.text).toBe(200);
    const kids = t.json.sessions.filter((x) => x.batch === "Bollywood kids");
    expect(kids.length).toBeGreaterThanOrEqual(3);
    expect(kids.every((x) => ["16:30"].includes(x.start))).toBe(true);
    expect(t.json.sessions.some((x) => x.status === "holiday")).toBe(true);
    const contemporary = await b.get<{ sessions: Session[] }>(`/api/dance/timetable?from=${boot.today}&days=21&batch=bat_contemp`);
    expect(contemporary.json.sessions.some((x) => x.status === "cancelled")).toBe(true);
  });

  it("takes a roll call, with make-up credits for missed classes", async () => {
    const recent = await b.get<{ sessions: (Session & { done: boolean })[] }>("/api/dance/attendance");
    const x = recent.json.sessions.find((s) => s.done && s.batch === "Hip-hop") ?? recent.json.sessions.find((s) => s.done)!;
    const roll = await b.get<{ students: { id: string; attendance: { status: string } | null }[]; can_mark: boolean }>(`/api/dance/sessions/${x.batch_id}/${x.date}`);
    expect(roll.status, roll.text).toBe(200);
    expect(roll.json.can_mark).toBe(true);
    const st = roll.json.students[0]!;
    const put = await b.put<{ students: { id: string; attendance: { status: string } | null }[] }>(`/api/dance/sessions/${x.batch_id}/${x.date}`, { marks: [{ student_id: st.id, status: "excused", note: "School trip" }] });
    expect(put.status, put.text).toBe(200);
    expect(put.json.students.find((s) => s.id === st.id)?.attendance?.status).toBe("excused");
    const detail = await b.get<{ attendance: { recent: { status: string; note: string }[] } }>(`/api/dance/students/${st.id}`);
    expect(detail.json.attendance.recent.some((r) => r.status === "excused" && r.note === "School trip")).toBe(true);
    const future = await b.get<{ sessions: Session[] }>(`/api/dance/timetable?from=${boot.today}&days=14`);
    const later = future.json.sessions.find((s) => s.date > recent.json.sessions[0]!.date && s.status === "on")!;
    const early = await b.put(`/api/dance/sessions/${later.batch_id}/${later.date}`, { marks: [] });
    expect(early.status).toBe(409);
  });

  it("enrols a student with the first month's invoice, the registration fee and the sibling discount", async () => {
    const kids = await b.get<{ items: Rec<{ name: string; phone: string; guardian_name: string }>[] }>(`/api/r/student?q=mehta`);
    const anaya = kids.json.items.find((s) => s.data.name === "Anaya Mehta")!;
    const enrol = await b.get<{ items: Rec<{ sibling: boolean; discount_pct: number }>[] }>(`/api/r/enrolment?parent=${anaya.id}`);
    expect(enrol.json.items[0]?.data).toMatchObject({ sibling: true, discount_pct: 10 });
    const plans = await b.get<{ items: Rec<{ name: string; kind: string }>[] }>("/api/r/fee_plan");
    const monthly = plans.json.items.find((p) => p.data.name === "Two classes a week")!;
    const kid = await b.post<Rec>("/api/r/student", { name: "Test Child", age: 8, phone: "9876500101" });
    expect(kid.status).toBe(400);
    const made = await b.post<Rec>("/api/r/student", { name: "Test Child", age: 8, guardian_name: "Test Parent", phone: "9876500101" });
    expect(made.status, made.text).toBe(201);
    const r = await b.post<{ enrolment: Rec<{ sibling: boolean }>; invoice: Rec<{ items: { desc: string; rate: number }[]; party_name: string }> }>("/api/dance/enrolments", { student_id: made.json.id, plan_id: monthly.id, batches: ["bat_kids"] });
    expect(r.status, r.text).toBe(201);
    expect(r.json.invoice.data.party_name).toBe("Test Parent");
    expect(r.json.invoice.data.items.map((i) => i.rate)).toEqual([300000, 100000]);
    expect(r.json.invoice.data.items[1]!.desc).toMatch(/^Registration/);
  });

  it("runs next month's fees once, as drafts, and skips them the second time", async () => {
    const next = new Date(Date.parse(`${boot.today.slice(0, 7)}-15T00:00:00Z`) + 31 * 86_400_000).toISOString().slice(0, 7);
    const first = await b.post<{ created: number; issued: number; skipped: number; invoices: { status: string }[] }>("/api/dance/fees/run", { month: next, send: false });
    expect(first.status, first.text).toBe(200);
    expect(first.json.created).toBeGreaterThan(80);
    expect(first.json.invoices.every((i) => i.status === "draft")).toBe(true);
    const again = await b.post<{ created: number; skipped: number }>("/api/dance/fees/run", { month: next, send: false });
    expect(again.json.created).toBe(0);
    expect(again.json.skipped).toBeGreaterThan(80);
    const fees = await b.get<{ overdue: unknown[]; preview: { state: string }[] }>(`/api/dance/fees`);
    expect(fees.status).toBe(200);
    // An enrolment set up without billing is picked up by this month's run, issued and numbered.
    const plans = await b.get<{ items: Rec<{ name: string }>[] }>("/api/r/fee_plan");
    const adult = await b.post<Rec>("/api/r/student", { name: "Run Test", age: 30, phone: "9876500102" });
    const e = await b.post<Rec>("/api/r/enrolment", { student_id: adult.json.id, plan_id: plans.json.items.find((p) => p.data.name === "Two classes a week")!.id, batches: ["bat_adults"], start: boot.today });
    expect(e.status, e.text).toBe(201);
    const now = await b.post<{ created: number; invoices: { number: string; status: string; billed_to: string }[]; sent: number }>("/api/dance/fees/run", { month: boot.today.slice(0, 7) });
    expect(now.json.created).toBe(1);
    expect(now.json.invoices[0]).toMatchObject({ status: "issued", billed_to: "Run Test" });
    expect(now.json.invoices[0]!.number).toMatch(/^INV\/\d{2}-\d{2}\/\d{4}$/);
    expect(now.json.sent).toBe(1);
    const quote = await b.post<{ lines: { amount: { amount: number } }[]; monthly: { amount: number } }>("/api/dance/fees/quote", { kids: [{ age: 7, style: "bollywood" }, { age: 11, style: "bollywood" }] });
    expect(quote.json.lines.map((l) => l.amount.amount)).toEqual([300000, 270000]);
    expect(quote.json.monthly.amount).toBe(570000);
  });

  it("prices a dancer with no style on the batch most dancers their age are in, not the first A to Z", async () => {
    // Bharatanatyam (from 7) and Kathak (from 8) come first A to Z, but most 8-year-olds here are in Bollywood kids, and most 12-year-olds in juniors.
    const q = await b.post<{ lines: { batch: string; plan: string; likely: boolean; amount: { amount: number } }[] }>("/api/dance/fees/quote", { kids: [{ age: 8 }, { age: 12 }, { age: 9, style: "kathak" }] });
    expect(q.status, q.text).toBe(200);
    expect(q.json.lines.map((l) => `${l.batch}, ${l.plan}${l.likely ? ", the likely one" : ""}`)).toEqual(["Bollywood kids, Two classes a week, the likely one", "Bollywood juniors, Two classes a week, the likely one", "Kathak, Bharatanatyam or Kathak"]);
    expect(q.json.lines.map((l) => l.amount.amount)).toEqual([300000, 270000, 225000]);
  });

  it("estimates choreography from the packages", async () => {
    const e = await b.post<{ total: { amount: number }; extra_songs: number; extra_sessions: number }>("/api/dance/choreo/estimate", { kind: "sangeet", songs: 6, sessions: 8 });
    expect(e.json).toMatchObject({ extra_songs: 2, extra_sessions: 2 });
    expect(e.json.total.amount).toBe(4_100_000);
    const fd = await b.post<{ total: { amount: number } }>("/api/dance/choreo/estimate", { kind: "first_dance" });
    expect(fd.json.total.amount).toBe(1_200_000);
    const list = await b.get<{ bookings: Rec<{ status: string; kind: string }>[] }>("/api/dance/choreo");
    expect(list.json.bookings.filter((x) => x.data.status === "confirmed").length).toBeGreaterThanOrEqual(2);
  });

  it("keeps rooms from being double-booked, and prices hire by the hour", async () => {
    const t = await b.get<{ sessions: Session[] }>(`/api/dance/timetable?from=${boot.today}&days=14`);
    const x = t.json.sessions.find((s) => s.batch === "Hip-hop" && s.status === "on" && s.date > boot.today)!;
    const clash = await b.post("/api/r/hire", { name: "Clash Test", room: "Studio A", date: x.date, start: x.start, end: x.end, purpose: "Test" });
    expect(clash.status).toBe(409);
    const free = await b.get<{ rooms: { room: { name: string }; free: { start: string; end: string }[] }[] }>(`/api/dance/hire/free?date=${x.date}`);
    const slot = free.json.rooms.find((r) => r.room.name === "Studio B")!.free.find((f) => f.end >= `${String(Number(f.start.slice(0, 2)) + 2).padStart(2, "0")}${f.start.slice(2)}`)!;
    const end = `${String(Number(slot.start.slice(0, 2)) + 2).padStart(2, "0")}${slot.start.slice(2)}`;
    const ok = await b.post<Rec<{ price: number }>>("/api/r/hire", { name: "Hire Test", room: "Studio B", date: x.date, start: slot.start, end, purpose: "Rehearsal" });
    expect(ok.status, ok.text).toBe(201);
    expect(ok.json.data.price).toBe(160000);
  });

  it("works out instructor pay, for the owner only", async () => {
    const p = await b.get<{ rows: { instructor: string; basis: string; amount: number; classes: number }[] }>("/api/dance/payouts");
    expect(p.status, p.text).toBe(200);
    expect(p.json.rows.find((r) => r.instructor === "Tanvi Shah")?.basis).toBe("none");
    const radhika = p.json.rows.find((r) => r.instructor === "Radhika Iyer")!;
    expect(radhika.amount).toBe(radhika.classes * 90000);
    const reports = await b.get<{ students: { by_batch: unknown[] }; trials: { conversion: number | null }; payouts: unknown }>("/api/dance/reports");
    expect(reports.status, reports.text).toBe(200);
    expect(reports.json.students.by_batch.length).toBe(9);
    expect(reports.json.trials.conversion).not.toBeNull();
    expect(reports.json.payouts).not.toBeNull();
  });

  it("cancels a class and tells its families", async () => {
    const t = await b.get<{ sessions: Session[] }>(`/api/dance/timetable?from=${boot.today}&days=14&batch=bat_salsa`);
    const x = t.json.sessions.find((s) => s.status === "on" && s.date > boot.today)!;
    const r = await b.post<{ notified: number }>("/api/dance/batches/bat_salsa/cancel", { date: x.date, reason: "Karan is unwell" });
    expect(r.status, r.text).toBe(200);
    expect(r.json.notified).toBe(16);
    const after = await b.get<{ sessions: Session[] }>(`/api/dance/timetable?from=${boot.today}&days=14&batch=bat_salsa`);
    expect(after.json.sessions.find((s) => s.date === x.date)?.status).toBe("cancelled");
    const again = await b.post("/api/dance/batches/bat_salsa/cancel", { date: x.date });
    expect(again.status).toBe(409);
  });

  it("answers every other endpoint the back office uses", async () => {
    const ok = async (path: string, init?: { method: string; body?: unknown }) => {
      const r = init ? await b.call(init.method, path, init.body ?? {}) : await b.get(path);
      expect(r.status, `${init?.method ?? "GET"} ${path}: ${r.text.slice(0, 300)}`).toBeLessThan(300);
      return r.json as Record<string, unknown> & { [k: string]: never };
    };
    const look = (await ok("/api/dance/lookups")) as unknown as { styles: unknown[]; rooms: { hire_rate: number }[]; batches: { id: string }[]; plans: Rec<{ name: string; kind: string }>[] };
    expect(look.batches.length).toBe(9);
    expect(look.rooms[0]?.hire_rate).toBe(120000);
    const batch = (await ok("/api/dance/batches/bat_kids")) as unknown as { students: { id: string }[]; upcoming: unknown[]; attendance: { rate: number | null } };
    expect(batch.students.length).toBeGreaterThan(10);
    const sid = batch.students[0]!.id;
    const st = (await ok(`/api/dance/students/${sid}`)) as unknown as { contact: { name: string }; invoices: unknown[]; batches: unknown[]; enrolments: unknown[] };
    expect(st.batches.length).toBeGreaterThan(0);
    expect(st.enrolments.length).toBeGreaterThan(0);
    await ok(`/api/dance/students/${sid}/makeups`);
    await ok("/api/dance/students?batch=bat_kids&q=a");
    const ins = (await ok("/api/dance/instructors")) as unknown as { items: { batches: unknown[] }[] };
    expect(ins.items.length).toBe(5);
    const shows = (await ok("/api/dance/shows")) as unknown as { items: Rec<{ name: string }>[] };
    const rang = shows.items.find((x) => x.data.name === "Rang")!;
    const show = (await ok(`/api/dance/shows/${rang.id}`)) as unknown as { items: { id: string; dancers: unknown[] }[]; costumes: { to_bill: number } };
    expect(show.items.length).toBe(8);
    const bill = (await ok(`/api/dance/shows/${rang.id}/bill`, { method: "POST" })) as unknown as { created: number };
    expect(bill.created).toBeGreaterThan(10);
    expect(((await ok(`/api/dance/shows/${rang.id}`)) as unknown as { costumes: { to_bill: number } }).costumes.to_bill).toBe(0);
    await ok(`/api/dance/shows/${rang.id}/dancers`, { method: "POST", body: { item_id: show.items[0]!.id, student_ids: [sid] } });
    const choreo = (await ok("/api/dance/choreo")) as unknown as { bookings: Rec<{ status: string; customer: string }>[]; pipeline: Record<string, { count: number }> };
    const quoted = choreo.bookings.find((x) => x.data.status === "quoted")!;
    await ok(`/api/dance/choreo/${quoted.id}`);
    await ok(`/api/dance/choreo/${quoted.id}/quote`, { method: "POST" });
    const adv = (await ok(`/api/dance/choreo/${quoted.id}/bill`, { method: "POST", body: { what: "advance" } })) as unknown as { amount: number };
    expect(adv.amount).toBe(2_000_000);
    expect(((await ok(`/api/r/choreo/${quoted.id}`)) as unknown as Rec<{ status: string }>).data.status).toBe("confirmed");
    await ok(`/api/dance/hire/free?date=${boot.today}`);
    const hires = (await ok("/api/r/hire?status=booked")) as unknown as { items: Rec[] };
    await ok(`/api/dance/bill/hire/${hires.items[0]!.id}`, { method: "POST" });
    const exams = (await ok("/api/r/exam?status=entered")) as unknown as { items: Rec<{ invoice_id: string }>[] };
    const unbilled = exams.items.find((x) => !x.data.invoice_id);
    if (unbilled) await ok(`/api/dance/bill/exam/${unbilled.id}`, { method: "POST" });
    const opts = (await ok("/api/dance/trials/options?age=8&style=kathak")) as unknown as { items: { batch: { id: string }; sessions: { date: string }[] }[] };
    const kathak = opts.items[0]!;
    const trial = (await ok("/api/dance/trials", { method: "POST", body: { name: "Walk-in Parent", phone: "9876500301", child_name: "Walk-in Child", age: 8, batch_id: kathak.batch.id, date: kathak.sessions[0]!.date, source: "walk_in" } })) as unknown as { trial: Rec; sent: boolean };
    expect(trial.sent).toBe(true);
    const plan = look.plans.find((p) => p.data.name === "Bharatanatyam or Kathak")!;
    const joined = (await ok(`/api/dance/trials/${trial.trial.id}/join`, { method: "POST", body: { plan_id: plan.id } })) as unknown as { student: Rec<{ guardian_name: string; batches: string[] }>; invoice: Rec | null };
    expect(joined.student.data.guardian_name).toBe("Walk-in Parent");
    expect(joined.student.data.batches).toEqual([kathak.batch.id]);
    expect(joined.invoice).not.toBeNull();
    const fees = (await ok("/api/dance/fees")) as unknown as { overdue: { id: string }[] };
    if (fees.overdue.length) await ok("/api/dance/fees/remind", { method: "POST", body: { invoice_ids: [fees.overdue[0]!.id] } });
    const ex = (await ok("/api/dance/attendance/excuse", { method: "POST", body: { student_id: joined.student.id, date: kathak.sessions[0]!.date } })) as unknown as { attendance: Rec<{ status: string }> };
    expect(ex.attendance.data.status).toBe("excused");
    const read = (await ok("/api/dance/read", { method: "POST", body: { text: "Can Diya do a make-up class?" } })) as unknown as { intent: string };
    expect(read.intent).toBe("makeup");
    const settings = (await ok("/api/admin/settings")) as unknown as { dance: Record<string, unknown> };
    await ok("/api/admin/settings/dance", { method: "PUT", body: { ...settings.dance, private_rate: 160000 } });
    expect(((await ok("/api/admin/settings")) as unknown as { dance: { private_rate: number } }).dance.private_rate).toBe(160000);
  });

  it("refuses to remove a style a batch still uses", async () => {
    const s = await b.get<{ dance: { styles: { id: string; label: string }[] } }>("/api/admin/settings");
    const r = await b.put("/api/admin/settings/dance", { styles: s.json.dance.styles.filter((x) => x.id !== "kathak") });
    expect(r.status).toBe(400);
  });

  it("runs every scheduled job without failing", async () => {
    const settings = await b.get<{ jobs: { id: string }[] }>("/api/admin/settings");
    const ids = settings.json.jobs.map((j) => j.id);
    expect(ids).toEqual(expect.arrayContaining(["fee_run", "fee_reminders", "trial_reminders", "trial_follow_ups", "class_notices", "birthdays", "rehearsals", "choreo_sessions", "packs"]));
    for (const job of ids) {
      const r = await b.post<{ result: Record<string, number> }>("/api/admin/jobs/run", { job });
      expect(r.status, r.text).toBe(200);
      expect(r.json.result[job], job).toBeGreaterThanOrEqual(0);
    }
    // The rehearsal for tomorrow has its reminders, once.
    const again = await b.post<{ result: Record<string, number> }>("/api/admin/jobs/run", { job: "rehearsals" });
    expect(again.json.result.rehearsals).toBe(0);
  });
});

describe("Roles", () => {
  it("shows an instructor their own classes and students, and no money", async () => {
    await b.as("instructor");
    const t = await b.get<{ scope: string; sessions: Session[]; fees?: unknown }>("/api/dance/today");
    expect(t.status, t.text).toBe(200);
    expect(t.json.scope).toBe("mine");
    expect(t.json.fees).toBeUndefined();
    const me = await b.get<{ me: { link_id: string } }>("/api/boot");
    expect(t.json.sessions.every((x) => x.instructor_id === me.json.me.link_id)).toBe(true);
    const students = await b.get<{ items: { batches: { name: string }[]; phone?: string }[] }>("/api/dance/students");
    expect(students.status).toBe(200);
    expect(students.json.items.length).toBeGreaterThan(10);
    expect(students.json.items.every((s) => s.batches.some((x) => ["Hip-hop", "Dance fitness"].includes(x.name)))).toBe(true);
    expect(students.json.items[0]).not.toHaveProperty("phone");
    expect((await b.get("/api/r/student")).status).toBe(403);
    expect((await b.get("/api/billing/summary")).status).toBe(403);
    expect((await b.get("/api/dance/payouts")).status).toBe(403);
    // Needs a person holds every family's drafts, fee answers among them.
    expect((await b.get("/api/queue")).status).toBe(403);
    const tt = await b.get<{ sessions: Session[] }>("/api/dance/timetable?days=7");
    const tanvis = tt.json.sessions.find((x) => x.batch === "Bollywood kids")!;
    expect((await b.get(`/api/dance/sessions/${tanvis.batch_id}/${tanvis.date}`)).status).toBe(403);
    const mine = await b.get<{ sessions: (Session & { done: boolean })[] }>("/api/dance/attendance");
    expect(mine.json.sessions.every((x) => x.instructor_id === me.json.me.link_id)).toBe(true);
    const x = mine.json.sessions.find((s) => s.done)!;
    const roll = await b.get<{ students: { id: string; medical: string }[] }>(`/api/dance/sessions/${x.batch_id}/${x.date}`);
    expect(roll.status, roll.text).toBe(200);
    const put = await b.put(`/api/dance/sessions/${x.batch_id}/${x.date}`, { marks: [{ student_id: roll.json.students[0]!.id, status: "present" }] });
    expect(put.status, put.text).toBe(200);
    const note = await b.post(`/api/dance/students/${roll.json.students[0]!.id}/notes`, { text: "Keep the arms strong in the second verse.", batch_id: x.batch_id });
    expect(note.status, note.text).toBe(201);
  });

  it("lets the front desk handle students and fees, but not instructor pay", async () => {
    await b.as("frontdesk");
    expect((await b.get("/api/dance/fees")).status).toBe(200);
    expect((await b.get("/api/dance/trials")).status).toBe(200);
    expect((await b.get("/api/dance/payouts")).status).toBe(403);
    const ins = await b.get<{ items: { data: Record<string, unknown>; batches: unknown[] }[] }>("/api/dance/instructors");
    expect(ins.status, ins.text).toBe(200);
    expect(ins.json.items.length).toBe(5);
    for (const i of ins.json.items) expect(Object.keys(i.data).filter((k) => ["pay_basis", "per_class", "share_pct"].includes(k))).toEqual([]);
    const reports = await b.get<{ payouts: unknown }>("/api/dance/reports");
    expect(reports.json.payouts).toBeNull();
  });
});

describe("WhatsApp", () => {
  beforeAll(async () => {
    await b.as("frontdesk");
  });

  it("drafts the sample chats: a class for a 7-year-old, a sangeet estimate, a fee answer, Hindi", async () => {
    const q = await queue();
    const neha = q.find((i) => i.title.startsWith("Free trial for Neha Kapoor"))!;
    expect(neha.draft).toMatch(/^Hi Neha\. Bollywood kids \(6 to 9 years\) fits: Mon and Wed, 4:30 to 5:30 pm, with Tanvi Shah\./);
    expect(neha.draft).toMatch(/Reply 1 for .* or 2 for .*, with your name and your child's name, and we'll book the free trial\./);
    const sangeet = q.find((i) => /^Sangeet enquiry from Ritika Bhatia: 8 dancers, 4 songs/.test(i.title))!;
    expect(sangeet.draft).toMatch(/the sangeet package fits: up to 4 songs and 6 sessions/);
    expect(sangeet.draft).toMatch(/₹25,000/);
    expect(sangeet.draft).toMatch(/Tanvi will call you/);
    const fees = q.find((i) => i.title.startsWith("Rohit Kulkarni asked what they owe"))!;
    expect(fees.draft).toMatch(/^Hi Rohit\. Ira's fees: /);
    expect(fees.draft).toMatch(/Ira's fees: ₹3,000 for \w+ \d{4} \(Bollywood kids\), (was due on|due by) \d+ \w+\. Pay by UPI here: http/);
    const hindi = q.find((i) => i.title.startsWith("Free trial for Sunita Joshi"))!;
    expect(hindi.draft).toMatch(/^नमस्ते Sunita। Kathak/);
    const choreo = await b.get<{ items: Rec<{ dancers: number; songs: number; location: string; address: string; status: string }>[] }>("/api/r/choreo?q=ritika");
    expect(choreo.json.items[0]?.data).toMatchObject({ dancers: 8, songs: 4, location: "home", address: "Khar", status: "enquiry" });
  });

  it("marks Aarav excused when his mother's reply is approved, and offers make-ups", async () => {
    const q = await queue();
    const item = q.find((i) => i.title.startsWith("Aarav Mehta can't come"))!;
    expect(item, JSON.stringify(q.map((i) => i.title))).toBeTruthy();
    if (/has no class then/.test(item.title)) return; // A day Aarav has no class (Thursdays).
    expect(item.draft).toMatch(/^Thanks for letting us know, Priya\. Get well soon, Aarav\. We've marked Aarav's .* class today as missed with notice\./);
    const ok = await b.post(`/api/queue/${item.id}/approve`, {});
    expect(ok.status, ok.text).toBe(200);
    const rows = await b.get<{ items: Rec<{ status: string; credit_until: string }>[] }>(`/api/r/attendance?parent=${item.entity_id}&from=${boot().today}&to=${boot().today}`);
    expect(rows.json.items.some((r) => r.data.status === "excused" && r.data.credit_until >= boot().today)).toBe(true);
    if (/reply 1/.test(item.draft ?? "")) {
      const sim = await b.post<{ outcome: string }>("/api/simulate", { phone: PHONES.mehta, name: "Priya Mehta", text: "1" });
      expect(sim.json.outcome).toBe("makeup");
      const draft = (await queue()).find((i) => i.title.startsWith("Make-up for Aarav Mehta"))!;
      expect((await b.post(`/api/queue/${draft.id}/approve`, {})).status).toBe(200);
      const booked = await b.get<{ items: Rec<{ status: string }>[] }>(`/api/r/attendance?parent=${item.entity_id}&status=booked`);
      expect(booked.json.items.length).toBeGreaterThan(0);
    }
  });

  it("books a free trial over a few messages, when the person approves", async () => {
    const phone = "+919876500777";
    const first = await b.post<{ outcome: string }>("/api/simulate", { phone, name: "Pooja Sawant", text: "Hi, I'm Pooja. Is there a Kathak class for my 9 year old?" });
    expect(first.json.outcome).toBe("offer");
    const offer = (await queue()).find((i) => i.title.startsWith("Free trial for Pooja Sawant"))!;
    expect((await b.post(`/api/queue/${offer.id}/approve`, {})).status).toBe(200);
    const pick = await b.post<{ outcome: string }>("/api/simulate", { phone, text: "1" });
    expect(pick.json.outcome).toBe("trial_names");
    const ask = (await queue()).find((i) => /waiting for the names/.test(i.title))!;
    expect(ask.draft).toMatch(/What's your name, and your child's name\?/);
    expect((await b.post(`/api/queue/${ask.id}/approve`, {})).status).toBe(200);
    const names = await b.post<{ outcome: string }>("/api/simulate", { phone, text: "Her name is Tara" });
    expect(names.json.outcome).toBe("trial");
    const book = (await queue()).find((i) => i.title.startsWith("Book a free trial: Tara (Pooja)"))!;
    expect(book.draft).toMatch(/^Booked: Tara's free trial of Kathak on .* with Smita Bhatt/);
    expect((await b.post(`/api/queue/${book.id}/approve`, {})).status).toBe(200);
    const trials = await b.get<{ items: Rec<{ child_name: string; age: number; status: string; source: string }>[] }>("/api/r/trial?q=tara");
    expect(trials.json.items[0]?.data).toMatchObject({ child_name: "Tara", age: 9, status: "booked", source: "whatsapp" });
  });

  it("answers timings and holidays, and hands studio hire to a person with the free times", async () => {
    const t = await b.post<{ outcome: string }>("/api/simulate", { phone: "+919876500778", name: "Kunal", text: "What time is the hip-hop class?" });
    expect(t.json.outcome).toBe("timings");
    const h = await b.post<{ outcome: string }>("/api/simulate", { phone: "+919876500778", name: "Kunal", text: "Are you closed for Christmas?" });
    expect(h.json.outcome).toBe("holidays");
    const hire = await b.post<{ outcome: string }>("/api/simulate", { phone: "+919876500779", name: "Lens Studio", text: "Can we hire the studio for a photo shoot on Saturday?" });
    expect(hire.json.outcome).toBe("hire");
    const item = (await queue()).find((i) => i.title.startsWith("Lens Studio asked to hire the studio"))!;
    expect(item.detail).toMatch(/^Free on .*: Studio A: /);
  });
});

describe("The website", () => {
  beforeAll(() => b.signOut());

  it("shows the week, free places, plans, the show and packages", async () => {
    const s = await b.get<{ dance: { batches: { name: string; free: number; free_label: string; when_label: string }[]; plans: { label: string }[]; show: { name: string; days_to_go: number } | null; choreo: { packages: { price: { amount: number } }[] }; week: { days: unknown[]; classes: unknown[] }; next: unknown[]; registration: { amount: number }; ages: { value: string }[] } }>("/api/public/site");
    expect(s.status, s.text).toBe(200);
    const d = s.json.dance;
    expect(d.batches.length).toBe(9);
    expect(d.batches.find((x) => x.name === "Hip-hop")?.free_label).toBe("1 place left");
    expect(d.batches.find((x) => x.name === "Bollywood adults")?.when_label).toBe("Tue and Thu 7 to 8 pm and Sat 10 to 11:30 am");
    expect(d.plans.map((p) => p.label)).toContain("₹4,000 for 10 classes, valid 3 months");
    expect(d.show?.name).toBe("Rang");
    expect(d.choreo.packages.map((p) => p.price.amount)).toEqual([2_500_000, 1_200_000]);
    expect(d.week.days.length).toBe(7);
    expect(d.registration.amount).toBe(100000);
    expect(d.ages.at(-1)?.value).toBe("adult");
    expect(JSON.stringify(s.json)).not.toMatch(/\+9190000510/);
  });

  it("finds a class, quotes fees with the sibling discount, and estimates a sangeet", async () => {
    const find = await b.post<{ reply: string; cards: { type: string; items?: { name: string }[]; actions?: { kind: string }[] }[] }>("/api/public/site/ask", { message: "Bollywood for my 7-year-old" });
    expect(find.json.reply).toMatch(/^Bollywood kids \(6 to 9 years\) fits: Mon and Wed, 4:30 to 5:30 pm, with Tanvi Shah\./);
    expect(find.json.cards[0]?.type).toBe("dance_classes");
    expect(find.json.cards[0]?.actions?.[0]?.kind).toBe("dance_trial");
    const fees = await b.post<{ reply: string }>("/api/public/site/ask", { message: "What does it cost for my two kids, 7 and 11? Both want Bollywood." });
    expect(fees.json.reply).toMatch(/₹3,000 \+ ₹2,700 = ₹5,700 a month/);
    const sangeet = await b.post<{ reply: string; cards: { type: string; estimate?: { total: { amount: number }; pace: string } }[] }>("/api/public/site/ask", { message: "Sangeet for 8 people in 3 weeks" });
    expect(sangeet.json.cards[0]?.estimate?.total.amount).toBe(2_500_000);
    expect(sangeet.json.cards[0]?.estimate?.pace).toBe("Six sessions in three weeks is two a week, the last one a full run-through.");
    const hi = await b.post<{ reply: string; lang: string }>("/api/public/site/ask", { message: "मेरी 7 साल की बेटी के लिए बॉलीवुड" });
    expect(hi.json.lang).toBe("hi");
    expect(hi.json.reply).toMatch(/Bollywood kids/);
    const show = await b.post<{ reply: string }>("/api/public/site/ask", { message: "Tell me about Rang, the annual show" });
    expect(show.json.reply).toMatch(/^Rang, the annual show, is on Sunday \d+ March \d{4} at Sagar Auditorium, Bandra: \d+ days from today\. Rehearsals are on Sundays from February\./);
  });

  it("books a free trial from the chat, answering the same for a known or a new number", async () => {
    const ask = await b.post<{ cards: { type: string; sessions: { batch_id: string; date: string }[] }[] }>("/api/public/site/ask", { message: "Book a free trial of Bollywood kids" });
    expect(ask.json.cards[0]?.type).toBe("dance_trial");
    // Two bookings below, so a class with two places or more.
    const weeks = [await b.get<{ card: { days: { sessions: { batch_id: string; date: string; start: string; free: number; status: string }[] }[] } }>("/api/public/site/week"), await b.get<{ card: { days: { sessions: { batch_id: string; date: string; start: string; free: number; status: string }[] }[] } }>(`/api/public/site/week?from=${new Date(Date.parse(`${boot().today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10)}`)];
    const pick = weeks.flatMap((w) => w.json.card.days.flatMap((d) => d.sessions)).find((x) => x.batch_id === "bat_kids" && x.status === "on" && x.free >= 2 && x.date > boot().today)!;
    const missing = await b.post("/api/public/site/trial", { name: "Website Parent", phone: "9876500201", trials: [{ batch_id: pick.batch_id, date: pick.date }] });
    expect(missing.status).toBe(400);
    const fresh = await b.post<{ ok: boolean; reply: string }>("/api/public/site/trial", { name: "Website Parent", phone: "9876500201", trials: [{ batch_id: pick.batch_id, date: pick.date, child_name: "Website Child", age: 7 }] });
    expect(fresh.status, fresh.text).toBe(200);
    const known = await b.post<{ ok: boolean; reply: string }>("/api/public/site/trial", { name: "Priya Mehta", phone: PHONES.mehta, trials: [{ batch_id: pick.batch_id, date: pick.date, child_name: "Cousin Mehta", age: 8 }] });
    expect(known.status, known.text).toBe(200);
    expect(known.json.reply.replace(/Cousin Mehta|Website Child/g, "")).toBe(fresh.json.reply.replace(/Cousin Mehta|Website Child/g, ""));
    await b.as("frontdesk");
    const t = await b.get<{ items: Rec<{ source: string; child_name: string }>[] }>("/api/r/trial?q=website%20child");
    expect(t.json.items[0]?.data).toMatchObject({ source: "website", child_name: "Website Child" });
    const convs = await b.get<{ items: { phone: string; last_text: string }[] }>("/api/conversations");
    expect(convs.json.items.find((c) => c.phone === "+919876500201")?.last_text).toMatch(/^You: Booked: Website's free trial of Bollywood kids/);
    b.signOut();
  });

  it("opens a family's own page from a WhatsApp link, and answers from their records only", async () => {
    const unknown = await b.post<{ message: string; link?: string }>("/api/public/me/link", { phone: "9876500999" });
    const r = await b.post<{ message: string; links?: string[] }>("/api/public/me/link", { phone: PHONES.mehta });
    expect(r.status, r.text).toBe(200);
    expect(r.json.message).toBe(unknown.json.message);
    expect(unknown.json.link).toBeUndefined();
    expect(r.json.links?.length).toBe(2);
    const token = r.json.links![0]!.split("/p/me/")[1]!;
    const page = await b.get<{ product: string; first_name: string; student: { name: string; minor: boolean }; invoices: unknown[]; attendance: { month: string }; next: unknown }>(`/api/public/me/${token}`);
    expect(page.status, page.text).toBe(200);
    expect(page.json).toMatchObject({ product: "dance", first_name: "Priya" });
    expect(page.json.student.minor).toBe(true);
    const fees = await b.post<{ reply: string; cards: { type: string }[] }>(`/api/public/me/${token}/ask`, { message: "What fees are due?" });
    expect(fees.json.cards[0]?.type).toBe("money");
    const next = await b.post<{ reply: string }>(`/api/public/me/${token}/ask`, { message: "When is the next class?" });
    expect(next.json.reply).toMatch(/next class is/);
    const costume = await b.post<{ reply: string }>(`/api/public/me/${token}/ask`, { message: "What's the costume fee for the show?" });
    expect(costume.json.reply).toMatch(/^Rang is on .* the costume fee is ₹[\d,]+/);
    const notes = await b.post<{ reply: string }>(`/api/public/me/${token}/ask`, { message: "Any practice notes?" });
    expect(notes.json.reply).toMatch(/^The latest note, from \w+/);
    const bad = await b.post(`/api/public/me/${token}/excuse`, { date: boot().today, batch_id: "bat_salsa" });
    expect(bad.status).toBe(404);
    const full = await b.get<{ upcoming: { batch_id: string; date: string; mark: string | null; status: string }[] }>(`/api/public/me/${token}`);
    const coming = full.json.upcoming.find((x) => !x.mark && x.status === "on")!;
    const ex = await b.post<{ ok: boolean; reply: string }>(`/api/public/me/${token}/excuse`, { date: coming.date, batch_id: coming.batch_id, reason: "School trip" });
    expect(ex.status, ex.text).toBe(200);
    expect(ex.json.reply).toMatch(/is marked as missed with notice/);
    const later = await b.get<{ upcoming: { batch_id: string; date: string; mark: string | null }[] }>(`/api/public/me/${token}`);
    expect(later.json.upcoming.find((x) => x.batch_id === coming.batch_id && x.date === coming.date)?.mark).toBe("excused");
  });
});

describe("Reading messages", () => {
  const today = "2026-11-30";
  it("reads ages, styles, days and times", () => {
    const r = readDance("Hi, do you have Bollywood classes for my 7 year old daughter? After school on weekdays would be best.", today, STYLES);
    expect(r).toMatchObject({ intent: "find", ages: [7], style: "bollywood", days: "weekdays", after: "16:00", child: true });
    expect(readDance("What does it cost for my two kids, 7 and 11? Both want Bollywood.", today, STYLES)).toMatchObject({ intent: "fees", ages: [7, 11], children: 2 });
    expect(readDance("Weekend classes for adults", today, STYLES)).toMatchObject({ intent: "find", adult: true, days: "weekends" });
    expect(readDance("मेरी 8 साल की बेटी के लिए कथक क्लास है क्या?", today, STYLES)).toMatchObject({ intent: "find", lang: "hi", ages: [8], style: "kathak" });
  });
  it("reads absences, choreography and hire", () => {
    expect(readDance("Aarav can't come today, he has a fever", today, STYLES)).toMatchObject({ intent: "absent", today: true, reason: "unwell" });
    expect(readDance("What if they miss a class?", today, STYLES).intent).toBe("makeup");
    expect(readDance("Hi, we're looking for sangeet choreography for my sister's wedding on 19 Dec. About 8 of us, 4 songs, at our place in Khar.", today, STYLES)).toMatchObject({ intent: "sangeet", kind: "sangeet", people: 8, songs: 4, location: "home", place: "Khar", day: "2026-12-19" });
    expect(readDance("Sangeet for 8 people in 3 weeks", today, STYLES)).toMatchObject({ people: 8, weeks: 3 });
    expect(readDance("We'd like a couple's first dance for our wedding", today, STYLES).kind).toBe("first_dance");
    expect(readDance("Can we hire the studio for a shoot on Saturday?", today, STYLES).intent).toBe("hire");
  });
  it("reads picks and names", () => {
    expect(readDance("1, I'm Neha and she's Diya", today, STYLES)).toMatchObject({ choice: 1, names: { parent: "Neha", child: "Diya" } });
    expect(readDance("Monday please", today, STYLES).weekdays).toEqual(["mon"]);
  });
});

describe("Make-ups at the end of the month", () => {
  // Its own demo, on Monday 30 November 2026 at 7 pm in Mumbai: Bollywood kids
  // and juniors (Mondays and Wednesdays) have had their last classes of the
  // month, and make-ups run by the month.
  const month = browser(makeEnv("dance").env);
  const day = "2026-11-30";
  type Roll = { can_mark: boolean; students: { id: string; name: string; age: number | null; credits: number }[] };
  type Excused = { options: { batch: string }[]; why: string | null };
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T13:30:00Z"));
    await month.as("owner");
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it("doesn't count or offer a make-up that no class is left for, and says why", async () => {
    const roll = await month.get<Roll>(`/api/dance/sessions/bat_kids/${day}`);
    expect(roll.status, roll.text).toBe(200);
    expect(roll.json.can_mark).toBe(true);
    // Every class in November that could take a make-up is over, so nobody has one to use.
    expect(roll.json.students.filter((s) => s.credits > 0).map((s) => s.name)).toEqual([]);
    // A 9-year-old could join juniors (10 to 14, with a year's leeway), but not before the month is out.
    const nine = roll.json.students.find((s) => s.age === 9)!;
    const marked = await month.put<Roll>(`/api/dance/sessions/bat_kids/${day}`, { marks: [{ student_id: nine.id, status: "excused" }] });
    expect(marked.status, marked.text).toBe(200);
    expect(marked.json.students.find((s) => s.id === nine.id)?.credits).toBe(0);
    expect((await month.get<{ credits: unknown[] }>(`/api/dance/students/${nine.id}`)).json.credits).toEqual([]);
    expect((await month.get<{ credits: unknown[] }>(`/api/dance/students/${nine.id}/makeups`)).json.credits).toEqual([]);
    // Wednesday's class can be made up in December, by the 9-year-old, but not by a 7-year-old, and the family is told so.
    const ok = await month.post<Excused>("/api/dance/attendance/excuse", { student_id: nine.id, date: "2026-12-02", batch_id: "bat_kids" });
    expect(ok.status, ok.text).toBe(200);
    expect(ok.json.why).toBeNull();
    expect(ok.json.options[0]?.batch).toBe("Bollywood juniors");
    const seven = roll.json.students.find((s) => s.name === "Anaya Mehta")!;
    expect(seven.age).toBe(7);
    const no = await month.post<Excused>("/api/dance/attendance/excuse", { student_id: seven.id, date: "2026-12-02", batch_id: "bat_kids" });
    expect(no.json).toMatchObject({ options: [], why: "no_class" });
    const sim = await month.post<{ outcome: string }>("/api/simulate", { phone: PHONES.mehta, name: "Priya Mehta", text: "Anaya can't come on Wednesday, she has exams" });
    expect(sim.json.outcome).toBe("excused");
    const draft = (await month.get<{ items: Item[] }>("/api/queue")).json.items.find((i) => i.title.startsWith("Anaya Mehta can't come"))!;
    expect(draft.draft).toMatch(/There's no other class of the same style and level Anaya can join by the end of December, so this one can't be made up\./);
  });

  it("counts the same absence when make-ups run for 30 days and a class is left", async () => {
    const s = await month.get<{ dance: { makeup: Record<string, unknown> } & Record<string, unknown> }>("/api/admin/settings");
    const put = await month.put("/api/admin/settings/dance", { ...s.json.dance, makeup: { ...s.json.dance.makeup, window: "30_days" } });
    expect(put.status, put.text).toBe(200);
    const roll = await month.get<Roll>(`/api/dance/sessions/bat_kids/${day}`);
    const nine = roll.json.students.find((s) => s.age === 9)!;
    const marked = await month.put<Roll>(`/api/dance/sessions/bat_kids/${day}`, { marks: [{ student_id: nine.id, status: "excused" }] });
    // Today's class, and Wednesday's from the test before.
    expect(marked.json.students.find((s) => s.id === nine.id)?.credits).toBe(2);
    const page = await month.get<{ credits: { missed: string; until: string; options: { batch: string }[] }[] }>(`/api/dance/students/${nine.id}`);
    expect(page.json.credits.find((c) => c.missed === day)).toMatchObject({ until: "2026-12-30" });
  });
});

// The boot read at the start, for its dates.
let bootCache: Boot | null = null;
function boot(): Boot {
  return bootCache!;
}
beforeAll(async () => {
  bootCache = (await b.get<Boot>("/api/boot")).json;
});
