// Every word of the Products chapter (/products) and the Jewellery OS page
// (/products/jewellery). What Jewellery OS does comes from the product itself
// (os/README.md, os/shared/products/jewellery/index.ts and erp.ts): describe
// only what's built. It runs as a demo for a made-up studio and isn't live
// with any business, so nothing here may suggest clients, users or results.
//
// Style as everywhere on the site: "we", British English, sentence case,
// short sentences, no em dashes or exclamation marks.

/** A screenshot from the demo, in public/images/products/jewellery/. */
export interface Shot {
  src: string;
  width: number;
  height: number;
  /** What's on screen, for people who can't see it. */
  alt: string;
  /** A short title shown above the caption. */
  title: string;
}

/** Shown under every screenshot. */
export const SHOT_CAPTION = "From the demo, with a made-up studio's data.";
/** The small tag beside each screenshot's title. */
export const SHOT_TAG = "Demo";

const img = (name: string) => `/images/products/jewellery/${name}.webp`;

export const SHOTS = {
  today: {
    src: img("today"),
    width: 1200,
    height: 730,
    title: "Today, in the back office",
    alt: "The Today screen of the Jewellery OS back office for the made-up Kanak Jewellery Studio: today's gold, silver and platinum rates a gram, counts of custom orders, repairs and consultations, money collected, and custom orders by stage from brief to ready.",
  },
  order: {
    src: img("order"),
    width: 1200,
    height: 667,
    title: "A custom order and its stages",
    alt: "A custom order for a bridal set: nine stages from brief to ready, with the customer's approval as the current step, the second version of the design with two sketches, and the quote at a 22K rate locked with the first payment.",
  },
  catalogue: {
    src: img("catalogue"),
    width: 1200,
    height: 750,
    title: "The catalogue, priced at today's rate",
    alt: "The catalogue and stock screen: filters by category, metal, place and store, and cards for pieces such as chandbalis and a box chain, each with its purity, weight, an approximate price at today's rate and its tag.",
  },
  website: {
    src: img("website"),
    width: 1200,
    height: 750,
    title: "The studio's own website",
    alt: "The studio's website on a computer: a box asking what you are looking for, today's rates a gram, a price calculator, a card for designing a piece and an old gold estimate, with the assistant's panel on the right.",
  },
  shop: {
    src: img("shop"),
    width: 1200,
    height: 750,
    title: "The online shop",
    alt: "The online shop on the studio's website: filters by kind of piece, metal, occasion and price, and pieces such as a coin pendant and a gold choker, each with its weight, today's price and an Add to bag button.",
  },
  websitePhone: {
    src: img("website-phone"),
    width: 420,
    height: 830,
    title: "The website's assistant, on a phone",
    alt: "The studio's website on a phone: a greeting, the assistant's search box, today's rates and shortcuts to price a piece, old gold, ring size and design.",
  },
  approvalPhone: {
    src: img("approval-phone"),
    width: 420,
    height: 830,
    title: "A design waiting for the customer",
    alt: "A customer's design approval page on a phone: the bridal set with its order number, purity, weight and ready date, and the order's stages with her approval as the current step.",
  },
} satisfies Record<string, Shot>;

// ---------------------------------------------------------------------------
// The chapter: /products
// ---------------------------------------------------------------------------

