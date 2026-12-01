// Jewellery OS's records as customers and the website see them: today's
// rates, pieces priced at today's rate, an order with its stage tracker,
// design and payments, repairs and savings plans. Never a cost price, a
// craftsman's rate or another customer's details.

import type { Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { money, moneyShort } from "../../../shared/format.ts";
import { initials } from "../../../shared/format.ts";
import { CATEGORIES, ORDER_KINDS, ORDER_STATUSES, PLAN_STATUSES, REPAIR_STATUSES, REPAIR_WORK, APPROVALS } from "../../../shared/products/jewellery/entities.ts";
import { gramsShort, metalName, PURITIES, purityOf, roundHundred, stonesText, type Breakdown, type PurityKey } from "../../../shared/products/jewellery/pricing.ts";
import type { Money } from "../../../shared/site.ts";
import { DEFAULT_TZ, formatTime, localNow } from "../../../shared/dates.ts";
import type { DesignView, GstView, OrderView, PieceItem, PlanView, PriceItCard, PriceLineView, RateItem, RatesCard, RepairView, StageStep, TeamMember } from "../../../shared/products/jewellery/site.ts";
import { getRec, listAll } from "../../db.ts";
import { todayOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { productOf } from "../../../shared/products.ts";
import { day, netOf, orderWeightLabel, quoteOrder, settingsOf, STAGES, stageIndex, stageLabel, stoneLines, usersOf, type Current, type JewellerySettings, type Order, type Piece, type Plan, type Repair } from "./core.ts";
import { approvalLink } from "./work.ts";
import { planComplete, planPaid, planWorth } from "./money.ts";

export const m = (amount: number): Money => ({ amount, label: money(amount) });

// ---------- Rates ----------

/** When the rates were entered, in the install's time zone: "Set at 10:40 am on Tue 1 Dec". */
function setLabel(cur: Current, today: string, tz: string): string {
  const at = cur.rec?.data.set_at;
  const t = at ? Date.parse(at) : NaN;
  if (!cur.date || !Number.isFinite(t)) return "";
  const local = localNow(tz, new Date(t));
  return `Set at ${formatTime(local.time)} on ${day(local.date, today)}`;
}

export function ratesCard(cur: Current, s: JewellerySettings, today: string, tz = DEFAULT_TZ): RatesCard {
  const items: RateItem[] = PURITIES.filter((p) => s.purities.includes(p.key) && cur.rates[p.key] > 0).map((p) => {
    const was = cur.before?.[p.key] ?? 0;
    const change = was ? cur.rates[p.key] - was : null;
    return { purity: p.key, label: metalName(p.key), about: p.about, per_gram: m(cur.rates[p.key]), change, change_label: change === null ? "" : change === 0 ? "Same as the day before" : `${money(Math.abs(change))} ${change > 0 ? "up" : "down"}` };
  });
  const note = !cur.date ? "The studio hasn't set its rates yet." : cur.today ? "Set by the studio this morning, a gram" : `The last rates the studio set, on ${day(cur.date, today)}. Today's will be up shortly.`;
  return { type: "metal_rates", date: cur.date, date_label: cur.date ? day(cur.date, today) : "", today: cur.today, items, note, set_label: setLabel(cur, today, tz) };
}

// ---------- Prices ----------

export const lineViews = (b: Breakdown): PriceLineView[] => b.lines.map((l) => ({ key: l.key, label: l.label, basis: l.basis, amount: m(l.amount) }));
export const gstViews = (b: Breakdown): GstView[] => b.gst.map((g) => ({ label: g.label, amount: m(g.tax) }));

/** The making range for a kind of work, in words: "Making is 8 to 12% for plain gold." */
export function makingNote(s: JewellerySettings, style: "plain" | "studio" | "polki"): string {
  const [lo, hi] = s.styles[style];
  return style === "plain" ? `Making is ${lo} to ${hi}% for plain gold.` : style === "polki" ? `Making is ${lo} to ${hi}% for polki and temple work.` : `Making is ${lo} to ${hi}% for the studio's own designs.`;
}

export const ruleNote = (s: JewellerySettings) => `Above ${moneyShort(s.pan_limit)} we need your PAN, and can't take ${moneyShort(s.cash_limit)} or more in cash on one bill.`;

export function priceCard(b: Breakdown, o: { title: string; s: JewellerySettings; style: "plain" | "studio" | "polki"; rateDate: string; today: string; locked?: boolean }): PriceItCard {
  const p = purityOf(b.purity);
  const when = o.locked ? `locked on ${day(o.rateDate, o.today)}` : o.rateDate === o.today ? "today's rate" : `the rate of ${day(o.rateDate, o.today)}`;
  return {
    type: "gold_price",
    title: o.title,
    purity: b.purity,
    purity_label: p.label,
    weight: b.net,
    weight_label: gramsShort(b.net),
    making_label: b.making_label,
    rate: m(b.rate),
    rate_label: `${p.label} at ${money(b.rate)} a gram, ${when}`,
    locked: o.locked === true,
    lines: lineViews(b),
    gst: gstViews(b),
    total: m(b.total),
    about: m(b.about),
    note: "The final price depends on the exact weight and design.",
    making_note: p.metal === "silver" ? "" : makingNote(o.s, o.style),
    rule_note: b.total > o.s.pan_limit ? ruleNote(o.s) : null,
    actions: [],
  };
}

// ---------- Pieces ----------

export function pieceItem(p: Rec<Piece>, b: Breakdown): PieceItem {
  const stones = stonesText(stoneLines(p.data.stones));
  const net = netOf(p.data);
  const price = roundHundred(b.total);
  return {
    id: p.id,
    tag: p.data.tag,
    name: p.data.name,
    category: p.data.category,
    category_label: optionLabel(CATEGORIES, p.data.category),
    purity: p.data.purity,
    purity_label: purityOf(p.data.purity).label,
    weight: net,
    weight_label: gramsShort(net),
    stones_label: stones,
    detail: [purityOf(p.data.purity).label, gramsShort(net), stones].filter(Boolean).join(", "),
    price: m(price),
    price_label: `about ${money(price)}`,
    photo_url: p.data.photo ? `/api/public/site/jewellery/photos/${p.data.photo}` : null,
    occasions: p.data.occasions ?? [],
    status: p.data.status,
  };
}

// ---------- Orders ----------

/** An order's stages for a tracker: what's done (and when), where it is now, and what's next (with planned dates). */
export function stageSteps(o: Order, today: string, forCustomer: boolean): StageStep[] {
  const now = stageIndex(o.stage);
  const dates = o.stage_dates ?? {};
  const keys = o.stage === "delivered" ? STAGES : STAGES.filter((s) => s !== "delivered");
  return keys.map((k) => {
    const i = stageIndex(k);
    const d = dates[k] ?? {};
    const state: StageStep["state"] = i < now || (k === "delivered" && o.stage === "delivered") ? "done" : i === now ? "now" : "next";
    const date = state === "done" ? (d.done ?? null) : k === "ready" && o.due ? (d.planned ?? o.due) : (d.planned ?? null);
    const waiting = k === "approval" && state === "now" && o.approval === "waiting";
    const label = forCustomer && k === "approval" ? "Your approval" : stageLabel(k);
    return { key: k, label, state, date, date_label: waiting ? (forCustomer ? "Waiting for you" : "Waiting for the customer") : o.approval === "changes" && k === "cad" && state === "now" ? "Being changed" : date ? day(date, today) : "" };
  });
}

/** "A polki necklace and jhumkas in 22K, about 72 g." */
export function orderAbout(o: Order, s: JewellerySettings): string {
  const metal = purityOf(o.purity).metal === "gold" ? ` in ${purityOf(o.purity).label}` : ` in ${purityOf(o.purity).label.toLowerCase()}`;
  const brief = (o.brief.split(/(?<=\.)\s/)[0] ?? "").replace(/\.$/, "");
  const w = orderWeightLabel(o);
  const head = brief && brief.length <= 120 ? brief : o.title;
  const hasMetal = /\b(22K|18K|14K|24K|silver|platinum)\b/i.test(head);
  const hasWeight = /\d\s*g\b/.test(head);
  return `${head}${hasMetal ? "" : metal}${w && !hasWeight ? `, ${w}` : ""}. Usually ${s.order_weeks[0]} to ${s.order_weeks[1]} weeks from the brief.`;
}

/** The team the customer's page shows: the studio's own list, else the people on the team with their roles. */
export async function teamCards(env: Env, s: JewellerySettings): Promise<TeamMember[]> {
  if (s.team.length) return s.team.map((t) => ({ name: t.name, title: t.title, initials: initials(t.name), about: t.about }));
  const roles = productOf(env.PRODUCT).roles;
  return (await usersOf(env)).filter((u) => u.role !== "accounts").map((u) => ({ name: u.name, title: roles.find((r) => r.id === u.role)?.label ?? "", initials: initials(u.name), about: "" }));
}

/** What happens next, in a sentence. */
function nextStep(o: Order, users: { id: string; name: string }[], today: string): string {
  const who = (id: string) => users.find((u) => u.id === id)?.name ?? "";
  const casting = o.stage_dates?.casting?.planned;
  if (o.stage === "approval" && o.approval === "waiting") return `After you approve, ${who(o.craftsman) || "the workshop"} starts the casting${casting ? ` on ${day(casting, today)}` : ""}.`;
  if (o.stage === "cad" && o.approval === "changes") return `${who(o.designer) || "The designer"} is updating the design with your changes.`;
  if (o.stage === "ready") return "It's ready to collect.";
  if (o.stage === "delivered") return "Delivered. Thank you.";
  const i = stageIndex(o.stage);
  const next = STAGES[i + 1];
  return next && next !== "delivered" ? `Next: ${stageLabel(next).toLowerCase()}.` : "";
}

export async function designView(env: Env, order: Rec<Order>, today: string, days?: number): Promise<DesignView | null> {
  const d = order.data.design;
  if (!d) return null;
  const link = await approvalLink(env, order.id, days);
  const files: DesignView["files"] = [];
  for (const id of d.files) {
    const f = await env.DB.prepare("SELECT id, name, type FROM files WHERE id = ? AND entity = 'order' AND entity_id = ?").bind(id, order.id).first<{ id: string; name: string; type: string }>();
    if (f && link) files.push({ id: f.id, name: f.name, type: f.type, url: `/api/public/jewellery/approval/${link.token}/files/${f.id}` });
  }
  return {
    version: d.version,
    note: d.note,
    by: d.by,
    date: d.date,
    date_label: day(d.date, today),
    parts: d.parts.map((p) => ({ label: p.label, weight: p.weight, weight_label: p.weight ? `about ${gramsShort(p.weight)}` : "" })),
    files,
    approval: order.data.approval,
    approval_label: optionLabel(APPROVALS, order.data.approval),
    approved_label: order.data.approval === "approved" ? `Approved by ${order.data.approved_name}${order.data.approved_at ? ` on ${day(order.data.approved_at.slice(0, 10), today)}` : ""}` : "",
    change_note: order.data.change_note,
    link: order.data.approval === "waiting" ? (link?.link ?? null) : null,
    token: order.data.approval === "waiting" ? (link?.token ?? null) : null,
    actions:
      order.data.approval === "waiting" && link
        ? [
            { kind: "design_approve", label: "Approve the design", token: link.token, version: d.version, decision: "approve" },
            { kind: "ask", label: "Ask for changes", message: "I'd like some changes to the design" },
          ]
        : [],
  };
}

/** An order as its customer sees it: stages, the design to approve, and the money at the locked (or today's) rate. */
export async function orderView(env: Env, order: Rec<Order>, o: { days?: number; s?: JewellerySettings; cur?: Current } = {}): Promise<OrderView> {
  const today = todayOf(env);
  const s = o.s ?? (await settingsOf(env));
  const users = await usersOf(env);
  const q = await quoteOrder(env, order.data, s, o.cur);
  const inv = order.data.invoice_id ? await getRec<{ paid: number | null; status: string }>(env.DB, order.data.invoice_id, "invoice") : null;
  const pays = inv ? await listAll<{ amount: number; date: string; mode: string }>(env.DB, "payment", { parent: order.data.invoice_id, sort: "day" }) : [];
  const paid = pays.reduce((sum, p) => sum + p.data.amount, 0);
  const first = pays[0];
  const steps = stageSteps(order.data, today, true);
  const done = steps.filter((x) => x.state === "done" && x.key !== "delivered").length;
  const rateLine = q.locked ? `Your ${purityOf(order.data.purity).label} rate of ${money(q.rate)} a gram was locked on ${day(q.rate_date, today)}, when you paid the advance. The final bill uses that rate and the final weight.` : `This estimate is at ${q.rate_date === today ? "today's" : `the ${day(q.rate_date, today)}`} ${purityOf(order.data.purity).label} rate. Your rate is locked when you pay the advance; the final bill uses it and the final weight.`;
  const modeLabel = (k: string) => ({ upi: "by UPI", cash: "in cash", card: "by card", bank: "by bank transfer", cheque: "by cheque", old_gold: "in old gold", plan: "from your savings plan" })[k] ?? "";
  return {
    id: order.id,
    number: order.data.number,
    title: order.data.title,
    kind: order.data.kind,
    kind_label: optionLabel(ORDER_KINDS, order.data.kind),
    about: orderAbout(order.data, s),
    purity: order.data.purity,
    purity_label: purityOf(order.data.purity).label,
    weight_label: orderWeightLabel(order.data),
    due: order.data.due,
    due_label: day(order.data.due, today),
    status: order.data.status,
    status_label: optionLabel(ORDER_STATUSES, order.data.status),
    stage: order.data.stage,
    stage_label: stageLabel(order.data.stage),
    stages: steps,
    done,
    total: STAGES.length - 1,
    next_step: nextStep(order.data, users, today),
    design: await designView(env, order, today, o.days),
    money: {
      // Estimates are to the rupee; the lines are exact.
      estimate: m(Math.round(q.breakdown.total / 100) * 100),
      lines: lineViews(q.breakdown),
      gst: gstViews(q.breakdown),
      rate: { purity_label: purityOf(order.data.purity).label, per_gram: m(q.rate), locked: q.locked, date: q.rate_date, date_label: day(q.rate_date, today), text: rateLine },
      advance: { asked: m(order.data.advance ?? 0), paid: m(paid), date_label: first ? day(first.data.date, today) : "", mode_label: first ? modeLabel(first.data.mode) : "" },
      balance: m(Math.round(Math.max(0, q.breakdown.total - paid) / 100) * 100),
      note: order.data.stage === "delivered" ? "This is the final bill, at the final weight." : `The balance is due when you collect, worked out on the final weight. ${q.locked ? "Your rate is locked." : ""}`.trim(),
      rules_note: q.breakdown.total > s.pan_limit ? `Bills above ${moneyShort(s.pan_limit)} need your PAN, and we can't take ${moneyShort(s.cash_limit)} or more in cash on one bill.` : "",
    },
    team: await teamCards(env, s),
  };
}

// ---------- Repairs and plans ----------

export function repairView(r: Rec<Repair>, today: string): RepairView {
  const work = (r.data.work ?? []).map((w) => optionLabel(REPAIR_WORK, w));
  return {
    id: r.id,
    number: r.data.number,
    item: r.data.item,
    work: r.data.work ?? [],
    work_label: work.join(", "),
    received_label: day(r.data.received, today),
    ready_by: r.data.ready_by,
    ready_by_label: day(r.data.ready_by, today),
    status: r.data.status,
    status_label: optionLabel(REPAIR_STATUSES, r.data.status),
    quote: r.data.quote ? m(r.data.quote) : null,
    weight_in_label: r.data.weight_in ? gramsShort(r.data.weight_in) : "",
    weight_out_label: r.data.weight_out ? gramsShort(r.data.weight_out) : "",
  };
}

export function planView(p: Rec<Plan>, today: string): PlanView {
  const next = p.data.instalments.find((i) => !i.paid_on);
  const paidCount = p.data.instalments.filter((i) => i.paid_on).length;
  return {
    id: p.id,
    number: p.data.number,
    scheme: p.data.scheme,
    monthly: m(p.data.monthly),
    months: p.data.months,
    paid_count: paidCount,
    paid: m(planPaid(p.data)),
    bonus: m(p.data.bonus ?? 0),
    worth: m(p.data.status === "active" || !planComplete(p.data) ? p.data.monthly * p.data.months + (p.data.bonus ?? 0) : planWorth(p.data)),
    maturity: p.data.maturity,
    maturity_label: day(p.data.maturity, today),
    next: next && p.data.status === "active" ? { n: next.n, due: next.due, due_label: day(next.due, today), amount: m(p.data.monthly) } : null,
    status: p.data.status,
    status_label: optionLabel(PLAN_STATUSES, p.data.status),
    instalments: p.data.instalments.map((i) => ({ n: i.n, due: i.due, due_label: day(i.due, today), paid: !!i.paid_on, paid_label: i.paid_on ? `Paid ${day(i.paid_on, today)}` : i.due < today ? "Overdue" : "" })),
  };
}

export const purityKeys = (s: JewellerySettings): PurityKey[] => PURITIES.filter((p) => s.purities.includes(p.key)).map((p) => p.key);
