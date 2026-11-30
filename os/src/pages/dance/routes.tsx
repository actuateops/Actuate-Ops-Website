// Dance OS's pages. Each loads on its own the first time it's opened. A
// page whose module the role can't open (or the studio has switched off)
// says so, instead of asking the server for what it would refuse.

import { lazy, type ReactNode } from "react";
import { page, type ProductRoute } from "../../app/page.tsx";
import { useBoot, useCan, useIsAdmin, useProduct } from "../../app/boot.tsx";
import { ButtonLink, Empty, PageHead } from "../../components/ui.tsx";

const Today = lazy(() => import("./Today.tsx").then((m) => ({ default: m.Today })));
const Timetable = lazy(() => import("./Timetable.tsx").then((m) => ({ default: m.Timetable })));
const BatchPage = lazy(() => import("./Batch.tsx").then((m) => ({ default: m.BatchPage })));
const RollCall = lazy(() => import("./RollCall.tsx").then((m) => ({ default: m.RollCall })));
const Attendance = lazy(() => import("./Attendance.tsx").then((m) => ({ default: m.Attendance })));
const Students = lazy(() => import("./Students.tsx").then((m) => ({ default: m.Students })));
const StudentPage = lazy(() => import("./Student.tsx").then((m) => ({ default: m.StudentPage })));
const Fees = lazy(() => import("./Fees.tsx").then((m) => ({ default: m.Fees })));
const Trials = lazy(() => import("./Trials.tsx").then((m) => ({ default: m.Trials })));
const Instructors = lazy(() => import("./Instructors.tsx").then((m) => ({ default: m.Instructors })));
const Payouts = lazy(() => import("./Payouts.tsx").then((m) => ({ default: m.Payouts })));
const Shows = lazy(() => import("./Shows.tsx").then((m) => ({ default: m.Shows })));
const ShowPage = lazy(() => import("./Shows.tsx").then((m) => ({ default: m.ShowPage })));
const Private = lazy(() => import("./Private.tsx").then((m) => ({ default: m.Private })));
const ChoreoPage = lazy(() => import("./Choreo.tsx").then((m) => ({ default: m.ChoreoPage })));
const Exams = lazy(() => import("./Exams.tsx").then((m) => ({ default: m.Exams })));
const Reports = lazy(() => import("./Reports.tsx").then((m) => ({ default: m.Reports })));

/** Where a role without the page can go instead: an instructor's own students are under Attendance. */
interface Instead {
  module: string;
  to: string;
  label: string;
  text: string;
}

/** Shows the page to a role that may open any of `modules`; else says why it can't, and where to go instead if there's somewhere. */
function Guard({ modules, instead, children }: { modules: string[]; instead?: Instead; children: ReactNode }) {
  const boot = useBoot();
  const p = useProduct();
  const can = useCan();
  const admin = useIsAdmin();
  if (modules.some((m) => can(m))) return <>{children}</>;
  const mod = p.modules.find((m) => m.id === modules[0]);
  const off = !!boot.modules && !!mod && !mod.core && !boot.modules.includes(mod.id);
  const other = instead && can(instead.module) ? instead : null;
  return (
    <>
      <PageHead title={mod?.label ?? "Not available"} />
      {off ? (
        <Empty icon="settings" title={`${mod?.label ?? "This part"} is switched off`} action={admin ? <ButtonLink to="/settings/modules">Open Settings</ButtonLink> : undefined}>
          <p>{admin ? "Switch it on in Settings, Modules, to use it." : "The owner can switch it on in Settings."}</p>
        </Empty>
      ) : (
        <Empty icon="shield" title="Your role can't open this" action={other ? <ButtonLink to={other.to}>{other.label}</ButtonLink> : undefined}>
          <p>{other ? other.text : `${mod?.about ? `${mod.about} ` : ""}Ask the owner if you need it.`}</p>
        </Empty>
      )}
    </>
  );
}

const guarded = (modules: string | string[], node: ReactNode, instead?: Instead) => page(<Guard modules={typeof modules === "string" ? [modules] : modules} instead={instead}>{node}</Guard>);

export const danceRoutes: ProductRoute[] = [
  { path: "", element: guarded("dashboard", <Today />) },
  { path: "timetable", element: guarded("timetable", <Timetable />) },
  { path: "timetable/:id", element: guarded("timetable", <BatchPage />) },
  { path: "roll/:batch/:date", element: guarded("attendance", <RollCall />) },
  { path: "attendance", element: guarded("attendance", <Attendance />) },
  { path: "students", element: guarded("students", <Students />, { module: "attendance", to: "/attendance?tab=students", label: "Open your students", text: "The whole studio's list is for the front desk. The students in your batches, with their medical notes, are in Attendance." }) },
  // Instructors open their own students from Attendance, without Students.
  { path: "students/:id", element: guarded(["students", "attendance"], <StudentPage />) },
  { path: "fees", element: guarded("fees", <Fees />) },
  { path: "trials", element: guarded("trials", <Trials />) },
  { path: "instructors", element: guarded("instructors", <Instructors />) },
  { path: "payouts", element: guarded("payouts", <Payouts />) },
  { path: "shows", element: guarded("shows", <Shows />) },
  { path: "shows/:id", element: guarded("shows", <ShowPage />) },
  { path: "private", element: guarded("private", <Private />) },
  { path: "private/choreo/:id", element: guarded("private", <ChoreoPage />) },
  { path: "exams", element: guarded("exams", <Exams />) },
  { path: "reports", element: guarded("reports", <Reports />) },
];
