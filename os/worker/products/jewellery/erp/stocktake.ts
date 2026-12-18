// Jewellery OS: tags and stock checks (module "stocktake"). Barcode tags
// for pieces (Code 128, printed from the tags page at the label's exact
// size, without prices), and stock counted by scanning them: a check
// snapshots the pieces that should be on the shelves at one store, each
// scan ticks one or is noted as not expected with the reason, and
// finishing lists what's missing with where it was last recorded and who
// last changed it, in "Needs a person". One open check per store.
//
//   stocktake/core.ts   records' shapes, starting, scanning, undo, finishing, cancelling
//   stocktake/views.ts  rows, a check in full, the pieces for tags
//   stocktake/api.ts    back office  /api/jewellery/stocktake/…
//   stocktake/hooks.ts  generic writes to stock checks (the note only)
//   stocktake/seed.ts   demo data
import type { ErpModule } from "./kit.ts";
import { stocktakeApi } from "./stocktake/api.ts";
import { stocktakeHooks } from "./stocktake/hooks.ts";
import { seedStocktake } from "./stocktake/seed.ts";

export const stocktakeModule: ErpModule = {
  id: "stocktake",
  api: stocktakeApi,
  hooks: stocktakeHooks,
  seed: seedStocktake,
};
