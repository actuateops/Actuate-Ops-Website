// OB/GYN OS (/products/obgyn). What it does comes from the product itself
// (os/README.md, os/shared/products/obgyn/, os/worker/products/obgyn/ and
// the clinic core it runs on; its rules are tested in
// os/test/obgyn-rules.test.ts and os/test/obgyn.test.ts). It runs as a demo
// for a made-up clinic and isn't live with any business.
import type { Product, Shot } from "../products.ts";

const img = (name: string) => `/images/products/obgyn/${name}.webp`;

const SHOTS = {
  today: {
    src: img("today"),
    width: 1200,
    height: 750,
    title: "Today, in the back office",
    alt: "The Today screen of the OB/GYN OS back office for the made-up Janani Women's Clinic: counts of today's appointments, patients here now, ongoing pregnancies and items that need a person, the day's diary with each pregnant patient's week, and a panel of flags for the doctor to review.",
  },
  pregnancy: {
    src: img("pregnancy"),
    width: 1200,
    height: 750,
    title: "A pregnancy on the clinic's schedule",
    alt: "One patient's pregnancy at 20 weeks 3 days: her due date, her last period and the trimester bar, then the clinic's schedule as her timeline, with the first visit, dating scan and NT scan done, a visit booked, and the anomaly scan due now with a Book button.",
  },
  register: {
    src: img("register"),
    width: 1200,
    height: 750,
    title: "The Form F register",
    alt: "The Form F register for December: four forms, three complete and one incomplete, the monthly report not sent yet and due by the 5th of January, a note listing what the incomplete form still needs, and each form's number, date, name, indication, doctor and status.",
  },
  website: {
    src: img("website"),
    width: 1200,
    height: 750,
    title: "The clinic's own website",
    alt: "The clinic's website on a computer: a box asking how we can help, the next free times by doctor, a due date tool, the clinic's doctors, today's opening hours with the labour room open 24 hours, and the assistant's panel on the right, which says it never diagnoses and never discusses the baby's sex.",
  },
  danger: {
    src: img("danger"),
    width: 1200,
    height: 750,
    title: "A danger sign gets one answer: call now",
    alt: "The website's assistant answering a visitor who wrote that she is bleeding and has bad pain: it asks her to call the clinic now, with a large Call button, says the labour room is open 24 hours, lists the danger signs that need a doctor straight away, and gives the address and the ambulance number.",
  },
  websitePhone: {
    src: img("website-phone"),
    width: 420,
    height: 909,
    title: "The website, on a phone",
    alt: "The clinic's website on a phone: a greeting, the assistant's box in English or Hindi, the labour room's number for emergencies, the due date tool and the next free times, with a tab bar for Home, Ask, Pregnancy and Your page.",
  },
  pagePhone: {
    src: img("page-phone"),
    width: 420,
    height: 909,
    title: "Her page opens with her date of birth",
    alt: "A patient's private page on a phone, opened from a WhatsApp link: a greeting with her first name, how long the link works, and a box asking for her date of birth to open the page, with the note that it's checked against her records and never shown.",
  },
} satisfies Record<string, Shot>;


// ---------------------------------------------------------------------------

