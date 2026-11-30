// OB/GYN OS on WhatsApp: what patients write. The rules (or a model, with AI
// on) read the message; plain software answers from her records and the
// live diary, through the clinic core's offer, book, move, cancel and
// confirm actions. In order:
//
// 1. Danger signs in pregnancy get the call-now reply at once (it's a fixed
//    safety message, so it doesn't wait for approval) and an urgent item for
//    a person to call her. In Shadow mode it's only drafted, like any reply.
// 2. A question about the baby's sex gets the PCPNDT answer, and an offer of
//    everything else.
// 3. "What week am I?", reports and prescriptions are answered from her own
//    records, when the number is one patient's.
// 4. Bookings: antenatal visits with her doctor, scans with the radiologist
//    on his days, gynae consultations with the right doctor.
// 5. Everything else goes to a person.

import type { Rec } from "../../../shared/schema.ts";
import { addDays, dayName, formatDate, formatTime, minutesOf, weekdayKey } from "../../../shared/dates.ts";
import { phone as phoneText } from "../../../shared/format.ts";
import { pickOffer, type Slot } from "../../../shared/slots.ts";
import { dayIn } from "../../../shared/templates.ts";
import { datesOf, nextStep, timelineOf, windowLabel, type TimelineStep } from "../../../shared/products/obgyn/pregnancy.ts";
import { DANGER_LABEL, SCAN_WORD, type ObgynIntent, type ServiceWord } from "../../../shared/products/obgyn/read.ts";
import { getRec, listAll, listRecs } from "../../db.ts";
import { nowOf, todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { linkToken } from "../../guards.ts";
import { brandOf, businessOf, firstName, originOf } from "../../settings.ts";
import { linkConversation, modeFor, queueItem, respond, say, sendNow, type Conv, type Reply } from "../../messaging.ts";
import { runAction } from "../../assistant.ts";
import type { FileRow } from "../../files.ts";
import type { IncomingMessage } from "../../products.ts";
import { clinicSettings, hoursText, nextAppointment, patientByPhone, resources, serviceAsk, slotsAhead, slotsFor, type Appt, type ClinicResources, type Treatment } from "../../clinic.ts";
import { visitingDays } from "../../site.ts";
import { readMessage } from "./ai.ts";
import { doctorFor, evidenceOf, labLabel, obgynSettings, providersFor, scanLabel, serviceFor, visitService, worldOf, type Lab, type ObgynSettings, type Preg, type Scan } from "./data.ts";

const P = "obgyn";
const minutesBetween = (a: string, b: string) => minutesOf(b.slice(11, 16)) - minutesOf(a.slice(11, 16));
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
const andList = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

interface OfferState {
  offer?: Slot[];
  purpose?: "book" | "move";
  appointment_id?: string | null;
  treatment_id?: string | null;
  at?: string;
}

const freshOffer = (s: OfferState): Slot[] | null => (s.offer?.length && s.at && Date.now() - Date.parse(s.at) < 24 * 3_600_000 ? s.offer : null);

/** Ongoing pregnancies of the patients on a number (families share one), so an answer is only given when it's clear whose. */
async function ongoingOnPhone(env: Env, phone: string): Promise<Rec<Preg>[]> {
  const rows = await env.DB.prepare("SELECT id FROM records WHERE entity = 'patient' AND deleted_at IS NULL AND json_extract(data, '$.phone') = ? LIMIT 3").bind(phone).all<{ id: string }>();
  const out: Rec<Preg>[] = [];
  for (const r of rows.results) out.push(...(await listAll<Preg>(env.DB, "pregnancy", { parent: r.id, status: ["ongoing"], limit: 1 })));
  return out;
}

/** The service a message asks for, given her pregnancy (if any) and where she is in the schedule. */
function serviceOf(word: ServiceWord | null, res: ClinicResources, s: ObgynSettings, steps: TimelineStep[], pregnant: boolean): { svc: Rec<Treatment> | null; topic: Parameters<typeof doctorFor>[0] } {
  const scanWord = word ? SCAN_WORD[word] : undefined;
  if (scanWord) return { svc: serviceFor(res, s, "scan", scanWord), topic: "scan" };
  const due = (kinds: string[]) => nextStep(steps.filter((x) => kinds.includes(x.kind) && x.service_id));
  const byId = (id: string | undefined) => (id ? (res.treatments.find((t) => t.id === id) ?? null) : null);
  switch (word) {
    case "scan": {
      const step = pregnant ? due(["scan"]) : null;
      return { svc: byId(step?.service_id) ?? serviceFor(res, s, "scan", pregnant ? "dating" : "pelvic"), topic: "scan" };
    }
    case "pap":
    case "hpv":
      return { svc: serviceFor(res, s, "test", word), topic: "screening" };
    case "gtt":
      return { svc: serviceFor(res, s, "test", "gtt"), topic: "pregnancy" };
    case "blood":
      return { svc: serviceFor(res, s, "test", "anc_profile"), topic: "pregnancy" };
    case "tdap":
      return { svc: serviceFor(res, s, "vaccine", "tdap"), topic: "pregnancy" };
    case "postnatal":
      return { svc: visitService(res, s, "postnatal"), topic: "pregnancy" };
    case "pregnant":
      return { svc: visitService(res, s, "antenatal") ?? visitService(res, s, "consultation"), topic: "pregnancy" };
    case "visit":
      return pregnant ? { svc: visitService(res, s, "antenatal"), topic: "pregnancy" } : { svc: visitService(res, s, "consultation"), topic: "general" };
    case "pcos":
    case "fertility":
    case "menopause":
    case "contraception":
    case "laparoscopy":
      return { svc: visitService(res, s, "consultation"), topic: word };
    case "consult":
    case "hpv_vaccine":
      return { svc: visitService(res, s, "consultation"), topic: "general" };
    default: {
      // Nothing named: what her schedule has next, else a consultation.
      const step = pregnant ? due(["visit", "scan", "test"]) : null;
      const svc = byId(step?.service_id) ?? (pregnant ? visitService(res, s, "antenatal") : visitService(res, s, "consultation"));
      return { svc, topic: step?.kind === "scan" ? "scan" : pregnant ? "pregnancy" : "general" };
    }
  }
}

export async function obgynInbound(env: Env, conv: Conv, m: IncomingMessage, file: FileRow | null): Promise<string> {
  const now = nowOf(env);
  const today = now.date;
  const text = m.text.trim();
  const [brand, business, res, clinic, s] = await Promise.all([brandOf(env), businessOf(env), resources(env), clinicSettings(env), obgynSettings(env)]);
  const patient = await patientByPhone(env, conv.phone);
  if (patient && conv.entity_id !== patient.id) await linkConversation(env.DB, conv.id, "patient", patient.id, patient.data.name);
  const who = patient?.data.name || conv.name || phoneText(conv.phone);
  const link = patient ? { entity: "patient", entity_id: patient.id } : {};
  const reply = (r: Reply) => respond(env, conv, "replies", { ...link, ...r }, (a) => runAction(env, conv.id, a, null));
  const name = firstName(patient?.data.name || conv.name);
  const baseVars = { name, clinic: brand.name, address: business.address, phone: phoneText(business.phone) };

  if (!text) {
    const what = m.kind === "audio" ? "a voice note" : m.kind === "image" ? "a photo" : "a file";
    await reply({ text: await say(env, P, "handover", patient?.data.language === "hi" ? "hi" : "en", baseVars), title: `${who} sent ${what}`, detail: file ? `${file.name} is in the WhatsApp inbox.` : "Open the WhatsApp inbox to see it.", routine: false });
    return "handover";
  }

  const it: ObgynIntent = await readMessage(env, text, today);
  const lang: "en" | "hi" = it.language === "hi" ? "hi" : "en";
  const t = (key: string, vars: Record<string, string | number | null | undefined> = {}) => say(env, P, key, lang, { ...baseVars, ...vars });
  const doctorName = (id: string | null | undefined) => res.providers.find((p) => p.id === id)?.data.name ?? "";
  const preg = patient ? (await listAll<Preg>(env.DB, "pregnancy", { parent: patient.id, status: ["ongoing"], limit: 1 }))[0] ?? null : null;
  const dates = preg ? datesOf(preg.data, today) : null;
  const ownDoctor = doctorName(preg?.data.doctor_id) || doctorFor("pregnancy", res, s)?.data.name || brand.name;

  const handover = async (title = `${who} wrote`) => {
    await reply({ text: await t("handover"), title, detail: text, routine: false });
    return "handover";
  };

  // 1. Danger signs: the call-now reply goes straight away; a person calls her.
  if (it.danger.length) {
    const reasons = it.danger.map((d) => DANGER_LABEL[d].en);
    const title = `Urgent: ${who}${dates ? ` (${dates.short} weeks)` : ""} wrote about ${andList(reasons)}. Call her now`;
    const out = await t("danger");
    if ((await modeFor(env, "replies")) === "shadow") {
      await reply({ text: out, title, detail: text, urgent: true, routine: false });
    } else {
      await sendNow(env, conv, out, { meta: { ai: true, workflow: "replies", danger: it.danger } });
      // Her words in quotes, without a second full stop after her own ("…What should I do?" not "…do?".).
      const quoted = text.slice(0, 600).trim();
      await queueItem(env.DB, { kind: "urgent", title, detail: `She wrote: "${quoted}"${/[.?!]$/.test(quoted) ? "" : "."} The call-now reply has been sent. Call her now${preg ? `: ${ownDoctor} is her doctor` : ""}.`, urgent: true, entity: patient ? "patient" : null, entity_id: patient?.id ?? null, conversation_id: conv.id, payload: { danger: it.danger, pregnancy_id: preg?.id ?? null } });
    }
    return "danger";
  }

  // 2. The baby's sex: the law, kindly, and everything else.
  if (it.sex) {
    await reply({ text: await t("pcpndt"), title: `${who} asked about the baby's sex: the PCPNDT answer`, detail: text, routine: true });
    return "pcpndt";
  }

  // 3. From her own records.
  if (it.intent === "week") {
    const mine = await ongoingOnPhone(env, conv.phone);
    if (mine.length !== 1) return handover(`${who} asked which week she is`);
    const p = mine[0]!;
    const d = datesOf(p.data, today);
    if (!d) return handover(`${who} asked which week she is`);
    const world = await worldOf(env, [p]);
    const steps = timelineOf(p.data, s.schedule, evidenceOf(p, world, today), now.at);
    const nx = nextStep(steps);
    const by = (d: string) => formatDate(d, { weekday: true, noYear: d.slice(0, 4) === today.slice(0, 4) });
    const what = nx ? `the ${lowerFirst(nx.name)}` : "";
    const next = !nx
      ? ""
      : lang === "hi"
        ? `आगे: ${nx.name}, ${dayIn("hi", nx.booked?.start.slice(0, 10) ?? nx.next_due ?? nx.window.to)}${nx.booked ? " को बुक है" : " तक"}।`
        : nx.status === "booked" && nx.booked
          ? `Next: ${what}, booked for ${by(nx.booked.start.slice(0, 10))} at ${formatTime(nx.booked.start)}.`
          : nx.status === "due"
            ? `Next: ${what}, due by ${by(nx.every ? addDays(nx.next_due ?? today, 7) : nx.window.to)}. Reply with a day that suits you and we'll find a time.`
            : nx.status === "overdue"
              ? `Next: ${what}, which was due by ${by(nx.next_due ?? nx.window.to)}. Reply with a day that suits you and we'll find a time.`
              : `Next: ${what}, from ${by(nx.next_due ?? nx.window.from)}.`;
    const weeks = lang === "hi" ? `${d.week} हफ़्ते${d.day ? ` ${d.day} दिन` : ""}` : d.label;
    await reply({ text: await t("week", { weeks, due: `${dayIn(lang, d.edd)} ${d.edd.slice(0, 4)}`, next }), title: `${who} asked which week she is: ${d.short}, due ${formatDate(d.edd, { noYear: d.edd.slice(0, 4) === today.slice(0, 4) })}`, detail: text, routine: true, entity: "pregnancy", entity_id: p.id });
    return "week";
  }

  if (it.intent === "report") {
    if (!patient) return handover(`${who} asked about a report`);
    const since = addDays(today, -60);
    const [labs, scans] = await Promise.all([listAll<Lab>(env.DB, "lab_test", { parent: patient.id, from: since, sort: "-day", limit: 5 }), listAll<Scan>(env.DB, "scan", { parent: patient.id, from: since, sort: "-day", limit: 5 })]);
    const items = [...labs.map((l) => ({ kind: "lab" as const, date: l.data.date, rec: l })), ...scans.map((x) => ({ kind: "scan" as const, date: x.data.date, rec: x }))].sort((a, b) => b.date.localeCompare(a.date));
    const last = items[0];
    if (!last) return handover(`${who} asked about a report`);
    const date = lang === "hi" ? dayIn("hi", last.date) : formatDate(last.date, { weekday: true, noYear: true });
    if (last.kind === "lab") {
      const l = last.rec as Rec<Lab>;
      const what = lang === "hi" ? "जाँच की रिपोर्ट" : `${lowerFirst(labLabel(l.data.test))} report`;
      if (l.data.status === "ordered" || l.data.status === "sample") {
        await reply({ text: await t("report_waiting", { what, date }), title: `${who} asked about her ${labLabel(l.data.test).toLowerCase()} from ${formatDate(l.data.date, { noYear: true })}: not back yet. Tell her when it is`, detail: text, routine: true });
        return "report";
      }
      if (l.data.abnormal && l.data.status !== "reviewed") {
        // The front desk approves this reply, so its title names the test, not the result: that's for the doctor (her result's own item, for roles with lab tests).
        await reply({ text: await t("report_doctor", { doctor: ownDoctor }), title: `${who} asked about her ${labLabel(l.data.test).toLowerCase()} result: for ${ownDoctor} to call her`, detail: text, routine: false });
        return "report";
      }
      await reply({ text: await t("report_ready", { what, date, doctor: ownDoctor }), title: `${who} asked about her ${labLabel(l.data.test).toLowerCase()}: ready`, detail: text, routine: true });
      return "report";
    }
    const x = last.rec as Rec<Scan>;
    const what = lang === "hi" ? "स्कैन रिपोर्ट" : "scan report";
    if (x.data.status !== "reported") {
      await reply({ text: await t("report_waiting", { what, date }), title: `${who} asked about her ${scanLabel(x.data.type).toLowerCase()} report: not written yet. Tell her when it is`, detail: text, routine: true });
      return "report";
    }
    await reply({ text: await t("report_ready", { what, date, doctor: ownDoctor }), title: `${who} asked about her ${scanLabel(x.data.type).toLowerCase()} report: ready`, detail: text, routine: true });
    return "report";
  }

  if (it.intent === "rx") {
    if (!patient) return handover(`${who} asked about her medicines`);
    // Questions about taking medicines are for a doctor; asking for the prescription gets its link.
    if (/side ?effects?|can i (take|stop|have)|should i (take|stop)|missed|safe|instead|allerg/i.test(text)) {
      await reply({ text: await t("clinical", { doctor: ownDoctor }), title: `${who} has a question about her medicines: for ${ownDoctor}`, detail: text, routine: false });
      return "clinical";
    }
    const rx = (await listRecs<{ date: string }>(env.DB, "prescription", { parent: patient.id, sort: "-day", limit: 1 })).items[0];
    if (!rx || !env.LINK_SECRET || env.LINK_SECRET.length < 16) return handover(`${who} asked for her prescription`);
    const url = `${await originOf(env)}/p/rx/${await linkToken(env, "rx", rx.id)}`;
    await reply({ text: await t("rx", { link: url }), title: `Send ${who} her prescription from ${formatDate(rx.data.date, { noYear: true })}`, detail: text, routine: true });
    return "rx";
  }

  if (it.intent === "clinical") {
    await reply({ text: await t("clinical", { doctor: ownDoctor }), title: `${who}${dates ? ` (${dates.short} weeks)` : ""} has a health question: for ${ownDoctor}`, detail: text, routine: false });
    return "clinical";
  }

  // 4. Bookings, moves, cancellations and confirmations.
  const state = conv.stateObj as OfferState;
  const next = patient ? await nextAppointment(env, patient.id) : null;
  const when = (start: string) => `${formatDate(start.slice(0, 10), { weekday: true, noYear: true })} at ${formatTime(start)}`;
  const world = preg ? await worldOf(env, [preg]) : null;
  const steps = preg && world ? timelineOf(preg.data, s.schedule, evidenceOf(preg, world, today), now.at) : [];

  const offer = async (o: { purpose: "book" | "move"; appointment?: Rec<Appt> | null; svc?: Rec<Treatment> | null; prefer?: string | null }): Promise<string> => {
    const svc = o.svc ?? (o.appointment?.data.treatment_id ? ((await getRec<Treatment>(env.DB, o.appointment.data.treatment_id, "treatment")) ?? null) : null);
    const duration = o.appointment ? Math.max(10, minutesBetween(o.appointment.data.start, o.appointment.data.end)) : (svc?.data.duration ?? 20);
    const allowed = providersFor(svc, res).map((p) => p.id);
    const first = o.appointment?.data.provider_id ?? o.prefer ?? null;
    const candidates = [...new Set([...(first && (allowed.includes(first) || o.appointment) ? [first] : []), ...allowed])];
    const ask = { duration, after: it.after, window: it.window, exclude: o.appointment?.id ?? null, chairs: serviceAsk(svc).chairs };
    const from = now.hour >= 19 ? addDays(today, 1) : today;
    let slots: Slot[] = [];
    let missed = false;
    for (const pid of candidates) {
      slots = it.day ? await slotsFor(env, { ...ask, day: it.day, provider_id: pid }) : await slotsAhead(env, { ...ask, day: from, provider_id: pid });
      if (slots.length) break;
    }
    if (!slots.length && it.day) {
      missed = true;
      for (const pid of candidates) {
        slots = await slotsAhead(env, { ...ask, day: addDays(it.day, 1), provider_id: pid });
        if (slots.length) break;
      }
    }
    const exact = it.at && !missed ? slots.find((x) => x.start.slice(11, 16) === it.at) : undefined;
    const pid = slots[0]?.provider_id;
    const offered = exact ? [exact] : pickOffer(slots.filter((x) => x.provider_id === pid), 2);
    if (!offered.length) {
      const day = it.day ? dayIn(lang, it.day) : "";
      await reply({ text: await t("none_free", { when: lang === "en" ? (day ? ` on ${day}` : " in the next two weeks") : day }), title: `No free time for ${who}${svc ? ` (${svc.data.name.toLowerCase()})` : ""}${it.day ? ` on ${formatDate(it.day, { weekday: true, noYear: true })}` : ""}`, detail: text, routine: false });
      return "none_free";
    }
    const firstSlot = offered[0]!;
    const doctor = doctorName(firstSlot.provider_id);
    const day = dayIn(lang, firstSlot.start.slice(0, 10));
    let out: string;
    if (missed && it.day && offered.length >= 2) {
      const prov = res.providers.find((p) => p.id === firstSlot.provider_id);
      const closed = !(clinic.hours[weekdayKey(it.day)] ?? []).length;
      const notIn = !closed && prov?.data.hours && !(prov.data.hours[weekdayKey(it.day)] ?? []).length;
      const vd = notIn ? visitingDays(prov?.data.hours) : null;
      const why =
        lang === "hi"
          ? closed
            ? `${dayIn("hi", it.day)} को क्लिनिक बंद रहता है।`
            : notIn
              ? `${doctor} ${dayIn("hi", it.day)} को नहीं आते।`
              : `${dayIn("hi", it.day)} को कोई समय खाली नहीं है।`
          : closed
            ? `the clinic is closed on ${dayName(it.day)}s.`
            : notIn
              ? `${doctor} isn't in on ${dayName(it.day)}s${vd?.label ? `, only on ${vd.label}` : ""}.`
              : `${dayName(it.day)} is fully booked.`;
      out = await t("offer_other", { why: lang === "en" ? why[0]!.toUpperCase() + why.slice(1) : why, doctor, day, t1: formatTime(firstSlot.start), t2: formatTime(offered[1]!.start) });
    } else {
      out = offered.length >= 2 ? await t("offer", { doctor, day, t1: formatTime(firstSlot.start), t2: formatTime(offered[1]!.start) }) : await t("offer_one", { doctor, day, t1: formatTime(firstSlot.start) });
    }
    const verb = o.purpose === "move" ? "Move" : "Book";
    await reply({
      text: out,
      action: { type: "offer", offer: offered, purpose: o.purpose, appointment_id: o.appointment?.id ?? null, treatment_id: svc?.id ?? o.appointment?.data.treatment_id ?? null },
      routine: true,
      title: `${verb} ${who}${svc ? ` (${svc.data.name.toLowerCase()})` : ""}: offer ${offered.map((x) => when(x.start)).join(" or ")}`,
      detail: text,
      ...(o.appointment ? { entity: "appointment", entity_id: o.appointment.id } : {}),
    });
    return "offer";
  };

  const bookSlot = async (slot: Slot): Promise<string> => {
    const moving = state.purpose === "move" && state.appointment_id ? state.appointment_id : null;
    const svc = state.treatment_id ? await getRec<Treatment>(env.DB, state.treatment_id, "treatment") : null;
    const free = (await slotsFor(env, { day: slot.start.slice(0, 10), duration: minutesBetween(slot.start, slot.end), provider_id: slot.provider_id, exclude: moving, limit: 300, chairs: serviceAsk(svc).chairs })).some((x) => x.start === slot.start);
    if (!free) {
      const appt = moving ? await getRec<Appt>(env.DB, moving, "appointment") : null;
      return offer({ purpose: moving ? "move" : "book", appointment: appt, svc });
    }
    await reply({
      text: await t("booked", { doctor: doctorName(slot.provider_id), day: dayIn(lang, slot.start.slice(0, 10)), time: formatTime(slot.start) }),
      action: moving ? { type: "move", appointment_id: moving, slot } : { type: "book", slot, treatment_id: state.treatment_id ?? null, language: lang },
      routine: true,
      title: `${moving ? "Move" : "Book"} ${who}${svc ? ` (${svc.data.name.toLowerCase()})` : ""} on ${when(slot.start)}`,
      detail: text,
      ...(moving ? { entity: "appointment", entity_id: moving } : {}),
    });
    return moving ? "move" : "book";
  };

  switch (it.intent) {
    case "choose":
    case "confirm": {
      const offered = freshOffer(state);
      if (offered) {
        const slot = it.intent === "confirm" ? (offered.length === 1 ? offered[0] : null) : it.choice ? offered[it.choice - 1] : it.at ? offered.find((x) => x.start.slice(11, 16) === it.at) : offered.length === 1 ? offered[0] : null;
        if (slot) return bookSlot(slot);
        if (it.intent === "choose") return handover(`${who} replied to the times offered`);
      }
      if (it.intent === "confirm" && next) {
        await reply({ text: await t("thanks", { day: dayIn(lang, next.data.start.slice(0, 10)), time: formatTime(next.data.start) }), action: { type: "confirm", appointment_id: next.id }, routine: true, title: `${who} confirmed ${when(next.data.start)}`, detail: text, entity: "appointment", entity_id: next.id });
        return "confirm";
      }
      return handover();
    }
    case "cancel": {
      if (!next) return handover();
      await reply({ text: await t("cancelled", { day: dayIn(lang, next.data.start.slice(0, 10)), time: formatTime(next.data.start) }), action: { type: "cancel", appointment_id: next.id }, routine: true, title: `${who} wants to cancel ${when(next.data.start)}`, detail: text, entity: "appointment", entity_id: next.id });
      return "cancel";
    }
    case "move": {
      if (next) return offer({ purpose: "move", appointment: next });
      const { svc, topic } = serviceOf(it.service, res, s, steps, !!preg);
      return offer({ purpose: "book", svc, prefer: topic === "pregnancy" ? preg?.data.doctor_id : doctorFor(topic, res, s)?.id });
    }
    case "book": {
      // Procedures and deliveries start with a consultation; money questions go to a person.
      const { svc, topic } = serviceOf(it.service, res, s, steps, !!preg);
      if (!svc) return handover(`${who} wants an appointment`);
      return offer({ purpose: "book", svc, prefer: topic === "pregnancy" ? (preg?.data.doctor_id ?? doctorFor("pregnancy", res, s)?.id) : topic === "scan" ? null : doctorFor(topic, res, s)?.id });
    }
    case "info": {
      await reply({ text: await say(env, P, "info", "en", { ...baseVars, hours: hoursText(clinic.hours) }), title: `${who} asked about timings or the address`, detail: text, routine: true });
      return "info";
    }
    case "price":
      return handover(`${who} asked about a price`);
    case "thanks":
      return "noted";
    default:
      return handover();
  }
}
