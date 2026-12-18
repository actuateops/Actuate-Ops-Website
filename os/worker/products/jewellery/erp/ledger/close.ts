// The cash close: at the end of a day the team counts the cash in the
// drawer. Expected cash is the opening (yesterday's count, unless the team
// says otherwise) plus the cash taken that day, less the cash paid out:
// what the records show (cash to suppliers, cash refunds) plus anything
// else the team paid from the drawer. The difference is kept on a "day's
// close" with who closed it, and more than ₹500 either way goes to "Needs
// a person". One close a day for each store.
import { addDays } from "../../../../../shared/dates.ts";
import { money } from "../../../../../shared/format.ts";
import { closeSums, DAYBOOK_MODES, dayBookTotals, type CloseSums, type DayBookEntry } from "../../../../../shared/products/jewellery/ledger.ts";
import type { Rec } from "../../../../../shared/schema.ts";
import { createRec, getRec, listAll, mustGet } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad, HttpError } from "../../../../http.ts";
import { queueItem } from "../../../../messaging.ts";
import { day, usersOf, userName, type UserLite } from "../../core.ts";
import type { Stores } from "../branches/stores.ts";
import { dayBookEntries, isDay, type Show } from "./daybook.ts";

export interface DayClose {
  date: string;
  branch_id: string;
  opening: number;
  cash_in: number;
  cash_out: number;
  expected: number;
  counted: number;
  difference: number;
  by_mode: { modes?: Record<string, number>; paid_out_recorded?: number; paid_out_other?: number } | null;
  closed_by: string;
  note: string;
}

/** A close's store: its own (the main store's when it has none) when stores are shown, else "". */
export const closeStore = (stores: Stores | null, c: Rec<DayClose>) => (stores ? stores.of(c.data.branch_id) : "");

/** The one id a store's close for a day can have, so a second close for the same day can't be made. */
export const closeId = (date: string, store: string) => `dc_${date.replace(/-/g, "")}_${(store || "all").replace(/[^A-Za-z0-9_]/g, "").slice(0, 40)}`;

/** What the records say for a day at a store: cash taken, cash paid out, and the takings by way of paying. */
export function dayCash(entries: DayBookEntry[], date: string, store: string) {
  const mine = entries.filter((e) => e.date === date && (!store || e.store === store));
  const cash = mine.filter((e) => e.mode === "cash");
  const takings: Record<string, number> = {};
  for (const e of mine) if (e.dir === "in") takings[e.mode] = (takings[e.mode] ?? 0) + e.amount;
  return {
    cash_in: cash.filter((e) => e.dir === "in").reduce((s, e) => s + e.amount, 0),
    cash_out: cash.filter((e) => e.dir === "out").reduce((s, e) => s + e.amount, 0),
    takings,
    cash_lines: cash,
    totals: dayBookTotals(mine),
  };
}

/** Every close so far, newest first. */
export const allCloses = (env: Env) => listAll<DayClose>(env.DB, "dayclose", { sort: "-day" });

/** The counted cash of the store's last close before `date`: the suggested opening. */
export function lastClose(closes: Rec<DayClose>[], stores: Stores | null, store: string, date: string): Rec<DayClose> | null {
  return closes.filter((c) => c.data.date < date && closeStore(stores, c) === store).sort((a, b) => b.data.date.localeCompare(a.data.date))[0] ?? null;
}

/** Keeps the expected cash and the difference exactly as worked out (either can be below zero, which a money field won't take on its own). */
async function setSums(env: Env, id: string, s: CloseSums): Promise<void> {
  await env.DB.prepare("UPDATE records SET data = json_set(data, '$.expected', ?, '$.difference', ?), amount = ? WHERE id = ? AND entity = 'dayclose'").bind(s.expected, s.difference, s.difference, id).run();
}

const short = (d: number) => (d < 0 ? `${money(-d)} short` : `${money(d)} over`);

export interface CloseInput {
  date?: unknown;
  store?: unknown;
  opening?: unknown;
  paid_out_other?: unknown;
  counted?: unknown;
  note?: unknown;
}

const paise = (v: unknown, label: string, field: string, required = true): number => {
  if (v === undefined || v === null || v === "") {
    if (required) throw bad(`Enter the ${label}.`, field);
    return 0;
  }
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 100_000_000_000) throw bad(`The ${label} must be whole paise, not less than nothing.`, field);
  return n;
};

