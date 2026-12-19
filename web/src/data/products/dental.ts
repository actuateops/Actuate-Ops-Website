// Dental OS (/products/dental). What it does comes from the product itself
// (os/README.md, os/shared/products/dental/, the clinic core in
// os/worker/clinic.ts, os/worker/clinic-site.ts and os/shared/clinic/, and
// os/worker/dental.ts). It runs as a demo for a made-up clinic and isn't
// live with any business.
import type { Product, Shot } from "../products.ts";

const img = (name: string) => `/images/products/dental/${name}.webp`;

const SHOTS = {
  today: {
    src: img("today"),
    width: 1200,
    height: 750,
    title: "Today, in the back office",
    alt: "The Today screen of the Dental OS back office for the made-up Smileline Dental: counts of today's appointments, patients waiting or in the chair, money collected and items that need a person, the day's appointments in time order with one patient's medical alert in red, lab work due back and low stock.",
  },
  chart: {
    src: img("chart"),
    width: 1200,
    height: 750,
    title: "A patient's dental chart",
    alt: "A patient's dental chart: the adult teeth numbered 11 to 48 by quarter, a root canal done and a crown planned on tooth 36, decay found on tooth 27 and a filling on tooth 46, with the latest entries listed on the right.",
  },
  plans: {
    src: img("plans"),
    width: 1200,
    height: 750,
    title: "A treatment plan, visit by visit",
    alt: "A treatment plan for a root canal and crown on the lower left: three treatments with their tooth, visit and price, two marked done, the plan total and what's done so far, a note for the patient and a button to bill the done treatments.",
  },
  website: {
    src: img("website"),
    width: 1200,
    height: 750,
    title: "The clinic's own website",
    alt: "The clinic's website on a computer: a box asking what brings you in, the next free times live from the diary with Book buttons, a tooth chart for estimates, the dentists with their next free times, today's opening hours, and the assistant's panel on the right.",
  },
  estimate: {
    src: img("estimate"),
    width: 1200,
    height: 750,
    title: "An estimate from the price list",
    alt: "Prices and estimates on the clinic's website: a tooth chart to tap, and the assistant's estimate for tooth 36, a root canal and then a choice of two crowns, shown as a price range over about four visits, with a note that the dentist confirms the plan and the cost after looking.",
  },
  websitePhone: {
    src: img("website-phone"),
    width: 420,
    height: 909,
    title: "The website, on a phone",
    alt: "The clinic's website on a phone: a greeting, the assistant's box, the next free times with Book buttons, shortcuts to book, tooth pain, prices and kids, and the start of the list of dentists.",
  },
  patientPhone: {
    src: img("patient-page-phone"),
    width: 420,
    height: 909,
    title: "A patient's own page",
    alt: "A patient's own page on a phone, opened from WhatsApp: her next visit with the treatment, the dentist and the address, buttons to add it to a calendar or cancel it, and her treatment plan with each step marked done or next.",
  },
} satisfies Record<string, Shot>;

// ---------------------------------------------------------------------------

