// Smileline Dental, Jayanagar, Bengaluru: a made-up clinic with three
// dentists (one a visiting orthodontist), three chairs, about fifty patients,
// six weeks of appointments around today, bills, clinical records, lab
// orders, stock and a few WhatsApp conversations waiting for the front desk.

import { addDays, addMonths, daysBetween, hhmm, minutesOf, weekdayKey } from "../../shared/dates.ts";
import { DEFAULT_HOURS, type Hours } from "../../shared/slots.ts";
import { invoiceTotals } from "../../shared/invoice.ts";
import { setSetting } from "../db.ts";
import { nowOf } from "../context.ts";
import type { Env } from "../env.ts";
import { Batch, Numberer, rng, seedUsers, stamp } from "./kit.ts";
import { handleInbound } from "../assistant.ts";
import { approveItem } from "../queue.ts";

const P = (rupees: number) => rupees * 100;

const PEOPLE: [string, "female" | "male", number, string, string?][] = [
  ["Priya Sharma", "female", 34, "en", "Sharma"],
  ["Aarav Sharma", "male", 8, "en", "Sharma"],
  ["Rahul Verma", "male", 52, "hi"],
  ["Kavya Gowda", "female", 27, "kn"],
  ["Fatima Sheikh", "female", 23, "en"],
  ["Geetha Ramesh", "female", 68, "kn"],
  ["Vikram Shetty", "male", 45, "en"],
  ["Ananya Krishnan", "female", 31, "en"],
  ["Divya Reddy", "female", 29, "en"],
  ["Meghana Hegde", "female", 38, "kn"],
  ["Sneha Iyer", "female", 42, "en"],
  ["Pooja Nair", "female", 26, "en"],
  ["Shruti Kulkarni", "female", 35, "en"],
  ["Nandini Rao", "female", 61, "kn"],
  ["Aishwarya Menon", "female", 30, "en"],
  ["Rekha Murthy", "female", 55, "kn"],
  ["Swati Joshi", "female", 40, "hi"],
  ["Harini Subramanian", "female", 33, "en"],
  ["Deepa Shetty", "female", 47, "en"],
  ["Ritu Agarwal", "female", 36, "hi"],
  ["Bhavana Patil", "female", 28, "en"],
  ["Sana Khan", "female", 24, "hi"],
  ["Anjali Bhat", "female", 39, "en"],
  ["Arjun Reddy", "male", 33, "en"],
  ["Karthik Raman", "male", 41, "en"],
  ["Suresh Kumar", "male", 58, "kn"],
  ["Mohammed Irfan", "male", 37, "en"],
  ["Aditya Joshi", "male", 22, "en"],
  ["Rohan Kamath", "male", 30, "en"],
  ["Naveen Gowda", "male", 44, "kn"],
  ["Prakash Hegde", "male", 63, "kn"],
  ["Sandeep Nair", "male", 35, "en"],
  ["Manjunath B", "male", 49, "kn"],
  ["Ravi Shankar", "male", 57, "en"],
  ["Abhishek Jain", "male", 29, "hi"],
  ["Siddharth Menon", "male", 26, "en"],
  ["Venkatesh Prasad", "male", 66, "kn"],
  ["Imran Pasha", "male", 31, "en"],
  ["Harsha Vardhan", "male", 27, "en"],
  ["Kiran Kumar", "male", 46, "en"],
  ["Ganesh Bhat", "male", 53, "kn"],
  ["Anil Kulkarni", "male", 60, "en"],
  ["Dev Malhotra", "male", 34, "hi"],
  ["Ishita Reddy", "female", 11, "en", "Reddy"],
  ["Lakshmi Narayan", "female", 72, "kn"],
  ["Tanvi Desai", "female", 25, "en"],
  ["Farhan Ali", "male", 19, "en"],
  ["Chitra Srinivas", "female", 50, "en"],
];

