// Dance OS's pages. Each loads on its own the first time it's opened.

import { lazy } from "react";
import { page, type ProductRoute } from "../../app/page.tsx";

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

export const danceRoutes: ProductRoute[] = [
  { path: "", element: page(<Today />) },
  { path: "timetable", element: page(<Timetable />) },
  { path: "timetable/:id", element: page(<BatchPage />) },
  { path: "roll/:batch/:date", element: page(<RollCall />) },
  { path: "attendance", element: page(<Attendance />) },
  { path: "students", element: page(<Students />) },
  { path: "students/:id", element: page(<StudentPage />) },
  { path: "fees", element: page(<Fees />) },
  { path: "trials", element: page(<Trials />) },
  { path: "instructors", element: page(<Instructors />) },
  { path: "payouts", element: page(<Payouts />) },
  { path: "shows", element: page(<Shows />) },
  { path: "shows/:id", element: page(<ShowPage />) },
  { path: "private", element: page(<Private />) },
  { path: "private/choreo/:id", element: page(<ChoreoPage />) },
  { path: "exams", element: page(<Exams />) },
  { path: "reports", element: page(<Reports />) },
];
