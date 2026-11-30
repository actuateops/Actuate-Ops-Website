// OB/GYN OS's back office, WhatsApp pipeline and jobs, against the demo:
// Janani Women's Clinic and Maternity Home.

import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Boot, QueueItem } from "../shared/api.ts";
import type { Rec } from "../shared/schema.ts";
import { addDays, weekdayKey } from "../shared/dates.ts";

const { env } = makeEnv("obgyn");
const b = browser(env);

interface Summary {
  id: string;
  patient_id: string;
  patient_name: string;
  week_label: string;
  edd: string;
  high_risk: boolean;
  risk_labels: string[];
  next: { id: string; status: string } | null;
}
interface Step {
  id: string;
  status: string;
  count: { done: number } | null;
  booked: { start: string } | null;
  window: { from: string; to: string };
  service: { price_label: string } | null;
}

const patient = async (name: string) => (await b.get<{ items: Rec<{ name: string; phone: string; dob: string }>[] }>(`/api/r/patient?q=${encodeURIComponent(name)}`)).json.items.find((p) => p.data.name === name)!;
const pregnancies = async () => (await b.get<{ items: Summary[] }>("/api/obgyn/pregnancies")).json.items;
const queue = async () => (await b.get<{ items: (QueueItem & { draft: string | null })[] }>("/api/queue")).json.items;
const RAD = ["tue", "thu", "sat"];