export const PRODUCTS_PAGE = {
  /** The chapter's h1 (also the home page card's title). */
  title: "Ready-made systems, in your name.",
  lede: "Sometimes the answer is a whole system for your line of work, not one workflow. Our products are complete back offices and websites. We set one up under your business's name, move your data in, train your team and keep it running. The first is Jewellery OS.",
  description:
    "White-label systems from Actuate Ops: a complete back office and website for one line of work, set up under your business's name, with your data moved in and kept running by us. The first is Jewellery OS.",
  sections: {
    whiteLabel: "White-label",
    method: "Our method",
    jewellery: "Jewellery OS",
  },
  whiteLabel: {
    eyebrow: "White-label",
    title: "Your name on it. Our work behind it.",
    body: "White-label means the system carries your business's name, not ours. Your customers see your brand. We do the work of setting it up and keeping it going.",
    points: [
      { title: "Your name, logo and colour", body: "On the back office, your website and your bills." },
      { title: "Your own install", body: "Your own copy of the system, with its own database and file store. Your data isn't mixed with anyone else's." },
      { title: "We set it up", body: "We switch on the modules you need, add your stores, team, prices and rules, and connect your domain." },
      { title: "We move your data in", body: "Your customers, stock and open work come across from your sheets or old software. We check them with you." },
      { title: "We train your team", body: "Short sessions for each role, using your own data." },
      { title: "We keep it running", body: "Updates and fixes are ours to handle. When the way you work changes, we change the system with you." },
    ],
  },
  method: {
    eyebrow: "How it fits our method",
    title: "We still start with your work.",
    body: "A product doesn't skip the part that matters. We start the way we always do, by sitting with your team.",
    points: [
      { title: "We sit with the work first", body: "The Sprint shows how your business really runs, exceptions included, before anything is switched on." },
      { title: "Modules as you need them", body: "Each part is switched on or off for your business. Start with what you need now and add the rest later." },
      { title: "AI where it helps, a person decides", body: "AI reads messages and drafts replies. Prices come from your own rules, and anything that matters waits for your team." },
    ],
    more: { label: "How we work", href: "/how" },
  },
  jewellery: {
    eyebrow: "The first product",
    name: "Jewellery OS",
    body: "For jewellery studios and shops that make custom pieces and sell ready stock.",
    covers: [
      "Today's rates and one price calculator",
      "Catalogue and stock by purity",
      "Custom orders with design approval online",
      "Workshop, repairs and craftsmen's metal",
      "Old gold, savings plans and billing",
      "A website with an assistant and an online shop",
    ],
    coversLabel: "What it covers",
    note: "Built, and running as a demo for a made-up studio, Kanak Jewellery Studio. It isn't live with a business yet.",
    cta: "See Jewellery OS",
    other: { text: "Not a jewellery business? We build the same way for other lines of work.", link: "Talk to us about yours" },
  },
};

// ---------------------------------------------------------------------------
// The product: /products/jewellery
// ---------------------------------------------------------------------------

