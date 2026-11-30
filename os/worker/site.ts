// The client's website: its content (the "site" setting the owner edits in
// Settings), the live data its pages show, and the calculators behind its
// cards (estimates, budgets, ideas, due dates). Everything comes from the
// install's own records, and nothing here is about one customer: free
// times, prices, standard due dates and booked dates only.

import type { Brand, Business } from "../shared/api.ts";
import type { Rec } from "../shared/schema.ts";
import { optionLabel } from "../shared/schema.ts";
import { SITE_LIMITS, type BudgetCard, type BudgetLine, type Contact, type DayCount, type Decor, type DueDate, type EstimateCard, type EstimateLine, type HoursDay, type IdeasCard, type PackagesCard, type PortfolioCard, type PriceItem, type SiteAction, type SiteContent, type SiteDental, type SiteExplain, type SiteAftercare, type SiteService, type SiteTheme, type SlotOption } from "../shared/site.ts";
import { CATEGORY_LABEL, EVENT_FUNCTIONS, matchTheme, teethIn, toothInfo, treatmentFits, treatmentWordsIn, usualFor } from "../shared/ask.ts";
import { CA_SERVICES, ENTITIES, EVENT_TYPES } from "../shared/entities.ts";
import { addDays, addMonths, dayName, daysBetween, formatDate, formatMonth, formatTime, minutesOf, relativeDay, weekdayKey, type LocalNow, type Weekday } from "../shared/dates.ts";
import { dueInMonth, type ClientLike } from "../shared/compliance.ts";
import { stateName, stateOfGstin } from "../shared/gst.ts";
import { duration, money, moneyShort, phone as phoneText, waLink } from "../shared/format.ts";
import type { Hours, Slot } from "../shared/slots.ts";
import { getSetting, listAll } from "./db.ts";
import { nowOf, product } from "./context.ts";
import type { Env } from "./env.ts";
import { bad, HttpError } from "./http.ts";
import { brandOf, businessOf } from "./settings.ts";
import { bookable, clinicSettings, hoursText, resources, slotsOver, type ClinicSettings, type Provider, type Treatment } from "./clinic.ts";
import { DEFAULT_EVENTS, type EventsSettings } from "./events.ts";
import { serverOf } from "./products.ts";

export { bookable } from "./clinic.ts";

// ---------- Content ----------

/** Dental OS: aftercare notes every clinic starts with (the owner rewrites them in Settings). */
export const DENTAL_AFTERCARE: SiteAftercare[] = [
  { category: "surgery", text: "Bite on the gauze for 30 to 45 minutes. For the first 24 hours, don't rinse, spit hard, use a straw or smoke. Eat soft, cool food and chew on the other side. Some oozing and swelling for two or three days is common. Take the medicines exactly as prescribed." },
  { category: "endodontics", text: "The tooth may feel tender for a few days. Don't chew hard food on that side until the final filling or crown is in. Take the medicines as prescribed. If the temporary filling comes out, call the clinic." },
  { category: "restorative", text: "Wait until the numbness wears off before eating, so you don't bite your cheek. Some sensitivity to cold for a few days is common. If your bite feels high, call the clinic: it's a quick adjustment." },
  { category: "preventive", text: "Your gums may feel tender and your teeth a little sensitive for a day or two. Keep brushing twice a day with a soft brush, and clean between your teeth once a day." },
  { category: "periodontics", text: "Gums may be sore and teeth sensitive for a few days. Rinse gently with warm salt water after meals and keep brushing softly. Use the mouthwash as prescribed." },
  { category: "prosthodontics", text: "With a temporary crown, avoid sticky and hard food on that side. New dentures take a few weeks to get used to: start with soft food cut small, take them out at night and clean them every day." },
  { category: "implants", text: "For the first day, don't rinse or spit, eat soft food and don't smoke. Keep the area clean the way the dentist showed you, and come to every check-up while it heals." },
  { category: "cosmetic", text: "For 48 hours after whitening, avoid tea, coffee, red wine, turmeric and smoking, which stain. Some sensitivity for a day or two is common." },
  { category: "orthodontics", text: "Teeth may ache for a few days after braces are fitted or adjusted. Avoid hard and sticky food, and brush around the brackets after every meal. If a wire pokes, cover it with orthodontic wax and call the clinic." },
  { category: "paediatric", text: "After fluoride or sealants, your child shouldn't eat or drink for 30 minutes." },
];

/** Dental OS: treatments in plain words, with short Hindi lines. */
export const DENTAL_EXPLAIN: SiteExplain[] = [
  { category: "consultation", text: "A consultation is a first visit. The dentist looks at your teeth and gums, may take an X-ray, and explains what they find, the options and what each would cost. Nothing is done without your say.", hi: "कंसल्टेशन में डॉक्टर दाँत और मसूड़े देखते हैं, ज़रूरत हो तो एक्स-रे लेते हैं, और बताते हैं कि क्या करना है और कितना ख़र्च होगा।" },
  { category: "preventive", text: "A check-up and cleaning removes the hard deposits (tartar) a toothbrush can't, polishes the teeth and checks for early problems. It takes 30 to 45 minutes and doesn't hurt.", hi: "जाँच और सफ़ाई में दाँतों पर जमा टार्टर हटाया जाता है और दाँत चमकाए जाते हैं। इसमें दर्द नहीं होता।" },
  { category: "restorative", text: "A filling repairs a tooth with a cavity. The dentist numbs the tooth, cleans out the decay and fills the space with tooth-coloured material, usually in one visit.", hi: "फिलिंग में दाँत की सड़न साफ़ करके उस जगह को दाँत के रंग के मटीरियल से भरा जाता है।" },
  { category: "endodontics", text: "A root canal treats the inside of a tooth when the nerve is infected or inflamed. The tooth is numbed, the inside is cleaned and sealed, and the tooth is kept rather than taken out. It takes one to three visits, and most teeth need a crown afterwards.", hi: "रूट कैनाल में दाँत को सुन्न करके उसकी जड़ के अंदर का संक्रमण साफ़ किया जाता है और उसे भरकर बंद किया जाता है, ताकि दाँत निकालना न पड़े।" },
  { category: "prosthodontics", text: "A crown is a cap that covers a weak or broken tooth to protect it. A bridge fills a gap using the teeth on either side. Dentures replace missing teeth and can be taken out. A crown usually takes two visits.", hi: "क्राउन एक कैप है जो कमज़ोर या टूटे दाँत को ढककर बचाती है। डेन्चर गिरे हुए दाँतों की जगह लगाए जाते हैं।" },
  { category: "orthodontics", text: "Braces and clear aligners move teeth into place slowly, with a visit every four to six weeks. Treatment usually takes 12 to 24 months.", hi: "ब्रेसेस और एलाइनर धीरे-धीरे दाँतों को सही जगह पर लाते हैं। इलाज में आमतौर पर 12 से 24 महीने लगते हैं।" },
  { category: "periodontics", text: "A deep cleaning (scaling and root planing) cleans below the gum line, where gum disease starts. The area is numbed, and it's often done in one or two visits.", hi: "गहरी सफ़ाई में मसूड़ों के नीचे जमी गंदगी साफ़ की जाती है।" },
  { category: "surgery", text: "An extraction takes out a tooth that can't be saved. The area is numbed first. A wisdom tooth that's stuck under the gum may need a small surgical procedure.", hi: "जो दाँत बचाया नहीं जा सकता, उसे सुन्न करके निकाला जाता है।" },
  { category: "cosmetic", text: "Whitening lightens the colour of your teeth with a gel, in about an hour at the clinic. Results vary from person to person.", hi: "व्हाइटनिंग में जेल से दाँतों का रंग हल्का किया जाता है।" },
  { category: "implants", text: "An implant is a small titanium post placed in the jaw where a tooth is missing. Once it has healed, usually in about three months, a crown is fixed on top.", hi: "इम्प्लांट टाइटेनियम का एक छोटा पेंच है जो गिरे हुए दाँत की जगह जबड़े में लगाया जाता है। ठीक होने के बाद उस पर क्राउन लगता है।" },
  { category: "paediatric", text: "Children's visits are short and gentle. Fluoride and sealants help protect children's teeth from decay, and nothing is drilled.", hi: "बच्चों के दाँतों को सड़न से बचाने के लिए फ़्लोराइड और सीलेंट लगाए जाते हैं। इसमें ड्रिल नहीं होती।" },
  { category: "imaging", text: "X-rays show what can't be seen in the mouth, like decay between teeth or the roots. Dental X-rays use a very small dose.", hi: "एक्स-रे से वह दिखता है जो आँख से नहीं दिखता, जैसे दाँतों की जड़ें।" },
];

