// Routes. Public pages (invoices, passes, upload links, booking) open
// without signing in. Everything else waits for the boot call, then shows
// sign-in, set-up or the product's pages.

import { lazy, type ReactNode } from "react";
import { createBrowserRouter, Route, Routes } from "react-router";
import { isAdmin, productOf, type ProductId } from "../../shared/products.ts";
import { ToastProvider } from "../components/Toast.tsx";
import { ErrorNote, Loading } from "../components/ui.tsx";
import { BootProvider, useBootQuery } from "./boot.tsx";
import { Layout } from "./Layout.tsx";
import { SignIn } from "./SignIn.tsx";
import { Setup, SetupFrame } from "./Setup.tsx";
import { page, type ProductRoute } from "./page.tsx";
import { dentalRoutes } from "../pages/dental/routes.tsx";
import { caRoutes } from "../pages/ca/routes.tsx";
import { eventsRoutes } from "../pages/events/routes.tsx";

const Queue = lazy(() => import("../pages/shared/Queue.tsx").then((m) => ({ default: m.Queue })));
const Inbox = lazy(() => import("../pages/shared/Inbox.tsx").then((m) => ({ default: m.Inbox })));
const Billing = lazy(() => import("../pages/shared/Billing.tsx").then((m) => ({ default: m.Billing })));
const InvoicePage = lazy(() => import("../pages/shared/Invoice.tsx").then((m) => ({ default: m.InvoicePage })));
const Settings = lazy(() => import("../pages/shared/Settings.tsx").then((m) => ({ default: m.Settings })));
const Import = lazy(() => import("../pages/shared/Import.tsx").then((m) => ({ default: m.Import })));
const NotFound = lazy(() => import("../pages/shared/NotFound.tsx").then((m) => ({ default: m.NotFound })));

const InvoiceView = lazy(() => import("../pages/public/InvoiceView.tsx").then((m) => ({ default: m.InvoiceView })));
const ProposalView = lazy(() => import("../pages/public/ProposalView.tsx").then((m) => ({ default: m.ProposalView })));
const PassView = lazy(() => import("../pages/public/PassView.tsx").then((m) => ({ default: m.PassView })));
const PortalView = lazy(() => import("../pages/public/PortalView.tsx").then((m) => ({ default: m.PortalView })));
const RxView = lazy(() => import("../pages/public/RxView.tsx").then((m) => ({ default: m.RxView })));
const BookingPage = lazy(() => import("../pages/public/BookingPage.tsx").then((m) => ({ default: m.BookingPage })));
const EnquiryForm = lazy(() => import("../pages/public/EnquiryForm.tsx").then((m) => ({ default: m.EnquiryForm })));

const PRODUCT_ROUTES: Record<ProductId, ProductRoute[]> = { dental: dentalRoutes, ca: caRoutes, events: eventsRoutes };

const SHARED: ProductRoute[] = [
  { path: "queue", element: page(<Queue />) },
  { path: "messages", element: page(<Inbox />) },
  { path: "messages/:id", element: page(<Inbox />) },
  { path: "billing", element: page(<Billing />) },
  { path: "billing/:id", element: page(<InvoicePage />) },
  { path: "settings", element: page(<Settings />) },
  { path: "settings/:tab", element: page(<Settings />) },
  { path: "import/:entity", element: page(<Import />) },
];

function AppRoot() {
  const boot = useBootQuery();
  if (boot.isLoading) return <Loading label="Opening" />;
  if (boot.error || !boot.data)
    return (
      <div className="signin">
        <ErrorNote error={boot.error} retry={() => void boot.refetch()} />
      </div>
    );
  const b = boot.data;
  return (
    <BootProvider boot={b}>
      {!b.me ? (
        <SignIn />
      ) : !b.setupDone ? (
        <Routes>
          {/* Set-up's steps link to these, so the owner can add records first. */}
          {isAdmin(productOf(b.product), b.me.role) && (
            <Route element={<SetupFrame />}>
              <Route path="settings" element={page(<Settings />)} />
              <Route path="settings/:tab" element={page(<Settings />)} />
              <Route path="import/:entity" element={page(<Import />)} />
            </Route>
          )}
          <Route path="*" element={<Setup />} />
        </Routes>
      ) : (
        <Routes>
          <Route element={<Layout />}>
            {[...PRODUCT_ROUTES[b.product], ...SHARED].map((r) => (
              <Route key={r.path} path={r.path === "" ? undefined : r.path} index={r.path === ""} element={r.element} />
            ))}
            <Route path="*" element={page(<NotFound />)} />
          </Route>
        </Routes>
      )}
    </BootProvider>
  );
}

const withToasts = (node: ReactNode) => <ToastProvider>{node}</ToastProvider>;

export const router = createBrowserRouter([
  { path: "/p/invoice/:token", element: withToasts(page(<InvoiceView />)) },
  { path: "/p/proposal/:token", element: withToasts(page(<ProposalView />)) },
  { path: "/p/pass/:token", element: withToasts(page(<PassView />)) },
  { path: "/p/portal/:token", element: withToasts(page(<PortalView />)) },
  { path: "/p/rx/:token", element: withToasts(page(<RxView />)) },
  { path: "/book", element: withToasts(page(<BookingPage />)) },
  { path: "/enquire", element: withToasts(page(<EnquiryForm />)) },
  { path: "*", element: withToasts(<AppRoot />) },
]);
