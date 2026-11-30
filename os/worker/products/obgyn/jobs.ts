// OB/GYN OS's scheduled jobs, on top of the clinic core's reminders,
// recalls and reviews. Each runs at a fixed local hour, marks what it sent
// so it never sends twice, and follows the "reminders" workflow's mode.
// Every message is a discreet template: it says it's time to book, or that
// her page has a note, never which scan, test or vaccine, or that she's
// pregnant.

import type { Rec } from "../../../shared/schema.ts";
import { addDays, addMonths, daysBetween, formatDate, formatMonth, prevMonth } from "../../../shared/dates.ts";
import { phone as phoneText } from "../../../shared/format.ts";
import { datesOf, reportDue } from "../../../shared/products/obgyn/pregnancy.ts";
import { getSetting, listAll, updateRec } from "../../db.ts";
import { todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { queueItem, say } from "../../messaging.ts";
import { sendBatch, type Outgoing } from "../../queue.ts";
import { brandOf, businessOf, firstName } from "../../settings.ts";
import type { JobDef } from "../../products.ts";
import { meLink } from "../../customer.ts";
import { resources, type Appt } from "../../clinic.ts";
import { screeningDue } from "./api.ts";
import { byIds, obgynSettings, timelines, type FormF, type Lab, type PatientFull, type Preg, type Vax } from "./data.ts";

const P = "obgyn";
const vars = (v: Record<string, string | number | null | undefined>) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === null || x === undefined ? "" : String(x)]));

/** Patients by id, for phone numbers, languages and whether they use WhatsApp. */
async function patientsOf(env: Env, ids: string[]) {
  return new Map((await byIds<PatientFull>(env, "patient", ids)).map((p) => [p.id, p]));
}

/** Whether a patient already has something booked in the next `days` days (then no "time to book" message). */
async function bookedSoon(env: Env, patientIds: string[], days: number): Promise<Set<string>> {
  const today = todayOf(env);
  const appts = await listAll<Appt>(env.DB, "appointment", { from: today, to: addDays(today, days), status: ["booked", "confirmed"] });
  return new Set(appts.map((a) => a.data.patient_id).filter((id) => patientIds.includes(id)));
}

const markAll = async (env: Env, p: Rec<Preg>, keys: string[], day: string) => {
  const cur = (await listAll<Preg>(env.DB, "pregnancy", { ids: [p.id] }))[0];
  await updateRec(env.DB, "pregnancy", p.id, { reminded: { ...(cur?.data.reminded ?? {}), ...Object.fromEntries(keys.map((k) => [k, day])) } }, { quiet: true });
};
const mark = (env: Env, p: Rec<Preg>, key: string, day: string) => markAll(env, p, [key], day);

/** A step of the schedule (a visit, scan or test) opens this week and nothing is booked: "it's time to book your next appointment". */
export async function stepReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const [brand, business, ongoing] = await Promise.all([brandOf(env), businessOf(env), listAll<Preg>(env.DB, "pregnancy", { status: ["ongoing"] })]);
  const t = await timelines(env, ongoing);
  const people = await patientsOf(env, ongoing.map((p) => p.data.patient_id));
  const busy = await bookedSoon(env, ongoing.map((p) => p.data.patient_id), 10);
  const items: Outgoing[] = [];
  for (const { p, steps } of t) {
    const pt = people.get(p.data.patient_id);
    if (!pt?.data.phone || pt.data.whatsapp === false || busy.has(pt.id)) continue;
    // Steps due this week (or opening in the next seven days) that she hasn't been reminded of: one message covers them all.
    const due = steps.filter((x) => {
      if (x.kind === "vaccine" || x.after_birth) return false;
      const opens = x.next_due ?? x.window.from;
      // Due now or opening this week; overdue ones too (once), for a pregnancy the clinic took on part-way.
      const dueSoon = ((x.status === "due" || x.status === "later") && opens <= addDays(today, 7) && (x.next_due ? true : today <= x.window.to)) || x.status === "overdue";
      return dueSoon && !p.data.reminded?.[`${x.id}:${opens}`];
    });
    if (!due.length) continue;
    const keys = due.map((x) => `${x.id}:${x.next_due ?? x.window.from}`);
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), clinic: brand.name, phone: phoneText(business.phone) });
    items.push({ phone: pt.data.phone, name: pt.data.name, link: { entity: "patient", id: pt.id }, text: await say(env, P, "step_due", lang, v), template: { key: "step_due", lang, vars: v }, after: () => markAll(env, p, keys, today) });
  }
  return sendBatch(env, "reminders", `${items.length} ${items.length === 1 ? "patient is" : "patients are"} due to book the next step of their schedule`, items);
}

