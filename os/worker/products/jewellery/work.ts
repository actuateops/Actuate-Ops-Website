// Jewellery OS's work: custom orders moving through their stages (with the
// design sent to the customer to approve on a signed link), repairs from
// job card to collection, craftsmen's job work (metal issued by weight and
// purity, the finished weight received) and the metal each craftsman holds,
// plus the rules for generic writes to these records.

import type { Me } from "../../../shared/api.ts";
import type { Rec } from "../../../shared/schema.ts";
import { addDays, daysBetween } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import { isValidPan } from "../../../shared/gst.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { REPAIR_STATUSES, SPECIALITIES } from "../../../shared/products/jewellery/entities.ts";
import { grams, isPurity, PURITY_KEYS, purityOf, stonesWeight, type PurityKey } from "../../../shared/products/jewellery/pricing.ts";
import { createRec, getRec, listAll, mustGet, updateRec } from "../../db.ts";
import { todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { bad, HttpError, nowIso } from "../../http.ts";
import { expiringToken, linkToken } from "../../guards.ts";
import { brandOf, firstName, originOf } from "../../settings.ts";
import { queueItem, say } from "../../messaging.ts";
import { sendBatch } from "../../queue.ts";
import type { Hooks } from "../../hooks.ts";
import { billingHooks } from "../../billing.ts";
import { advanceFor, currentRates, hoursSentence, lastRates, quoteOrder, ratesOfRow, settingsOf, stageIndex, STAGES, stoneLines, usersOf, userName, day, type Craftsman, type Cust, type Job, type JewellerySettings, type OldGold, type Order, type Piece, type Plan, type RateRow, type Repair } from "./core.ts";
import { billRepair, ratesUsed, schedule, valueExchange } from "./money.ts";
import { transitBlock } from "./erp/branches/stores.ts";

const linksOn = (env: Env) => !!env.LINK_SECRET && env.LINK_SECRET.length >= 16;

/** The customer's approval page for an order's design (lasting, or ending with their own page's link). */
export async function approvalLink(env: Env, orderId: string, days?: number): Promise<{ link: string; token: string } | null> {
  if (!linksOn(env)) return null;
  const token = days === undefined ? await linkToken(env, "approval", orderId) : (await expiringToken(env, "approval", orderId, days)).token;
  return { link: `${await originOf(env)}/p/approval/${token}`, token };
}

/** A message to a customer about their order or repair, as the "updates" workflow sends it (straight away, or for a person to approve). */
export async function tell(env: Env, customerId: string, key: string, vars: Record<string, string>, title: string, link: { entity: string; id: string }, after?: () => Promise<void>): Promise<number> {
  const c = await getRec<Cust>(env.DB, customerId, "customer");
  if (!c?.data.phone) return 0;
  const brand = await brandOf(env);
  const lang = c.data.language === "hi" ? "hi" : "en";
  const v = { name: firstName(c.data.name), studio: brand.name, ...vars };
  return sendBatch(env, "updates", title, [{ phone: c.data.phone, name: c.data.name, link, text: await say(env, "jewellery", key, lang, v), template: { key, lang, vars: v }, after }]);
}

// ---------- Orders: stages and the design ----------

/** Moves an order to a stage. The stages before it are marked done (today, if they weren't already). */
export async function moveStage(env: Env, orderId: string, stage: string, by: Me | null, o: { note?: string; force?: boolean; planned?: Record<string, string> } = {}): Promise<Rec<Order>> {
  const order = await mustGet<Order>(env.DB, orderId, "order");
  if (!STAGES.includes(stage)) throw bad("Choose a stage from the list.", "stage");
  if (["cancelled", "delivered"].includes(order.data.status)) throw new HttpError(409, `This order is ${order.data.status}.`);
  if (stage === "delivered") throw new HttpError(409, "Deliver the order from its page, with the final weight, so its bill is made.");
  if (stage === "approval") throw new HttpError(409, "Send the design to the customer to approve: that moves the order to their approval.");
  const to = stageIndex(stage);
  const past = to > stageIndex("approval");
  if (past && order.data.approval !== "approved" && !o.force) throw new HttpError(409, "The customer hasn't approved the design yet. Send it for approval, or record their approval on the order.");
  const today = todayOf(env);
  const dates: Record<string, { done?: string; planned?: string; by?: string; note?: string }> = { ...(order.data.stage_dates ?? {}) };
  STAGES.forEach((s, i) => {
    if (i < to) dates[s] = { ...dates[s], done: dates[s]?.done ?? today };
    else if (i >= to) dates[s] = { ...dates[s], done: undefined };
  });
  dates[stage] = { ...dates[stage], by: by?.id ?? "", note: o.note?.slice(0, 300) ?? dates[stage]?.note };
  for (const [k, v] of Object.entries(o.planned ?? {})) if (STAGES.includes(k) && /^\d{4}-\d{2}-\d{2}$/.test(v)) dates[k] = { ...dates[k], planned: v };
  const status = stage === "ready" ? "ready" : order.data.status === "ready" || order.data.status === "on_hold" ? "active" : order.data.status;
  const moved = await updateRec<Order>(env.DB, "order", order.id, { stage, stage_dates: dates, status }, { user: by?.id ?? null });
  if (stage === "ready" && !order.data.ready_told) await orderReadyMessage(env, moved);
  return moved;
}

/** "Your bridal set is ready to collect", with the balance at the locked rate. */
export async function orderReadyMessage(env: Env, order: Rec<Order>): Promise<number> {
  const s = await settingsOf(env);
  const q = await quoteOrder(env, order.data, s);
  const inv = order.data.invoice_id ? await getRec<{ paid: number | null }>(env.DB, order.data.invoice_id, "invoice") : null;
  const balance = Math.max(0, q.breakdown.total - (inv?.data.paid ?? 0));
  const vars = { title: order.data.title.toLowerCase(), number: order.data.number, hours: hoursSentence(s.hours), balance: balance > 0 ? ` The balance, about ${money(Math.round(balance / 100) * 100)}${q.locked ? " at your locked rate" : " at today's rate"}, is due when you collect, on the final weight.` : "" };
  return tell(env, order.data.customer_id, "order_ready", vars, `Tell ${order.data.customer_name} their ${order.data.title.toLowerCase()} is ready`, { entity: "order", id: order.id }, async () => void (await updateRec(env.DB, "order", order.id, { ready_told: todayOf(env) }, { quiet: true })));
}

/** Sends the CAD design (files on the order) to the customer to approve. */
export async function sendDesign(env: Env, orderId: string, b: { file_ids?: unknown; note?: unknown; parts?: unknown; send?: unknown }, by: Me): Promise<{ order: Rec<Order>; link: string | null; sent: number }> {
  const order = await mustGet<Order>(env.DB, orderId, "order");
  if (["cancelled", "delivered"].includes(order.data.status)) throw new HttpError(409, `This order is ${order.data.status}.`);
  if (stageIndex(order.data.stage) > stageIndex("approval")) throw new HttpError(409, "The design is already approved and the piece is being made.");
  const ids = Array.isArray(b.file_ids) ? [...new Set(b.file_ids.filter((x): x is string => typeof x === "string" && /^f_[a-z0-9]{6,40}$/i.test(x)))].slice(0, 12) : [];
  if (!ids.length) throw bad("Add the design's files (the CAD views or a sketch) to the order, then choose them.", "file_ids");
  const rows = await env.DB.prepare(`SELECT id, entity, entity_id FROM files WHERE id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all<{ id: string; entity: string | null; entity_id: string | null }>();
  for (const id of ids) {
    const r = rows.results.find((x) => x.id === id);
    if (!r || r.entity !== "order" || r.entity_id !== order.id) throw bad("One of those files isn't on this order. Upload it to the order first.", "file_ids");
  }
  const parts = (Array.isArray(b.parts) ? b.parts : []).slice(0, 8).map((p) => {
    const x = (p ?? {}) as Record<string, unknown>;
    const w = Math.round(Number(x.weight));
    return { label: String(x.label ?? "").trim().slice(0, 60), weight: w > 0 && w <= 10_000_000 ? w : 0 };
  }).filter((p) => p.label);
  const users = await usersOf(env);
  const today = todayOf(env);
  const version = (order.data.design?.version ?? 0) + 1;
  const design = { version, note: String(b.note ?? "").trim().slice(0, 1000), files: ids, parts, by: userName(users, by.id) || by.name, date: today, sent: b.send === false ? null : today };
  const dates = { ...(order.data.stage_dates ?? {}) };
  for (const s of STAGES.slice(0, stageIndex("approval"))) dates[s] = { ...dates[s], done: dates[s]?.done ?? today };
  dates.approval = { ...dates.approval, done: undefined };
  const updated = await updateRec<Order>(env.DB, "order", order.id, { design, stage: "approval", approval: "waiting", change_note: "", stage_dates: dates, status: order.data.status === "on_hold" ? "active" : order.data.status }, { user: by.id });
  const link = await approvalLink(env, order.id);
  let sent = 0;
  if (b.send !== false && link) sent = await tell(env, order.data.customer_id, "design_ready", { title: order.data.title.toLowerCase(), number: order.data.number, link: link.link }, `Send ${order.data.customer_name} the design to approve (version ${version})`, { entity: "order", id: order.id });
  return { order: updated, link: link?.link ?? null, sent };
}

/** The customer's decision on the design: from their approval page, or recorded by the team for them. */
export async function decideDesign(env: Env, orderId: string, b: { decision: string; name?: string; note?: string; version?: number }, by: Me | null): Promise<Rec<Order>> {
  const order = await mustGet<Order>(env.DB, orderId, "order");
  if (!order.data.design || order.data.approval === "none") throw new HttpError(409, "There's no design waiting for approval.");
  if (b.version !== undefined && b.version !== order.data.design.version) throw new HttpError(409, "There's a newer version of this design. Open the latest one.");
  if (order.data.approval === "approved") return order;
  if (stageIndex(order.data.stage) > stageIndex("approval")) throw new HttpError(409, "This design has already gone ahead.");
  const today = todayOf(env);
  const users = await usersOf(env);
  const designer = userName(users, order.data.designer) || "the designer";
  if (b.decision === "approve") {
    const name = String(b.name ?? "").trim().slice(0, 120);
    if (!by && name.length < 2) throw bad("Type your name to approve the design.", "name");
    const dates = { ...(order.data.stage_dates ?? {}), approval: { ...(order.data.stage_dates?.approval ?? {}), done: today } };
    const updated = await updateRec<Order>(env.DB, "order", order.id, { approval: "approved", approved_name: name || `${order.data.customer_name} (recorded by the team)`, approved_at: nowIso(), change_note: "", stage: "casting", stage_dates: dates }, { user: by?.id ?? null });
    await queueItem(env.DB, { kind: "info", title: `${order.data.customer_name} approved the design for ${order.data.number}`, detail: `${order.data.title}, version ${order.data.design.version}. ${by ? "Recorded by the team." : `Approved online by ${name}.`} The order has moved to casting.`, entity: "order", entity_id: order.id });
    return updated;
  }
  if (b.decision === "changes") {
    const note = String(b.note ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, 1000);
    if (note.length < 3) throw bad("Tell us what you'd like changed.", "note");
    const dates = { ...(order.data.stage_dates ?? {}) };
    dates.cad = { ...dates.cad, done: undefined };
    dates.approval = { ...dates.approval, done: undefined };
    const updated = await updateRec<Order>(env.DB, "order", order.id, { approval: "changes", change_note: note, stage: "cad", stage_dates: dates }, { user: by?.id ?? null });
    await queueItem(env.DB, { kind: "follow_up", title: `${order.data.customer_name} asked for changes to the ${order.data.title.toLowerCase()} design`, detail: `"${note}" On version ${order.data.design.version} of ${order.data.number}. For ${designer}: update the CAD design and send it again.`, entity: "order", entity_id: order.id });
    return updated;
  }
  throw bad("Approve the design, or ask for changes.", "decision");
}

// ---------- Repairs ----------

export async function repairStatus(env: Env, id: string, status: string, b: { weight_out?: number; craftsman_id?: string; note?: string }, by: Me | null): Promise<Rec<Repair>> {
  const r = await mustGet<Repair>(env.DB, id, "repair");
  if (!REPAIR_STATUSES.some((s) => s.value === status)) throw bad("Choose a status from the list.", "status");
  if (["delivered", "cancelled"].includes(r.data.status) && status !== r.data.status) throw new HttpError(409, `This repair is ${optionLabel(REPAIR_STATUSES, r.data.status).toLowerCase()}.`);
  const patch: Record<string, unknown> = { status };
  if (b.weight_out !== undefined) {
    const w = Math.round(Number(b.weight_out));
    if (!(w > 0 && w <= 10_000_000)) throw bad("Enter the weight out in milligrams.", "weight_out");
    patch.weight_out = w;
  }
  if (status === "with_craftsman" && b.craftsman_id) {
    const c = await getRec<Craftsman>(env.DB, b.craftsman_id, "craftsman");
    if (!c) throw bad("Choose a craftsman from the list.", "craftsman_id");
    patch.craftsman_id = c.id;
  }
  if (b.note) patch.notes = [r.data.notes, b.note.slice(0, 300)].filter(Boolean).join("\n");
  if (status === "ready" && !r.data.weight_out && patch.weight_out === undefined) throw bad("Weigh it and enter the weight out first.", "weight_out");
  if (status === "delivered") {
    patch.delivered_on = todayOf(env);
    if (!r.data.invoice_id && r.data.quote && r.data.quote > 0) await billRepair(env, r, by?.id ?? null);
  }
  const updated = await updateRec<Repair>(env.DB, "repair", id, patch, { user: by?.id ?? null });
  if (status === "ready" && !r.data.ready_told) await repairReadyMessage(env, updated);
  return updated;
}

export async function repairReadyMessage(env: Env, r: Rec<Repair>): Promise<number> {
  const s = await settingsOf(env);
  const vars = { item: r.data.item.toLowerCase(), number: r.data.number, hours: hoursSentence(s.hours), price: r.data.quote ? ` The charge is ${money(r.data.quote)}, as agreed, plus GST.` : "" };
  return tell(env, r.data.customer_id, "repair_ready", vars, `Tell ${r.data.customer_name} their ${r.data.item.toLowerCase()} is ready`, { entity: "repair", id: r.id }, async () => void (await updateRec(env.DB, "repair", r.id, { ready_told: todayOf(env) }, { quiet: true })));
}

// ---------- Job work and craftsmen's metal ----------

export interface IssueInput {
  craftsman_id: string;
  work: string;
  description: string;
  purity: string;
  metal_issued: number;
  order_id?: string;
  repair_id?: string;
  stones?: Piece["stones"];
  due?: string;
  wastage?: number | null;
  notes?: string;
}

export async function issueJob(env: Env, b: IssueInput, by: Me): Promise<Rec<Job>> {
  const c = await mustGet<Craftsman>(env.DB, String(b.craftsman_id ?? ""), "craftsman");
  if (!c.data.active) throw bad(`${c.data.name} is marked as not working with you. Change that on their page first.`);
  if (!isPurity(b.purity)) throw bad("Choose the metal issued.", "purity");
  const w = Math.round(Number(b.metal_issued));
  if (!(w > 0 && w <= 10_000_000)) throw bad("Enter the metal issued in milligrams.", "metal_issued");
  if (!SPECIALITIES.some((s) => s.value === b.work)) throw bad("Choose the work.", "work");
  if (b.order_id) await mustGet(env.DB, b.order_id, "order");
  if (b.repair_id) await mustGet(env.DB, b.repair_id, "repair");
  const today = todayOf(env);
  return createRec<Job>(
    env.DB,
    "job",
    { craftsman_id: c.id, craftsman_name: c.data.name, work: b.work, description: String(b.description ?? "").trim().slice(0, 200) || optionLabel(SPECIALITIES, b.work), order_id: b.order_id ?? "", repair_id: b.repair_id ?? "", purity: b.purity, metal_issued: w, stones: b.stones ?? [], issued: today, due: typeof b.due === "string" && b.due >= today ? b.due : addDays(today, 7), wastage: b.wastage ?? c.data.wastage ?? 1, notes: String(b.notes ?? "").slice(0, 2000), status: "issued" },
    { user: by.id, today },
  );
}

/** What a job's labour comes to on the craftsman's rate card (null when no rate fits). */
export function labourFor(c: Craftsman, job: Job, finishedMetal: number): number | null {
  const label = optionLabel(SPECIALITIES, job.work).toLowerCase();
  const rate = c.rates.find((r) => r.work.toLowerCase().includes(job.work) || label.includes(r.work.toLowerCase()) || r.work.toLowerCase().includes(label.split(" ")[0]!)) ?? null;
  if (!rate) return null;
  if (rate.unit === "per_gram") return Math.round((finishedMetal * rate.rate) / 1000);
  if (rate.unit === "per_stone") return rate.rate * (job.stones ?? []).reduce((s, x) => s + (x.count ?? 0), 0);
  return rate.rate;
}

export async function receiveJob(env: Env, id: string, b: { received_weight?: number; stones_set?: number; metal_returned?: number; labour?: number | null }, by: Me, canSeeMoney: boolean): Promise<Rec<Job>> {
  const job = await mustGet<Job>(env.DB, id, "job");
  if (job.data.status !== "issued") throw new HttpError(409, "This job has already been received.");
  const w = Math.round(Number(b.received_weight));
  if (!(w > 0 && w <= 10_000_000)) throw bad("Enter the finished weight in milligrams.", "received_weight");
  const stones = b.stones_set === undefined || b.stones_set === null ? stonesWeight(stoneLines(job.data.stones)) : Math.round(Number(b.stones_set));
  const returned = b.metal_returned === undefined || b.metal_returned === null ? 0 : Math.round(Number(b.metal_returned));
  if (!(stones >= 0 && stones < w)) throw bad("The stones' weight must be less than the finished weight.", "stones_set");
  if (!(returned >= 0 && returned <= job.data.metal_issued)) throw bad("The metal returned can't be more than was issued.", "metal_returned");
  const c = await mustGet<Craftsman>(env.DB, job.data.craftsman_id, "craftsman");
  const labour = canSeeMoney && b.labour !== undefined && b.labour !== null ? Math.round(Number(b.labour)) : (job.data.labour ?? labourFor(c.data, job.data, w - stones));
  if (labour !== null && !(Number.isInteger(labour) && labour >= 0)) throw bad("Labour must be whole paise.", "labour");
  return updateRec<Job>(env.DB, "job", id, { received_on: todayOf(env), received_weight: w, stones_set: stones, metal_returned: returned, labour, status: "received" }, { user: by.id });
}

export async function payLabour(env: Env, id: string, by: Me): Promise<Rec<Job>> {
  const job = await mustGet<Job>(env.DB, id, "job");
  if (job.data.status !== "received") throw new HttpError(409, job.data.status === "settled" ? "This job's labour is already paid." : "Receive the job before paying its labour.");
  return updateRec<Job>(env.DB, "job", id, { labour_paid_on: todayOf(env), status: "settled" }, { user: by.id });
}

/** What a received job left the craftsman owing: metal lost beyond the wastage allowed (milligrams). */
export function jobShort(j: Job): number {
  if (!j.received_weight) return 0;
  const finished = j.received_weight - (j.stones_set ?? 0);
  const lost = j.metal_issued - finished - (j.metal_returned ?? 0);
  const allowed = Math.round((j.metal_issued * (j.wastage ?? 0)) / 100);
  return Math.max(0, lost - allowed);
}

export interface PurityBalance {
  purity: PurityKey;
  label: string;
  /** Issued on jobs still out. */
  out: number;
  /** Lost beyond the wastage allowed, on jobs received. */
  short: number;
  /** What they hold: out plus short. */
  total: number;
  total_label: string;
  /** Pure metal in it. */
  fine: number;
}

export interface CraftsmanBalance {
  craftsman_id: string;
  name: string;
  speciality: string[];
  open: number;
  overdue: number;
  purities: PurityBalance[];
  /** Pure gold they hold, milligrams. */
  fine_gold: number;
  fine_gold_label: string;
}

/** Who holds how much metal, by purity: what's out on open jobs, and what's short on received ones. */
export async function balances(env: Env): Promise<CraftsmanBalance[]> {
  const today = todayOf(env);
  const [crafts, jobs] = await Promise.all([listAll<Craftsman>(env.DB, "craftsman", { sort: "title" }), listAll<Job>(env.DB, "job", { notStatus: ["cancelled"] })]);
  return crafts.map((c) => {
    const mine = jobs.filter((j) => j.data.craftsman_id === c.id);
    const purities = PURITY_KEYS.map((k) => {
      const out = mine.filter((j) => j.data.status === "issued" && j.data.purity === k).reduce((s, j) => s + j.data.metal_issued, 0);
      const short = mine.filter((j) => j.data.status !== "issued" && j.data.purity === k).reduce((s, j) => s + jobShort(j.data), 0);
      const total = out + short;
      return { purity: k, label: purityOf(k).label, out, short, total, total_label: grams(total), fine: Math.round((total * purityOf(k).fineness) / 1000) };
    }).filter((p) => p.total > 0);
    const fine = purities.filter((p) => purityOf(p.purity).metal === "gold").reduce((s, p) => s + p.fine, 0);
    return { craftsman_id: c.id, name: c.data.name, speciality: c.data.speciality, open: mine.filter((j) => j.data.status === "issued").length, overdue: mine.filter((j) => j.data.status === "issued" && j.data.due && j.data.due < today).length, purities, fine_gold: fine, fine_gold_label: grams(fine) };
  });
}

// ---------- Rates ----------

export interface RatesInput {
  k24?: unknown;
  k22?: unknown;
  k18?: unknown;
  k14?: unknown;
  silver?: unknown;
  platinum?: unknown;
  note?: unknown;
  confirm?: unknown;
}

/** Sets a day's rates (today's, from the morning board). Big jumps from the last rates need `confirm`, to catch a slip of a digit. */
export async function setRates(env: Env, date: string, b: RatesInput, by: string | null): Promise<Rec<RateRow>> {
  const s = await settingsOf(env);
  const out: Partial<RateRow> = { date };
  for (const k of PURITY_KEYS) {
    const v = b[k];
    if (v === undefined || v === null || v === "") {
      if (s.purities.includes(k)) throw bad(`Enter today's ${purityOf(k).label} rate.`, k);
      continue;
    }
    const n = Number(v);
    if (!Number.isInteger(n) || n < 100 || n > 1_000_000_00) throw bad(`The ${purityOf(k).label} rate must be whole paise a gram, like 1178000 for ₹11,780.`, k);
    out[k] = n;
  }
  const gold = (["k24", "k22", "k18", "k14"] as const).filter((k) => out[k]);
  for (let i = 1; i < gold.length; i++) if (out[gold[i]!]! >= out[gold[i - 1]!]!) throw bad(`The ${purityOf(gold[i]!).label} rate should be below the ${purityOf(gold[i - 1]!).label} rate.`, gold[i]);
  const before = await lastRates(env, addDays(date, -1));
  if (before && b.confirm !== true) {
    const jumps = PURITY_KEYS.filter((k) => out[k] && before.data[k] && Math.abs(out[k]! - before.data[k]!) / before.data[k]! > 0.08);
    if (jumps.length) throw new HttpError(409, `${jumps.map((k) => purityOf(k).label).join(", ")} moved more than 8% since ${day(before.data.date, todayOf(env))}. Check the figures and send them again to confirm.`, jumps[0]);
  }
  out.note = typeof b.note === "string" ? b.note.slice(0, 200) : "";
  out.set_by = by ?? "";
  out.set_at = nowIso();
  const existing = (await listAll<RateRow>(env.DB, "rate", { from: date, to: date }))[0];
  if (existing) return updateRec<RateRow>(env.DB, "rate", existing.id, out, { user: by });
  return createRec<RateRow>(env.DB, "rate", out, { user: by });
}

