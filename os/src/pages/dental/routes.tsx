// Dental OS's own pages. Each loads on first visit. The calendar and the
// patient list come from the clinic core (src/pages/clinic/core.tsx); the
// patient page here replaces the core's with the chart and plans. The
// shared pages (queue, WhatsApp, billing, settings, import) are added by
// the router.

import { lazy } from "react";
import { page, type ProductRoute } from "../../app/page.tsx";

const Today = lazy(() => import("./Today.tsx").then((m) => ({ default: m.Today })));
const PatientPage = lazy(() => import("./Patient.tsx").then((m) => ({ default: m.PatientPage })));
const Lab = lazy(() => import("./Lab.tsx").then((m) => ({ default: m.Lab })));
const Stock = lazy(() => import("./Stock.tsx").then((m) => ({ default: m.Stock })));
const Reports = lazy(() => import("./Reports.tsx").then((m) => ({ default: m.Reports })));

export const dentalRoutes: ProductRoute[] = [
  { path: "", element: page(<Today />) },
  { path: "patients/:id", element: page(<PatientPage />) },
  { path: "lab", element: page(<Lab />) },
  { path: "stock", element: page(<Stock />) },
  { path: "reports", element: page(<Reports />) },
];
