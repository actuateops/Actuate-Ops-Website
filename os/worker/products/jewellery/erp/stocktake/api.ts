// Stock checks and tags in the back office (under /api/jewellery/stocktake/).
// Seeing checks and printing tags needs "stocktake" at "view" (Owner,
// Sales, Accounts); starting, scanning, undoing, finishing and cancelling
// need "edit" (Owner, Sales). Craftsmen have none of it. Nothing here
// carries a price or a cost.
import { Hono } from "hono";
import { plural } from "../../../../../shared/format.ts";
import { listAll, mustGet } from "../../../../db.ts";
import { can, need, todayOf, type AppEnv, type Ctx } from "../../../../context.ts";
import { body } from "../../../../http.ts";
import { usersOf } from "../../core.ts";
import { cancelCheck, countsOf, finishCheck, scanCode, startCheck, storesInUse, undoLast, type StockCheck } from "./core.ts";
import { CATEGORY_OPTIONS, checkDetail, checkRow, tagPieces, type TagPick } from "./views.ts";

export const stocktakeApi = new Hono<AppEnv>();

/**
 * Stores, when the install uses them (the stores module on and two stores
 * or more): then each check counts one store. A check's store is part of
 * the check itself, so it's shown to everyone who sees stock checks.
 */
const shownStores = (c: Ctx) => storesInUse(c.env);

async function detailOf(c: Ctx, id: string) {
  const [check, stores, users] = await Promise.all([mustGet<StockCheck>(c.env.DB, id, "stockcheck"), shownStores(c), usersOf(c.env)]);
  return checkDetail(check, stores, users, todayOf(c.env), { edit: can(c, "stocktake", "edit") });
}

/** The open checks, the past ones with their results, and what a new check can count. */
stocktakeApi.get("/", async (c) => {
  need(c, "stocktake");
  const env = c.env;
  const today = todayOf(env);
  const [checks, inUse, users] = await Promise.all([listAll<StockCheck>(env.DB, "stockcheck", { sort: "-day", limit: 400 }), shownStores(c), usersOf(env)]);
  const rows = checks.map((x) => checkRow(x, inUse, users, today));
  const openStores = inUse ? inUse.list.filter((b) => b.data.status !== "closed") : [];
  const busy = new Set(checks.filter((x) => x.data.status === "open").map((x) => (inUse ? inUse.of(x.data.branch_id) : "")));
  return c.json({
    open: rows.filter((r) => r.status === "open"),
    past: rows.filter((r) => r.status !== "open").slice(0, 60),
    can_start: can(c, "stocktake", "edit"),
    // Each check counts one store when there are stores; a store already counting can't start another.
    stores: inUse ? openStores.map((b) => ({ ...inUse.lite(b.id)!, counting: busy.has(b.id) })) : null,
    main_id: inUse?.main?.id ?? "",
    counting_without_store: !inUse && busy.has(""),
    categories: CATEGORY_OPTIONS,
  });
});

/** Starts a check: { branch_id (with stores), scope: "all" | a category, include_out, note }. */
stocktakeApi.post("/checks", async (c) => {
  const u = need(c, "stocktake", "edit");
  const b = await body(c.req.raw, 4000);
  const check = await startCheck(c.env, b, u.id);
  return c.json({ ...(await detailOf(c, check.id)), message: `${check.data.number} started: ${plural(check.data.expected.length, "piece")} to count.` }, 201);
});

stocktakeApi.get("/checks/:id", async (c) => {
  need(c, "stocktake");
  return c.json(await detailOf(c, c.req.param("id")));
});

/** Just the counts, for a second screen watching a count. */
stocktakeApi.get("/checks/:id/progress", async (c) => {
  need(c, "stocktake");
  const check = await mustGet<StockCheck>(c.env.DB, c.req.param("id"), "stockcheck");
  const n = check.data.status === "open" ? countsOf(check.data) : check.data.counts;
  return c.json({ status: check.data.status, expected: n.expected, seen: n.seen, missing: n.missing, extra: n.extra, by_category: n.by_category.map((x) => ({ ...x, missing: x.expected - x.seen })) });
});

/** One scan: { code } is a tag ("TAG-0042", "42") or a HUID. Scanning the same piece twice changes nothing. */
stocktakeApi.post("/checks/:id/scan", async (c) => {
  const u = need(c, "stocktake", "edit");
  const b = await body<{ code?: unknown }>(c.req.raw, 2000);
  const r = await scanCode(c.env, c.req.param("id"), b.code, u.id);
  return c.json({ scan: r.scan, ...(await detailOf(c, r.check.id)) });
});

/** Takes back the last scan. */
stocktakeApi.post("/checks/:id/undo", async (c) => {
  const u = need(c, "stocktake", "edit");
  const r = await undoLast(c.env, c.req.param("id"), u.id);
  const what = r.undone.name ? `${r.undone.name} (${r.undone.tag})` : r.undone.tag;
  return c.json({ ...(await detailOf(c, r.check.id)), undone: r.undone, message: r.undone.expected ? `Undone: ${what} is back on the list to find.` : `Undone: ${what} is off the not-expected list.` });
});

/** Finishes the check: what's missing is kept with where it was last recorded, and goes to "Needs a person". */
stocktakeApi.post("/checks/:id/finish", async (c) => {
  const u = need(c, "stocktake", "edit");
  const b = await body(c.req.raw, 4000).catch(() => ({}) as Record<string, unknown>);
  const check = await finishCheck(c.env, c.req.param("id"), b, u.id);
  const n = check.data.counts;
  return c.json({ ...(await detailOf(c, check.id)), message: n.missing ? `${check.data.number} is finished. ${plural(n.missing, "piece")} missing, sent to Needs a person.` : `${check.data.number} is finished. Every piece was found.` });
});

stocktakeApi.post("/checks/:id/cancel", async (c) => {
  const u = need(c, "stocktake", "edit");
  const b = await body(c.req.raw, 2000).catch(() => ({}) as Record<string, unknown>);
  const check = await cancelCheck(c.env, c.req.param("id"), b, u.id);
  return c.json({ ...(await detailOf(c, check.id)), message: `${check.data.number} is cancelled. Nothing in the catalogue changed.` });
});

/** Pieces to print tags for: ?pick=all|store|category|week|tags with store, category or tags (tags or HUIDs, comma or space separated). */
stocktakeApi.get("/tags", async (c) => {
  need(c, "stocktake");
  const q = c.req.query();
  const picks: TagPick[] = ["all", "store", "category", "week", "tags"];
  const pick = (picks.includes(q.pick as TagPick) ? q.pick : "all") as TagPick;
  const stores = await shownStores(c);
  const r = await tagPieces(c.env, { pick: pick === "store" && !stores ? "all" : pick, store: q.store ?? "", category: q.category ?? "", codes: (q.tags ?? "").slice(0, 4000) }, stores);
  return c.json({
    ...r,
    stores: stores ? stores.list.map((b) => stores.lite(b.id)!) : null,
    categories: CATEGORY_OPTIONS,
  });
});
