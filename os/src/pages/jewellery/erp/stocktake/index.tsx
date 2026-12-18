// Jewellery OS's "stocktake" ERP module in the app: Stock check (the check
// counting now, starting one, past checks), one check (the counting screen
// for a phone or tablet, and the results once it's finished) and Print
// tags. Every page needs "stocktake": Sales count, Accounts look.
import { lazy } from "react";
import type { ErpUi } from "../kit.ts";
import { guarded } from "../../guard.tsx";

const StockChecks = lazy(() => import("./StockChecks.tsx").then((m) => ({ default: m.StockChecks })));
const CheckPage = lazy(() => import("./CheckPage.tsx").then((m) => ({ default: m.CheckPage })));
const Tags = lazy(() => import("./Tags.tsx").then((m) => ({ default: m.Tags })));

export const stocktakeUi: ErpUi = {
  id: "stocktake",
  routes: [
    { path: "stock-check", element: guarded("stocktake", <StockChecks />) },
    { path: "stock-check/tags", element: guarded("stocktake", <Tags />) },
    { path: "stock-check/:id", element: guarded("stocktake", <CheckPage />) },
  ],
  exports: [["stockcheck", "Stock checks"]],
  help: [
    ["Printing tags", "In Stock check, Print tags, choose the pieces (all in stock, a store, a category, the ones added this week, or typed tags) and the label size, check the preview and print. Each tag has the studio's name, the tag number and its barcode, the purity, the gross and net weight and the HUID. Tags never show a price. In the print window choose the label printer, the label's paper size, actual size (100%) and no margins."],
    ["Counting stock", "Start a stock check for a store (all stock, or one category). It lists every piece that should be there: in stock or reserved, not on the way to another store, and not with a craftsman or on approval unless you include them. Scan each tag with a USB or Bluetooth scanner, type it, or use the camera where the browser can read barcodes. Each scan says whether the piece was counted, was already counted, or wasn't expected and why. Scanning a piece twice changes nothing, and Undo the last scan takes one back. Only one check can count at a store at a time."],
    ["Finishing a check", "Finish the check when you've scanned everything you can find. What's missing stays on the result with where each piece was last recorded and who last changed it, and one item goes to Needs a person. Write what you found later in the check's note. Cancel a check started by mistake; nothing in the catalogue changes."],
  ],
  links: {
    stockcheck: (id) => `/stock-check/${id}`,
  },
};