const CA_SERVICE_ABOUT: Record<string, string> = {
  gst: "GSTR-1 and GSTR-3B every month or quarter, with your bills checked against GSTR-2B.",
  tds: "TDS worked out and paid on time, and the quarterly returns filed.",
  itr: "Your income tax return prepared, checked by a partner and filed.",
  advance_tax: "Advance tax worked out before each instalment date.",
  tax_audit: "The tax audit and the audit report (3CA or 3CB with 3CD).",
  roc: "Annual filings with the Registrar of Companies for companies and LLPs.",
  accounts: "Your books kept up to date every month, ready for returns.",
  gstr9: "The GST annual return and reconciliation.",
};

const EVENTS_THEMES: SiteTheme[] = [
  { name: "Royal heritage", palette: ["#7f1d1d", "#b45309", "#fde68a", "#1f2937"], lines: ["Deep red and gold, with brass and marigold", "Carved arches, lanterns and a palace-style mandap"] },
  { name: "Pastel garden", palette: ["#fbcfe8", "#fde2e4", "#d1fae5", "#fefce8"], lines: ["Blush pink, mint and ivory flowers", "A floral arch, fairy lights and open lawns"] },
  { name: "Marigold mehendi", palette: ["#f59e0b", "#facc15", "#16a34a", "#db2777"], lines: ["Marigold strings, green leaves and pink drapes", "Low seating, folk music and bright umbrellas"] },
  { name: "Minimal white", palette: ["#ffffff", "#f5f5f4", "#d6d3d1", "#a8a29e"], lines: ["White flowers, candles and clean lines", "Simple stage, warm light and lots of greenery"] },
];

const area = (business: Business) => business.city || "";

/** The site's content before the owner writes any: the shared fields empty, then the product's own defaults. */
export function defaultSite(env: Env, brand: Brand, business: Business): SiteContent {
  const base: SiteContent = {
    enabled: env.DEMO === "1",
    theme: "colour",
    host: "",
    headline: "",
    intro: "",
    about: "",
    highlights: [],
    faqs: [],
    photos: [],
    socials: { instagram: "", facebook: "", youtube: "", maps: "" },
    review_link: business.review_link,
    seo_description: "",
    aftercare: [],
    explain: [],
    services: [],
    portfolio: [],
    themes: [],
    cities: [],
  };
  const own = serverOf(env).web.defaults;
  return own ? own(env, base, brand, business) : base;
}

/** Dental OS's starting content. */
export function dentalDefaults(_env: Env, base: SiteContent, brand: Brand, business: Business): SiteContent {
  const city = area(business);
  return {
    ...base,
    headline: city ? `Dental care in ${city}, with times you can book now` : "Dental care, with times you can book now",
    intro: `Ask about a treatment, see what it costs and book a real free time at ${brand.name}. Anything about symptoms goes to a dentist.`,
    about: `${brand.name} is a dental clinic${city ? ` in ${city}` : ""}. The prices on this site are the clinic's own, and the free times come straight from its calendar.`,
    highlights: ["Free times from the clinic's own calendar", "Prices shown before you visit", "Reminders on WhatsApp", "A dentist answers anything clinical"],
    faqs: [
      { q: "How do I book?", a: "Ask the assistant on this page or pick a free time. You'll get a confirmation on WhatsApp." },
      { q: "Can I change or cancel my appointment?", a: "Yes. Open your page from the link we send on WhatsApp, or reply to your confirmation message." },
      { q: "What will my treatment cost?", a: "The price list on this page shows each treatment. The dentist confirms the cost before starting anything." },
    ],
    seo_description: `${brand.name}${city ? `, ${city}` : ""}: see prices and book a free time with a dentist online.`,
    aftercare: DENTAL_AFTERCARE,
    explain: DENTAL_EXPLAIN,
  };
}

/** CA OS's starting content. */
export function caDefaults(_env: Env, base: SiteContent, brand: Brand, business: Business): SiteContent {
  const city = area(business);
  return {
    ...base,
    headline: city ? `Chartered accountants in ${city}: GST, TDS and income tax, on time` : "Chartered accountants: GST, TDS and income tax, on time",
    intro: "Check a GSTIN, see what falls due for your business, or send us a notice to read. A partner looks at anything that needs advice.",
    about: `${brand.name} is a firm of chartered accountants${city ? ` in ${city}` : ""}. We file GST, TDS and income tax returns, keep books and handle notices for businesses and individuals.`,
    highlights: ["Your own filing calendar, with reminders", "Notices read the day they arrive", "Bills sent from your phone", "A partner checks every return"],
    faqs: [
      { q: "How do I send you my documents?", a: "Clients get their own upload page, and can also send bills on WhatsApp." },
      { q: "Do you file the returns for me?", a: "Yes. We prepare each return, a partner checks it, and we file it on the portal. You get the acknowledgement on WhatsApp." },
      { q: "What if I get a notice?", a: "Send it to us. We read it the same day, tell you the reply date and what we need from you, and prepare the reply." },
    ],
    seo_description: `${brand.name}${city ? `, ${city}` : ""}: GST, TDS, income tax and notices, with your own filing calendar.`,
    services: CA_SERVICES.map((s) => ({ name: s.label, about: CA_SERVICE_ABOUT[s.value] ?? "", from_fee: null, unit: "" })),
  };
}