// ---------- Generic writes ----------

const cleanHuid = (v: unknown) => (typeof v === "string" ? v.toUpperCase().replace(/[^A-Z0-9]/g, "") : "");

function checkHuid(data: Record<string, unknown>): void {
  if (!("huid" in data)) return;
  const h = cleanHuid(data.huid);
  if (h && !/^[A-Z0-9]{6}$/.test(h)) throw bad("A HUID is six letters and numbers.", "huid");
  data.huid = h;
}

function checkPan(data: Record<string, unknown>): void {
  if (!("pan" in data)) return;
  const p = typeof data.pan === "string" ? data.pan.toUpperCase().replace(/\s/g, "") : "";
  if (p && !isValidPan(p)) throw bad("That doesn't look like a PAN: five letters, four numbers and a letter.", "pan");
  data.pan = p;
}

/** A new custom order: due when it's needed (or in the longest usual time), at the brief stage, with its advance worked out. */
export async function createOrder(env: Env, data: Record<string, unknown>, by: string | null): Promise<Rec<Order>> {
  const [s, cur] = await Promise.all([settingsOf(env), currentRates(env)]);
  const today = todayOf(env);
  const due = typeof data.due === "string" && data.due ? data.due : typeof data.needed_by === "string" && data.needed_by ? data.needed_by : addDays(today, s.order_weeks[1] * 7);
  const input = { ...data, due, stage: "brief", approval: "none", advance_pct: data.advance_pct ?? s.advance_pct, stage_dates: { brief: { planned: today } } } as Record<string, unknown>;
  const made = await createRec<Order>(env.DB, "order", input, { user: by, today });
  if (!made.data.advance) {
    const q = await quoteOrder(env, made.data, s, cur);
    if (q.breakdown.total > 0) return updateRec<Order>(env.DB, "order", made.id, { advance: advanceFor(q.breakdown.total, made.data.advance_pct ?? s.advance_pct) }, { user: by, quiet: true });
  }
  return made;
}

