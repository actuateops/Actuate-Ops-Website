// What happens when a message arrives on WhatsApp (or in the simulator).
// AI (or the rules, when AI is off) only reads the message; plain software
// decides what can be offered, and the workflow's mode decides whether the
// reply waits for a person. Replies that change something (a booking, an
// RSVP) carry an action, which runs only when the reply is sent.

import type { Rec } from "../shared/schema.ts";
import { addDays, formatDate, formatTime, minutesOf, type Weekday } from "../shared/dates.ts";
import { phone as phoneText } from "../shared/format.ts";
import { pickOffer, type Hours, type Slot } from "../shared/slots.ts";
import { dayIn } from "../shared/templates.ts";
import { createRec, getRec, listRecs, mustGet, updateRec } from "./db.ts";
import { nowOf, product, todayOf } from "./context.ts";
import type { Env } from "./env.ts";
import { HttpError } from "./http.ts";
import { dentalTask, enquiryTask, rsvpTask, runTask } from "./ai.ts";
import { addMessage, conversationFor, fetchMedia, getConversation, linkConversation, respond, say, setState, type Conv, type Inbound, type Reply } from "./messaging.ts";
import { book, clinicSettings, moveAppointment, nextAppointment, patientByPhone, resources, setApptStatus, slotsAhead, slotsFor, type Appt, type Patient, type Treatment } from "./dental.ts";
import { clientByPhone, periodFor, readDocument } from "./ca.ts";
import { customerByPhone, eventWord, guestByPhone, openEnquiryByPhone, passLink, type Guest } from "./events.ts";
import { attachFile, saveFile, type FileRow } from "./files.ts";
import { brandOf, businessOf, firstName } from "./settings.ts";

export interface IncomingMessage extends Inbound {
  /** The simulator sends a file's bytes directly. */
  bytes?: ArrayBuffer;
}

const fileKinds = ["image", "document", "audio"];

/** Saves the message and runs the product's pipeline. */
export async function handleInbound(env: Env, m: IncomingMessage): Promise<{ conversation_id: string; outcome: string }> {
  if (m.waId && (await env.DB.prepare("SELECT 1 FROM messages WHERE wa_id = ?").bind(m.waId).first())) {
    const conv = await conversationFor(env.DB, m.phone, m.name);
    return { conversation_id: conv.id, outcome: "duplicate" };
  }
  const conv = await conversationFor(env.DB, m.phone, m.name);
  let file: FileRow | null = null;
  if (fileKinds.includes(m.kind)) {
    const media = m.bytes ? { bytes: m.bytes, type: m.mime ?? "application/octet-stream" } : m.mediaId ? await fetchMedia(env, m.mediaId) : null;
    if (media) {
      try {
        file = await saveFile(env, { name: m.filename || `${m.kind === "image" ? "photo" : m.kind === "audio" ? "voice-note" : "document"}-${Date.now()}`, type: media.type, bytes: media.bytes, entity: "conversation", entity_id: conv.id });
      } catch (err) {
        console.error("couldn't keep a WhatsApp file", err instanceof Error ? err.message : err);
      }
    }
  }
  await addMessage(env.DB, conv.id, { direction: "in", body: m.text, kind: m.kind === "other" ? "text" : m.kind, status: "received", file_id: file?.id ?? null, wa_id: m.waId ?? null });
  const fresh = await getConversation(env.DB, conv.id);
  const p = product(env).id;
  const outcome = p === "dental" ? await dentalInbound(env, fresh, m, file) : p === "ca" ? await caInbound(env, fresh, m, file) : await eventsInbound(env, fresh, m);
  return { conversation_id: conv.id, outcome };
}

