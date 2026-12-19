// Dance OS (/products/dance). What it does comes from the product itself
// (os/README.md, os/shared/products/dance/ and os/worker/products/dance/).
// It runs as a demo for a made-up studio and isn't live with any business.
import type { Product, Shot } from "../products.ts";

const img = (name: string) => `/images/products/dance/${name}.webp`;

const SHOTS = {
  today: {
    src: img("today"),
    width: 1200,
    height: 750,
    title: "Today, in the back office",
    alt: "The Today screen of the Dance OS back office for the made-up Laya Dance Studio: the next class with a button to take its roll call, a roll call from earlier still to take, counts of classes, free trials and messages in Needs a person, fees collected and overdue this month, and today's classes in time order beside who's away.",
  },
  timetable: {
    src: img("timetable"),
    width: 1200,
    height: 750,
    title: "The week's timetable",
    alt: "The timetable for one week by day and room: batches such as Bollywood kids, Hip-hop, Contemporary and Kathak, each with its time, ages, level, instructor and places left, and small tags for a free trial or a make-up class booked in.",
  },
  roll: {
    src: img("roll"),
    width: 1200,
    height: 750,
    title: "A roll call, on the day",
    alt: "The roll call for a Bharatanatyam class: counts of present, absent, excused and not marked, a note that no other batch has the same style and level so a class missed here can't be made up, and each student with their age and Present, Absent and Excused buttons.",
  },
  fees: {
    src: img("fees"),
    width: 1200,
    height: 750,
    title: "The month's fees",
    alt: "The Fees screen for December: what was billed, collected, still to pay and overdue, the fee run with its fee day, due day and reminder days, and the month's invoices to parents, each with what it's for, its due date and whether it's paid.",
  },
  website: {
    src: img("website"),
    width: 1200,
    height: 750,
    title: "The studio's own website",
    alt: "The studio's website on a computer: a box to find a class in your own words, a batch finder showing batches with free places and Try free buttons, this week's timetable, fees and plans with the brother or sister discount, and the assistant's panel on the right.",
  },
  trialPhone: {
    src: img("trial-phone"),
    width: 420,
    height: 909,
    title: "A free trial, booked in the chat",
    alt: "The website's assistant on a phone: asked for a free trial of Bollywood kids, it gives the next class, the instructor, the room and the places left, with a form for the parent's name, mobile, the child's name and age, and a Confirm the free trial button.",
  },
  studentPhone: {
    src: img("student-page-phone"),
    width: 420,
    height: 909,
    title: "A family's own page",
    alt: "A family's private page on a phone, opened from WhatsApp: a greeting to the parent, the date the link works until, the child's next class, and the coming classes, each with a Can't come button.",
  },
} satisfies Record<string, Shot>;


// ---------------------------------------------------------------------------