export const DENTAL: Product = {
  slug: "dental",
  card: {
    for: "Dental clinics",
    body: "For dental clinics with one or more dentists and chairs.",
    covers: [
      "Calendar by dentist and chair",
      "Patients with medical alerts",
      "Dental chart and treatment plans",
      "Prescriptions and consent forms",
      "Billing, lab orders and stock",
      "A website with an assistant and booking",
    ],
    shot: SHOTS.website,
  },
  /** In the breadcrumb. */
  name: "Dental OS",
  seoTitle: "Dental OS, a white-label system for dental clinics",
  description:
    "Dental OS is a back office and website for dental clinics, set up under your name by Actuate Ops: calendar, patients, dental chart, plans, billing and booking.",
  title: "Dental OS.",
  lede: "A back office and website for a dental clinic, under your name. It keeps the diary by dentist and chair, holds each patient's chart and treatment plan, and lets patients book, ask and see their own visits online.",
  demoNote: "Shown here as a demo for a made-up clinic, Smileline Dental. It isn't live with a business yet.",
  whatsapp: "Hi Actuate Ops, I run a dental clinic and I'd like to talk about Dental OS.",
  what: {
    eyebrow: "What it is",
    title: "One system for the front desk, the chair and the website.",
    shot: SHOTS.today,
    body: "Dental OS runs a dental clinic's day: the calendar by dentist and chair, patients and their medical alerts, the dental chart, treatment plans, prescriptions, bills, lab work and stock. The same diary and price list reach WhatsApp and the clinic's own website, so a patient sees real free times and the clinic's own prices wherever they ask. We set it up for one clinic at a time, under that clinic's name.",
  },
  modules: {
    eyebrow: "Modules",
    title: "The back office, module by module.",
    body: "Each module is switched on or off for each clinic. Today, the calendar, patients and Needs a person are always on.",
    groups: [
      {
        name: "Clinic core",
        sub: "What every clinic runs on.",
        shots: [SHOTS.chart, SHOTS.plans],
        items: [
          { name: "Calendar", body: "Appointments by dentist and chair, by day or by week. Each patient goes from booked to waiting, into the chair and done, and no-shows are marked." },
          { name: "Patients", body: "Each patient's record with medical alerts, allergies, conditions and medicines, family, visits, X-rays and files, bills and money due." },
          { name: "Dental chart", body: "Adult and children's teeth, with what was found, what's planned and what's done on each tooth and surface." },
          { name: "Treatment plans", body: "Treatments by tooth and visit, with their prices. The done treatments become a draft bill in one step." },
          { name: "Clinical notes and prescriptions", body: "Notes for each visit, and prescriptions the patient gets as a link on WhatsApp." },
          { name: "Consent forms", body: "Start from a ready text and add what's specific to the patient. The patient signs by typing their full name." },
          { name: "Reminders and recalls", body: "A WhatsApp reminder the day before each visit, a recall when a check-up is due, and a review request after a visit if you want one." },
        ],
      },
      {
        name: "The website and the patient's page",
        sub: "Where patients find you, ask and book.",
        shots: [SHOTS.website, SHOTS.estimate],
        items: [
          { name: "The AI-first website", body: "Your own website with an assistant beside every screen, answering from your diary, prices and notes, in English or Hindi." },
          { name: "Prices and estimates", body: "Patients tap a tooth or name a treatment and see an estimate from your price list. It always says the dentist confirms the cost after looking." },
          { name: "Booking page", body: "Real free times from the diary for the treatments you choose. Each booking is confirmed on WhatsApp." },
          { name: "The patient's own page", body: "Opened from a link on WhatsApp: their next visit, treatment plan, bills, prescriptions and aftercare advice. They can move a visit to another free time with the same dentist, or cancel it." },
        ],
      },
      {
        name: "Money and the back room",
        sub: "Bills, the lab, supplies and the numbers.",
        items: [
          { name: "Billing", body: "Invoices and receipts in your name, sent on WhatsApp with a UPI link. Overdue bills are listed oldest first." },
          { name: "Lab orders", body: "Crowns, bridges, dentures and aligners, from sent to received to fitted, with redos. Work due back soon shows on Today." },
          { name: "Stock", body: "Consumables counted in and out. Anything at or below its reorder level shows on Today." },
          { name: "WhatsApp", body: "One inbox for the clinic's WhatsApp, with drafted replies for the front desk to approve." },
          { name: "Reports", body: "Money collected and still owed, the no-show rate, plans accepted, how patients paid, top treatments and each dentist's work, with a visiting consultant's share." },
        ],
      },
    ],
  },
  roles: {
    eyebrow: "Who sees what",
    title: "Each person sees their part.",
    body: "Four roles come with it, and you choose who has which. Only the owner and the dentists change clinical records. Assistants have no access to billing.",
    items: [
      { name: "Owner", body: "Everything, including settings, the brand and the team.", tag: "Sees everything" },
      { name: "Dentist", body: "The calendar, patients, all clinical records and lab orders. Sees billing, stock, WhatsApp and reports.", tag: "Writes clinical records" },
      { name: "Front desk", body: "The calendar, patients, billing, WhatsApp, lab orders and stock. Reads clinical records and sees reports.", tag: "Reads clinical records" },
      { name: "Assistant", body: "Sees the calendar, patients and clinical records. Keeps stock and lab orders.", tag: "No billing" },
    ],
  },
  ai: {
    eyebrow: "AI and people",
    title: "AI where it helps. A person where it matters.",
    body: "AI reads and drafts. Free times always come from the diary and prices from your own list, never from a model.",
    phones: [SHOTS.websitePhone, SHOTS.patientPhone],
    helpsTag: "AI",
    helpsTitle: "Where AI helps",
    helps: [
      { name: "WhatsApp replies", body: "It reads patients' messages in English, Hindi, Kannada and other languages, and works out whether they want to book, move, cancel or confirm, and when. The software finds the free times and drafts the reply. You choose how far it goes: shadow (it drafts, nothing is sent), assisted (a person approves each one) or within limits (routine bookings, moves, cancellations and confirmations go on their own)." },
      { name: "Spotting what's urgent", body: "Pain, swelling, bleeding or fever in a message is marked urgent and goes to the top of Needs a person." },
      { name: "The website's assistant", body: "It answers visitors from your own diary, prices and notes, finds real free times, suggests which dentist to see and works out an estimate. Any number it writes has to come from your own facts, so it can't make up a price, a time or a date. It hands over to a person whenever they ask." },
    ],
    personTag: "A person",
    personTitle: "Where a person decides",
    person: [
      "Anything clinical on WhatsApp waits for a person, and the drafted reply tells the patient a dentist will call.",
      "Questions about money, and anything unclear, wait in one queue: Needs a person.",
      "A photo sent from the website waits for a dentist to look at. It isn't a diagnosis.",
      "The dentist sets each treatment plan. An online estimate is only a guide until the dentist has looked.",
      "When a patient moves or cancels a visit on their page, the front desk is told and decides who gets the free time.",
    ],
  },
  rules: {
    eyebrow: "Rules it keeps",
    title: "The rules a dental clinic works to, built in.",
    body: "This is what the software does. It isn't medical, legal or tax advice, and your dentists and your accountant still have the final word.",
    items: [
      { name: "No double booking", body: "A dentist or a chair can't be booked twice for the same time. The calendar, WhatsApp and the booking page all check before an appointment is saved." },
      { name: "Medical alerts in red", body: "A patient's medical alert, such as diabetes or blood thinners, is shown in red wherever they appear, including today's list." },
      { name: "It never diagnoses", body: "The website's assistant suggests a visit or a dentist but never says what someone has. If something sounds urgent, it asks them to call the clinic now." },
      { name: "Patients book only what you allow", body: "Online, patients book only the treatments you choose, or consultations, check-ups and children's visits if you choose none, up to 30 days ahead. Anything else starts with a consultation." },
      { name: "GST set per treatment", body: "Each treatment starts at 0% GST, and you set a rate on any that are taxable, such as some cosmetic work. A bill made from a treatment plan uses each treatment's own rate." },
      { name: "Limits on messages", body: "Reminders and recalls go only to patients who use WhatsApp on their number. No recall goes to someone with a visit already booked, and a review request goes at most once in six months." },
    ],
  },
  setup: {
    eyebrow: "Setting it up",
    title: "How we set it up for your clinic.",
    body: "Step by step, with your team, and with your old system still there until you're sure.",
    stepLabel: "Step",
    steps: [
      { title: "The Sprint", body: "We sit with your team for two weeks and see how the clinic really runs: the front desk, the chairs, the dentists' diaries, the bills and the exceptions." },
      { title: "Choose the modules", body: "Together we pick what to switch on now and what can wait." },
      { title: "Your brand and domain", body: "Your name, logo and colour on everything, and your website on your own domain." },
      { title: "Move your data in", body: "Patients and their medical alerts, your treatments and prices, the dentists and their hours, and the appointments already booked come across, and we check them with you." },
      { title: "Run alongside your old system", body: "For a while it runs next to what you use now. We train the front desk, the dentists and the assistants on your own data, so they can compare before anything depends on it." },
      { title: "Go live", body: "When you're happy, it becomes the system you run on. We keep it running and change it as you do." },
    ],
  },
  demo: {
    eyebrow: "About the demo",
    title: "What you see here is a demo.",
    body: "Dental OS is built and runs as a demo for a made-up business, Smileline Dental in Jayanagar, Bengaluru. It isn't live with any business yet. The screenshots on this page come from that demo, with made-up data.",
    listTitle: "Simulated in the demo",
    simulated: [
      "WhatsApp runs in a built-in simulator. Messages, drafts and approvals go through the real steps, but nothing reaches a real phone.",
      "AI is switched off. Plain rules stand in for it, so the screens work the same way.",
      "Payments are UPI links and QR codes that pay the clinic's own UPI ID. There's no payment gateway, so someone on the team records each payment.",
      "Signing in is one click as any role. A real install emails a six-digit sign-in code.",
      "The sample data fills itself in again each day.",
    ],
    ask: "Want to see it running? Ask, and we'll walk you through it on a call.",
  },
  talk: {
    eyebrow: "Talk to us",
    title: "Thinking about it for your clinic?",
    body: "Tell us how your clinic works today. We'll say honestly whether Dental OS fits, and what we'd set up first.",
  },
};
