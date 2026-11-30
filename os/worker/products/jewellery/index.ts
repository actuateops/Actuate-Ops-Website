// Jewellery OS on the server. A stub so far: its API at /api/jewellery/
// has a placeholder Today, and the demo seeds Kanak Jewellery Studio's
// business details and team. Add its routes, settings, seed, jobs, WhatsApp
// pipeline, record hooks, search and website parts here. Until it has a
// pipeline, every WhatsApp message is handed to a person.

import { Hono } from "hono";
import { setSetting } from "../../db.ts";
import { need, type AppEnv } from "../../context.ts";
import type { Env } from "../../env.ts";
import type { ServerProduct } from "../../products.ts";
import { seedUsers } from "../../seed/kit.ts";
import { basicToday } from "../../today.ts";

const jewellery = new Hono<AppEnv>();

/** Today, for now: what's waiting and today's money. */
jewellery.get("/today", async (c) => {
  need(c, "dashboard");
  return c.json(await basicToday(c.env));
});

/** Kanak Jewellery Studio, Banjara Hills, Hyderabad: a made-up studio. */
async function seedJewellery(env: Env): Promise<void> {
  await setSetting(env.DB, "business", {
    legal_name: "Kanak Jewellery Studio",
    phone: "+919000000600",
    email: "hello@kanak.example",
    address: "Plot 18, Road No. 2, Banjara Hills, Hyderabad 500034",
    city: "Hyderabad",
    gstin: "",
    upi: "kanak.demo@examplebank",
    website: "",
    review_link: "",
  });
  await setSetting(env.DB, "ai", { modes: { replies: "assisted" } });
  await seedUsers(env.DB, [
    { role: "owner", name: "Nandini Reddy", email: "nandini@kanak.example", phone: "+919000000601" },
    { role: "sales", name: "Arjun Rao", email: "arjun@kanak.example", phone: "+919000000602" },
    { role: "craftsman", name: "Venkat Chary", email: "venkat@kanak.example", phone: "+919000000603" },
    { role: "accounts", name: "Lakshmi Prasad", email: "accounts@kanak.example", phone: "+919000000604" },
  ]);
}

export const jewelleryServer: ServerProduct = {
  id: "jewellery",
  router: jewellery,
  seed: seedJewellery,
  search: ["invoice"],
};