/** Runs what an approved (or automatic) reply does. */
export async function runAction(env: Env, convId: string, action: Record<string, unknown>, by: string | null): Promise<void> {
  const conv = await getConversation(env.DB, convId);
  const type = String(action.type ?? "");
  const slot = action.slot as Slot | undefined;
  switch (type) {
    case "offer":
      await setState(env.DB, conv.id, { offer: action.offer, purpose: action.purpose, appointment_id: action.appointment_id ?? null, treatment_id: action.treatment_id ?? null, at: new Date().toISOString() });
      return;
    case "book": {
      if (!slot) throw new HttpError(400, "The booking has no time.");
      let patient = await patientByPhone(env, conv.phone);
      if (!patient) {
        patient = await createRec<Patient>(env.DB, "patient", { name: conv.name || `WhatsApp ${phoneText(conv.phone)}`, phone: conv.phone, whatsapp: true, language: typeof action.language === "string" ? action.language : "en", status: "active" }, { user: by });
      }
      await linkConversation(env.DB, conv.id, "patient", patient.id, patient.data.name);
      await book(env, { patient_id: patient.id, provider_id: slot.provider_id, chair_id: slot.chair_id, treatment_id: typeof action.treatment_id === "string" ? action.treatment_id : null, start: slot.start, end: slot.end, source: "whatsapp" }, by);
      await setState(env.DB, conv.id, null);
      return;
    }
    case "move":
      if (!slot) throw new HttpError(400, "The move has no time.");
      await moveAppointment(env, String(action.appointment_id), { start: slot.start, end: slot.end, provider_id: slot.provider_id, chair_id: slot.chair_id }, by);
      await setState(env.DB, conv.id, null);
      return;
    case "cancel":
      await setApptStatus(env, String(action.appointment_id), "cancelled", by);
      return;
    case "confirm":
      await setApptStatus(env, String(action.appointment_id), "confirmed", by);
      return;
    case "rsvp": {
      const g = await mustGet<Guest>(env.DB, String(action.guest_id), "guest");
      const patch: Record<string, unknown> = { status: action.answer };
      if (typeof action.pax === "number" && action.pax > 0) patch.pax = Math.min(50, action.pax);
      await updateRec(env.DB, "guest", g.id, patch, { user: by });
      return;
    }
    default:
      return;
  }
}

const minutesBetween = (a: string, b: string) => minutesOf(b.slice(11, 16)) - minutesOf(a.slice(11, 16));

// ---------- Dental OS ----------

interface DentalState {
  offer?: Slot[];
  purpose?: "book" | "move";
  appointment_id?: string | null;
  treatment_id?: string | null;
  at?: string;
}

function freshOffer(s: DentalState): Slot[] | null {
  if (!s.offer?.length || !s.at) return null;
  return Date.now() - Date.parse(s.at) < 24 * 3_600_000 ? s.offer : null;
}

const TREATMENT_WORDS: Record<string, RegExp> = {
  cleaning: /clean|scal|polish/i,
  "root canal": /root canal|\brct\b/i,
  filling: /filling|restoration/i,
  extraction: /extraction|wisdom/i,
  orthodontics: /brace|ortho|aligner/i,
  implant: /implant/i,
  whitening: /whiten|bleach/i,
  crown: /crown/i,
  denture: /denture/i,
  consultation: /consult/i,
  paediatric: /child|paediatric|pediatric|fluoride/i,
};

function matchTreatment(list: Rec<Treatment>[], word: string | null): Rec<Treatment> | null {
  const re = word ? TREATMENT_WORDS[word] : null;
  const hit = re ? list.find((t) => re.test(t.data.name) || re.test(t.data.category ?? "")) : null;
  return hit ?? list.find((t) => /consult/i.test(t.data.name)) ?? list[0] ?? null;
}

/** "Monday to Friday, 10 am to 2 pm and 5 pm to 9 pm; Sunday closed". */
export function hoursText(hours: Hours): string {
  const NAMES: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
  const order: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const text = (d: Weekday) => (hours[d] ?? []).map(([a, b]) => `${formatTime(a)} to ${formatTime(b)}`).join(" and ");
  const groups: { from: Weekday; to: Weekday; text: string }[] = [];
  for (const d of order) {
    const t = text(d);
    const last = groups[groups.length - 1];
    if (last && last.text === t) last.to = d;
    else groups.push({ from: d, to: d, text: t });
  }
  return groups.map((g) => `${g.from === g.to ? NAMES[g.from] : `${NAMES[g.from]} to ${NAMES[g.to]}`}${g.text ? `, ${g.text}` : " closed"}`).join("; ");
}

