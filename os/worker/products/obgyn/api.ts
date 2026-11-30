// OB/GYN OS's API, at /api/obgyn/ (the clinic core's calendar, slots,
// bookings and prescriptions are at /api/clinic/). Every route checks the
// signed-in role's access to its module; clinical parts of a response are
// left out for roles that can't read them (the front desk sees a
// pregnancy's dates and schedule, not its visits, scans or results).

import { Hono } from "hono";
import type { Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { addDays, addMonths, daysBetween, formatDate, formatMonth, formatTime, lastDayOfMonth, prevMonth } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { invoiceTotals } from "../../../shared/invoice.ts";
import { ADMIT_REASONS, DELIVERY_TYPES, INDICATIONS, LAB_STATUSES, PREGNANCY_STATUSES, PROCEDURES, SCAN_TYPES, VACCINE_STATUSES } from "../../../shared/products/obgyn/entities.ts";
import { datesOf, DECLARATIONS, formFMissing, mentionsFoetalSex, reportDue, SEX_REFUSED, TRIMESTERS, weeksLabel } from "../../../shared/products/obgyn/pregnancy.ts";
import { createRec, getRec, getSetting, listAll, mustGet, setSetting, updateRec } from "../../db.ts";
import { can, need, nowOf, todayOf, type AppEnv, type Ctx } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, body, HttpError } from "../../http.ts";
import { basicToday } from "../../today.ts";
import { openCounts } from "../../queue.ts";
import { brandOf, businessOf } from "../../settings.ts";
import { dayAppointments, patientBasics, resources, type Appt, type Treatment } from "../../clinic.ts";
import { recordPayment, type Inv, type Pay } from "../../billing.ts";
import { APPOINTMENT_STATUSES } from "../../../shared/clinic/entities.ts";
import { entityOf } from "../../../shared/entities.ts";
import {
  ageOn,
  bedName,
  byIds,
  byParents,
  dayLabel,
  labLabel,
  obgynSettings,
  scanLabel,
  stepView,
  timelines,
  vaccineLabel,
  type Admission,
  type FormF,
  type Lab,
  type PatientFull,
  type Preg,
  type Scan,
  type Vax,
  type Visit,
} from "./data.ts";
import { checkBed, saveAdmission, saveFormF, saveLab, savePregnancy, saveScan, saveVaccine, saveVisit } from "./records.ts";
import { dischargeSummary } from "./summary.ts";

export const obgynApi = new Hono<AppEnv>();

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const monthOr = (v: string | undefined, fallback: string) => (v && MONTH.test(v) ? v : fallback);

// ---------- Clinical detail, for the roles that may read it ----------
//
// The front desk books, bills and admits, so it sees a pregnancy's dates and
// schedule and a stay's bed, package and deposit, but none of the clinical
// detail around them: risk flags and their notes, her history and blood
// group, the birth plan, notes on the outcome, how she came in and the
// discharge summary. The same rule as the app's (useAccess, src/pages/obgyn/kit.tsx).

const clinicalOk = (c: Ctx) => can(c, "antenatal") || can(c, "clinical");

/** A pregnancy summed up, without its risk flags for a role that may not read them. */
function bareSummary<T extends { risks: string[]; risk_labels: string[]; high_risk: boolean }>(c: Ctx, s: T): T {
  return clinicalOk(c) ? s : { ...s, risks: [], risk_labels: [], high_risk: false };
}

/** A pregnancy's record, without its clinical parts for a role that may not read them. */
function barePreg(c: Ctx, p: Rec<Preg>): Rec<Preg> {
  if (clinicalOk(c)) return p;
  return { ...p, data: { ...p.data, gravida: null, para: null, living: null, abortions: null, blood_group: "", rh: "", risks: [], risk_note: "", birth_plan: "", outcome_note: "" } };
}

/** A stay in the maternity home, without how she came in and the discharge summary for a role that may not read them. */
function bareAdmission<T extends Rec<Admission>>(c: Ctx, a: T): T {
  return clinicalOk(c) ? a : { ...a, data: { ...a.data, notes: "", summary: "" } };
}

// ---------- Today ----------

