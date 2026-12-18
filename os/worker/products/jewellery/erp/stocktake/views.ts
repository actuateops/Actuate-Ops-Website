// What the stock check pages show: a check as a row (the list, the open
// check's card), a check in full (the counting screen and the results),
// and the pieces to print tags for. Tags never carry a price or a cost:
// customers see them.
import type { Rec } from "../../../../../shared/schema.ts";
import { optionLabel } from "../../../../../shared/schema.ts";
import { STOCKCHECK_STATUSES } from "../../../../../shared/products/jewellery/erp.ts";
import { CATEGORIES, LOCATIONS } from "../../../../../shared/products/jewellery/entities.ts";
import { grams, purityLabel } from "../../../../../shared/products/jewellery/pricing.ts";
import { addDays } from "../../../../../shared/dates.ts";
import { listAll } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { at, day, netOf, userName, type UserLite } from "../../core.ts";
import type { Stores, StoreLite } from "../branches/stores.ts";
import { categoryLabel, countsOf, readCode, scopeLabel, touchedWords, type ExtraScan, type StockCheck, type StorePiece } from "./core.ts";

export interface CheckRow {
  id: string;
  number: string;
  date: string;
  date_label: string;
  store: StoreLite | null;
  scope: string;
  scope_label: string;
  include_out: boolean;
  status: string;
  status_label: string;
  started_by: string;
  closed_label: string;
  counts: { expected: number; seen: number; missing: number; extra: number };
}

export function checkRow(c: Rec<StockCheck>, stores: Stores | null, users: UserLite[], today: string): CheckRow {
  const d = c.data;
  const n = d.status === "open" ? countsOf(d) : d.counts;
  return {
    id: c.id,
    number: d.number,
    date: d.date,
    date_label: day(d.date, today),
    store: stores ? stores.lite(d.branch_id) : null,
    scope: d.scope,
    scope_label: scopeLabel(d.scope),
    include_out: !!d.counts?.include_out,
    status: d.status,
    status_label: optionLabel(STOCKCHECK_STATUSES, d.status),
    started_by: userName(users, d.started_by),
    closed_label: d.closed_at ? at(d.closed_at, today) : "",
    counts: { expected: n.expected, seen: n.seen, missing: n.missing, extra: n.extra },
  };
}

const extraView = (x: ExtraScan, users: UserLite[], today: string) => ({
  n: x.n,
  code: x.code,
  piece_id: x.piece_id,
  tag: x.tag,
  name: x.name,
  category_label: x.category ? categoryLabel(x.category) : "",
  purity_label: purityLabel(x.purity),
  net_label: x.piece_id ? grams(x.net) : "",
  why: x.why,
  why_text: x.why_text,
  at_label: at(x.at, today),
  by: userName(users, x.by),
});

/** A check in full: counts by category, what's still to find (or was missing), the scans not expected, the latest scans. */
export function checkDetail(c: Rec<StockCheck>, stores: Stores | null, users: UserLite[], today: string, rights: { edit: boolean }) {
  const d = c.data;
  const row = checkRow(c, stores, users, today);
  const counts = d.status === "open" ? countsOf(d) : d.counts;
  const seen = new Set(d.seen.map((s) => s.piece_id));
  const missing =
    d.status === "closed" && d.counts.missing_list
      ? d.counts.missing_list.map((m) => ({ piece_id: m.piece_id, tag: m.tag, name: m.name, category: m.category, category_label: categoryLabel(m.category), purity_label: purityLabel(m.purity), net_label: grams(m.net), place: m.last_place, touched: touchedWords(m, today) }))
      : d.expected
          .filter((e) => !seen.has(e.piece_id))
          .map((e) => ({ piece_id: e.piece_id, tag: e.tag, name: e.name, category: e.category, category_label: categoryLabel(e.category), purity_label: purityLabel(e.purity), net_label: grams(e.net), place: e.location_note || optionLabel(LOCATIONS, e.location), touched: "" }));
  const byExpected = new Map(d.expected.map((e) => [e.piece_id, e]));
  const recent = [
    ...d.seen.map((s) => {
      const e = byExpected.get(s.piece_id);
      return { n: s.n, kind: "found" as const, tag: s.tag, name: e?.name ?? "", detail: e ? `${purityLabel(e.purity)} · ${grams(e.net)}` : "", at_label: at(s.at, today), by: userName(users, s.by) };
    }),
    ...d.extra.map((x) => ({ n: x.n, kind: "extra" as const, tag: x.tag || x.code, name: x.name, detail: x.why_text, at_label: at(x.at, today), by: userName(users, x.by) })),
  ]
    .sort((a, b) => b.n - a.n)
    .slice(0, 8);
  const open = d.status === "open";
  return {
    check: row,
    note: d.note,
    by_category: counts.by_category.map((x) => ({ ...x, missing: x.expected - x.seen })),
    missing,
    extra: [...d.extra].sort((a, b) => b.n - a.n).map((x) => extraView(x, users, today)),
    recent,
    last_scan: recent[0] ? { tag: recent[0].tag, name: recent[0].name } : null,
    finished_by: d.counts.finished_by ? userName(users, d.counts.finished_by) : "",
    can_scan: open && rights.edit,
    can_finish: open && rights.edit,
    can_cancel: open && rights.edit,
  };
}

