// Jewellery OS: purchases and suppliers (module "purchases"). Buying bullion,
// finished jewellery and stones from suppliers: purchase bills with their
// totals and GST worked out here, finished pieces tagged into stock with
// their cost prices when a bill is received, bullion added to the metal in
// hand, payments (with the cash warning above ₹10,000 a day to one
// supplier), metal given against bills on metal terms, and what's owed to
// each supplier in money and metal, with a statement. Purchase amounts are
// cost information: only roles with "purchases" (Owner, Accounts) see them.
//
//   purchases/core.ts     records' shapes, line checks, totals, balances, status
//   purchases/actions.ts  drafts, receiving, payments, metal, cancelling
//   purchases/views.ts    lists, pages, the statement, metal in hand
//   purchases/api.ts      back office  /api/jewellery/purchases/…
//   purchases/hooks.ts    generic writes to suppliers and purchases
//   purchases/jobs.ts     bills due soon and overdue, to "Needs a person"
//   purchases/seed.ts     demo data
import type { ErpModule } from "./kit.ts";
import { purchasesApi } from "./purchases/api.ts";
import { purchasesHooks } from "./purchases/hooks.ts";
import { purchasesJobs } from "./purchases/jobs.ts";
import { seedPurchases } from "./purchases/seed.ts";
export const purchasesModule: ErpModule = {
  id: "purchases",
  api: purchasesApi,
  jobs: purchasesJobs,
  hooks: purchasesHooks,
  seed: seedPurchases,
};