/** The clinic's day: the diary, what's overdue in the schedule, due dates within two weeks, the maternity home, flags for the doctor and the Form F report. */
obgynApi.get("/today", async (c) => {
  need(c, "dashboard");
  const env = c.env;
  const now = nowOf(env);
  const today = now.date;
  const [basics, appts, res, s, ongoing, admitted, abnormal, waitingLabs, forms] = await Promise.all([
    basicToday(env),
    dayAppointments(env, today),
    resources(env),
    obgynSettings(env),
    can(c, "pregnancy") ? listAll<Preg>(env.DB, "pregnancy", { status: ["ongoing"] }) : Promise.resolve([] as Rec<Preg>[]),
    can(c, "maternity") ? listAll<Admission>(env.DB, "admission", { status: ["admitted"] }) : Promise.resolve([] as Rec<Admission>[]),
    can(c, "labs") ? listAll<Lab>(env.DB, "lab_test", { status: ["result"] }) : Promise.resolve([] as Rec<Lab>[]),
    can(c, "labs") ? listAll<Lab>(env.DB, "lab_test", { status: ["ordered", "sample"] }) : Promise.resolve([] as Rec<Lab>[]),
    can(c, "scans") ? listAll<FormF>(env.DB, "form_f", { from: `${today.slice(0, 7)}-01`, to: today }) : Promise.resolve([] as Rec<FormF>[]),
  ]);
  const live = appts.filter((a) => a.data.status !== "cancelled");
  // Risk flags only for the roles that may read them: the diary, the schedule's steps, due dates and the count.
  const t = (await timelines(env, ongoing, s, res)).map((x) => ({ ...x, summary: bareSummary(c, x.summary) }));
  const byPatient = new Map(t.map((x) => [x.p.data.patient_id, x.summary]));
  const patients = live.length ? await byIds<PatientFull>(env, "patient", live.map((a) => a.data.patient_id)) : [];
  const statuses = entityOf("obgyn", "appointment")?.statuses ?? APPOINTMENT_STATUSES;
  const who = (id: string) => res.providers.find((p) => p.id === id)?.data.name ?? "";
  const diary = live.map((a) => {
    const preg = byPatient.get(a.data.patient_id);
    return {
      id: a.id,
      start: a.data.start,
      end: a.data.end,
      time_label: formatTime(a.data.start),
      patient_id: a.data.patient_id,
      patient_name: a.data.patient_name,
      provider_id: a.data.provider_id,
      doctor: who(a.data.provider_id),
      chair_id: a.data.chair_id,
      room: res.chairs.find((r) => r.id === a.data.chair_id)?.data.name ?? "",
      treatment_id: a.data.treatment_id,
      treatment_name: a.data.treatment_name,
      status: a.data.status,
      status_label: optionLabel(statuses, a.data.status),
      alert: patients.find((p) => p.id === a.data.patient_id)?.data.alert ?? "",
      pregnancy: preg ? { id: preg.id, week_label: preg.week_label, trimester: preg.trimester, high_risk: preg.high_risk, risk_labels: preg.risk_labels } : null,
    };
  });
  // The schedule: steps overdue (scans and tests first), and due now but not booked (not for a woman who's admitted).
  const inBed = new Set(admitted.map((a) => a.data.patient_id));
  const steps = t.filter(({ p }) => !inBed.has(p.data.patient_id)).flatMap(({ p, steps: st, summary }) =>
    st
      .filter((x) => x.status === "overdue" || x.status === "due")
      .map((x) => ({
        pregnancy_id: p.id,
        patient_id: p.data.patient_id,
        patient_name: p.data.patient_name,
        week_label: summary.week_label,
        step_id: x.id,
        step: x.name,
        kind: x.kind,
        status: x.status,
        due_by: x.next_due ?? x.window.to,
        due_by_label: dayLabel(x.next_due ?? x.window.to, today),
        days_late: x.status === "overdue" ? Math.max(0, daysBetween(x.next_due ?? x.window.to, today)) : 0,
        service_id: x.service_id,
        high_risk: summary.high_risk,
      })),
  );
  const rank = (k: string) => (k === "scan" ? 0 : k === "test" ? 1 : k === "vaccine" ? 2 : 3);
  const overdue = steps.filter((x) => x.status === "overdue").sort((a, b) => rank(a.kind) - rank(b.kind) || b.days_late - a.days_late);
  const dueNow = steps.filter((x) => x.status === "due").sort((a, b) => a.due_by.localeCompare(b.due_by));
  const dueSoon = t
    .map((x) => x.summary)
    .filter((x) => x.days_to_go <= 14)
    .sort((a, b) => a.edd.localeCompare(b.edd))
    .map((x) => ({ pregnancy_id: x.id, patient_id: x.patient_id, patient_name: x.patient_name, edd: x.edd, edd_label: x.edd_label, days_to_go: x.days_to_go, week_label: x.week_label, risk_labels: x.risk_labels, high_risk: x.high_risk, doctor: x.doctor, admitted: admitted.some((a) => a.data.patient_id === x.patient_id) }));
  // BP flags from the last week's visits, for those who may read visits.
  const flags = can(c, "antenatal") ? (await listAll<Visit>(env.DB, "anc_visit", { from: addDays(today, -7), to: today })).filter((v) => v.data.bp_flag).map((v) => ({ visit_id: v.id, pregnancy_id: v.data.pregnancy_id, patient_id: v.data.patient_id, patient_name: v.data.patient_name, bp: `${v.data.bp_sys}/${v.data.bp_dia}`, date: v.data.date, date_label: dayLabel(v.data.date, today), week_label: v.data.week })) : [];
  const month = today.slice(0, 7);
  const last = prevMonth(month);
  const sent = (await getSetting<Record<string, { on: string; by: string }>>(env.DB, "obgyn_reports", {}))[last];
  const lastForms = can(c, "scans") ? await listAll<FormF>(env.DB, "form_f", { from: `${last}-01`, to: lastDayOfMonth(last) }) : [];
  return c.json({
    ...basics,
    // What's open for this role: readings and results for the doctor aren't the front desk's to count.
    queue: await openCounts(c),
    appointments: live.length,
    diary,
    counts: {
      total: live.length,
      waiting: live.filter((a) => a.data.status === "arrived").length,
      with_doctor: live.filter((a) => a.data.status === "in_chair").length,
      done: live.filter((a) => a.data.status === "done").length,
      no_show: live.filter((a) => a.data.status === "no_show").length,
      unconfirmed: live.filter((a) => a.data.status === "booked").length,
    },
    pregnancies: {
      ongoing: t.length,
      first: t.filter((x) => x.summary.trimester === 1).length,
      second: t.filter((x) => x.summary.trimester === 2).length,
      third: t.filter((x) => x.summary.trimester === 3).length,
      high_risk: t.filter((x) => x.summary.high_risk).length,
    },
    overdue,
    due_now: dueNow,
    due_soon: dueSoon,
    maternity: can(c, "maternity")
      ? {
          beds: s.beds.filter((b) => b.active).length,
          occupied: admitted.length,
          patients: admitted.map((a) => ({ admission_id: a.id, patient_id: a.data.patient_id, patient_name: a.data.patient_name, bed: a.data.bed, bed_label: bedName(s.beds, a.data.bed), reason: a.data.reason, reason_label: optionLabel(ADMIT_REASONS, a.data.reason), since: a.data.admitted_at, since_label: `${dayLabel(a.data.admitted_at.slice(0, 10), today)} at ${formatTime(a.data.admitted_at)}`, days: daysBetween(a.data.admitted_at.slice(0, 10), today), doctor: who(a.data.doctor_id) })),
        }
      : null,
    labs: can(c, "labs")
      ? {
          abnormal: abnormal.filter((l) => l.data.abnormal).map((l) => ({ id: l.id, patient_id: l.data.patient_id, patient_name: l.data.patient_name, test: l.data.test, test_label: labLabel(l.data.test), result: l.data.result, result_on: l.data.result_on, result_on_label: l.data.result_on ? dayLabel(l.data.result_on, today) : "" })),
          waiting: waitingLabs.length,
        }
      : null,
    bp_flags: flags,
    form_f: can(c, "scans")
      ? {
          month,
          month_label: formatMonth(month),
          filled: forms.length,
          incomplete: forms.filter((f) => f.data.status !== "complete").length,
          report: { month: last, month_label: formatMonth(last), forms: lastForms.length, incomplete: lastForms.filter((f) => f.data.status !== "complete").length, due: reportDue(last), due_label: dayLabel(reportDue(last), today), days_left: daysBetween(today, reportDue(last)), sent: !!sent, sent_on: sent?.on ?? null },
          registration: { reg_no: s.pcpndt.reg_no, valid_until: s.pcpndt.valid_until, expiring: !!s.pcpndt.valid_until && s.pcpndt.valid_until <= addDays(today, 60) },
        }
      : null,
  });
});

// ---------- The schedule ----------

/** The clinic's schedule with each step's service and price (Settings edits it as part of the "obgyn" setting). */
obgynApi.get("/schedule", async (c) => {
  need(c, "pregnancy");
  const [s, res] = await Promise.all([obgynSettings(c.env), resources(c.env)]);
  return c.json({
    steps: s.schedule.map((x) => {
      const t = res.treatments.find((y) => y.id === x.service_id);
      return { ...x, weeks_label: weeksLabel(x), service: t ? { id: t.id, name: t.data.name, price: t.data.price, price_label: money(t.data.price) } : null };
    }),
  });
});

// ---------- Pregnancies ----------

/** Ongoing pregnancies (or ?status=delivered|ended|all), with their week, due date, flags and next step. Filters: q, doctor, risk=1, trimester=1|2|3, due_within (days). */
obgynApi.get("/pregnancies", async (c) => {
  need(c, "pregnancy");
  const q = c.req.query();
  const status = q.status === "all" ? undefined : [q.status && ["ongoing", "delivered", "ended"].includes(q.status) ? q.status : "ongoing"];
  const list = await listAll<Preg>(c.env.DB, "pregnancy", { status, q: q.q || null, ref: q.doctor || null });
  const t = await timelines(c.env, list);
  let items = t.map((x) => bareSummary(c, x.summary));
  if (q.risk === "1") items = items.filter((x) => x.high_risk);
  if (["1", "2", "3"].includes(q.trimester ?? "")) items = items.filter((x) => x.trimester === Number(q.trimester));
  if (q.due_within && Number(q.due_within) > 0) items = items.filter((x) => x.days_to_go <= Number(q.due_within));
  items.sort((a, b) => (a.status === "ongoing" ? a.edd.localeCompare(b.edd) : b.outcome_on.localeCompare(a.outcome_on)));
  return c.json({ items, total: items.length });
});

/** Registers a pregnancy: { patient_id, lmp | edd_scan, gravida, para, living, abortions, blood_group, rh, risks, doctor_id, birth_plan, weekly }. */
obgynApi.post("/pregnancies", async (c) => {
  const u = need(c, "pregnancy", "edit");
  const b = await body(c.req.raw, 20_000);
  return c.json(await savePregnancy(c.env, b, u.id), 201);
});

