// The demos' websites: what each made-up business would put on its site
// (Settings → Website). The prices, free times, due dates and booked dates
// on the site come from the demo's records; this is the rest, written the
// way the owner would. Event OS's past events are written for the site, not
// taken from customer records.

import type { SiteContent } from "../../shared/site.ts";
import { setSetting } from "../db.ts";
import type { Env } from "../env.ts";
import { DENTAL_AFTERCARE, DENTAL_EXPLAIN } from "../site.ts";

const P = (rupees: number) => rupees * 100;
const none = { aftercare: [], explain: [], services: [], portfolio: [], themes: [], cities: [] };
const socials = { instagram: "", facebook: "", youtube: "", maps: "" };

const DENTAL: SiteContent = {
  ...none,
  enabled: true,
  theme: "colour",
  host: "",
  headline: "Dental care in Jayanagar, with times you can book now",
  intro: "Ask about a treatment, see what it costs and book a real free time with our dentists. Anything about symptoms goes straight to a dentist.",
  about:
    "Smileline Dental has looked after families in Jayanagar since 2014. Dr Ananya Rao (prosthodontist) and Dr Karthik Iyer (endodontist) see patients six days a week, and our orthodontist, Dr Sameer Khan, comes on Tuesday, Thursday and Saturday evenings.\n\nThree chairs, digital X-rays and instruments sterilised for every patient. Prices on this site are the ones we charge.",
  highlights: ["Free times straight from our calendar", "Prices on the site, before you visit", "Root canals in one or two sittings", "Braces and clear aligners three evenings a week", "Reminders and bills on WhatsApp", "Parking on 9th Main, by the 4th Block bus stop"],
  faqs: [
    { q: "Do you take walk-ins?", a: "Yes, when a chair is free, but booking means you won't wait. For pain or swelling, call us and we'll fit you in the same day." },
    { q: "Can I pay in instalments or EMI?", a: "Yes, for treatment over ₹10,000, such as implants, crowns and aligners: three or six monthly payments on a credit card. Ask the front desk." },
    { q: "How can I pay?", a: "UPI, card or cash at the clinic. Every bill comes on WhatsApp with a UPI link." },
    { q: "Do you accept insurance?", a: "We give you an itemised bill and the treatment notes so your insurer can pay you back. We don't offer cashless treatment." },
    { q: "Is there parking?", a: "Yes, on 9th Main outside the clinic, and in the lane behind it in the evenings." },
    { q: "I'm nervous about the dentist. What can I do?", a: "Tell us when you book. The dentist explains each step before starting, numbs the area well and stops whenever you raise a hand. Many nervous patients start with a simple check-up." },
    { q: "Do you see children?", a: "Yes, from about two years old. First visits are short and gentle, and fluoride and sealants help protect new teeth." },
    { q: "How long does a root canal take?", a: "Usually one or two visits of about an hour each, then a crown a week or two later." },
    { q: "Are your instruments sterilised?", a: "Yes. Instruments are cleaned and autoclaved after every patient, and needles and many other items are used once." },
    { q: "Do you take digital X-rays?", a: "Yes. They're quick and use a very small dose. We don't take X-rays during pregnancy unless they're essential." },
    { q: "Can I bring my own X-rays or reports?", a: "Yes. Bring them along, or send them on WhatsApp before your visit." },
    { q: "How do I cancel or move my appointment?", a: "Open your page from the link we send on WhatsApp and cancel there, or reply MOVE to your confirmation message." },
  ],
  photos: [],
  socials,
  review_link: "https://example.com/review/smileline",
  seo_description: "Smileline Dental, Jayanagar, Bengaluru: check-ups, root canals, crowns, braces and implants. See prices and book a free time online.",
  aftercare: DENTAL_AFTERCARE.map((a) => (a.category === "surgery" ? { ...a, text: `${a.text} After a wisdom tooth removal, come back in a week so the dentist can check it's healing and take out any stitches.` } : a)),
  explain: DENTAL_EXPLAIN,
};

