// Event OS's pages. Each loads on its own the first time it's opened.

import { lazy } from "react";
import { page, type ProductRoute } from "../../app/page.tsx";

const Today = lazy(() => import("./Today.tsx").then((m) => ({ default: m.Today })));
const Enquiries = lazy(() => import("./Enquiries.tsx").then((m) => ({ default: m.Enquiries })));
const Enquiry = lazy(() => import("./Enquiry.tsx").then((m) => ({ default: m.Enquiry })));
const Proposals = lazy(() => import("./Proposals.tsx").then((m) => ({ default: m.Proposals })));
const Proposal = lazy(() => import("./Proposal.tsx").then((m) => ({ default: m.Proposal })));
const Events = lazy(() => import("./Events.tsx").then((m) => ({ default: m.Events })));
const EventPage = lazy(() => import("./Event.tsx").then((m) => ({ default: m.EventPage })));
const Vendors = lazy(() => import("./Vendors.tsx").then((m) => ({ default: m.Vendors })));
const VendorPage = lazy(() => import("./Vendors.tsx").then((m) => ({ default: m.VendorPage })));
const Checkin = lazy(() => import("./Checkin.tsx").then((m) => ({ default: m.Checkin })));
const Reports = lazy(() => import("./Reports.tsx").then((m) => ({ default: m.Reports })));

export const eventsRoutes: ProductRoute[] = [
  { path: "", element: page(<Today />) },
  { path: "enquiries", element: page(<Enquiries />) },
  { path: "enquiries/:id", element: page(<Enquiry />) },
  { path: "proposals", element: page(<Proposals />) },
  { path: "proposals/:id", element: page(<Proposal />) },
  { path: "events", element: page(<Events />) },
  { path: "events/:id", element: page(<EventPage />) },
  { path: "vendors", element: page(<Vendors />) },
  { path: "vendors/:id", element: page(<VendorPage />) },
  { path: "checkin", element: page(<Checkin />) },
  { path: "checkin/:id", element: page(<Checkin />) },
  { path: "reports", element: page(<Reports />) },
];