/** One pregnancy: its dates, timeline, visits and vitals, scans with Form F, tests, vaccines, admissions, appointments and bills (each only for roles that may read it). */
obgynApi.get("/pregnancies/:id", async (c) => {
  need(c, "pregnancy");
  const env = c.env;
  const p = await mustGet<Preg>(env.DB, c.req.param("id"), "pregnancy");
  const now = nowOf(env);
  const [patient, res, s] = await Promise.all([mustGet<PatientFull>(env.DB, p.data.patient_id, "patient"), resources(env), obgynSettings(env)]);
  const [{ steps, summary }] = await timelines(env, [p], s, res);
  const on = p.data.status === "ongoing" ? now.date : p.data.outcome_on || now.date;
  const d = datesOf(p.data, on);
  const [visits, scans, forms, labs, vaccines, admissions, appts, invoices] = await Promise.all([
    can(c, "antenatal") ? listAll<Visit>(env.DB, "anc_visit", { parent: p.id, sort: "day" }) : Promise.resolve(null),
    can(c, "scans") ? listAll<Scan>(env.DB, "scan", { ref: p.id, sort: "day" }) : Promise.resolve(null),
    can(c, "scans") ? listAll<FormF>(env.DB, "form_f", { ref: p.data.patient_id }) : Promise.resolve([] as Rec<FormF>[]),
    can(c, "labs") ? listAll<Lab>(env.DB, "lab_test", { ref: p.id, sort: "day" }) : Promise.resolve(null),
    can(c, "labs") ? listAll<Vax>(env.DB, "vaccine", { ref: p.id, sort: "day" }) : Promise.resolve(null),
    can(c, "maternity") ? listAll<Admission>(env.DB, "admission", { ref: p.id }) : Promise.resolve(null),
    listAll<Appt>(env.DB, "appointment", { parent: p.data.patient_id, sort: "start" }),
    can(c, "billing") ? listAll<Inv>(env.DB, "invoice", { parent: p.data.patient_id, sort: "-day" }) : Promise.resolve(null),
  ]);
  const who = (id: string) => res.providers.find((x) => x.id === id)?.data.name ?? "";
  const from = d ? addDays(d.lmp, -14) : "0000";
  return c.json({
    pregnancy: barePreg(c, p),
    summary: bareSummary(c, summary),
    patient: { id: patient.id, code: patient.data.code, name: patient.data.name, phone: patient.data.phone, dob: patient.data.dob, age: ageOn(patient.data.dob, now.date), alert: patient.data.alert, language: patient.data.language },
    dates: d ? { ...d, edd_lmp: p.data.edd_lmp, edd_scan: p.data.edd_scan, edd_label: formatDate(d.edd, { weekday: true }), lmp_label: formatDate(d.lmp), trimester_label: TRIMESTERS[d.trimester], days_to_go: daysBetween(now.date, d.edd) } : null,
    timeline: steps.map((x) => stepView(x, res, now.date)),
    visits: visits?.map((v) => ({ ...v, doctor: who(v.data.provider_id) })) ?? null,
    vitals: visits ? { weight: visits.filter((v) => v.data.weight !== null).map((v) => ({ date: v.data.date, week: v.data.week, value: v.data.weight })), bp: visits.filter((v) => v.data.bp_sys !== null).map((v) => ({ date: v.data.date, week: v.data.week, sys: v.data.bp_sys, dia: v.data.bp_dia, high: v.data.bp_flag })), fundal: visits.filter((v) => v.data.fundal_height !== null).map((v) => ({ date: v.data.date, week: v.data.week, value: v.data.fundal_height })), limit: s.bp } : null,
    scans: scans?.map((x) => {
      const f = forms.find((y) => y.data.scan_id === x.id);
      return { ...x, type_label: scanLabel(x.data.type), doctor: who(x.data.provider_id), form_f: f ? { id: f.id, ref_no: f.data.ref_no, status: f.data.status, missing: f.data.missing ?? [] } : null };
    }) ?? null,
    labs: labs?.map((l) => ({ ...l, test_label: labLabel(l.data.test), status_label: optionLabel(LAB_STATUSES, l.data.status) })) ?? null,
    vaccines: vaccines?.map((v) => ({ ...v, vaccine_label: vaccineLabel(v.data.vaccine), status_label: optionLabel(VACCINE_STATUSES, v.data.status) })) ?? null,
    admissions: admissions?.map((a) => ({ ...bareAdmission(c, a), bed_label: bedName(s.beds, a.data.bed), reason_label: optionLabel(ADMIT_REASONS, a.data.reason) })) ?? null,
    appointments: {
      upcoming: appts.filter((a) => a.data.start >= now.at && ["booked", "confirmed", "arrived", "in_chair"].includes(a.data.status)).map((a) => ({ ...a, doctor: who(a.data.provider_id) })),
      past: appts.filter((a) => a.data.start < now.at && a.data.start.slice(0, 10) >= from).reverse().map((a) => ({ ...a, doctor: who(a.data.provider_id) })),
    },
    invoices,
    labels: { status: optionLabel(PREGNANCY_STATUSES, p.data.status), delivery: optionLabel(DELIVERY_TYPES, p.data.delivery) },
  });
});

/** Changes a pregnancy's record (dates, flags, doctor, birth plan, week-by-week notes). The same as PATCH /api/r/pregnancy/:id. */
obgynApi.patch("/pregnancies/:id", async (c) => {
  const u = need(c, "pregnancy", "edit");
  const b = await body(c.req.raw, 20_000);
  const { anc_no: _a, edd: _e, edd_lmp: _l, reminded: _r, package_invoice_id: _p, ...patch } = b;
  return c.json(await savePregnancy(c.env, patch, u.id, c.req.param("id")));
});

/** The birth, or how it ended: { status: "delivered" | "ended", date, delivery?, babies?, baby_weight?, note? }. */
obgynApi.post("/pregnancies/:id/outcome", async (c) => {
  const u = need(c, "pregnancy", "edit");
  const b = await body<{ status?: string; date?: string; delivery?: string; babies?: number; baby_weight?: number; note?: string }>(c.req.raw, 8000);
  if (b.status !== "delivered" && b.status !== "ended") throw bad("Choose delivered or ended early.", "status");
  const date = str(b.date) || todayOf(c.env);
  if (!DATE.test(date) || date > todayOf(c.env)) throw bad("Give the date, today or earlier.", "date");
  const patch: Record<string, unknown> = { status: b.status, outcome_on: date, outcome_note: str(b.note) };
  if (b.status === "delivered") Object.assign(patch, { delivery: b.delivery, babies: b.babies ?? 1, baby_weight: b.baby_weight ?? null });
  return c.json(await savePregnancy(c.env, patch, u.id, c.req.param("id")));
});

/** Bills the pregnancy care package: a draft invoice for the package service, linked to the pregnancy. */
obgynApi.post("/pregnancies/:id/package", async (c) => {
  const u = need(c, "billing", "edit");
  const env = c.env;
  const p = await mustGet<Preg>(env.DB, c.req.param("id"), "pregnancy");
  if (p.data.package_invoice_id) {
    const inv = await getRec<Inv>(env.DB, p.data.package_invoice_id, "invoice");
    if (inv && inv.data.status !== "cancelled") throw new HttpError(409, "The care package is already billed for this pregnancy.");
  }
  const { treatment_id } = await body<{ treatment_id?: string }>(c.req.raw, 2000);
  const res = await resources(env);
  const pkg = treatment_id ? res.treatments.find((t) => t.id === treatment_id) : res.treatments.find((t) => t.data.category === "antenatal_care" && /package/i.test(t.data.name));
  if (!pkg) throw bad("Add the pregnancy care package to the price list first.", "treatment_id");
  const patient = await mustGet<PatientFull>(env.DB, p.data.patient_id, "patient");
  const inv = await createRec<Inv>(env.DB, "invoice", { party_entity: "patient", party_id: patient.id, party_name: patient.data.name, party_phone: patient.data.phone, link_id: p.id, date: todayOf(env), items: [{ desc: pkg.data.name, hsn: "9993", qty: 1, rate: pkg.data.price, tax: pkg.data.tax ?? 0 }], discount: 0, status: "draft" }, { user: u.id, today: todayOf(env) });
  await updateRec(env.DB, "pregnancy", p.id, { package_invoice_id: inv.id }, { user: u.id, quiet: true });
  return c.json(inv, 201);
});

// ---------- Antenatal visits ----------

