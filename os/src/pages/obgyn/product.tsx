// OB/GYN OS in the app: its own pages (./routes.tsx), the Clinic settings
// tab (the clinic core's, with the pregnancy schedule, limits, beds and the
// PCPNDT registration added), set-up step, data lists, help, the WhatsApp
// simulator's examples and what it says after each outcome, billing words,
// where its records open, the team link and AI task names. The calendar,
// patient list, booking page and patient billing come from the clinic core
// (src/pages/clinic/core.tsx), in its words: doctor, room, service.

import { lazy } from "react";
import { page } from "../../app/page.tsx";
import type { UiProduct } from "../../app/registry.ts";
import { obgynRoutes } from "./routes.tsx";

const ObgynClinicTab = lazy(() => import("./ClinicTab.tsx").then((m) => ({ default: m.ObgynClinicTab })));

export const obgynUi: UiProduct = {
  id: "obgyn",
  routes: obgynRoutes,
  settingsTabs: [{ id: "clinic", label: "Clinic", panel: (d) => page(<ObgynClinicTab d={d} />) }],
  setup: {
    text: "Add your doctors, rooms and service prices, link each step of the pregnancy schedule to a service, and add the maternity home's beds and your PCPNDT registration. Then import your patients from Excel or a CSV file.",
    links: [
      ["/settings/clinic", "Doctors, prices, schedule and beds"],
      ["/import/patient", "Import patients"],
    ],
  },
  exports: [
    ["patient", "Patients"],
    ["appointment", "Appointments"],
    ["pregnancy", "Pregnancies"],
    ["anc_visit", "Antenatal visits"],
    ["scan", "Scans"],
    ["form_f", "Form F register"],
    ["lab_test", "Lab tests"],
    ["vaccine", "Vaccines"],
    ["consult_note", "Consultation notes"],
    ["admission", "Admissions"],
    ["invoice", "Invoices"],
    ["payment", "Payments"],
    ["treatment", "Services and prices"],
  ],
  imports: [
    ["patient", "Patients"],
    ["treatment", "Services and prices"],
  ],
  help: [
    ["Today", "The day's diary with each pregnant patient's week, who's waiting and for which doctor, the steps of each pregnancy's schedule that are overdue or due, due dates in the next two weeks, flags for the doctor and the maternity home's beds."],
    ["Pregnancies and the schedule", "Register a pregnancy from a patient's page or from Pregnancies: her due date is 280 days after her last period, unless the dating scan gives another. The clinic's schedule (Settings, Clinic) becomes her timeline, where each step shows as done, booked, due now, overdue or later, and can be booked at a free time."],
    ["Antenatal visits", "Record weight, blood pressure, fundal height, the baby's heartbeat and urine at each visit. Blood pressure at or over the clinic's limit goes to her doctor in Needs a person straight away: a flag for review, not a diagnosis."],
    ["Scans and Form F", "Every scan in pregnancy gets its Form F at once, numbered in that month's register. A form is complete only when every part is filled in and both declarations are signed. Send the month's report to the Appropriate Authority by the 5th, then mark it sent."],
    ["The baby's sex", "The PCPNDT Act forbids finding out, recording or telling anyone the sex of a baby before birth. Nothing here has a place for it, notes that mention it can't be saved, and a patient who asks on WhatsApp gets the law's answer, kindly."],
    ["Labs and vaccines", "Order a test, mark the sample taken, then enter the result. A result marked abnormal goes to the doctor and stays on Today until a doctor marks it seen. Tdap comes from the schedule; a second HPV dose falls due six months after the first."],
    ["The maternity home", "The bed board shows every bed, who's in it, since when and why. Admitting with a package makes a draft bill and takes the deposit as a payment on it. Discharging frees the bed and saves the summary from the clinic's template; private room days go on a draft bill."],
    ["Reminders", "Schedule, vaccine, postnatal and screening reminders go on WhatsApp at set times (Settings, Scheduled). None of them says which scan, test or condition it's for."],
  ],
  presets: ({ nextDay }) => [
    { text: `Can I book my NT scan on ${nextDay} morning?` },
    { text: "I'm 14 weeks and I've had some bleeding since this morning" },
    { text: "Can you tell me if it's a boy or a girl?" },
    { text: "What week am I?" },
    { text: "Is my report ready?" },
  ],
  outcomes: {
    danger: "It mentions a danger sign: the call-now reply went at once, and an urgent item is in front of the team.",
    pcpndt: "It asks about the baby's sex, so the assistant drafted the answer the PCPNDT Act needs, kindly, and nothing else.",
    week: "The assistant drafted her week, due date and next step from her record.",
    report: "The assistant drafted an answer about her report from her records.",
    rx: "The assistant drafted a reply with a link to her prescription.",
    clinical: "It's a health question, so it went to her doctor with a holding reply.",
  },
  billing: { sub: "Bills for visits, scans, tests, care packages and deliveries: what's been billed and collected, and what patients still owe." },
  links: {
    pregnancy: (id) => `/pregnancies/${id}`,
    anc_visit: (_id, rec) => (rec?.parent_id ? `/pregnancies/${rec.parent_id}?tab=visits` : "/pregnancies"),
    scan: (id) => `/scans?scan=${id}`,
    form_f: (id) => `/scans/form-f/${id}`,
    lab_test: (_id, rec) => (rec?.parent_id ? `/patients/${rec.parent_id}?tab=tests` : "/labs"),
    vaccine: (_id, rec) => (rec?.parent_id ? `/patients/${rec.parent_id}?tab=vaccines` : "/labs?tab=vaccines"),
    consult_note: (_id, rec) => (rec?.parent_id ? `/patients/${rec.parent_id}?tab=notes` : null),
    admission: (id) => `/maternity/${id}`,
  },
  teamLink: { entity: "provider", label: "They are this doctor (optional)", placeholder: "Not a doctor", hint: "So their calendar, visits and declarations start with them." },
  aiTasks: { "obgyn.intent": "Reading patients' WhatsApp and website messages" },
};
