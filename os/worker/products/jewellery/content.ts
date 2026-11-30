// Jewellery OS's website content: what a new install's site starts with
// (the owner rewrites it in Settings), and the demo studio's own. The care
// tips and FAQs here were written for the demo and haven't been checked by
// a jeweller.

import type { Brand, Business } from "../../../shared/api.ts";
import type { SiteContent } from "../../../shared/site.ts";
import type { JewelleryCareTip } from "../../../shared/products/jewellery/site.ts";
import type { Env } from "../../env.ts";

export const CARE_TIPS: JewelleryCareTip[] = [
  { title: "Gold", text: "Wash it now and then in lukewarm water with a drop of mild soap, brush gently with a soft toothbrush, rinse and pat dry. Take it off for swimming, the gym and cleaning with chemicals." },
  { title: "Silver", text: "Silver darkens in air; that's normal. Wipe it with a silver cloth, keep it in a zip bag with a piece of chalk, and wear it often: wearing it keeps it bright." },
  { title: "Pearls", text: "Put pearls on last, after perfume and hairspray, and wipe them with a soft damp cloth after wearing. Store them flat, never in a plastic bag, and have them restrung every few years." },
  { title: "Diamonds and gemstones", text: "Soak in warm soapy water for 15 minutes and brush behind the stone, where oil collects. Emeralds are softer: skip the soak and just wipe them. Check that stones are tight every six months." },
  { title: "Polki, kundan and temple work", text: "Don't wash these: the foil and lac behind the stones don't like water. Wipe with a dry soft cloth, keep them in their box, and bring them to us for a clean once a year." },
  { title: "Storing", text: "Keep each piece in its own pouch or box so they don't scratch each other, chains fastened so they don't tangle, and everything away from damp." },
];

/** What a new install's website says before the owner writes its own. */
export function jewelleryDefaults(_env: Env, base: SiteContent, brand: Brand, business: Business): SiteContent {
  const city = business.city || business.address.split(",").slice(-1)[0]?.replace(/\d+/g, "").trim() || "";
  return {
    ...base,
    headline: city ? `Jewellery designed with you in ${city}, priced at today's rate` : "Jewellery designed with you, priced at today's rate",
    intro: "See today's rates, price a piece, search the catalogue in your own words, or start a design from a photo. Ask in English or Hindi.",
    about: `${brand.name} is a jewellery design studio${city ? ` in ${city}` : ""}. We make custom pieces and keep a catalogue of ready ones, priced at the day's rate with a clear breakdown.`,
    highlights: ["Today's rates, set each morning", "Custom designs from a photo or an idea", "Every gold piece hallmarked with a HUID", "Old gold tested free, in front of you"],
    faqs: [
      { q: "How is a price worked out?", a: "The metal's weight at today's rate for its purity, the making charge, any stones (each priced), hallmarking, and 3% GST. The final price depends on the exact weight." },
      { q: "Do you make custom pieces?", a: "Yes. Send a photo or describe it, and a designer turns it into a sketch and a CAD design for you to approve before anything is made." },
      { q: "Do you exchange old gold?", a: "Yes. We test it free in front of you and value it at today's rate for the purity it tests at, less a small deduction for melting." },
    ],
    seo_description: `${brand.name}${city ? `, ${city}` : ""}: custom jewellery, today's gold rates and a catalogue priced at today's rate.`,
    jewellery_care: CARE_TIPS,
    ring_note: "In the studio we measure your finger free.",
  };
}

/** Kanak Jewellery Studio's website (the demo). Made-up copy. Other products' own fields are empty. */
export const JEWELLERY_SITE = {
  aftercare: [],
  explain: [],
  services: [],
  portfolio: [],
  themes: [],
  cities: [],
  enabled: true,
  theme: "colour",
  host: "",
  headline: "Jewellery designed with you in Banjara Hills, priced at today's rate",
  intro: "Ask in your own words, in English or Hindi: see today's rates, price a piece, search the catalogue, or start a design from a photo. Nandini and the team take it from there.",
  about:
    "Kanak began in 2014 at Nandini Reddy's dining table, with three commissions from friends' weddings. Today it's a small studio on Road No. 2, Banjara Hills, with a workshop led by our master craftsman, Arvind Chary. We design pieces with you, from a photo, an heirloom or an idea, and keep a catalogue of ready ones. Every price is worked out at the morning's rate with a clear breakdown, every gold piece carries a HUID hallmark, and old gold is always tested in front of you.",
  highlights: ["Today's rates, set each morning", "Custom designs from a photo, an heirloom or an idea", "Every gold piece hallmarked with a HUID", "Old gold tested free, in front of you"],
  faqs: [
    { q: "How is a price worked out?", a: "The metal's net weight at today's rate for its purity, the making charge, any stones (each priced on its own), ₹45 hallmarking a piece, and 3% GST on the lot. Making is 8 to 12% for plain gold, 12 to 18% for our own designs and 18 to 22% for polki and temple work. The final price depends on the exact weight." },
    { q: "How long does a custom order take?", a: "Usually 3 to 5 weeks from the brief: a sketch, then a CAD design you approve, then casting, stone setting, hallmarking and polishing. Bridal sets can take longer, so come early." },
    { q: "Is the rate fixed when I order?", a: "Yes. When you pay the 30% advance, that day's rate is locked for your order. The final bill uses the locked rate and the final weight." },
    { q: "How do I approve my design?", a: "We send a link on WhatsApp with the CAD views. Approve it there, or ask for changes in your own words. Nothing is cast until you approve." },
    { q: "Do you exchange old gold?", a: "Yes. We test it free in front of you on a karat meter, and value it at today's rate for the purity it tests at, less 2% for melting. You can use it towards a new piece or a bill." },
    { q: "Do you do repairs and resizing?", a: "Yes, usually in 3 to 7 days. We weigh the piece in front of you, tell you the price before we start, and weigh it again when you collect." },
    { q: "Is your gold hallmarked?", a: "Every gold piece carries a BIS hallmark with a six-character HUID. Check it yourself in the BIS CARE app: choose Verify HUID and type the code." },
    { q: "Why do you ask for my PAN?", a: "The law asks us to take the PAN (or Form 60) for any bill above ₹2 lakh. We also can't take ₹2 lakh or more in cash on one bill; pay the rest by UPI, card or bank transfer." },
    { q: "Do you have a savings plan?", a: "Yes: pay a fixed amount each month for 11 months and we add the 12th. Use it all towards a piece. Ask us for the terms." },
    { q: "Where are you, and when are you open?", a: "Plot 18, Road No. 2, Banjara Hills, Hyderabad. Tuesday to Sunday, 11 am to 8:30 pm; closed on Mondays. Design consultations are by appointment, in the studio or on a video call." },
  ],
  photos: [],
  socials: { instagram: "", facebook: "", youtube: "", maps: "" },
  review_link: "",
  seo_description: "Kanak Jewellery Studio, Banjara Hills, Hyderabad: custom jewellery, today's gold rates and a catalogue priced at today's rate.",
  jewellery_care: CARE_TIPS,
  ring_note: "In the studio we measure your finger free, and resizing usually takes 3 to 7 days.",
} as SiteContent;
