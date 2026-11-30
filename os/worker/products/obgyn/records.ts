// Saving OB/GYN OS's records, for its own API and for generic writes
// (/api/r/<entity>, through the hooks below): a pregnancy's due dates and
// automatic flags, an antenatal visit's week and blood pressure flag, a
// scan and its Form F (numbered in the month's register, with its
// completeness), lab results flagged for the doctor, vaccines and
// admissions to a free bed. Nothing saved may state a baby's sex.

import type { Me } from "../../../shared/api.ts";
import type { Rec } from "../../../shared/schema.ts";
import { addDays, formatDate } from "../../../shared/dates.ts";
import { datesOf, eddFromLmp, formFMissing, mentionsFoetalSex, SEX_REFUSED } from "../../../shared/products/obgyn/pregnancy.ts";
import { createRec, deleteRec, getRec, listAll, mustGet, updateRec } from "../../db.ts";
import { nowOf, todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, HttpError } from "../../http.ts";
import type { Hooks } from "../../hooks.ts";
import { queueItem } from "../../messaging.ts";
import { resources } from "../../clinic.ts";
import { ageOn, bedName, doctorFor, flagBp, labLabel, nextFormF, obgynSettings, pregnancyOf, type Admission, type FormF, type Lab, type PatientFull, type Preg, type Scan, type Vax, type Visit } from "./data.ts";

const str = (v: unknown) => (typeof v === "string" ? v : "");
/** A number as a form sends it ("146" or 146); null when it's empty or not a number (the record's own check then says so). */
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};
const noSex = (...texts: unknown[]) => {
  for (const t of texts) if (typeof t === "string" && mentionsFoetalSex(t)) throw bad(SEX_REFUSED);
};

// ---------- Pregnancies ----------

/** Creates or changes a pregnancy: the due dates worked out, and the flags that follow from her records added (never removed). */
export async function savePregnancy(env: Env, input: Record<string, unknown>, by: string | null, id?: string): Promise<Rec<Preg>> {
  const cur = id ? await mustGet<Preg>(env.DB, id, "pregnancy") : null;
  const d = { ...(cur?.data ?? {}), ...input } as Partial<Preg>;
  const patientId = str(d.patient_id);
  if (!patientId) throw bad("Choose the patient.", "patient_id");
  const patient = await mustGet<PatientFull>(env.DB, patientId, "patient");
  if (!d.lmp && !d.edd_scan) throw bad("Give the first day of her last period, or the due date from the dating scan.", "lmp");
  const today = todayOf(env);
  if (d.lmp && d.lmp > today) throw bad("The last period can't be in the future.", "lmp");
  if (d.lmp && d.lmp < addDays(today, -320) && (d.status ?? "ongoing") === "ongoing") throw bad("That last period is more than 45 weeks ago. Check the date, or record how the pregnancy ended.", "lmp");
  noSex(d.birth_plan, d.risk_note, d.status === "delivered" ? "" : d.outcome_note);
  const status = d.status || "ongoing";
  if (status === "ongoing" && (!cur || cur.data.status !== "ongoing")) {
    const other = await pregnancyOf(env, patientId);
    if (other && other.id !== id) throw new HttpError(409, `${patient.data.name} already has an ongoing pregnancy (due ${formatDate(other.data.edd)}). Open that one, or record how it ended first.`);
  }
  if (status !== "ongoing" && !d.outcome_on) throw bad(status === "delivered" ? "Give the date of the birth." : "Give the date it ended.", "outcome_on");
  if (status === "delivered" && !d.delivery) throw bad("Choose how she delivered.", "delivery");
  const edd_lmp = d.lmp ? eddFromLmp(d.lmp) : "";
  const edd = d.edd_scan || edd_lmp;
  // Flags that follow from her records: age 35 or more at the due date, Rh negative, more than one baby.
  const risks = new Set(Array.isArray(d.risks) ? d.risks : []);
  const age = ageOn(patient.data.dob, edd);
  if (age !== null && age >= 35) risks.add("age_35");
  if (d.rh === "negative") risks.add("rh_negative");
  if ((d.babies ?? 1) > 1) risks.add("twins");
  let doctor = str(d.doctor_id);
  if (!doctor) {
    const [res, s] = await Promise.all([resources(env), obgynSettings(env)]);
    doctor = doctorFor("pregnancy", res, s)?.id ?? "";
  }
  const data = { ...input, patient_id: patientId, patient_name: patient.data.name, edd_lmp, edd, risks: [...risks], doctor_id: doctor, status };
  return cur ? updateRec<Preg>(env.DB, "pregnancy", cur.id, data, { user: by, today }) : createRec<Preg>(env.DB, "pregnancy", { reminded: {}, ...data }, { user: by, today });
}

