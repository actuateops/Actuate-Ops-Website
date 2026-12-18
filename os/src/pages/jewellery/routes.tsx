// Jewellery OS's pages. Each loads on its own the first time it's opened. A
// page whose module the role can't open (or the studio has switched off)
// says so, instead of a list the server would refuse.

import { lazy } from "react";
import type { ProductRoute } from "../../app/page.tsx";
import { guarded } from "./guard.tsx";
import { ERP_UI } from "./erp/index.ts";

const Today = lazy(() => import("./Today.tsx").then((m) => ({ default: m.Today })));
const Rates = lazy(() => import("./Rates.tsx").then((m) => ({ default: m.Rates })));
const Calculator = lazy(() => import("./Calculator.tsx").then((m) => ({ default: m.Calculator })));
const Catalogue = lazy(() => import("./Catalogue.tsx").then((m) => ({ default: m.Catalogue })));
const PiecePage = lazy(() => import("./Piece.tsx").then((m) => ({ default: m.PiecePage })));
const Orders = lazy(() => import("./Orders.tsx").then((m) => ({ default: m.Orders })));
const OrderPage = lazy(() => import("./Order.tsx").then((m) => ({ default: m.OrderPage })));
const Workshop = lazy(() => import("./Workshop.tsx").then((m) => ({ default: m.Workshop })));
const Repairs = lazy(() => import("./Repairs.tsx").then((m) => ({ default: m.Repairs })));
const Craftsmen = lazy(() => import("./Craftsmen.tsx").then((m) => ({ default: m.Craftsmen })));
const CraftsmanPage = lazy(() => import("./Craftsmen.tsx").then((m) => ({ default: m.CraftsmanPage })));
const OldGold = lazy(() => import("./OldGold.tsx").then((m) => ({ default: m.OldGoldPage })));
const Plans = lazy(() => import("./Plans.tsx").then((m) => ({ default: m.Plans })));
const Consultations = lazy(() => import("./Consultations.tsx").then((m) => ({ default: m.Consultations })));
const Customers = lazy(() => import("./Customers.tsx").then((m) => ({ default: m.Customers })));
const CustomerPage = lazy(() => import("./Customers.tsx").then((m) => ({ default: m.CustomerPage })));
const NewBill = lazy(() => import("./Bills.tsx").then((m) => ({ default: m.NewBill })));
const BillPage = lazy(() => import("./Bills.tsx").then((m) => ({ default: m.BillPage })));
const Reports = lazy(() => import("./Reports.tsx").then((m) => ({ default: m.Reports })));

export const jewelleryRoutes: ProductRoute[] = [
  { path: "", element: guarded("dashboard", <Today />) },
  { path: "rates", element: guarded("rates", <Rates />) },
  { path: "calculator", element: guarded("rates", <Calculator />) },
  { path: "catalogue", element: guarded("catalogue", <Catalogue />) },
  { path: "catalogue/:id", element: guarded("catalogue", <PiecePage />) },
  { path: "orders", element: guarded("orders", <Orders />) },
  // The workshop opens an order's page too: it points them to the Workshop.
  { path: "orders/:id", element: guarded(["orders", "workshop"], <OrderPage />) },
  { path: "workshop", element: guarded("workshop", <Workshop />) },
  // Repairs come to the workshop without prices; the page shows them none.
  { path: "repairs", element: guarded(["repairs", "workshop"], <Repairs />) },
  { path: "craftsmen", element: guarded("craftsmen", <Craftsmen />) },
  { path: "craftsmen/:id", element: guarded("craftsmen", <CraftsmanPage />) },
  { path: "old-gold", element: guarded("oldgold", <OldGold />) },
  { path: "plans", element: guarded("plans", <Plans />) },
  { path: "consultations", element: guarded("consultations", <Consultations />) },
  { path: "customers", element: guarded("customers", <Customers />) },
  { path: "customers/:id", element: guarded("customers", <CustomerPage />) },
  { path: "bills/new", element: guarded("billing", <NewBill />) },
  { path: "bills/:id", element: guarded("billing", <BillPage />) },
  { path: "reports", element: guarded("reports", <Reports />) },
  ...ERP_UI.flatMap((m) => m.routes ?? []),
];
