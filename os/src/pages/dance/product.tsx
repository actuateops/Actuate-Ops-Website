// Dance OS in the app: its pages (Today, the timetable and roll calls,
// students, fees, free trials, instructors and their pay, shows, private
// and wedding work, exams, reports), the Studio settings tab, the set-up
// step, data lists, help, the WhatsApp simulator's examples and what it
// says after each outcome, billing words, where its records open, the
// team link to an instructor and its AI task's name.

import { lazy } from "react";
import { page } from "../../app/page.tsx";
import type { UiProduct } from "../../app/registry.ts";
import { danceRoutes } from "./routes.tsx";

const StudioTab = lazy(() => import("./StudioTab.tsx").then((m) => ({ default: m.StudioTab })));

const toStudent = (id: string, rec?: { parent_id?: string | null }) => (rec?.parent_id ? `/students/${rec.parent_id}` : null) ?? (id ? "/students" : null);

export const danceUi: UiProduct = {
  id: "dance",
  routes: danceRoutes,
  settingsTabs: [{ id: "studio", label: "Studio", panel: (d) => page(<StudioTab d={d} />) }],
  setup: {
    text: "Add your rooms, styles and opening hours, then your fee plans, instructors and batches (each with its days and times). Import your students from Excel or a CSV file, then enrol them in their batches.",
    links: [
      ["/settings/studio", "Rooms, styles, batches and fee plans"],
      ["/import/student", "Import students"],
    ],
  },
  exports: [
    ["student", "Students"],
    ["batch", "Batches"],
    ["enrolment", "Enrolments"],
    ["attendance", "Attendance"],
    ["trial", "Free trials"],
    ["invoice", "Invoices"],
    ["payment", "Payments"],
    ["fee_plan", "Fee plans"],
    ["instructor", "Instructors"],
    ["choreo", "Choreography bookings"],
    ["exam", "Exam entries"],
  ],
  imports: [
    ["student", "Students"],
    ["fee_plan", "Fee plans"],
    ["instructor", "Instructors"],
  ],
  help: [
    ["Today and the roll call", "Today lists every class in time order with where its roll call stands. Open the roll call on a phone at the door: tap present, absent or excused for each student (medical notes show beside their name), mark make-up and trial visitors, then save. Class packs count down as you save."],
    ["Absences and make-ups", "When a parent says a child can't come, on WhatsApp or at the desk, the class is marked excused. It can be made up in another batch of the same style and level that suits their age, before the time to make it up runs out (Settings, Studio). The reply offers the classes with a free place; when the parent picks one, it's booked. When no class is left to make it up in (a class missed on the last class day of the month, say), the reply says so, and it isn't counted as a make-up to use."],
    ["Free trials", "Trials booked on WhatsApp, the website or at the desk take a place in the class. A reminder goes at 6 pm the evening before and a follow-up the day after. Mark who came, then Join them: the student, their enrolment and the first invoice in one step."],
    ["Fees", "On the fee day the fee run makes one invoice per enrolment, with the brother or sister discount, and sends each family theirs on WhatsApp with a UPI link. Reminders follow after the due date. Run it yourself from Fees after enrolling someone new; anything already billed is skipped."],
    ["Class changes and holidays", "Cancel a class, give it to another instructor or move it from the timetable, and the families are told on WhatsApp, now or at 9 am two days before. Free trials booked into a cancelled class go to Needs a person to rebook. Holidays in Settings, Studio close the studio for the day."],
    ["Shows, private work and pay", "Each show has its dances in running order, their dancers and rehearsals, and bills costume fees per dancer. Sangeet and first dance enquiries are priced from your packages, quoted on WhatsApp and billed as an advance and a balance. Instructor pay is worked out per class taught or as a share of the fees."],
  ],
  presets: ({ about }) => {
    const first = about?.entity === "student" && about.title ? about.title.split(/\s+/)[0]! : "Aarav";
    return [
      { text: "Hi, do you have Bollywood classes for my 7 year old? After school on weekdays would be best." },
      { text: first === "Aarav" ? "Aarav can't come today, he has a fever" : `${first} can't come today, down with a fever` },
      { text: "Hi, we're planning a sangeet for 8 people in about 3 weeks. Can you choreograph 4 songs at our home in Khar?" },
      { text: "Hi, how much do we owe for this month? Can I pay by UPI?" },
      { text: "1" },
    ];
  },
  outcomes: {
    offer: "A batch that fits was offered with two free trial times. Reply with 1 or 2, and the names, to book.",
    find_ask: "It asked who the class is for and their age, to find a batch that fits.",
    no_fit: "No batch fits what they asked for, so it went to a person with the closest batches.",
    no_trial: "A batch fits but has no free trial place in the next three weeks, so it went to a person.",
    trial_names: "It asked for the names before booking the free trial.",
    trial: "The free trial booking was drafted. Approving it books the place and sends the confirmation.",
    excused: "The class was marked as missed with notice, with the make-up classes that fit, or why it can't be made up.",
    no_class: "They have no class that day, so the reply says when the next one is.",
    makeup_offer: "Make-up classes that fit were offered. Reply with a number to book one.",
    makeup: "The make-up booking was drafted. Approving it books the place.",
    makeup_rule: "It explained how make-up classes work.",
    fees: "What's due (or the fee plans, for someone new) was drafted for a person to check.",
    timings: "It answered with the class timings.",
    holidays: "It answered with the holidays and opening hours.",
    sangeet: "A choreography enquiry was made in Private and wedding, priced from your packages, and the reply waits for a person.",
    hire: "It went to a person with the studio's free times that day.",
    show: "It answered with the show's date, venue, next rehearsal and costume fee.",
    wear: "It answered with what to wear and bring.",
  },
  billing: {
    party: "student",
    sub: "Fee, costume and exam invoices to families, choreography advances and studio hire, with UPI links in the studio's name.",
  },
  links: {
    student: (id) => `/students/${id}`,
    batch: (id) => `/timetable/${id}`,
    trial: () => "/trials",
    choreo: (id) => `/private/choreo/${id}`,
    instructor: () => "/instructors",
    show: (id) => `/shows/${id}`,
    show_item: (_id, rec) => (rec?.parent_id ? `/shows/${rec.parent_id}` : "/shows"),
    show_entry: (_id, rec) => (rec?.parent_id ? `/shows/${rec.parent_id}` : "/shows"),
    class_change: (_id, rec) => (rec?.parent_id ? `/timetable/${rec.parent_id}` : "/timetable"),
    attendance: (id, rec) => toStudent(id, rec),
    enrolment: (id, rec) => toStudent(id, rec),
    practice_note: (id, rec) => toStudent(id, rec),
    exam: () => "/exams",
    fee_plan: () => "/fees?tab=plans",
    payout: () => "/payouts",
    private_lesson: () => "/private?tab=lessons",
    hire: () => "/private?tab=hire",
  },
  teamLink: { entity: "instructor", label: "They are this instructor (optional)", placeholder: "Not an instructor", hint: "So Today, the timetable and roll calls start with their own classes." },
  aiTasks: { "dance.read": "Reading messages from students, parents and customers" },
};