// ---------- Antenatal visits ----------

/** Records a visit's vitals and notes, with her weeks on that day; blood pressure at or over the clinic's limit is flagged for the doctor. */
export async function saveVisit(env: Env, input: Record<string, unknown>, by: string | null, id?: string): Promise<{ visit: Rec<Visit>; flag: { urgent: true; title: string } | null }> {
  const cur = id ? await mustGet<Visit>(env.DB, id, "anc_visit") : null;
  const d = { ...(cur?.data ?? {}), ...input } as Partial<Visit>;
  const preg = await mustGet<Preg>(env.DB, str(d.pregnancy_id), "pregnancy");
  if (!cur && preg.data.status !== "ongoing") throw new HttpError(409, `${preg.data.patient_name}'s pregnancy has ${preg.data.status === "delivered" ? "ended with the birth" : "ended"}. Book the check after the birth as an appointment instead.`);
  noSex(d.notes);
  const date = str(d.date) || todayOf(env);
  if (date > todayOf(env)) throw bad("A visit can't be recorded for a day still to come.", "date");
  const dates = datesOf(preg.data, date);
  const s = await obgynSettings(env);
  const sys = num(d.bp_sys);
  const dia = num(d.bp_dia);
  if (sys !== null && dia !== null && dia >= sys) throw bad("The lower blood pressure number must be less than the upper one.", "bp_dia");
  const high = (sys !== null && sys >= s.bp.sys) || (dia !== null && dia >= s.bp.dia);
  const data = { ...input, pregnancy_id: preg.id, patient_id: preg.data.patient_id, patient_name: preg.data.patient_name, date, week: dates?.short ?? "", bp_flag: high };
  const visit = cur ? await updateRec<Visit>(env.DB, "anc_visit", cur.id, data, { user: by }) : await createRec<Visit>(env.DB, "anc_visit", data, { user: by });
  // Flag it once: on a new visit, or when a change takes it over the limit.
  const newly = high && (!cur || !cur.data.bp_flag || cur.data.bp_sys !== sys || cur.data.bp_dia !== dia);
  const flag = newly ? await flagBp(env, visit, preg, s) : null;
  return { visit, flag };
}

// ---------- Scans and Form F ----------

const PREGNANCY_SCANS = ["dating", "nt", "anomaly", "growth"];

/** The indication and procedure Form F usually has for a kind of scan. */
const FORM_DEFAULTS: Record<string, { indication: string; procedure: string }> = {
  dating: { indication: "dating", procedure: "usg_tvs" },
  nt: { indication: "anomalies", procedure: "usg_abdominal" },
  anomaly: { indication: "anomalies", procedure: "usg_abdominal" },
  growth: { indication: "growth", procedure: "doppler" },
  pelvic: { indication: "pathology", procedure: "usg_tvs" },
  other: { indication: "other", procedure: "usg_abdominal" },
};

/** A Form F's completeness, worked out again. */
const formState = (f: Partial<FormF>) => {
  const missing = formFMissing(f);
  return { missing, status: missing.length ? "incomplete" : "complete" };
};

