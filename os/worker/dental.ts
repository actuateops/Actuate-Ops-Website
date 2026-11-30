// Dental OS's own API and WhatsApp pipeline, on top of the clinic core
// (worker/clinic.ts has the calendar, slots, bookings, prescriptions and
// reminders). Here: a patient's whole record (with the dental chart, plans,
// notes and lab work), the front desk's day, billing a treatment plan,
// reports, stock movements, and what patients write on WhatsApp. Booking
// rules are plain software (shared/slots.ts); AI only reads the messages.

import { Hono } from "hono";
import type { Rec } from "../shared/schema.ts";
import { addDays, formatDate, formatTime, minutesOf } from "../shared/dates.ts";
import { phone as phoneText } from "../shared/format.ts";
import { pickOffer, type Slot } from "../shared/slots.ts";
import { dayIn } from "../shared/templates.ts";
import { createRec, getRec, listAll, listRecs, mustGet, updateRec } from "./db.ts";
import { need, nowOf, product, todayOf, type AppEnv } from "./context.ts";
import type { Env } from "./env.ts";
import { bad, body } from "./http.ts";
import type { Hooks } from "./hooks.ts";
import { brandOf, businessOf, firstName } from "./settings.ts";
import { linkConversation, respond, say, type Conv, type Reply } from "./messaging.ts";
import { dentalTask, runTask } from "./ai.ts";
import { runAction } from "./assistant.ts";
import type { FileRow } from "./files.ts";
import type { IncomingMessage } from "./products.ts";
import { clinicSettings, dayAppointments, hoursText, nextAppointment, patientBasics, patientByPhone, resources, slotsAhead, slotsFor, type Appt, type Patient, type Provider, type Treatment } from "./clinic.ts";

export { clinicSettings, DEFAULT_CLINIC, resources, type Appt, type ClinicSettings, type Patient, type Provider, type Treatment } from "./clinic.ts";

export const dental = new Hono<AppEnv>();

/** Everything about one patient, for their page: the clinic core's record, with the dental chart, plans, notes and lab work. */
dental.get("/patients/:id", async (c) => {
  need(c, "patients");
  const id = c.req.param("id");
  const [b, chart, plans, visits, labs] = await Promise.all([
    patientBasics(c.env, id),
    listAll(c.env.DB, "chart", { parent: id, sort: "-day" }),
    listAll(c.env.DB, "plan", { parent: id }),
    listAll(c.env.DB, "visit", { parent: id, sort: "-day" }),
    listAll(c.env.DB, "lab_order", { parent: id }),
  ]);
  return c.json({ patient: b.patient, appointments: b.appointments, chart, plans, visits, prescriptions: b.prescriptions, consents: b.consents, labs, invoices: b.invoices, files: b.files, conversation: b.conversation, due: b.due });
});

/** The front desk's day. */
dental.get("/today", async (c) => {
  need(c, "dashboard");
  const today = todayOf(c.env);
  const [appts, res, payments, labs, stock, queue, newPatients] = await Promise.all([
    dayAppointments(c.env, today),
    resources(c.env),
    listAll<{ amount: number; mode: string }>(c.env.DB, "payment", { from: today, to: today }),
    listAll<{ due_on: string; patient_name: string; work: string; lab: string }>(c.env.DB, "lab_order", { status: ["sent"], to: addDays(today, 2) }),
    listAll<{ name: string; qty: number; reorder_at: number; unit: string }>(c.env.DB, "stock_item"),
    c.env.DB.prepare("SELECT COUNT(*) AS n, SUM(urgent) AS urgent FROM queue WHERE status = 'open'").first<{ n: number; urgent: number | null }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM records WHERE entity = 'patient' AND deleted_at IS NULL AND created_at >= ?").bind(`${addDays(today, -30)}T00:00`).first<{ n: number }>(),
  ]);
  const live = appts.filter((a) => a.data.status !== "cancelled");
  // Medical alerts for today's patients, shown in red on the list.
  const ids = [...new Set(live.map((a) => a.data.patient_id))];
  const alerts: Record<string, string> = {};
  for (const p of ids.length ? await listAll<Patient>(c.env.DB, "patient", { ids }) : []) if (p.data.alert) alerts[p.id] = p.data.alert;
  return c.json({
    today,
    appointments: live,
    alerts,
    providers: res.providers,
    counts: {
      total: live.length,
      waiting: live.filter((a) => a.data.status === "arrived").length,
      inChair: live.filter((a) => a.data.status === "in_chair").length,
      done: live.filter((a) => a.data.status === "done").length,
      noShow: live.filter((a) => a.data.status === "no_show").length,
      unconfirmed: live.filter((a) => a.data.status === "booked").length,
    },
    collected: payments.reduce((s, p) => s + p.data.amount, 0),
    byMode: Object.entries(payments.reduce<Record<string, number>>((m, p) => ((m[p.data.mode] = (m[p.data.mode] ?? 0) + p.data.amount), m), {})),
    labsDue: labs,
    lowStock: stock.filter((s) => (s.data.qty ?? 0) <= (s.data.reorder_at ?? 0)),
    queue: { open: queue?.n ?? 0, urgent: queue?.urgent ?? 0 },
    newPatients: newPatients?.n ?? 0,
  });
});