async function dentalInbound(env: Env, conv: Conv, m: IncomingMessage, file: FileRow | null): Promise<string> {
  const today = todayOf(env);
  const text = m.text.trim();
  const [brand, business, res, clinic] = await Promise.all([brandOf(env), businessOf(env), resources(env), clinicSettings(env)]);
  const patient = await patientByPhone(env, conv.phone);
  if (patient && conv.entity_id !== patient.id) await linkConversation(env.DB, conv.id, "patient", patient.id, patient.data.name);
  const who = patient?.data.name || conv.name || phoneText(conv.phone);
  const link = patient ? { entity: "patient", entity_id: patient.id } : {};
  const reply = (r: Reply) => respond(env, conv, "replies", { ...link, ...r }, (a) => runAction(env, conv.id, a, null));

  if (!text) {
    // A photo or voice note on its own: a person looks at it.
    const what = m.kind === "audio" ? "a voice note" : m.kind === "image" ? "a photo" : "a file";
    await reply({ text: await say(env, "dental", "handover", "en", { name: firstName(who), clinic: brand.name }), title: `${who} sent ${what}`, detail: file ? `${file.name} is in the WhatsApp inbox.` : "Open the WhatsApp inbox to see it.", routine: false });
    return "handover";
  }

  const { out: it } = await runTask(env, dentalTask, { text, today });
  const lang = it.language || "en";
  const name = firstName(patient?.data.name || conv.name);
  const base = { name, clinic: brand.name, address: business.address, phone: phoneText(business.phone) };
  const t = (key: string, vars: Record<string, string | number | null | undefined> = {}) => say(env, "dental", key, lang, { ...base, ...vars });
  const dentistName = (id: string | null | undefined) => res.providers.find((p) => p.id === id)?.data.name ?? res.providers[0]?.data.name ?? brand.name;
  const state = conv.stateObj as DentalState;
  const next = patient ? await nextAppointment(env, patient.id) : null;
  const when = (start: string) => `${formatDate(start.slice(0, 10), { weekday: true, noYear: true })} at ${formatTime(start)}`;

  const handover = async (title = `${who} wrote`) => {
    await reply({ text: await t("handover"), title, detail: text, routine: false });
    return "handover";
  };

  const offer = async (o: { purpose: "book" | "move"; appointment?: Rec<Appt> | null; treatment?: Rec<Treatment> | null }): Promise<string> => {
    const duration = o.appointment ? Math.max(15, minutesBetween(o.appointment.data.start, o.appointment.data.end)) : (o.treatment?.data.duration ?? 30);
    const exclude = o.appointment?.id ?? null;
    const from = nowOf(env).hour >= 19 ? addDays(today, 1) : today;
    const ask = { duration, after: it.after, window: it.window, exclude };
    let slots: Slot[] = [];
    // The same dentist first for a move; anyone otherwise.
    for (const p of o.appointment ? [o.appointment.data.provider_id, null] : [null]) {
      slots = it.day ? await slotsFor(env, { ...ask, day: it.day, provider_id: p }) : await slotsAhead(env, { ...ask, day: from, provider_id: p });
      if (slots.length) break;
    }
    const exact = it.at ? slots.find((s) => s.start.slice(11, 16) === it.at) : undefined;
    const pid = slots[0]?.provider_id;
    const offered = exact ? [exact] : pickOffer(slots.filter((s) => s.provider_id === pid), 2);
    if (!offered.length) {
      const day = it.day ? dayIn(lang, it.day) : "";
      await reply({ text: await t("none_free", { when: lang === "en" ? (day ? ` on ${day}` : "") : day }), title: `No free time for ${who}${it.day ? ` on ${formatDate(it.day, { weekday: true, noYear: true })}` : ""}`, detail: text, routine: false });
      return "none_free";
    }
    const first = offered[0]!;
    const day = dayIn(lang, first.start.slice(0, 10));
    const dentist = dentistName(first.provider_id);
    const out = offered.length >= 2 ? await t("offer", { dentist, day, t1: formatTime(first.start), t2: formatTime(offered[1]!.start) }) : await t("offer_one", { dentist, day, t1: formatTime(first.start) });
    const verb = o.purpose === "move" ? "Move" : "Book";
    await reply({
      text: out,
      action: { type: "offer", offer: offered, purpose: o.purpose, appointment_id: o.appointment?.id ?? null, treatment_id: o.treatment?.id ?? o.appointment?.data.treatment_id ?? null },
      routine: true,
      title: `${verb} ${who}: offer ${offered.map((s) => when(s.start)).join(" or ")}`,
      detail: text,
      ...(o.appointment ? { entity: "appointment", entity_id: o.appointment.id } : {}),
    });
    return "offer";
  };

  const bookSlot = async (slot: Slot): Promise<string> => {
    const moving = state.purpose === "move" && state.appointment_id ? state.appointment_id : null;
    const free = (await slotsFor(env, { day: slot.start.slice(0, 10), duration: minutesBetween(slot.start, slot.end), provider_id: slot.provider_id, exclude: moving, limit: 200 })).some((s) => s.start === slot.start);
    if (!free) {
      const appt = moving ? await getRec<Appt>(env.DB, moving, "appointment") : null;
      const treatment = state.treatment_id ? await getRec<Treatment>(env.DB, state.treatment_id, "treatment") : null;
      return offer({ purpose: moving ? "move" : "book", appointment: appt, treatment });
    }
    await reply({
      text: await t("booked", { dentist: dentistName(slot.provider_id), day: dayIn(lang, slot.start.slice(0, 10)), time: formatTime(slot.start) }),
      action: moving ? { type: "move", appointment_id: moving, slot } : { type: "book", slot, treatment_id: state.treatment_id ?? null, language: lang },
      routine: true,
      title: `${moving ? "Move" : "Book"} ${who} on ${when(slot.start)}`,
      detail: text,
      ...(moving ? { entity: "appointment", entity_id: moving } : {}),
    });
    return moving ? "move" : "book";
  };

  switch (it.intent) {
    case "clinical": {
      const last = patient ? (await listRecs<Appt>(env.DB, "appointment", { parent: patient.id, sort: "-start", limit: 1 })).items[0] : undefined;
      await reply({ text: await t("clinical", { dentist: dentistName(last?.data.provider_id) }), title: `${it.urgent ? "Urgent: " : ""}${who} has a clinical problem`, detail: text, urgent: it.urgent, routine: false });
      return "clinical";
    }
    case "choose":
    case "confirm": {
      const offered = freshOffer(state);
      if (offered) {
        const slot = it.intent === "confirm" ? (offered.length === 1 ? offered[0] : null) : it.choice ? offered[it.choice - 1] : it.at ? offered.find((s) => s.start.slice(11, 16) === it.at) : offered.length === 1 ? offered[0] : null;
        if (slot) return bookSlot(slot);
        if (it.intent === "choose") return handover(`${who} replied to the times offered`);
      }
      if (it.intent === "confirm" && next) {
        await reply({
          text: await t("thanks", { day: dayIn(lang, next.data.start.slice(0, 10)), time: formatTime(next.data.start) }),
          action: { type: "confirm", appointment_id: next.id },
          routine: true,
          title: `${who} confirmed ${when(next.data.start)}`,
          detail: text,
          entity: "appointment",
          entity_id: next.id,
        });
        return "confirm";
      }
      return handover();
    }
    case "cancel": {
      if (!next) return handover();
      await reply({
        text: await t("cancelled", { day: dayIn(lang, next.data.start.slice(0, 10)), time: formatTime(next.data.start) }),
        action: { type: "cancel", appointment_id: next.id },
        routine: true,
        title: `${who} wants to cancel ${when(next.data.start)}`,
        detail: text,
        entity: "appointment",
        entity_id: next.id,
      });
      return "cancel";
    }
    case "move":
      return next ? offer({ purpose: "move", appointment: next }) : offer({ purpose: "book", treatment: matchTreatment(res.treatments, it.treatment) });
    case "book":
      return offer({ purpose: "book", treatment: matchTreatment(res.treatments, it.treatment) });
    case "question": {
      const low = text.toLowerCase();
      const asksMoney = /price|cost|how much|fee|charge|kitna|insurance|emi|discount/.test(low);
      if (!asksMoney && /timing|time|open|close|hours|sunday|holiday|address|where|location|map|parking|reach/.test(low)) {
        await reply({ text: await say(env, "dental", "info", "en", { ...base, hours: hoursText(clinic.hours) }), title: `${who} asked about timings or the address`, detail: text, routine: true });
        return "info";
      }
      return handover(`${who} has a question`);
    }
    case "thanks":
      return "noted";
    default:
      return handover();
  }
}