const ALERTS: Record<string, { alert: string; conditions?: string[]; medicines?: string[]; allergies?: string[] }> = {
  "Rahul Verma": { alert: "Diabetic (type 2), on metformin", conditions: ["Diabetes"], medicines: ["Metformin 500 mg"] },
  "Geetha Ramesh": { alert: "On blood thinners (warfarin): check INR before extractions", conditions: ["Atrial fibrillation"], medicines: ["Warfarin"] },
  "Nandini Rao": { alert: "High blood pressure", conditions: ["Hypertension"], medicines: ["Amlodipine 5 mg"] },
  "Sneha Iyer": { alert: "Allergic to penicillin", allergies: ["Penicillin"] },
  "Venkatesh Prasad": { alert: "Heart patient, has a stent", conditions: ["Coronary artery disease"], medicines: ["Aspirin 75 mg", "Clopidogrel"] },
  "Pooja Nair": { alert: "Pregnant (second trimester): no X-rays", conditions: ["Pregnancy"] },
  "Lakshmi Narayan": { alert: "Diabetic and asthmatic", conditions: ["Diabetes", "Asthma"], medicines: ["Insulin", "Salbutamol inhaler"] },
};

type Tr = { id: string; name: string; duration: number; price: number; tax: number; recall: number | null; category: string };

const NOTES: Record<string, { complaint: string; findings: string; done: { tooth?: string; desc: string }[] }> = {
  checkup: { complaint: "Routine check-up and cleaning", findings: "Mild plaque and calculus on lower front teeth. Gums otherwise healthy.", done: [{ desc: "Scaling and polishing" }] },
  filling: { complaint: "Sensitivity to cold on the upper right", findings: "Occlusal caries on 16, not close to the pulp.", done: [{ tooth: "16", desc: "Composite filling (O)" }] },
  rct: { complaint: "Pain on chewing, lower left", findings: "Deep caries on 36 with a periapical shadow on the X-ray. Tender on percussion.", done: [{ tooth: "36", desc: "Access opening, working length and cleaning" }] },
  extraction: { complaint: "Broken tooth, upper left", findings: "Root stump of 26, not restorable.", done: [{ tooth: "26", desc: "Extraction under local anaesthesia" }] },
  wisdom: { complaint: "Swelling and pain behind the lower right molar", findings: "Partially erupted 48, pericoronitis.", done: [{ tooth: "48", desc: "Surgical removal of 48" }] },
  consult: { complaint: "Wants a general check-up", findings: "Two small cavities (17, 27). Advised fillings and a cleaning.", done: [] },
  crown: { complaint: "Crown fitting", findings: "Crown fits well, bite adjusted.", done: [{ tooth: "46", desc: "Crown cemented" }] },
  adjust: { complaint: "Braces adjustment", findings: "Good progress. Upper arch wire changed.", done: [{ desc: "Wire change and elastics" }] },
};

const MIX: Record<string, [string, number][]> = {
  ananya: [["consult", 18], ["checkup", 26], ["filling", 16], ["crown", 7], ["denture", 2], ["extraction", 6], ["whitening", 3], ["review", 10], ["iopa", 4], ["implant", 1]],
  karthik: [["rct", 30], ["consult", 10], ["filling", 20], ["checkup", 8], ["review", 16], ["wisdom", 5], ["extraction", 6], ["scaling", 5]],
  sameer: [["adjust", 55], ["ortho", 25], ["review", 20]],
};

