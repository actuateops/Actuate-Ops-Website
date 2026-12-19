// Every word of the Products chapter (/products) and the shape of each
// product's page (/products/<slug>, pages/products/[slug].astro). Each
// product's words are in data/products/<slug>.ts. What a product does comes
// from the product itself (os/README.md, os/shared/products/<id>/): describe
// only what's built. Every product runs as a demo for a made-up business and
// none is live with a business, so nothing may suggest clients, users or
// results.
//
// Style as everywhere on the site: "we", British English, sentence case,
// short sentences, no em dashes or exclamation marks.
import { JEWELLERY } from "./products/jewellery.ts";
import { DENTAL } from "./products/dental.ts";
import { OBGYN } from "./products/obgyn.ts";
import { CA } from "./products/ca.ts";
import { EVENTS } from "./products/events.ts";
import { DANCE } from "./products/dance.ts";

/** A screenshot from a product's demo, in public/images/products/<slug>/. */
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
export const SHOT_CAPTION = "From the demo, with a made-up business's data.";
/** The small tag beside each screenshot's title. */
export const SHOT_TAG = "Demo";

/** A group of modules, with the screenshots shown under it. */
export interface ModuleGroup {
  name: string;
  sub: string;
  items: { name: string; body: string }[];
  shots?: Shot[];
}

/** One product's words and screenshots, for its card on /products and its own page. */
export interface Product {
  /** Its address: /products/<slug>. */
  slug: string;
  /** In the breadcrumb and on its card. */
  name: string;
  /** Its card on /products. */
  card: { for: string; body: string; covers: string[]; shot: Shot };
  seoTitle: string;
  description: string;
  /** The page's h1. */
  title: string;
  lede: string;
  demoNote: string;
  /** The first WhatsApp message, ready to edit. */
  whatsapp: string;
  what: { eyebrow: string; title: string; body: string; shot: Shot };
  modules: { eyebrow: string; title: string; body: string; groups: ModuleGroup[] };
  roles: { eyebrow: string; title: string; body: string; items: { name: string; body: string; tag: string }[] };
  ai: {
    eyebrow: string;
    title: string;
    body: string;
    /** Phone screenshots beside the lists (none, one or two). */
    phones: Shot[];
    helpsTag: string;
    helpsTitle: string;
    helps: { name: string; body: string }[];
    personTag: string;
    personTitle: string;
    person: string[];
  };
  rules: { eyebrow: string; title: string; body: string; items: { name: string; body: string }[] };
  setup: { eyebrow: string; title: string; body: string; stepLabel: string; steps: { title: string; body: string }[] };
  demo: { eyebrow: string; title: string; body: string; listTitle: string; simulated: string[]; ask: string };
  talk: { eyebrow: string; title: string; body: string };
}

/** The sections of every product's page, in order. */
export const PRODUCT_SECTIONS = [
  { id: "what", label: "What it is" },
  { id: "modules", label: "Modules" },
  { id: "roles", label: "Who sees what" },
  { id: "ai", label: "AI and people" },
  { id: "rules", label: "Rules it keeps" },
  { id: "setup", label: "Setting it up" },
  { id: "demo", label: "About the demo" },
  { id: "contact", label: "Talk to us" },
];

// ---------------------------------------------------------------------------
// The chapter: /products
// ---------------------------------------------------------------------------

export const PRODUCTS_PAGE = {
  /** The chapter's h1 (also the home page card's title). */
  title: "Ready-made systems, in your name.",
  lede: "Sometimes the answer is a whole system for your line of work, not one workflow. Our products are complete back offices and websites, one for each line of work. We set one up under your business's name, move your data in, train your team and keep it running.",
  description:
    "White-label systems from Actuate Ops: a complete back office and website for one line of work, set up under your business's name, with your data moved in and kept running by us. For jewellers, dental and women's health clinics, CA firms, event companies and dance studios.",
  sections: {
    whiteLabel: "White-label",
    method: "Our method",
    products: "The products",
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
  products: {
    eyebrow: "The products",
    title: "Six products, one for each line of work.",
    body: "Each is a complete back office with the business's own website, set up under your name. Each one is built and runs as a demo for a made-up business. None is live with a business yet.",
    cta: (name: string) => `See ${name}`,
    other: { text: "Not one of these? We build the same way for other lines of work.", link: "Talk to us about yours" },
  },
};

/** Every product, in the order the chapter shows them. */
export const PRODUCTS: Product[] = [JEWELLERY, DENTAL, OBGYN, CA, EVENTS, DANCE];
