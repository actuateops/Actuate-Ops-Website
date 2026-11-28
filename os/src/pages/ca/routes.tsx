// CA OS: the firm's pages. Each one loads on first use. A page whose module
// the role can't open (or the firm has switched off) says so, instead of
// showing a list that the server would refuse.

import { lazy, type ReactNode } from "react";
import { page, type ProductRoute } from "../../app/page.tsx";
import { useBoot, useCan, useIsAdmin, useProduct } from "../../app/boot.tsx";
import { ButtonLink, Empty, PageHead } from "../../components/ui.tsx";

const Today = lazy(() => import("./Today.tsx").then((m) => ({ default: m.Today })));
const Clients = lazy(() => import("./Clients.tsx").then((m) => ({ default: m.Clients })));
const ClientPage = lazy(() => import("./ClientPage.tsx").then((m) => ({ default: m.ClientPage })));
const Compliance = lazy(() => import("./Compliance.tsx").then((m) => ({ default: m.Compliance })));
const Work = lazy(() => import("./Work.tsx").then((m) => ({ default: m.Work })));
const Documents = lazy(() => import("./Documents.tsx").then((m) => ({ default: m.Documents })));
const DocumentPage = lazy(() => import("./DocumentPage.tsx").then((m) => ({ default: m.DocumentPage })));
const Gst = lazy(() => import("./Gst.tsx").then((m) => ({ default: m.Gst })));
const Notices = lazy(() => import("./Notices.tsx").then((m) => ({ default: m.Notices })));
const NoticePage = lazy(() => import("./NoticePage.tsx").then((m) => ({ default: m.NoticePage })));
const Dsc = lazy(() => import("./Dsc.tsx").then((m) => ({ default: m.Dsc })));
const Reports = lazy(() => import("./Reports.tsx").then((m) => ({ default: m.Reports })));

function Guard({ module, children }: { module: string; children: ReactNode }) {
  const boot = useBoot();
  const p = useProduct();
  const can = useCan();
  const admin = useIsAdmin();
  if (can(module)) return <>{children}</>;
  const mod = p.modules.find((m) => m.id === module);
  const off = !!boot.modules && !!mod && !mod.core && !boot.modules.includes(module);
  return (
    <>
      <PageHead title={mod?.label ?? "Not available"} />
      {off ? (
        <Empty icon="settings" title={`${mod?.label ?? "This part"} is switched off`} action={admin ? <ButtonLink to="/settings">Open Settings</ButtonLink> : undefined}>
          <p>{admin ? "Switch it on in Settings to use it." : "A partner can switch it on in Settings."}</p>
        </Empty>
      ) : (
        <Empty icon="shield" title="Your role can't open this">
          <p>Ask a partner if you need it.</p>
        </Empty>
      )}
    </>
  );
}

const guarded = (module: string, node: ReactNode) => page(<Guard module={module}>{node}</Guard>);

export const caRoutes: ProductRoute[] = [
  { path: "", element: guarded("dashboard", <Today />) },
  { path: "clients", element: guarded("clients", <Clients />) },
  { path: "clients/:id", element: guarded("clients", <ClientPage />) },
  { path: "compliance", element: guarded("compliance", <Compliance />) },
  { path: "work", element: guarded("work", <Work />) },
  { path: "documents", element: guarded("documents", <Documents />) },
  { path: "documents/:id", element: guarded("documents", <DocumentPage />) },
  { path: "gst", element: guarded("gst", <Gst />) },
  { path: "notices", element: guarded("notices", <Notices />) },
  { path: "notices/:id", element: guarded("notices", <NoticePage />) },
  { path: "dsc", element: guarded("dsc", <Dsc />) },
  { path: "reports", element: guarded("reports", <Reports />) },
];
