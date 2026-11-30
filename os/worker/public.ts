// Pages anyone with the link can open, in the client's brand. This file has
// the shared ones (the brand and invoices); each product adds its own from
// its folder (worker/products/<id>/: proposals and passes, upload pages,
// prescriptions and the booking page), answering only on its installs.
// Links are signed (worker/guards.ts); forms are rate limited. Nothing here
// needs a sign-in, so each response carries only what its page shows.

import { Hono } from "hono";
import { getRec } from "./db.ts";
import { product, type AppEnv } from "./context.ts";
import type { Env } from "./env.ts";
import { HttpError } from "./http.ts";
import { readLink } from "./guards.ts";
import { brandOf, businessOf } from "./settings.ts";
import { invoiceView, type Inv } from "./billing.ts";

export const pub = new Hono<AppEnv>();

export async function face(env: Env) {
  const [brand, business] = await Promise.all([brandOf(env), businessOf(env)]);
  return {
    brand,
    business: { legal_name: business.legal_name, phone: business.phone, email: business.email, address: business.address, city: business.city, website: business.website, gstin: business.gstin },
    product: product(env).id,
  };
}

pub.get("/brand", async (c) => c.json(await face(c.env)));

pub.get("/invoice/:token", async (c) => {
  const id = await readLink(c.env, "invoice", c.req.param("token"));
  const inv = await getRec<Inv>(c.env.DB, id, "invoice");
  if (!inv || inv.data.status === "draft") throw new HttpError(404, "This link doesn't work. Ask for a new one.");
  return c.json({ ...(await invoiceView(c.env, inv)), product: product(c.env).id });
});