/** Records a scan. Every scan of a pregnant woman gets its Form F, filled in from her records, for the month's register. */
export async function saveScan(env: Env, input: Record<string, unknown>, by: string | null, id?: string): Promise<{ scan: Rec<Scan>; form: Rec<FormF> | null }> {
  const cur = id ? await mustGet<Scan>(env.DB, id, "scan") : null;
  const d = { ...(cur?.data ?? {}), ...input } as Partial<Scan>;
  const patient = await mustGet<PatientFull>(env.DB, str(d.patient_id), "patient");
  noSex(d.findings, d.indication);
  const date = str(d.date) || todayOf(env);
  // The pregnancy it belongs to: the one given, else her ongoing one for a scan in pregnancy.
  let preg: Rec<Preg> | null = d.pregnancy_id ? await getRec<Preg>(env.DB, d.pregnancy_id, "pregnancy") : null;
  if (d.pregnancy_id && !preg) throw bad("That pregnancy doesn't exist.", "pregnancy_id");
  if (preg && preg.data.patient_id !== patient.id) throw bad("That pregnancy is another patient's.", "pregnancy_id");
  if (!preg && !cur) preg = await pregnancyOf(env, patient.id);
  if (!preg && PREGNANCY_SCANS.includes(str(d.type))) throw bad(`Record ${patient.data.name}'s pregnancy first: a ${str(d.type) === "nt" ? "NT" : str(d.type)} scan belongs to one.`, "pregnancy_id");
  const dates = preg ? datesOf(preg.data, date) : null;
  const data = { ...input, patient_id: patient.id, patient_name: patient.data.name, pregnancy_id: preg?.id ?? "", date, week: dates?.short ?? "", status: str(d.findings).trim() ? "reported" : str(d.status) || "scanned" };
  const scan = cur ? await updateRec<Scan>(env.DB, "scan", cur.id, data, { user: by }) : await createRec<Scan>(env.DB, "scan", data, { user: by });
  let form = (await listAll<FormF>(env.DB, "form_f", { parent: scan.id, limit: 1 }))[0] ?? null;
  if (!form && preg) {
    const month = date.slice(0, 7);
    const n = await nextFormF(env, month);
    const res = await resources(env);
    const def = FORM_DEFAULTS[scan.data.type] ?? FORM_DEFAULTS.other!;
    const referred = str(scan.data.referred_by);
    const draft: Partial<FormF> = {
      ref_no: n.ref_no,
      serial: n.serial,
      month,
      scan_id: scan.id,
      patient_id: patient.id,
      patient_name: patient.data.name,
      age: ageOn(patient.data.dob, date),
      relative: str(input.relative),
      address: patient.data.address ?? "",
      phone: patient.data.phone ?? "",
      self_referred: /^self$/i.test(referred),
      referred_by: /^self$/i.test(referred) ? "" : referred,
      lmp: dates?.lmp ?? preg.data.lmp ?? "",
      weeks: dates?.week ?? null,
      living_children: preg.data.living ?? null,
      indication: def.indication,
      indication_note: def.indication === "other" ? str(scan.data.indication) : "",
      procedure: def.procedure,
      procedure_date: date,
      result: "",
      doctor_id: scan.data.provider_id || res.providers.find((p) => p.data.specialty === "radiologist")?.id || "",
      woman_declared: false,
      woman_declared_on: "",
      woman_signed_name: "",
      doctor_declared: false,
      doctor_declared_on: "",
    };
    form = await createRec<FormF>(env.DB, "form_f", { ...draft, ...formState(draft) }, { user: by });
  }
  return { scan, form };
}

/** Changes a Form F: its completeness is worked out again; the serial, month and number stay. */
export async function saveFormF(env: Env, id: string, patch: Record<string, unknown>, by: string | null): Promise<Rec<FormF>> {
  const cur = await mustGet<FormF>(env.DB, id, "form_f");
  noSex(patch.result, patch.indication_note);
  const { ref_no: _r, serial: _s, month: _m, missing: _x, status: _t, scan_id: _c, ...rest } = patch;
  const next = { ...cur.data, ...rest } as FormF;
  if (next.woman_declared && !next.woman_declared_on) next.woman_declared_on = todayOf(env);
  if (next.doctor_declared && !next.doctor_declared_on) next.doctor_declared_on = todayOf(env);
  if (next.woman_declared && !next.woman_signed_name) next.woman_signed_name = next.patient_name;
  return updateRec<FormF>(env.DB, "form_f", id, { ...rest, woman_declared_on: next.woman_declared_on, doctor_declared_on: next.doctor_declared_on, woman_signed_name: next.woman_signed_name, ...formState(next) }, { user: by });
}

// ---------- Lab tests ----------

