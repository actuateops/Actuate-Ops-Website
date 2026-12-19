// Catalogue writing in the back office (under /api/jewellery/writing/),
// gated by the catalogue module: drafting a piece's website description,
// Instagram caption and Hindi description needs "catalogue" at "edit"
// (Owner, Sales), and so does saving the description to the piece, which
// happens only when a person sends it. Similar pieces and the list of
// pieces without a description need "catalogue" at "view". What the stock
// says needs "reports": amounts only with "billing", costs only with
// "costs". Craftsmen have none of it.
import { Hono } from "hono";
import { listAll, mustGet, updateRec } from "../../../../db.ts";
import { can, need, type AppEnv } from "../../../../context.ts";
import { bad, body } from "../../../../http.ts";
import type { Piece } from "../../core.ts";
import { draftFor } from "./draft.ts";
import { similarTo } from "./similar.ts";
import { stockSuggestions } from "./stock.ts";

export const writingApi = new Hono<AppEnv>();

const ID = /^[a-z0-9_]{3,64}$/i;
const pieceId = (v: string) => {
  if (!ID.test(v)) throw bad("That piece isn't valid.");
  return v;
};

/** Drafts for one piece. Nothing is saved: { attempt } (0 first, then 1, 2… for "Write again"). */
writingApi.post("/pieces/:id/draft", async (c) => {
  need(c, "catalogue", "edit");
  const p = await mustGet<Piece>(c.env.DB, pieceId(c.req.param("id")), "piece");
  const b = await body<{ attempt?: unknown }>(c.req.raw, 1000);
  const attempt = b.attempt === undefined || b.attempt === null ? 0 : Number(b.attempt);
  if (!Number.isInteger(attempt) || attempt < 0 || attempt > 50) throw bad("attempt must be a whole number from 0 to 50.", "attempt");
  return c.json(await draftFor(c.env, p, attempt));
});

/** Saves the description a person has read (and perhaps changed) to the piece: { description }. */
writingApi.post("/pieces/:id/save", async (c) => {
  const u = need(c, "catalogue", "edit");
  const p = await mustGet<Piece>(c.env.DB, pieceId(c.req.param("id")), "piece");
  const b = await body<{ description?: unknown }>(c.req.raw, 12_000);
  if (typeof b.description !== "string") throw bad("Send the description to save.", "description");
  const text = b.description.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").trim();
  if (text.length < 20) throw bad("The description is too short to save. Write a sentence or two about the piece.", "description");
  if (text.length > 2000) throw bad("The description can be 2,000 characters at most.", "description");
  const saved = await updateRec<Piece>(c.env.DB, "piece", p.id, { description: text }, { user: u.id });
  return c.json({ ok: true, piece_id: saved.id, description: saved.data.description });
});

writingApi.get("/pieces/:id/similar", async (c) => {
  need(c, "catalogue");
  return c.json(await similarTo(c.env, pieceId(c.req.param("id"))));
});

/** Pieces for sale with no description yet, for the catalogue's "Write descriptions for these". */
writingApi.get("/missing", async (c) => {
  need(c, "catalogue");
  const all = await listAll<Piece>(c.env.DB, "piece", { status: ["in_stock", "reserved"], sort: "title", limit: 2000 });
  const items = all.filter((p) => !(p.data.description ?? "").trim()).map((p) => ({ id: p.id, tag: p.data.tag, name: p.data.name, category: p.data.category, purity: p.data.purity, photo: p.data.photo ?? "", stone: p.data.stones?.[0]?.type ?? null }));
  return c.json({ count: items.length, items, can_write: can(c, "catalogue", "edit") });
});

writingApi.get("/stock-suggestions", async (c) => {
  need(c, "reports");
  return c.json(await stockSuggestions(c.env, { amounts: can(c, "billing"), costs: can(c, "costs") }));
});
