// Accounts' demo data, made after the studio's own and the other modules'
// (stores, the shop and purchases exist): a cash close for most open days
// of the last 30 at Banjara Hills, and at Jubilee Hills when it exists.
// Each close's cash comes from the day's real records, the way the page
// works it out; the count matches it on most days, with two small
// differences and one of ₹1,850 short with a note, which is in "Needs a
// person". Yesterday is always closed, so today's opening is suggested.
// Only adds records. Deterministic: the same days and differences every
// reset, shifted to today.
import { addDays } from "../../../../../shared/dates.ts";
import { closeSums } from "../../../../../shared/products/jewellery/ledger.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { queueItem } from "../../../../messaging.ts";
import { Batch, rng, stamp } from "../../../../seed/kit.ts";
import { day, openOn, settingsOf } from "../../core.ts";
import { branchesOn, storesOf, type Stores } from "../branches/stores.ts";
import { closeId, dayCash } from "./close.ts";
import { dayBookEntries, SHOW_ALL } from "./daybook.ts";
import { money } from "../../../../../shared/format.ts";

const U = { owner: "u_demo_owner", accounts: "u_demo_accounts" };
const R = (rupees: number) => rupees * 100;

/** Days back, store ("main" or "second"), the difference in rupees and the note. */
const DIFFS: [number, "main" | "second", number, string][] = [
  [12, "main", -120, "₹120 short. Small change given on the morning's repair collections, counted twice."],
  [6, "second", 50, "₹50 over. Probably change a customer didn't wait for."],
  [9, "main", -1850, "Counted twice, ₹1,850 short. Checking the afternoon's cash bills against their receipts and the drawer slips."],
];

export async function seedLedger(env: Env): Promise<void> {
  const today = todayOf(env);
  const s = await settingsOf(env);
  const r = rng(7311);
  const all = await storesOf(env);
  const stores: Stores | null = (await branchesOn(env)) && all.list.length >= 2 ? all : null;
  const main = stores?.main?.id ?? "";
  const second = stores ? (stores.list.find((b) => b.id !== main && b.data.status !== "closed")?.id ?? "") : "";
  const from = addDays(today, -30);
  const to = addDays(today, -1);
  const entries = await dayBookEntries(env, { from, to, show: SHOW_ALL, stores });
  const places: { key: "main" | "second"; store: string; float: number; by: string[]; skip: number }[] = [{ key: "main", store: main, float: R(20_000), by: [U.accounts, U.owner], skip: 2 }];
  if (second) places.push({ key: "second", store: second, float: R(15_000), by: [U.owner, U.accounts], skip: 3 });
  const b = new Batch();
  const sums: { id: string; expected: number; difference: number }[] = [];
  const alerts: { id: string; date: string; store: string; expected: number; counted: number; difference: number; note: string }[] = [];
  // A difference's day, moved back to the nearest day the studio was open (its weekly closed day moves with today).
  const diffDay = (back: number): string => {
    let d = addDays(today, -back);
    for (let i = 0; i < 7 && !openOn(s.hours, d); i++) d = addDays(d, -1);
    return d;
  };
  for (const p of places) {
    const open: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) if (openOn(s.hours, d)) open.push(d);
    // A few open days weren't closed in the app (never yesterday, never a day with a difference).
    const keep = new Set(open);
    const fixed = new Set(DIFFS.filter((x) => x[1] === p.key).map((x) => diffDay(x[0])));
    const choices = open.filter((d) => d !== to && !fixed.has(d));
    for (let i = 0; i < p.skip && choices.length; i++) keep.delete(choices.splice(r.int(0, choices.length - 1), 1)[0]!);
    let opening = p.float;
    for (const date of open) {
      if (!keep.has(date)) continue;
      const cash = dayCash(entries, date, p.store);
      const diff = DIFFS.find((x) => x[1] === p.key && diffDay(x[0]) === date);
      const expected = opening + cash.cash_in - cash.cash_out;
      const counted = Math.max(0, expected + (diff ? R(diff[2]) : 0));
      const c = closeSums({ opening, cash_in: cash.cash_in, cash_out: cash.cash_out, counted });
      const id = closeId(date, p.store);
      b.add("dayclose", { date, branch_id: p.store, opening, cash_in: cash.cash_in, cash_out: cash.cash_out, expected: Math.max(0, c.expected), counted, difference: 0, by_mode: { modes: cash.takings, paid_out_recorded: cash.cash_out, paid_out_other: 0 }, closed_by: p.by[open.indexOf(date) % 2]!, note: diff?.[3] ?? "" }, { id, at: stamp(date, p.key === "main" ? "20:40" : "21:05") });
      sums.push({ id, expected: c.expected, difference: c.difference });
      if (c.alert) alerts.push({ id, date, store: p.store, expected: c.expected, counted, difference: c.difference, note: diff?.[3] ?? "" });
      opening = counted;
    }
  }
  await b.save(env.DB);
  const stmts = sums.map((x) => env.DB.prepare("UPDATE records SET data = json_set(data, '$.expected', ?, '$.difference', ?), amount = ? WHERE id = ? AND entity = 'dayclose'").bind(x.expected, x.difference, x.difference, x.id));
  for (let i = 0; i < stmts.length; i += 60) await env.DB.batch(stmts.slice(i, i + 60));
  for (const a of alerts) {
    const where = stores ? ` at ${stores.byId.get(a.store)?.data.name ?? "the store"}` : "";
    const words = a.difference < 0 ? `${money(-a.difference)} short` : `${money(a.difference)} over`;
    await queueItem(env.DB, { kind: "follow_up", title: `Cash${where} was ${words} on ${day(a.date, today)}`, detail: `Expected ${money(a.expected)}, counted ${money(a.counted)}. Note: ${a.note} Check the day's bills, cash paid out and the count, then mark this done.`, entity: "dayclose", entity_id: a.id, payload: { module: "ledger", task: "cash_difference" } });
  }
}
