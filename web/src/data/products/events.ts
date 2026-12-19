// Event OS (/products/events). What it does comes from the product itself
// (os/README.md, os/shared/products/events/ and os/worker/events.ts).
// It runs as a demo for a made-up event company and isn't live with any
// business.
import type { Product, Shot } from "../products.ts";

const img = (name: string) => `/images/products/events/${name}.webp`;

const SHOTS = {
  today: {
    src: img("today"),
    width: 1200,
    height: 750,
    title: "Today, in the back office",
    alt: "The Today screen of the Event OS back office for the made-up Utsav Weddings & Events: today's engagement at a hotel with its run sheet from the decor team's arrival to the send-off, a line marking now, the next item, and a box showing how many guests have checked in of those coming.",
  },
  proposal: {
    src: img("proposal"),
    width: 1200,
    height: 750,
    title: "A proposal, accepted online",
    alt: "An accepted proposal for a wedding: the customer's link to open it, a note of who accepted it and when, the event's date, guests and terms, and the totals with discount and GST, with the company's margin in a box the customer never sees.",
  },
  event: {
    src: img("event"),
    width: 1200,
    height: 750,
    title: "One event and its functions",
    alt: "A wedding's page with tabs for the run sheet, vendors, guests, planning and money: counts of guests coming, vendors booked, money received from the customer and the margin, then the five functions from mehendi to reception with their dates, times and venues.",
  },
  checkin: {
    src: img("checkin"),
    width: 1200,
    height: 750,
    title: "Check-in at the door",
    alt: "The check-in screen for an engagement: how many of the people coming have checked in, a choice of the whole event or one function, a button to scan a guest's pass with the camera, and the guest list with a Check in button beside each name.",
  },
  website: {
    src: img("website"),
    width: 1200,
    height: 750,
    title: "The company's own website",
    alt: "The company's website on a computer: a box asking about your event, a plan worked out from one line with its functions and budget split, a calendar showing which dates are booked, a budget builder, decor ideas with colours, and the assistant's panel on the right.",
  },
  pagePhone: {
    src: img("page-phone"),
    width: 420,
    height: 909,
    title: "The customer's own page, on a phone",
    alt: "A customer's private page on a phone, opened from WhatsApp: her wedding with days to go, the next payment date, how many guests said yes, the first function, the accepted proposal, and the functions with their venues.",
  },
  passPhone: {
    src: img("pass-phone"),
    width: 420,
    height: 909,
    title: "A guest's pass",
    alt: "A guest's pass on a phone: the wedding's name, dates and venue, a QR code to show at the entrance, the guest's name with how many people are coming, and the functions they're invited to.",
  },
} satisfies Record<string, Shot>;

// ---------------------------------------------------------------------------

