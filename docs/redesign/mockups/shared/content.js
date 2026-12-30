// Shared words and sample data for all six redesign mockups (round 1).
// Every mockup reads window.AO so the options differ only in design.
//
// PLACEHOLDER COPY: written by the agent, not yet approved by Actuate Ops.
// Style: British English, sentence case, no em dashes, no exclamation marks,
// "we" voice. Any figure on a dashboard is sample data and must be shown with
// a visible "Sample" label. Never present sample figures as real results.
window.AO = {
  brand: {
    name: "Actuate Ops",
    email: "info@actuateops.com",
    city: "Bengaluru, India",
    whatsapp: "+91 78929 10231",
    whatsappHref: "https://wa.me/917892910231?text=" + encodeURIComponent("Hi Actuate Ops, I'd like to talk about a project."),
    where: "In person around Bengaluru, remote anywhere",
  },

  // Main menu. "Home" is always present and marked as current on the home page.
  nav: [
    { id: "home", label: "Home" },
    { id: "services", label: "Services" },
    { id: "ai-os", label: "Your AI OS" },
    { id: "how", label: "How we work" },
    { id: "work", label: "Work" },
    { id: "about", label: "About us" },
  ],
  cta: { id: "talk", label: "Talk to us" },

  hero: {
    kicker: "IT services, built with AI",
    title: "Everything your business runs on, built with AI.",
    lede: "We design and build your website, apps and dashboards, get you found on Google and in AI answers, and set up your own AI OS to take the busywork off your team.",
    primary: "Talk to us",
    secondary: "Try your AI OS",
    // Short "where can I go" lines for a hero map, door list or dock.
    doors: [
      { id: "services", label: "See what we build", note: "Websites, apps, marketing, dashboards and care" },
      { id: "ai-os", label: "Try your AI OS", note: "Pick your business and see your own system" },
      { id: "how", label: "See how we work", note: "Sprint, pilot, partner" },
    ],
  },

  services: {
    eyebrow: "Services",
    title: "One team for everything digital.",
    lede: "AI does the first draft of the routine work, so our people spend their time on the decisions. You get more done, sooner, at a fair price.",
    groups: [
      {
        id: "build",
        name: "Build",
        line: "Websites, stores and apps your customers enjoy using.",
        items: [
          { name: "Website design and development", line: "Fast, accessible websites that are easy for you to update." },
          { name: "Online stores", line: "Catalogue, cart and payments, linked to your stock." },
          { name: "Web apps and portals", line: "Customer portals, booking systems and internal tools." },
          { name: "Mobile apps", line: "Native iOS and Android apps, from first sketch to the app stores." },
        ],
        ai: "AI drafts layouts, copy and test cases. Our designers and engineers decide what ships.",
      },
      {
        id: "grow",
        name: "Grow",
        line: "Get found, get chosen, get the enquiry.",
        items: [
          { name: "SEO", line: "Rank on Google for what your customers actually search." },
          { name: "AEO", line: "Get named in ChatGPT, Gemini and Google's AI answers." },
          { name: "Digital marketing", line: "Ads, social media, email and WhatsApp campaigns." },
          { name: "Content and copywriting", line: "Pages, posts and guides in your voice." },
          { name: "Local listings", line: "Google Business Profile, maps and reviews in order." },
        ],
        ai: "AI researches keywords and drafts content every week. A person checks every word before it goes out.",
      },
      {
        id: "design",
        name: "Design",
        line: "A look and feel people remember.",
        items: [
          { name: "Brand identity", line: "Logo, colours, type and a simple brand guide." },
          { name: "UI and UX design", line: "Screens that are clear on the first visit." },
          { name: "Graphics and video", line: "Social posts, banners and short product videos." },
        ],
        ai: "AI explores many directions quickly. You choose, we refine by hand.",
      },
      {
        id: "data",
        name: "Data",
        line: "See your business on one screen.",
        items: [
          { name: "Dashboards and reports", line: "Sales, stock, cash and customers, updated every day." },
          { name: "Integrations", line: "Connect the tools you already use so data is typed once." },
          { name: "Data clean-up and migration", line: "Move from spreadsheets and old software without losing history." },
        ],
        ai: "AI spots unusual numbers and explains them in plain words.",
      },
      {
        id: "care",
        name: "Care",
        line: "We keep it running, safe and up to date.",
        items: [
          { name: "Hosting and care", line: "Fast hosting, updates and monitoring, handled for you." },
          { name: "Security and backups", line: "Sign-in, permissions and daily backups done properly." },
          { name: "Support", line: "A named person to message when something needs changing." },
        ],
        ai: "AI watches for problems around the clock and tells a person straight away.",
      },
    ],
  },

  aiOs: {
    eyebrow: "Your AI OS",
    title: "Your own AI OS, one module at a time.",
    lede: "Your AI OS is one system for your business, made of modules. Start with the one that costs you the most time. Each module comes with agents: small AI helpers that do the routine work and bring every important decision to a person.",
    tryTitle: "See what your AI OS would look like",
    tryLede: "Pick your type of business and the modules you want. The screen shows a sample day.",
    sampleNote: "Sample data. The business, its people and its numbers are invented.",
    businessTypes: [
      { id: "clinic", label: "Clinic", company: "Sample Family Clinic", customer: "patient", customers: "patients" },
      { id: "shop", label: "Retail shop", company: "Sample Home Store", customer: "customer", customers: "customers" },
      { id: "firm", label: "Accounting firm", company: "Sample & Associates", customer: "client", customers: "clients" },
      { id: "services", label: "Services company", company: "Sample Services Co.", customer: "customer", customers: "customers" },
    ],
    // {customer} / {customers} are replaced with the business type's word.
    modules: [
      {
        id: "support",
        name: "Customer support",
        line: "Answers questions on WhatsApp, email and chat, day and night. Hands anything tricky to your team.",
        agent: "Support agent",
        kpi: { label: "Questions answered today", value: "46" },
        queue: [
          { text: "A {customer} asks for a refund on a cancelled order. Reply drafted.", value: "Needs you" },
          { text: "A {customer} asks if you are open on Sunday. Answered from your hours.", value: "Done" },
        ],
      },
      {
        id: "leads",
        name: "Enquiries and leads",
        line: "Reads every new enquiry, asks the right follow-up questions and books a call or visit.",
        agent: "Enquiry agent",
        kpi: { label: "New enquiries today", value: "12" },
        queue: [
          { text: "A large enquiry from your website. Call booked for 4 pm, please confirm.", value: "Needs you" },
          { text: "Three Instagram messages read and answered with prices.", value: "Done" },
        ],
      },
      {
        id: "bookings",
        name: "Bookings and scheduling",
        line: "Fills free slots, sends reminders and reshuffles the day when someone cancels.",
        agent: "Scheduling agent",
        kpi: { label: "Slots filled today", value: "7" },
        queue: [
          { text: "A 3 pm cancellation. Offer the slot to two {customers} on the waiting list?", value: "Needs you" },
          { text: "Tomorrow's reminders sent to 18 {customers}.", value: "Done" },
        ],
      },
      {
        id: "billing",
        name: "Quotes and invoices",
        line: "Drafts quotes and invoices from your price list and sends them once you approve.",
        agent: "Billing agent",
        kpi: { label: "Invoices drafted today", value: "9" },
        queue: [
          { text: "A quote is 12% below your usual price. Send as it is?", value: "Needs you" },
          { text: "Five invoices drafted from today's completed work.", value: "Done" },
        ],
      },
      {
        id: "payments",
        name: "Payment follow-ups",
        line: "Sends polite reminders and matches payments to invoices.",
        agent: "Collections agent",
        kpi: { label: "Payments matched today", value: "14" },
        queue: [
          { text: "A {customer} paid part of an invoice. Mark the rest as due next week?", value: "Needs you" },
          { text: "Friendly reminders sent for four overdue invoices.", value: "Done" },
        ],
      },
      {
        id: "stock",
        name: "Stock and orders",
        line: "Tracks stock, suggests reorders and flags what is running low.",
        agent: "Stock agent",
        kpi: { label: "Items running low", value: "5" },
        queue: [
          { text: "Reorder 40 units from your usual supplier before the weekend?", value: "Needs you" },
          { text: "Stock counts updated from today's sales.", value: "Done" },
        ],
      },
      {
        id: "accounts",
        name: "Accounts and month-end",
        line: "Sorts bills and receipts, and prepares the month-end pack for your accountant.",
        agent: "Accounts agent",
        kpi: { label: "Bills sorted this week", value: "63" },
        queue: [
          { text: "A bill has no matching purchase order. Who approved it?", value: "Needs you" },
          { text: "Receipts from WhatsApp filed under the right months.", value: "Done" },
        ],
      },
      {
        id: "marketing",
        name: "Marketing and reviews",
        line: "Plans campaigns, drafts posts and replies to reviews in your voice.",
        agent: "Marketing agent",
        kpi: { label: "Reviews replied this week", value: "11" },
        queue: [
          { text: "A two-star review mentions a long wait. Reply drafted, please check.", value: "Needs you" },
          { text: "Next week's three posts drafted and scheduled.", value: "Done" },
        ],
      },
      {
        id: "reports",
        name: "Reports and dashboards",
        line: "One screen with the numbers that matter, updated every day.",
        agent: "Reporting agent",
        kpi: { label: "Reports ready this morning", value: "3" },
        queue: [
          { text: "Sales are down on Tuesdays for three weeks. See why?", value: "Needs you" },
          { text: "This morning's summary sent to the owner on WhatsApp.", value: "Done" },
        ],
      },
    ],
    // How much an agent may do on its own. A setting per task, never a promise.
    modes: [
      { id: "shadow", name: "Shadow", line: "The agent only drafts. We compare its drafts with what your team actually did." },
      { id: "assisted", name: "Assisted", line: "The agent prepares the work. A person approves each action." },
      { id: "auto", name: "Auto", line: "The agent acts on its own, within limits you set. Every action is logged and there is an off switch." },
    ],
    modesNote: "An agent only moves to Auto after it has passed tests on your own past work.",
    queueTitle: "Needs a person",
  },

  how: {
    eyebrow: "How we work",
    title: "Start small. Prove it. Then grow together.",
    lede: "The same three stages for a website, an app or your AI OS. Each stage earns the right to the next.",
    stages: [
      {
        id: "sprint",
        number: "01",
        name: "Sprint",
        when: "Weeks 1 to 2",
        title: "We sit with your team and plan it.",
        body: "We learn how your business works, agree what to build first and show you a clickable first version before any big spend.",
        points: ["A map of what you need", "A clickable first version", "A plan with dates and costs"],
        // Dashboard on the right while this stage is in view (sample data).
        dash: {
          title: "Sprint board",
          stat: { label: "Ideas mapped", from: 0, to: 24 },
          list: [
            { label: "Talk to the team", state: "done" },
            { label: "Map the pages and tasks", state: "done" },
            { label: "Find the busywork", state: "active" },
            { label: "Clickable first version", state: "todo" },
          ],
        },
      },
      {
        id: "pilot",
        number: "02",
        name: "Pilot",
        when: "Weeks 3 to 6",
        title: "We build it and switch it on gently.",
        body: "We build on your real content and data, test it on past work and go live step by step. AI tasks start in shadow mode, so nothing goes out without a person.",
        points: ["Built on your real data", "Tested on past work", "Shadow mode first"],
        dash: {
          title: "Pilot checks",
          stat: { label: "Checks passed", from: 0, to: 38, of: 40 },
          list: [
            { label: "Pages built", state: "done" },
            { label: "Tested on last month's work", state: "done" },
            { label: "Shadow mode running", state: "active" },
            { label: "Go live", state: "todo" },
          ],
        },
      },
      {
        id: "partner",
        number: "03",
        name: "Partner",
        when: "Ongoing",
        title: "We run it and keep improving it.",
        body: "Hosting, care and a monthly review. We watch the numbers, fix what slows you down and add the next piece when you are ready.",
        points: ["Hosting and care", "A monthly review", "The next module when you want it"],
        dash: {
          title: "Live this month",
          stat: { label: "Tasks handled by agents", from: 0, to: 1240 },
          series: [12, 18, 16, 24, 30, 28, 36, 41, 39, 47, 52, 58],
          list: [
            { label: "Website enquiries", state: "up" },
            { label: "Time to reply", state: "down" },
            { label: "Next module: Payment follow-ups", state: "active" },
          ],
        },
      },
    ],
    sampleNote: "Sample data",
  },

  work: {
    eyebrow: "Work",
    title: "Our work.",
    lede: "A real case study, told without the client's name.",
    items: [
      {
        tag: "Case study",
        name: "Ledger Locker",
        line: "How we turned an accounting firm's idea into a costed, buildable product plan.",
        href: "#work",
      },
    ],
  },

  about: {
    eyebrow: "About us",
    title: "You work with us, directly.",
    lede: "A small team. The people who plan your project are the people who build it and answer your messages.",
    people: [
      { name: "Lokesh Jain", role: "CEO", line: "Partner at ZS · data, analytics and AI for pharma", photo: "../shared/lokesh.webp" },
      { name: "Neelesh Jain", role: "CTO", line: "Forward deployed engineer · Amadeus, SAP", photo: "../shared/neelesh.webp" },
      { name: "Twinkle Jain", role: "CMO", line: "Chief Marketing Officer · 10+ years in IT", photo: "../shared/twinkle.webp" },
    ],
  },

  talk: {
    eyebrow: "Talk to us",
    title: "Tell us what you want to build.",
    lede: "A short message is enough. We reply within one working day.",
    fields: ["Your name", "Email", "Business", "What do you need?"],
    submit: "Send message",
    whatsapp: "WhatsApp us",
  },

  footer: {
    line: "Actuate Ops · IT services, built with AI · Bengaluru, India",
    note: "Mockup for review. Words are placeholders.",
  },
};
