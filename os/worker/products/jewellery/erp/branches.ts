// Jewellery OS: stores and stock transfers (module "branches"), for a
// studio with more than one store. Each piece, custom order, repair and
// bill line belongs to a store (one without a store is the main store's);
// pieces move between stores on transfers that are sent, then received
// piece by piece at the other end, with a WhatsApp message to the
// receiving store's manager. While a piece is on the way it can't be
// billed, held or sent again. The catalogue, bills, reports and Today show
// stores only when the module is on and there are at least two.
//
// The parts:
//   branches/stores.ts     the stores, the main one, a record's store, pieces on the way
//   branches/figures.ts    each store's stock, its value and its sales
//   branches/transfers.ts  sending, receiving and cancelling a transfer, and its views
//   branches/api.ts        back office  /api/jewellery/branches/…
//   branches/hooks.ts      generic writes to stores and transfers
//   branches/seed.ts       demo data
import type { ErpModule } from "./kit.ts";
import { branchesApi } from "./branches/api.ts";
import { branchesHooks } from "./branches/hooks.ts";
import { seedBranches } from "./branches/seed.ts";
export const branchesModule: ErpModule = {
  id: "branches",
  api: branchesApi,
  hooks: branchesHooks,
  seed: seedBranches,
};