/** Records a test or its result. A result marked abnormal goes to the doctor (once), and stays flagged until a doctor has seen it. */
export async function saveLab(env: Env, input: Record<string, unknown>, by: string | null, id?: string): Promise<Rec<Lab>> {
  const cur = id ? await mustGet<Lab>(env.DB, id, "lab_test") : null;
  const d = { ...(cur?.data ?? {}), ...input } as Partial<Lab>;
  const patient = await mustGet<PatientFull>(env.DB, str(d.patient_id), "patient");
  let pregId = str(d.pregnancy_id);
  if (!pregId && !cur) pregId = (await pregnancyOf(env, patient.id))?.id ?? "";
  const today = todayOf(env);
  let status = str(d.status) || "ordered";
  if (str(d.result).trim() || num(d.value) !== null) {
    if (status === "ordered" || status === "sample") status = "result";
  } else if (d.sample_on && status === "ordered") status = "sample";
  if (d.reviewed_on && status !== "reviewed") status = "reviewed";
  const data = { ...input, patient_id: patient.id, patient_name: patient.data.name, pregnancy_id: pregId, date: str(d.date) || today, status, result_on: status === "result" || status === "reviewed" ? str(d.result_on) || today : str(d.result_on) };
  const lab = cur ? await updateRec<Lab>(env.DB, "lab_test", cur.id, data, { user: by }) : await createRec<Lab>(env.DB, "lab_test", data, { user: by });
  if (lab.data.abnormal && lab.data.status === "result" && !(cur?.data.abnormal && cur.data.status === "result")) {
    const res = await resources(env);
    const preg = pregId ? await getRec<Preg>(env.DB, pregId, "pregnancy") : null;
    const doctor = res.providers.find((p) => p.id === preg?.data.doctor_id)?.data.name ?? "the doctor";
    await queueItem(env.DB, {
      kind: "follow_up",
      title: `Abnormal result for ${patient.data.name}: ${labLabel(lab.data.test).toLowerCase()}, for ${doctor} to see`,
      detail: `${lab.data.result || (typeof lab.data.value === "number" ? `${lab.data.value} ${lab.data.unit}` : "")}`.trim() + `. Marked abnormal on ${formatDate(lab.data.result_on || today, { weekday: true, noYear: true })}. When a doctor has seen it, mark it seen on the test.`,
      entity: "patient",
      entity_id: patient.id,
      // A result: only roles with Lab tests see it in Needs a person (worker/inbox.ts).
      payload: { lab_id: lab.id, pregnancy_id: pregId || null, module: "labs" },
    });
  }
  return lab;
}

// ---------- Vaccines ----------

export async function saveVaccine(env: Env, input: Record<string, unknown>, by: string | null, id?: string): Promise<Rec<Vax>> {
  const cur = id ? await mustGet<Vax>(env.DB, id, "vaccine") : null;
  const d = { ...(cur?.data ?? {}), ...input } as Partial<Vax>;
  const patient = await mustGet<PatientFull>(env.DB, str(d.patient_id), "patient");
  let pregId = str(d.pregnancy_id);
  if (!pregId && !cur && ["tdap", "td", "flu"].includes(str(d.vaccine))) pregId = (await pregnancyOf(env, patient.id))?.id ?? "";
  const status = d.given_on ? "given" : str(d.status) === "given" ? "given" : str(d.status) || "due";
  const data = { ...input, patient_id: patient.id, patient_name: patient.data.name, pregnancy_id: pregId, status, given_on: status === "given" ? str(d.given_on) || todayOf(env) : str(d.given_on) };
  return cur ? updateRec<Vax>(env.DB, "vaccine", cur.id, data, { user: by }) : createRec<Vax>(env.DB, "vaccine", data, { user: by });
}

// ---------- Admissions ----------

/** Checks a bed is one of the clinic's, in use, and free (except for this admission). */
export async function checkBed(env: Env, bed: string, except?: string): Promise<void> {
  const s = await obgynSettings(env);
  const b = s.beds.find((x) => x.id === bed);
  if (!b || !b.active) throw bad(s.beds.length ? "Choose one of the clinic's beds." : "Add the maternity home's beds in Settings first.", "bed");
  const inBed = (await listAll<Admission>(env.DB, "admission", { status: ["admitted"] })).find((a) => a.data.bed === bed && a.id !== except);
  if (inBed) throw new HttpError(409, `${bedName(s.beds, bed)} is taken: ${inBed.data.patient_name} is in it.`, "bed");
}

