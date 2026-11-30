// OB/GYN OS in the app. It has the "clinic" capability, so the clinic core
// (src/pages/clinic/core.tsx) gives it the calendar, patients, a patient
// page, the booking and prescription pages, the Clinic settings tab and
// patient billing, all in its words (doctor, room, service). Its own pages
// go in this folder and in `routes` below; for now Today is the shared
// placeholder.

import { lazy } from "react";
import { page } from "../../app/page.tsx";
import type { UiProduct } from "../../app/registry.ts";

const StubToday = lazy(() => import("../shared/StubToday.tsx").then((m) => ({ default: m.StubToday })));

export const obgynUi: UiProduct = {
  id: "obgyn",
  routes: [{ path: "", element: page(<StubToday />) }],
  setup: {
    text: "Add your doctors, rooms and service prices, then import your patients from Excel or a CSV file.",
    links: [
      ["/settings/clinic", "Doctors, rooms and prices"],
      ["/import/patient", "Import patients"],
    ],
  },
  exports: [
    ["patient", "Patients"],
    ["appointment", "Appointments"],
    ["invoice", "Invoices"],
    ["payment", "Payments"],
    ["treatment", "Services and prices"],
  ],
  imports: [
    ["patient", "Patients"],
    ["treatment", "Services and prices"],
  ],
  help: [
    ["The calendar", "Book appointments from the calendar or a patient's page. Free times come from your opening hours, each doctor's own hours and what's already booked."],
    ["Reminders and recalls", "Reminders go at 6 pm for the next day; check-up recalls at 11 am when one is due. In Settings, choose whether they go on their own or wait for approval."],
    ["WhatsApp for now", "Every message from a patient waits in Needs a person with a short holding reply drafted, so a person always answers."],
  ],
  presets: ({ nextDay }) => [{ text: `Can I book a check-up on ${nextDay} morning?` }, { text: "What are your timings on Saturday?" }],
  teamLink: { entity: "provider", label: "They are this doctor (optional)", placeholder: "Not a doctor", hint: "So their calendar and prescriptions start with them." },
};