export type CheckDetail = ReturnType<typeof checkDetail>;

// ---------- Pieces for tags ----------

export interface TagPiece {
  id: string;
  tag: string;
  name: string;
  category: string;
  category_label: string;
  purity: string;
  purity_label: string;
  gross: number;
  gross_label: string;
  net: number;
  net_label: string;
  huid: string;
  store: StoreLite | null;
  added: string;
}

export type TagPick = "all" | "store" | "category" | "week" | "tags";

/** The pieces to print tags for: all in stock, at a store, in a category, added in the last seven days, or typed tags or HUIDs. */
export async function tagPieces(env: Env, o: { pick: TagPick; store: string; category: string; codes: string }, stores: Stores | null): Promise<{ items: TagPiece[]; not_found: { code: string; why: string }[] }> {
  const today = todayOf(env);
  const view = (p: Rec<StorePiece>): TagPiece => ({
    id: p.id,
    tag: p.data.tag,
    name: p.data.name,
    category: p.data.category,
    category_label: categoryLabel(p.data.category),
    purity: p.data.purity,
    purity_label: purityLabel(p.data.purity),
    gross: p.data.gross,
    gross_label: grams(p.data.gross),
    net: netOf(p.data),
    net_label: grams(netOf(p.data)),
    huid: (p.data.huid ?? "").toUpperCase(),
    store: stores ? stores.lite(p.data.branch_id) : null,
    added: p.created_at.slice(0, 10),
  });
  const byTag = (a: TagPiece, b: TagPiece) => a.tag.localeCompare(b.tag);
  if (o.pick === "tags") {
    const codes = [...new Set(o.codes.split(/[\s,;]+/).filter(Boolean).slice(0, 200).map((c) => { try { return readCode(c); } catch { return ""; } }).filter(Boolean))];
    if (!codes.length) return { items: [], not_found: [] };
    const all = await listAll<StorePiece>(env.DB, "piece", { limit: 2000 });
    const items: TagPiece[] = [];
    const notFound: { code: string; why: string }[] = [];
    for (const code of codes) {
      const p = all.find((x) => x.data.tag.toUpperCase() === code) ?? all.find((x) => (x.data.huid ?? "").toUpperCase() === code);
      if (!p) notFound.push({ code, why: "No piece has this tag or HUID." });
      else if (p.data.status === "sold") notFound.push({ code, why: `${p.data.name} (${p.data.tag}) is sold.` });
      else if (!items.some((x) => x.id === p.id)) items.push(view(p));
    }
    return { items, not_found: notFound };
  }
  const pieces = await listAll<StorePiece>(env.DB, "piece", { status: ["in_stock", "reserved"], limit: 2000 });
  const weekAgo = addDays(today, -6);
  const items = pieces
    .filter((p) => o.pick !== "store" || !stores || stores.of(p.data.branch_id) === o.store)
    .filter((p) => o.pick !== "category" || p.data.category === o.category)
    .filter((p) => o.pick !== "week" || p.created_at.slice(0, 10) >= weekAgo)
    .map(view)
    .sort(byTag);
  return { items, not_found: [] };
}

export const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c.value, label: c.label }));