describe("OB/GYN OS demo", () => {
  let boot: Boot;
  beforeAll(async () => {
    const r = await b.get<Boot>("/api/boot");
    expect(r.status, r.text).toBe(200);
    boot = r.json;
  });

  it("seeds Janani with a sign-in for every role", () => {
    expect(boot.product).toBe("obgyn");
    expect(boot.brand.name).toBe("Janani Women's Clinic and Maternity Home");
    expect(boot.demoReady).toBe(true);
    expect(boot.demoUsers?.map((u) => u.role)).toEqual(["owner", "doctor", "nurse", "frontdesk"]);
  });

  it("refuses data until someone signs in", async () => {
    expect((await b.get("/api/obgyn/today")).status).toBe(401);
  });

  it("shows the day: diary, the schedule's overdue steps, due dates, the maternity home, flags and Form F", async () => {
    await b.as("owner");
    const r = await b.get<{
      appointments: number;
      diary: { patient_name: string; pregnancy: { week_label: string } | null }[];
      pregnancies: { ongoing: number; high_risk: number };
      overdue: { kind: string; step: string; patient_name: string }[];
      due_soon: { patient_name: string; days_to_go: number }[];
      maternity: { occupied: number; patients: { patient_name: string; bed_label: string }[] };
      labs: { abnormal: { patient_name: string }[] };
      bp_flags: { patient_name: string; bp: string }[];
      form_f: { incomplete: number; report: { due: string } };
      queue: { open: number; urgent: number };
    }>("/api/obgyn/today");
    expect(r.status, r.text).toBe(200);
    const t = r.json;
    expect(t.appointments).toBe(t.diary.length);
    expect(t.pregnancies.ongoing).toBe(18);
    expect(t.pregnancies.high_risk).toBe(2);
    expect(t.overdue.some((o) => o.kind === "scan" && o.patient_name === "Swati Bhosale")).toBe(true);
    expect(t.due_soon.map((d) => d.patient_name)).toEqual(expect.arrayContaining(["Ashwini Jadhav", "Neha Kulkarni"]));
    expect(t.due_soon.every((d) => d.days_to_go <= 14)).toBe(true);
    expect(t.maternity.occupied).toBe(2);
    expect(t.maternity.patients.find((p) => p.patient_name === "Ashwini Jadhav")?.bed_label).toBe("Labour room");
    expect(t.labs.abnormal.map((l) => l.patient_name)).toEqual(["Farah Shaikh"]);
    expect(t.bp_flags[0]?.bp).toBe("146/94");
    expect(t.queue.urgent).toBeGreaterThanOrEqual(2);
    if (weekdayKey(boot.today) !== "sun") expect(t.diary.some((d) => d.pregnancy)).toBe(true);
  });

  it("works out each pregnancy's dates and timeline from the clinic's schedule", async () => {
    const list = await pregnancies();
    expect(list).toHaveLength(18);
    const sneha = list.find((p) => p.patient_name === "Sneha Patil")!;
    expect(sneha.week_label).toBe("20+3");
    expect(sneha.edd).toBe(addDays(boot.today, 280 - 143));
    expect(sneha.next?.id).toBe("anomaly_scan");
    const r = await b.get<{ timeline: Step[]; dates: { label: string; trimester: number }; visits: unknown[]; scans: { form_f: { status: string } | null }[] }>(`/api/obgyn/pregnancies/${sneha.id}`);
    expect(r.status, r.text).toBe(200);
    const by = Object.fromEntries(r.json.timeline.map((s) => [s.id, s]));
    expect(r.json.dates.label).toBe("20 weeks 3 days");
    expect(by.first_visit!.status).toBe("done");
    expect(by.dating_scan!.status).toBe("done");
    expect(by.nt_scan!.status).toBe("done");
    expect(by.visits_4!.status).toBe("booked");
    expect(by.visits_4!.count?.done).toBe(3);
    expect(by.anomaly_scan!.status).toBe("due");
    expect(by.anomaly_scan!.service?.price_label).toBe("₹3,500");
    expect(by.gtt!.status).toBe("later");
    expect(r.json.scans.every((s) => s.form_f?.status === "complete")).toBe(true);
    const high = list.filter((p) => p.high_risk).map((p) => p.patient_name).sort();
    expect(high).toEqual(["Farah Shaikh", "Pallavi Deshmukh"]);
  });

  it("gives the front desk the dates and schedule, not visits, scans or results", async () => {
    await b.as("frontdesk");
    const list = await pregnancies();
    const p = list.find((x) => x.patient_name === "Pallavi Deshmukh")!;
    const r = await b.get<{ timeline: unknown[]; visits: unknown; scans: unknown; labs: unknown; vitals: unknown }>(`/api/obgyn/pregnancies/${p.id}`);
    expect(r.status, r.text).toBe(200);
    expect(r.json.timeline.length).toBeGreaterThan(5);
    expect(r.json.visits).toBeNull();
    expect(r.json.scans).toBeNull();
    expect(r.json.labs).toBeNull();
    expect(r.json.vitals).toBeNull();
    for (const path of ["/api/obgyn/labs", "/api/obgyn/scans", "/api/obgyn/form-f", "/api/obgyn/visits", "/api/r/prescription", "/api/r/consult_note"]) expect((await b.get(path)).status, path).toBe(403);
    const pt = await b.get<{ prescriptions: unknown[]; scans: unknown; labs: unknown }>(`/api/obgyn/patients/${p.patient_id}`);
    expect(pt.json.prescriptions).toEqual([]);
    expect(pt.json.scans).toBeNull();
    const core = await b.get<{ prescriptions: unknown[] }>(`/api/clinic/patients/${p.patient_id}`);
    expect(core.json.prescriptions).toEqual([]);
    expect((await b.post("/api/obgyn/visits", { pregnancy_id: p.id, bp_sys: 120, bp_dia: 80 })).status).toBe(403);
  });

  it("leaves risk flags, her history, notes and the discharge summary out of what the front desk is sent", async () => {
    await b.as("frontdesk");
    // Pallavi is high risk (high blood pressure, 35 or more): the front desk is told neither.
    const p = (await pregnancies()).find((x) => x.patient_name === "Pallavi Deshmukh")!;
    expect(p.risk_labels).toEqual([]);
    expect(p.high_risk).toBe(false);
    const one = await b.get<{ pregnancy: Rec<{ risks: string[]; risk_note: string; blood_group: string; gravida: number | null }>; summary: Summary }>(`/api/obgyn/pregnancies/${p.id}`);
    expect(one.json.pregnancy.data).toMatchObject({ risks: [], risk_note: "", blood_group: "", gravida: null });
    expect(one.json.summary.risk_labels).toEqual([]);
    const generic = await b.get<Rec<Record<string, unknown>>>(`/api/r/pregnancy/${p.id}`);
    expect(generic.status, generic.text).toBe(200);
    for (const k of ["risks", "risk_note", "blood_group", "rh", "gravida", "birth_plan"]) expect(generic.json.data, k).not.toHaveProperty(k);
    const pt = await b.get<{ current: Summary | null }>(`/api/obgyn/patients/${p.patient_id}`);
    expect(pt.json.current?.risk_labels).toEqual([]);
    const today = await b.get<{ pregnancies: { high_risk: number }; diary: { pregnancy: { risk_labels: string[] } | null }[]; due_soon: { risk_labels: string[] }[] }>("/api/obgyn/today");
    expect(today.json.pregnancies.high_risk).toBe(0);
    expect(today.json.diary.every((d) => !d.pregnancy?.risk_labels.length)).toBe(true);
    expect(today.json.due_soon.every((d) => !d.risk_labels.length)).toBe(true);
    expect((await b.get<{ high_risk: unknown[] }>("/api/obgyn/reports")).json.high_risk).toEqual([]);
    // Ashwini came in with notes on how she was; her stay is the front desk's, those notes aren't.
    const adm = (await b.get<{ items: Rec<{ patient_name: string; notes: string; summary: string }>[] }>("/api/obgyn/admissions")).json.items.find((a) => a.data.patient_name === "Ashwini Jadhav")!;
    expect(adm.data.notes).toBe("");
    const stay = await b.get<{ admission: Rec<{ notes: string }>; summary: string }>(`/api/obgyn/admissions/${adm.id}`);
    expect(stay.json.admission.data.notes).toBe("");
    expect(stay.json.summary).toBe("");
    expect((await b.get(`/api/obgyn/admissions/${adm.id}/summary`)).status).toBe(403);
    expect((await b.get<Rec<Record<string, unknown>>>(`/api/r/admission/${adm.id}`)).json.data).not.toHaveProperty("notes");
    // The nurse reads them all.
    await b.as("nurse");
    expect((await pregnancies()).find((x) => x.patient_name === "Pallavi Deshmukh")?.risk_labels.length).toBeGreaterThan(0);
    expect((await b.get<{ admission: Rec<{ notes: string }>; summary: string }>(`/api/obgyn/admissions/${adm.id}`)).json.admission.data.notes).toMatch(/regular pains/);
  });

  it("keeps blood pressure flags and abnormal results for the doctor out of the front desk's Needs a person, and its counts", async () => {
    await b.as("owner");
    const all = await b.get<{ items: QueueItem[]; open: number; urgent: number }>("/api/queue");
    const clinical = all.json.items.filter((q) => /^Blood pressure \d+\/\d+ for |^Abnormal result for /.test(q.title));
    expect(clinical.length).toBeGreaterThanOrEqual(2);
    await b.as("frontdesk");
    const desk = await b.get<{ items: QueueItem[]; open: number; urgent: number }>("/api/queue");
    expect(desk.json.items.some((q) => clinical.some((x) => x.id === q.id))).toBe(false);
    // Her message about bleeding is still the front desk's to act on.
    expect(desk.json.items.some((q) => /^Urgent: Priyanka Kale/.test(q.title))).toBe(true);
    expect(desk.json.open).toBe(all.json.open - clinical.length);
    const counts = await b.get<{ queue: number; urgent: number }>("/api/counts");
    expect(counts.json.queue).toBe(desk.json.open);
    expect(counts.json.urgent).toBe(desk.json.urgent);
    const today = await b.get<{ queue: { open: number } }>("/api/obgyn/today");
    expect(today.json.queue.open).toBe(desk.json.open);
    // Nor can it close one it can't see.
    expect((await b.post(`/api/queue/${clinical[0]!.id}/done`)).status).toBe(404);
    await b.as("nurse");
    expect((await b.get<{ items: QueueItem[] }>("/api/queue")).json.items.filter((q) => clinical.some((x) => x.id === q.id))).toHaveLength(clinical.length);
  });

  it("lets the nurse record vitals, flags blood pressure over the limit for the doctor, and keeps clinical decisions with the doctor", async () => {
    await b.as("nurse");
    const list = await pregnancies();
    const p = list.find((x) => x.patient_name === "Kavya Iyer")!;
    const before = (await queue()).filter((q) => q.urgent).length;
    const r = await b.post<{ visit: Rec<{ week: string; bp_flag: boolean }>; flag: { title: string } | null }>("/api/obgyn/visits", { pregnancy_id: p.id, weight: 64.2, bp_sys: "150", bp_dia: "96", fhr: 144, urine_protein: "1", notes: "Mild headache yesterday, none now." });
    expect(r.status, r.text).toBe(201);
    expect(r.json.visit.data.week).toBe(p.week_label);
    expect(r.json.visit.data.bp_flag).toBe(true);
    expect(r.json.flag?.title).toMatch(/^Blood pressure 150\/96 for Kavya Iyer at \d+\+\d weeks: for Dr Meera Kulkarni to review$/);
    const q = await queue();
    expect(q.filter((x) => x.urgent).length).toBe(before + 1);
    const normal = await b.post<{ flag: unknown }>("/api/obgyn/visits", { pregnancy_id: p.id, bp_sys: 118, bp_dia: 76 });
    expect(normal.json.flag).toBeNull();
    expect((await b.patch(`/api/obgyn/pregnancies/${p.id}`, { risks: ["high_bp"] })).status).toBe(403);
    await b.as("doctor");
    const ok = await b.patch<Rec<{ risks: string[] }>>(`/api/obgyn/pregnancies/${p.id}`, { risks: ["high_bp"] });
    expect(ok.status, ok.text).toBe(200);
    expect(ok.json.data.risks).toContain("high_bp");
  });

  it("registers a pregnancy with its due date and flags, one ongoing at a time", async () => {
    await b.as("doctor");
    const pt = await patient("Mansi Shah");
    const lmp = addDays(boot.today, -60);
    const r = await b.post<Rec<{ edd: string; anc_no: string; risks: string[]; doctor_id: string }>>("/api/obgyn/pregnancies", { patient_id: pt.id, lmp, gravida: 1, para: 0, living: 0, abortions: 0, rh: "negative" });
    expect(r.status, r.text).toBe(201);
    expect(r.json.data.edd).toBe(addDays(lmp, 280));
    expect(r.json.data.anc_no).toMatch(/^ANC-\d{4}$/);
    expect(r.json.data.risks).toEqual(["rh_negative"]);
    expect(r.json.data.doctor_id).toBeTruthy();
    const again = await b.post("/api/obgyn/pregnancies", { patient_id: pt.id, lmp });
    expect(again.status).toBe(409);
    expect((await b.post("/api/obgyn/pregnancies", { patient_id: pt.id, lmp: addDays(boot.today, 3) })).status).toBe(400);
    expect((await b.post("/api/obgyn/pregnancies", { patient_id: pt.id, lmp, birth_plan: "Hoping it's a baby girl" })).status).toBe(400);
  });

  it("records a scan in pregnancy with its Form F, checks it's complete, and never takes the baby's sex", async () => {
    await b.as("doctor");
    const list = await pregnancies();
    const p = list.find((x) => x.patient_name === "Sana Ansari")!;
    const r = await b.post<{ scan: Rec<{ week: string; pregnancy_id: string }>; form_f: Rec<{ ref_no: string; status: string; missing: { field: string }[]; weeks: number }> }>("/api/obgyn/scans", { patient_id: p.patient_id, type: "dating", referred_by: "Self", findings: "Single live intrauterine pregnancy." });
    expect(r.status, r.text).toBe(201);
    expect(r.json.scan.data.pregnancy_id).toBe(p.id);
    expect(r.json.form_f.data.ref_no).toMatch(new RegExp(`^F/${boot.today.slice(0, 7)}/\\d{3}$`));
    expect(r.json.form_f.data.status).toBe("incomplete");
    expect(r.json.form_f.data.missing.map((m) => m.field)).toEqual(expect.arrayContaining(["relative", "result", "woman_declared", "doctor_declared"]));
    const id = r.json.form_f.id;
    await b.patch(`/api/obgyn/form-f/${id}`, { relative: "Imran Ansari", result: "Single live intrauterine pregnancy" });
    await b.post(`/api/obgyn/form-f/${id}/declare`, { who: "woman" });
    const done = await b.post<Rec<{ status: string; doctor_declared_on: string }>>(`/api/obgyn/form-f/${id}/declare`, { who: "doctor" });
    expect(done.json.data.status).toBe("complete");
    // Refused: the baby's sex in any form, deleting the register's records, making a Form F by hand.
    expect((await b.post(`/api/obgyn/scans/${r.json.scan.id}/report`, { findings: "Male foetus, growing well" })).status).toBe(400);
    expect((await b.patch(`/api/r/scan/${r.json.scan.id}`, { findings: "Gender: F" })).status).toBe(400);
    expect((await b.del(`/api/r/form_f/${id}`)).status).toBe(409);
    expect((await b.del(`/api/r/scan/${r.json.scan.id}`)).status).toBe(409);
    expect((await b.post("/api/r/form_f", { scan_id: r.json.scan.id, patient_name: "X" })).status).toBe(409);
    // Consultation notes (written through /api/r) refuse it too.
    const note = await b.post<Rec<{ patient_name: string }>>("/api/r/consult_note", { patient_id: p.patient_id, date: boot.today, reason: "pregnancy", complaint: "Mild nausea", plan: "Small frequent meals. Come in if she can't keep fluids down." });
    expect(note.status, note.text).toBe(201);
    expect(note.json.data.patient_name).toBe("Sana Ansari");
    expect((await b.patch(`/api/r/consult_note/${note.json.id}`, { findings: "Scan shows a baby girl" })).status).toBe(400);
    expect((await b.post("/api/r/consult_note", { patient_id: p.patient_id, date: boot.today, findings: "It's a boy" })).status).toBe(400);
  });

  it("keeps the month's register and the report for the Appropriate Authority, as JSON and CSV", async () => {
    await b.as("doctor");
    const reg = await b.get<{ rows: { serial: number; status: string; name: string }[]; counts: { total: number; incomplete: number }; due: string; clinic: { reg_no: string }; problems: string[] }>(`/api/obgyn/form-f?month=${boot.today.slice(0, 7)}`);
    expect(reg.status, reg.text).toBe(200);
    expect(reg.json.rows.map((x) => x.serial)).toEqual(reg.json.rows.map((_, i) => i + 1));
    expect(reg.json.clinic.reg_no).toBe("PMC/PCPNDT/0147/2019");
    const months = [boot.today.slice(0, 7), addDays(`${boot.today.slice(0, 7)}-01`, -1).slice(0, 7)];
    let incomplete = 0;
    for (const m of months) incomplete += (await b.get<{ counts: { incomplete: number } }>(`/api/obgyn/form-f?month=${m}`)).json.counts.incomplete;
    expect(incomplete).toBeGreaterThanOrEqual(1);
    const csv = await b.get(`/api/obgyn/form-f/report?month=${boot.today.slice(0, 7)}&format=csv`);
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toMatch(/text\/csv/);
    expect(csv.text).toMatch(/Serial no\.,Form F no\.,Date,Name/);
    const sent = await b.post("/api/obgyn/form-f/report/sent", { month: boot.today.slice(0, 7) });
    expect(sent.status).toBe(200);
  });

  it("flags an abnormal result for the doctor, and closes it when a doctor has seen it", async () => {
    await b.as("nurse");
    const pt = await patient("Kirti Rane");
    const order = await b.post<Rec<{ status: string }>>("/api/obgyn/labs", { patient_id: pt.id, test: "hb" });
    expect(order.status, order.text).toBe(201);
    expect(order.json.data.status).toBe("ordered");
    const before = (await queue()).length;
    const res = await b.post<Rec<{ status: string; abnormal: boolean }>>(`/api/obgyn/labs/${order.json.id}/result`, { result: "Haemoglobin 8.4 g/dL", value: 8.4, unit: "g/dL", abnormal: true });
    expect(res.json.data.status).toBe("result");
    const q = await queue();
    expect(q.length).toBe(before + 1);
    expect(q.some((x) => /^Abnormal result for Kirti Rane/.test(x.title))).toBe(true);
    await b.as("doctor");
    const seen = await b.post<Rec<{ status: string }>>(`/api/obgyn/labs/${order.json.id}/review`);
    expect(seen.json.data.status).toBe("reviewed");
    expect((await queue()).some((x) => /^Abnormal result for Kirti Rane/.test(x.title))).toBe(false);
  });

  it("lists vaccines due from the schedule and from earlier doses", async () => {
    await b.as("nurse");
    const r = await b.get<{ due: { source: string; vaccine: string; patient_name: string }[] }>("/api/obgyn/vaccines");
    expect(r.status, r.text).toBe(200);
    expect(r.json.due.some((d) => d.source === "schedule" && d.vaccine === "tdap" && d.patient_name === "Kavya Iyer")).toBe(true);
    expect(r.json.due.some((d) => d.source === "dose" && d.vaccine === "hpv")).toBe(true);
    const pt = await patient("Mansi Shah");
    const v = await b.post<{ vaccine: Rec<{ status: string }>; next: Rec<{ dose: number; status: string }> | null }>("/api/obgyn/vaccines", { patient_id: pt.id, vaccine: "hpv", dose: 1, given_on: boot.today, batch: "HP12345" });
    expect(v.json.vaccine.data.status).toBe("given");
    expect(v.json.next?.data.dose).toBe(2);
  });

  it("runs the maternity home: the bed board, admissions to free beds, packages billed, deposits, discharge", async () => {
    await b.as("frontdesk");
    const board = await b.get<{ beds: { id: string; free: boolean; admission: { patient_name: string } | null }[]; counts: { occupied: number; free: number } }>("/api/obgyn/beds");
    expect(board.status, board.text).toBe(200);
    expect(board.json.counts.occupied).toBe(2);
    expect(board.json.beds.find((x) => x.id === "labour")?.admission?.patient_name).toBe("Ashwini Jadhav");
    const list = await pregnancies();
    const neha = list.find((x) => x.patient_name === "Neha Kulkarni")!;
    const pkg = (await b.get<{ items: Rec<{ name: string }>[] }>("/api/r/treatment?q=normal%20delivery")).json.items[0]!;
    expect((await b.post("/api/obgyn/admissions", { patient_id: neha.patient_id, bed: "labour", reason: "delivery" })).status).toBe(409);
    const adm = await b.post<{ admission: Rec<{ ip_no: string; bed: string; invoice_id: string }>; invoice: Rec<{ status: string; paid: number }> | null }>("/api/obgyn/admissions", { patient_id: neha.patient_id, bed: "private_2", reason: "delivery", package_id: pkg.id, deposit: 2000000, deposit_mode: "upi" });
    expect(adm.status, adm.text).toBe(201);
    expect(adm.json.admission.data.ip_no).toMatch(/^IP-\d{4}$/);
    expect(adm.json.invoice?.data.status).toBe("part_paid");
    expect(adm.json.invoice?.data.paid).toBe(2000000);
    expect((await b.post("/api/obgyn/admissions", { patient_id: neha.patient_id, bed: "ward_3", reason: "delivery" })).status).toBe(409);
    // The front desk discharges; only a doctor writes the summary.
    expect((await b.post(`/api/obgyn/admissions/${adm.json.admission.id}/discharge`, { summary: "My own words" })).status).toBe(403);
    const out = await b.post<{ admission: Rec<{ status: string; summary: string }>; extra_invoice: Rec<{ items: { desc: string }[] }> | null }>(`/api/obgyn/admissions/${adm.json.admission.id}/discharge`, {});
    expect(out.status, out.text).toBe(200);
    expect(out.json.admission.data.status).toBe("discharged");
    // The summary is saved from the template, but it's clinical: the front desk doesn't get it back.
    expect(out.json.admission.data.summary).toBe("");
    expect(out.json.extra_invoice?.data.items[0]?.desc).toMatch(/^Private room: 1 day$/);
    const after = await b.get<{ counts: { occupied: number } }>("/api/obgyn/beds");
    expect(after.json.counts.occupied).toBe(2);
    await b.as("doctor");
    const saved = await b.get<{ summary: string }>(`/api/obgyn/admissions/${adm.json.admission.id}`);
    expect(saved.json.summary).toMatch(/^Discharge summary/);
    expect(saved.json.summary).toMatch(/Neha Kulkarni/);
  });

  it("records the birth, and the postnatal check follows from it", async () => {
    await b.as("doctor");
    const list = await pregnancies();
    const ashwini = list.find((x) => x.patient_name === "Ashwini Jadhav")!;
    const r = await b.post<Rec<{ status: string; delivery: string }>>(`/api/obgyn/pregnancies/${ashwini.id}/outcome`, { status: "delivered", date: boot.today, delivery: "normal", baby_weight: 3120 });
    expect(r.status, r.text).toBe(200);
    expect(r.json.data.status).toBe("delivered");
    const d = await b.get<{ timeline: Step[] }>(`/api/obgyn/pregnancies/${ashwini.id}`);
    const pn = d.json.timeline.find((s) => s.id === "postnatal")!;
    expect(pn.window.from).toBe(addDays(boot.today, 42));
    expect((await pregnancies()).some((x) => x.id === ashwini.id)).toBe(false);
  });

  it("produces reports: registrations, deliveries and the caesarean rate, scans and Form F, revenue by service, high-risk pregnancies", async () => {
    await b.as("owner");
    const r = await b.get<{ deliveries: { total: number; caesarean: number; caesarean_rate: number; normal: number; assisted: number }; scans: { total: number; form_f: { total: number; rate: number } }; revenue: { by_service: { name: string; amount: number }[] }; high_risk: { patient_name: string }[]; registrations: { total: number } }>("/api/obgyn/reports");
    expect(r.status, r.text).toBe(200);
    expect(r.json.deliveries.total).toBeGreaterThanOrEqual(10);
    expect(r.json.deliveries.caesarean).toBe(4);
    expect(r.json.deliveries.caesarean_rate).toBeGreaterThan(0.3);
    expect(r.json.scans.total).toBeGreaterThan(10);
    expect(r.json.scans.form_f.total).toBeGreaterThan(5);
    expect(r.json.revenue.by_service.some((x) => x.name === "Anomaly scan" && x.amount > 0)).toBe(true);
    expect(r.json.high_risk.map((x) => x.patient_name)).toEqual(expect.arrayContaining(["Farah Shaikh", "Pallavi Deshmukh"]));
  });

  it("checks the OB/GYN settings: the schedule, the blood pressure limit, beds in use", async () => {
    await b.as("owner");
    const s = await b.get<{ obgyn: { schedule: unknown[]; bp: { sys: number } } }>("/api/admin/settings");
    expect(s.json.obgyn.schedule.length).toBe(11);
    expect((await b.put("/api/admin/settings/obgyn", { bp: { sys: 300, dia: 90 } })).status).toBe(400);
    expect((await b.put("/api/admin/settings/obgyn", { schedule: [{ id: "x", name: "Bad", kind: "scan", from: 20, to: 10 }] })).status).toBe(400);
    const bp = await b.put<{ value: { bp: { sys: number; dia: number }; schedule: unknown[] } }>("/api/admin/settings/obgyn", { bp: { sys: 135, dia: 85 } });
    expect(bp.status, bp.text).toBe(200);
    expect(bp.json.value.bp).toEqual({ sys: 135, dia: 85 });
    expect(bp.json.value.schedule.length).toBe(11);
    const beds = await b.put("/api/admin/settings/obgyn", { beds: [{ id: "ward_1", name: "Ward bed 1", kind: "ward" }] });
    expect(beds.status).toBe(400);
    await b.put("/api/admin/settings/obgyn", { bp: { sys: 140, dia: 90 } });
  });
});

