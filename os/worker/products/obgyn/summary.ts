// The maternity home's discharge summary: the clinic's template (Settings,
// "obgyn".discharge) filled in from her records, for the doctor to read and
// complete before she goes home. It states what happened, never the baby's
// sex before the birth, and ends with when to call or come in.

import type { Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { addDays, daysBetween, formatDate, formatTime } from "../../../shared/dates.ts";
import { phone as phoneText } from "../../../shared/format.ts";
import { ADMIT_REASONS, DELIVERY_TYPES } from "../../../shared/products/obgyn/entities.ts";
import { datesOf } from "../../../shared/products/obgyn/pregnancy.ts";
import { getRec, listAll } from "../../db.ts";
import type { Env } from "../../env.ts";
import { brandOf, businessOf } from "../../settings.ts";
import { resources } from "../../clinic.ts";
import { ageOn, obgynSettings, type Admission, type PatientFull, type Preg } from "./data.ts";

/** {placeholders} filled, keeping the template's lines. */
const fillLines = (text: string, vars: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "").replace(/\n{3,}/g, "\n\n").trim();

const at = (dt: string) => `${formatDate(dt.slice(0, 10), { weekday: true })} at ${formatTime(dt)}`;

export async function dischargeSummary(env: Env, a: Rec<Admission>): Promise<string> {
  const [s, brand, business, res, patient, preg] = await Promise.all([
    obgynSettings(env),
    brandOf(env),
    businessOf(env),
    resources(env),
    getRec<PatientFull>(env.DB, a.data.patient_id, "patient"),
    a.data.pregnancy_id ? getRec<Preg>(env.DB, a.data.pregnancy_id, "pregnancy") : Promise.resolve(null),
  ]);
  const doctor = res.providers.find((p) => p.id === a.data.doctor_id)?.data.name ?? res.providers.find((p) => p.id === preg?.data.doctor_id)?.data.name ?? "";
  const from = a.data.admitted_at.slice(0, 10);
  const to = (a.data.discharged_at || "").slice(0, 10);
  const nights = to ? Math.max(1, daysBetween(from, to)) : 0;
  const rx = (await listAll<{ date: string; items: { drug: string; dose: string; frequency: string; days: number | null; notes: string }[] }>(env.DB, "prescription", { parent: a.data.patient_id, from, sort: "-day" }))[0];
  const medicines = rx?.data.items?.length ? rx.data.items.map((i) => `- ${[i.drug, i.dose, i.frequency, i.days ? `for ${i.days} days` : "", i.notes].filter(Boolean).join(", ")}`).join("\n") : "None recorded.";
  let outcome = "";
  let follow = "As the doctor advised.";
  if (preg?.data.status === "delivered" && preg.data.outcome_on >= addDays(from, -1)) {
    const how = optionLabel(DELIVERY_TYPES, preg.data.delivery).toLowerCase() || "a";
    const kg = preg.data.baby_weight ? ` Baby's weight: ${(preg.data.baby_weight / 1000).toFixed(2)} kg.` : "";
    outcome = `Delivered on ${formatDate(preg.data.outcome_on, { weekday: true })}: ${how} delivery${(preg.data.babies ?? 1) > 1 ? ` of ${preg.data.babies} babies` : ""}.${kg}`;
    follow = `Postnatal check${doctor ? ` with ${doctor}` : ""} about 6 weeks after the birth, around ${formatDate(addDays(preg.data.outcome_on, 42), { weekday: true })}.`;
  } else if (preg?.data.status === "ongoing") {
    const d = datesOf(preg.data, from);
    if (d) outcome = `Admitted at ${d.label} of pregnancy. Due date: ${formatDate(d.edd, { weekday: true })}.`;
  }
  return fillLines(s.discharge, {
    clinic: business.legal_name || brand.name,
    address: business.address,
    phone: phoneText(business.phone),
    name: a.data.patient_name,
    age: patient ? String(ageOn(patient.data.dob, from) ?? "") : "",
    ip_no: a.data.ip_no,
    admitted: at(a.data.admitted_at),
    discharged: a.data.discharged_at ? at(a.data.discharged_at) : "Not yet discharged",
    days: nights ? `${nights} ${nights === 1 ? "day" : "days"}` : "still admitted",
    reason: optionLabel(ADMIT_REASONS, a.data.reason),
    doctor,
    outcome,
    medicines,
    follow_up: follow,
  });
}