export const JEWELLERY = {
  slug: "jewellery",
  /** In the breadcrumb. */
  name: "Jewellery OS",
  seoTitle: "Jewellery OS, a white-label system for jewellery studios",
  description:
    "Jewellery OS is a back office and website for jewellery studios, set up under your name by Actuate Ops: rates and one calculator, custom orders, the workshop, old gold, savings plans, billing and an online shop.",
  title: "Jewellery OS.",
  lede: "A back office and website for a jewellery business, under your name. It prices every piece from the rates you set each morning, follows custom orders from brief to delivery, and keeps the rules a jewellery bill has to follow.",
  demoNote: "Shown here as a demo for a made-up studio, Kanak Jewellery Studio. It isn't live with a business yet.",
  whatsapp: "Hi Actuate Ops, I run a jewellery business and I'd like to talk about Jewellery OS.",
  sections: [
    { id: "what", label: "What it is" },
    { id: "modules", label: "Modules" },
    { id: "roles", label: "Who sees what" },
    { id: "ai", label: "AI and people" },
    { id: "rules", label: "Rules it keeps" },
    { id: "setup", label: "Setting it up" },
    { id: "demo", label: "About the demo" },
    { id: "contact", label: "Talk to us" },
  ],
  what: {
    eyebrow: "What it is",
    title: "One system for the counter, the workshop and the website.",
    body: "Jewellery OS runs a jewellery studio's day: the morning's rates, the catalogue and stock, custom orders, repairs, the craftsmen and the metal they hold, old gold, savings plans and bills. The same prices reach WhatsApp and the studio's own website, so a customer hears one number wherever they ask. We set it up for one business at a time, under that business's name.",
  },
  modules: {
    eyebrow: "Modules",
    title: "The back office, module by module.",
    body: "Each module is switched on or off for each business. A studio with one counter needs less than one with three stores and an online shop.",
    groups: [
      {
        name: "Studio core",
        sub: "What every studio runs on.",
        items: [
          { name: "Rates and the one calculator", body: "Gold, silver and platinum rates entered each morning. Metal, making, wastage, stones and hallmarking are worked out the same way everywhere." },
          { name: "Catalogue and stock", body: "Every piece with its tag, weights, stones and HUID, priced at today's rate. Stock by purity, in grams." },
          { name: "Custom orders", body: "Brief to delivery in stages, with CAD designs the customer approves online, quotes, advances and a rate locked by the first advance." },
          { name: "Workshop and craftsmen's metal", body: "Work stages for the craftsmen, their labour rates, and the metal issued to each, received back and still held." },
          { name: "Repairs", body: "Job cards with weights in and out, a quote, a ready date and a WhatsApp message when it's ready." },
          { name: "Old gold", body: "Tested and valued at today's rate, then used towards a bill or an order." },
          { name: "Savings plans", body: "Monthly plans with the studio's bonus, instalment reminders and redemption." },
          { name: "Consultations", body: "Design consultations in the studio or on a video call, booked from WhatsApp and the website." },
          { name: "Billing", body: "Bills made by the calculator, with UPI links, the PAN check and the cash limit." },
        ],
      },
      {
        name: "Selling",
        sub: "Where customers find you and buy.",
        items: [
          { name: "The AI-first website", body: "Your own website with an assistant beside every screen, answering from your rates, catalogue and notes, in English or Hindi." },
          { name: "The online shop", body: "Pieces bought at today's price and paid online, for insured delivery or to collect from a store. Returns and exchanges too." },
          { name: "The customer's own page", body: "Opened from a link on WhatsApp: their orders and stages, designs to approve, payments, repairs, savings plans and bills." },
        ],
      },
      {
        name: "Running more",
        sub: "For more stores, more stock and the books.",
        items: [
          { name: "Stores and transfers", body: "Stock by store, transfers with a sent and received check, and sales by store." },
          { name: "Purchases and suppliers", body: "Bullion, finished pieces and stones bought in, what's owed in money and metal, and new stock tagged on arrival." },
          { name: "Tags and stock check", body: "Barcode tags for every piece, and stock counted by scanning them, with what's missing and what's extra." },
          { name: "Accounts and GST", body: "The day book, the cash count at closing, the metal ledger in grams, the month's GST summary and an export for your accountant." },
          { name: "Campaigns and loyalty", body: "WhatsApp campaigns to customers who said yes, and loyalty points earned on bills." },
        ],
      },
    ],
  },
  roles: {
    eyebrow: "Who sees what",
    title: "Each person sees their part.",
    body: "Four roles come with it, and you choose who has which. Craftsmen never see money. Cost prices are for the owner and accounts only.",
    items: [
      { name: "Owner", body: "Everything, including costs, settings and the team.", tag: "Sees cost prices" },
      { name: "Sales", body: "Customers, the catalogue, orders, repairs, consultations, billing, online orders, stock checks and WhatsApp.", tag: "No cost prices" },
      { name: "Craftsman", body: "The work stages of orders, repairs and job work in the workshop.", tag: "No money" },
      { name: "Accounts", body: "Rates, bills and payments, old gold, savings plans, craftsmen's balances, purchases, accounts and GST, campaigns, costs and reports.", tag: "Sees cost prices" },
    ],
  },
  ai: {
    eyebrow: "AI and people",
    title: "AI where it helps. A person where it matters.",
    body: "AI reads and drafts. Prices always come from the calculator and your rates, never from a model.",
    helpsTag: "AI",
    helpsTitle: "Where AI helps",
    helps: [
      { name: "WhatsApp replies", body: "It reads customers' messages about rates, prices, orders, repairs and consultations, and drafts the reply. You choose how far it goes: shadow (it drafts, nothing is sent), assisted (a person approves each one) or within limits (routine replies go on their own)." },
      { name: "Photos of designs", body: "When a customer sends a photo of a piece they want made, it turns the photo into a first design brief for your designer." },
      { name: "The website's assistant", body: "It answers visitors from your own rates, catalogue and notes, shows how a price is worked out, and hands over to a person whenever they ask." },
      { name: "Catalogue writing", body: "Website descriptions, Instagram captions and Hindi wording for a piece, from its details and photos. Always a draft." },
    ],
    personTag: "A person",
    personTitle: "Where a person decides",
    person: [
      "Design enquiries, and anything unclear, wait in one queue: Needs a person.",
      "A catalogue draft reaches a piece only when a person saves it.",
      "No campaign goes out until a person sends it.",
      "Return requests are decided by your team.",
      "Customers approve their own designs online, with their name, before casting starts.",
    ],
  },
  rules: {
    eyebrow: "Rules it keeps",
    title: "The rules a jewellery bill has to follow, built in.",
    body: "This is what the software does. It isn't legal or tax advice, and your accountant still has the final word.",
    items: [
      { name: "Rates are entered, never guessed", body: "The studio enters today's rates each morning. Nothing is fetched or guessed, and without today's rates no piece is priced." },
      { name: "PAN above ₹2 lakh", body: "A bill above ₹2 lakh asks for the customer's PAN, or Form 60 if they have none." },
      { name: "Cash under ₹2 lakh a bill", body: "One bill can't take ₹2 lakh or more in cash. The bill shows how much more cash it can take." },
      { name: "HUID shown", body: "Each gold piece keeps its six-character HUID, shown in the catalogue, the shop and on the customer's page, with how to check it." },
      { name: "GST line by line", body: "GST is worked out line by line, 3% on jewellery and 5% on job work, the way the bill works it out. A quote and the bill made from it always agree." },
    ],
  },
  setup: {
    eyebrow: "Setting it up",
    title: "How we set it up for your business.",
    body: "Step by step, with your team, and with your old system still there until you're sure.",
    stepLabel: "Step",
    steps: [
      { title: "The Sprint", body: "We sit with your team for two weeks and see how the studio really runs: the counter, the workshop, the books and the exceptions." },
      { title: "Choose the modules", body: "Together we pick what to switch on now and what can wait." },
      { title: "Your brand and domain", body: "Your name, logo and colour on everything, and your website on your own domain." },
      { title: "Move your data in", body: "Customers, stock, open orders, savings plans and craftsmen's balances come across, and we check them with you." },
      { title: "Run alongside your old system", body: "For a while it runs next to what you use now, so the team can compare before anything depends on it." },
      { title: "Go live", body: "When you're happy, it becomes the system you run on. We keep it running and change it as you do." },
    ],
  },
  demo: {
    eyebrow: "About the demo",
    title: "What you see here is a demo.",
    body: "Jewellery OS is built and runs as a demo for a made-up business, Kanak Jewellery Studio in Hyderabad. It isn't live with any business yet. The screenshots on this page come from that demo, with made-up data.",
    listTitle: "Simulated in the demo",
    simulated: [
      "WhatsApp runs in a built-in simulator. Messages, drafts and approvals go through the real steps, but nothing reaches a real phone.",
      "Online payments are test payments. No money moves.",
      "AI is switched off. Plain rules stand in for it, so the screens work the same way.",
      "The sample data fills itself in again each day.",
    ],
    ask: "Want to see it running? Ask, and we'll walk you through it on a call.",
  },
  talk: {
    eyebrow: "Talk to us",
    title: "Thinking about it for your business?",
    body: "Tell us how your studio works today. We'll say honestly whether Jewellery OS fits, and what we'd set up first.",
  },
};
