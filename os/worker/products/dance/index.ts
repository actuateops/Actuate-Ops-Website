// Dance OS on the server. A stub so far: its API at /api/dance/ has a
// placeholder Today, and the demo seeds Laya Dance Studio's business details
// and team. Add its routes, settings, seed, jobs, WhatsApp pipeline, record
// hooks, search and website parts here. Until it has a pipeline, every
// WhatsApp message is handed to a person.

import { Hono } from "hono";
import { setSetting } from "../../db.ts";
import { need, type AppEnv } from "../../context.ts";
import type { Env } from "../../env.ts";
import type { ServerProduct } from "../../products.ts";
import { seedUsers } from "../../seed/kit.ts";
import { basicToday } from "../../today.ts";

const dance = new Hono<AppEnv>();

/** Today, for now: what's waiting and today's money. */
dance.get("/today", async (c) => {
  need(c, "dashboard");
  return c.json(await basicToday(c.env));
});

/** Laya Dance Studio, Bandra West, Mumbai: a made-up studio. */
async function seedDance(env: Env): Promise<void> {
  await setSetting(env.DB, "business", {
    legal_name: "Laya Dance Studio",
    phone: "+919000000500",
    email: "hello@laya.example",
    address: "1st floor, Sea Breeze Arcade, Hill Road, Bandra West, Mumbai 400050",
    city: "Mumbai",
    gstin: "",
    upi: "laya.demo@examplebank",
    website: "",
    review_link: "",
  });
  await setSetting(env.DB, "ai", { modes: { replies: "assisted" } });
  await seedUsers(env.DB, [
    { role: "owner", name: "Tanvi Shah", email: "tanvi@laya.example", phone: "+919000000501" },
    { role: "instructor", name: "Kabir Mehta", email: "kabir@laya.example", phone: "+919000000502" },
    { role: "frontdesk", name: "Riya Fernandes", email: "frontdesk@laya.example", phone: "+919000000503" },
  ]);
}

export const danceServer: ServerProduct = {
  id: "dance",
  router: dance,
  seed: seedDance,
  search: ["invoice"],
};