/** Event OS's starting content. */
export function eventsDefaults(_env: Env, base: SiteContent, brand: Brand, business: Business): SiteContent {
  const city = area(business);
  return {
    ...base,
    headline: city ? `Weddings and events in ${city}, planned from one line` : "Weddings and events, planned from one line",
    intro: "Tell us the occasion, the date and roughly how many guests. You'll see a starting plan, a budget split and whether the date is free.",
    about: `${brand.name} plans weddings, celebrations and corporate events${city ? ` in ${city}` : ""}, with one planner looking after each event from the first call to the last guest.`,
    highlights: ["A starting plan in a minute", "Dates checked against our own calendar", "Proposals you can accept online", "Guest RSVPs and passes on WhatsApp"],
    faqs: [
    { q: "How do payments work?", a: "A share when you book, a share before the event and the balance a few days before it. The proposal shows each amount and date." },
    { q: "Can you work with our own venue or vendors?", a: "Yes. We plan around what you've already booked and fill in the rest." },
    ],
    seo_description: `${brand.name}${city ? `, ${city}` : ""}: plan a wedding or event, check a date and get a proposal.`,
    themes: EVENTS_THEMES,
    cities: city ? [city] : [],
  };
}

/** The site's content, with defaults for anything the owner hasn't set. */
export async function siteOf(env: Env): Promise<SiteContent> {
  const [brand, business] = await Promise.all([brandOf(env), businessOf(env)]);
  const def = defaultSite(env, brand, business);
  const s = await getSetting<SiteContent>(env.DB, "site", def);
  return { ...s, socials: { ...def.socials, ...(s.socials ?? {}) } };
}

/** The content, or a 404 while the owner has the website switched off. */
export async function liveSite(env: Env): Promise<SiteContent> {
  const s = await siteOf(env);
  if (!s.enabled) throw new HttpError(404, "This website isn't switched on yet.");
  return s;
}

export const photoUrl = (id: string) => `/api/public/site/photos/${id}`;

// ---------- Checking what the owner saves (VALIDATE.site) ----------

const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function words(v: unknown, max: number, label: string, o: { required?: boolean; lines?: boolean } = {}): string {
  let s = typeof v === "string" ? v.replace(o.lines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, " ") : "";
  s = s.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (o.required && !s) throw bad(`${label} is needed.`);
  if (s.length > max) throw bad(`${label} is too long (${max} characters at most).`);
  return s;
}

function link(v: unknown, label: string): string {
  const s = words(v, 300, label);
  if (s && !/^https:\/\/[^\s]+$/.test(s)) throw bad(`${label} must be a full link starting with https://`);
  return s;
}

function list<T>(v: unknown, max: number, label: string, each: (x: unknown, i: number) => T): T[] {
  if (v === undefined || v === null || v === "") return [];
  if (!Array.isArray(v)) throw bad(`${label} must be a list.`);
  if (v.length > max) throw bad(`${label}: ${max} at most.`);
  return v.map(each);
}

const FILE_ID = /^f_[a-z0-9]{6,40}$/i;

/** Photos on the site must be pictures the owner uploaded for the brand, never a patient's or client's file. */
async function imageIds(env: Env, ids: string[], label: string): Promise<void> {
  if (!ids.length) return;
  const rows = await env.DB.prepare(`SELECT id, type, entity FROM files WHERE id IN (${ids.map(() => "?").join(",")})`)
    .bind(...ids)
    .all<{ id: string; type: string; entity: string | null }>();
  for (const id of ids) {
    const r = rows.results.find((x) => x.id === id);
    if (!r || !r.type.startsWith("image/") || r.entity !== "brand") throw bad(`${label}: one of the photos is missing or isn't one uploaded for the website. Upload it again.`, "photos");
  }
}

const CATEGORIES = Object.keys(CATEGORY_LABEL);
const EVENT_TYPE_VALUES = EVENT_TYPES.map((t) => t.value);

/** The "site" setting as the owner saves it: cleaned, or refused with a reason. */
export async function cleanSite(env: Env, v: Record<string, unknown>): Promise<SiteContent> {
  const cur = await siteOf(env);
  const pick = (k: keyof SiteContent): unknown => (k in v ? v[k] : cur[k]);
  const theme = pick("theme");
  if (theme !== "colour" && theme !== "mono") throw bad("Choose the colour look or the black-and-white one.", "theme");
  const host = words(pick("host"), 253, "The website address")
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "");
  if (host && !/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) throw bad("The website address should look like smileline.in.", "host");
  const socials = obj(pick("socials")) ?? {};
  const photos = list(pick("photos"), SITE_LIMITS.photos, "Photos", (x) => {
    if (typeof x !== "string" || !FILE_ID.test(x)) throw bad("One of the photos isn't valid. Upload it again.", "photos");
    return x;
  });
  await imageIds(env, [...new Set(photos)], "Photos");

  const out: SiteContent = {
    enabled: pick("enabled") === true,
    theme,
    host,
    headline: words(pick("headline"), 120, "The headline", { required: true }),
    intro: words(pick("intro"), 400, "The introduction", { lines: true }),
    about: words(pick("about"), 2000, "About", { lines: true }),
    highlights: list(pick("highlights"), SITE_LIMITS.highlights, "Highlights", (x) => words(x, 120, "A highlight", { required: true })),
    faqs: list(pick("faqs"), SITE_LIMITS.faqs, "Questions and answers", (x) => {
    const o = obj(x) ?? {};
    return { q: words(o.q, 200, "A question", { required: true }), a: words(o.a, 1200, "An answer", { required: true, lines: true }) };
    }),
    photos: [...new Set(photos)],
    socials: {
    instagram: link(socials.instagram ?? cur.socials.instagram, "The Instagram link"),
    facebook: link(socials.facebook ?? cur.socials.facebook, "The Facebook link"),
    youtube: link(socials.youtube ?? cur.socials.youtube, "The YouTube link"),
    maps: link(socials.maps ?? cur.socials.maps, "The map link"),
    },
    review_link: link(pick("review_link"), "The review link"),
    seo_description: words(pick("seo_description"), 200, "The search description"),
    aftercare: [],
    explain: [],
    services: [],
    portfolio: [],
    themes: [],
    cities: [],
  };
  await serverOf(env).web.clean?.(env, pick, out);
  return out;
}

