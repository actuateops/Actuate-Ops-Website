// Loyalty points on a customer's own page (under /api/public/me/:token/
// jewellery/marketing/, the page's signed token as worker/customer.ts reads
// it): their balance, what it's worth, what expires next and their last 20
// changes. Read only, and never anyone else's.
import { Hono } from "hono";
import { optionLabel } from "../../../../../shared/schema.ts";
import { POINT_KINDS } from "../../../../../shared/products/jewellery/erp.ts";
import type { AppEnv } from "../../../../context.ts";
import { HttpError } from "../../../../http.ts";
import { rateLimit } from "../../../../guards.ts";
import { liveSite } from "../../../../site.ts";
import { personFromToken } from "../../../../customer.ts";
import { customerPoints } from "./points.ts";

export const marketingMe = new Hono<AppEnv>();

marketingMe.get("/:token/jewellery/marketing/points", async (c) => {
  await liveSite(c.env);
  const enabled = c.get("enabled");
  if (enabled && !enabled.includes("marketing")) throw new HttpError(404, "There are no loyalty points here.");
  const { person } = await personFromToken(c.env, c.req.param("token") ?? "");
  if (person.entity !== "customer") throw new HttpError(404, "There are no loyalty points here.");
  await rateLimit(c.env, `me|${person.id}`, "me-points", 120);
  const p = await customerPoints(c.env, person.id);
  if (!p.on && p.balance === 0) throw new HttpError(404, "There are no loyalty points here.");
  return c.json({
    balance: p.balance,
    value: p.value,
    point_value: p.point_value,
    expiring: p.expiring,
    history: p.history.slice(0, 20).map((h) => ({ date: h.date, kind: h.kind, kind_label: optionLabel(POINT_KINDS, h.kind), points: h.points, note: h.kind === "adjust" ? "Adjusted by the studio" : h.note, bill: h.invoice_number })),
  });
});
