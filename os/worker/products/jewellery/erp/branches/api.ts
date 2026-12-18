// Stores and transfers in the back office (under /api/jewellery/branches/).
// Reading needs "branches" at "view" (Owner, Sales, Accounts); sending and
// cancelling a transfer needs "edit" (Owner, Accounts); anyone who can see
// stores can receive a transfer at a store. Craftsmen have none of it.
// Stock values go to roles that see prices (billing or costs), cost values
// only to roles with "costs", and sales only to roles with "billing".
// Stores themselves are added and changed through the records API
// (/api/r/branch), with hooks.ts's rules.
import { Hono } from "hono";
import type { Rec } from "../../../../../shared/schema.ts";
import { plural } from "../../../../../shared/format.ts";
import { grams } from "../../../../../shared/products/jewellery/pricing.ts";
import { listAll, mustGet } from "../../../../db.ts";
import { can, need, todayOf, type AppEnv, type Ctx } from "../../../../context.ts";
import { body } from "../../../../http.ts";
import { netOf, pricePiece, usersOf, userName, type Piece } from "../../core.ts";
import { figureInputs, figuresFor, type FigureRights } from "./figures.ts";
import { onTheWay, storesOf, type Branch, type Transfer } from "./stores.ts";
import { cancelTransfer, cantSend, findPiece, normaliseTag, receiveTransfer, sendTransfer, transferDetail, transferRow } from "./transfers.ts";

export const branchesApi = new Hono<AppEnv>();

const rightsOf = (c: Ctx): FigureRights => ({ value: can(c, "billing") || can(c, "costs"), cost: can(c, "costs"), sales: can(c, "billing") });

const details = (b: Rec<Branch>, managerName: string) => ({ address: b.data.address, phone: b.data.phone, gstin: b.data.gstin, manager: b.data.manager, manager_name: managerName, hours: b.data.hours, pickup: b.data.pickup });

/** Every store, for pickers and filters: the main one first. */
branchesApi.get("/lite", async (c) => {
  need(c, "branches");
  const stores = await storesOf(c.env);
  const list = [...stores.list].sort((a, b) => Number(b.id === stores.main?.id) - Number(a.id === stores.main?.id));
  return c.json({ stores: list.map((b) => stores.lite(b.id)!), main_id: stores.main?.id ?? "" });
});

/** The stores with their live figures, and what's on the way between them. */
branchesApi.get("/", async (c) => {
  need(c, "branches");
  const env = c.env;
  const today = todayOf(env);
  const rights = rightsOf(c);
  const [stores, users, x, sent] = await Promise.all([storesOf(env), usersOf(env), figureInputs(env, rights, today), listAll<Transfer>(env.DB, "transfer", { status: ["sent"] })]);
  const list = [...stores.list].sort((a, b) => Number(b.id === stores.main?.id) - Number(a.id === stores.main?.id));
  const cards = list.map((b) => ({ ...stores.lite(b.id)!, ...details(b, userName(users, b.data.manager)), figures: figuresFor(b.id, stores, x, rights) }));
  return c.json({
    stores: cards,
    on_the_way: sent.map((t) => transferRow(t, stores, users, today)),
    rates: { date: x.cur.date, today: x.cur.today },
    rights,
    can_edit: can(c, "branches", "edit"),
    can_send: can(c, "branches", "edit") && stores.list.filter((b) => b.data.status !== "closed").length >= 2,
  });
});

/** One store: its figures, details, the stock at it and the transfers in and out. */
branchesApi.get("/stores/:id", async (c) => {
  need(c, "branches");
  const env = c.env;
  const today = todayOf(env);
  const rights = rightsOf(c);
  const b = await mustGet<Branch>(env.DB, c.req.param("id"), "branch");
  const [stores, users, x, transfers] = await Promise.all([storesOf(env), usersOf(env), figureInputs(env, rights, today), listAll<Transfer>(env.DB, "transfer", { sort: "-day", limit: 400 })]);
  const mine = transfers.filter((t) => t.data.from_branch === b.id || t.data.to_branch === b.id);
  const stock = x.pieces
    .filter((p) => stores.of(p.data.branch_id) === b.id)
    .sort((p, q) => p.data.tag.localeCompare(q.data.tag))
    .map((p) => {
      const way = x.way.get(p.id);
      return {
        id: p.id,
        tag: p.data.tag,
        name: p.data.name,
        category: p.data.category,
        purity: p.data.purity,
        net: netOf(p.data),
        net_label: grams(netOf(p.data)),
        photo: p.data.photo,
        status: p.data.status,
        location: p.data.location,
        reserved_name: p.data.reserved_name,
        on_the_way: way ? { transfer_id: way.transfer_id, number: way.number, to: stores.lite(way.to_branch)?.name ?? "" } : null,
        ...(rights.value ? { price: pricePiece(x.s, p.data, x.cur.rates).total } : {}),
      };
    });
  return c.json({
    store: { ...stores.lite(b.id)!, ...details(b, userName(users, b.data.manager)) },
    figures: figuresFor(b.id, stores, x, rights),
    stock,
    transfers: mine.slice(0, 40).map((t) => ({ ...transferRow(t, stores, users, today), direction: t.data.to_branch === b.id ? "in" : "out" })),
    rates: { date: x.cur.date, today: x.cur.today },
    rights,
    can_edit: can(c, "branches", "edit"),
    other_stores: stores.list.filter((o) => o.id !== b.id && o.data.status !== "closed").length,
  });
});

