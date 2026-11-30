// Dental OS in the app: its own pages, set-up step, data lists, help, the
// WhatsApp simulator's examples, team link and AI task names. The calendar,
// patient list, booking page, Clinic settings tab and patient billing come
// from the clinic core (src/pages/clinic/core.tsx).

import type { UiProduct } from "../../app/registry.ts";
import { dentalRoutes } from "./routes.tsx";

export const dentalUi: UiProduct = {
  id: "dental",
  routes: dentalRoutes,
  setup: {
    text: "Add your dentists, chairs and treatment prices, then import your patients from Excel or a CSV file.",
    links: [
      ["/settings/clinic", "Dentists, chairs and prices"],
      ["/import/patient", "Import patients"],
    ],
  },
  exports: [
    ["patient", "Patients"],
    ["appointment", "Appointments"],
    ["invoice", "Invoices"],
    ["payment", "Payments"],
    ["treatment", "Treatments and prices"],
    ["stock_item", "Stock"],
  ],
  imports: [
    ["patient", "Patients"],
    ["treatment", "Treatments and prices"],
    ["stock_item", "Stock"],
  ],
  help: [
    ["Booking on WhatsApp", "When a patient asks for a time, the assistant offers two free slots with the right dentist. The front desk approves the reply in Needs a person; when the patient picks one, the booking is drafted the same way. Anything about pain, swelling or money always waits for a person."],
    ["The day", "Today lists every appointment. Mark patients as they arrive, go into the chair and finish; finishing sets their last visit and next recall."],
    ["Bills", "Open a patient, choose Bill, and a draft invoice is made from the treatments done. Issue it to number it, take payment by UPI, cash or card, and send the receipt link on WhatsApp."],
    ["Reminders and recalls", "Reminders go at 6 pm for the next day; recalls at 11 am when a check-up is due. In Settings, choose whether they go on their own or wait for approval."],
  ],
  presets: ({ nextDay }) => [
    { text: `Can I book a cleaning on ${nextDay} evening after 6?` },
    { text: "I need to move my appointment to next week" },
    { text: "Severe toothache since morning, my cheek is swollen" },
    { text: "What are your timings on Sunday?" },
    { text: "1" },
  ],
  links: { lab_order: () => "/lab" },
  teamLink: { entity: "provider", label: "They are this dentist (optional)", placeholder: "Not a dentist", hint: "So their calendar and prescriptions start with them." },
  aiTasks: { "dental.intent": "Reading patients' WhatsApp messages" },
};