export const OBGYN: Product = {
  slug: "obgyn",
  card: {
    for: "Women's health and maternity clinics",
    body: "For women's health clinics and maternity homes that care for patients through pregnancy and beyond.",
    covers: [
      "Pregnancies on the clinic's own schedule",
      "Antenatal visits with the blood pressure flag",
      "Scans with the Form F register and report",
      "Labs, vaccines and screening recalls",
      "The maternity home's beds and packages",
      "A website with an assistant, and her own page",
    ],
    shot: SHOTS.website,
  },
  /** In the breadcrumb. */
  name: "OB/GYN OS",
  seoTitle: "OB/GYN OS, a white-label system for women's health clinics",
  description:
    "OB/GYN OS is a back office and website for women's health and maternity clinics, set up under your name by Actuate Ops: pregnancies, scans, Form F and beds.",
  title: "OB/GYN OS.",
  lede: "A back office and website for a women's health and maternity clinic, under your name. It follows each pregnancy on your own schedule, keeps the Form F register the PCPNDT Act needs, and keeps every message to a patient discreet.",
  demoNote: "Shown here as a demo for a made-up clinic, Janani Women's Clinic. It isn't live with a business yet.",
  whatsapp: "Hi Actuate Ops, I run a women's health clinic and I'd like to talk about OB/GYN OS.",
  what: {
    eyebrow: "What it is",
    title: "One system for the clinic, the scan room and the maternity home.",
    shot: SHOTS.today,
    body: "OB/GYN OS runs a women's health clinic's day: the calendar by doctor and room, patients, each pregnancy from the first visit to the check after the birth, antenatal visits, scans and Form F, lab tests and vaccines, consultations, the maternity home's beds and bills. It runs on the same clinic core as our Dental OS, in a doctor's words. Nothing in it records, works out or tells the baby's sex. We set it up for one clinic at a time, under that clinic's name.",
  },
  modules: {
    eyebrow: "Modules",
    title: "The back office, module by module.",
    body: "Some modules are switched on or off for each clinic. A clinic with no ultrasound leaves out scans, and one with no beds leaves out the maternity home.",
    groups: [
      {
        name: "Patients and pregnancy care",
        sub: "What every clinic runs on.",
        shots: [SHOTS.pregnancy],
        items: [
          { name: "Calendar and booking", body: "Appointments by doctor and room, each as long as its service needs, with a booking page for patients." },
          { name: "Patients", body: "Every patient's record with her medical alerts, shown in red wherever she appears, her history and documents." },
          { name: "Pregnancy care", body: "The due date 280 days after her last period, unless the dating scan gives another, and her week and trimester. The clinic's own schedule becomes her timeline: done, booked, due now, overdue or later." },
          { name: "Antenatal visits", body: "Weight, blood pressure, the baby's heartbeat and the rest at each visit. Blood pressure at or over the clinic's limit goes to her doctor as a flag for review, not a diagnosis." },
          { name: "Consultations", body: "Consultation notes, prescriptions, consent forms, and Pap smear and HPV test recalls." },
        ],
      },
      {
        name: "Scans, tests and the maternity home",
        sub: "The records the law and the ward depend on.",
        shots: [SHOTS.register],
        items: [
          { name: "Scans and Form F", body: "Scan records and their reports. Every scan in pregnancy gets its Form F, filled in from her records and numbered in that month's register, with the monthly report ready to download." },
          { name: "Lab tests and vaccines", body: "Tests from ordered to result. A result marked abnormal goes to the doctor and stays flagged until a doctor has seen it. Vaccines with their due dates." },
          { name: "Maternity home", body: "The bed board, admissions to a free bed, delivery packages billed with the deposit, and discharge with the doctor's summary." },
          { name: "Billing", body: "Bills with UPI links, the pregnancy care package, and private room days beyond a package." },
          { name: "Reports", body: "Antenatal registrations, deliveries by type and the caesarean rate, scans by type, Form F completeness, revenue by service and collections." },
        ],
      },
      {
        name: "The website and her own page",
        sub: "Where patients find you and keep track.",
        shots: [SHOTS.website, SHOTS.danger],
        items: [
          { name: "The AI-first website", body: "Your own website with an assistant beside every screen, answering from your diary, prices and notes, in English or Hindi. It works out a due date, suggests the right doctor and books a visit or a scan." },
          { name: "WhatsApp", body: "Bookings, moves, reminders and answers from her own records, with a person on anything clinical. No message that starts a conversation names a test, a scan or a pregnancy." },
          { name: "The patient's own page", body: "Opened from a link on WhatsApp, and then with her date of birth: her dates, what's next in the schedule, visits, reports, vaccines, bills and prescriptions." },
        ],
      },
    ],
  },
  roles: {
    eyebrow: "Who sees what",
    title: "Each person sees their part.",
    body: "Four roles come with it, and you choose who has which. The front desk sees each pregnancy's dates and schedule, but not her visits, scans, results, risk flags or notes.",
    items: [
      { name: "Owner", body: "Everything, including settings, the brand and the team.", tag: "Sees everything" },
      { name: "Doctor", body: "Everything clinical: pregnancies, visits, scans and Form F, lab tests, consultations and the maternity home. Can see bills, WhatsApp and reports.", tag: "Everything clinical" },
      { name: "Nurse", body: "Vitals at antenatal visits, lab tests, vaccines and admissions. Reads the rest of the clinical record.", tag: "No money" },
      { name: "Front desk", body: "The calendar, patients, bills, WhatsApp and admissions, with each pregnancy's dates and schedule. Blood pressure flags and abnormal results stay out of its queue.", tag: "No clinical detail" },
    ],
  },
  ai: {
    eyebrow: "AI and people",
    title: "AI where it helps. A person where it matters.",
    body: "AI reads and drafts. It never diagnoses, and the plain rules for danger signs and for questions about the baby's sex always count, whatever a model says.",
    phones: [SHOTS.websitePhone, SHOTS.pagePhone],
    helpsTag: "AI",
    helpsTitle: "Where AI helps",
    helps: [
      { name: "WhatsApp replies", body: "It reads patients' messages in English, Hindi, Marathi or a mix, and drafts the reply: bookings, moves and cancellations, her week and due date, reports and prescriptions from her records. You choose how far it goes: shadow (it drafts, nothing is sent), assisted (a person approves each one) or within limits (routine replies go on their own)." },
      { name: "The website's assistant", body: "It answers visitors from your own diary, prices and notes, works out a due date, suggests which doctor to see, and hands over to a person whenever they ask." },
      { name: "Her page's assistant", body: "Behind her date of birth, it answers from her own records: what week she is, when her next visit is, whether a report is ready and which vaccines are due." },
    ],
    personTag: "A person",
    personTitle: "Where a person decides",
    person: [
      "Anything clinical, unclear or about money waits in one queue: Needs a person.",
      "A message with a danger sign puts an urgent item in that queue, for a person to call her.",
      "Blood pressure flags and abnormal results wait for a doctor to review.",
      "Only a doctor writes the discharge summary.",
      "The software prepares the monthly Form F report. A person sends it to the Appropriate Authority and marks it sent.",
    ],
  },
  rules: {
    eyebrow: "Rules it keeps",
    title: "The rules a women's clinic has to keep, built in.",
    body: "This is what the software does. It isn't legal or medical advice, and your doctors make every clinical decision.",
    items: [
      { name: "Nothing records or tells the baby's sex", body: "Under the PCPNDT Act, no record has a place for the sex of a baby before birth, and notes or findings that mention it can't be saved. A patient who asks on WhatsApp or the website gets the law's answer, and an offer of everything else." },
      { name: "A Form F for every scan in pregnancy", body: "Every scan of a pregnant woman gets its Form F, numbered in the month's register. A form counts as complete only with every part filled in and both declarations signed. The monthly report is due by the 5th, the team is reminded on the 1st, and forms can't be deleted." },
      { name: "Danger signs get a call-now reply", body: "A message about bleeding, severe pain, leaking fluid, the baby moving less or another danger sign gets an immediate reply: call the clinic now, the labour room is open 24 hours, or call an ambulance. In shadow mode, where nothing is sent, it's drafted like any reply." },
      { name: "Discreet WhatsApp messages", body: "A message that starts a conversation can be read by anyone who picks up her phone, so it never names a test, a scan, a pregnancy or a condition. It says when and where, or that her page has something new." },
      { name: "Her page needs her date of birth", body: "The link from WhatsApp opens a locked page. Her date of birth, checked against her record, opens the rest, with five tries an hour." },
      { name: "The front desk sees dates, not clinical detail", body: "The front desk books, bills and admits. It sees each pregnancy's dates and schedule, but not her visits, scans, results, risk flags, history or the discharge summary." },
    ],
  },
  setup: {
    eyebrow: "Setting it up",
    title: "How we set it up for your clinic.",
    body: "Step by step, with your team, and with your old system still there until you're sure.",
    stepLabel: "Step",
    steps: [
      { title: "The Sprint", body: "We sit with your team for two weeks and see how the clinic really runs: the front desk, the consulting rooms, the scan room, the ward and the exceptions." },
      { title: "Choose the modules", body: "Together we pick what to switch on now, and set your schedule of visits, scans and tests, your blood pressure limit, your beds and your PCPNDT registration." },
      { title: "Your brand and domain", body: "Your name, logo and colour on everything, and your website on your own domain." },
      { title: "Move your data in", body: "Patients, services and prices come across from your sheets or old software, ongoing pregnancies are registered with their dates, and we check them with you." },
      { title: "Run alongside your old system", body: "For a while it runs next to what you use now, so doctors, nurses and the front desk can compare before anything depends on it." },
      { title: "Go live", body: "When you're happy, it becomes the system you run on. We keep it running and change it as you do." },
    ],
  },
  demo: {
    eyebrow: "About the demo",
    title: "What you see here is a demo.",
    body: "OB/GYN OS is built and runs as a demo for a made-up business, Janani Women's Clinic in Kothrud, Pune. It isn't live with any business yet. The screenshots on this page come from that demo, with made-up patients and data.",
    listTitle: "Simulated in the demo",
    simulated: [
      "WhatsApp runs in a built-in simulator. Messages, drafts and approvals go through the real steps, but nothing reaches a real phone.",
      "AI is switched off. Plain rules stand in for it, so the screens work the same way.",
      "Payments are UPI links and QR codes to the clinic's own UPI ID, with no payment gateway, so someone on the team records each payment.",
      "Sign-in is one click as any role.",
      "The sample data fills itself in again each day.",
    ],
    ask: "Want to see it running? Ask, and we'll walk you through it on a call.",
  },
  talk: {
    eyebrow: "Talk to us",
    title: "Thinking about it for your clinic?",
    body: "Tell us how your clinic works today. We'll say honestly whether OB/GYN OS fits, and what we'd set up first.",
  },
};