/** Transfers, newest first; filter by status (comma-separated) or a store (either end). */
branchesApi.get("/transfers", async (c) => {
  need(c, "branches");
  const env = c.env;
  const today = todayOf(env);
  const want = (c.req.query("status") ?? "").split(",").filter((s) => ["sent", "received", "cancelled"].includes(s));
  const store = c.req.query("store") ?? "";
  const [stores, users, all] = await Promise.all([storesOf(env), usersOf(env), listAll<Transfer>(env.DB, "transfer", { sort: "-day" })]);
  const items = all.filter((t) => (!want.length || want.includes(t.data.status)) && (!store || t.data.from_branch === store || t.data.to_branch === store)).map((t) => transferRow(t, stores, users, today));
  const counts = ["sent", "received", "cancelled"].map((s) => ({ status: s, count: all.filter((t) => t.data.status === s && (!store || t.data.from_branch === store || t.data.to_branch === store)).length }));
  return c.json({ items, counts, can_send: can(c, "branches", "edit") && stores.list.filter((b) => b.data.status !== "closed").length >= 2 });
});

branchesApi.get("/transfers/:id", async (c) => {
  need(c, "branches");
  const t = await mustGet<Transfer>(c.env.DB, c.req.param("id"), "transfer");
  return c.json(await transferDetail(c.env, t, { canReceive: can(c, "branches"), canCancel: can(c, "branches", "edit") }));
});

/**
 * Pieces to send from a store: by tag (a scan or a typed tag, exact) or by
 * words (name, tag or HUID). Each says whether it can go, and why not.
 */
branchesApi.get("/find", async (c) => {
  need(c, "branches");
  const env = c.env;
  const from = c.req.query("from") ?? "";
  const q = (c.req.query("q") ?? "").trim().slice(0, 80);
  if (!q) return c.json({ items: [], exact: false });
  const [stores, way] = await Promise.all([storesOf(env), onTheWay(env)]);
  const exact = await findPiece(env, q);
  const found = exact && (exact.data.tag === normaliseTag(q) || exact.id === q) ? [exact] : await listAll<Piece & { branch_id?: string }>(env.DB, "piece", { q, limit: 12, sort: "title" });
  const items = found.map((p) => {
    const why = stores.byId.has(from) ? cantSend(p, from, stores, way) : "Choose the store they leave from first.";
    return { id: p.id, tag: p.data.tag, name: p.data.name, category: p.data.category, purity: p.data.purity, net: netOf(p.data), net_label: grams(netOf(p.data)), photo: p.data.photo, store: stores.lite(p.data.branch_id), ok: !why, why: why ?? "" };
  });
  return c.json({ items, exact: found.length === 1 && found[0] === exact });
});

/** Sends pieces to another store. Tells the receiving store's manager on WhatsApp. */
branchesApi.post("/transfers", async (c) => {
  const u = need(c, "branches", "edit");
  const b = await body(c.req.raw, 40_000);
  const r = await sendTransfer(c.env, b, u.id);
  const t = r.transfer;
  return c.json({ ...(await transferDetail(c.env, t, { canReceive: true, canCancel: true })), told: r.told, message: `${plural(t.data.count, "piece")} (${grams(t.data.net)}) on the way on ${t.data.number}.` }, 201);
});

/** Receives a transfer: `received` is the ids of the pieces checked in (all of them when it's left out). */
branchesApi.post("/transfers/:id/receive", async (c) => {
  const u = need(c, "branches");
  const b = await body(c.req.raw, 40_000);
  const t = await receiveTransfer(c.env, c.req.param("id"), b, u.id);
  const got = t.data.pieces.filter((p) => p.received).length;
  return c.json({ ...(await transferDetail(c.env, t, { canReceive: true, canCancel: can(c, "branches", "edit") })), message: got === t.data.count ? `${plural(got, "piece")} received.` : `${plural(got, "piece")} received; ${plural(t.data.count - got, "piece")} went back.` });
});

branchesApi.post("/transfers/:id/cancel", async (c) => {
  const u = need(c, "branches", "edit");
  const b = await body(c.req.raw, 4000).catch(() => ({}) as Record<string, unknown>);
  const t = await cancelTransfer(c.env, c.req.param("id"), b, u.id);
  return c.json({ ...(await transferDetail(c.env, t, { canReceive: true, canCancel: true })), message: `${t.data.number} is cancelled. The pieces stay where they were.` });
});

/** Today's figure for the menu or Today: how many transfers are on the way, and to which stores. */
export async function transfersToday(c: Ctx) {
  const env = c.env;
  const today = todayOf(env);
  const [stores, users, sent] = await Promise.all([storesOf(env), usersOf(env), listAll<Transfer>(env.DB, "transfer", { status: ["sent"], sort: "-day" })]);
  return sent.map((t) => transferRow(t, stores, users, today));
}