const empty = (v: unknown) => v === undefined || v === null || v === "";

/** Fills a piece's stone weight (from its stones) and net weight (gross less stones) when they're left empty. */
function pieceWeights(data: Record<string, unknown>, cur: Partial<Piece> = {}): void {
  const gross = Number(data.gross ?? cur.gross);
  const stones = (data.stones ?? cur.stones ?? []) as Piece["stones"];
  const stoneWeight = !empty(data.stone_weight) ? Number(data.stone_weight) : "stones" in data || empty(cur.stone_weight) ? stonesWeight(stoneLines(stones)) : Number(cur.stone_weight);
  data.stone_weight = Math.round(stoneWeight);
  if (empty(data.net) && Number.isFinite(gross) && gross > 0) data.net = Math.max(0, Math.round(gross - stoneWeight));
  if (Number.isFinite(gross) && Number(data.net) > gross) throw bad("The net weight can't be more than the gross weight.", "net");
}

async function exchangeValues(env: Env, data: Record<string, unknown>, s: JewellerySettings): Promise<Record<string, unknown>> {
  const date = typeof data.date === "string" && data.date ? data.date : todayOf(env);
  const rec = await lastRates(env, date);
  if (!rec || rec.data.date !== date) throw new HttpError(409, date === todayOf(env) ? "Set today's rates first: old gold is valued at today's rate." : `There are no rates for ${day(date, todayOf(env))}.`);
  const rates = ratesOfRow(rec.data);
  const items = (data.items ?? []) as OldGold["items"];
  if (!items.length) throw bad("Add the old gold's items, with their weight and the purity each tests at.", "items");
  const v = valueExchange({ items, deduction: (data.deduction as number | null) ?? s.old_gold_deduction }, rates, s);
  return { ...data, date, rates: ratesUsed(rates, items), gross: v.gross, net: v.net, fine: v.fine, value: v.total };
}