export async function seedDental(env: Env): Promise<void> {
  const r = rng(20_261_105);
  const now = nowOf(env);
  const today = now.date;
  const b = new Batch();
  const num = new Numberer();

  await setSetting(env.DB, "business", {
    legal_name: "Smileline Dental Care",
    phone: "+919000000100",
    email: "hello@smileline.example",
    address: "No. 14, 9th Main, 4th Block, Jayanagar, Bengaluru 560011",
    city: "Bengaluru",
    gstin: "",
    upi: "smileline.demo@examplebank",
    website: "",
    review_link: "https://example.com/review/smileline",
  });
  await setSetting(env.DB, "ai", { modes: { replies: "assisted", reminders: "auto" } });

  // Dentists, chairs and the price list
  const visitingHours: Hours = { tue: [["17:00", "21:00"]], thu: [["17:00", "21:00"]], sat: [["17:00", "20:00"]] };
  const pr = {
    ananya: b.add("provider", { name: "Dr Ananya Rao", kind: "in_house", specialty: "prosthodontist", phone: "+919000000101", reg_no: "KSDC A-14872", colour: "#0f766e", active: true }),
    karthik: b.add("provider", { name: "Dr Karthik Iyer", kind: "in_house", specialty: "endodontist", phone: "+919000000102", reg_no: "KSDC A-19034", colour: "#7c3aed", active: true }),
    sameer: b.add("provider", { name: "Dr Sameer Khan", kind: "visiting", specialty: "orthodontist", phone: "+919000000103", reg_no: "KSDC A-11206", colour: "#c2410c", payout: 50, hours: visitingHours, active: true }),
  };
  const hoursOf: Record<string, Hours> = { [pr.ananya]: DEFAULT_HOURS, [pr.karthik]: DEFAULT_HOURS, [pr.sameer]: visitingHours };
  const chairs = [b.add("chair", { name: "Chair 1", active: true }), b.add("chair", { name: "Chair 2", active: true }), b.add("chair", { name: "Chair 3", active: true })];
  const chairOf: Record<string, string> = { [pr.ananya]: chairs[0]!, [pr.karthik]: chairs[1]!, [pr.sameer]: chairs[2]! };

  const tr: Record<string, Tr> = {};
  const T = (key: string, name: string, category: string, duration: number, rupees: number, o: { tax?: number; recall?: number } = {}) => {
    const id = b.add("treatment", { name, category, duration, price: P(rupees), tax: o.tax ?? 0, recall_months: o.recall ?? null, active: true });
    tr[key] = { id, name, duration, price: P(rupees), tax: o.tax ?? 0, recall: o.recall ?? null, category };
  };
  T("consult", "Consultation", "consultation", 20, 500);
  T("checkup", "Check-up and cleaning", "preventive", 45, 1500, { recall: 6 });
  T("scaling", "Deep cleaning (scaling and root planing)", "periodontics", 60, 3500);
  T("filling", "Tooth-coloured filling", "restorative", 45, 2000);
  T("rct", "Root canal treatment", "endodontics", 60, 7500);
  T("crown", "Zirconia crown", "prosthodontics", 45, 12000);
  T("pfm", "Metal-ceramic crown", "prosthodontics", 45, 7000);
  T("extraction", "Extraction", "surgery", 30, 1500);
  T("wisdom", "Wisdom tooth removal", "surgery", 60, 6000);
  T("whitening", "Teeth whitening", "cosmetic", 60, 8000, { tax: 18 });
  T("ortho", "Braces consultation", "orthodontics", 30, 800);
  T("adjust", "Braces adjustment", "orthodontics", 20, 1500);
  T("implant", "Implant placement", "implants", 90, 35000);
  T("denture", "Complete denture (per arch)", "prosthodontics", 45, 18000);
  T("fluoride", "Fluoride and sealants (children)", "paediatric", 30, 1200, { recall: 6 });
  T("iopa", "X-ray (IOPA)", "imaging", 10, 300);
  T("opg", "OPG X-ray", "imaging", 15, 800);
  T("review", "Review visit", "consultation", 15, 0);

  // Patients
  const patients = PEOPLE.map(([name, gender, age, language, family], i) => {
    const a = ALERTS[name];
    const dob = `${Number(today.slice(0, 4)) - age}-${String(r.int(1, 12)).padStart(2, "0")}-${String(r.int(1, 28)).padStart(2, "0")}`;
    const phone = `+9190000${String(10_001 + i).padStart(5, "0")}`;
    const joined = addDays(today, -r.int(40, 900));
    const id = b.add(
      "patient",
      {
        code: num.next("P"),
        name,
        phone,
        whatsapp: true,
        gender,
        dob,
        language,
        alert: a?.alert ?? "",
        allergies: a?.allergies ?? [],
        conditions: a?.conditions ?? [],
        medicines: a?.medicines ?? [],
        family: family ?? "",
        email: "",
        referred_by: r.pick(["", "", "Google", "A friend", "Instagram", "Practo", "Walk-in"]),
        status: "active",
      },
      { at: stamp(joined) },
    );
    return { id, name, phone, age, language };
  });
  const byName = (n: string) => patients.find((p) => p.name === n)!;

  // Appointments, six weeks around today
  interface A {
    id: string;
    patient: string;
    provider: string;
    tr: Tr;
    start: string;
    end: string;
    status: string;
  }
  const appts: A[] = [];
  const busy = new Map<string, Set<string>>(); // day → patients
  const providerKey: Record<string, string> = { [pr.ananya]: "ananya", [pr.karthik]: "karthik", [pr.sameer]: "sameer" };
  const ortho = ["Fatima Sheikh", "Aditya Joshi", "Ishita Reddy", "Farhan Ali", "Tanvi Desai", "Siddharth Menon"].map((n) => byName(n).id);
  const nowMin = minutesOf(now.time);
  const clashes = (pid: string, d: string, t0: number, t1: number) =>
    appts.some((a) => a.provider === pid && a.start.slice(0, 10) === d && minutesOf(a.start.slice(11, 16)) < t1 && t0 < minutesOf(a.end.slice(11, 16)));
  // The showcase patients' next visits, booked first.
  const openDay = (n: number) => {
    let d = addDays(today, n);
    while (weekdayKey(d) === "sun") d = addDays(d, 1);
    return d;
  };
  const place = (patient: string, pid: string, key: string, day: string, at: string, status: string) => {
    const treat = tr[key]!;
    const s = `${day}T${at}`;
    appts.push({ id: "", patient, provider: pid, tr: treat, start: s, end: `${day}T${hhmm(minutesOf(at) + treat.duration)}`, status });
    (busy.get(day) ?? busy.set(day, new Set()).get(day)!).add(patient);
  };
  place(byName("Priya Sharma").id, pr.ananya, "crown", openDay(3), "11:00", "confirmed");
  place(byName("Geetha Ramesh").id, pr.ananya, "denture", openDay(1), "12:00", "confirmed");
  place(byName("Rahul Verma").id, pr.karthik, "filling", openDay(5), "17:30", "booked");

  for (let d = addDays(today, -30); d <= addDays(today, 10); d = addDays(d, 1)) {
    const wd = weekdayKey(d);
    const ahead = daysBetween(today, d);
    for (const pid of [pr.ananya, pr.karthik, pr.sameer]) {
      const ranges = hoursOf[pid]![wd] ?? [];
      const density = ahead < 0 ? 0.5 : ahead === 0 ? 0.58 : Math.max(0.1, 0.46 - ahead * 0.035);
      for (const [a, z] of ranges) {
        let t = minutesOf(a);
        while (t + 15 <= minutesOf(z)) {
          if (!r.chance(density)) {
            t += 15;
            continue;
          }
          const key = r.weighted(MIX[providerKey[pid]!]!);
          const treat = tr[key]!;
          if (t + treat.duration > minutesOf(z)) break;
          if (clashes(pid, d, t, t + treat.duration)) {
            t += 15;
            continue;
          }
          const taken = busy.get(d) ?? new Set<string>();
          const pool = pid === pr.sameer ? ortho : patients.map((p) => p.id);
          const from = r.int(0, pool.length - 1);
          let patient: string | undefined;
          for (let k = 0; k < pool.length && !patient; k++) if (!taken.has(pool[(from + k) % pool.length]!)) patient = pool[(from + k) % pool.length];
          if (!patient) break;
          taken.add(patient);
          busy.set(d, taken);
          const start = `${d}T${hhmm(t)}`;
          const end = `${d}T${hhmm(t + treat.duration)}`;
          let status: string;
          if (ahead < 0) status = r.weighted([["done", 88], ["no_show", 6], ["cancelled", 6]]);
          else if (ahead > 0) status = ahead === 1 ? r.weighted([["confirmed", 50], ["booked", 50]]) : r.weighted([["booked", 70], ["confirmed", 30]]);
          else if (t + treat.duration <= nowMin) status = r.chance(0.94) ? "done" : "no_show";
          else if (t <= nowMin) status = "in_chair";
          else if (t - nowMin <= 30) status = r.chance(0.6) ? "arrived" : "confirmed";
          else status = r.chance(0.7) ? "confirmed" : "booked";
          appts.push({ id: "", patient, provider: pid, tr: treat, start, end, status });
          t += treat.duration + (r.chance(0.35) ? 15 : 0);
        }
      }
    }
  }
  const nameOf = (id: string) => patients.find((p) => p.id === id)!.name;
  for (const a of appts) {
    a.id = b.add(
      "appointment",
      {
        patient_id: a.patient,
        patient_name: nameOf(a.patient),
        provider_id: a.provider,
        chair_id: chairOf[a.provider],
        treatment_id: a.tr.id,
        treatment_name: a.tr.name,
        start: a.start,
        end: a.end,
        status: a.status,
        source: r.weighted([["staff", 40], ["phone", 25], ["whatsapp", 25], ["online", 10]]),
        notes: "",
        reminded_at: a.start.slice(0, 10) <= today ? stamp(addDays(a.start.slice(0, 10), -1), "18:05") : "",
        review_asked: a.status === "done" && a.start.slice(0, 10) < today,
      },
      { at: stamp(addDays(a.start.slice(0, 10), -r.int(1, 12)), "11:00") },
    );
  }

  // Bills for visits that were done, in date order so numbers run in sequence
  const done = appts.filter((a) => a.status === "done" && a.tr.price > 0).sort((x, y) => x.start.localeCompare(y.start));
  for (const a of done) {
    const day = a.start.slice(0, 10);
    const items = [{ desc: a.tr.name, hsn: "9993", qty: 1, rate: a.tr.price, tax: a.tr.tax }];
    if (a.tr.category === "endodontics" && r.chance(0.5)) items.push({ desc: "X-ray (IOPA)", hsn: "9993", qty: 1, rate: tr.iopa!.price, tax: 0 });
    const total = invoiceTotals(items).total;
    const partly = a.tr.price >= P(7000) && r.chance(0.3);
    const paid = partly ? Math.round(total / 2 / 10000) * 10000 : total;
    const number = num.next("INV", day);
    const inv = b.add(
      "invoice",
      { number, party_entity: "patient", party_id: a.patient, party_name: nameOf(a.patient), party_phone: patients.find((p) => p.id === a.patient)!.phone, link_id: a.id, date: day, due_date: day, items, discount: 0, paid, status: partly ? "part_paid" : "paid" },
      { at: stamp(day, a.end.slice(11, 16)) },
    );
    b.add("payment", { receipt: num.next("RCT", day), invoice_id: inv, party_id: a.patient, party_name: nameOf(a.patient), date: day, amount: paid, mode: r.weighted([["upi", 55], ["cash", 25], ["card", 20]]), reference: r.chance(0.6) ? r.digits(12) : "" }, { at: stamp(day, a.end.slice(11, 16)) });
    // Clinical notes for some visits
    const key = Object.entries(tr).find(([, v]) => v.id === a.tr.id)?.[0] ?? "";
    const note = NOTES[key];
    if (note && r.chance(0.45)) b.add("visit", { patient_id: a.patient, provider_id: a.provider, appointment_id: a.id, date: day, complaint: note.complaint, findings: note.findings, procedures: note.done, notes: "", next: key === "rct" ? "Second sitting in a week" : "" });
  }

  // Last visits and recalls (some patients last came months ago)
  for (const p of patients) {
    const mine = appts.filter((a) => a.patient === p.id && a.status === "done").sort((x, y) => y.start.localeCompare(x.start));
    const item = b.get(p.id)!;
    let last = mine[0]?.start.slice(0, 10);
    let checkup = mine.find((a) => a.tr.recall)?.start.slice(0, 10);
    if (!last && r.chance(0.8)) {
      last = addDays(today, -r.int(60, 330));
      if (r.chance(0.6)) checkup = last;
    }
    if (last) item.data.last_visit = last;
    if (checkup) item.data.recall_due = addMonths(checkup, 6);
  }
  // A handful of recalls falling due now, for the recall job to find.
  for (const n of ["Deepa Shetty", "Ravi Shankar", "Bhavana Patil", "Anil Kulkarni", "Chitra Srinivas"]) {
    const item = b.get(byName(n).id)!;
    if (appts.some((a) => a.patient === item.id && a.start.slice(0, 10) >= today)) continue;
    const last = addDays(today, -r.int(183, 190));
    item.data.last_visit = last;
    item.data.recall_due = addMonths(last, 6) > today ? today : addMonths(last, 6);
  }

  // The showcase patients' clinical story
  const priya = byName("Priya Sharma").id;
  const rahul = byName("Rahul Verma").id;
  const geetha = byName("Geetha Ramesh").id;
  const fatima = byName("Fatima Sheikh").id;
  const vikram = byName("Vikram Shetty").id;
  const aarav = byName("Aarav Sharma").id;
  const d = (n: number) => addDays(today, n);
  const chart = (patient: string, tooth: string, kind: string, condition: string, date: string, note = "", surfaces: string[] = [], provider = pr.ananya) => b.add("chart", { patient_id: patient, tooth, kind, condition, date, note, surfaces, provider_id: provider });
  chart(priya, "36", "done", "rct", d(-6), "Root canal done in two sittings", [], pr.karthik);
  chart(priya, "36", "planned", "crown", d(-6), "Zirconia crown after the root canal");
  chart(priya, "46", "done", "filled", d(-200), "", ["O"]);
  chart(priya, "18", "finding", "missing", d(-200));
  chart(priya, "27", "finding", "caries", d(-6), "Small, watch", ["D"]);
  chart(rahul, "48", "done", "missing", d(-12), "Extracted (impacted, pericoronitis)");
  chart(rahul, "37", "finding", "caries", d(-12), "", ["O", "B"]);
  chart(rahul, "16", "planned", "filled", d(-12), "", ["O"]);
  chart(geetha, "11", "finding", "missing", d(-40));
  chart(geetha, "21", "finding", "missing", d(-40));
  chart(geetha, "31", "finding", "mobility", d(-40), "Grade II");
  chart(vikram, "46", "finding", "missing", d(-20), "Lost two years ago");
  chart(vikram, "46", "planned", "implant", d(-20));
  chart(aarav, "55", "finding", "caries", d(-15), "", ["O"]);
  chart(aarav, "36", "done", "other", d(-15), "Pit and fissure sealant");

  const plan = (patient: string, title: string, date: string, status: string, items: [string, string, number, string][], notes = "", discount = 0) =>
    b.add("plan", { patient_id: patient, title, date, status, discount: P(discount), notes, items: items.map(([tooth, key, visit, st]) => ({ tooth, treatment_id: tr[key]!.id, desc: tr[key]!.name, price: tr[key]!.price, visit, status: st })) });
  plan(priya, "Root canal and crown, lower left", d(-14), "in_progress", [["36", "rct", 1, "done"], ["36", "crown", 2, "planned"], ["", "checkup", 1, "done"]], "The crown protects the tooth after the root canal. Please avoid chewing hard food on the left until it's fitted.");
  plan(rahul, "Extraction and fillings", d(-12), "in_progress", [["48", "wisdom", 1, "done"], ["37", "filling", 2, "planned"], ["16", "filling", 2, "planned"]]);
  plan(geetha, "Complete dentures, upper and lower", d(-40), "accepted", [["Upper", "denture", 1, "planned"], ["Lower", "denture", 1, "planned"]], "Measurements taken. Trial fitting before the final dentures.", 2000);
  b.add("plan", {
    patient_id: fatima,
    title: "Clear aligners (18 months)",
    date: d(-8),
    status: "proposed",
    discount: 0,
    notes: "Aligners in three or four stages, about 18 months in all. Can be paid in six instalments.",
    items: [
      { tooth: "", treatment_id: tr.ortho!.id, desc: "Braces consultation and records", price: tr.ortho!.price, visit: 1, status: "done" },
      { tooth: "", treatment_id: tr.opg!.id, desc: "OPG X-ray", price: tr.opg!.price, visit: 1, status: "done" },
      { tooth: "Upper and lower", treatment_id: "", desc: "Clear aligners, full course", price: P(145000), visit: 2, status: "planned" },
    ],
  });
  plan(vikram, "Implant for lower right molar", d(-20), "proposed", [["46", "opg", 1, "done"], ["46", "implant", 2, "planned"], ["46", "crown", 3, "planned"]], "Implant placed in one visit; the crown goes on after about three months of healing.");

  b.add("prescription", {
    patient_id: priya,
    provider_id: pr.karthik,
    date: d(-6),
    items: [
      { drug: "Amoxicillin 500 mg", dose: "1 capsule", frequency: "3 times a day", days: 5, notes: "After food" },
      { drug: "Ibuprofen 400 mg", dose: "1 tablet", frequency: "When needed for pain", days: 3, notes: "After food, at most 3 a day" },
      { drug: "Chlorhexidine mouthwash 0.2%", dose: "10 ml", frequency: "Twice a day", days: 7, notes: "Don't eat or drink for 30 minutes after" },
    ],
    advice: "Avoid chewing on the left side until the crown is fitted. Call the clinic if the swelling increases.",
  });
  b.add("prescription", {
    patient_id: rahul,
    provider_id: pr.karthik,
    date: d(-12),
    items: [
      { drug: "Amoxicillin + clavulanic acid 625 mg", dose: "1 tablet", frequency: "Twice a day", days: 5, notes: "After food" },
      { drug: "Paracetamol 650 mg", dose: "1 tablet", frequency: "Every 6 hours if needed", days: 3, notes: "" },
    ],
    advice: "Cold compress for the first day. Soft food for three days. Keep checking your sugar levels; healing is slower if they're high.",
  });
  const consentText = (what: string) =>
    `I agree to ${what} at Smileline Dental. The dentist has explained what will be done, the other options, the cost, and the risks, including pain, swelling, infection and, rarely, damage to nearby teeth or nerves. I have told the dentist about my health and the medicines I take. I can ask questions at any time.`;
  b.add("consent", { patient_id: priya, form: "Root canal treatment", text: consentText("root canal treatment on tooth 36"), signed_name: "Priya Sharma", signed_on: d(-14) });
  b.add("consent", { patient_id: rahul, form: "Tooth removal (extraction)", text: consentText("the removal of tooth 48"), signed_name: "Rahul Verma", signed_on: d(-12) });

  b.add("lab_order", { patient_id: priya, patient_name: "Priya Sharma", work: "crown", material: "zirconia", tooth: "36", shade: "A2", lab: "Precision Dental Lab, Jayanagar", sent_on: d(-3), due_on: d(2), cost: P(3200), status: "sent" });
  b.add("lab_order", { patient_id: geetha, patient_name: "Geetha Ramesh", work: "denture", material: "acrylic", tooth: "Upper and lower", shade: "A3", lab: "Shree Dental Ceramics", sent_on: d(-9), due_on: d(-1), received_on: d(-1), cost: P(6500), status: "received", notes: "Trial fitting booked." });
  b.add("lab_order", { patient_id: byName("Kiran Kumar").id, patient_name: "Kiran Kumar", work: "crown", material: "pfm", tooth: "46", shade: "A3", lab: "Precision Dental Lab, Jayanagar", sent_on: d(-15), due_on: d(-8), received_on: d(-8), cost: P(1800), status: "fitted" });
  b.add("lab_order", { patient_id: byName("Suresh Kumar").id, patient_name: "Suresh Kumar", work: "bridge", material: "pfm", tooth: "24-26", shade: "A3.5", lab: "Shree Dental Ceramics", sent_on: d(-6), due_on: d(1), cost: P(5400), status: "redo", notes: "Margins open on 26. Sent back." });
  b.add("lab_order", { patient_id: fatima, patient_name: "Fatima Sheikh", work: "night_guard", material: "acrylic", tooth: "Upper", lab: "Precision Dental Lab, Jayanagar", sent_on: d(-2), due_on: d(5), cost: P(1500), status: "sent" });

  const stock: [string, string, string, number, number, string, number][] = [
    ["Composite resin A2 (4 g syringe)", "restorative", "syringe", 6, 4, "Dentsply India", 1450],
    ["Composite resin A3 (4 g syringe)", "restorative", "syringe", 2, 4, "Dentsply India", 1450],
    ["Bonding agent", "restorative", "bottle", 3, 2, "Dentsply India", 2200],
    ["Lignocaine 2% with adrenaline", "anaesthetic", "cartridge", 140, 60, "Medident Supplies", 32],
    ["Disposable needles 26G", "consumables", "box", 5, 3, "Medident Supplies", 380],
    ["Nitrile gloves (M)", "consumables", "box", 9, 6, "Medident Supplies", 450],
    ["Nitrile gloves (S)", "consumables", "box", 3, 6, "Medident Supplies", 450],
    ["Face masks", "consumables", "box", 14, 5, "Medident Supplies", 220],
    ["Rotary files 21 mm", "endodontic", "pack", 7, 4, "Endo World", 1650],
    ["Gutta-percha points", "endodontic", "box", 5, 3, "Endo World", 620],
    ["Sodium hypochlorite 3%", "endodontic", "bottle", 4, 2, "Endo World", 290],
    ["Alginate impression material", "impression", "pack", 1, 3, "Dentsply India", 640],
    ["Sterilisation pouches", "sterilisation", "box", 8, 4, "Medident Supplies", 520],
    ["Autoclave indicator strips", "sterilisation", "pack", 6, 2, "Medident Supplies", 350],
    ["Orthodontic elastics", "orthodontic", "pack", 12, 5, "Ortho Line", 180],
    ["Fluoride varnish", "medicines", "tube", 4, 2, "Medident Supplies", 950],
    ["Chlorhexidine mouthwash", "medicines", "bottle", 18, 10, "Medident Supplies", 140],
  ];
  for (const [name, category, unit, qty, reorder_at, supplier, cost] of stock) b.add("stock_item", { name, category, unit, qty, reorder_at, supplier, cost: P(cost) });

  await b.save(env.DB);
  await num.save(env.DB);

  await seedUsers(env.DB, [
    { role: "owner", name: "Dr Ananya Rao", email: "ananya@smileline.example", phone: "+919000000101", link_id: pr.ananya },
    { role: "dentist", name: "Dr Karthik Iyer", email: "karthik@smileline.example", phone: "+919000000102", link_id: pr.karthik },
    { role: "frontdesk", name: "Meera Nair", email: "frontdesk@smileline.example", phone: "+919000000104" },
    { role: "assistant", name: "Lakshmi Gowda", email: "lakshmi@smileline.example", phone: "+919000000105" },
    { role: "dentist", name: "Dr Sameer Khan", email: "sameer@smileline.example", phone: "+919000000103", link_id: pr.sameer },
  ]);
}

