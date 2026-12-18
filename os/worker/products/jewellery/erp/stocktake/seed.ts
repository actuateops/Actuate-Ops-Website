// The stock checks' demo data, made after the stores': two finished checks
// of all stock at the main store in the last month (one where every piece
// was found, one with two pieces missing that turned up the next morning,
// as its note says, and a sold piece's tag scanned by mistake), and one
// check counting at the second store today, about two thirds scanned, with
// a piece from the main store among them. The expected lists are today's
// stock at each store, picked by tag, so every reset gives the same checks.
// Nothing else is changed.
import { addDays } from "../../../../../shared/dates.ts";
import { createRec, listAll } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { rng } from "../../../../seed/kit.ts";
import { day, netOf, usersOf } from "../../core.ts";
import { countsOf, expectedFor, owns, missingDetail, storesInUse, type ExpectedPiece, type ExtraScan, type SeenScan, type StockCheck, type StorePiece } from "./core.ts";

const U = { owner: "u_demo_owner", sales: "u_demo_sales", accounts: "u_demo_accounts" };

/** "2026-12-01T10:07": the start time plus a minute for every three scans. */
const clock = (date: string, start: string, i: number) => {
  const [h, m] = start.split(":").map(Number) as [number, number];
  const mins = h * 60 + m + Math.floor(i / 3);
  return `${date}T${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
};

const scans = (pieces: ExpectedPiece[], date: string, start: string, by: string): SeenScan[] => pieces.map((p, i) => ({ piece_id: p.piece_id, tag: p.tag, n: i + 1, at: clock(date, start, i), by }));

export async function seedStocktake(env: Env): Promise<void> {
  const today = todayOf(env);
  const d = (n: number) => addDays(today, n);
  const r = rng(4417);
  const stores = await storesInUse(env);
  const main = stores?.main?.id ?? "";
  const second = stores?.list.find((b) => b.id !== main && b.data.status !== "closed")?.id ?? "";
  const users = await usersOf(env);
  const at = await expectedFor(env, { branch: main, scope: "all", includeOut: false }, stores);
  if (!at.length) return;
  // A past check expects only what was in the catalogue by then.
  const added = new Map((await listAll(env.DB, "piece", { limit: 2000 })).map((p) => [p.id, p.created_at.slice(0, 10)]));
  const by = (date: string) => at.filter((p) => (added.get(p.piece_id) ?? "") <= date);
  const sold = (await listAll<StorePiece>(env.DB, "piece", { status: ["sold"], limit: 2000 })).sort((a, b) => a.data.tag.localeCompare(b.data.tag));

  // 1. Four weeks ago, after closing: everything found.
  {
    const date = d(-27);
    const expected = by(date);
    const seen = scans(expected, date, "20:45", U.owner);
    const data = { date, branch_id: main, scope: "all", expected, seen, extra: [] as ExtraScan[], counts: countsOf({ expected, seen, extra: [], counts: { include_out: false } }), started_by: U.owner, closed_at: clock(date, "20:45", seen.length + 3), note: "Month-end count after closing.", status: "closed" as const };
    await createRec(env.DB, "stockcheck", await finished(env, data, stores, users, U.owner), { quiet: true, today });
  }

  // 2. Nine days ago: two pieces not found on the night, both found the next morning; one sold piece's tag scanned.
  {
    const date = d(-9);
    const expected = by(date);
    const picks = new Set<number>();
    while (picks.size < Math.min(2, expected.length - 1)) picks.add(r.int(0, expected.length - 1));
    const missing = [...picks].map((i) => expected[i]!);
    const found = expected.filter((_p, i) => !picks.has(i));
    const seen = scans(found, date, "20:40", U.sales);
    const extra: ExtraScan[] = [];
    const s = sold[0];
    if (s) {
      const name = `${s.data.name} (${s.data.tag})`;
      extra.push({ code: s.data.tag, piece_id: s.id, tag: s.data.tag, name: s.data.name, category: s.data.category, purity: s.data.purity, net: netOf(s.data), why: "sold", why_text: `${name} was sold. Put it aside and check its bill.`, n: seen.length + 1, at: clock(date, "20:40", seen.length), by: U.sales });
    }
    const [a, b] = missing;
    const note = [
      "Count after closing.",
      a && b
        ? `${a.name} (${a.tag}) and ${b.name} (${b.tag}) weren't found on the night. Both were found the next morning, ${day(addDays(date, 1), today)}: ${a.name} in the locker drawer after cleaning, ${b.name} in the window display. Both are back in their places.`
        : "",
      s ? `${s.data.tag} was an old tag from a sold piece, left in the tray; it was thrown away.` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const data = { date, branch_id: main, scope: "all", expected, seen, extra, counts: countsOf({ expected, seen, extra, counts: { include_out: false } }), started_by: U.sales, closed_at: clock(date, "20:40", seen.length + 6), note, status: "closed" as const };
    await createRec(env.DB, "stockcheck", await finished(env, data, stores, users, U.sales), { quiet: true, today });
  }

  // 3. Today at the second store: about two thirds scanned, and a piece from the main store among them.
  if (stores && second) {
    const there = await expectedFor(env, { branch: second, scope: "all", includeOut: false }, stores);
    if (!there.length) return;
    const found = there.filter((_p, i) => i % 3 !== 2);
    const seen = scans(found, today, "11:10", U.sales);
    const visitor = at.find((p) => !there.some((x) => x.piece_id === p.piece_id));
    // The stray piece was scanned halfway through: the scans after it take the next numbers.
    const half = Math.ceil(seen.length / 2);
    for (const x of seen) if (x.n > half) x.n += 1;
    const extra: ExtraScan[] = visitor
      ? [{ code: visitor.tag, piece_id: visitor.piece_id, tag: visitor.tag, name: visitor.name, category: visitor.category, purity: visitor.purity, net: visitor.net, why: "other_store", why_text: `${visitor.name} (${visitor.tag}) belongs to ${owns(stores.byId.get(main)?.data.name ?? "the main store")} stock. Put it aside to go back, or send it here on a transfer.`, n: half + 1, at: clock(today, "11:10", half), by: U.sales }]
      : [];
    await createRec<StockCheck>(env.DB, "stockcheck", { date: today, branch_id: second, scope: "all", expected: there, seen, extra, counts: countsOf({ expected: there, seen, extra, counts: { include_out: false } }), started_by: U.sales, closed_at: "", note: "", status: "open" }, { quiet: true, today });
  }
}

/** A finished check keeps its missing list, as finishing one does (without the "Needs a person" item: these were dealt with). */
async function finished(env: Env, data: Omit<StockCheck, "number">, stores: Awaited<ReturnType<typeof storesInUse>>, users: Awaited<ReturnType<typeof usersOf>>, by: string): Promise<Record<string, unknown>> {
  const list = await missingDetail(env, { id: "", data: { ...data, number: "" } } as Parameters<typeof missingDetail>[1], stores, users, `${data.date}T23:59:59Z`);
  return { ...data, counts: { ...data.counts, missing_list: list, finished_by: by } };
}