/** Dental OS's own fields: aftercare notes and plain-words explanations, one per treatment category. */
export function dentalClean(_env: Env, pick: (k: keyof SiteContent) => unknown, out: SiteContent): void {
  {
    const seen = new Set<string>();
    const category = (x: unknown, label: string) => {
    const c = typeof x === "string" ? x : "";
    if (!CATEGORIES.includes(c)) throw bad(`${label}: choose a treatment category from the list.`);
    if (seen.has(`${label}:${c}`)) throw bad(`${label}: each category once.`);
    seen.add(`${label}:${c}`);
    return c;
  };
    out.aftercare = list(pick("aftercare"), SITE_LIMITS.aftercare, "Aftercare notes", (x) => {
      const o = obj(x) ?? {};
      return { category: category(o.category, "Aftercare notes"), text: words(o.text, 1500, "An aftercare note", { required: true, lines: true }) };
    });
    out.explain = list(pick("explain"), SITE_LIMITS.explain, "Plain-words explanations", (x) => {
      const o = obj(x) ?? {};
      return { category: category(o.category, "Plain-words explanations"), text: words(o.text, 1200, "An explanation", { required: true, lines: true }), hi: words(o.hi, 400, "A Hindi line") };
    });
  }
}

/** CA OS's own field: the services and the fees they start from. */
export function caClean(_env: Env, pick: (k: keyof SiteContent) => unknown, out: SiteContent): void {
  out.services = list(pick("services"), SITE_LIMITS.services, "Services", (x) => {
    const o = obj(x) ?? {};
    const fee = o.from_fee === null || o.from_fee === undefined || o.from_fee === "" ? null : Number(o.from_fee);
    if (fee !== null && !(Number.isInteger(fee) && fee >= 0 && fee <= 1e11)) throw bad("A service's starting fee must be whole paise.", "services");
    return { name: words(o.name, 80, "A service's name", { required: true }), about: words(o.about, 400, "A service's description"), from_fee: fee, unit: words(o.unit, 40, "A service's fee unit") };
  });
}