/** A pregnancy's visits (?pregnancy_id=), or the latest across the clinic (?from=&to=). */
obgynApi.get("/visits", async (c) => {
  need(c, "antenatal");
  const q = c.req.query();
  const today = todayOf(c.env);
  const items = q.pregnancy_id ? await listAll<Visit>(c.env.DB, "anc_visit", { parent: q.pregnancy_id, sort: "day" }) : await listAll<Visit>(c.env.DB, "anc_visit", { from: q.from || addDays(today, -30), to: q.to || today, sort: "-day" });
  return c.json({ items });
});

/** Records a visit: { pregnancy_id, date?, weight, bp_sys, bp_dia, fundal_height, fhr, presentation, swelling, urine_protein, urine_sugar, notes, next_visit, provider_id?, appointment_id? }. Blood pressure at or over the limit raises an urgent item for the doctor (returned as flag). */
obgynApi.post("/visits", async (c) => {
  const u = need(c, "antenatal", "edit");
  const b = await body(c.req.raw, 20_000);
  if (!str(b.pregnancy_id)) throw bad("Choose the pregnancy.", "pregnancy_id");
  if (!b.provider_id && u.link_id) b.provider_id = u.link_id;
  const { week: _w, bp_flag: _f, patient_id: _p, ...input } = b;
  const r = await saveVisit(c.env, input, u.id);
  return c.json(r, 201);
});

// ---------- Scans and Form F ----------

/** Scans, newest first: ?month=YYYY-MM, ?type=, ?patient_id=. Each with its Form F's number and completeness. */
obgynApi.get("/scans", async (c) => {
  need(c, "scans");
  const q = c.req.query();
  const month = q.month && MONTH.test(q.month) ? q.month : null;
  const items = await listAll<Scan>(c.env.DB, "scan", { parent: q.patient_id || null, from: month ? `${month}-01` : null, to: month ? lastDayOfMonth(month) : null, match: q.type ? { type: q.type } : undefined, sort: "-day" });
  const forms = await byParents<FormF>(c.env, "form_f", items.map((s) => s.id));
  const res = await resources(c.env);
  return c.json({
    items: items.map((s) => {
      const f = forms.find((x) => x.data.scan_id === s.id);
      return { ...s, type_label: scanLabel(s.data.type), doctor: res.providers.find((p) => p.id === s.data.provider_id)?.data.name ?? "", form_f: f ? { id: f.id, ref_no: f.data.ref_no, status: f.data.status, missing: f.data.missing ?? [] } : null };
    }),
  });
});

/** Records a scan: { patient_id, pregnancy_id?, type, date?, provider_id?, referred_by, indication, findings, appointment_id?, relative? }. A scan in pregnancy gets its Form F at once (returned as form_f). */
obgynApi.post("/scans", async (c) => {
  const u = need(c, "scans", "edit");
  const b = await body(c.req.raw, 40_000);
  if (!b.provider_id && u.link_id) b.provider_id = u.link_id;
  const { week: _w, report_file: _r, ...input } = b;
  const r = await saveScan(c.env, input, u.id);
  return c.json({ scan: r.scan, form_f: r.form }, 201);
});

/** The report: { findings, report_file? } (a file uploaded with entity "scan"). Never the baby's sex. */
obgynApi.post("/scans/:id/report", async (c) => {
  const u = need(c, "scans", "edit");
  const b = await body<{ findings?: string; report_file?: string }>(c.req.raw, 40_000);
  const scan = await mustGet<Scan>(c.env.DB, c.req.param("id"), "scan");
  if (mentionsFoetalSex(b.findings)) throw bad(SEX_REFUSED, "findings");
  if (b.report_file) {
    const f = await c.env.DB.prepare("SELECT id FROM files WHERE id = ? AND entity = 'scan' AND entity_id = ?").bind(b.report_file, scan.id).first();
    if (!f) throw bad("Upload the report file to this scan first.", "report_file");
  }
  const r = await saveScan(c.env, { findings: str(b.findings) || scan.data.findings, status: "reported" }, u.id, scan.id);
  if (b.report_file) await updateRec(c.env.DB, "scan", scan.id, { report_file: b.report_file }, { user: u.id, quiet: true });
  return c.json(r.scan);
});

const clinicFace = async (env: Env) => {
  const [brand, business, s] = await Promise.all([brandOf(env), businessOf(env), obgynSettings(env)]);
  return { name: business.legal_name || brand.name, address: business.address, phone: business.phone, reg_no: s.pcpndt.reg_no, valid_until: s.pcpndt.valid_until, authority: s.pcpndt.authority, machines: s.pcpndt.machines };
};

/** One Form F row as the register and the report show it. */
function formRow(f: Rec<FormF>, who: (id: string) => string) {
  return {
    id: f.id,
    ref_no: f.data.ref_no,
    serial: f.data.serial,
    date: f.data.procedure_date,
    date_label: formatDate(f.data.procedure_date),
    patient_id: f.data.patient_id,
    name: f.data.patient_name,
    age: f.data.age,
    relative: f.data.relative,
    address: f.data.address,
    phone: f.data.phone,
    referred_by: f.data.self_referred ? "Self-referral" : f.data.referred_by,
    lmp: f.data.lmp,
    weeks: f.data.weeks,
    living_children: f.data.living_children,
    indication: f.data.indication,
    indication_label: f.data.indication === "other" ? f.data.indication_note : optionLabel(INDICATIONS, f.data.indication),
    procedure: f.data.procedure,
    procedure_label: optionLabel(PROCEDURES, f.data.procedure),
    result: f.data.result,
    doctor: who(f.data.doctor_id),
    woman_declared_on: f.data.woman_declared ? f.data.woman_declared_on : "",
    doctor_declared_on: f.data.doctor_declared ? f.data.doctor_declared_on : "",
    status: f.data.status,
    missing: f.data.missing ?? [],
    scan_id: f.data.scan_id,
  };
}

async function register(env: Env, month: string) {
  const [forms, res, face] = await Promise.all([listAll<FormF>(env.DB, "form_f", { from: `${month}-01`, to: lastDayOfMonth(month), sort: "day" }), resources(env), clinicFace(env)]);
  const who = (id: string) => res.providers.find((p) => p.id === id)?.data.name ?? "";
  const rows = forms.map((f) => formRow(f, who)).sort((a, b) => (a.serial ?? 0) - (b.serial ?? 0));
  const sent = (await getSetting<Record<string, { on: string; by: string }>>(env.DB, "obgyn_reports", {}))[month] ?? null;
  return {
    month,
    month_label: formatMonth(month),
    clinic: face,
    rows,
    counts: { total: rows.length, complete: rows.filter((r) => r.status === "complete").length, incomplete: rows.filter((r) => r.status !== "complete").length },
    due: reportDue(month),
    due_label: formatDate(reportDue(month), { weekday: true }),
    sent,
    problems: [!face.reg_no ? "The clinic's PCPNDT registration number isn't in Settings." : "", ...rows.filter((r) => r.status !== "complete").map((r) => `${r.ref_no} (${r.name}) still needs ${r.missing.map((m) => m.label).join(", ")}.`)].filter(Boolean),
  };
}

/** The Form F register for a month (?month=YYYY-MM, default this month): serial numbers, each form's completeness, and what's still missing. */
obgynApi.get("/form-f", async (c) => {
  need(c, "scans");
  return c.json(await register(c.env, monthOr(c.req.query("month"), todayOf(c.env).slice(0, 7))));
});