describe("OB/GYN OS on WhatsApp", () => {
  const sim = (phone: string, name: string, text: string) => b.post<{ conversation_id: string; outcome: string }>("/api/simulate", { phone, name, text });
  const conv = (id: string) => b.get<{ messages: { direction: string; status: string; body: string }[] }>(`/api/conversations/${id}`);
  let boot: Boot;

  beforeAll(async () => {
    boot = (await b.get<Boot>("/api/boot")).json;
    await b.as("frontdesk");
  });

  it("answers danger signs at once with call now, and puts an urgent item in front of a person", async () => {
    const pt = await patient("Manisha Thorat");
    const r = await sim(pt.data.phone, pt.data.name, "My waters broke and I have pain, what to do?");
    expect(r.json.outcome).toBe("danger");
    const c = await conv(r.json.conversation_id);
    const out = c.json.messages.filter((m) => m.direction === "out");
    expect(out[out.length - 1]?.status).toBe("sent");
    expect(out[out.length - 1]?.body).toMatch(/please call us now on \+91 90000 00400.*labour room is open 24 hours/);
    const q = await queue();
    expect(q.some((x) => x.urgent && /^Urgent: Manisha Thorat \(\d+\+\d weeks\) wrote about leaking fluid/.test(x.title))).toBe(true);
    const hi = await sim("9876511111", "", "मुझे बहुत ज़्यादा दर्द हो रहा है");
    expect(hi.json.outcome).toBe("danger");
    expect((await conv(hi.json.conversation_id)).json.messages.at(-1)?.body).toMatch(/कृपया अभी/);
  });

  it("answers a question about the baby's sex with the law, kindly, and nothing else", async () => {
    const r = await sim("9876511112", "Rina", "Can you tell me if it's a boy or girl? Please");
    expect(r.json.outcome).toBe("pcpndt");
    const q = (await queue()).find((x) => x.conversation_id === r.json.conversation_id)!;
    expect(q.draft).toMatch(/PCPNDT Act/);
    expect(q.draft).not.toMatch(/\b(he|she) (is|will be) a\b/i);
  });

  it("tells a known patient her week and due date from her record, and hands unknown numbers to a person", async () => {
    const pt = await patient("Sneha Patil");
    const r = await sim(pt.data.phone, pt.data.name, "What week am I?");
    expect(r.json.outcome).toBe("week");
    const q = (await queue()).find((x) => x.conversation_id === r.json.conversation_id)!;
    expect(q.draft).toMatch(/^Sneha, you're 20 weeks 3 days today, and your due date is /);
    expect(q.draft).toMatch(/Next: the anomaly scan/);
    const stranger = await sim("9876511113", "", "what week am I?");
    expect(stranger.json.outcome).toBe("handover");
  });

  it("books scans only with the radiologist, on his days, in the ultrasound room", async () => {
    const pt = await patient("Vaishali Kadam");
    // Monday: he isn't in on Mondays.
    expect(boot.product).toBe("obgyn");
    const r = await sim(pt.data.phone, pt.data.name, "Can I book the anomaly scan on Monday?");
    expect(r.json.outcome).toBe("offer");
    const q = (await queue()).find((x) => x.conversation_id === r.json.conversation_id)!;
    expect(q.draft).toMatch(/Dr Rohan Deshpande isn't in on Mondays, only on Tuesdays, Thursdays and Saturdays/);
    const offer = (q.payload?.action as { offer: { start: string; provider_id: string; chair_id: string }[] }).offer;
    expect(offer.length).toBeGreaterThan(0);
    for (const s of offer) expect(RAD).toContain(weekdayKey(s.start.slice(0, 10)));
    const rooms = (await b.get<{ items: Rec<{ name: string }>[] }>("/api/r/chair")).json.items;
    for (const s of offer) expect(rooms.find((x) => x.id === s.chair_id)?.data.name).toBe("Ultrasound room");
    expect((await b.post(`/api/queue/${q.id}/approve`)).status).toBe(200);
    const pick = await sim(pt.data.phone, pt.data.name, "1");
    expect(pick.json.outcome).toBe("book");
    const booking = (await queue()).find((x) => x.conversation_id === r.json.conversation_id)!;
    expect((await b.post(`/api/queue/${booking.id}/approve`)).status).toBe(200);
    const appts = await b.get<{ items: Rec<{ treatment_name: string; source: string }>[] }>(`/api/r/appointment?parent=${pt.id}&status=booked`);
    expect(appts.json.items.some((a) => a.data.treatment_name === "Anomaly scan" && a.data.source === "whatsapp")).toBe(true);
    // A gynae consultation is never offered with the radiologist or the nurse.
    const g = await patient("Payal Jain");
    const c = await sim(g.data.phone, g.data.name, "I want to book a consultation for PCOS next week");
    const cq = (await queue()).find((x) => x.conversation_id === c.json.conversation_id)!;
    expect(cq.draft).toMatch(/^Hi Payal, Dr Aditi Joshi has /);
  });

  it("answers report and prescription questions from her records", async () => {
    const pt = await patient("Komal Shinde");
    const r = await sim(pt.data.phone, pt.data.name, "Is my report ready?");
    expect(r.json.outcome).toBe("report");
    const q = (await queue()).find((x) => x.conversation_id === r.json.conversation_id)!;
    expect(q.draft).toMatch(/isn't ready yet/);
    const tanvi = await patient("Tanvi Kulkarni");
    const rx = await sim(tanvi.data.phone, tanvi.data.name, "Please send my prescription");
    expect(rx.json.outcome).toBe("rx");
    expect((await queue()).find((x) => x.conversation_id === rx.json.conversation_id)?.draft).toMatch(/\/p\/rx\//);
  });

  it("sends the demo's chats through the real pipeline", async () => {
    const titles = (await queue()).map((x) => x.title).join("\n");
    expect(titles).toMatch(/Urgent: Priyanka Kale \(14\+2 weeks\) wrote about bleeding/);
    expect(titles).toMatch(/Aarti Gaikwad asked about the baby's sex/);
    expect(titles).toMatch(/Komal Shinde asked which week she is/);
    // Her result's title names the test, never "abnormal": the front desk approves this reply.
    expect(titles).toMatch(/Farah Shaikh asked about her glucose tolerance test result: for Dr Meera Kulkarni to call her/);
    expect(titles).not.toMatch(/Farah Shaikh asked about a result marked abnormal/);
    const rutuja = await patient("Rutuja Pawar");
    const appts = await b.get<{ items: Rec<{ treatment_name: string; source: string; start: string }>[] }>(`/api/r/appointment?parent=${rutuja.id}`);
    const nt = appts.json.items.find((a) => a.data.treatment_name === "NT scan" && a.data.source === "whatsapp");
    expect(nt).toBeTruthy();
    expect(RAD).toContain(weekdayKey(nt!.data.start.slice(0, 10)));
  });
});

describe("OB/GYN OS jobs", () => {
  beforeAll(async () => {
    await b.as("owner");
  });
  const run = async (job: string) => {
    const r = await b.post<{ result: Record<string, number> }>("/api/admin/jobs/run", { job });
    expect(r.status, r.text).toBe(200);
    return r.json.result[job]!;
  };

  it("sends discreet schedule, vaccine, postnatal and screening reminders once each", async () => {
    for (const job of ["steps", "vaccines", "postnatal", "screening"]) {
      const n = await run(job);
      expect(n, job).toBeGreaterThan(0);
      expect(await run(job), `${job} again`).toBe(0);
    }
    const msgs = await env.DB.prepare("SELECT body FROM messages WHERE json_extract(meta, '$.scheduled') = 1").all<{ body: string }>();
    expect(msgs.results.length).toBeGreaterThan(3);
    for (const m of msgs.results) expect(m.body).not.toMatch(/scan|test|pregnan|vaccin|tdap|baby|deliver|pap|hpv/i);
  });

  it("puts the Form F report reminder in front of the team, once", async () => {
    await env.DB.prepare("DELETE FROM settings WHERE key = 'obgyn_reports'").run();
    await env.DB.prepare("DELETE FROM queue WHERE json_extract(payload, '$.formf_month') IS NOT NULL").run();
    expect(await run("formf")).toBe(1);
    expect(await run("formf")).toBe(0);
    expect((await queue()).some((q) => /^Send the Form F report for /.test(q.title))).toBe(true);
  });

  it("runs the week-by-week notes and the clinic core's reminders", async () => {
    expect(await run("weekly")).toBeGreaterThanOrEqual(0);
    expect(await run("reminders")).toBeGreaterThanOrEqual(0);
  });
});
