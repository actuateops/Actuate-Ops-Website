// Routes. Public pages (invoices, passes, upload links, booking) open
// without signing in. Everything else waits for the boot call, then shows
// sign-in, set-up or the product's pages. Each product's pages, and the
// public pages it adds, come from its entry (src/products.ts).

import "../products.ts";
import { lazy, type ReactNode } from "react";
import { createBrowserRouter, Route, Routes } from "react-router";
import { isAdmin, productOf } from "../../shared/products.ts";
import { ToastProvider } from "../components/Toast.tsx";
import { ErrorNote, Loading } from "../components/ui.tsx";
import { BootProvider, useBootQuery } from "./boot.tsx";
import { Layout } from "./Layout.tsx";
import { SignIn } from "./SignIn.tsx";
import { Setup, SetupFrame } from "./Setup.tsx";
import { ModuleGuard } from "./Guard.tsx";
import { page, type ProductRoute } from "./page.tsx";
import { allPublicRoutes, uiOf } from "./registry.ts";

const Queue = lazy(() => import("../pages/shared/Queue.tsx").then((m) => ({ default: m.Queue })));
const Inbox = lazy(() => import("../pages/shared/Inbox.tsx").then((m) => ({ default: m.Inbox })));
const Billing = lazy(() => import("../pages/shared/Billing.tsx").then((m) => ({ default: m.Billing })));
const InvoicePage = lazy(() => import("../pages/shared/Invoice.tsx").then((m) => ({ default: m.InvoicePage })));
const Settings = lazy(() => import("../pages/shared/Settings.tsx").then((m) => ({ default: m.Settings })));
const Import = lazy(() => import("../pages/shared/Import.tsx").then((m) => ({ default: m.Import })));
const NotFound = lazy(() => import("../pages/shared/NotFound.tsx").then((m) => ({ default: m.NotFound })));

const StubToday = lazy(() => import("../pages/shared/StubToday.tsx").then((m) => ({ default: m.StubToday })));

const InvoiceView = lazy(() => import("../pages/public/InvoiceView.tsx").then((m) => ({ default: m.InvoiceView })));

/** The install's pages: its product's (with its cores'), a placeholder Today if it has none, then the shared ones. */
function routesOf(product: string): ProductRoute[] {
  const own = uiOf(product).routes;
  return [...(own.some((r) => r.path === "") ? [] : [{ path: "", element: page(<StubToday />) }]), ...own, ...SHARED];
}

const guarded = (module: string, node: ReactNode) => page(<ModuleGuard module={module}>{node}</ModuleGuard>);

const SHARED: ProductRoute[] = [
  { path: "queue", element: guarded("queue", <Queue />) },
  { path: "messages", element: guarded("messages", <Inbox />) },
  { path: "messages/:id", element: guarded("messages", <Inbox />) },
  { path: "billing", element: guarded("billing", <Billing />) },
  { path: "billing/:id", element: guarded("billing", <InvoicePage />) },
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
            {routesOf(b.product).map((r) => (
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
  // Every product's public pages: they open before the install's product is known.
  ...allPublicRoutes().map((r) => ({ path: r.path, element: withToasts(r.element) })),
  { path: "*", element: withToasts(<AppRoot />) },
]);
