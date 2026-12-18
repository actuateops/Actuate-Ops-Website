// Jewellery OS's "branches" ERP module in the app: Stores (each store's
// stock, value and sales, and the Transfers tab), one store's page, help,
// and where its records open. The catalogue, bills, reports and Today show
// stores through ./stores.tsx, only when the module is on and there are at
// least two stores.
import { lazy } from "react";
import type { ErpUi } from "../kit.ts";
import { guarded } from "../../guard.tsx";
const StoresPage = lazy(() => import("./StoresPage.tsx").then((m) => ({ default: m.StoresPage })));
const StorePage = lazy(() => import("./Store.tsx").then((m) => ({ default: m.StorePage })));
export const branchesUi: ErpUi = {
  id: "branches",
  routes: [
    { path: "stores", element: guarded("branches", <StoresPage />) },
    { path: "stores/:id", element: guarded("branches", <StorePage />) },
  ],
  exports: [
    ["branch", "Stores"],
    ["transfer", "Stock transfers"],
  ],
  help: [
    ["Stores", "With more than one store, each piece, bill and custom order belongs to a store, and the catalogue, stock, bills and reports can be filtered by store. The main store is where pieces without a store are counted. A store with stock can't be closed until its pieces are sent to another store."],
    ["Sending pieces to another store", "In Stores, Transfers, choose Send pieces to another store, then scan or type each tag, or search by name: only pieces in stock at that store can go. Pieces on the way stay in the first store's stock and can't be billed, held or sent again until they're received. The receiving store's manager gets a WhatsApp message."],
    ["Receiving pieces", "Open the transfer at the receiving store, tick each piece as you check its tag (a scan ticks it too), then receive them. Any piece not ticked goes back to the store it came from, with a note on the transfer. The owner or accounts can cancel a transfer while it's on the way."],
  ],
  links: {
    branch: (id) => `/stores/${id}`,
    transfer: (id) => `/stores?tab=transfers&open=${id}`,
  },
};
