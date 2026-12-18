// The online shop on a customer's own page (under /api/public/me/:token/
// jewellery/shop/, the page's signed token as worker/customer.ts reads it):
// their online orders with where each is and its tracking, and asking to
// return or exchange pieces within the window, with up to three photos.

import { Hono } from "hono";
import { RETURN_REASONS } from "../../../../../shared/products/jewellery/erp.ts";
import { PHOTO_TYPES, SITE_LIMITS } from "../../../../../shared/site.ts";
import { returnsText, type ShopMeOrder, type ShopMeOrders, type ShopReturnResponse } from "../../../../../shared/products/jewellery/shop.ts";
import { listAll } from "../../../../db.ts";
import type { AppEnv, Ctx } from "../../../../context.ts";
import { bad, body, formBody, HttpError } from "../../../../http.ts";
import { rateLimit } from "../../../../guards.ts";
import { liveSite } from "../../../../site.ts";
import { clean } from "../../../../website.ts";
import { personFromToken } from "../../../../customer.ts";
import { day } from "../../core.ts";
import { moduleOn, shopCtx } from "./catalogue.ts";
import { orderToken, statusView, windowsFor, type ShopOrder } from "./orders.ts";
import { askReturn, MAX_PHOTOS, meReturn, OPEN_RETURNS, type ReturnReq } from "./returns.ts";

export const shopMe = new Hono<AppEnv>();

async function personOf(c: Ctx) {
  await liveSite(c.env);
  if (!moduleOn(c.get("enabled"), "shop")) throw new HttpError(404, "There's no online shop here.");
  return (await personFromToken(c.env, c.req.param("token") ?? "")).person;
}

/** Their online orders, newest first, with returns and what they can still ask for. */
shopMe.get("/:token/jewellery/shop/orders", async (c) => {
  const person = await personOf(c);
  await rateLimit(c.env, `me|${person.id}`, "me-shop", 120);
  const ctx = await shopCtx(c.env);
  const orders = await listAll<ShopOrder>(c.env.DB, "shoporder", { ref: person.id, sort: "-start", limit: 50 });
  const out: ShopMeOrder[] = [];
  for (const o of orders) {
    const returns = await listAll<ReturnReq>(c.env.DB, "returnreq", { parent: o.id, sort: "-updated" });
    const w = await windowsFor(c.env, ctx, o);
    const open = returns.some((r) => OPEN_RETURNS.includes(r.data.status));
    const canReturn = !!w?.return_until && ctx.today <= w.return_until && !open;
    const canExchange = !!w?.exchange_until && ctx.today <= w.exchange_until && !open;
    const until = [canReturn ? w!.return_until : "", canExchange ? w!.exchange_until : ""].filter(Boolean).sort().pop() ?? "";
    out.push({
      ...(await statusView(c.env, o, ctx)),
      id: o.id,
      token: (await orderToken(c.env, o.id)).token,
      returns: returns.map((r) => meReturn(r, o.data, ctx.today)),
      can: {
        return: canReturn,
        exchange: canExchange,
        until,
        until_label: until ? day(until, ctx.today) : "",
        text: open ? "Your request is with us. We'll be in touch on WhatsApp." : canReturn && canExchange ? `You can ask for a return until ${day(w!.return_until, ctx.today)}, or an exchange until ${day(w!.exchange_until, ctx.today)}.` : canReturn ? `You can ask for a return until ${day(w!.return_until, ctx.today)}.` : canExchange ? `You can ask for an exchange until ${day(w!.exchange_until, ctx.today)}.` : w ? "The window for returns and exchanges on this order has ended." : "",
      },
    });
  }
  const page: ShopMeOrders = { on: true, orders: out, policy: { return_days: ctx.shop.return_days, exchange_days: ctx.shop.exchange_days, text: returnsText(ctx.shop) }, reasons: RETURN_REASONS, photos: { max: MAX_PHOTOS, max_bytes: SITE_LIMITS.photoBytes, accept: [...PHOTO_TYPES] } };
  return c.json(page);
});

/** Asks to return or exchange pieces from one of their orders: JSON, or a form with up to three photos. */
shopMe.post("/:token/jewellery/shop/returns", async (c) => {
  const person = await personOf(c);
  await rateLimit(c.env, `me|${person.id}`, "me-shop-return", 5);
  const type = (c.req.header("content-type") ?? "").toLowerCase();
  let fields: Record<string, unknown>;
  const photos: { bytes: Uint8Array }[] = [];
  if (type.startsWith("multipart/form-data")) {
    const form = await formBody(c.req.raw, MAX_PHOTOS * SITE_LIMITS.photoBytes + 64 * 1024, "Those photos are too large together.");
    let ids: unknown = form.get("piece_ids");
    try {
      ids = typeof ids === "string" && ids ? JSON.parse(ids) : form.getAll("piece_id");
    } catch {
      throw bad("Choose the pieces again.", "piece_ids");
    }
    fields = { order_id: form.get("order_id"), kind: form.get("kind"), reason: form.get("reason"), note: form.get("note"), piece_ids: ids };
    const files = form.getAll("photo").filter((f): f is File => typeof f !== "string");
    if (files.length > MAX_PHOTOS) throw bad("Three photos at most.", "photo");
    for (const f of files) {
      if (f.size > SITE_LIMITS.photoBytes) throw new HttpError(413, "Each photo can be 8 MB at most.");
      photos.push({ bytes: new Uint8Array(await f.arrayBuffer()) });
    }
  } else fields = await body(c.req.raw, 4000);
  const pieceIds = Array.isArray(fields.piece_ids) ? fields.piece_ids.filter((x): x is string => typeof x === "string" && /^[a-z0-9_]{3,64}$/i.test(x)).slice(0, 10) : [];
  const req = await askReturn(c.env, person.id, { order_id: clean(fields.order_id, 64), kind: clean(fields.kind, 20), reason: clean(fields.reason, 30), note: clean(fields.note, 1000), piece_ids: pieceIds, photos });
  const order = (await listAll<ShopOrder>(c.env.DB, "shoporder", { ids: [req.data.shoporder_id] }))[0]!;
  const ctx = await shopCtx(c.env);
  const out: ShopReturnResponse = { ok: true, reply: `Thank you. Your request to ${req.data.kind === "return" ? "return" : "exchange"} ${req.data.piece_ids?.length === 1 ? "the piece" : "the pieces"} from ${order.data.number} is with us. We'll reply on WhatsApp within a day; please don't send anything back until we do.`, request: meReturn(req, order.data, ctx.today) };
  return c.json(out, 201);
});