const CSV_HEAD = ["Serial no.", "Form F no.", "Date", "Name", "Age", "Husband's or father's name", "Address", "Phone", "Referred by", "Last period", "Weeks", "Living children", "Indication", "Procedure", "Result", "Doctor", "Her declaration", "Doctor's declaration", "Complete"];
const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The monthly report for the Appropriate Authority (?month=YYYY-MM, default last month), due by the 5th of the next month: JSON for the printable page, or ?format=csv. */
obgynApi.get("/form-f/report", async (c) => {
  need(c, "scans");
  const month = monthOr(c.req.query("month"), prevMonth(todayOf(c.env).slice(0, 7)));
  const r = await register(c.env, month);
  if (c.req.query("format") === "csv") {
    const lines = [
      [`Form F monthly report: ${r.month_label}`].map(csvCell).join(","),
      [`${r.clinic.name}, ${r.clinic.address}`].map(csvCell).join(","),
      [`PCPNDT registration: ${r.clinic.reg_no || "not set"}`].map(csvCell).join(","),
      "",
      CSV_HEAD.map(csvCell).join(","),
      ...r.rows.map((x) => [x.serial, x.ref_no, x.date, x.name, x.age, x.relative, x.address, x.phone, x.referred_by, x.lmp, x.weeks, x.living_children, x.indication_label, x.procedure_label, x.result, x.doctor, x.woman_declared_on, x.doctor_declared_on, x.status === "complete" ? "Yes" : "No"].map(csvCell).join(",")),
    ];
    return new Response(`\uFEFF${lines.join("\n")}\n`, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="form-f-${month}.csv"`, "cache-control": "no-store" } });
  }
  return c.json({ ...r, title: `Form F monthly report: ${r.month_label}`, prepared_on: todayOf(c.env), declarations: { woman: DECLARATIONS.woman(""), doctor: DECLARATIONS.doctor("", "") } });
});

/** Marks a month's report as sent to the Appropriate Authority: { month, on? }. */
obgynApi.post("/form-f/report/sent", async (c) => {
  const u = need(c, "scans", "edit");
  const b = await body<{ month?: string; on?: string }>(c.req.raw, 1000);
  const month = str(b.month);
  if (!MONTH.test(month)) throw bad("Choose the month.", "month");
  const on = str(b.on) || todayOf(c.env);
  if (!DATE.test(on)) throw bad("Give the date it was sent.", "on");
  const all = await getSetting<Record<string, { on: string; by: string }>>(c.env.DB, "obgyn_reports", {});
  all[month] = { on, by: u.id };
  await setSetting(c.env.DB, "obgyn_reports", all);
  return c.json({ ok: true, month, on });
});

/** One Form F, with the scan it's for, what's still missing and the declarations' wording. */
obgynApi.get("/form-f/:id", async (c) => {
  need(c, "scans");
  const f = await mustGet<FormF>(c.env.DB, c.req.param("id"), "form_f");
  const [scan, res, face] = await Promise.all([getRec<Scan>(c.env.DB, f.data.scan_id, "scan"), resources(c.env), clinicFace(c.env)]);
  const doctor = res.providers.find((p) => p.id === f.data.doctor_id)?.data.name ?? "";
  return c.json({ form: f, scan, missing: formFMissing(f.data), complete: f.data.status === "complete", clinic: face, declarations: { woman: DECLARATIONS.woman(f.data.patient_name), doctor: DECLARATIONS.doctor(doctor, f.data.patient_name) }, options: { indications: INDICATIONS, procedures: PROCEDURES } });
});

/** Fills in a Form F: any of its fields (her details, referral, weeks, indication, procedure, result, doctor). Its completeness is checked again. */
obgynApi.patch("/form-f/:id", async (c) => {
  const u = need(c, "scans", "edit");
  return c.json(await saveFormF(c.env, c.req.param("id"), await body(c.req.raw, 20_000), u.id));
});

/**
 * Records a signed declaration: { who: "woman" | "doctor", date?, name? }.
 * The doctor's declaration is the form's doctor's (the one who did the
 * scan); a form that names no doctor yet takes the signed-in doctor's when
 * they're linked to one. Recording it never changes who did the scan.
 */
obgynApi.post("/form-f/:id/declare", async (c) => {
  const u = need(c, "scans", "edit");
  const b = await body<{ who?: string; date?: string; name?: string }>(c.req.raw, 2000);
  const date = str(b.date) || todayOf(c.env);
  if (!DATE.test(date)) throw bad("Give the date it was signed.", "date");
  if (b.who === "woman") return c.json(await saveFormF(c.env, c.req.param("id"), { woman_declared: true, woman_declared_on: date, ...(str(b.name) ? { woman_signed_name: str(b.name) } : {}) }, u.id));
  if (b.who === "doctor") {
    const f = await mustGet<FormF>(c.env.DB, c.req.param("id"), "form_f");
    return c.json(await saveFormF(c.env, f.id, { doctor_declared: true, doctor_declared_on: date, ...(u.link_id && !f.data.doctor_id ? { doctor_id: u.link_id } : {}) }, u.id));
  }
  throw bad("Say whose declaration it is: the woman's or the doctor's.", "who");
});

// ---------- Lab tests and vaccines ----------

/** Tests: ?status=ordered,sample,result,reviewed, ?abnormal=1 (not yet seen by a doctor), ?patient_id=. */
obgynApi.get("/labs", async (c) => {
  need(c, "labs");
  const q = c.req.query();
  const status = q.status ? q.status.split(",").filter(Boolean) : undefined;
  let items = await listAll<Lab>(c.env.DB, "lab_test", { parent: q.patient_id || null, status, sort: "-day" });
  if (q.abnormal === "1") items = items.filter((l) => l.data.abnormal && l.data.status === "result");
  return c.json({ items: items.map((l) => ({ ...l, test_label: labLabel(l.data.test), status_label: optionLabel(LAB_STATUSES, l.data.status) })) });
});

/** Orders a test: { patient_id, test, pregnancy_id?, date?, lab? }. */
obgynApi.post("/labs", async (c) => {
  const u = need(c, "labs", "edit");
  const b = await body(c.req.raw, 10_000);
  const { recall_on: _r, report_file: _f, ...input } = b;
  return c.json(await saveLab(c.env, { status: "ordered", ...input }, u.id), 201);
});

/** A result: { result?, value?, unit?, abnormal?, result_on?, sample_on? }. Abnormal goes to the doctor. */
obgynApi.post("/labs/:id/result", async (c) => {
  const u = need(c, "labs", "edit");
  const b = await body<Record<string, unknown>>(c.req.raw, 10_000);
  const pick = Object.fromEntries(Object.entries(b).filter(([k]) => ["result", "value", "unit", "abnormal", "result_on", "sample_on", "lab"].includes(k)));
  return c.json(await saveLab(c.env, pick, u.id, c.req.param("id")));
});

/** A doctor has seen the result. */
obgynApi.post("/labs/:id/review", async (c) => {
  const u = need(c, "labs", "edit");
  const lab = await mustGet<Lab>(c.env.DB, c.req.param("id"), "lab_test");
  if (lab.data.status !== "result" && lab.data.status !== "reviewed") throw new HttpError(409, "There's no result to see yet.");
  const r = await saveLab(c.env, { reviewed_on: todayOf(c.env), reviewed_by: u.name, status: "reviewed" }, u.id, lab.id);
  // The doctor's item in Needs a person is done.
  await c.env.DB.prepare("UPDATE queue SET status = 'done', resolved_at = ?, resolved_by = ?, outcome = 'Seen by the doctor' WHERE status = 'open' AND json_extract(payload, '$.lab_id') = ?").bind(new Date().toISOString(), u.id, lab.id).run();
  return c.json(r);
});

/** Vaccines due now from the schedule (Tdap in pregnancy) and from earlier doses (HPV), and those recorded: ?patient_id=. */
obgynApi.get("/vaccines", async (c) => {
  need(c, "labs");
  const env = c.env;
  const today = todayOf(env);
  const q = c.req.query();
  const recorded = await listAll<Vax>(env.DB, "vaccine", { parent: q.patient_id || null, sort: "day" });
  const ongoing = await listAll<Preg>(env.DB, "pregnancy", { status: ["ongoing"], parent: q.patient_id || null });
  const t = await timelines(env, ongoing);
  const fromSchedule = t.flatMap(({ p, steps, summary }) =>
    steps
      .filter((s) => s.kind === "vaccine" && ["due", "overdue", "booked"].includes(s.status))
      .map((s) => ({ source: "schedule" as const, pregnancy_id: p.id, patient_id: p.data.patient_id, patient_name: p.data.patient_name, vaccine: s.record, vaccine_label: vaccineLabel(s.record), step: s.name, status: s.status, due_from: s.window.from, due_by: s.window.to, due_label: `${dayLabel(s.window.from, today)} to ${dayLabel(s.window.to, today)}`, week_label: summary.week_label, booked: s.booked })),
  );
  const doses = recorded.filter((v) => v.data.status === "due").map((v) => ({ source: "dose" as const, id: v.id, pregnancy_id: v.data.pregnancy_id, patient_id: v.data.patient_id, patient_name: v.data.patient_name, vaccine: v.data.vaccine, vaccine_label: vaccineLabel(v.data.vaccine), dose: v.data.dose, status: v.data.due_on && v.data.due_on < today ? "overdue" : "due", due_by: v.data.due_on, due_label: v.data.due_on ? dayLabel(v.data.due_on, today) : "" }));
  return c.json({ due: [...fromSchedule, ...doses], recorded: recorded.map((v) => ({ ...v, vaccine_label: vaccineLabel(v.data.vaccine), status_label: optionLabel(VACCINE_STATUSES, v.data.status) })) });
});

/** Records a vaccine given (or a dose that's due): { patient_id, vaccine, dose?, given_on?, due_on?, batch?, given_by?, pregnancy_id? }. Giving an HPV dose puts the next one in as due. */
obgynApi.post("/vaccines", async (c) => {
  const u = need(c, "labs", "edit");
  const b = await body(c.req.raw, 10_000);
  const { reminded_on: _r, ...input } = b;
  if (input.given_on || input.status === "given") input.given_by = str(input.given_by) || u.name;
  const v = await saveVaccine(c.env, input, u.id);
  return c.json({ vaccine: v, next: await nextHpvDose(c.env, v, u.id) }, 201);
});

/** A due dose was given: { given_on?, batch? }. */
obgynApi.post("/vaccines/:id/given", async (c) => {
  const u = need(c, "labs", "edit");
  const b = await body<{ given_on?: string; batch?: string }>(c.req.raw, 2000);
  const v = await saveVaccine(c.env, { given_on: str(b.given_on) || todayOf(c.env), batch: str(b.batch), given_by: u.name, status: "given" }, u.id, c.req.param("id"));
  return c.json({ vaccine: v, next: await nextHpvDose(c.env, v, u.id) });
});

/** HPV: a second dose six months after the first (the clinic can change or delete it). */
async function nextHpvDose(env: Env, v: Rec<Vax>, by: string): Promise<Rec<Vax> | null> {
  if (v.data.vaccine !== "hpv" || v.data.status !== "given" || (v.data.dose ?? 1) >= 2) return null;
  const has = (await listAll<Vax>(env.DB, "vaccine", { parent: v.data.patient_id })).some((x) => x.data.vaccine === "hpv" && (x.data.dose ?? 1) > (v.data.dose ?? 1));
  if (has) return null;
  return saveVaccine(env, { patient_id: v.data.patient_id, vaccine: "hpv", dose: (v.data.dose ?? 1) + 1, due_on: addMonths(v.data.given_on, 6), status: "due" }, by);
}

// ---------- Gynaecology: screening recalls ----------

/** Patients due a Pap smear or HPV test at the clinic's interval (from their last result), and the recalls already sent. */
obgynApi.get("/screening", async (c) => {
  need(c, "clinical");
  return c.json(await screeningDue(c.env));
});

export async function screeningDue(env: Env) {
  const [s, tests, ongoing] = await Promise.all([obgynSettings(env), listAll<Lab>(env.DB, "lab_test", { status: ["sample", "result", "reviewed"] }), listAll<Preg>(env.DB, "pregnancy", { status: ["ongoing"] })]);
  const today = todayOf(env);
  const last = new Map<string, Rec<Lab>>();
  for (const l of tests.filter((x) => x.data.test === "pap" || x.data.test === "hpv").sort((a, b) => a.data.date.localeCompare(b.data.date))) last.set(l.data.patient_id, l);
  const pregnant = new Set(ongoing.map((p) => p.data.patient_id));
  const rows = [...last.values()].map((l) => {
    const due = addMonths(l.data.sample_on || l.data.date, s.screening_months);
    return { patient_id: l.data.patient_id, patient_name: l.data.patient_name, last: { id: l.id, test: l.data.test, test_label: labLabel(l.data.test), date: l.data.sample_on || l.data.date, date_label: formatDate(l.data.sample_on || l.data.date) }, due_on: due, due_label: formatDate(due), recalled_on: l.data.recall_on || null, pregnant: pregnant.has(l.data.patient_id) };
  });
  return {
    interval_months: s.screening_months,
    due: rows.filter((r) => r.due_on <= today && !r.pregnant).sort((a, b) => a.due_on.localeCompare(b.due_on)),
    soon: rows.filter((r) => r.due_on > today && r.due_on <= addDays(today, 60)).sort((a, b) => a.due_on.localeCompare(b.due_on)),
  };
}

// ---------- The maternity home ----------

/** The bed board: every bed, who's in it, since when and why. */
obgynApi.get("/beds", async (c) => {
  need(c, "maternity");
  const env = c.env;
  const today = todayOf(env);
  const [s, admitted, res] = await Promise.all([obgynSettings(env), listAll<Admission>(env.DB, "admission", { status: ["admitted"] }), resources(env)]);
  const pregs = await byIds<Preg>(env, "pregnancy", admitted.map((a) => a.data.pregnancy_id).filter(Boolean));
  const beds = s.beds.map((b) => {
    const a = admitted.find((x) => x.data.bed === b.id);
    const p = a ? pregs.find((x) => x.id === a.data.pregnancy_id) : undefined;
    const d = p ? datesOf(p.data, today) : null;
    return {
      ...b,
      kind_label: b.kind === "labour" ? "Labour room" : b.kind === "private" ? "Private room" : "Ward",
      free: !a && b.active,
      admission: a
        ? {
            id: a.id,
            ip_no: a.data.ip_no,
            patient_id: a.data.patient_id,
            patient_name: a.data.patient_name,
            reason: a.data.reason,
            reason_label: optionLabel(ADMIT_REASONS, a.data.reason),
            since: a.data.admitted_at,
            since_label: `${dayLabel(a.data.admitted_at.slice(0, 10), today)} at ${formatTime(a.data.admitted_at)}`,
            days: daysBetween(a.data.admitted_at.slice(0, 10), today),
            doctor: res.providers.find((x) => x.id === a.data.doctor_id)?.data.name ?? "",
            pregnancy: p ? { id: p.id, status: p.data.status, week_label: p.data.status === "ongoing" ? (d?.short ?? "") : "", delivered_on: p.data.outcome_on, delivery: p.data.delivery } : null,
          }
        : null,
    };
  });
  return c.json({ beds, counts: { total: beds.filter((b) => b.active).length, occupied: beds.filter((b) => b.admission).length, free: beds.filter((b) => b.free).length } });
});

/** Admissions: ?status=admitted|discharged|all (default admitted), ?patient_id=. */
obgynApi.get("/admissions", async (c) => {
  need(c, "maternity");
  const q = c.req.query();
  const s = await obgynSettings(c.env);
  const status = q.status === "all" ? undefined : [q.status === "discharged" ? "discharged" : "admitted"];
  const items = await listAll<Admission>(c.env.DB, "admission", { status, parent: q.patient_id || null, sort: "-start" });
  return c.json({ items: items.map((a) => ({ ...bareAdmission(c, a), bed_label: bedName(s.beds, a.data.bed), reason_label: optionLabel(ADMIT_REASONS, a.data.reason) })) });
});

/** Admits a patient to a free bed: { patient_id, bed, reason, pregnancy_id?, admitted_at?, doctor_id?, package_id?, deposit?, deposit_mode?, notes? }. A package is billed as a draft invoice; a deposit is taken as a payment on it. */
obgynApi.post("/admissions", async (c) => {
  const u = need(c, "maternity", "edit");
  const env = c.env;
  const b = await body(c.req.raw, 10_000);
  const { ip_no: _n, invoice_id: _i, summary: _s, discharged_at: _d, deposit_mode, ...input } = b;
  const a = await saveAdmission(env, { ...input, status: "admitted" }, u.id);
  let invoice: Rec<Inv> | null = null;
  let payment: Rec<Pay> | null = null;
  if (a.data.package_id) {
    invoice = await packageInvoice(env, a, u.id);
    if ((a.data.deposit ?? 0) > 0 && can(c, "billing", "edit")) payment = await recordPayment(env, invoice.id, { amount: a.data.deposit, mode: str(deposit_mode) || "upi", note: "Deposit on admission" }, u.id);
  }
  return c.json({ admission: bareAdmission(c, await mustGet<Admission>(env.DB, a.id, "admission")), invoice: invoice ? await mustGet<Inv>(env.DB, invoice.id, "invoice") : null, payment }, 201);
});

/** A draft invoice for an admission's package, once. */
async function packageInvoice(env: Env, a: Rec<Admission>, by: string): Promise<Rec<Inv>> {
  if (a.data.invoice_id) {
    const cur = await getRec<Inv>(env.DB, a.data.invoice_id, "invoice");
    if (cur && cur.data.status !== "cancelled") return cur;
  }
  const pkg = await mustGet<Treatment>(env.DB, a.data.package_id, "treatment");
  const patient = await mustGet<PatientFull>(env.DB, a.data.patient_id, "patient");
  const inv = await createRec<Inv>(env.DB, "invoice", { party_entity: "patient", party_id: patient.id, party_name: patient.data.name, party_phone: patient.data.phone, link_id: a.id, date: todayOf(env), items: [{ desc: pkg.data.name, hsn: "9993", qty: 1, rate: pkg.data.price, tax: pkg.data.tax ?? 0 }], discount: 0, status: "draft" }, { user: by, today: todayOf(env) });
  await updateRec(env.DB, "admission", a.id, { invoice_id: inv.id }, { user: by, quiet: true });
  return inv;
}

/** One admission: the patient, bed, bills and payments, and the discharge summary as the template fills it. */
obgynApi.get("/admissions/:id", async (c) => {
  need(c, "maternity");
  const env = c.env;
  const a = await mustGet<Admission>(env.DB, c.req.param("id"), "admission");
  const [s, invoices] = await Promise.all([obgynSettings(env), can(c, "billing") ? listAll<Inv>(env.DB, "invoice", { ref: a.id }) : Promise.resolve(null)]);
  const payments = invoices ? await byParents<Pay>(env, "payment", invoices.map((i) => i.id)) : null;
  // The discharge summary is clinical: empty for a role that may not read it.
  const summary = clinicalOk(c) ? a.data.summary || (await dischargeSummary(env, a)) : "";
  return c.json({ admission: bareAdmission(c, a), bed_label: bedName(s.beds, a.data.bed), reason_label: optionLabel(ADMIT_REASONS, a.data.reason), invoices, payments, summary });
});

/** Moves her to another free bed: { bed }. */
obgynApi.post("/admissions/:id/move", async (c) => {
  const u = need(c, "maternity", "edit");
  const { bed } = await body<{ bed?: string }>(c.req.raw, 1000);
  const a = await mustGet<Admission>(c.env.DB, c.req.param("id"), "admission");
  if (a.data.status !== "admitted") throw new HttpError(409, "She's been discharged.");
  await checkBed(c.env, str(bed), a.id);
  return c.json(bareAdmission(c, await updateRec<Admission>(c.env.DB, "admission", a.id, { bed: str(bed) }, { user: u.id })));
});

/** A deposit or part payment on the package: { amount (paise), mode?, reference? }. */
obgynApi.post("/admissions/:id/deposit", async (c) => {
  const u = need(c, "billing", "edit");
  const b = await body<{ amount?: number; mode?: string; reference?: string }>(c.req.raw, 2000);
  const a = await mustGet<Admission>(c.env.DB, c.req.param("id"), "admission");
  if (!a.data.package_id) throw bad("Choose the admission's package first.", "package_id");
  const inv = await packageInvoice(c.env, a, u.id);
  const pay = await recordPayment(c.env, inv.id, { amount: b.amount, mode: str(b.mode) || "upi", reference: str(b.reference), note: "Deposit" }, u.id);
  await updateRec(c.env.DB, "admission", a.id, { deposit: (a.data.deposit ?? 0) + (Number(b.amount) || 0) }, { user: u.id, quiet: true });
  return c.json(pay, 201);
});

/**
 * The discharge summary as the template fills it from her records (for the
 * doctor to edit before discharge). ?at= (her discharge time, while she's
 * still in) fills it in as it will read when she leaves, not "Not yet
 * discharged", so a doctor's edited summary doesn't keep that line.
 */
obgynApi.get("/admissions/:id/summary", async (c) => {
  need(c, "maternity");
  if (!clinicalOk(c)) throw new HttpError(403, "The discharge summary is for the doctors and nurses. Discharge her without it, and the doctor completes it.");
  const a = await mustGet<Admission>(c.env.DB, c.req.param("id"), "admission");
  const at = str(c.req.query("at"));
  const leaving = a.data.status === "admitted" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) && at >= a.data.admitted_at;
  return c.json({ summary: await dischargeSummary(c.env, leaving ? { ...a, data: { ...a.data, discharged_at: at } } : a), saved: a.data.summary || null });
});

/**
 * Discharges her: { discharged_at?, summary? }. The bed is free again; the
 * summary is the doctor's text (only roles with consultations access may
 * write it), else the template's. Private-room days beyond the package go
 * on a draft invoice.
 */
obgynApi.post("/admissions/:id/discharge", async (c) => {
  const u = need(c, "maternity", "edit");
  const env = c.env;
  const b = await body<{ discharged_at?: string; summary?: string }>(c.req.raw, 20_000);
  const a = await mustGet<Admission>(env.DB, c.req.param("id"), "admission");
  if (a.data.status !== "admitted") throw new HttpError(409, "She's already been discharged.");
  const at = str(b.discharged_at) || nowOf(env).at;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) || at < a.data.admitted_at) throw bad("Give the discharge time, after the admission.", "discharged_at");
  const own = str(b.summary);
  if (own && !can(c, "clinical", "edit")) throw new HttpError(403, "Only a doctor can write the discharge summary. Discharge her without it, and the doctor adds it.");
  if (mentionsFoetalSex(own) && a.data.reason !== "delivery" && a.data.reason !== "caesarean") throw bad(SEX_REFUSED, "summary");
  const summary = own || (await dischargeSummary(env, { ...a, data: { ...a.data, discharged_at: at } }));
  const done = await updateRec<Admission>(env.DB, "admission", a.id, { status: "discharged", discharged_at: at, summary }, { user: u.id });
  // Private-room days, billed as extras.
  const s = await obgynSettings(env);
  const bed = s.beds.find((x) => x.id === a.data.bed);
  let extra: Rec<Inv> | null = null;
  const res = await resources(env);
  const room = res.treatments.find((t) => t.data.category === "delivery" && /private room/i.test(t.data.name));
  const nights = Math.max(1, daysBetween(a.data.admitted_at.slice(0, 10), at.slice(0, 10)));
  if (bed?.kind === "private" && room) {
    const patient = await mustGet<PatientFull>(env.DB, a.data.patient_id, "patient");
    const name = room.data.name.replace(/\s*\(.*\)\s*$/, "");
    extra = await createRec<Inv>(env.DB, "invoice", { party_entity: "patient", party_id: patient.id, party_name: patient.data.name, party_phone: patient.data.phone, link_id: a.id, date: todayOf(env), items: [{ desc: `${name}: ${nights} ${nights === 1 ? "day" : "days"}`, hsn: "9993", qty: nights, rate: room.data.price, tax: room.data.tax ?? 0 }], discount: 0, status: "draft" }, { user: u.id, today: todayOf(env) });
  }
  return c.json({ admission: bareAdmission(c, done), extra_invoice: extra, totals: extra ? invoiceTotals(extra.data.items, 0) : null });
});

// ---------- A patient's whole record ----------

/** One patient: the clinic core's record (appointments, bills, files; prescriptions and consent forms for clinical roles), her pregnancies, and her visits, scans, tests, vaccines, notes and admissions for the roles that may read each. */
obgynApi.get("/patients/:id", async (c) => {
  need(c, "patients");
  const env = c.env;
  const id = c.req.param("id");
  const b = await patientBasics(env, id);
  const pregs = can(c, "pregnancy") ? await listAll<Preg>(env.DB, "pregnancy", { parent: id, sort: "-day" }) : [];
  const t = pregs.length ? await timelines(env, pregs) : [];
  const [scans, labs, vaccines, notes, admissions, screening] = await Promise.all([
    can(c, "scans") ? listAll<Scan>(env.DB, "scan", { parent: id, sort: "-day" }) : Promise.resolve(null),
    can(c, "labs") ? listAll<Lab>(env.DB, "lab_test", { parent: id, sort: "-day" }) : Promise.resolve(null),
    can(c, "labs") ? listAll<Vax>(env.DB, "vaccine", { parent: id, sort: "day" }) : Promise.resolve(null),
    can(c, "clinical") ? listAll(env.DB, "consult_note", { parent: id, sort: "-day" }) : Promise.resolve(null),
    can(c, "maternity") ? listAll<Admission>(env.DB, "admission", { parent: id }) : Promise.resolve(null),
    can(c, "clinical") ? screeningDue(env) : Promise.resolve(null),
  ]);
  const clinical = can(c, "clinical");
  const ongoing = t.find((x) => x.p.data.status === "ongoing");
  return c.json({
    ...b,
    prescriptions: clinical ? b.prescriptions : [],
    consents: clinical ? b.consents : [],
    pregnancies: t.map((x) => bareSummary(c, x.summary)),
    current: ongoing ? bareSummary(c, ongoing.summary) : null,
    scans: scans?.map((s) => ({ ...s, type_label: scanLabel(s.data.type) })) ?? null,
    labs: labs?.map((l) => ({ ...l, test_label: labLabel(l.data.test), status_label: optionLabel(LAB_STATUSES, l.data.status) })) ?? null,
    vaccines: vaccines?.map((v) => ({ ...v, vaccine_label: vaccineLabel(v.data.vaccine), status_label: optionLabel(VACCINE_STATUSES, v.data.status) })) ?? null,
    notes,
    admissions: admissions?.map((a) => bareAdmission(c, a)) ?? null,
    screening: screening ? ([...screening.due, ...screening.soon].find((r) => r.patient_id === id) ?? null) : null,
  });
});

// ---------- Reports ----------

/**
 * The clinic's numbers for a period (?from=&to=, default the last 90 days):
 * antenatal registrations, deliveries by type and the caesarean rate, scans
 * by type and Form F completeness, revenue by service, collections, and
 * the high-risk pregnancies now.
 */
obgynApi.get("/reports", async (c) => {
  need(c, "reports");
  const env = c.env;
  const today = todayOf(env);
  const from = str(c.req.query("from")) || addDays(today, -89);
  const to = str(c.req.query("to")) || today;
  if (!DATE.test(from) || !DATE.test(to) || from > to) throw bad("Give a period: from and to, as dates.");
  const [pregs, scans, forms, invoices, payments, admissions, ongoing] = await Promise.all([
    listAll<Preg>(env.DB, "pregnancy", { status: undefined }),
    listAll<Scan>(env.DB, "scan", { from, to }),
    listAll<FormF>(env.DB, "form_f", { from, to }),
    listAll<Inv>(env.DB, "invoice", { from, to, notStatus: ["cancelled", "draft"] }),
    listAll<Pay>(env.DB, "payment", { from, to }),
    listAll<Admission>(env.DB, "admission", { from, to }),
    listAll<Preg>(env.DB, "pregnancy", { status: ["ongoing"] }),
  ]);
  const created = (p: Rec<Preg>) => p.created_at.slice(0, 10);
  const registered = pregs.filter((p) => created(p) >= from && created(p) <= to);
  const delivered = pregs.filter((p) => p.data.status === "delivered" && p.data.outcome_on >= from && p.data.outcome_on <= to);
  const byMonth = <T>(xs: T[], date: (x: T) => string) => Object.entries(xs.reduce<Record<string, number>>((m, x) => ((m[date(x).slice(0, 7)] = (m[date(x).slice(0, 7)] ?? 0) + 1), m), {})).sort().map(([month, n]) => ({ month, label: formatMonth(month), n }));
  const n = (type: string) => delivered.filter((p) => p.data.delivery === type).length;
  const revenue = new Map<string, { name: string; amount: number; n: number }>();
  for (const inv of invoices) {
    const totals = invoiceTotals(inv.data.items ?? [], inv.data.discount ?? 0, inv.data.inter_state !== true);
    for (const r of totals.rows) {
      const key = r.desc.replace(/:\s*\d+\s*days?$/i, "").trim();
      const cur = revenue.get(key) ?? { name: key, amount: 0, n: 0 };
      cur.amount += r.amount + r.taxAmount;
      cur.n += Number(r.qty) || 1;
      revenue.set(key, cur);
    }
  }
  const byDay: Record<string, number> = {};
  for (let d = from; d <= to; d = addDays(d, 1)) byDay[d] = 0;
  for (const p of payments) byDay[p.data.date] = (byDay[p.data.date] ?? 0) + p.data.amount;
  const t = await timelines(env, ongoing.filter((p) => (p.data.risks ?? []).length));
  const bedDays = admissions.reduce((s, a) => s + Math.max(1, daysBetween(a.data.admitted_at.slice(0, 10), (a.data.discharged_at || `${today}T00:00`).slice(0, 10))), 0);
  return c.json({
    from,
    to,
    registrations: { total: registered.length, by_month: byMonth(registered, created) },
    deliveries: {
      total: delivered.length,
      normal: n("normal"),
      assisted: n("assisted"),
      caesarean: n("caesarean"),
      caesarean_rate: delivered.length ? Math.round((n("caesarean") / delivered.length) * 1000) / 1000 : 0,
      by_month: byMonth(delivered, (p) => p.data.outcome_on),
    },
    ended_early: pregs.filter((p) => p.data.status === "ended" && p.data.outcome_on >= from && p.data.outcome_on <= to).length,
    scans: {
      total: scans.length,
      by_type: Object.entries(scans.reduce<Record<string, number>>((m, s) => ((m[s.data.type] = (m[s.data.type] ?? 0) + 1), m), {})).map(([type, count]) => ({ type, label: optionLabel(SCAN_TYPES, type), n: count })).sort((a, b) => b.n - a.n),
      form_f: { total: forms.length, complete: forms.filter((f) => f.data.status === "complete").length, incomplete: forms.filter((f) => f.data.status !== "complete").length, rate: forms.length ? Math.round((forms.filter((f) => f.data.status === "complete").length / forms.length) * 1000) / 1000 : 1 },
    },
    revenue: { total: [...revenue.values()].reduce((s, r) => s + r.amount, 0), by_service: [...revenue.values()].sort((a, b) => b.amount - a.amount) },
    collected: payments.reduce((s, p) => s + p.data.amount, 0),
    collections: Object.entries(byDay).map(([day, amount]) => ({ day, amount })),
    admissions: { total: admissions.length, bed_days: bedDays },
    // Which pregnancies are high risk, and why, only for the roles that may read risk flags.
    high_risk: (clinicalOk(c) ? t : []).map((x) => ({ pregnancy_id: x.p.id, patient_id: x.p.data.patient_id, patient_name: x.p.data.patient_name, week_label: x.summary.week_label, edd: x.summary.edd, edd_label: x.summary.edd_label, risks: x.summary.risks, risk_labels: x.summary.risk_labels, doctor: x.summary.doctor, overdue: x.summary.overdue.length })).sort((a, b) => a.edd.localeCompare(b.edd)),
  });
});