export const EVENTS: Product = {
  slug: "events",
  card: {
    for: "Event and wedding companies",
    body: "For event and wedding companies that plan weddings, parties and corporate events from the first enquiry to the last guest.",
    covers: [
      "Enquiries from WhatsApp and the website",
      "Proposals the customer accepts online",
      "Events with functions and run sheets",
      "Guests, WhatsApp RSVPs and QR check-in",
      "Vendors and money per event",
      "A website that plans from one line",
    ],
    shot: SHOTS.website,
  },
  /** In the breadcrumb. */
  name: "Event OS",
  seoTitle: "Event OS, a white-label system for event and wedding companies",
  description:
    "Event OS is a back office and website for event companies, set up under your name by Actuate Ops: enquiries, proposals, events, vendors, guests and money.",
  title: "Event OS.",
  lede: "A back office and website for an event company, under your name. It takes an enquiry to a proposal the customer accepts online, runs each event's functions, vendors and guests, and shows what every event earns.",
  demoNote: "Shown here as a demo for a made-up company, Utsav Weddings & Events. It isn't live with a business yet.",
  whatsapp: "Hi Actuate Ops, I run an event company and I'd like to talk about Event OS.",
  what: {
    eyebrow: "What it is",
    title: "One system from the first enquiry to the last guest.",
    shot: SHOTS.today,
    body: "Event OS runs an event company's work: enquiries, proposals from your price list, events with their functions and run sheets, vendors and what's owed to them, guests with RSVPs on WhatsApp, check-in at the door, and the money for each event. The company's own website plans from one line and checks dates against the same calendar. We set it up for one business at a time, under that business's name.",
  },
  modules: {
    eyebrow: "Modules",
    title: "The back office, module by module.",
    body: "Enquiries and events are always on. The rest are switched on or off for each business, so a small team can start with less.",
    groups: [
      {
        name: "Winning the work",
        sub: "From the first message to a signed proposal.",
        shots: [SHOTS.website, SHOTS.proposal],
        items: [
          { name: "Enquiries", body: "Every lead from WhatsApp, the website and calls on one board, from new to won or lost, with follow-up dates. A won enquiry becomes a customer and an event." },
          { name: "Proposals", body: "Built from your price list, with your cost and margin on each line, a discount and GST. Sent as a link on WhatsApp and accepted online." },
          { name: "The AI-first website", body: "Your own website with an assistant beside every screen. It sketches a plan from one line, checks dates, builds a budget from your prices and shows your decor ideas and past events." },
        ],
      },
      {
        name: "Running the event",
        sub: "Functions, vendors, guests and the day itself.",
        shots: [SHOTS.event, SHOTS.checkin],
        items: [
          { name: "Events", body: "Each event with its functions, dates, times and venues, a run sheet of who does what and when, and an event-day view on Today." },
          { name: "Planning", body: "Tasks for each event, with a due date, who's on it and a checklist." },
          { name: "Vendors", body: "Your vendor list with rates and your rating, bookings for each event, what's been paid and what's still owed." },
          { name: "Guests", body: "Guest lists imported from a sheet, invitations and RSVPs on WhatsApp, rooms, arrivals, pick-ups and food preferences." },
          { name: "Check-in", body: "At the door on a phone: scan the QR code on a guest's pass or find them by name, for the whole event or one function." },
        ],
      },
      {
        name: "The customer and the money",
        sub: "What the customer sees, and what each event earns.",
        items: [
          { name: "The customer's own page", body: "Opened from a link on WhatsApp: their event's dates, functions and venues, how many guests have said yes, the proposal and their payments." },
          { name: "Money", body: "Customer invoices for each payment milestone, vendor payments and expenses, with the contract value, money received, what's owed to vendors and the margin for each event." },
          { name: "Reports", body: "Enquiries by where they came from and how many were won, enquiries by month, the margin on each event and vendor spend by category." },
        ],
      },
    ],
  },
  roles: {
    eyebrow: "Who sees what",
    title: "Each person sees their part.",
    body: "Three roles come with it, and you choose who has which. Coordinators run the day without seeing invoices or margins.",
    items: [
      { name: "Owner", body: "Everything, including money, settings and the team.", tag: "Sees everything" },
      { name: "Event manager", body: "Enquiries, proposals, events, vendors, guests, planning, money and WhatsApp, and can view reports.", tag: "No settings or team" },
      { name: "Coordinator", body: "Events, run sheets, guests, check-in and planning. Can view enquiries, vendors and WhatsApp.", tag: "No invoices or margins" },
    ],
  },
  ai: {
    eyebrow: "AI and people",
    title: "AI where it helps. A person where it matters.",
    body: "AI reads messages and pulls out the facts. Prices come from your price list, and proposals are written and sent by your team.",
    phones: [SHOTS.pagePhone, SHOTS.passPhone],
    helpsTag: "AI",
    helpsTitle: "Where AI helps",
    helps: [
      { name: "New enquiries", body: "It reads a new enquiry on WhatsApp or the website, pulls out the kind of event, date, city, guests and budget, and drafts the first reply. You choose how far it goes: shadow (it drafts, nothing is sent), assisted (a person approves each one) or within limits (the first reply goes on its own)." },
      { name: "Guests' RSVPs", body: "It reads guests' replies to their invitation, in any language, as yes, no or maybe and how many are coming. Clear answers are recorded and answered, and a guest who's coming gets their pass." },
      { name: "The website's assistant", body: "It answers visitors from your own calendar, price list and notes: a first plan with its budget split, whether a date is free, and decor ideas. It never promises a price or a date, and hands over to a planner whenever they ask." },
      { name: "Reminders", body: "Payment reminders three days before a milestone is due, and RSVP reminders a week before the event to guests who haven't replied. These follow your schedule, not a model." },
    ],
    personTag: "A person",
    personTitle: "Where a person decides",
    person: [
      "Anything unclear waits in one queue: Needs a person.",
      "Prices and promises in a reply always wait for a person.",
      "Messages from people already talking to you go to your team.",
      "An unclear RSVP waits for someone to read it.",
      "Your team writes and sends every proposal. The customer accepts it online, with their name.",
      "A milestone invoice is a draft until someone issues it.",
    ],
  },
  rules: {
    eyebrow: "Rules it keeps",
    title: "The rules your money and guest list follow, built in.",
    body: "This is what the software does. It isn't legal or tax advice, and your accountant still has the final word.",
    items: [
      { name: "Milestones add up to 100%", body: "You set the payment milestones, such as 30% on acceptance, 50% a month before and the balance three days before. They must add up to 100%, and an accepted proposal makes a draft invoice for each." },
      { name: "Prices, never costs", body: "The customer's proposal shows prices and totals. Your costs and margin stay in the back office." },
      { name: "Accepted with a name", body: "A customer accepts by typing their full name and agreeing to the terms. Their name and the time are kept on the proposal. An expired or declined proposal can't be accepted." },
      { name: "Vendors paid what's owed", body: "A vendor payment can't be more than what's still owed on that booking." },
      { name: "One check-in a function", body: "Each pass checks in once for each function. A pass for another event is turned away at the door." },
      { name: "GST and your SAC code", body: "GST is added at the rate on the proposal, 18% unless you change it, and each milestone invoice carries your SAC code." },
    ],
  },
  setup: {
    eyebrow: "Setting it up",
    title: "How we set it up for your business.",
    body: "Step by step, with your team, and with your old system still there until you're sure.",
    stepLabel: "Step",
    steps: [
      { title: "The Sprint", body: "We sit with your team for two weeks and see how the company really runs: enquiries, proposals, vendors, the event day and the exceptions." },
      { title: "Choose the modules", body: "Together we pick what to switch on now and what can wait." },
      { title: "Your brand and domain", body: "Your name, logo and colour on everything, and your website on your own domain." },
      { title: "Move your data in", body: "Your price list, vendors and their rates, customers, open enquiries, upcoming events and guest lists come across, and we check them with you." },
      { title: "Run alongside your old system", body: "For a while it runs next to what you use now. We train owners, event managers and coordinators, and practise check-in on phones before a real event." },
      { title: "Go live", body: "When you're happy, it becomes the system you run on. We keep it running and change it as you do." },
    ],
  },
  demo: {
    eyebrow: "About the demo",
    title: "What you see here is a demo.",
    body: "Event OS is built and runs as a demo for a made-up business, Utsav Weddings & Events in Jaipur. It isn't live with any business yet. The screenshots on this page come from that demo, with made-up data.",
    listTitle: "Simulated in the demo",
    simulated: [
      "WhatsApp runs in a built-in simulator. Enquiries, RSVPs, drafts and approvals go through the real steps, but nothing reaches a real phone.",
      "AI is switched off. Plain rules stand in for it, so the screens work the same way.",
      "Payments use UPI links to the company's own UPI ID, with no payment gateway, so someone on the team records each payment.",
      "Signing in takes one click, as any role.",
      "The sample data fills itself in again each day.",
    ],
    ask: "Want to see it running? Ask, and we'll walk you through it on a call.",
  },
  talk: {
    eyebrow: "Talk to us",
    title: "Thinking about it for your business?",
    body: "Tell us how your company plans events today. We'll say honestly whether Event OS fits, and what we'd set up first.",
  },
};
