// Dental OS pages. Each loads on first visit; the shared pages (queue,
// WhatsApp, billing, settings, import) are added by the router.

import { lazy } from "react";
import { page, type ProductRoute } from "../../app/page.tsx";

const Today = lazy(() => import("./Today.tsx").then((m) => ({ default: m.Today })));
const Calendar = lazy(() => import("./Calendar.tsx").then((m) => ({ default: m.Calendar })));
const Patients = lazy(() => import("./Patients.tsx").then((m) => ({ default: m.Patients })));
const PatientPage = lazy(() => import("./Patient.tsx").then((m) => ({ default: m.PatientPage })));
const Lab = lazy(() => import("./Lab.tsx").then((m) => ({ default: m.Lab })));
const Stock = lazy(() => import("./Stock.tsx").then((m) => ({ default: m.Stock })));
const Reports = lazy(() => import("./Reports.tsx").then((m) => ({ default: m.Reports })));

export const dentalRoutes: ProductRoute[] = [
  { path: "", element: page(<Today />) },
  { path: "calendar", element: page(<Calendar />) },
  { path: "patients", element: page(<Patients />) },
  { path: "patients/:id", element: page(<PatientPage />) },
  { path: "lab", element: page(<Lab />) },
  { path: "stock", element: page(<Stock />) },
  { path: "reports", element: page(<Reports />) },
];