export function jewelleryHooks(): Record<string, Hooks> {
  return {
    rate: {
      create: async (env, data, u) => setRates(env, String(data.date ?? todayOf(env)), data as RatesInput, u.id),
      update: async (env, id, patch, u) => {
        const cur = await mustGet<RateRow>(env.DB, id, "rate");
        return setRates(env, cur.data.date, { ...cur.data, ...patch, confirm: true } as RatesInput, u.id);
      },
    },
    customer: {
      create: async (env, data, u) => {
        checkPan(data);
        return createRec(env.DB, "customer", data, { user: u.id, today: todayOf(env) });
      },
      update: async (env, id, patch, u) => {
        checkPan(patch);
        return updateRec(env.DB, "customer", id, patch, { user: u.id });
      },
    },
    piece: {
      create: async (env, data, u) => {
        checkHuid(data);
        pieceWeights(data);
        return createRec(env.DB, "piece", data, { user: u.id, today: todayOf(env) });
      },
      update: async (env, id, patch, u) => {
        const cur = await mustGet<Piece>(env.DB, id, "piece");
        checkHuid(patch);
        // A piece on the way between stores keeps its store and status until it's received (stores module).
        const moves = ("branch_id" in patch && (patch.branch_id || "") !== ((cur.data as Piece & { branch_id?: string }).branch_id || "")) || ("status" in patch && patch.status !== cur.data.status);
        if (moves) {
          const why = await transitBlock(env, cur, "changed");
          if (why) throw new HttpError(409, why);
        }
        if ("gross" in patch || "stones" in patch || "stone_weight" in patch) pieceWeights(patch, cur.data);
        return updateRec(env.DB, "piece", id, patch, { user: u.id });
      },
    },
    cost: {
      create: async (env, data, u) => {
        const p = await mustGet<Piece>(env.DB, String(data.piece_id ?? ""), "piece");
        const existing = (await listAll(env.DB, "cost", { parent: p.id }))[0];
        if (existing) return updateRec(env.DB, "cost", existing.id, { ...data, tag: p.data.tag }, { user: u.id });
        return createRec(env.DB, "cost", { ...data, tag: p.data.tag, date: data.date || todayOf(env) }, { user: u.id });
      },
    },
    order: {
      create: async (env, data, u) => createOrder(env, data, u.id),
      update: async (env, id, patch, u) => {
        const cur = await mustGet<Order>(env.DB, id, "order");
        const { stage, ...rest } = patch;
        if (rest.status === "delivered" && cur.data.status !== "delivered") throw new HttpError(409, "Deliver the order from its page, with the final weight, so its bill is made.");
        if (rest.status === "ready" && cur.data.stage !== "ready") throw new HttpError(409, "Move the order to the Ready stage instead.");
        if ("customer_id" in rest && rest.customer_id !== cur.data.customer_id && (cur.data.invoice_id || cur.data.rate_locked)) throw new HttpError(409, "This order has payments, so its customer can't change.");
        if ((("purity" in rest && rest.purity !== cur.data.purity) || ("own_metal" in rest && rest.own_metal !== cur.data.own_metal)) && cur.data.rate_locked) throw new HttpError(409, "The rate is locked for this order's metal, so the metal can't change. Cancel it and make a new order.");
        let out: Rec<unknown> = cur;
        if (Object.keys(rest).length) out = await updateRec(env.DB, "order", id, rest, { user: u.id });
        if (typeof stage === "string" && stage !== cur.data.stage) out = await moveStage(env, id, stage, u);
        return out;
      },
    },
    repair: {
      create: async (env, data, u) => {
        const s = await settingsOf(env);
        const today = todayOf(env);
        const received = typeof data.received === "string" && data.received ? data.received : today;
        return createRec(env.DB, "repair", { ...data, received, ready_by: data.ready_by || addDays(received, s.repair_days[1]), status: "received" }, { user: u.id, today });
      },
      update: async (env, id, patch, u) => {
        const cur = await mustGet<Repair>(env.DB, id, "repair");
        const { status, ...rest } = patch;
        let out: Rec<unknown> = cur;
        if (Object.keys(rest).length) out = await updateRec(env.DB, "repair", id, rest, { user: u.id });
        if (typeof status === "string" && status !== cur.data.status) out = await repairStatus(env, id, status, {}, u);
        return out;
      },
    },
    job: {
      create: async (env, data, u) => issueJob(env, data as unknown as IssueInput, u),
    },
    oldgold: {
      create: async (env, data, u) => {
        const s = await settingsOf(env);
        return createRec(env.DB, "oldgold", await exchangeValues(env, { ...data, used: 0, status: "valued" }, s), { user: u.id, today: todayOf(env) });
      },
      update: async (env, id, patch, u) => {
        const cur = await mustGet<OldGold>(env.DB, id, "oldgold");
        if ((cur.data.used ?? 0) > 0 && ("items" in patch || "deduction" in patch || "date" in patch)) throw new HttpError(409, "This exchange has been used towards a bill, so its weights and value can't change.");
        const s = await settingsOf(env);
        const next = "items" in patch || "deduction" in patch || "date" in patch ? await exchangeValues(env, { ...cur.data, ...patch }, s) : patch;
        return updateRec(env.DB, "oldgold", id, next, { user: u.id });
      },
    },
    plan: {
      create: async (env, data, u) => {
        const s = await settingsOf(env);
        const months = Math.round(Number(data.months ?? s.plan.months));
        const monthly = Math.round(Number(data.monthly));
        const start = typeof data.start === "string" && data.start ? data.start : todayOf(env);
        if (!(months >= 1 && months <= 60)) throw bad("A plan runs for 1 to 60 months.", "months");
        if (!(Number.isInteger(monthly) && monthly >= 100)) throw bad("Enter the monthly amount.", "monthly");
        const instalments = schedule(start, months);
        return createRec(env.DB, "plan", { ...data, months, monthly, start, bonus: data.bonus ?? Math.round(monthly * s.plan.bonus_months), maturity: addDays(instalments[instalments.length - 1]!.due, 30), instalments, paid: 0, status: "active" }, { user: u.id, today: todayOf(env) });
      },
      update: async (env, id, patch, u) => {
        const cur = await mustGet<Plan>(env.DB, id, "plan");
        if (("monthly" in patch || "months" in patch || "start" in patch) && (cur.data.paid ?? 0) > 0) throw new HttpError(409, "Instalments have been paid on this plan, so its amount, months and start can't change.");
        if ("months" in patch || "start" in patch) {
          const months = Math.round(Number(patch.months ?? cur.data.months));
          const instalments = schedule(String(patch.start ?? cur.data.start), months);
          return updateRec(env.DB, "plan", id, { ...patch, instalments, maturity: addDays(instalments[instalments.length - 1]!.due, 30) }, { user: u.id });
        }
        return updateRec(env.DB, "plan", id, patch, { user: u.id });
      },
    },
    consultation: {
      create: async (env, data, u) => {
        const s = await settingsOf(env);
        const input = { ...data };
        if (typeof input.customer_id === "string" && input.customer_id) {
          const c = await mustGet<Cust>(env.DB, input.customer_id, "customer");
          input.name ||= c.data.name;
          input.phone ||= c.data.phone;
        }
        if (typeof input.start === "string" && !input.end) input.end = `${input.start.slice(0, 10)}T${addMinutesText(input.start.slice(11, 16), s.consult.minutes)}`;
        return createRec(env.DB, "consultation", input, { user: u.id, today: todayOf(env) });
      },
    },
    invoice: {
      update: (env, id, patch, u) => billingHooks.invoice!.update!(env, id, patch, u),
      remove: async (env, id, u) => {
        const inv = await mustGet<{ status: string; party_id: string; paid: number | null }>(env.DB, id, "invoice");
        // An order's draft bill holds its advance: it stays until the payments are removed.
        if (inv.data.status === "draft" && (inv.data.paid ?? 0) > 0) throw new HttpError(409, "This draft has payments on it (an order's advance). Remove them first.");
        await billingHooks.invoice!.remove!(env, id, u);
        // Pieces held for a draft bill go back into stock.
        for (const sale of await listAll<{ piece_id: string }>(env.DB, "sale", { parent: id })) {
          const p = sale.data.piece_id ? await getRec<Piece>(env.DB, sale.data.piece_id, "piece") : null;
          if (p && p.data.status === "reserved" && p.data.reserved_for === inv.data.party_id) await updateRec(env.DB, "piece", p.id, { status: "in_stock", reserved_for: "", reserved_name: "" }, { user: u.id, quiet: true });
        }
      },
    },
    sale: {
      create: async () => {
        throw new HttpError(403, "Jewellery sold is recorded from bills.");
      },
      update: async () => {
        throw new HttpError(403, "Jewellery sold is recorded from bills.");
      },
      remove: async () => {
        throw new HttpError(403, "Jewellery sold is recorded from bills. Delete the draft bill instead.");
      },
    },
  };
}

const addMinutesText = (hhmm: string, n: number) => {
  const m = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) + n;
  return `${String(Math.min(23, Math.floor(m / 60))).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** Days late (positive) or early, against a due date. */
export const lateBy = (done: string, due: string) => (done && due ? daysBetween(due, done) : 0);