/** Event OS's own fields: past events (with photos uploaded for the site), idea themes and cities. */
export async function eventsClean(env: Env, pick: (k: keyof SiteContent) => unknown, out: SiteContent): Promise<void> {
  const portfolio = list(pick("portfolio"), SITE_LIMITS.portfolio, "Past events", (x) => {
    const o = obj(x) ?? {};
    const type = typeof o.type === "string" && EVENT_TYPE_VALUES.includes(o.type) ? o.type : "other";
    const month = typeof o.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(o.month) ? o.month : "";
    const guests = o.guests === null || o.guests === undefined || o.guests === "" ? null : Math.round(Number(o.guests));
    if (guests !== null && !(guests >= 1 && guests <= 100_000)) throw bad("A past event's guests must be a number from 1 to 100,000.", "portfolio");
    const photo = o.photo === null || o.photo === undefined || o.photo === "" ? null : String(o.photo);
    if (photo !== null && !FILE_ID.test(photo)) throw bad("A past event's photo isn't valid. Upload it again.", "portfolio");
    return { title: words(o.title, 100, "A past event's title", { required: true }), type, city: words(o.city, 60, "A past event's city"), month, guests, about: words(o.about, 600, "A past event's description", { lines: true }), photo };
  });
  await imageIds(env, [...new Set(portfolio.map((x) => x.photo).filter((x): x is string => !!x))], "Past events");
  out.portfolio = portfolio;
  out.themes = list(pick("themes"), SITE_LIMITS.themes, "Idea themes", (x) => {
    const o = obj(x) ?? {};
    const palette = list(o.palette, 6, "A theme's colours", (c) => {
      const s = typeof c === "string" ? c.toLowerCase() : "";
      if (!/^#[0-9a-f]{6}$/.test(s)) throw bad("Theme colours must look like #be185d.", "themes");
      return s;
    });
    if (palette.length < 2) throw bad("Give each theme two to six colours.", "themes");
    const lines = list(o.lines, 6, "A theme's lines", (l) => words(l, 160, "A theme's line", { required: true }));
    if (!lines.length) throw bad("Give each theme at least one line.", "themes");
    return { name: words(o.name, 60, "A theme's name", { required: true }), palette, lines };
  });
  out.cities = [...new Set(list(pick("cities"), SITE_LIMITS.cities, "Cities", (x) => words(x, 60, "A city", { required: true })))];
}

// ---------- Contact ----------

export function contactOf(business: Business, site: SiteContent | null, prefill = ""): Contact {
  const p = business.phone;
  return {
    phone: p,
    phone_label: phoneText(p),
    call: p ? `tel:${p}` : "",
    whatsapp: p ? waLink(p, prefill.slice(0, 300) || undefined) : "",
    email: business.email,
    address: business.address,
    maps: site?.socials.maps || (business.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}` : ""),
  };
}

export function contactActions(c: Contact, lang: "en" | "hi" = "en"): SiteAction[] {
  const out: SiteAction[] = [];
  if (c.call) out.push({ kind: "call", label: lang === "hi" ? "फ़ोन करें" : `Call ${c.phone_label}`, href: c.call });
  if (c.whatsapp) out.push({ kind: "whatsapp", label: lang === "hi" ? "WhatsApp पर लिखें" : "Message us on WhatsApp", href: c.whatsapp });
  return out;
}

// ---------- Dental OS ----------

const SPECIALTIES = ENTITIES.provider!.fields.find((f) => f.key === "specialty")!.options;
export const specialtyLabel = (v: string | undefined) => optionLabel(SPECIALTIES, v ?? "") || "Dentist";

const DAY_NAMES: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const WEEK: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
/** "Zirconia crown" → "zirconia crown"; "X-ray (IOPA)" and "OPG X-ray" stay as written. */
export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);
export const andList = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function priceItem(t: Rec<Treatment>): PriceItem {
  const tax = t.data.tax ?? 0;
  return {
    id: t.id,
    name: t.data.name,
    category: t.data.category,
    category_label: CATEGORY_LABEL[t.data.category] ?? "Other treatments",
    duration: t.data.duration,
    duration_label: duration(t.data.duration),
    price: t.data.price,
    price_label: money(t.data.price),
    tax,
    tax_label: tax ? `plus ${tax}% GST` : "No GST",
  };
}

/** The price list as patients see it: treatments with a price, by category. */
export function priceGroups(treatments: Rec<Treatment>[]) {
  const priced = treatments.filter((t) => t.data.price > 0);
  const order = [...CATEGORIES, ""];
  return [...new Set(priced.map((t) => t.data.category))]
    .sort((a, b) => (order.indexOf(a) < 0 ? 99 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 99 : order.indexOf(b)))
    .map((category) => ({ category, label: CATEGORY_LABEL[category] ?? "Other treatments", items: priced.filter((t) => t.data.category === category).sort((a, b) => a.data.price - b.data.price).map(priceItem) }));
}

export function slotOption(s: Slot, today: string, dentist: string, treatmentId: string): SlotOption {
  const date = s.start.slice(0, 10);
  const day = relativeDay(date, today);
  const time = formatTime(s.start);
  return { start: s.start, end: s.end, date, time: s.start.slice(11, 16), label: `${day} at ${time}`, day_label: day, time_label: time, provider_id: s.provider_id, dentist, treatment_id: treatmentId };
}

export function hoursDays(hours: Hours): HoursDay[] {
  return WEEK.map((d) => {
    const s = hours[d] ?? [];
    return { day: d, name: DAY_NAMES[d], sessions: s.map(([a, b]) => ({ from: a, to: b, label: `${formatTime(a)} to ${formatTime(b)}` })), closed: !s.length };
  });
}

/** Open now, or when it next opens. */
export function openState(hours: Hours, now: LocalNow): SiteDental["open"] {
  const t = minutesOf(now.time);
  const cur = (hours[weekdayKey(now.date)] ?? []).find(([a, b]) => minutesOf(a) <= t && t < minutesOf(b));
  if (cur) return { open_now: true, label: `Open now until ${formatTime(cur[1])}`, until: `${now.date}T${cur[1]}`, next: null };
  for (let i = 0; i < 8; i++) {
    const d = addDays(now.date, i);
    const s = (hours[weekdayKey(d)] ?? []).find(([a]) => i > 0 || minutesOf(a) > t);
    if (s) {
      const when = i === 0 ? `today at ${formatTime(s[0])}` : i === 1 ? `tomorrow at ${formatTime(s[0])}` : `${dayName(d)} at ${formatTime(s[0])}`;
      return { open_now: false, label: `Closed now. Opens ${when}`, until: null, next: `${d}T${s[0]}` };
    }
  }
  return { open_now: false, label: "Closed now", until: null, next: null };
}

/** The days a visiting dentist comes: "Tuesdays and Thursdays, 5 pm to 9 pm; Saturdays, 5 pm to 8 pm". */
export function visitingDays(hours: Hours | null | undefined): { days: string[]; label: string } {
  if (!hours) return { days: [], label: "" };
  const groups = new Map<string, Weekday[]>();
  for (const d of WEEK) {
    const s = hours[d] ?? [];
    if (!s.length) continue;
    const text = s.map(([a, b]) => `${formatTime(a)} to ${formatTime(b)}`).join(" and ");
    groups.set(text, [...(groups.get(text) ?? []), d]);
  }
  return { days: WEEK.filter((d) => (hours[d] ?? []).length), label: [...groups].map(([text, ds]) => `${andList(ds.map((d) => `${DAY_NAMES[d]}s`))}, ${text}`).join("; ") };
}

/** The treatment to book for a kind of first visit. */
export function visitTreatment(visit: "consultation" | "braces" | "check-up", treatments: Rec<Treatment>[], clinic: ClinicSettings): Rec<Treatment> | null {
  const ok = bookable(treatments, clinic);
  const fit = (w: string) => ok.find((t) => treatmentFits(w, t.data) && (w !== "braces" || /consult/i.test(t.data.name)));
  return (visit !== "consultation" ? fit(visit) : undefined) ?? fit("consultation") ?? ok[0] ?? treatments.find((t) => t.data.price > 0) ?? null;
}

export const dayLabel = (day: string) => `${dayName(day).slice(0, 3)} ${Number(day.slice(8, 10))}`;

export function dayCounts(over: { day: string; slots: Slot[] }[], hours: Hours): DayCount[] {
  return over.map(({ day, slots }) => ({ date: day, label: dayLabel(day), weekday: weekdayKey(day), free: new Set(slots.map((s) => s.start)).size, closed: !(hours[weekdayKey(day)] ?? []).length }));
}

/** A departures board: the next free times, at most two a dentist, spaced out. */
export function boardOf(slots: Slot[], name: (id: string) => string, treatmentId: string, today: string, n = 6): SlotOption[] {
  const per = new Map<string, Slot[]>();
  const picks: Slot[] = [];
  for (const s of slots) {
    const mine = per.get(s.provider_id) ?? [];
    const last = mine[mine.length - 1];
    if (mine.length >= 2 || (last && last.start.slice(0, 10) === s.start.slice(0, 10) && minutesOf(s.start.slice(11, 16)) - minutesOf(last.start.slice(11, 16)) < 45)) continue;
    mine.push(s);
    per.set(s.provider_id, mine);
    picks.push(s);
    if (picks.length >= n) break;
  }
  return picks.sort((a, b) => a.start.localeCompare(b.start)).map((s) => slotOption(s, today, name(s.provider_id), treatmentId));
}

/** Dentists who take general bookings: visiting consultants are booked only for their own specialty. */
export const inHouse = (res: DentalRes) => res.providers.filter((p) => p.data.kind !== "visiting");

/** The first visit to book with a dentist of a specialty. */
export const visitFor = (specialty: string | undefined): "consultation" | "braces" => (specialty === "orthodontist" ? "braces" : "consultation");

export async function dentalLive(env: Env): Promise<SiteDental> {
  const [res, clinic] = await Promise.all([resources(env), clinicSettings(env)]);
  const now = nowOf(env);
  const visit = visitTreatment("consultation", res.treatments, clinic);
  const length = visit?.data.duration ?? 30;
  const over = await slotsOver(env, { from: now.date, days: 21, duration: length, each: true, only: inHouse(res).map((p) => p.id), limit: 200 });
  const all = over.flatMap((d) => d.slots);
  const name = (id: string) => res.providers.find((p) => p.id === id)?.data.name ?? "";
  const tid = visit?.id ?? "";
  const dentists = [];
  for (const p of res.providers) {
    const visiting = p.data.kind === "visiting";
    const vd = visiting ? visitingDays(p.data.hours) : { days: [], label: "" };
    let next = null;
    if (visiting) {
      const own = visitTreatment(visitFor(p.data.specialty), res.treatments, clinic);
      const first = own ? (await slotsOver(env, { from: now.date, days: 21, duration: own.data.duration, provider_id: p.id, limit: 5 })).flatMap((d) => d.slots)[0] : undefined;
      next = first && own ? slotOption(first, now.date, p.data.name, own.id) : null;
    } else {
      const first = all.find((s) => s.provider_id === p.id);
      next = first ? slotOption(first, now.date, p.data.name, tid) : null;
    }
    dentists.push({ id: p.id, name: p.data.name, specialty: p.data.specialty ?? "", specialty_label: specialtyLabel(p.data.specialty), kind: visiting ? ("visiting" as const) : ("in_house" as const), days: vd.days, days_label: vd.label, next });
  }
  return {
    prices: priceGroups(res.treatments),
    dentists,
    hours: hoursDays(clinic.hours),
    hours_text: hoursText(clinic.hours),
    open: openState(clinic.hours, now),
    board: boardOf(all, name, tid, now.date),
    days: dayCounts(over.slice(0, 14), clinic.hours),
    visit: visit ? { treatment_id: visit.id, name: visit.data.name, duration: length } : null,
  };
}

export type DentalRes = Awaited<ReturnType<typeof resources>>;
export const providerOf = (res: DentalRes, id: string): Rec<Provider> | undefined => res.providers.find((p) => p.id === id);

// ---------- Dental OS: estimates ----------

const VISITS: [RegExp, number][] = [
  [/root canal/i, 2],
  [/crown|bridge/i, 2],
  [/implant/i, 2],
  [/denture/i, 4],
  [/deep cleaning|root planing/i, 2],
  [/wisdom/i, 2],
];
const SAME_VISIT = (t: Rec<Treatment>) => ["imaging", "consultation"].includes(t.data.category);
const TOOTH_WORK = (t: Rec<Treatment>) => ["restorative", "endodontics", "prosthodontics", "implants", "surgery"].includes(t.data.category);
/** Options for the same work that a patient chooses between (materials, kinds); visits around the work aren't options. */
const FAMILIES = [/crown/i, /denture/i, /filling/i, /veneer/i, /aligner|brace/i];
const familyOf = (name: string) => (/consult|adjust|review|x-ray|opg|iopa/i.test(name) ? undefined : FAMILIES.find((f) => f.test(name)));

export function estimateCard(treatments: Rec<Treatment>[], q: { ids: string[]; text: string; tooth: string }): EstimateCard {
  const priced = treatments.filter((t) => t.data.price > 0);
  // Chosen treatments are priced as chosen; ones named in words start from their cheapest option.
  const chosen: { t: Rec<Treatment>; explicit: boolean }[] = [];
  const add = (t: Rec<Treatment> | undefined, explicit: boolean) => {
    const fam = t ? familyOf(t.data.name) : undefined;
    if (t && !chosen.some((c) => c.t.id === t.id || (fam && familyOf(c.t.data.name) === fam))) chosen.push({ t, explicit });
  };
  for (const id of q.ids) add(priced.find((t) => t.id === id), true);
  for (const w of treatmentWordsIn(q.text)) {
    const fits = priced.filter((t) => treatmentFits(w, t.data));
    add(fits.sort((a, b) => a.data.price - b.data.price)[0], false);
  }
  const toothNo = q.tooth || teethIn(q.text)[0] || "";
  const tooth = toothNo ? toothInfo(toothNo) : null;
  if (toothNo && !tooth) throw bad("That isn't a tooth number. Use the two-digit numbers dentists use, like 36.", "tooth");
  if (!chosen.length && !tooth) throw bad("Choose a treatment, or say which one you'd like priced.", "treatment_ids");

  const lines: (EstimateLine & { explicit: boolean })[] = chosen.map(({ t, explicit }) => {
    const family = familyOf(t.data.name);
    const options = family ? priced.filter((x) => familyOf(x.data.name) === family).sort((a, b) => a.data.price - b.data.price) : [t];
    const main = explicit ? t : (options[0] ?? t);
    const tax = main.data.tax ?? 0;
    const taxAmount = Math.round((main.data.price * tax) / 100);
    return {
      treatment_id: main.id,
      name: main.data.name,
      tooth: tooth && TOOTH_WORK(main) ? tooth.number : "",
      price: main.data.price,
      price_label: money(main.data.price),
      tax,
      tax_amount: taxAmount,
      tax_label: tax ? `${money(taxAmount)} GST (${tax}%)` : "No GST",
      visits: SAME_VISIT(main) ? 0 : (VISITS.find(([re]) => re.test(main.data.name))?.[1] ?? 1),
      alternatives: options.filter((x) => x.id !== main.id).map((x) => ({ treatment_id: x.id, name: x.data.name, price: x.data.price, price_label: money(x.data.price) })),
      explicit,
    };
  });
  const withTax = (price: number, tax: number) => price + Math.round((price * tax) / 100);
  const subtotal = lines.reduce((s, l) => s + l.price, 0);
  const tax = lines.reduce((s, l) => s + l.tax_amount, 0);
  const high = lines.reduce((s, l) => {
    if (l.explicit) return s + withTax(l.price, l.tax);
    const dear = [l, ...l.alternatives.map((a) => ({ ...a, tax: priced.find((t) => t.id === a.treatment_id)?.data.tax ?? 0 }))].sort((a, b) => b.price - a.price)[0]!;
    return s + withTax(dear.price, dear.tax);
  }, 0);
  const total = subtotal + tax;
  const visits = Math.max(lines.length ? 1 : 0, lines.reduce((s, l) => s + l.visits, 0));
  const usual = tooth
    ? usualFor(tooth)
        .map((w) => priced.filter((t) => treatmentFits(w, t.data)).sort((a, b) => a.data.price - b.data.price)[0])
        .filter((t): t is Rec<Treatment> => !!t)
        .map((t) => ({ treatment_id: t.id, name: t.data.name, price_label: money(t.data.price) }))
    : [];
  const notes = ["The dentist confirms the plan and the cost after looking. Nothing is done without your say."];
  if (high > total) notes.push("The range covers the options for the same work, such as the material of a crown. The dentist explains which suits the tooth.");
  if (tax) notes.push("GST is added only where the clinic charges it, such as whitening. Most dental treatment has no GST.");
  return {
    type: "estimate",
    title: lines.length ? `Estimate for ${andList(lines.map((l) => lowerFirst(l.name)))}` : `Usual treatments for the ${lowerFirst(tooth!.name)}`,
    lines: lines.map(({ explicit: _explicit, ...l }) => l),
    subtotal: { amount: subtotal, label: money(subtotal) },
    tax: { amount: tax, label: money(tax) },
    total: { amount: total, label: money(total) },
    range: high > total ? { low: total, high, label: `${money(total)} to ${money(high)}` } : null,
    visits,
    visits_label: visits ? `About ${visits} ${visits === 1 ? "visit" : "visits"}` : "",
    tooth: tooth ? { ...tooth, usual } : null,
    notes,
    actions: [],
  };
}

// ---------- CA OS ----------

export const serviceItems = (site: SiteContent) => site.services.map((s) => ({ ...s, from_label: s.from_fee ? `From ${money(s.from_fee)}${s.unit ? ` ${s.unit}` : ""}` : "Quoted after a short call" }));

export async function caTeam(env: Env): Promise<{ name: string; role: string }[]> {
  const roles = product(env).roles;
  const rows = await env.DB.prepare("SELECT name, role FROM users WHERE status = 'active' AND role IN ('partner', 'manager') ORDER BY role = 'manager', created_at").all<{ name: string; role: string }>();
  return rows.results.map((r) => ({ name: r.name, role: roles.find((x) => x.id === r.role)?.label ?? r.role }));
}

export function dueDate(d: { form: string; period: string; due: string; service: string }, today: string, who: string, status_label?: string): DueDate {
  const n = daysBetween(today, d.due);
  return {
    form: d.form,
    period: d.period,
    due: d.due,
    due_label: formatDate(d.due, { weekday: true }),
    service: d.service,
    service_label: optionLabel(CA_SERVICES, d.service),
    days_left: n,
    days_label: n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 0 ? `${-n} ${n === -1 ? "day" : "days"} ago` : `In ${n} days`,
    who,
    ...(status_label ? { status_label } : {}),
  };
}

const months = (from: string, to: string) => {
  const out: string[] = [];
  for (let ym = from.slice(0, 7); ym <= to.slice(0, 7); ym = addMonths(`${ym}-01`, 1).slice(0, 7)) out.push(ym);
  return out;
};

/** The standard due dates between two days, for anyone: no client data, just the rules. */
export async function genericDates(env: Env, o: { from: string; to: string; form?: RegExp | null }): Promise<DueDate[]> {
  const business = await businessOf(env);
  const state = stateOfGstin(business.gstin);
  const gstin = (filing: string) => [{ gstin: `${state ?? "00"}AAAAA0000A1Z0`, filing }];
  const profiles: { who: string; c: ClientLike }[] = [
    { who: "Monthly GST filers", c: { id: "site", name: "", services: ["gst"], gstins: gstin("monthly") } },
    { who: state ? `Quarterly (QRMP) GST filers in ${stateName(state)}` : "Quarterly (QRMP) GST filers", c: { id: "site", name: "", services: ["gst"], gstins: gstin("qrmp") } },
    { who: "Anyone who deducts TDS", c: { id: "site", name: "", services: ["tds"] } },
    { who: "Anyone paying advance tax", c: { id: "site", name: "", services: ["advance_tax"] } },
    { who: "Individuals and businesses without a tax audit", c: { id: "site", name: "", kind: "individual", services: ["itr"] } },
    { who: "Companies and tax audit cases", c: { id: "site", name: "", kind: "company", audit: true, services: ["itr", "tax_audit"] } },
    { who: "Companies", c: { id: "site", name: "", kind: "company", services: ["roc"] } },
    { who: "LLPs", c: { id: "site", name: "", kind: "llp", services: ["roc"] } },
    { who: "GST filers with a turnover over ₹2 crore", c: { id: "site", name: "", services: ["gstr9"], gstins: gstin("monthly") } },
  ];
  const seen = new Set<string>();
  const out: DueDate[] = [];
  for (const ym of months(o.from, o.to))
    for (const { who, c } of profiles)
      for (const d of dueInMonth(c, ym)) {
        if (d.due < o.from || d.due > o.to || (o.form && !o.form.test(d.form))) continue;
        // The QRMP GSTR-3B date depends on the state, so it's left out when the firm's isn't known.
        if (!state && /GSTR-3B \(quarterly\)/.test(d.form)) continue;
        const key = `${d.form}|${d.period}|${d.due}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(dueDate(d, o.from, who));
      }
  return out.sort((a, b) => a.due.localeCompare(b.due) || a.form.localeCompare(b.form));
}

// ---------- Event OS ----------

interface Pkg {
  name: string;
  section: string;
  unit: string;
  price: number;
}

const SECTIONS = ENTITIES.package!.fields.find((f) => f.key === "section")!.options ?? [];

/** The price list as customers see it: prices, never costs or the team's notes. */
export async function packagesOf(env: Env): Promise<Pkg[]> {
  const rows = await listAll<Pkg & { cost: number; notes: string }>(env.DB, "package", { sort: "title" });
  return rows.map((r) => ({ name: r.data.name, section: r.data.section, unit: r.data.unit, price: r.data.price }));
}

export function packageGroups(items: Pkg[], section?: string): PackagesCard["groups"] {
  return SECTIONS.map((s) => ({ section: s.value, label: s.label, items: items.filter((p) => p.section === s.value && (!section || p.section === section)).map((p) => ({ name: p.name, unit: p.unit, price: p.price, price_label: `${money(p.price)}${p.unit && p.unit !== "lot" ? ` a ${p.unit}` : ""}` })) })).filter((g) => g.items.length);
}

export const eventTypeLabel = (t: string | null | undefined) => optionLabel(EVENT_TYPES, t ?? "") || "Event";

export function portfolioItems(site: SiteContent): PortfolioCard["items"] {
  return site.portfolio.map((p) => ({ ...p, type_label: eventTypeLabel(p.type), month_label: p.month ? formatMonth(p.month) : "", photo_url: p.photo ? photoUrl(p.photo) : null }));
}

/** Days with an event on, between two dates: dates only. */
export async function bookedDates(env: Env, from: string, to: string): Promise<string[]> {
  const rows = await env.DB.prepare(
    "SELECT day, json_extract(data, '$.end') AS end FROM records WHERE entity = 'event' AND deleted_at IS NULL AND (status IS NULL OR status != 'cancelled') AND day <= ? AND COALESCE(NULLIF(json_extract(data, '$.end'), ''), day) >= ?",
  )
    .bind(to, from)
    .all<{ day: string; end: string | null }>();
  const out = new Set<string>();
  for (const r of rows.results) {
    const end = r.end && r.end >= r.day ? r.end : r.day;
    for (let d = r.day; d <= end && daysBetween(r.day, d) < 31; d = addDays(d, 1)) if (d >= from && d <= to) out.add(d);
  }
  return [...out].sort();
}

export const citiesOf = (site: SiteContent, business: Business) => (site.cities.length ? site.cities : [...new Set([business.city, ...site.portfolio.map((p) => p.city)].filter(Boolean))]);

export const eventsSettings = (env: Env) => getSetting<EventsSettings>(env.DB, "events", DEFAULT_EVENTS);

const DECOR_FACTOR: Record<Decor, number> = { simple: 0.5, classic: 1, premium: 1.8 };
const round1000 = (paise: number) => Math.round(paise / 100_000) * 100_000;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)]! : 0;
};

