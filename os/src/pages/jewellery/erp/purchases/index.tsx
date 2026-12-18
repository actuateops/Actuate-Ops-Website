// Jewellery OS's purchases and suppliers in the app: the purchases and
// suppliers page (/purchases, with a Suppliers tab), one purchase (the form
// while it's a draft, /purchases/new for a new one), and a supplier's page.
// Every page needs "purchases": purchase amounts are cost prices.
import { lazy } from "react";
import type { ErpUi } from "../kit.ts";
import { guarded } from "../../guard.tsx";
const Purchases = lazy(() => import("./Purchases.tsx").then((m) => ({ default: m.Purchases })));
const PurchasePage = lazy(() => import("./PurchasePage.tsx").then((m) => ({ default: m.PurchasePage })));
const SupplierPage = lazy(() => import("./SupplierPage.tsx").then((m) => ({ default: m.SupplierPage })));
export const purchasesUi: ErpUi = {
  id: "purchases",
  routes: [
    { path: "purchases", element: guarded("purchases", <Purchases />) },
    { path: "purchases/new", element: guarded("purchases", <PurchasePage />) },
    { path: "purchases/suppliers/:id", element: guarded("purchases", <SupplierPage />) },
    { path: "purchases/:id", element: guarded("purchases", <PurchasePage />) },
  ],
  exports: [
    ["supplier", "Suppliers"],
    ["purchase", "Purchases"],
  ],
  imports: [["supplier", "Suppliers"]],
  help: [
    ["Purchases and suppliers", "Enter each supplier's bill in Purchases as it comes in: the supplier, their bill number and date, and its items. The studio's system works out each line (the metal at the rate on its net weight, plus making and stones), the GST (3% on bullion, jewellery and stones; the rate on their bill for anything else) and the total. Save it as a draft, or receive it."],
    ["Receiving stock", "Receiving finished jewellery puts each item into the catalogue as a piece with the next tag number, its weights and its cost price, off the website until you add photos. Bullion is added to the metal in hand; stones are recorded on the bill. A received purchase can be cancelled only while none of its pieces has been sold, reserved or moved, and nothing has been paid on it."],
    ["Paying suppliers and metal terms", "Record payments on the purchase, or on the supplier's page, where they go against the oldest bills first; you can't pay more than is owed. A cash payment that takes the day's cash to one supplier above ₹10,000 is recorded with a warning, as it usually can't be claimed as a business expense. Bullion bought without a rate is on metal terms: the same weight is owed back, and you give it against the bill. Bills due in three days, and overdue ones, show in Needs a person."],
  ],
  links: {
    supplier: (id) => `/purchases/suppliers/${id}`,
    purchase: (id) => `/purchases/${id}`,
  },
};
