// The metal ledger: grams in and out by purity for a date range, from the
// records. In: bullion bought, old gold taken in (its weight at the purity
// it tested at, with its pure gold as tested), pieces bought from
// suppliers, pieces tagged into the catalogue by hand, and metal back from
// craftsmen (the finished metal less stones, plus any metal returned). Out:
// metal issued to craftsmen, pieces sold (net weight; job work on a
// customer's own metal is left out) and metal given to suppliers. Opening
// is everything before the range, so opening + in − out = closing.
// Repairs are the customer's metal, so their job work is left out.
// Beside it: what craftsmen hold at the end of the range, the wastage
// allowed and any shortfall on jobs back in the range, and metal owed to
// suppliers today.
import { localNow } from "../../../../../shared/dates.ts";
import { grams, isPurity, PURITY_KEYS, purityOf, type PurityKey } from "../../../../../shared/products/jewellery/pricing.ts";
import { fineOf, metalLedger, METAL_IN, METAL_OUT, type MetalMove } from "../../../../../shared/products/jewellery/ledger.ts";
import type { Rec } from "../../../../../shared/schema.ts";
import { listAll } from "../../../../db.ts";
import { todayOf, tzOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import type { Inv } from "../../../../billing.ts";
import { netOf, type Job, type OldGold, type Piece, type Sale } from "../../core.ts";
import { jobShort } from "../../work.ts";
import { metalGivenOf, metalOwedOn, RECEIVED, type Purchase, type Supplier } from "../purchases/core.ts";
import type { Show } from "./daybook.ts";

export interface MetalShow extends Show {
  oldgold: boolean;
  catalogue: boolean;
}

const BILLED = ["issued", "part_paid", "paid"];

/** Every metal movement the records hold, up to `to`. */
export async function metalMoves(env: Env, to: string, show: MetalShow): Promise<{ moves: MetalMove[]; jobs: Job[]; jobRecs: Rec<Job>[] }> {
  const tz = tzOf(env);
  const moves: MetalMove[] = [];
  const add = (date: string | null | undefined, purity: unknown, kind: MetalMove["kind"], weight: number | null | undefined, fine?: number) => {
    if (!date || date > to || !isPurity(purity) || !weight || weight <= 0) return;
    moves.push({ date, purity, kind, weight: Math.round(weight), ...(fine !== undefined ? { fine } : {}) });
  };
  if (show.purchases) {
    for (const b of await listAll<Purchase>(env.DB, "purchase", { status: RECEIVED, to })) {
      if (b.data.kind === "bullion") for (const l of b.data.lines) add(b.data.date, l.purity, "bullion", l.net ?? l.gross);
      if (b.data.kind === "finished") for (const l of b.data.lines) add(b.data.date, l.purity, "purchased", l.net ?? l.gross);
      for (const g of metalGivenOf(b.data)) add(g.date, g.purity, "to_suppliers", g.weight);
    }
  }
  if (show.oldgold) {
    for (const o of await listAll<OldGold>(env.DB, "oldgold", { notStatus: ["cancelled"], to }))
      for (const i of o.data.items ?? []) {
        if (!isPurity(i.purity)) continue;
        const net = Math.max(0, Math.round(i.gross) - Math.max(0, Math.round(i.less ?? 0)));
        const fineness = i.fineness && i.fineness > 0 && i.fineness <= 999 ? i.fineness : purityOf(i.purity).fineness;
        add(o.data.date, i.purity, "old_gold", net, Math.round((net * fineness) / 1000));
      }
  }
  if (show.catalogue) {
    // Pieces tagged by hand (not from a purchase), on the day they were added.
    for (const p of await listAll<Piece & { purchase_id?: string }>(env.DB, "piece", {})) {
      if (p.data.purchase_id) continue;
      add(localNow(tz, new Date(p.created_at)).date, p.data.purity, "tagged", netOf(p.data));
    }
  }
  let jobRecs: Rec<Job>[] = [];
  if (show.craftsmen) {
    jobRecs = (await listAll<Job>(env.DB, "job", { notStatus: ["cancelled"] })).filter((j) => !j.data.repair_id);
    for (const j of jobRecs) {
      add(j.data.issued, j.data.purity, "to_craftsmen", j.data.metal_issued);
      if (j.data.status !== "issued" && j.data.received_weight) add(j.data.received_on, j.data.purity, "from_craftsmen", j.data.received_weight - (j.data.stones_set ?? 0) + (j.data.metal_returned ?? 0));
    }
  }
  if (show.billing) {
    const sales = await listAll<Sale>(env.DB, "sale", { to });
    const bills = new Map((await listAll<Inv>(env.DB, "invoice", { status: BILLED, to })).map((b) => [b.id, new Set((b.data.items ?? []).map((r) => r.id))]));
    for (const s of sales) {
      if (s.data.own_metal || !bills.get(s.data.invoice_id)?.has(s.id)) continue;
      add(s.data.date, s.data.purity, "sold", s.data.net);
    }
  }
  return { moves, jobs: jobRecs.map((j) => j.data), jobRecs };
}

/** The metal ledger for a date range, with craftsmen's and suppliers' metal. */
export async function metalView(env: Env, o: { from: string; to: string; show: MetalShow }) {
  const { from, to, show } = o;
  const { moves, jobRecs } = await metalMoves(env, to, show);
  const rows = metalLedger(moves, from, to).map((r) => ({
    ...r,
    opening_label: grams(r.opening),
    in_label: grams(r.in),
    out_label: grams(r.out),
    closing_label: grams(r.closing),
    closing_fine_label: grams(r.closing_fine),
    in_lines: METAL_IN.filter((k) => r.in_by[k.kind]).map((k) => ({ kind: k.kind, label: k.label, weight: r.in_by[k.kind]!, weight_label: grams(r.in_by[k.kind]!) })),
    out_lines: METAL_OUT.filter((k) => r.out_by[k.kind]).map((k) => ({ kind: k.kind, label: k.label, weight: r.out_by[k.kind]!, weight_label: grams(r.out_by[k.kind]!) })),
  }));
  const gold = rows.filter((r) => r.metal === "gold");
  const fine = { opening: gold.reduce((s, r) => s + fineOf(r.purity, r.opening), 0), closing: gold.reduce((s, r) => s + r.closing_fine, 0), old_gold: gold.reduce((s, r) => s + r.old_gold_fine, 0) };

  // Craftsmen at the end of the range: metal on jobs not back by then, and shortfalls on jobs back by then.
  const held = new Map<string, { craftsman_id: string; name: string; by: Partial<Record<PurityKey, number>>; short: Partial<Record<PurityKey, number>>; open: number }>();
  let allowed = 0;
  let shortInRange = 0;
  const wastage: { purity: PurityKey; allowed: number; short: number }[] = [];
  for (const j of jobRecs) {
    const d = j.data;
    if (!isPurity(d.purity) || !d.issued || d.issued > to) continue;
    const back = d.status !== "issued" && !!d.received_on && d.received_on <= to;
    const h = held.get(d.craftsman_id) ?? { craftsman_id: d.craftsman_id, name: d.craftsman_name, by: {}, short: {}, open: 0 };
    if (!back) {
      h.by[d.purity] = (h.by[d.purity] ?? 0) + d.metal_issued;
      h.open += 1;
    } else {
      const s = jobShort(d);
      if (s > 0) h.short[d.purity] = (h.short[d.purity] ?? 0) + s;
      if (d.received_on! >= from) {
        const finished = (d.received_weight ?? 0) - (d.stones_set ?? 0);
        const lost = Math.max(0, d.metal_issued - finished - (d.metal_returned ?? 0));
        const ok = Math.min(lost, Math.round((d.metal_issued * (d.wastage ?? 0)) / 100));
        allowed += fineOf(d.purity, ok);
        shortInRange += fineOf(d.purity, s);
        const w = wastage.find((x) => x.purity === d.purity) ?? (wastage.push({ purity: d.purity, allowed: 0, short: 0 }), wastage[wastage.length - 1]!);
        w.allowed += ok;
        w.short += s;
      }
    }
    held.set(d.craftsman_id, h);
  }
  const craftsmen = [...held.values()]
    .map((h) => {
      const purities = PURITY_KEYS.filter((k) => (h.by[k] ?? 0) + (h.short[k] ?? 0) > 0).map((k) => ({ purity: k, label: purityOf(k).label, out: h.by[k] ?? 0, short: h.short[k] ?? 0, total: (h.by[k] ?? 0) + (h.short[k] ?? 0), total_label: grams((h.by[k] ?? 0) + (h.short[k] ?? 0)) }));
      const fineGold = purities.filter((p) => purityOf(p.purity).metal === "gold").reduce((s, p) => s + fineOf(p.purity, p.total), 0);
      return { craftsman_id: h.craftsman_id, name: h.name, open: h.open, purities, fine_gold: fineGold, fine_gold_label: grams(fineGold) };
    })
    .filter((h) => h.purities.length)
    .sort((a, b) => b.fine_gold - a.fine_gold);

  // Suppliers: bullion on metal terms not yet given back, today.
  let suppliers: { supplier_id: string; name: string; metal: { purity: PurityKey; label: string; weight: number; weight_label: string }[] }[] = [];
  if (show.purchases) {
    const [bills, sups] = await Promise.all([listAll<Purchase>(env.DB, "purchase", { status: RECEIVED }), listAll<Supplier>(env.DB, "supplier", { sort: "title" })]);
    suppliers = sups
      .map((s) => {
        const owed: Partial<Record<PurityKey, number>> = {};
        for (const b of bills.filter((x) => x.data.supplier_id === s.id)) for (const [k, v] of Object.entries(metalOwedOn(b.data)) as [PurityKey, number][]) owed[k] = (owed[k] ?? 0) + v;
        return { supplier_id: s.id, name: s.data.name, metal: PURITY_KEYS.filter((k) => (owed[k] ?? 0) !== 0).map((k) => ({ purity: k, label: purityOf(k).label, weight: owed[k]!, weight_label: grams(owed[k]!) })) };
      })
      .filter((s) => s.metal.length);
  }
  return {
    from,
    to,
    today: todayOf(env),
    rows,
    fine: { ...fine, opening_label: grams(fine.opening), closing_label: grams(fine.closing), old_gold_label: grams(fine.old_gold) },
    wastage: { rows: wastage.map((w) => ({ ...w, label: purityOf(w.purity).label, allowed_label: grams(w.allowed), short_label: grams(w.short) })), allowed_fine: allowed, short_fine: shortInRange, allowed_fine_label: grams(allowed), short_fine_label: grams(shortInRange) },
    craftsmen,
    suppliers,
    parts: { purchases: show.purchases, oldgold: show.oldgold, craftsmen: show.craftsmen, billing: show.billing, catalogue: show.catalogue },
  };
}