/** Vaccines: Tdap when its weeks open (from the schedule), and HPV doses that fall due. */
export async function vaccineReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const [brand, ongoing, doses] = await Promise.all([brandOf(env), listAll<Preg>(env.DB, "pregnancy", { status: ["ongoing"] }), listAll<Vax>(env.DB, "vaccine", { status: ["due"], to: addDays(today, 7) })]);
  const t = await timelines(env, ongoing);
  const people = await patientsOf(env, [...ongoing.map((p) => p.data.patient_id), ...doses.map((d) => d.data.patient_id)]);
  const items: Outgoing[] = [];
  const seen = new Set<string>();
  const push = async (pt: Rec<PatientFull> | undefined, after: () => Promise<void>) => {
    if (!pt?.data.phone || pt.data.whatsapp === false || seen.has(pt.id)) return;
    seen.add(pt.id);
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), clinic: brand.name });
    items.push({ phone: pt.data.phone, name: pt.data.name, link: { entity: "patient", id: pt.id }, text: await say(env, P, "vaccine_due", lang, v), template: { key: "vaccine_due", lang, vars: v }, after });
  };
  for (const { p, steps } of t) {
    const step = steps.find((x) => x.kind === "vaccine" && x.status === "due" && !p.data.reminded?.[x.id]);
    if (step) await push(people.get(p.data.patient_id), () => mark(env, p, step.id, today));
  }
  for (const d of doses) if (!d.data.reminded_on && d.data.due_on) await push(people.get(d.data.patient_id), async () => void (await updateRec(env.DB, "vaccine", d.id, { reminded_on: today }, { quiet: true })));
  return sendBatch(env, "reminders", `${items.length} vaccine ${items.length === 1 ? "reminder" : "reminders"}`, items);
}

/** The check about six weeks after the birth, when it isn't done or booked. */
export async function postnatalReminders(env: Env): Promise<number> {
  const today = todayOf(env);
  const [brand, res, delivered] = await Promise.all([brandOf(env), resources(env), listAll<Preg>(env.DB, "pregnancy", { status: ["delivered"] })]);
  const recent = delivered.filter((p) => p.data.outcome_on && daysBetween(p.data.outcome_on, today) >= 39 && daysBetween(p.data.outcome_on, today) <= 56 && !p.data.reminded?.postnatal);
  if (!recent.length) return 0;
  const t = await timelines(env, recent);
  const people = await patientsOf(env, recent.map((p) => p.data.patient_id));
  const items: Outgoing[] = [];
  for (const { p, steps } of t) {
    const step = steps.find((x) => x.after_birth);
    if (step && (step.status === "done" || step.status === "booked")) continue;
    const pt = people.get(p.data.patient_id);
    if (!pt?.data.phone || pt.data.whatsapp === false) continue;
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), clinic: brand.name, doctor: res.providers.find((x) => x.id === p.data.doctor_id)?.data.name ?? brand.name });
    items.push({ phone: pt.data.phone, name: pt.data.name, link: { entity: "patient", id: pt.id }, text: await say(env, P, "postnatal_due", lang, v), template: { key: "postnatal_due", lang, vars: v }, after: () => mark(env, p, "postnatal", today) });
  }
  return sendBatch(env, "reminders", `${items.length} ${items.length === 1 ? "check" : "checks"} due about six weeks after the birth`, items);
}

/** Pap smear or HPV test recalls at the clinic's interval (not while she's pregnant, not when something's booked, once). */
export async function screeningRecalls(env: Env): Promise<number> {
  const today = todayOf(env);
  const [brand, due] = await Promise.all([brandOf(env), screeningDue(env)]);
  const fresh = due.due.filter((r) => !r.recalled_on || r.recalled_on < addMonths(today, -2));
  const people = await patientsOf(env, fresh.map((r) => r.patient_id));
  const busy = await bookedSoon(env, fresh.map((r) => r.patient_id), 60);
  const items: Outgoing[] = [];
  for (const r of fresh.slice(0, 200)) {
    const pt = people.get(r.patient_id);
    if (!pt?.data.phone || pt.data.whatsapp === false || busy.has(pt.id)) continue;
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), clinic: brand.name });
    items.push({ phone: pt.data.phone, name: pt.data.name, link: { entity: "patient", id: pt.id }, text: await say(env, P, "screening_due", lang, v), template: { key: "screening_due", lang, vars: v }, after: async () => void (await updateRec<Lab>(env.DB, "lab_test", r.last.id, { recall_on: today }, { quiet: true })) });
  }
  return sendBatch(env, "reminders", `${items.length} screening ${items.length === 1 ? "recall" : "recalls"} due`, items);
}