export async function saveAdmission(env: Env, input: Record<string, unknown>, by: string | null, id?: string): Promise<Rec<Admission>> {
  const cur = id ? await mustGet<Admission>(env.DB, id, "admission") : null;
  const d = { ...(cur?.data ?? {}), ...input } as Partial<Admission>;
  const patient = await mustGet<PatientFull>(env.DB, str(d.patient_id), "patient");
  const status = str(d.status) || "admitted";
  if (status === "admitted" && (!cur || cur.data.bed !== d.bed || cur.data.status !== "admitted")) await checkBed(env, str(d.bed), cur?.id);
  if (!cur && status === "admitted") {
    const already = (await listAll<Admission>(env.DB, "admission", { parent: patient.id, status: ["admitted"], limit: 1 }))[0];
    if (already) throw new HttpError(409, `${patient.data.name} is already admitted, in ${bedName((await obgynSettings(env)).beds, already.data.bed)}.`);
  }
  let pregId = str(d.pregnancy_id);
  if (!pregId && !cur && ["delivery", "caesarean"].includes(str(d.reason))) pregId = (await pregnancyOf(env, patient.id))?.id ?? "";
  const data = { ...input, patient_id: patient.id, patient_name: patient.data.name, pregnancy_id: pregId, status, admitted_at: str(d.admitted_at) || nowOf(env).at };
  return cur ? updateRec<Admission>(env.DB, "admission", cur.id, data, { user: by }) : createRec<Admission>(env.DB, "admission", data, { user: by });
}

// ---------- Hooks for generic writes ----------

const keep = (name: string) => async () => {
  throw new HttpError(409, name);
};

export const obgynHooks: Record<string, Hooks> = {
  pregnancy: {
    create: (env, d, u: Me) => savePregnancy(env, d, u.id),
    update: (env, id, patch, u) => savePregnancy(env, patch, u.id, id),
    remove: async (env, id, u) => {
      const p = await mustGet<Preg>(env.DB, id, "pregnancy");
      const [visits, scans] = await Promise.all([listAll(env.DB, "anc_visit", { parent: id, limit: 1 }), listAll(env.DB, "scan", { ref: id, limit: 1 })]);
      if (visits.length || scans.length) throw new HttpError(409, `${p.data.patient_name}'s pregnancy has visits or scans recorded, so it's kept. Record how it ended instead.`);
      await deleteRec(env.DB, "pregnancy", id, { user: u.id });
    },
  },
  anc_visit: {
    create: async (env, d, u) => (await saveVisit(env, d, u.id)).visit,
    update: async (env, id, patch, u) => (await saveVisit(env, patch, u.id, id)).visit,
  },
  scan: {
    create: async (env, d, u) => (await saveScan(env, d, u.id)).scan,
    update: async (env, id, patch, u) => (await saveScan(env, patch, u.id, id)).scan,
    remove: async (env, id, u) => {
      const f = await listAll(env.DB, "form_f", { parent: id, limit: 1 });
      if (f.length) throw new HttpError(409, "This scan has a Form F in the PCPNDT register, which must be kept for two years. Correct the scan instead.");
      await deleteRec(env.DB, "scan", id, { user: u.id });
    },
  },
  form_f: {
    create: keep("A Form F is made with its scan: record the scan, and its Form F follows."),
    update: (env, id, patch, u) => saveFormF(env, id, patch, u.id),
    remove: keep("Form F records are kept for two years under the PCPNDT Act. Correct it instead."),
  },
  lab_test: {
    create: (env, d, u) => saveLab(env, d, u.id),
    update: (env, id, patch, u) => saveLab(env, patch, u.id, id),
  },
  vaccine: {
    create: (env, d, u) => saveVaccine(env, d, u.id),
    update: (env, id, patch, u) => saveVaccine(env, patch, u.id, id),
  },
  admission: {
    create: (env, d, u) => saveAdmission(env, d, u.id),
    update: (env, id, patch, u) => saveAdmission(env, patch, u.id, id),
  },
  // Consultation notes are written through /api/r/consult_note: the generic write, minus the baby's sex.
  consult_note: {
    create: async (env, d, u) => {
      noSex(d.complaint, d.history, d.findings, d.plan, d.next);
      return createRec(env.DB, "consult_note", d, { user: u.id, today: todayOf(env) });
    },
    update: async (env, id, patch, u) => {
      noSex(patch.complaint, patch.history, patch.findings, patch.plan, patch.next);
      return updateRec(env.DB, "consult_note", id, patch, { user: u.id, today: todayOf(env) });
    },
  },
};
