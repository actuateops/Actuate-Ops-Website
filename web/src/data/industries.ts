// One page per industry (/for/<slug>), written for an owner in that line of
// work: the workflows we usually find, how each splits between plain
// software, AI and a person, what always stays with a person, the tools we
// build on, the calculator with tasks that fit, and the questions they ask
// first. The workflows describe typical work, not client projects; where an
// illustrative example exists (src/content/examples/) the page links to it.
//
// Style for every word: British English, sentence case, no em dashes, no
// exclamation marks, calm and plain.

import type { Lane } from "./home.ts";
import type { WorthPreset } from "../lib/worth.ts";

export interface IndustryWorkflow {
  title: string;
  /** How the work happens today, and what goes wrong. */
  today: string;
  steps: { name: string; owner: Lane }[];
  /** What stays with a person in this workflow. */
  person: string;
}

export interface Industry {
  slug: string;
  /** Short name for links and cards: "Clinics". */
  name: string;
  /** For sentences: "What clinics ask us first." */
  plural: string;
  /** For messages: "We're a clinic." */
  singular: string;
  /** Page title for search: "AI for clinics". */
  seoTitle: string;
  description: string;
  /** Who the page is for. */
  who: string;
  title: string;
  lede: string;
  flowsTitle: string;
  workflows: IndustryWorkflow[];
  /** What always stays with a person, whatever the workflow. */
  person: string[];
  tools: string[];
  /** Slug of the illustrative example for this industry, if there is one. */
  example?: string;
  presets: WorthPreset[];
  faq: { q: string; a: string }[];
}

export const INDUSTRIES_PAGE = {
  eyebrow: "Industries",
  title: "Who we work with.",
  body: "Every line of work has its own busywork. These are the ones we know best. If yours isn't here, the method is the same: sit with the work, find the few places AI belongs, and keep a person on what matters.",
  description: "The industries Actuate Ops works with: clinics, distributors, CA firms, online brands, manufacturers and real estate. The workflows we usually find, and where AI belongs in them.",
  otherTitle: "Something else?",
  otherBody: "Tell us about the task that eats your week. We'll tell you honestly whether there's a workflow worth rebuilding.",
};

/** How every engagement starts, in three steps (the long version is on the home page). */
export const START = [
  { when: "Weeks 1–2", title: "The Sprint", body: "We sit with your team and map the real work. You keep a workflow audit and a business case. Free for founding clients." },
  { when: "30 days", title: "The pilot", body: "One workflow, built into your tools and tested on your own past work, with something you can check every week." },
  { when: "Then", title: "Go live", body: "Shadow mode first: it drafts, your team decides. It does more on its own only as it earns trust." },
];

