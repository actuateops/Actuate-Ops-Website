// DRAFT COPY: written by the agent, for the owner to correct.
//
// Words for /talk (Talk to us): what happens after you write, the form's
// labels, and the thank-you message. The form still posts to /api/apply with
// the same field names (name, email, business, task, phone, city, team, mode,
// message, consent); only its words and look are new.
// British English, sentence case, no em dashes, no exclamation marks, "we"
// voice. The reply time matches what the old site promised.

export const TALK_META = {
  title: "Talk to us · Actuate Ops",
  description:
    "Tell us what you want to build: a website, an app, more enquiries from search, or a task that takes your team too long. Four quick fields or a WhatsApp message. We usually reply within two working days.",
  crumb: "Front office",
};

export const TALK_INTRO = {
  eyebrow: "Talk to us",
  title: "Tell us what you want to build.",
  lede: "A short message is enough. We usually reply within two working days.",
};

export const TALK_STEPS = {
  id: "next-steps",
  eyebrow: "What happens next",
  title: "Four steps, and you decide at each one.",
  steps: [
    { title: "You tell us what you need", body: "Four quick fields, or a WhatsApp message if you would rather." },
    { title: "We reply by email", body: "Usually within two working days, to set up a short call." },
    { title: "A short call", body: "We ask about your business and tell you honestly what we would build first, and what we would leave out." },
    { title: "The Sprint, if it fits", body: "About two weeks with your team, ending in a plan with dates and costs." },
  ],
};

export const TALK_FORM = {
  id: "talk",
  eyebrow: "Your message",
  title: "What do you want to build or fix?",
  points: [
    "A reply from the people who will do the work",
    "A plan with dates and costs before you commit",
  ],
  direct: {
    label: "Rather message than fill in a form?",
    email: "Or email",
  },
  /** DRAFT COPY (agent-written): the QR to Neelesh's contact card, /card/neelesh. */
  card: {
    text: "To save Neelesh's number on your phone,",
    /** Shown only beside the QR (wider screens). */
    scan: "scan the code with your phone camera or",
    link: "open his contact card",
    qrAlt: "QR code that opens Neelesh Jain's contact card.",
  },
  note: "Four quick fields. Everything else is optional.",
  fields: {
    name: "Your name",
    email: "Email",
    business: "Business name",
    task: "What you want to build or fix",
    taskHint: "For example: a new website, an online store, more enquiries from Google, or a task that takes your team hours every week.",
    more: "More about your business",
    optional: "(optional)",
    phone: "Phone or WhatsApp",
    city: "City",
    team: "Team size",
    mode: "How would you like to work?",
    modes: [
      { value: "in-person", label: "In person (Bengaluru)" },
      { value: "remote", label: "Remote" },
      { value: "either", label: "Either" },
    ],
    message: "Anything else",
    consent: "Actuate Ops may keep these details for up to 12 months to reply and plan the work.",
    privacy: "Privacy",
  },
  submit: "Send message",
  sending: "Sending…",
  noScript: "The form needs JavaScript to send. You can email us instead:",
  done: {
    title: "Message received",
    text: "Thanks. We'll be in touch soon, usually within two working days.",
    next: "Anything to add? Write to",
    or: "or",
  },
};

// DRAFT: frame words the /talk page needed that weren't written above.
export const TALK_UI = {
  onPageLabel: "On this page", // DRAFT
  formLabel: "Talk to us form", // DRAFT (accessible name of the form)
  doneMark: "Sent", // DRAFT (screen readers: the tick in the done panel)
  next: {
    steps: { href: "#talk", name: "Your message" }, // DRAFT (reuses TALK_FORM.eyebrow)
    talk: { href: "/", name: "Back to the town square", label: "Last stop", icon: "home" as const }, // DRAFT
  },
};