/** WhatsApp conversations, run through the real pipeline after the records exist. */
export const DENTAL_CHATS: { phone: string; name: string; text: string; approve?: boolean }[] = [
  { phone: "+919000010004", name: "Kavya Gowda", text: "Hi, can I get a cleaning appointment this Saturday evening?" },
  { phone: "+919000010003", name: "Rahul Verma", text: "Doctor, severe pain and swelling near my lower left tooth since last night. Can't sleep." },
  { phone: "+919000099001", name: "Neha", text: "Hello, what are your timings on Sunday?" },
  { phone: "+919000010007", name: "Vikram Shetty", text: "How much will the implant cost in total? Is there EMI?" },
];

async function approveOpen(env: Env, conversationId: string, by: string): Promise<void> {
  const q = await env.DB.prepare("SELECT id FROM queue WHERE conversation_id = ? AND status = 'open' ORDER BY created_at DESC LIMIT 1").bind(conversationId).first<{ id: string }>();
  if (q) await approveItem(env, q.id, null, by);
}

/** The sample chats: one booking that went all the way through, then the ones waiting for the front desk. */
export async function dentalChats(env: Env): Promise<void> {
  // One booking that went all the way through: asked, offered, picked, booked.
  const a = await handleInbound(env, { phone: "+919000010008", name: "Ananya Krishnan", kind: "text", text: "Hi, I need a check-up and cleaning next week, any evening after 6 is fine" });
  await approveOpen(env, a.conversation_id, "u_demo_frontdesk");
  await handleInbound(env, { phone: "+919000010008", name: "Ananya Krishnan", kind: "text", text: "2" });
  await approveOpen(env, a.conversation_id, "u_demo_frontdesk");
  for (const c of DENTAL_CHATS) await handleInbound(env, { phone: c.phone, name: c.name, kind: "text", text: c.text });
}
