// OB/GYN OS's own pages. Each loads on first visit. The calendar and the
// patient list come from the clinic core (src/pages/clinic/core.tsx); the
// patient page here is the core's with OB/GYN's tabs. A page whose module
// the role can't open (or the clinic has switched off, like Scans and Form F
// for a clinic without ultrasound) says so, instead of a list the server
// would refuse.

import { lazy, type ReactNode } from "react";
import { page, type ProductRoute } from "../../app/page.tsx";
import { useBoot, useCan, useIsAdmin, useProduct } from "../../app/boot.tsx";
import { ButtonLink, Empty, PageHead } from "../../components/ui.tsx";

// The shared pages a role may not have (a nurse has neither billing nor WhatsApp), guarded here the same way.
const Billing = lazy(() => import("../shared/Billing.tsx").then((m) => ({ default: m.Billing })));
const InvoicePage = lazy(() => import("../shared/Invoice.tsx").then((m) => ({ default: m.InvoicePage })));
const Inbox = lazy(() => import("../shared/Inbox.tsx").then((m) => ({ default: m.Inbox })));

const Today = lazy(() => import("./Today.tsx").then((m) => ({ default: m.Today })));
const Pregnancies = lazy(() => import("./Pregnancies.tsx").then((m) => ({ default: m.Pregnancies })));
const PregnancyPage = lazy(() => import("./Pregnancy.tsx").then((m) => ({ default: m.PregnancyPage })));
const PatientPage = lazy(() => import("./Patient.tsx").then((m) => ({ default: m.ObgynPatientPage })));
const Scans = lazy(() => import("./Scans.tsx").then((m) => ({ default: m.Scans })));
const Register = lazy(() => import("./Register.tsx").then((m) => ({ default: m.Register })));
const FormFPage = lazy(() => import("./FormF.tsx").then((m) => ({ default: m.FormFPage })));
const MonthlyReport = lazy(() => import("./MonthlyReport.tsx").then((m) => ({ default: m.MonthlyReport })));
const Labs = lazy(() => import("./Labs.tsx").then((m) => ({ default: m.Labs })));
const Maternity = lazy(() => import("./Maternity.tsx").then((m) => ({ default: m.Maternity })));
const AdmissionPage = lazy(() => import("./Admission.tsx").then((m) => ({ default: m.AdmissionPage })));
const Reports = lazy(() => import("./Reports.tsx").then((m) => ({ default: m.Reports })));

function Guard({ module, children }: { module: string; children: ReactNode }) {
  const boot = useBoot();
  const p = useProduct();
  const can = useCan();
  const admin = useIsAdmin();
  if (can(module)) return <>{children}</>;
  const mod = p.modules.find((m) => m.id === module);
  const off = !!boot.modules && !!mod && !mod.core && !boot.modules.includes(module);
  // The page's name as the menu has it ("Labs and vaccines"), else the module's.
  const title = p.nav.find((n) => n.module === module)?.label ?? mod?.label ?? "Not available";
  // What the part does, without the owner's advice on switching it off ("Switch it off if the clinic has no ultrasound").
  const about = (mod?.about ?? "").replace(/\s*Switch it off[^.]*\./g, "").trim();
  return (
    <>
      <PageHead title={title} />
      {off ? (
        <Empty icon="settings" title={`${title} is switched off`} action={admin ? <ButtonLink to="/settings/modules">Open Settings</ButtonLink> : undefined}>
          <p>{admin ? "Switch it on in Settings, Modules, to use it." : "The owner can switch it on in Settings."}</p>
        </Empty>
      ) : (
        <Empty icon="shield" title="Your role can't open this">
          <p>{about ? `${about} ` : ""}Ask the owner if you need it.</p>
        </Empty>
      )}
    </>
  );
}

const guarded = (module: string, node: ReactNode) => page(<Guard module={module}>{node}</Guard>);

export const obgynRoutes: ProductRoute[] = [
  { path: "", element: guarded("dashboard", <Today />) },
  { path: "pregnancies", element: guarded("pregnancy", <Pregnancies />) },
  { path: "pregnancies/:id", element: guarded("pregnancy", <PregnancyPage />) },
  { path: "patients/:id", element: guarded("patients", <PatientPage />) },
  { path: "scans", element: guarded("scans", <Scans />) },
  { path: "scans/register", element: guarded("scans", <Register />) },
  { path: "scans/form-f/:id", element: guarded("scans", <FormFPage />) },
  { path: "scans/report", element: guarded("scans", <MonthlyReport />) },
  { path: "labs", element: guarded("labs", <Labs />) },
  { path: "maternity", element: guarded("maternity", <Maternity />) },
  { path: "maternity/:id", element: guarded("maternity", <AdmissionPage />) },
  { path: "reports", element: guarded("reports", <Reports />) },
  // The app's shared pages, first here so a role without them is told so instead of meeting refused requests.
  { path: "billing", element: guarded("billing", <Billing />) },
  { path: "billing/:id", element: guarded("billing", <InvoicePage />) },
  { path: "messages", element: guarded("messages", <Inbox />) },
  { path: "messages/:id", element: guarded("messages", <Inbox />) },
];