const CA: SiteContent = {
  ...none,
  enabled: true,
  theme: "colour",
  host: "",
  headline: "Chartered accountants in Ahmedabad: GST, TDS and income tax, on time",
  intro: "Check a GSTIN, see what falls due for your business, or send us a notice to read. A partner looks at anything that needs advice.",
  about:
    "Mehra Rao & Associates is a firm of chartered accountants on CG Road, Ahmedabad, led by CA Kavita Mehra and CA Vikram Rao. We look after about two hundred businesses and families across Gujarat: traders, manufacturers, doctors, LLPs and private companies.\n\nClients send their bills on WhatsApp or their own upload page. We read and check them, match purchases against GSTR-2B and file on time, with a partner signing off every return.",
  highlights: ["Your own filing calendar, with reminders on WhatsApp", "Bills from your phone, read and checked within a day", "GSTR-2B matched before every GSTR-3B", "Notices read the day they arrive", "A partner checks every return", "Gujarati, Hindi and English spoken"],
  faqs: [
    { q: "How do I send you my bills?", a: "On WhatsApp, or on your own upload page. Clients get the link when they join, and a reminder for anything missing." },
    { q: "When do you need the month's documents?", a: "By the 5th of the next month for GST clients, so GSTR-1 goes by the 11th and GSTR-3B by the 20th." },
    { q: "Do you file the returns or just prepare them?", a: "We prepare each return, a partner checks it, and we file it on the portal. The acknowledgement comes to you on WhatsApp." },
    { q: "What does GST filing cost?", a: "From ₹2,500 a month for a monthly filer with up to 100 bills. We confirm the fee after a short call." },
    { q: "Can you handle a notice if I'm not a client yet?", a: "Yes. Send it to us: a partner reads it, tells you the reply date and what's needed, and quotes for the reply." },
    { q: "Do you register companies and GST?", a: "Yes: private limited companies, LLPs and partnership firms, with GST registration if you need it." },
    { q: "Do you work with businesses outside Ahmedabad?", a: "Yes. Most of our work happens on WhatsApp and the portals, so we have clients across Gujarat and in Mumbai." },
    { q: "What do you need for my income tax return?", a: "Form 16 or your business accounts, your bank statements and proof of any deductions. We send a checklist when we start." },
  ],
  photos: [],
  socials,
  review_link: "",
  seo_description: "Mehra Rao & Associates, chartered accountants, CG Road, Ahmedabad: GST, TDS, income tax, audits and notices, with your own filing calendar.",
  services: [
    { name: "GST returns", about: "GSTR-1 and GSTR-3B every month or quarter, with your bills checked against GSTR-2B.", from_fee: P(2500), unit: "a month" },
    { name: "TDS", about: "TDS worked out and paid by the 7th, and the quarterly returns filed.", from_fee: P(1500), unit: "a month" },
    { name: "Income tax returns", about: "Your return prepared, checked by a partner and filed.", from_fee: P(2000), unit: "a return" },
    { name: "Advance tax", about: "Advance tax worked out before each instalment date.", from_fee: P(1000), unit: "an instalment" },
    { name: "Tax audit", about: "The tax audit and the audit report (3CA or 3CB with 3CD).", from_fee: P(25000), unit: "a year" },
    { name: "ROC filings", about: "Annual filings for companies and LLPs: AOC-4, MGT-7, Form 8 and Form 11.", from_fee: P(12000), unit: "a year" },
    { name: "Bookkeeping", about: "Your books kept in Tally every month, ready for returns.", from_fee: P(4000), unit: "a month" },
    { name: "GST annual return", about: "GSTR-9 and the reconciliation behind it.", from_fee: P(7500), unit: "a year" },
    { name: "Notice replies", about: "Replies to GST and income tax notices, drafted and filed.", from_fee: null, unit: "" },
    { name: "Company and GST registration", about: "Private limited companies, LLPs and GST registrations.", from_fee: P(6000), unit: "a registration" },
  ],
};