// ---------- CA OS ----------

async function caInbound(env: Env, conv: Conv, m: IncomingMessage, file: FileRow | null): Promise<string> {
  const brand = await brandOf(env);
  const client = await clientByPhone(env, conv.phone);
  if (client && conv.entity_id !== client.id) await linkConversation(env.DB, conv.id, "client", client.id, client.data.name);
  const who = client?.data.name || conv.name || phoneText(conv.phone);
  const name = firstName(client?.data.contact || conv.name || client?.data.name);
  const lang = client?.data.language || "en";
  const link = client ? { entity: "client", entity_id: client.id } : {};
  const reply = (r: Reply) => respond(env, conv, "documents", { ...link, ...r }, (a) => runAction(env, conv.id, a, null));

  if (file && m.kind !== "audio") {
    if (!client) {
      await reply({ text: await say(env, "ca", "handover", lang, { name, firm: brand.name }), title: `A file from ${who}, who isn't a client`, detail: `${file.name}. Add them as a client (or link the number to one), then move the file to their documents.`, routine: false });
      return "unknown_sender";
    }
    const period = periodFor(todayOf(env));
    const doc = await createRec(env.DB, "doc", { client_id: client.id, client_name: client.data.name, period, filename: file.name, file_id: file.id, source: "whatsapp", status: "new", note: m.text.slice(0, 200) }, { user: null });
    await attachFile(env, file.id, "doc", doc.id);
    await readDocument(env, doc.id, null);
    // One thank-you per batch: a draft still waiting is updated instead.
    const since = new Date(Date.now() - 30 * 60_000).toISOString();
    const count = (await env.DB.prepare("SELECT COUNT(*) AS n FROM messages WHERE conversation_id = ? AND direction = 'in' AND file_id IS NOT NULL AND created_at >= ?").bind(conv.id, since).first<{ n: number }>())?.n ?? 1;
    const vars = { name, firm: brand.name, count, period: formatMonthShort(period) };
    const text = await say(env, "ca", "received", lang, vars);
    const pending = await env.DB.prepare("SELECT id FROM messages WHERE conversation_id = ? AND status = 'draft' AND json_extract(meta, '$.kind') = 'received' AND created_at >= ? ORDER BY created_at DESC LIMIT 1").bind(conv.id, since).first<{ id: string }>();
    if (pending) {
      await env.DB.prepare("UPDATE messages SET body = ? WHERE id = ?").bind(text, pending.id).run();
      await env.DB.prepare("UPDATE queue SET title = ? WHERE status = 'open' AND json_extract(payload, '$.message_id') = ?").bind(`${count} files from ${who} for ${formatMonthShort(period)}`, pending.id).run();
      return "document";
    }
    const recentlyThanked = await env.DB.prepare("SELECT 1 FROM messages WHERE conversation_id = ? AND direction = 'out' AND status = 'sent' AND json_extract(meta, '$.kind') = 'received' AND created_at >= ?").bind(conv.id, since).first();
    if (recentlyThanked) return "document";
    await respondWithKind(env, conv, "documents", { ...link, text, title: `${count === 1 ? "A file" : `${count} files`} from ${who} for ${formatMonthShort(period)}`, detail: "Read and checked: see Documents.", routine: true, entity: "doc", entity_id: doc.id }, "received");
    return "document";
  }
  await reply({ text: await say(env, "ca", "handover", lang, { name, firm: brand.name }), title: `${who} wrote`, detail: m.text || (m.kind === "audio" ? "A voice note: listen in the WhatsApp inbox." : ""), routine: false });
  return "handover";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const formatMonthShort = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

/** Like respond(), and marks the draft with a kind so it can be found again. */
async function respondWithKind(env: Env, conv: Conv, workflow: string, r: Reply, kind: string): Promise<void> {
  await respond(env, conv, workflow, r, (a) => runAction(env, conv.id, a, null));
  await env.DB.prepare("UPDATE messages SET meta = json_set(COALESCE(meta, '{}'), '$.kind', ?) WHERE id = (SELECT id FROM messages WHERE conversation_id = ? AND direction = 'out' ORDER BY created_at DESC LIMIT 1)").bind(kind, conv.id).run();
}

// ---------- Event OS ----------

async function eventsInbound(env: Env, conv: Conv, m: IncomingMessage): Promise<string> {
  const today = todayOf(env);
  const brand = await brandOf(env);
  const text = m.text.trim();
  const g = await guestByPhone(env, conv.phone);
  if (g) {
    const { guest, event } = g;
    if (conv.entity_id !== guest.id) await linkConversation(env.DB, conv.id, "guest", guest.id, guest.data.name);
    const name = firstName(guest.data.name);
    const reply = (r: Reply) => respond(env, conv, "rsvp", { entity: "guest", entity_id: guest.id, ...r }, (a) => runAction(env, conv.id, a, null));
    if (!text) {
      await reply({ text: await say(env, "events", "handover", "en", { name, company: brand.name }), title: `${guest.data.name} (${event.data.name}) sent a file`, routine: false });
      return "handover";
    }
    const { out: a } = await runTask(env, rsvpTask, { text });
    if (a.answer === "unclear") {
      await reply({ text: await say(env, "events", "handover", "en", { name, company: brand.name }), title: `${guest.data.name} replied about ${event.data.name}`, detail: text, routine: false });
      return "handover";
    }
    const pax = a.pax ?? guest.data.pax ?? 1;
    const key = a.answer === "yes" ? "rsvp_yes" : a.answer === "no" ? "rsvp_no" : "rsvp_maybe";
    const out = await say(env, "events", key, "en", { name, event: event.data.name, pax: `${pax} ${pax === 1 ? "person" : "people"}`, link: (await passLink(env, guest.id)) ?? "" });
    const label = a.answer === "yes" ? `coming (${pax})` : a.answer === "no" ? "not coming" : "a maybe";
    await reply({ text: out, action: { type: "rsvp", guest_id: guest.id, answer: a.answer, pax: a.pax }, routine: true, title: `${guest.data.name} is ${label} for ${event.data.name}`, detail: text });
    return "rsvp";
  }

  const open = await openEnquiryByPhone(env, conv.phone);
  const customer = open ? null : await customerByPhone(env, conv.phone);
  if (open || customer) {
    const who = open?.data.name ?? customer!.data.name;
    if (!conv.entity_id) await linkConversation(env.DB, conv.id, open ? "enquiry" : "customer", (open ?? customer)!.id, who);
    await respond(env, conv, "enquiries", { text: await say(env, "events", "handover", "en", { name: firstName(who), company: brand.name }), title: `${who} wrote`, detail: text || "Sent a file.", routine: false, entity: open ? "enquiry" : "customer", entity_id: (open ?? customer)!.id }, (a) => runAction(env, conv.id, a, null));
    return "handover";
  }

  if (!text) return "noted";
  const { out: f } = await runTask(env, enquiryTask, { text, today });
  // The WhatsApp profile name when it's the fuller version of the name they gave.
  const name = conv.name && (!f.name || conv.name.toLowerCase().startsWith(f.name.toLowerCase())) ? conv.name : f.name || conv.name || `WhatsApp ${phoneText(conv.phone)}`;
  const enq = await createRec(
    env.DB,
    "enquiry",
    { name, phone: conv.phone, event_type: f.event_type ?? "", date: f.date && f.date >= today ? f.date : "", city: f.city ?? "", guests: f.guests, budget: f.budget, source: "whatsapp", message: text.slice(0, 8000), follow_up: today, status: "new" },
    { user: null },
  );
  await linkConversation(env.DB, conv.id, "enquiry", enq.id, name);
  const known = [f.event_type ? eventWord(f.event_type) : "", f.date ? `on ${formatDate(f.date, { noYear: f.date.slice(0, 4) === today.slice(0, 4) })}` : "", f.city ? `in ${f.city}` : "", f.guests ? `for about ${f.guests} guests` : ""].filter(Boolean);
  const vars = { name: firstName(name), company: brand.name, event: eventWord(f.event_type), date: f.date ? formatDate(f.date) : "", details: known.length >= 2 ? `We've noted your ${known.join(" ")}. ` : "" };
  const out = await say(env, "events", f.event_type && f.date ? "enquiry_known" : "enquiry_ack", "en", vars);
  await respond(env, conv, "enquiries", { text: out, routine: true, title: `New enquiry from ${name}`, detail: known.length ? `${known.join(", ")}. "${text.slice(0, 200)}"` : text.slice(0, 300), entity: "enquiry", entity_id: enq.id }, (a) => runAction(env, conv.id, a, null));
  return "enquiry";
}

/** The demo's simulator: a message as if sent by a patient, client or guest. */
export async function simulate(env: Env, b: { phone: string; name?: string; text?: string; file?: { name: string; type: string; base64: string } }): Promise<{ conversation_id: string; outcome: string }> {
  const bytes = b.file ? Uint8Array.from(atob(b.file.base64), (ch) => ch.charCodeAt(0)).buffer : undefined;
  const kind = b.file ? (b.file.type.startsWith("image/") ? "image" : b.file.type.startsWith("audio/") ? "audio" : "document") : "text";
  return handleInbound(env, { phone: b.phone, name: b.name ?? "", kind, text: (b.text ?? "").slice(0, 4000), bytes, mime: b.file?.type, filename: b.file?.name });
}

