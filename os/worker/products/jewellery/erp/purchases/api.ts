// Purchases and suppliers in the back office, at /api/jewellery/purchases/.
// Purchase amounts are cost information, so every route needs "purchases"
// (Owner and Accounts); Sales and Craftsmen get a 403, and so does everyone
// when the studio has switched the module off.
//
//   GET    /                     purchases (?supplier, status, kind, month) with totals and the page's figures
//   POST   /quote                a draft's lines and totals worked out, for the live total
//   POST   /                     a new draft
//   GET    /metal                metal in hand by purity
//   GET    /suppliers            suppliers with what's owed to each, in money and metal
//   GET    /suppliers/:id        a supplier's page, with a statement (?from, to)
//   POST   /suppliers/:id/payments  a payment, put against their oldest bills first
//   GET    /:id                  one purchase
//   PATCH  /:id                  change a draft
//   POST   /:id/receive          receive it: pieces into stock, metal in hand
//   POST   /:id/payments         a payment against this bill
//   POST   /:id/metal            fine metal given against this bill
//   POST   /:id/cancel           cancel it
import { Hono } from "hono";
import { addDays, monthOf } from "../../../../../shared/dates.ts";
import { PURCHASE_STATUSES } from "../../../../../shared/products/jewellery/erp.ts";
import { mustGet } from "../../../../db.ts";
import { need, todayOf, type AppEnv } from "../../../../context.ts";
import { bad, body } from "../../../../http.ts";
import { settingsOf } from "../../core.ts";
import { cancelPurchase, giveMetal, payPurchase, paySupplier, receivePurchase, saveDraft, type DraftInput, type PayInput } from "./actions.ts";
import { cleanLines, gstRateFor, isDay, isPurchaseKind, totalsOf, type Purchase, type Supplier } from "./core.ts";
import { metalInHand, purchaseList, purchasePage, supplierList, supplierPage } from "./views.ts";

export const purchasesApi = new Hono<AppEnv>();
const STATUSES = PURCHASE_STATUSES.map((s) => s.value);

purchasesApi.get("/", async (c) => {
  need(c, "purchases");
  const q = c.req.query();
  const month = q.month && /^\d{4}-\d{2}$/.test(q.month) ? q.month : undefined;
  return c.json(await purchaseList(c.env, { supplier: q.supplier || undefined, status: (q.status ?? "").split(",").filter((s) => STATUSES.includes(s)), kind: isPurchaseKind(q.kind) ? q.kind : undefined, month }));
});

/** The lines and totals as they'd be saved, without saving: the form's live total. Problems come back as `problem`, not an error. */
purchasesApi.post("/quote", async (c) => {
  need(c, "purchases", "edit");
  const b = await body<DraftInput>(c.req.raw, 100_000);
  const kind = isPurchaseKind(b.kind) ? b.kind : "finished";
  const s = await settingsOf(c.env);
  const rate = gstRateFor(kind, s, b.gst_rate);
  const { lines, problem } = cleanLines(kind, b.lines ?? [], false);
  return c.json({ lines: lines.map((l) => ({ id: l.id, amount: l.amount })), ...totalsOf(lines, rate), gst_rate: rate, problem });
});

purchasesApi.post("/", async (c) => {
  const u = need(c, "purchases", "edit");
  const b = await body<DraftInput>(c.req.raw, 100_000);
  return c.json(await saveDraft(c.env, null, b, u), 201);
});

purchasesApi.get("/metal", async (c) => {
  need(c, "purchases");
  return c.json(await metalInHand(c.env));
});

purchasesApi.get("/suppliers", async (c) => {
  need(c, "purchases");
  return c.json(await supplierList(c.env));
});

purchasesApi.get("/suppliers/:id", async (c) => {
  need(c, "purchases");
  const s = await mustGet<Supplier>(c.env.DB, c.req.param("id"), "supplier");
  const today = todayOf(c.env);
  const to = isDay(c.req.query("to")) ? c.req.query("to")! : today;
  const from = isDay(c.req.query("from")) ? c.req.query("from")! : `${monthOf(addDays(today, -62))}-01`;
  if (from > to) throw bad("The statement's start can't be after its end.", "from");
  return c.json(await supplierPage(c.env, s, from, to));
});

purchasesApi.post("/suppliers/:id/payments", async (c) => {
  const u = need(c, "purchases", "edit");
  const b = await body<PayInput>(c.req.raw, 4000);
  return c.json(await paySupplier(c.env, c.req.param("id"), b, u), 201);
});

purchasesApi.get("/:id", async (c) => {
  need(c, "purchases");
  return c.json(await purchasePage(c.env, await mustGet<Purchase>(c.env.DB, c.req.param("id"), "purchase")));
});

purchasesApi.patch("/:id", async (c) => {
  const u = need(c, "purchases", "edit");
  const b = await body<DraftInput>(c.req.raw, 100_000);
  return c.json(await saveDraft(c.env, c.req.param("id"), b, u));
});

purchasesApi.post("/:id/receive", async (c) => {
  const u = need(c, "purchases", "edit");
  return c.json(await receivePurchase(c.env, c.req.param("id"), u));
});

purchasesApi.post("/:id/payments", async (c) => {
  const u = need(c, "purchases", "edit");
  const b = await body<PayInput>(c.req.raw, 4000);
  return c.json(await payPurchase(c.env, c.req.param("id"), b, u), 201);
});

purchasesApi.post("/:id/metal", async (c) => {
  const u = need(c, "purchases", "edit");
  const b = await body(c.req.raw, 4000);
  return c.json(await giveMetal(c.env, c.req.param("id"), b, u), 201);
});

purchasesApi.post("/:id/cancel", async (c) => {
  const u = need(c, "purchases", "edit");
  const b = await body<{ reason?: unknown }>(c.req.raw, 2000);
  return c.json(await cancelPurchase(c.env, c.req.param("id"), String(b.reason ?? ""), u));
});