const EVENTS: SiteContent = {
  ...none,
  enabled: true,
  theme: "colour",
  host: "",
  headline: "Weddings and events in Jaipur, planned from one line",
  intro: "Tell us the occasion, the date and roughly how many guests. You'll see a starting plan, a budget split and whether we're free that day.",
  about:
    "Utsav Weddings & Events plans weddings, celebrations and corporate events across Rajasthan from our studio in C-Scheme, Jaipur. Rhea Kapoor started Utsav in 2016; today a team of planners looks after each event from the first call to the last guest leaving.\n\nWe work with venues and vendors we know well, and you see every price in the proposal before you pay anything.",
  highlights: ["A starting plan and budget in a minute", "Dates checked against our own calendar", "Proposals you can accept online", "Guest RSVPs and passes on WhatsApp", "Venues and vendors we know across Rajasthan", "One planner for your whole event"],
  faqs: [
    { q: "How do payments work?", a: "30% when you book, 50% a month before the event and the balance three days before. The proposal shows each amount and date." },
    { q: "Do you plan destination weddings?", a: "Yes, in Udaipur, Jodhpur, Pushkar and Jaisalmer as well as Jaipur, with travel and rooms for guests." },
    { q: "Can you work with a venue we've already booked?", a: "Yes. We plan around what you've already booked and bring in the rest." },
    { q: "How early should we book?", a: "Six to nine months ahead for a winter wedding, and two to three months for most other events." },
    { q: "Do you look after guests' travel and rooms?", a: "Yes: airport and station pick-ups, hotel rooms, a welcome desk and welcome kits." },
    { q: "Can you do a small event?", a: "Yes, from dinners for 50 to weddings for 1,000." },
    { q: "Is GST included in your prices?", a: "No. Prices on the site are before GST, which the proposal adds at 18%." },
    { q: "Can you arrange Jain and vegetarian food?", a: "Yes. Most of our caterers serve pure vegetarian menus, with Jain dishes at every counter." },
  ],
  photos: [],
  socials,
  review_link: "",
  seo_description: "Utsav Weddings & Events, Jaipur: wedding and event planners across Rajasthan. Plan your event, check a date and get a proposal online.",
  portfolio: [
    { title: "A three-day wedding at a palace hotel", type: "wedding", city: "Jaipur", month: "2026-02", guests: 400, about: "Mehendi by the pool, a sangeet under the stars and pheras in the courtyard, with 160 guests flying in from Mumbai and Delhi.", photo: null },
    { title: "Lakeside wedding on the ghats", type: "wedding", city: "Udaipur", month: "2025-12", guests: 220, about: "A pastel wedding by the lake, with boats for the baraat and dinner on a rooftop terrace.", photo: null },
    { title: "Fort wedding with Langa musicians", type: "wedding", city: "Jodhpur", month: "2025-11", guests: 350, about: "Red and gold in a hilltop fort, with folk musicians at the sangeet and a vintage car for the groom.", photo: null },
    { title: "Dealer conference and awards night", type: "conference", city: "Jaipur", month: "2026-09", guests: 300, about: "Two days of sessions for an appliance maker's dealers, an awards night on the lawns and a product showcase.", photo: null },
    { title: "Garden engagement for 150", type: "engagement", city: "Jaipur", month: "2026-10", guests: 150, about: "A ring ceremony under a floral arch, live counters and a DJ until midnight.", photo: null },
    { title: "Team offsite in the desert", type: "corporate", city: "Pushkar", month: "2026-01", guests: 80, about: "Three days of workshops at a desert camp, with a camel safari and a folk night by the fire.", photo: null },
    { title: "Golden anniversary dinner", type: "social", city: "Jaipur", month: "2026-03", guests: 120, about: "A royal-themed fiftieth with a folk troupe, a family photo wall and the menu from the couple's own wedding.", photo: null },
  ],
  themes: [
    { name: "Royal Rajputana", palette: ["#7f1d1d", "#b45309", "#f59e0b", "#1e293b"], lines: ["Deep red, saffron and antique gold", "Carved jharokha backdrops, brass lanterns and marigold", "A palace-style mandap under a canopy of flowers"] },
    { name: "Pastel garden", palette: ["#fbcfe8", "#fde2e4", "#bbf7d0", "#fef9c3"], lines: ["Blush pink, mint and ivory flowers", "A floral arch, fairy lights and open lawns", "Light wood, rattan and plenty of greenery"] },
    { name: "Marigold mehendi", palette: ["#f59e0b", "#facc15", "#16a34a", "#db2777"], lines: ["Marigold strings, banana leaves and pink drapes", "Low seating, bright umbrellas and folk musicians", "Bangle stalls and a mehendi corner for guests"] },
    { name: "Minimal white", palette: ["#ffffff", "#f5f5f4", "#d6d3d1", "#57534e"], lines: ["White flowers, candles and clean lines", "A simple stage, warm light and lots of greenery", "Linen, glass and soft live music"] },
    { name: "Desert night", palette: ["#1e3a8a", "#f59e0b", "#78350f", "#fde68a"], lines: ["Indigo skies, lanterns and a bonfire", "Low seating on rugs and cushions", "Folk singers and a starlit dinner"] },
    { name: "Haldi sunshine", palette: ["#facc15", "#fb923c", "#fef3c7", "#65a30d"], lines: ["Yellow and orange flowers with bowls of turmeric", "Swings, fresh garlands and a dhol", "A brunch of chaat and fresh juices"] },
    { name: "Corporate modern", palette: ["#0f172a", "#be185d", "#e2e8f0", "#ffffff"], lines: ["Your brand colours on the stage and screens", "An LED wall, clean lines and good lighting", "Lounge seating for networking"] },
  ],
  cities: ["Jaipur", "Udaipur", "Jodhpur", "Pushkar", "Jaisalmer", "Ranthambore"],
};

export async function seedSite(env: Env, product: string): Promise<void> {
  await setSetting(env.DB, "site", product === "dental" ? DENTAL : product === "ca" ? CA : EVENTS);
}