export interface BudgetAsk {
  guests: number;
  per_plate?: number | null;
  decor?: Decor;
  /** Function names; meals and evenings come from the usual functions of each event type. */
  functions: string[];
  type?: string | null;
}

/** Each function as the budget treats it (what's served, whether it's an evening). */
export function functionsFor(type: string | null | undefined, names: string[]) {
  const known = Object.values(EVENT_FUNCTIONS).flat();
  if (names.length)
    return names.slice(0, 10).map((n) => known.find((k) => k.name.toLowerCase() === n.toLowerCase()) ?? { name: n, about: "", meal: /haldi|brunch|lunch/i.test(n) ? ("lunch" as const) : /mehendi|mehndi|tea|welcome/i.test(n) ? ("tea" as const) : ("dinner" as const), evening: !/haldi|brunch|lunch|morning/i.test(n) });
  return EVENT_FUNCTIONS[type ?? ""] ?? EVENT_FUNCTIONS.other!;
}

/** A budget range by category, worked out from the price list (or typical rates where it has none). */
export function budgetFor(items: Pkg[], q: BudgetAsk): { lines: BudgetLine[]; low: number; high: number } {
  const guests = Math.max(1, Math.round(q.guests));
  const fns = functionsFor(q.type, q.functions);
  const decor = q.decor ?? "classic";
  const find = (section: string, re?: RegExp) => items.filter((p) => p.section === section && (!re || re.test(`${p.name} ${p.unit}`.toLowerCase())));
  const lines: BudgetLine[] = [];
  const line = (category: string, label: string, low: number, high: number, basis: string) => {
    if (high <= 0) return;
    const lo = round1000(low);
    const hi = Math.max(lo, round1000(high));
    lines.push({ category, label, low: lo, high: hi, low_label: money(lo), high_label: money(hi), basis });
  };
  const typical = " (a typical rate)";

  // Catering: plates per meal for every guest.
  const plateItem = find("catering", /plate|dinner/).sort((a, b) => b.price - a.price)[0];
  const teaItem = find("catering", /tea|snack|person/).sort((a, b) => a.price - b.price)[0];
  const plate = q.per_plate && q.per_plate > 0 ? q.per_plate : (plateItem?.price ?? 150_000);
  const tea = teaItem?.price ?? Math.round(plate * 0.4);
  const lunch = Math.round(plate * 0.8);
  const dinners = fns.filter((f) => f.meal === "dinner").length;
  const lunches = fns.filter((f) => f.meal === "lunch").length;
  const teas = fns.filter((f) => f.meal === "tea").length;
  const food = guests * (dinners * plate + lunches * lunch + teas * tea);
  const lighter = lunches + teas;
  line("catering", "Catering", food * 0.9, food * 1.15, `${money(plate)} a plate × ${guests} guests × ${dinners} ${dinners === 1 ? "meal" : "meals"}${lighter ? `, plus ${lighter} lighter ${lighter === 1 ? "meal" : "meals"}` : ""}${q.per_plate || plateItem ? "" : typical}`);

  // Venue: two functions a day.
  const days = Math.max(1, Math.ceil(fns.length / 2));
  const venueItem = guests > 200 ? (find("venue", /lawn|day/)[0] ?? find("venue")[0]) : (find("venue", /banquet|hall|evening/)[0] ?? find("venue")[0]);
  const venue = venueItem?.price ?? 300_000_00;
  line("venue", "Venue", venue * days * 0.9, venue * days * 1.2, `${venueItem ? venueItem.name : "A venue"} × ${days} ${days === 1 ? "day" : "days"}${venueItem ? "" : typical}`);

  // Decor: per function, by how much decor.
  const decorBase = median(find("decor").map((p) => p.price)) || 150_000_00;
  const each = decorBase * DECOR_FACTOR[decor];
  line("decor", "Decor", each * fns.length * 0.85, each * fns.length * 1.2, `${decor[0]!.toUpperCase()}${decor.slice(1)} decor for ${fns.length} ${fns.length === 1 ? "function" : "functions"}, about ${money(round1000(each))} each${find("decor").length ? "" : typical}`);

  // Photography: per day; drone coverage at the top end.
  const photoItem = find("photography", /day/).filter((p) => !/drone/i.test(p.name))[0] ?? find("photography")[0];
  const drone = find("photography", /drone/)[0]?.price ?? 0;
  const photo = photoItem?.price ?? 120_000_00;
  line("photography", "Photography and film", photo * days, (photo + drone) * days, `${photoItem ? photoItem.name : "Photo and film"} × ${days} ${days === 1 ? "day" : "days"}${drone ? ", drone at the top end" : ""}${photoItem ? "" : typical}`);

  // Entertainment: a DJ for each evening; a show and stage lighting at the top end.
  const evenings = fns.filter((f) => f.evening).length;
  const dj = find("entertainment", /dj|night/)[0]?.price ?? 50_000_00;
  const extras = (find("entertainment", /troupe|show|artist/)[0]?.price ?? 0) + (find("entertainment", /light|truss/)[0]?.price ?? 0);
  if (evenings) line("entertainment", "Music and entertainment", dj * evenings, dj * evenings + extras, `A DJ for ${evenings} ${evenings === 1 ? "evening" : "evenings"}${extras ? ", with a show and stage lighting at the top end" : ""}`);

  // Hospitality: welcome kits when guests travel in.
  const kit = find("logistics", /guest|kit|hospitality/)[0]?.price ?? 0;
  if (kit) line("logistics", "Hospitality and transport", kit * guests * 0.3, kit * guests * 0.6 + (find("logistics", /transport|vehicle|tempo/)[0]?.price ?? 0) * Math.ceil(guests / 40) * days, "Welcome desk and kits for guests who travel in, and guest transport at the top end");

  // Planning and coordination.
  const fees = find("planning_fee");
  const corporate = ["corporate", "conference"].includes(q.type ?? "");
  const fee = (corporate ? fees.find((f) => /corporate|conference/i.test(f.name)) : fees.find((f) => /wedding/i.test(f.name))) ?? fees[0];
  line("planning_fee", "Planning and coordination", fee?.price ?? 150_000_00, fee?.price ?? 150_000_00, fee ? fee.name : `Planning and coordination${typical}`);

  return { lines, low: lines.reduce((s, l) => s + l.low, 0), high: lines.reduce((s, l) => s + l.high, 0) };
}

export function budgetCard(items: Pkg[], q: BudgetAsk): BudgetCard {
  const b = budgetFor(items, q);
  const fns = functionsFor(q.type, q.functions);
  return {
    type: "budget",
    guests: Math.round(q.guests),
    decor: q.decor ?? "classic",
    functions: fns.map((f) => f.name),
    lines: b.lines,
    low: b.low,
    high: b.high,
    range_label: `${moneyShort(b.low)} to ${moneyShort(b.high)}`,
    per_guest_label: `About ${money(round1000((b.low + b.high) / 2 / Math.max(1, q.guests)))} a guest`,
    note: "Worked out from our price list. A planner confirms the real figures in a proposal, before you pay anything.",
    actions: [],
  };
}

export function ideasCard(site: SiteContent, query: string): IdeasCard | null {
  if (!site.themes.length) return null;
  const hit = matchTheme(query, site.themes);
  const t = hit ?? site.themes[0]!;
  return { type: "ideas", name: t.name, palette: t.palette, lines: t.lines, others: site.themes.filter((x) => x !== t).map((x) => x.name).slice(0, 5), fallback: !hit, actions: [] };
}

export type { Pkg };