/** Closes a day at a store. Throws 409 when it's already closed. */
export async function closeDay(env: Env, b: CloseInput, o: { stores: Stores | null; show: Show; by: string; storeName?: string; seedNote?: boolean }): Promise<{ close: Rec<DayClose>; sums: CloseSums; queued: boolean }> {
  const today = todayOf(env);
  if (!isDay(b.date)) throw bad("Choose the day you're closing.", "date");
  const date = b.date;
  if (date > today) throw bad("A day can't be closed before it happens.", "date");
  const stores = o.stores;
  let store = "";
  if (stores) {
    store = typeof b.store === "string" && b.store ? b.store : (stores.main?.id ?? "");
    if (!stores.byId.has(store)) throw bad("Choose the store you're closing.", "store");
  }
  const closes = await allCloses(env);
  const id = closeId(date, store);
  const existing = closes.find((c) => c.data.date === date && closeStore(stores, c) === store) ?? (await getRec<DayClose>(env.DB, id, "dayclose"));
  if (existing) throw new HttpError(409, `${day(date, today)} is already closed${stores ? ` at ${stores.byId.get(store)?.data.name ?? "this store"}` : ""}. One close a day.`);
  const counted = paise(b.counted, "cash counted", "counted");
  const prev = lastClose(closes, stores, store, date);
  const opening = b.opening === undefined || b.opening === null || b.opening === "" ? (prev?.data.counted ?? 0) : paise(b.opening, "cash at the start", "opening");
  const other = paise(b.paid_out_other, "other cash paid out", "paid_out_other", false);
  const entries = await dayBookEntries(env, { from: date, to: date, show: o.show, stores });
  const cash = dayCash(entries, date, store);
  const sums = closeSums({ opening, cash_in: cash.cash_in, cash_out: cash.cash_out + other, counted });
  const note = String(b.note ?? "").trim().slice(0, 1000);
  if (sums.alert && note.length < 3) throw bad(`The count is ${short(sums.difference)}. Add a note saying what you know about it before closing.`, "note");
  await createRec(env.DB, "dayclose", { date, branch_id: store, opening, cash_in: cash.cash_in, cash_out: sums.cash_out, expected: Math.max(0, sums.expected), counted, difference: 0, by_mode: { modes: cash.takings, paid_out_recorded: cash.cash_out, paid_out_other: other }, closed_by: o.by, note }, { user: o.by, id, today, quiet: o.seedNote });
  await setSums(env, id, sums);
  let queued = false;
  if (sums.alert) {
    const where = stores ? ` at ${stores.byId.get(store)?.data.name ?? "the store"}` : "";
    await queueItem(env.DB, { kind: "follow_up", title: `Cash${where} was ${short(sums.difference)} on ${day(date, today)}`, detail: `Expected ${money(sums.expected)}, counted ${money(counted)}. Note: ${note}. Check the day's bills, cash paid out and the count, then mark this done.`, entity: "dayclose", entity_id: id, payload: { module: "ledger", task: "cash_difference" } });
    queued = true;
  }
  return { close: await mustGet<DayClose>(env.DB, id, "dayclose"), sums, queued };
}

/** A close as the page shows it. */
export function closeRow(c: Rec<DayClose>, stores: Stores | null, users: UserLite[], today: string) {
  const d = c.data;
  const store = closeStore(stores, c);
  return {
    id: c.id,
    date: d.date,
    date_label: day(d.date, today),
    store,
    store_name: store && stores ? (stores.byId.get(store)?.data.name ?? "") : "",
    opening: d.opening,
    cash_in: d.cash_in,
    cash_out: d.cash_out,
    expected: d.expected,
    counted: d.counted,
    difference: d.difference,
    alert: Math.abs(d.difference) > 50_000,
    closed_by: userName(users, d.closed_by),
    closed_at: c.created_at,
    note: d.note,
    paid_out_recorded: d.by_mode?.paid_out_recorded ?? null,
    paid_out_other: d.by_mode?.paid_out_other ?? null,
  };
}

/** The close page for a day and store: the day's cash from the records, the suggested opening, the close if made, and the last 30 days. */
export async function closeView(env: Env, o: { date: string; stores: Stores | null; store: string; show: Show }) {
  const today = todayOf(env);
  const { stores, date } = o;
  const store = stores ? o.store || (stores.main?.id ?? "") : "";
  const [closes, users, entries] = await Promise.all([allCloses(env), usersOf(env), dayBookEntries(env, { from: date, to: date, show: o.show, stores })]);
  const cash = dayCash(entries, date, store);
  const mine = closes.filter((c) => closeStore(stores, c) === store);
  const done = mine.find((c) => c.data.date === date) ?? null;
  const prev = lastClose(closes, stores, store, date);
  const since = addDays(today, -29);
  const recent = mine.filter((c) => c.data.date >= since).sort((a, b) => b.data.date.localeCompare(a.data.date));
  return {
    date,
    date_label: day(date, today),
    today,
    store,
    store_name: store && stores ? (stores.byId.get(store)?.data.name ?? "") : "",
    cash_in: cash.cash_in,
    paid_out_recorded: cash.cash_out,
    takings: DAYBOOK_MODES.filter((m) => cash.takings[m.value]).map((m) => ({ mode: m.value, label: m.label, amount: cash.takings[m.value]! })),
    cash_lines: cash.cash_lines.sort((a, b) => a.at.localeCompare(b.at)),
    suggested_opening: prev?.data.counted ?? 0,
    suggested_from: prev ? { date: prev.data.date, date_label: day(prev.data.date, today) } : null,
    close: done ? closeRow(done, stores, users, today) : null,
    recent: recent.map((c) => closeRow(c, stores, users, today)),
    recent_stats: { days: recent.length, alerts: recent.filter((c) => Math.abs(c.data.difference) > 50_000).length, net: recent.reduce((s, c) => s + c.data.difference, 0) },
  };
}
