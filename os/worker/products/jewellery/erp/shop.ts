// Jewellery OS: the online shop (module "shop"). Customers buy pieces on
// the website at today's price, priced by the one calculator, and pay
// online (Razorpay with the install's keys, else a clearly labelled test
// step); the pieces are held while they pay, the bill is made and issued
// with the jewellery rules when the payment comes in, and the team packs,
// ships or hands over the order, with WhatsApp updates at each step.
// Returns and exchanges are asked for on the customer's own page.
//
// The contract (every route's request and response) is in
// shared/products/jewellery/shop.ts. The parts:
//   shop/settings.ts   Settings → Online shop ("jewellery_shop")
//   shop/catalogue.ts  pieces for sale, prices, filters, the cart's quote
//   shop/orders.ts     checkout, holds, payments, the bill, views, timeline
//   shop/pay.ts        the gateways: Razorpay's API and signatures, the test step
//   shop/actions.ts    the team's steps on an order
//   shop/returns.ts    returns and exchanges
//   shop/site.ts       website routes      /api/public/site/jewellery/shop/…
//   shop/public.ts     Razorpay's webhook  /api/public/jewellery/shop/razorpay/webhook
//   shop/me.ts         customer's page     /api/public/me/:token/jewellery/shop/…
//   shop/api.ts        back office         /api/jewellery/shop/…
//   shop/hooks.ts      generic writes to its records
//   shop/seed.ts       demo data

import type { ErpModule } from "./kit.ts";
import { shopApi } from "./shop/api.ts";
import { shopHooks } from "./shop/hooks.ts";
import { shopMe } from "./shop/me.ts";
import { releaseExpired } from "./shop/orders.ts";
import { shopPublic } from "./shop/public.ts";
import { seedShop } from "./shop/seed.ts";
import { SHOP_KEY, shopSettingsOf, validateShop } from "./shop/settings.ts";
import { shopSite } from "./shop/site.ts";

export const shopModule: ErpModule = {
  id: "shop",
  api: shopApi,
  site: shopSite,
  me: shopMe,
  public: shopPublic,
  jobs: [{ id: "shop_release_holds", label: "Release online orders' held pieces when the buyer hasn't paid in time", when: "Every hour", due: () => true, run: (env) => releaseExpired(env) }],
  hooks: shopHooks,
  settings: [{ key: SHOP_KEY, read: shopSettingsOf, validate: (_env, v) => validateShop(v) }],
  seed: seedShop,
};