export const DANCE: Product = {
  slug: "dance",
  card: {
    for: "Dance studios",
    body: "For dance studios that teach children and adults in weekly batches.",
    covers: [
      "A weekly timetable with free places",
      "Roll calls and make-up classes",
      "Students and their guardians",
      "Monthly fees with the sibling discount",
      "Free trials, shows and grade exams",
      "A website that books free trials",
    ],
    shot: SHOTS.website,
  },
  /** In the breadcrumb. */
  name: "Dance OS",
  seoTitle: "Dance OS, a white-label system for dance studios",
  description:
    "Dance OS is a back office and website for dance studios, set up under your name by Actuate Ops: timetable, roll calls, make-ups, fees, free trials and shows.",
  title: "Dance OS.",
  lede: "A back office and website for a dance studio, under your name. It runs the weekly timetable, the roll call and make-up classes, and bills each month's fees with the brother or sister discount. Families find a class and book a free trial on WhatsApp or the studio's own website.",
  demoNote: "Shown here as a demo for a made-up studio, Laya Dance Studio. It isn't live with a business yet.",
  whatsapp: "Hi Actuate Ops, I run a dance studio and I'd like to talk about Dance OS.",
  what: {
    eyebrow: "What it is",
    title: "One system for the front desk, the classes and the website.",
    shot: SHOTS.today,
    body: "Dance OS runs a dance studio's week: the timetable of batches, roll calls and make-up classes, students and their guardians, fees, free trials, instructors and their pay, shows, sangeet choreography, private lessons, studio hire and grade exams. The same timetable and fees reach WhatsApp and the studio's own website, so a family sees the same free places and fees wherever they ask. We set it up for one studio at a time, under that studio's name.",
  },
  modules: {
    eyebrow: "Modules",
    title: "The back office, module by module.",
    body: "Each module is switched on or off for each studio. A studio with one room and a few batches needs less than one with shows, exams and wedding work.",
    groups: [
      {
        name: "Studio core",
        sub: "What every studio runs on.",
        shots: [SHOTS.timetable, SHOTS.roll],
        items: [
          { name: "Timetable", body: "Batches by style, age and level, repeating every week, each with its room, instructor and places. Holidays and one-off changes too: a cancelled class, another instructor, a new time or room, with the families told on WhatsApp." },
          { name: "Students", body: "Each student with their parent's or guardian's contact, batches, medical notes, emergency contact and costume size." },
          { name: "Attendance", body: "A roll call on a phone at the door, with medical notes beside each name. Missed classes earn make-up credits, class packs count down, and instructors add practice notes." },
          { name: "Free trials", body: "Booked on WhatsApp, the website or at the desk, each taking a place in the class. A reminder goes the evening before and a follow-up the day after. Joining makes the student, their enrolment and the first invoice in one step." },
          { name: "Instructors", body: "Your instructors, their styles and batches, and a short bio for the website. Each one signs in to their own batches and roll calls." },
          { name: "Shows", body: "The annual show and competitions: dances in running order, their dancers, rehearsals with reminders the day before, and costume fees billed to each family." },
          { name: "Exams", body: "Grade exam entries for classical styles, with the board, grade, exam fee and result." },
        ],
      },
      {
        name: "The website and the family's page",
        sub: "Where families find you and keep up.",
        shots: [SHOTS.website],
        items: [
          { name: "The AI-first website", body: "Your own website with an assistant beside every screen: this week's timetable with free places, fees and plans, the instructors and the show countdown, in English or Hindi." },
          { name: "The family's own page", body: "Opened from a link on WhatsApp: the next classes with a Can't come button, attendance this month, make-up classes to book, fees with a UPI link, the show and its costume fee, practice notes and exams." },
        ],
      },
      {
        name: "Money and private work",
        sub: "Fees, pay and the work outside batches.",
        shots: [SHOTS.fees],
        items: [
          { name: "Fees", body: "Monthly and quarterly plans, class packs and drop-in classes. On the fee day the fee run makes one invoice per enrolment and sends each family theirs on WhatsApp, with reminders after the due date." },
          { name: "Billing", body: "Fee, costume and exam invoices, choreography advances and studio hire, with receipts and UPI links in your name." },
          { name: "Private and wedding work", body: "Sangeet and couple's first dance bookings priced from your packages, with their sessions and reminders, billed as an advance and a balance. Private lessons and studio hire, priced from your rates." },
          { name: "Instructor pay", body: "What each instructor is owed for the month, per class taught or as a share of the fees for their batches. A covered class counts for whoever took it." },
          { name: "Reports", body: "Students by style and batch, attendance, who stays, how free trials turn into students, fees, private work and instructor pay." },
        ],
      },
    ],
  },
  roles: {
    eyebrow: "Who sees what",
    title: "Each person sees their part.",
    body: "Three roles come with it, and you choose who has which. Instructors never see money. Instructor pay is for the owner only.",
    items: [
      { name: "Owner", body: "Everything, including money, instructor pay, settings and the team.", tag: "Sees everything" },
      { name: "Instructor", body: "Their own batches and roll calls, their students' details with medical and practice notes, shows and exams.", tag: "No money" },
      { name: "Front desk", body: "Students, the timetable, roll calls, free trials, fees, billing, shows, private bookings, exams, WhatsApp, Needs a person and reports.", tag: "No instructor pay" },
    ],
  },
  ai: {
    eyebrow: "AI and people",
    title: "AI where it helps. A person where it matters.",
    body: "AI reads messages and drafts replies. Free places, make-ups and fees always come from your timetable and fee plans, never from a model.",
    phones: [SHOTS.trialPhone, SHOTS.studentPhone],
    helpsTag: "AI",
    helpsTitle: "Where AI helps",
    helps: [
      { name: "WhatsApp replies", body: "It reads messages from students and parents, in English, Hindi or Hinglish, about finding a class, free trials, absences and make-ups, timings, holidays, fees and the show, and drafts the reply. You choose how far it goes: shadow (it drafts, nothing is sent), assisted (a person approves each one) or within limits (class suggestions, trial bookings, absences and make-ups go on their own)." },
      { name: "Sangeet enquiries", body: "From a message about a sangeet or a first dance, it picks out the dancers, songs, date and place. The estimate comes from your packages, and the booking is made in Private and wedding for a person to check." },
      { name: "The website's assistant", body: "Told who the class is for and when they're free, it finds a batch with free places and books the free trial in the chat. It explains fees with the sibling discount, and hands over to a person whenever they ask." },
    ],
    personTag: "A person",
    personTitle: "Where a person decides",
    person: [
      "Fee questions, sangeet and studio hire enquiries, and anything unclear, wait in one queue: Needs a person.",
      "When no batch fits what a family asked for, a person suggests the nearest one.",
      "Free trials booked into a cancelled class go to a person to rebook.",
      "A person marks who came to a free trial and joins them as a student.",
      "Each roll call is taken by a person, on the day of the class or after it.",
      "In assisted mode, each run of fee messages and reminders waits as one batch to approve.",
    ],
  },
  rules: {
    eyebrow: "Rules it keeps",
    title: "The rules a studio runs by, built in.",
    body: "This is what the software does, with the numbers you set in Settings. It isn't legal or tax advice.",
    items: [
      { name: "A guardian for every child", body: "Anyone under 18 needs a parent or guardian and their mobile number. Every message and invoice about a child goes to that person." },
      { name: "No batch over its places", body: "Free places on a date are the batch's places less its students, free trials and make-up classes booked. A full class takes no new student, trial or make-up." },
      { name: "Make-ups by your rule", body: "A missed class is made up in another batch of the same style and level that suits the student's age, by the end of the month or within 30 days, up to a limit each month. When no class is left to make it up in, nobody is told they can." },
      { name: "The sibling discount", body: "A brother or sister on the same mobile number who already learns at the studio gets your discount on plans that allow it, shown on the invoice." },
      { name: "Fees billed once", body: "The fee run skips anything already billed for the month, registration is billed once per student, and a re-run never sends the same message twice." },
      { name: "No room booked twice", body: "Studio hire and private lessons are checked against the room's classes, rehearsals and choreography sessions before they're booked." },
    ],
  },
  setup: {
    eyebrow: "Setting it up",
    title: "How we set it up for your studio.",
    body: "Step by step, with your team, and with your registers and sheets still there until you're sure.",
    stepLabel: "Step",
    steps: [
      { title: "The Sprint", body: "We sit with your team for two weeks and see how the studio really runs: the front desk, the classes, the fees and the exceptions." },
      { title: "Choose the modules", body: "Together we pick what to switch on now and what can wait." },
      { title: "Your brand and domain", body: "Your name, logo and colour on everything, and your website on your own domain." },
      { title: "Move your data in", body: "Your rooms, styles, fee plans and batches are set up. Students with their guardians, and your instructors, come across from your sheets, each student enrolled in their batches, and we check them with you." },
      { title: "Run alongside your old way", body: "For a while it runs next to your registers and sheets. Instructors try the roll call on their phones, and the front desk compares the fees before anything depends on it." },
      { title: "Go live", body: "When you're happy, it becomes the system you run on. We keep it running and change it as you do." },
    ],
  },
  demo: {
    eyebrow: "About the demo",
    title: "What you see here is a demo.",
    body: "Dance OS is built and runs as a demo for a made-up business, Laya Dance Studio in Bandra West, Mumbai. It isn't live with any business yet. The screenshots on this page come from that demo, with made-up data.",
    listTitle: "Simulated in the demo",
    simulated: [
      "WhatsApp runs in a built-in simulator. Messages, drafts and approvals go through the real steps, but nothing reaches a real phone.",
      "AI is switched off. Plain rules stand in for it, so the screens work the same way.",
      "Fees are paid by UPI links and QR codes to the studio's own UPI ID. There's no payment gateway, so someone at the studio records each payment.",
      "Signing in is one click as any role. A real install emails a six-digit sign-in code.",
      "The sample data fills itself in again each day.",
    ],
    ask: "Want to see it running? Ask, and we'll walk you through it on a call.",
  },
  talk: {
    eyebrow: "Talk to us",
    title: "Thinking about it for your studio?",
    body: "Tell us how your studio works today. We'll say honestly whether Dance OS fits, and what we'd set up first.",
  },
};