/** Turns a plan's done (or chosen) items into a draft invoice. */
dental.post("/plans/:id/invoice", async (c) => {
  const u = need(c, "billing", "edit");
  const { items: chosen } = await body<{ items?: string[] }>(c.req.raw, 4000);
  const plan = await mustGet<{ patient_id: string; title: string; items: { id: string; desc: string; tooth: string; price: number; status: string; treatment_id: string; invoice_id?: string }[]; discount: number }>(c.env.DB, c.req.param("id"), "plan");
  const patient = await mustGet<Patient>(c.env.DB, plan.data.patient_id, "patient");
  // A row is billed while its bill exists and isn't cancelled.
  const billed = new Set<string>();
  for (const id of new Set(plan.data.items.map((i) => i.invoice_id).filter((x): x is string => !!x))) {
    const inv = await getRec<{ status: string }>(c.env.DB, id, "invoice");
    if (inv && inv.data.status !== "cancelled") billed.add(id);
  }
  const open = plan.data.items.filter((i) => !i.invoice_id || !billed.has(i.invoice_id));
  const rows = open.filter((i) => (chosen?.length ? chosen.includes(i.id) : i.status === "done"));
  if (!rows.length) throw bad(open.length < plan.data.items.length ? "The done treatments are already billed. Mark more as done, or choose some." : "Mark the treatments that were done first, or choose some.");
  const treatments = await listAll<Treatment>(c.env.DB, "treatment");
  const inv = await createRec(
    c.env.DB,
    "invoice",
    {
      party_entity: "patient",
      party_id: patient.id,
      party_name: patient.data.name,
      party_phone: patient.data.phone,
      link_id: plan.id,
      date: todayOf(c.env),
      items: rows.map((r) => ({ desc: `${r.desc}${r.tooth ? ` (tooth ${r.tooth})` : ""}`, qty: 1, rate: r.price, tax: treatments.find((t) => t.id === r.treatment_id)?.data.tax ?? 0, hsn: "9993" })),
      discount: chosen?.length || rows.length === plan.data.items.length ? plan.data.discount ?? 0 : 0,
      status: "draft",
    },
    { user: u.id, today: todayOf(c.env) },
  );
  const ids = new Set(rows.map((r) => r.id));
  await updateRec(c.env.DB, "plan", plan.id, { items: plan.data.items.map((i) => (ids.has(i.id) ? { ...i, invoice_id: inv.id } : i)) }, { user: u.id, quiet: true });
  return c.json(inv, 201);
});