export const INDUSTRIES: Industry[] = [
  {
    slug: "clinics",
    name: "Clinics",
    plural: "clinics",
    singular: "a clinic",
    seoTitle: "AI for clinics",
    description:
      "How Actuate Ops helps clinics and diagnostic centres with appointments, report questions and insurance paperwork, using plain software and careful AI. Anything clinical always reaches a person.",
    who: "Dental, eye, skin and physiotherapy clinics, and diagnostic centres",
    title: "Less time on the phone. More time for patients.",
    lede: "Patients book, move and cancel on WhatsApp at all hours, ask whether their reports are ready, and wait on insurance paperwork. We take the routine part off your front desk, and make sure anything clinical reaches a person first.",
    flowsTitle: "Three workflows we find in almost every clinic.",
    workflows: [
      {
        title: "Appointments on WhatsApp",
        today: "The front desk answers booking, moving and cancelling messages when it can, often the next morning. Voice notes, family bookings and “can I come after 6?” all need someone to read them.",
        steps: [
          { name: "Message arrives on WhatsApp", owner: "software" },
          { name: "Work out what the patient wants", owner: "ai" },
          { name: "Find free slots", owner: "software" },
          { name: "Offer two slots in their language", owner: "ai" },
          { name: "Book it in your calendar", owner: "software" },
          { name: "Anything clinical", owner: "you" },
          { name: "Reminder the day before", owner: "software" },
        ],
        person: "Pain, swelling or any question about treatment goes straight to the front desk and the doctor.",
      },
      {
        title: "Report questions",
        today: "“Is my report ready?” arrives dozens of times a day. Someone checks the lab system, finds the file and sends it, one patient at a time.",
        steps: [
          { name: "Question arrives", owner: "software" },
          { name: "Find the patient and the test", owner: "ai" },
          { name: "Check the report's status", owner: "software" },
          { name: "Send it when it's ready", owner: "software" },
          { name: "What a result means", owner: "you" },
        ],
        person: "What a result means is always explained by a doctor, never by the system.",
      },
      {
        title: "Insurance paperwork",
        today: "Pre-approvals and claim files are put together by hand from the bill, the prescription and the patient's policy, then chased by phone.",
        steps: [
          { name: "Collect the documents", owner: "software" },
          { name: "Read the policy and bill details", owner: "ai" },
          { name: "Check what's missing", owner: "software" },
          { name: "Chase the patient or the insurer", owner: "ai" },
          { name: "Check and submit the claim", owner: "you" },
        ],
        person: "Every claim and every amount is checked and sent by your billing team.",
      },
    ],
    person: [
      "Anything clinical: symptoms, results and treatment",
      "Refunds, discounts and payment disputes",
      "Patients who ask for a call, and anyone upset",
      "Every insurance claim and every amount",
    ],
    tools: ["WhatsApp Business", "Google Calendar", "Practo", "Your clinic software", "Google Sheets", "Tally"],
    example: "clinic-appointments",
    presets: [
      { id: "appointments", label: "Appointment messages", unit: "appointment messages", volume: 900, minutes: 4, salary: 22000, stays: "Anything clinical stays with a person, and so does anyone who asks for a call." },
      { id: "reports", label: "Report questions", unit: "report questions", volume: 600, minutes: 5, salary: 22000, stays: "What a result means is always for a doctor to explain." },
      { id: "claims", label: "Insurance claims", unit: "insurance claims", volume: 60, minutes: 50, salary: 28000, stays: "Every claim and every amount is checked by your billing team." },
    ],
    faq: [
      {
        q: "Is patient information safe?",
        a: "We agree up front what the system may read and what it may change. Patient records stay in your own systems wherever possible, and every action is logged so you can check it.",
      },
      {
        q: "Do patients have to install anything?",
        a: "No. They keep messaging your WhatsApp number as they do today. The replies just come sooner.",
      },
      {
        q: "What if a patient writes about pain or an emergency?",
        a: "It's flagged as urgent and goes to the front desk and the doctor at once. The system never gives medical advice.",
      },
    ],
  },
  {
    slug: "distributors",
    name: "Distributors and traders",
    plural: "distributors",
    singular: "a distributor",
    seoTitle: "AI for distributors and traders",
    description:
      "How Actuate Ops helps distributors, wholesalers and traders turn messy quote requests, orders and payment follow-ups into ready drafts in Tally or your ERP. Every discount and credit decision stays with a person.",
    who: "Distributors, wholesalers, traders and logistics companies",
    title: "Quotes in minutes. Orders without retyping.",
    lede: "Requests arrive as forwarded threads, PDFs, photos of handwritten lists and voice notes. Your team reads them, checks rates and stock, and types it all into Tally or the ERP. We take out the reading and the retyping, and keep every price decision with your people.",
    flowsTitle: "Three workflows we find in almost every distributor.",
    workflows: [
      {
        title: "Quote requests",
        today: "Requests come by email and WhatsApp, with the details spread across forwards. Someone checks the rate sheet, works out delivery and replies, often hours later.",
        steps: [
          { name: "Request arrives", owner: "software" },
          { name: "Pull out the details", owner: "ai" },
          { name: "Check the customer", owner: "software" },
          { name: "Price it from your rate sheet", owner: "software" },
          { name: "Spot the odd request", owner: "ai" },
          { name: "Draft the reply", owner: "ai" },
          { name: "Approve and send", owner: "you" },
          { name: "Log it", owner: "software" },
        ],
        person: "Every discount, and every quote above your limit, goes past a person with the margin on screen.",
      },
      {
        title: "Order intake",
        today: "Orders arrive as PDFs, Excel sheets and photos of handwritten lists. They're typed into Tally or the ERP by hand, and mistakes show up at dispatch.",
        steps: [
          { name: "Order arrives", owner: "software" },
          { name: "Read the items and quantities", owner: "ai" },
          { name: "Match them to your product codes", owner: "ai" },
          { name: "Check stock and credit", owner: "software" },
          { name: "Create the sales order", owner: "software" },
          { name: "Unclear lines and credit holds", owner: "you" },
        ],
        person: "Anything unclear, out of stock or over the credit limit waits for your team.",
      },
      {
        title: "Payment follow-ups",
        today: "Someone goes through outstanding invoices every week and calls or messages each customer. Follow-ups slip whenever it gets busy.",
        steps: [
          { name: "Find what's overdue", owner: "software" },
          { name: "Write a polite reminder", owner: "ai" },
          { name: "Send it on schedule", owner: "software" },
          { name: "Read the reply", owner: "ai" },
          { name: "Record promises to pay", owner: "software" },
          { name: "Disputes and special terms", owner: "you" },
        ],
        person: "Disputes, extra credit and anything about the relationship stay with your accounts team.",
      },
    ],
    person: [
      "Discounts, special prices and credit terms",
      "Quotes and orders above the limits you set",
      "Disputes, and anything about a customer relationship",
      "New customers, unusual routes and unusual goods",
    ],
    tools: ["Tally", "Busy", "Zoho Books", "Gmail or Outlook", "WhatsApp Business", "Excel and Google Sheets"],
    example: "distributor-quotes",
    presets: [
      { id: "quotes", label: "Quote requests", unit: "quote requests", volume: 400, minutes: 15, salary: 35000, stays: "Discounts, credit and quotes above your limit stay with a person." },
      { id: "orders", label: "Orders to type in", unit: "orders", volume: 800, minutes: 10, salary: 25000, stays: "Unclear lines, stock problems and credit holds wait for your team." },
      { id: "followups", label: "Payment follow-ups", unit: "payment follow-ups", volume: 300, minutes: 8, salary: 28000, stays: "Disputes and special terms stay with your accounts team." },
    ],
    faq: [
      {
        q: "Will it change prices on its own?",
        a: "No. Prices come from your rate sheet, exactly as they do today. Discounts and anything above the limits you set always go to a person.",
      },
      {
        q: "We use Tally. Do we need new software?",
        a: "No. We work inside Tally, your email and WhatsApp. Quotes and orders appear where your team already looks.",
      },
      {
        q: "What about customers who just say “same as last time”?",
        a: "That's the kind of knowledge we write down during the audit. Where the system can't be sure, it asks your team instead of guessing.",
      },
    ],
  },
  {
    slug: "accounting-firms",
    name: "CA and accounting firms",
    plural: "CA firms",
    singular: "a CA firm",
    seoTitle: "AI for CA and accounting firms",
    description:
      "How Actuate Ops helps CA and accounting firms collect, sort and read client documents for GST and bookkeeping, and answer routine questions. Every review and every filing stays with the partners.",
    who: "Chartered accountants, tax practitioners and bookkeeping firms",
    title: "Less chasing. More time for the work clients pay for.",
    lede: "Every month starts with chasing a hundred clients for invoices, bills and statements, then sorting whatever arrives. We take on the chasing, the sorting and the first reading, and leave every review and every filing with your partners.",
    flowsTitle: "Three workflows we find in almost every practice.",
    workflows: [
      {
        title: "Monthly document collection",
        today: "Staff message each client for sales invoices, purchase bills and statements, then chase them again. Files arrive as photos, PDFs, Excel exports and zip files.",
        steps: [
          { name: "Send each client their checklist", owner: "software" },
          { name: "Collect whatever arrives", owner: "software" },
          { name: "Work out what each file is", owner: "ai" },
          { name: "Check what's missing", owner: "software" },
          { name: "Chase politely, by name", owner: "ai" },
          { name: "Review and file", owner: "you" },
        ],
        person: "Mismatches, unusual entries and every return stay with the partners.",
      },
      {
        title: "Bookkeeping entries",
        today: "Bills and invoices are read and typed into Tally line by line. The same suppliers' layouts come back every month, and so do the same typing mistakes.",
        steps: [
          { name: "Read regular suppliers' bills", owner: "software" },
          { name: "Read everything else", owner: "ai" },
          { name: "Suggest the ledger and GST treatment", owner: "ai" },
          { name: "Check totals and GST numbers", owner: "software" },
          { name: "Review unusual entries", owner: "you" },
          { name: "Post to Tally", owner: "software" },
        ],
        person: "Anything unusual, and every judgement on tax treatment, is reviewed by your team before it's posted.",
      },
      {
        title: "Routine client questions",
        today: "“When is my GST due?” “Did you get my statement?” The same questions arrive on WhatsApp every week and pull staff away from the work.",
        steps: [
          { name: "Question arrives", owner: "software" },
          { name: "Work out what's being asked", owner: "ai" },
          { name: "Look up dates and status", owner: "software" },
          { name: "Draft the answer", owner: "ai" },
          { name: "Advice, fees and notices", owner: "you" },
        ],
        person: "Tax advice, and anything about fees or a notice from the department, goes to a partner.",
      },
    ],
    person: [
      "Every filing and every return",
      "Tax treatment and advice",
      "Mismatches, and notices from the department",
      "Fees, and anything about the client relationship",
    ],
    tools: ["Tally", "Zoho Books", "Excel", "Google Drive", "WhatsApp Business", "Email"],
    example: "ca-firm-documents",
    presets: [
      { id: "documents", label: "Client documents", unit: "client document sets", volume: 120, minutes: 40, salary: 30000, stays: "Reviews, mismatches and every filing stay with the partners." },
      { id: "bills", label: "Bills to enter", unit: "bills and invoices", volume: 2000, minutes: 3, salary: 25000, stays: "Unusual entries and tax treatment are reviewed by your team." },
      { id: "questions", label: "Client questions", unit: "client questions", volume: 400, minutes: 6, salary: 30000, stays: "Advice, fees and notices go to a partner." },
    ],
    faq: [
      {
        q: "Will it file returns for us?",
        a: "No. Filing stays with the partners. The system collects, sorts and reads documents, and prepares the working file for review.",
      },
      {
        q: "Can it read photos of bills?",
        a: "Most of them, yes. Blurry or incomplete ones are flagged, and the client is asked for a better copy.",
      },
      {
        q: "Is client data safe?",
        a: "We agree up front what the system may read and what it may change. Documents stay in your own storage wherever possible, and every action is logged.",
      },
    ],
  },
  {
    slug: "online-brands",
    name: "Online brands",
    plural: "online brands",
    singular: "an online brand",
    seoTitle: "AI for online and D2C brands",
    description:
      "How Actuate Ops helps online and D2C brands answer customer messages, handle returns and write product listings. Refunds and sensitive cases always go to a person.",
    who: "D2C brands, online shops and marketplace sellers",
    title: "Answer customers in minutes, not tomorrow.",
    lede: "Messages arrive on email, Instagram and WhatsApp, often with several questions in one. We answer the routine ones from your orders and product pages, prepare the rest, and keep refunds and anything sensitive with your team.",
    flowsTitle: "Three workflows we find in almost every online brand.",
    workflows: [
      {
        title: "Customer messages",
        today: "Where's my order, how do I use this, can I change my address: the same questions, across three inboxes, answered by hand.",
        steps: [
          { name: "Message arrives", owner: "software" },
          { name: "Work out what it's about", owner: "ai" },
          { name: "Look up the order", owner: "software" },
          { name: "Answer routine questions", owner: "ai" },
          { name: "Complaints and reactions", owner: "you" },
          { name: "A weekly note on what people ask", owner: "ai" },
        ],
        person: "Complaints, reactions to a product and anyone who's upset go to a trained person at once.",
      },
      {
        title: "Returns and exchanges",
        today: "Customers send photos and reasons in all sorts of ways. Someone checks the order, the policy and the courier, decides, then arranges the pickup.",
        steps: [
          { name: "Request arrives", owner: "software" },
          { name: "Read the reason and the photos", owner: "ai" },
          { name: "Check the order and your policy", owner: "software" },
          { name: "Prepare the case", owner: "ai" },
          { name: "Approve the refund or exchange", owner: "you" },
          { name: "Book the pickup", owner: "software" },
        ],
        person: "Every refund and every replacement is decided by a person, with the case laid out.",
      },
      {
        title: "Product listings",
        today: "New products need titles, descriptions and attributes for your site and for each marketplace, written and formatted by hand.",
        steps: [
          { name: "Collect the product details", owner: "software" },
          { name: "Draft titles and descriptions", owner: "ai" },
          { name: "Fit each marketplace's format", owner: "software" },
          { name: "Check every claim", owner: "you" },
          { name: "Publish", owner: "software" },
        ],
        person: "Every claim about what a product does is checked by your team before it goes live.",
      },
    ],
    person: [
      "Refunds, replacements and goodwill gestures",
      "Reactions to a product, and complaints",
      "Claims about what a product does",
      "Anything a customer says in anger, or in public",
    ],
    tools: ["Shopify", "WooCommerce", "Shiprocket", "Freshdesk or Zoho Desk", "Instagram", "WhatsApp Business"],
    example: "d2c-support",
    presets: [
      { id: "messages", label: "Customer messages", unit: "customer messages", volume: 1500, minutes: 5, salary: 25000, stays: "Refunds, complaints and reactions stay with a person." },
      { id: "returns", label: "Returns and exchanges", unit: "returns and exchanges", volume: 200, minutes: 12, salary: 25000, stays: "Every refund and replacement is decided by a person." },
      { id: "listings", label: "Product listings", unit: "product listings", volume: 80, minutes: 30, salary: 30000, stays: "Every claim about what a product does is checked by your team." },
    ],
    faq: [
      {
        q: "Will it sound like us?",
        a: "Replies are written in your tone, from your own policies and product pages. In shadow mode your team compares them with their own before anything goes out.",
      },
      {
        q: "Can it handle Hindi and Hinglish?",
        a: "Yes. Many customers mix languages in one message, and reading that is exactly the kind of work AI does well.",
      },
      {
        q: "Will it give refunds by itself?",
        a: "No. It prepares the case, with the order and the photos, and a person decides.",
      },
    ],
  },
  {
    slug: "manufacturers",
    name: "Manufacturers",
    plural: "manufacturers",
    singular: "a manufacturer",
    seoTitle: "AI for manufacturers",
    description:
      "How Actuate Ops helps small and mid-size manufacturers with enquiries and quotations, purchase orders and supplier follow-ups. Prices, delivery promises and quality sign-off stay with a person.",
    who: "Small and mid-size manufacturers, job shops and suppliers to larger companies",
    title: "From enquiry to dispatch, with less typing in between.",
    lede: "Enquiries come with drawings and specifications, purchase orders arrive as PDFs, and supplier updates come by phone. We take on the reading, the retyping and the chasing, and keep prices, delivery promises and quality sign-off with your people.",
    flowsTitle: "Three workflows we find in almost every factory office.",
    workflows: [
      {
        title: "Enquiries and quotations",
        today: "Enquiries arrive with drawings, quantities and deadlines spread across emails. Someone works out the costing in a spreadsheet and sends a quotation days later.",
        steps: [
          { name: "Enquiry arrives", owner: "software" },
          { name: "Pull out parts, quantities and dates", owner: "ai" },
          { name: "Find similar past jobs", owner: "ai" },
          { name: "Cost it from your sheet", owner: "software" },
          { name: "Draft the quotation", owner: "ai" },
          { name: "Set the price and the date", owner: "you" },
        ],
        person: "Prices for new parts, and every delivery date you promise, are set by your team.",
      },
      {
        title: "Purchase orders",
        today: "Customers' purchase orders arrive as PDFs in a dozen layouts. They're typed into Tally or the ERP and checked against the quotation by hand.",
        steps: [
          { name: "Purchase order arrives", owner: "software" },
          { name: "Read the items, rates and terms", owner: "ai" },
          { name: "Check it against the quotation", owner: "software" },
          { name: "Differences in price or terms", owner: "you" },
          { name: "Create the sales order", owner: "software" },
        ],
        person: "Any difference from what you quoted waits for a person.",
      },
      {
        title: "Supplier follow-ups",
        today: "Your purchase team calls and messages suppliers about material that's due, and updates a sheet nobody fully trusts.",
        steps: [
          { name: "Find what's due this week", owner: "software" },
          { name: "Ask each supplier for a date", owner: "ai" },
          { name: "Read their replies", owner: "ai" },
          { name: "Update the plan", owner: "software" },
          { name: "Delays that move a customer date", owner: "you" },
        ],
        person: "Anything that changes a date you've promised a customer goes to a person first.",
      },
    ],
    person: [
      "Prices for new parts, and every discount",
      "Delivery dates promised to customers",
      "Quality checks and certificates",
      "Anything that changes a customer's order",
    ],
    tools: ["Tally", "SAP Business One", "Your ERP", "Excel", "Email", "WhatsApp Business"],
    presets: [
      { id: "enquiries", label: "Enquiries to quote", unit: "enquiries to quote", volume: 120, minutes: 45, salary: 40000, stays: "Prices for new parts and delivery dates are set by your team." },
      { id: "pos", label: "Purchase orders", unit: "purchase orders", volume: 300, minutes: 12, salary: 28000, stays: "Any difference from what you quoted waits for a person." },
      { id: "suppliers", label: "Supplier follow-ups", unit: "supplier follow-ups", volume: 400, minutes: 6, salary: 28000, stays: "Delays that move a customer date go to a person first." },
    ],
    faq: [
      {
        q: "Can it read our drawings?",
        a: "It can read what's written on drawings and specifications: part numbers, materials, quantities and dates. Judging what a part takes to make stays with your engineers.",
      },
      {
        q: "We run on Tally and Excel. Is that enough?",
        a: "Yes. Most of what we build works with what you already have. If a step needs a new tool, we say why and what it costs before adding it.",
      },
      {
        q: "Will it promise dates to customers?",
        a: "No. It tells you when a supplier delay puts a date at risk. What you promise is your call.",
      },
    ],
  },
  {
    slug: "real-estate",
    name: "Real estate",
    plural: "real estate teams",
    singular: "a real estate business",
    seoTitle: "AI for real estate teams",
    description:
      "How Actuate Ops helps brokers, developers' sales teams and property managers answer enquiries, arrange site visits and collect buyers' documents. Prices and negotiation always stay with a person.",
    who: "Brokers, developers' sales teams and property managers",
    title: "Every enquiry answered. Every visit booked.",
    lede: "Leads arrive from portals, ads and WhatsApp at all hours, and the ones answered first are the ones that visit. We reply, understand what each buyer wants and arrange the visits, and keep prices, negotiation and paperwork with your people.",
    flowsTitle: "Three workflows we find in almost every sales office.",
    workflows: [
      {
        title: "New enquiries",
        today: "Leads from portals and ads land in different inboxes. Some wait a day for a reply, and many are never followed up.",
        steps: [
          { name: "Lead arrives", owner: "software" },
          { name: "Understand budget, area and timing", owner: "ai" },
          { name: "Match to your listings", owner: "software" },
          { name: "Reply with options", owner: "ai" },
          { name: "Price talks and negotiation", owner: "you" },
        ],
        person: "Price talks, and any promise about a property, stay with your sales team.",
      },
      {
        title: "Site visits",
        today: "Visits are arranged over calls and messages between the buyer, the salesperson and the site. Reminders get forgotten and visits are missed.",
        steps: [
          { name: "Offer visit slots", owner: "ai" },
          { name: "Book it in the calendar", owner: "software" },
          { name: "Remind everyone", owner: "software" },
          { name: "Ask how the visit went", owner: "ai" },
          { name: "The next step with the buyer", owner: "you" },
        ],
        person: "The conversation after a visit is always your team's.",
      },
      {
        title: "Buyers' documents",
        today: "Booking forms, ID proofs and loan papers are chased one buyer at a time and checked by hand.",
        steps: [
          { name: "Send the checklist", owner: "software" },
          { name: "Collect what arrives", owner: "software" },
          { name: "Work out what each file is", owner: "ai" },
          { name: "Check what's missing", owner: "software" },
          { name: "Chase politely", owner: "ai" },
          { name: "Check and approve", owner: "you" },
        ],
        person: "Every agreement, and anything legal, is checked by a person.",
      },
    ],
    person: [
      "Prices, discounts and negotiation",
      "Promises about a property, its status or its approvals",
      "Agreements, and anything legal",
      "Token amounts, payments and refunds",
    ],
    tools: ["99acres and MagicBricks leads", "WhatsApp Business", "Google Sheets", "Your CRM", "Google Calendar", "Email"],
    presets: [
      { id: "leads", label: "New enquiries", unit: "new enquiries", volume: 600, minutes: 10, salary: 30000, stays: "Prices, negotiation and promises stay with your sales team." },
      { id: "visits", label: "Site visits", unit: "site visits to arrange", volume: 150, minutes: 20, salary: 30000, stays: "The conversation after a visit is always your team's." },
      { id: "documents", label: "Buyers' documents", unit: "buyers' document sets", volume: 40, minutes: 60, salary: 30000, stays: "Agreements and anything legal are checked by a person." },
    ],
    faq: [
      {
        q: "Will it negotiate with buyers?",
        a: "No. It answers questions, shares listings and arranges visits. Prices and negotiation stay with your sales team.",
      },
      {
        q: "Our leads come from several portals. Can it handle all of them?",
        a: "Usually, yes. We bring leads from portals, ads and WhatsApp into one place, so none of them sit unanswered.",
      },
      {
        q: "What about enquiries late at night?",
        a: "They get a reply within minutes, with visit slots to choose from. Your team picks up the conversation in the morning.",
      },
    ],
  },
];

/** The first WhatsApp message from an industry page. */
export const industryWhatsApp = (industry: Pick<Industry, "singular">) =>
  `Hi Actuate Ops, we're ${industry.singular} and I'd like to talk about a workflow.`;
