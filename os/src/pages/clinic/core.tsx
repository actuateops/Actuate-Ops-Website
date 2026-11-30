// The clinic core's pages and parts, for every product with the "clinic"
// capability (Dental OS, OB/GYN OS): the calendar, the patient list and a
// patient page, the public booking and prescription pages, the Clinic
// settings tab, where patients and appointments open, and patients as the
// people invoices are for. A product's own entry (its product.tsx) comes
// first, so Dental OS's patient page replaces the core's.

import { lazy } from "react";
import { page } from "../../app/page.tsx";
import type { UiCore } from "../../app/registry.ts";

const ClinicTab = lazy(() => import("./ClinicTab.tsx").then((m) => ({ default: m.ClinicTab })));
const Calendar = lazy(() => import("./Calendar.tsx").then((m) => ({ default: m.Calendar })));
const Patients = lazy(() => import("./Patients.tsx").then((m) => ({ default: m.Patients })));
const ClinicPatientPage = lazy(() => import("./Patient.tsx").then((m) => ({ default: m.ClinicPatientPage })));
const BookingPage = lazy(() => import("../public/BookingPage.tsx").then((m) => ({ default: m.BookingPage })));
const RxView = lazy(() => import("../public/RxView.tsx").then((m) => ({ default: m.RxView })));

export const clinicUi: UiCore = {
  capability: "clinic",
  routes: [
    { path: "calendar", element: page(<Calendar />) },
    { path: "patients", element: page(<Patients />) },
    { path: "patients/:id", element: page(<ClinicPatientPage />) },
  ],
  publicRoutes: [
    { path: "/p/rx/:token", element: page(<RxView />) },
    { path: "/book", element: page(<BookingPage />) },
  ],
  settingsTabs: [{ id: "clinic", label: "Clinic", panel: (d) => page(<ClinicTab d={d} />) }],
  links: {
    patient: (id) => `/patients/${id}`,
    appointment: (id, rec) => (rec?.day ? `/calendar?day=${rec.day}&appt=${id}` : `/calendar?appt=${id}`),
  },
  billing: { party: "patient" },
  reviewLink: "Your Google review link. Happy patients are asked for a review an hour after their visit.",
  /** What the simulator says after the clinic pipeline's outcomes (worker/clinic.ts actions, worker/dental.ts). */
  outcomes: {
    offer: "The assistant found free times and drafted an offer.",
    book: "The assistant drafted the booking. Approve it to book the slot.",
    move: "The assistant drafted the move.",
    cancel: "The assistant drafted the cancellation.",
    confirm: "The assistant drafted a thank-you and will mark it confirmed.",
    clinical: "It's clinical, so it went to a person with a holding reply.",
    none_free: "No free time matched, so it went to a person.",
    info: "The assistant answered with your hours and address.",
  },
};