dental.get("/reports", async (c) => {
  need(c, "reports");
  const today = todayOf(c.env);
  const from = c.req.query("from") || addDays(today, -89);
  const to = c.req.query("to") || today;
  const [payments, appts, invoices, plans, providers, patients] = await Promise.all([
    listAll<{ amount: number; mode: string; date: string; invoice_id: string }>(c.env.DB, "payment", { from, to }),
    listAll<Appt>(c.env.DB, "appointment", { from, to }),
    listAll<{ items: { rate: number; qty: number }[]; paid: number; status: string; date: string; link_id: string }>(c.env.DB, "invoice", { from, to }),
    listAll<{ status: string }>(c.env.DB, "plan", { from, to }),
    listAll<Provider>(c.env.DB, "provider"),
    c.env.DB.prepare("SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM records WHERE entity = 'patient' AND deleted_at IS NULL AND created_at >= ? GROUP BY day").bind(`${from}T00:00`).all<{ day: string; n: number }>(),
  ]);
  const byDay: Record<string, number> = {};
  for (let d = from; d <= to; d = addDays(d, 1)) byDay[d] = 0;
  for (const p of payments) byDay[p.data.date] = (byDay[p.data.date] ?? 0) + p.data.amount;
  // Revenue by dentist: each paid appointment's treatment price, by who did it.
  const doneAppts = appts.filter((a) => a.data.status === "done");
  const treatments = await listAll<Treatment>(c.env.DB, "treatment");
  const priceOf = (id: string) => treatments.find((t) => t.id === id)?.data.price ?? 0;
  const byProvider = providers.map((p) => {
    const mine = doneAppts.filter((a) => a.data.provider_id === p.id);
    const value = mine.reduce((s, a) => s + priceOf(a.data.treatment_id), 0);
    return { id: p.id, name: p.data.name, kind: p.data.kind, visits: mine.length, value, payout: p.data.kind === "visiting" ? Math.round((value * (p.data.payout ?? 0)) / 100) : 0 };
  });
  const statusCount = (s: string) => appts.filter((a) => a.data.status === s).length;
  const invoiced = invoices.filter((i) => i.data.status !== "cancelled" && i.data.status !== "draft");
  const totalInvoiced = invoiced.reduce((s, i) => s + (i.amount ?? 0), 0);
  return c.json({
    from,
    to,
    collections: Object.entries(byDay).map(([day, amount]) => ({ day, amount })),
    collected: payments.reduce((s, p) => s + p.data.amount, 0),
    byMode: Object.entries(payments.reduce<Record<string, number>>((m, p) => ((m[p.data.mode] = (m[p.data.mode] ?? 0) + p.data.amount), m), {})).map(([mode, amount]) => ({ mode, amount })),
    invoiced: totalInvoiced,
    outstanding: invoiced.reduce((s, i) => s + Math.max(0, (i.amount ?? 0) - (i.data.paid ?? 0)), 0),
    appointments: { total: appts.length, done: statusCount("done"), noShow: statusCount("no_show"), cancelled: statusCount("cancelled") },
    noShowRate: appts.length ? statusCount("no_show") / Math.max(1, appts.filter((a) => a.data.status !== "cancelled").length) : 0,
    plans: { total: plans.length, accepted: plans.filter((p) => ["accepted", "in_progress", "done"].includes(p.data.status)).length },
    byProvider,
    newPatients: patients.results.reduce((s, r) => s + r.n, 0),
    topTreatments: Object.entries(doneAppts.reduce<Record<string, number>>((m, a) => ((m[a.data.treatment_name] = (m[a.data.treatment_name] ?? 0) + 1), m), {}))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, n]) => ({ name, n })),
  });
});


const str = (v: unknown) => (typeof v === "string" ? v : "");

export const dentalHooks: Record<string, Hooks> = {
  stock_move: {
    create: async (env, d, u) => {
      const item = await mustGet<{ qty: number; name: string }>(env.DB, str(d.item_id), "stock_item");
      const qty = Number(d.qty);
      if (!Number.isFinite(qty) || qty === 0) throw bad("Enter how many came in (+) or went out (−).", "qty");
      const left = (item.data.qty ?? 0) + qty;
      if (left < 0) throw bad(`Only ${item.data.qty} in stock.`, "qty");
      const m = await createRec(env.DB, "stock_move", { ...d, date: str(d.date) || todayOf(env) }, { user: u.id });
      await updateRec(env.DB, "stock_item", item.id, { qty: left }, { user: u.id, quiet: true });
      return m;
    },
  },
};

// ---------- WhatsApp: what patients write ----------

const minutesBetween = (a: string, b: string) => minutesOf(b.slice(11, 16)) - minutesOf(a.slice(11, 16));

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

export async function dentalInbound(env: Env, conv: Conv, m: IncomingMessage, file: FileRow | null): Promise<string> {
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
    await reply({ text: await say(env, product(env).id, "handover", "en", { name: firstName(who), clinic: brand.name }), title: `${who} sent ${what}`, detail: file ? `${file.name} is in the WhatsApp inbox.` : "Open the WhatsApp inbox to see it.", routine: false });
    return "handover";
  }

  const { out: it } = await runTask(env, dentalTask, { text, today });
  const lang = it.language || "en";
  const name = firstName(patient?.data.name || conv.name);
  const base = { name, clinic: brand.name, address: business.address, phone: phoneText(business.phone) };
  const t = (key: string, vars: Record<string, string | number | null | undefined> = {}) => say(env, product(env).id, key, lang, { ...base, ...vars });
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
        await reply({ text: await say(env, product(env).id, "info", "en", { ...base, hours: hoursText(clinic.hours) }), title: `${who} asked about timings or the address`, detail: text, routine: true });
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