/** Week-by-week notes for patients who asked: on the day her week turns, a message that this week's note is on her page. */
export async function weeklyNotes(env: Env): Promise<number> {
  const s = await obgynSettings(env);
  if (!s.weekly.on || !s.weekly.notes.length || !env.LINK_SECRET || env.LINK_SECRET.length < 16) return 0;
  const today = todayOf(env);
  const brand = await brandOf(env);
  const ongoing = (await listAll<Preg>(env.DB, "pregnancy", { status: ["ongoing"] })).filter((p) => p.data.weekly);
  const people = await patientsOf(env, ongoing.map((p) => p.data.patient_id));
  const items: Outgoing[] = [];
  for (const p of ongoing) {
    const d = datesOf(p.data, today);
    if (!d || d.day !== 0 || !s.weekly.notes.some((n) => n.week === d.week) || p.data.reminded?.[`week${d.week}`]) continue;
    const pt = people.get(p.data.patient_id);
    if (!pt?.data.phone || pt.data.whatsapp === false) continue;
    const { link } = await meLink(env, { entity: "patient", id: pt.id, name: pt.data.name, first: firstName(pt.data.name), phone: pt.data.phone, language: pt.data.language || "en", key: "" });
    const lang = pt.data.language || "en";
    const v = vars({ name: firstName(pt.data.name), clinic: brand.name, link });
    items.push({ phone: pt.data.phone, name: pt.data.name, link: { entity: "patient", id: pt.id }, text: await say(env, P, "weekly_note", lang, v), template: { key: "weekly_note", lang, vars: v }, after: () => mark(env, p, `week${d.week}`, today) });
  }
  return sendBatch(env, "reminders", `${items.length} week-by-week ${items.length === 1 ? "note" : "notes"}`, items);
}

/** On the 1st: the team's reminder to send last month's Form F report to the Appropriate Authority by the 5th. */
export async function formFReminder(env: Env): Promise<number> {
  const today = todayOf(env);
  const month = prevMonth(today.slice(0, 7));
  const open = await env.DB.prepare("SELECT 1 FROM queue WHERE json_extract(payload, '$.formf_month') = ?").bind(month).first();
  if (open) return 0;
  const sent = (await getSetting<Record<string, unknown>>(env.DB, "obgyn_reports", {}))[month];
  if (sent) return 0;
  const forms = await listAll<FormF>(env.DB, "form_f", { from: `${month}-01`, to: addDays(`${today.slice(0, 7)}-01`, -1) });
  const incomplete = forms.filter((f) => f.data.status !== "complete").length;
  const s = await obgynSettings(env);
  await queueItem(env.DB, {
    kind: "follow_up",
    title: `Send the Form F report for ${formatMonth(month)} by ${formatDate(reportDue(month), { long: true, noYear: true })}`,
    detail: `${forms.length} ${forms.length === 1 ? "form" : "forms"} in the register${incomplete ? `, ${incomplete} still incomplete: finish ${incomplete === 1 ? "it" : "them"} first` : ", all complete"}. Download the report from Scans and Form F, send it to ${s.pcpndt.authority || "the Appropriate Authority"}, then mark it sent.${s.pcpndt.reg_no ? "" : " The clinic's PCPNDT registration number isn't in Settings yet."}`,
    payload: { formf_month: month },
  });
  return 1;
}

export const obgynJobs: JobDef[] = [
  { id: "steps", label: "Reminders when a step of the schedule is due", when: "Every day at 10 am", due: (now) => now.hour === 10, run: stepReminders },
  { id: "vaccines", label: "Tdap and HPV vaccine reminders", when: "Every day at 10 am", due: (now) => now.hour === 10, run: vaccineReminders },
  { id: "postnatal", label: "The check six weeks after the birth", when: "Every day at 10 am", due: (now) => now.hour === 10, run: postnatalReminders },
  { id: "screening", label: "Pap smear and HPV test recalls", when: "Every day at 11 am", due: (now) => now.hour === 11, run: screeningRecalls },
  { id: "weekly", label: "Week-by-week notes for patients who asked", when: "Every day at 9 am", due: (now) => now.hour === 9, run: weeklyNotes },
  { id: "formf", label: "Form F monthly report reminder for the team", when: "The 1st of each month at 9 am", due: (now) => now.hour === 9 && now.date.endsWith("-01"), run: formFReminder },
];
