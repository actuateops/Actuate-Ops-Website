// Kanak Jewellery Studio, Banjara Hills, Hyderabad: a made-up studio with
// today's rates and a month of history, about sixty pieces in the
// catalogue, custom orders at every stage (Sneha Reddy's bridal set waiting
// for her to approve its CAD design), repairs, craftsmen with metal out,
// old gold exchanges, three savings plans, about eighty customers, bills
// (one above ₹2 lakh, with her PAN), this week's consultations and sample
// WhatsApp chats run through the real pipeline. Every date is relative to
// today.

import type { Rec } from "../../../shared/schema.ts";
import { addDays, addMinutes, addMonths, weekdayOf } from "../../../shared/dates.ts";
import { gstinCheckChar } from "../../../shared/gst.ts";
import { invoiceTotals, type InvoiceRow } from "../../../shared/invoice.ts";
import { priceIt, purityOf, stonesWeight, type Breakdown, type PurityKey, type Rates } from "../../../shared/products/jewellery/pricing.ts";
import { setCounter, setSetting, updateRec } from "../../db.ts";
import { nowOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { uid } from "../../http.ts";
import { saveFile } from "../../files.ts";
import { handleInbound } from "../../assistant.ts";
import { Batch, Numberer, rng, seedUsers, stamp } from "../../seed/kit.ts";
import { day, DEFAULT_JEWELLERY, makingOf, type Cust, type JewellerySettings, type Piece } from "./core.ts";
import { rowsFor, saleData, schedule } from "./money.ts";
import { jhumkaView, necklacePhoto, necklaceView } from "./art.ts";

const P = (rupees: number) => Math.round(rupees * 100);
const G = (grams: number) => Math.round(grams * 1000);
const U = { owner: "u_demo_owner", sales: "u_demo_sales", craftsman: "u_demo_craftsman", accounts: "u_demo_accounts" };

/** The studio's rates a number of days from today (0 or less): a gentle rise over the month, ending on today's board. */
export function rateAt(n: number): Rates {
  const k = Math.max(0, -n);
  const wobble = k === 0 ? 0 : Math.round(Math.sin(k * 1.7) * 35 + Math.cos(k * 0.9) * 20);
  const r10 = (x: number) => Math.round(x / 10) * 10;
  const k24 = r10(12850 - k * 9 + wobble);
  return {
    k24: k24 * 100,
    k22: r10((k24 * 11780) / 12850) * 100,
    k18: r10((k24 * 9640) / 12850) * 100,
    k14: r10((k24 * 7520) / 12850) * 100,
    silver: Math.round(165 - k * 0.12 + (k ? Math.sin(k) * 2 : 0)) * 100,
    platinum: r10(4150 - k * 2 + (k ? Math.cos(k * 1.3) * 25 : 0)) * 100,
  };
}

const SETTINGS: JewellerySettings = {
  ...DEFAULT_JEWELLERY,
  hours: { mon: [], tue: [["11:00", "20:30"]], wed: [["11:00", "20:30"]], thu: [["11:00", "20:30"]], fri: [["11:00", "20:30"]], sat: [["11:00", "20:30"]], sun: [["11:00", "20:30"]] },
  consult: { hours: { mon: [], tue: [["11:30", "19:30"]], wed: [["11:30", "19:30"]], thu: [["11:30", "19:30"]], fri: [["11:30", "19:30"]], sat: [["11:30", "19:30"]], sun: [["11:30", "19:30"]] }, minutes: 45, host: "Nandini Reddy", video: true },
  team: [
    { name: "Nandini Reddy", title: "Owner and designer", about: "Your design" },
    { name: "Sameera Khan", title: "Sales and orders", about: "Your order and payments" },
    { name: "Arvind Chary", title: "Master craftsman", about: "Casting and setting" },
  ],
};

// ---------- People ----------

interface Named {
  key: string;
  name: string;
  pan?: string;
  ring?: string;
  likes?: string;
  birthday?: number | string;
  anniversary?: number | string;
  greetings?: boolean;
  email?: boolean;
  source?: string;
  language?: string;
}

const NAMED: Named[] = [
  { key: "sneha", name: "Sneha Reddy", pan: "AKSPR4821K", ring: "12", likes: "Polki and an antique finish; loves emeralds. Wedding on her order's due date.", birthday: "1997-03-14", greetings: true, email: true, source: "referral" },
  { key: "kavya", name: "Kavya Rao", pan: "BQZPR7733L", ring: "13", likes: "Diamonds, white and rose gold, nothing too heavy.", anniversary: 9, greetings: true, email: true, source: "instagram" },
  { key: "lakshmi", name: "Lakshmi Prasanna", likes: "Plain gold and temple designs.", birthday: 40, greetings: true, source: "walk_in", language: "te" },
  { key: "haritha", name: "Haritha Goud", pan: "CTRPG5521H", likes: "Temple work, rubies.", source: "instagram" },
  { key: "divya", name: "Divya Sharma", ring: "14", likes: "Minimal, everyday pieces.", source: "walk_in" },
  { key: "arjun", name: "Arjun Varma", pan: "DLMPV6612Q", ring: "19", source: "website" },
  { key: "pooja", name: "Pooja Agarwal", birthday: 18, greetings: true, source: "referral" },
  { key: "ayesha", name: "Ayesha Khan", birthday: 2, greetings: true, likes: "Polki, pearls, chandbalis.", source: "instagram" },
  { key: "rohit", name: "Rohit Naidu", source: "walk_in" },
  { key: "swathi", name: "Swathi Chowdary", pan: "EFGPC1188D", anniversary: 51, greetings: true, source: "referral" },
  { key: "meghana", name: "Meghana Reddy", pan: "GHKPR2290B", likes: "Emeralds, a long chain.", source: "website" },
  { key: "sravani", name: "Sravani Raju", birthday: 0, greetings: true, source: "walk_in" },
  { key: "padma", name: "Padma Rao", pan: "FHJPR9045M", ring: "15", likes: "Diamonds; buys for her daughters too.", anniversary: 66, greetings: true, email: true, source: "referral" },
  { key: "ramya", name: "Ramya Iyer", source: "walk_in" },
  { key: "kiran", name: "Kiran Kumar", source: "walk_in" },
  { key: "zainab", name: "Zainab Hussain", source: "walk_in", language: "hi" },
  { key: "mounika", name: "Mounika Yadav", source: "walk_in" },
  { key: "bhavana", name: "Bhavana Naidu", pan: "JKLPN4478E", source: "referral" },
  { key: "rahul", name: "Rahul Menon", source: "walk_in" },
  { key: "nikhat", name: "Nikhat Siddiqui", source: "walk_in", language: "hi" },
  { key: "ananya", name: "Ananya Iyer", source: "website" },
  { key: "keerthi", name: "Keerthi Reddy", source: "whatsapp" },
  { key: "fatima", name: "Fatima Ali", source: "whatsapp" },
  { key: "vamsi", name: "Vamsi Krishna", source: "phone" },
  { key: "spandana", name: "Spandana Rao", source: "instagram" },
  { key: "harsha", name: "Harsha Vardhan", source: "phone" },
  { key: "saikiran", name: "Sai Kiran Goud", source: "walk_in" },
  { key: "deepika", name: "Deepika Jain", source: "walk_in" },
  { key: "mahesh", name: "Mahesh Kondapalli", source: "walk_in" },
  { key: "sushma", name: "Sushma Varma", source: "walk_in" },
  { key: "imran", name: "Imran Qureshi", source: "walk_in" },
  { key: "vikram", name: "Vikram Reddy", ring: "16", source: "walk_in" },
  { key: "anjali", name: "Anjali Bhat", source: "referral" },
  // His bill is above ₹2 lakh, so the studio has his PAN on file.
  { key: "srinivas", name: "Srinivas Rao", pan: "KLMPR3367F", source: "walk_in" },
  { key: "meera", name: "Meera Sinha", source: "walk_in" },
  { key: "nisha", name: "Nisha Menon", source: "instagram" },
];

const FIRST_F = ["Lavanya", "Sahithi", "Bhavya", "Mounika", "Swapna", "Anusha", "Tejaswini", "Pranavi", "Rukhsar", "Sana", "Hina", "Shirin", "Radhika", "Vasavi", "Sirisha", "Madhavi", "Aishwarya", "Niharika", "Gayathri", "Kalyani", "Shreya", "Ishita"];
const FIRST_M = ["Karthik", "Srikanth", "Venkatesh", "Praveen", "Naveen", "Ravi Teja", "Farhan", "Sameer", "Pranav", "Aditya", "Sandeep", "Harish", "Anil", "Raghav", "Zaid", "Siddharth"];
const LAST = ["Reddy", "Rao", "Naidu", "Chowdary", "Goud", "Sharma", "Varma", "Raju", "Kumar", "Yadav", "Khan", "Hussain", "Ali", "Siddiqui", "Agarwal", "Jain", "Iyer", "Menon", "Shetty", "Patel", "Sinha", "Bhat", "Kapoor", "Mehta"];

// ---------- The catalogue ----------

type StoneSpec = [type: string, count: number, carat: number | null, weightMg: number | null, rupees: number];
type MakingSpec = number | "default" | ["flat" | "per_gram", number];
interface PieceSpec {
  name: string;
  category: string;
  style: "plain" | "studio" | "polki";
  purity: PurityKey;
  net: number;
  stones?: StoneSpec[];
  making: MakingSpec;
  occasions: string[];
  featured?: boolean;
  location?: string;
  note?: string;
  about?: string;
}

const PIECES: PieceSpec[] = [
  // Pendants (the first three are the website's highlights)
  { name: "Solitaire drop", category: "pendant", style: "studio", purity: "k18", net: 1.8, stones: [["diamond", 1, 0.25, null, 14750]], making: 15, occasions: ["gift", "daily"], featured: true, about: "A single round diamond in a four-claw drop, on a fine 18K bale." },
  { name: "Diamond bar", category: "pendant", style: "studio", purity: "k18", net: 2.0, stones: [["diamond", 5, 0.2, null, 12440]], making: 12, occasions: ["daily", "gift"], featured: true, about: "Five diamonds in a slim horizontal bar." },
  { name: "Petal cluster", category: "pendant", style: "studio", purity: "k18", net: 2.6, stones: [["diamond", 7, 0.35, null, 15990]], making: 15, occasions: ["gift", "engagement"], featured: true, about: "Seven diamonds set as a flower, with a hidden bale." },
  { name: "Mini halo", category: "pendant", style: "studio", purity: "k18", net: 2.8, stones: [["diamond", 9, 0.27, null, 14000]], making: 15, occasions: ["gift"] },
  { name: "Lakshmi coin pendant", category: "pendant", style: "plain", purity: "k22", net: 4.6, making: 11, occasions: ["festive"] },
  { name: "Evil eye pendant", category: "pendant", style: "studio", purity: "k18", net: 1.6, stones: [["sapphire", 1, 0.3, null, 1500]], making: 15, occasions: ["gift", "kids"] },
  { name: "Ruby heart pendant", category: "pendant", style: "studio", purity: "k18", net: 3.4, stones: [["ruby", 1, 0.6, null, 6000], ["diamond", 12, 0.24, null, 9000]], making: 15, occasions: ["gift"] },
  // Necklaces
  { name: "Polki choker with emerald drops", category: "necklace", style: "polki", purity: "k22", net: 44.2, stones: [["polki", 32, null, 3200, 96000], ["emerald", 6, 4.2, null, 18000]], making: 20, occasions: ["bridal"], featured: true, location: "locker", about: "Uncut diamonds set in 22K with a row of emerald drops." },
  { name: "Temple Lakshmi haram", category: "necklace", style: "polki", purity: "k22", net: 60.1, stones: [["ruby", 24, 4.8, null, 14000]], making: 20, occasions: ["bridal", "festive"] },
  { name: "Guttapusalu necklace", category: "necklace", style: "polki", purity: "k22", net: 52.4, stones: [["pearl", 120, null, 1800, 9000], ["ruby", 18, 3.6, null, 6500]], making: 21, occasions: ["bridal"] },
  { name: "Kasu mala", category: "necklace", style: "plain", purity: "k22", net: 38.4, making: 11, occasions: ["festive", "bridal"] },
  { name: "Diamond line necklace", category: "necklace", style: "studio", purity: "k18", net: 18.6, stones: [["diamond", 45, 2.25, null, 135000]], making: 15, occasions: ["engagement", "gift"], location: "approval" },
  { name: "Layered rani haar", category: "necklace", style: "studio", purity: "k22", net: 70.0, stones: [["ruby", 30, 6.0, null, 12000]], making: 16, occasions: ["bridal"], location: "locker" },
  { name: "Antique mango mala", category: "necklace", style: "polki", purity: "k22", net: 44.0, stones: [["ruby", 20, 4.0, null, 9000], ["emerald", 10, 2.0, null, 7000]], making: 19, occasions: ["festive"], location: "craftsman", note: "With Lakshmi Polishing Works for a polish" },
  { name: "Pearl and gold short necklace", category: "necklace", style: "studio", purity: "k22", net: 21.5, stones: [["pearl", 60, null, 1000, 7500]], making: 14, occasions: ["daily", "gift"] },
  { name: "Kundan bridal set", category: "necklace", style: "polki", purity: "k22", net: 54.0, stones: [["kundan", 48, null, 4000, 42000]], making: 20, occasions: ["bridal"], location: "locker" },
  { name: "Minimal gold choker", category: "necklace", style: "plain", purity: "k22", net: 16.8, making: 10, occasions: ["daily"] },
  // Earrings
  { name: "Polki jhumkas", category: "earrings", style: "polki", purity: "k22", net: 20.4, stones: [["polki", 16, null, 1400, 38000], ["pearl", 24, null, 600, 3000]], making: 20, occasions: ["bridal"], featured: true },
  { name: "Temple jhumkas with rubies", category: "earrings", style: "polki", purity: "k22", net: 18.0, stones: [["ruby", 12, 3.0, null, 5400]], making: 19, occasions: ["festive"] },
  { name: "Diamond studs, 0.5 ct", category: "earrings", style: "studio", purity: "k18", net: 2.3, stones: [["diamond", 2, 0.5, null, 62000]], making: 12, occasions: ["daily", "gift"] },
  { name: "Chandbalis with pearls", category: "earrings", style: "polki", purity: "k22", net: 14.6, stones: [["pearl", 30, null, 800, 3600], ["kundan", 10, null, 800, 8000]], making: 20, occasions: ["festive"] },
  { name: "Gold hoops", category: "earrings", style: "plain", purity: "k22", net: 6.8, making: 10, occasions: ["daily"] },
  { name: "Emerald drop earrings", category: "earrings", style: "studio", purity: "k18", net: 5.2, stones: [["emerald", 2, 1.6, null, 28000], ["diamond", 16, 0.32, null, 19000]], making: 15, occasions: ["engagement"] },
  { name: "Kids' gold studs", category: "earrings", style: "plain", purity: "k22", net: 1.6, making: 12, occasions: ["kids"] },
  { name: "Diamond huggies", category: "earrings", style: "studio", purity: "k18", net: 3.0, stones: [["diamond", 14, 0.28, null, 21000]], making: 14, occasions: ["daily"] },
  { name: "Antique bali", category: "earrings", style: "polki", purity: "k22", net: 9.4, stones: [["ruby", 8, 1.6, null, 2400]], making: 18, occasions: ["festive"] },
  // Rings
  { name: "Solitaire ring, 0.30 ct", category: "ring", style: "studio", purity: "k18", net: 3.1, stones: [["diamond", 1, 0.3, null, 48000]], making: 15, occasions: ["engagement"], featured: true },
  { name: "Men's plain band", category: "ring", style: "plain", purity: "k22", net: 7.4, making: 10, occasions: ["daily"] },
  { name: "Navaratna ring", category: "ring", style: "studio", purity: "k22", net: 5.4, stones: [["ruby", 1, 0.2, null, 2500], ["emerald", 1, 0.2, null, 2500], ["sapphire", 1, 0.2, null, 2500], ["pearl", 1, null, 40, 500], ["diamond", 1, 0.05, null, 3000], ["other", 4, 0.8, null, 3500]], making: 14, occasions: ["gift"] },
  { name: "Platinum couple band", category: "ring", style: "studio", purity: "platinum", net: 8.4, stones: [["diamond", 6, 0.12, null, 9000]], making: 15, occasions: ["engagement"] },
  { name: "Diamond cluster ring", category: "ring", style: "studio", purity: "k18", net: 4.0, stones: [["diamond", 19, 0.6, null, 54000]], making: 15, occasions: ["engagement"] },
  { name: "Gold signet ring", category: "ring", style: "plain", purity: "k22", net: 9.2, making: 11, occasions: ["gift"] },
  { name: "Floral cocktail ring", category: "ring", style: "studio", purity: "k18", net: 5.8, stones: [["diamond", 24, 0.48, null, 36000], ["ruby", 1, 0.3, null, 4500]], making: 16, occasions: ["festive"] },
  { name: "Kids' name ring", category: "ring", style: "plain", purity: "k22", net: 1.9, making: 12, occasions: ["kids"] },
  { name: "Emerald halo ring", category: "ring", style: "studio", purity: "k18", net: 3.7, stones: [["emerald", 1, 0.8, null, 22000], ["diamond", 14, 0.21, null, 15000]], making: 15, occasions: ["engagement"] },
  // Bangles and bracelets
  { name: "Plain gold bangles, pair", category: "bangle", style: "plain", purity: "k22", net: 32.0, making: 10, occasions: ["daily", "bridal"] },
  { name: "Antique kada", category: "bangle", style: "polki", purity: "k22", net: 27.8, stones: [["ruby", 16, 3.2, null, 5200]], making: 18, occasions: ["festive"] },
  { name: "Diamond bangle", category: "bangle", style: "studio", purity: "k18", net: 14.5, stones: [["diamond", 36, 1.44, null, 96000]], making: 15, occasions: ["engagement"] },
  { name: "Kundan bangles, pair", category: "bangle", style: "polki", purity: "k22", net: 38.4, stones: [["kundan", 64, null, 2000, 36000]], making: 20, occasions: ["bridal"] },
  { name: "Thin daily bangles, set of four", category: "bangle", style: "plain", purity: "k22", net: 24.0, making: 9, occasions: ["daily"] },
  { name: "Baby bangles, pair", category: "bangle", style: "plain", purity: "k22", net: 8.2, making: 10, occasions: ["kids"] },
  { name: "Enamel peacock kada", category: "bangle", style: "studio", purity: "k22", net: 25.6, stones: [["ruby", 6, 1.2, null, 1800]], making: 16, occasions: ["festive"] },
  { name: "Diamond tennis bracelet", category: "bracelet", style: "studio", purity: "k18", net: 10.2, stones: [["diamond", 42, 2.1, null, 126000]], making: 15, occasions: ["gift"], location: "locker" },
  { name: "Gold link bracelet", category: "bracelet", style: "plain", purity: "k22", net: 15.2, making: 11, occasions: ["daily"] },
  { name: "Men's chain bracelet", category: "bracelet", style: "plain", purity: "k22", net: 18.0, making: 10, occasions: ["gift"] },
  // Chains
  { name: "Rope chain, 20 inch", category: "chain", style: "plain", purity: "k22", net: 10.0, making: "default", occasions: ["daily"], featured: true },
  { name: "Box chain, 18 inch", category: "chain", style: "plain", purity: "k22", net: 8.4, making: "default", occasions: ["daily"] },
  { name: "Heavy curb chain", category: "chain", style: "plain", purity: "k22", net: 24.6, making: "default", occasions: ["gift"] },
  { name: "Ball chain, 16 inch", category: "chain", style: "plain", purity: "k18", net: 4.2, making: "default", occasions: ["daily"] },
  { name: "Singapore chain", category: "chain", style: "plain", purity: "k22", net: 6.2, making: "default", occasions: ["daily"] },
  { name: "Platinum chain, 18 inch", category: "chain", style: "plain", purity: "platinum", net: 7.8, making: "default", occasions: ["gift"] },
  { name: "Silver chain", category: "chain", style: "plain", purity: "silver", net: 12.0, making: "default", occasions: ["daily"] },
  // Mangalsutras
  { name: "Diamond mangalsutra", category: "mangalsutra", style: "studio", purity: "k18", net: 6.2, stones: [["diamond", 12, 0.24, null, 18000]], making: 14, occasions: ["bridal", "daily"] },
  { name: "Black bead mangalsutra", category: "mangalsutra", style: "plain", purity: "k22", net: 14.2, making: 12, occasions: ["bridal"] },
  { name: "Nallapusalu with a gold vati", category: "mangalsutra", style: "plain", purity: "k22", net: 18.6, making: 12, occasions: ["bridal"] },
  { name: "Short daily mangalsutra", category: "mangalsutra", style: "plain", purity: "k22", net: 7.8, making: 11, occasions: ["daily"] },
  // Silver
  { name: "Silver anklets, pair", category: "silver", style: "plain", purity: "silver", net: 62.0, making: "default", occasions: ["daily"] },
  { name: "Silver pooja thali set", category: "silver", style: "plain", purity: "silver", net: 240.0, making: "default", occasions: ["festive", "gift"] },
  { name: "Silver Lakshmi idol", category: "silver", style: "studio", purity: "silver", net: 120.0, making: "default", occasions: ["festive", "gift"] },
  { name: "Silver baby bangles", category: "silver", style: "plain", purity: "silver", net: 24.0, making: "default", occasions: ["kids"] },
  { name: "Oxidised silver jhumkas", category: "silver", style: "studio", purity: "silver", net: 28.0, stones: [["other", 10, null, 400, 600]], making: "default", occasions: ["festive"] },
  // Nose pins
  { name: "Diamond nose pin", category: "nose_pin", style: "studio", purity: "k18", net: 0.6, stones: [["diamond", 1, 0.05, null, 2800]], making: "default", occasions: ["daily"] },
];

const stoneRows = (s: StoneSpec[] = []) => s.map(([type, count, carat, weight, value]) => ({ type, count, carat, weight, value: P(value), note: "" }));
const makingFields = (m: MakingSpec) => (m === "default" ? { making_kind: "default" } : typeof m === "number" ? { making_kind: "percent", making_pct: m } : { making_kind: m[0], making_amount: P(m[1]) });

// ---------- The seed ----------

export async function seedJewellery(env: Env): Promise<void> {
  const r = rng(20_261_128);
  const now = nowOf(env);
  const today = now.date;
  const d = (n: number) => addDays(today, n);
  /** The nearest day on or before n days from today that the studio is open (it's closed on Mondays). */
  const openBack = (n: number) => (weekdayOf(d(n)) === 1 ? n - 1 : n);
  const openAhead = (n: number) => (weekdayOf(d(n)) === 1 ? n + 1 : n);
  const b = new Batch();
  const num = new Numberer();
  const s = SETTINGS;

  const gst14 = "36AAKFK4821M1Z";
  await setSetting(env.DB, "business", { legal_name: "Kanak Jewellery Studio", phone: "+919000000600", email: "hello@kanak.example", address: "Plot 18, Road No. 2, Banjara Hills, Hyderabad 500034", city: "Hyderabad", gstin: gst14 + gstinCheckChar(gst14), upi: "kanak.demo@examplebank", website: "", review_link: "" });
  await setSetting(env.DB, "ai", { modes: { replies: "assisted", updates: "auto", reminders: "assisted" } });
  await setSetting(env.DB, "jewellery", s);

  // Rates: a month of mornings (the studio is closed on Mondays), and today's.
  for (let n = -30; n <= 0; n++) {
    if (n < 0 && weekdayOf(d(n)) === 1) continue;
    const rt = rateAt(n);
    b.add("rate", { date: d(n), ...rt, note: "", set_by: n % 2 ? U.accounts : U.owner, set_at: stamp(d(n), "10:40") }, { at: stamp(d(n), "10:40") });
  }

  // Craftsmen
  const craft = {
    venkat: b.add("craftsman", { name: "Venkat Rao Casting Works", contact: "Venkat Rao", phone: "+919000006101", speciality: ["casting"], rates: [{ work: "Casting", unit: "per_gram", rate: P(150) }], wastage: 1.5, address: "Gulzar Houz, Hyderabad", active: true }),
    setters: b.add("craftsman", { name: "Hyderabad Stone Setters", contact: "Imran Ali", phone: "+919000006102", speciality: ["setting", "polki"], rates: [{ work: "Stone setting", unit: "per_stone", rate: P(45) }, { work: "Solitaire setting", unit: "per_piece", rate: P(900) }, { work: "Polki setting", unit: "per_stone", rate: P(120) }], wastage: 0.5, address: "Charminar, Hyderabad", active: true }),
    lakshmi: b.add("craftsman", { name: "Lakshmi Polishing Works", contact: "Lakshmi Narayana", phone: "+919000006103", speciality: ["polishing"], rates: [{ work: "Polishing", unit: "per_gram", rate: P(25) }, { work: "Rhodium plating", unit: "per_piece", rate: P(300) }], wastage: 0.5, address: "Abids, Hyderabad", active: true }),
    faisal: b.add("craftsman", { name: "Faisal Meenakari Works", contact: "Faisal Ahmed", phone: "+919000006104", speciality: ["enamel"], rates: [{ work: "Meenakari", unit: "per_piece", rate: P(1500) }], wastage: 0.5, address: "Pathergatti, Hyderabad", active: true }),
  };

  // Customers
  const cust: Record<string, string> = {};
  const custName: Record<string, string> = {};
  const custPhone: Record<string, string> = {};
  /** A date in a past year on the same day of the year (29 February only in a leap year). */
  const onDay = (year: number, mmdd: string) => `${mmdd === "02-29" ? 1992 : year}-${mmdd}`;
  const occasionDate = (v: number | string, year: number) => (typeof v === "string" ? v : onDay(year, d(v).slice(5)));
  NAMED.forEach((c, i) => {
    const phone = `+9190000700${String(i + 1).padStart(2, "0")}`;
    const occasions = [
      ...(c.birthday !== undefined ? [{ what: "birthday", date: occasionDate(c.birthday, 1990 + (i % 12)), who: "", sent: "" }] : []),
      ...(c.anniversary !== undefined ? [{ what: "anniversary", date: occasionDate(c.anniversary, 2015 + (i % 8)), who: "", sent: "" }] : []),
    ];
    cust[c.key] = b.add("customer", { name: c.name, phone, email: c.email ? `${c.name.split(" ")[0]!.toLowerCase()}@example.com` : "", pan: c.pan ?? "", form60: false, ring_size: c.ring ?? "", preferences: c.likes ?? "", occasions, greetings: c.greetings === true, language: c.language ?? "en", address: "Hyderabad", source: c.source ?? "walk_in" }, { at: stamp(d(-200 + i * 3)) });
    custName[c.key] = c.name;
    custPhone[c.key] = phone;
  });
  for (let i = NAMED.length; i < 80; i++) {
    const female = r.chance(0.65);
    const name = `${r.pick(female ? FIRST_F : FIRST_M)} ${r.pick(LAST)}`;
    const occasions = r.chance(0.45) ? [{ what: "birthday", date: onDay(1965 + r.int(0, 40), d(r.int(-180, 180)).slice(5)), who: "", sent: "" }] : [];
    if (r.chance(0.25)) occasions.push({ what: "anniversary", date: onDay(1995 + r.int(0, 28), d(r.int(-180, 180)).slice(5)), who: "", sent: "" });
    const pan = r.chance(0.2) ? `${String.fromCharCode(65 + r.int(0, 25))}${String.fromCharCode(65 + r.int(0, 25))}${String.fromCharCode(65 + r.int(0, 25))}P${name.split(" ")[1]![0]}${r.digits(4)}${String.fromCharCode(65 + r.int(0, 25))}` : "";
    b.add("customer", { name, phone: `+9190000700${String(i + 1).padStart(2, "0")}`, pan, ring_size: r.chance(0.3) ? String(r.int(8, 20)) : "", occasions, greetings: occasions.length > 0 && r.chance(0.5), language: "en", address: "Hyderabad", source: r.pick(["walk_in", "walk_in", "referral", "instagram", "whatsapp", "website"]) }, { at: stamp(d(-400 + i * 4)) });
  }

  // The catalogue, priced at today's rate, with cost prices for the owner and accounts
  const rates0 = rateAt(0);
  const pieceIds: Record<string, string> = {};
  const pieceData: Record<string, Piece> = {};
  PIECES.forEach((spec, i) => {
    const stones = stoneRows(spec.stones);
    const stoneWeight = stonesWeight(stones.map((x) => ({ ...x, value: x.value })));
    const net = G(spec.net);
    const gold = purityOf(spec.purity).metal === "gold";
    const data = {
      tag: `TAG-${String(i + 1).padStart(4, "0")}`,
      name: spec.name,
      category: spec.category,
      style: spec.style,
      purity: spec.purity,
      gross: net + stoneWeight,
      stone_weight: stoneWeight,
      net,
      ...makingFields(spec.making),
      stones,
      hallmarked: gold,
      huid: gold ? huid(r) : "",
      certificate: stones.some((x) => x.type === "diamond" && (x.carat ?? 0) >= 0.3) ? `IGI ${r.digits(9)}` : "",
      occasions: spec.occasions,
      description: spec.about ?? "",
      location: spec.location ?? "showcase",
      location_note: spec.location === "approval" ? `With Padma Rao on approval until ${day(d(2), today)}` : (spec.note ?? (spec.location === "locker" ? "Locker 2" : `Showcase ${1 + (i % 4)}`)),
      on_site: true,
      featured: spec.featured === true,
      photo: "",
      status: "in_stock",
    } as unknown as Piece;
    const id = b.add("piece", data as unknown as Record<string, unknown>, { at: stamp(d(-120 + i)) });
    pieceIds[spec.name] = id;
    pieceData[spec.name] = data;
    const value = priceOf(s, data, rates0).value;
    b.add("cost", { piece_id: id, tag: data.tag, amount: Math.round((value * r.int(78, 88)) / 100 / 100) * 100, supplier: spec.style === "polki" ? "Our workshop, with Hyderabad Stone Setters" : spec.purity === "silver" ? "Bought from Abids Silver House" : "Our workshop", date: d(-120 + i) });
  });

  // ---------- Bills: collected first, numbered in date order at the end ----------

  interface BillSpec {
    id: string;
    date: string;
    customer: string;
    rows: (InvoiceRow & { id: string })[];
    link_id?: string;
    status: "draft" | "issued";
    notes?: string;
    payments: { date: string; amount: number; mode: string; reference: string; note?: string }[];
  }
  const bills: BillSpec[] = [];
  const saleRec = (br: Breakdown, o: { invoice: string; date: string; customer: string; source: string; piece?: string; order?: string; repair?: string; desc: string; category: string }) => {
    const id = uid("s_");
    b.add("sale", saleData(br, { invoice_id: o.invoice, date: o.date, customer: { id: cust[o.customer] } as Rec<Cust>, customer_name: custName[o.customer]!, source: o.source, piece_id: o.piece, order_id: o.order, repair_id: o.repair, desc: o.desc, category: o.category }) as Record<string, unknown>, { id });
    return id;
  };
  const totalOf = (rows: BillSpec["rows"]) => invoiceTotals(rows).total;

  /** A sale of pieces from stock on a past day, at that day's rates. */
  const stockBill = (customer: string, n: number, names: string[], pay: (total: number, date: string) => BillSpec["payments"]) => {
    const date = d(n);
    const id = uid("inv_");
    const rows: BillSpec["rows"] = [];
    for (const name of names) {
      const br = priceOf(s, pieceData[name]!, rateAt(n));
      const sid = saleRec(br, { invoice: id, date, customer, source: "piece", piece: pieceIds[name], desc: `${name} (${pieceData[name]!.tag})`, category: pieceData[name]!.category });
      rows.push(...rowsFor(sid, `${name} (${pieceData[name]!.tag})`, br));
      const p = b.get(pieceIds[name]!)!;
      Object.assign(p.data, { status: "sold", sold_on: date, invoice_id: id, reserved_for: cust[customer], reserved_name: custName[customer], location: "showcase", location_note: "" });
    }
    bills.push({ id, date, customer, rows, status: "issued", payments: pay(totalOf(rows), date) });
    return { id, total: totalOf(rows) };
  };

  // ---------- Custom orders ----------

  interface OrderSpec {
    key: string;
    number: number;
    customer: string;
    title: string;
    kind?: string;
    category: string;
    style: "plain" | "studio" | "polki";
    brief: string;
    purity: PurityKey;
    weight: [number, number];
    making: number;
    stones?: StoneSpec[];
    hallmark?: number;
    own?: number;
    budget?: number;
    occasion?: string;
    due: number;
    stage: string;
    done: Record<string, number>;
    planned?: Record<string, number>;
    approval?: string;
    approvedOn?: number;
    change?: string;
    advance?: { n: number; amount: number; mode: string }[];
    final?: { weight: number; n: number; pays: { amount: number | "rest"; mode: string }[] };
    created: number;
  }
  const ORDERS: OrderSpec[] = [
    { key: "sneha", number: 1114, customer: "sneha", title: "Bridal set", category: "necklace", style: "polki", brief: "A polki necklace and jhumkas in 22K, about 72 g. Drops at the centre of the necklace, and jhumkas to match.", purity: "k22", weight: [70, 74], making: 20, stones: [["polki", 48, null, 9600, 160000]], hallmark: 3, budget: 1200000, occasion: "Her wedding", due: 22, stage: "approval", done: { brief: -14, sketch: -11, cad: -2 }, planned: { casting: 3 }, approval: "waiting", advance: [{ n: openBack(-14), amount: 360000, mode: "bank" }], created: -15 },
    { key: "kavya", number: 1112, customer: "kavya", title: "Anniversary diamond bracelet", category: "bracelet", style: "studio", brief: "A diamond bracelet in 18K, about 14 g, with 38 diamonds in a wave.", purity: "k18", weight: [13.5, 14.5], making: 15, stones: [["diamond", 38, 1.52, null, 110000]], due: 12, stage: "casting", done: { brief: -19, sketch: -16, cad: -8, approval: -4 }, planned: { setting: 6 }, approval: "approved", approvedOn: -4, advance: [{ n: openBack(-15), amount: 75000, mode: "upi" }], created: -20 },
    { key: "lakshmi", number: 1110, customer: "lakshmi", title: "Remake of her mother's bangles", kind: "remake", category: "bangle", style: "plain", brief: "Two plain 22K bangles from her mother's old ones (42 g of her own gold), with a temple border.", purity: "k22", weight: [40, 41], making: 12, hallmark: 2, own: 42, due: 5, stage: "polishing", done: { brief: -24, sketch: -22, cad: -19, approval: -18, casting: -12, setting: -7, hallmarking: -3 }, approval: "approved", approvedOn: -18, advance: [{ n: openBack(-20), amount: 15000, mode: "cash" }], created: -25 },
    { key: "haritha", number: 1113, customer: "haritha", title: "Temple necklace from a photo", kind: "copy", category: "necklace", style: "polki", brief: "A temple necklace in 22K like the one in her photo, about 45 g, with small rubies.", purity: "k22", weight: [44, 46], making: 19, stones: [["ruby", 22, 4.4, null, 9500]], due: 26, stage: "cad", done: { brief: -6, sketch: -3 }, approval: "none", advance: [{ n: openBack(-6), amount: 100000, mode: "bank" }], created: -7 },
    { key: "arjun", number: 1111, customer: "arjun", title: "Solitaire engagement ring", category: "ring", style: "studio", brief: "An 18K ring with a 0.5 ct round solitaire in six claws.", purity: "k18", weight: [3.8, 4.2], making: 15, stones: [["diamond", 1, 0.5, null, 85000]], due: 3, stage: "hallmarking", done: { brief: -21, sketch: -19, cad: -14, approval: -10, casting: -8, setting: -4 }, approval: "approved", approvedOn: -10, advance: [{ n: openBack(-18), amount: 40000, mode: "card" }], created: -22 },
    { key: "pooja", number: 1109, customer: "pooja", title: "Name pendant for her daughter", category: "pendant", style: "plain", brief: "A small 22K pendant with her daughter's name, Diya, in Telugu script.", purity: "k22", weight: [3.8, 4.2], making: 14, due: -1, stage: "ready", done: { brief: -24, sketch: -22, cad: -20, approval: -18, casting: -12, setting: -9, hallmarking: -5, polishing: -2 }, approval: "approved", approvedOn: -18, advance: [{ n: openBack(-21), amount: 10000, mode: "upi" }], created: -25 },
    { key: "ayesha", number: 1115, customer: "ayesha", title: "Polki earrings for her sangeet", category: "earrings", style: "polki", brief: "Polki chandbalis in 22K with pearl drops, about 18 g the pair.", purity: "k22", weight: [17, 19], making: 20, stones: [["polki", 20, null, 1800, 42000], ["pearl", 30, null, 700, 4500]], budget: 250000, occasion: "Her sister's sangeet", due: 30, stage: "sketch", done: { brief: -3 }, approval: "none", created: -4 },
    { key: "rohit", number: 1116, customer: "rohit", title: "Gold chain with a name pendant", category: "chain", style: "plain", brief: "A 22K chain, about 15 g, with a small pendant of his son's initials.", purity: "k22", weight: [14, 16], making: 12, due: 35, stage: "brief", done: {}, approval: "none", created: -1 },
    { key: "swathi", number: 1106, customer: "swathi", title: "Mangalsutra with a diamond vati", category: "mangalsutra", style: "studio", brief: "An 18K mangalsutra with a diamond vati, about 20 g.", purity: "k18", weight: [19.5, 20.5], making: 14, stones: [["diamond", 24, 1.2, null, 120000]], due: -5, stage: "delivered", done: { brief: -33, sketch: -31, cad: -27, approval: -25, casting: -22, setting: -16, hallmarking: -11, polishing: -9, ready: -8, delivered: openBack(-6) }, approval: "approved", approvedOn: -25, advance: [{ n: openBack(-30), amount: 100000, mode: "bank" }], final: { weight: 19.85, n: openBack(-6), pays: [{ amount: 150000, mode: "cash" }, { amount: "rest", mode: "upi" }] }, created: -34 },
    { key: "meghana", number: 1108, customer: "meghana", title: "Emerald necklace", category: "necklace", style: "studio", brief: "A 22K necklace with a 2.4 ct emerald at the centre and a line of diamonds, about 32 g.", purity: "k22", weight: [30, 34], making: 16, stones: [["emerald", 1, 2.4, null, 38000], ["diamond", 30, 0.6, null, 42000]], due: 16, stage: "cad", done: { brief: -14, sketch: -10 }, approval: "changes", change: "Could the centre emerald be a little smaller, and the chain an inch longer?", advance: [{ n: openBack(-12), amount: 120000, mode: "upi" }], created: -15 },
    { key: "sravani", number: 1107, customer: "sravani", title: "Ruby and diamond pendant", category: "pendant", style: "studio", brief: "An 18K pendant with a ruby at the centre, diamonds round it and meenakari on the back.", purity: "k18", weight: [5, 6], making: 15, stones: [["ruby", 1, 1.0, null, 18000], ["diamond", 16, 0.32, null, 22000]], due: 8, stage: "setting", done: { brief: -26, sketch: -24, cad: -20, approval: -17, casting: -13 }, approval: "approved", approvedOn: -17, advance: [{ n: openBack(-24), amount: 25000, mode: "upi" }], created: -27 },
    { key: "anjali", number: 1105, customer: "anjali", title: "Ruby jhumkas", category: "earrings", style: "polki", brief: "22K jhumkas with rubies and polki, about 18 g the pair.", purity: "k22", weight: [17.5, 18.5], making: 19, stones: [["ruby", 24, 4.8, null, 12000]], due: -23, stage: "delivered", done: { brief: -50, sketch: -47, cad: -42, approval: -40, casting: -35, setting: -28, hallmarking: -24, polishing: -22, ready: openBack(-20), delivered: openBack(-20) }, approval: "approved", approvedOn: -40, advance: [{ n: openBack(-28), amount: 40000, mode: "upi" }], final: { weight: 18.35, n: openBack(-20), pays: [{ amount: "rest", mode: "upi" }] }, created: -51 },
    { key: "srinivas", number: 1104, customer: "srinivas", title: "Gold kada for his father", category: "bangle", style: "plain", brief: "A plain 22K kada, about 30 g, with his father's initials inside.", purity: "k22", weight: [29, 31], making: 10, due: -33, stage: "delivered", done: { brief: -60, sketch: -58, cad: -55, approval: -54, casting: -48, setting: -44, hallmarking: -40, polishing: -37, ready: -36, delivered: openBack(-35) }, approval: "approved", approvedOn: -54, advance: [{ n: openBack(-58), amount: 30000, mode: "cash" }], final: { weight: 30.2, n: openBack(-35), pays: [{ amount: "rest", mode: "card" }] }, created: -61 },
  ];

  const orderIds: Record<string, string> = {};
  for (const o of ORDERS) {
    const id = uid("ord_");
    orderIds[o.key] = id;
    const lockDay = o.advance?.[0]?.n;
    const rateLocked = lockDay !== undefined ? rateAt(lockDay)[o.purity] : null;
    const stones = stoneRows(o.stones);
    const delivered = o.stage === "delivered";
    const order: Record<string, unknown> = {
      number: `ORD-${o.number}`,
      customer_id: cust[o.customer],
      customer_name: custName[o.customer],
      title: o.title,
      kind: o.kind ?? "new_design",
      category: o.category,
      style: o.style,
      brief: o.brief,
      purity: o.purity,
      weight_min: G(o.weight[0]),
      weight_max: G(o.weight[1]),
      making_kind: "percent",
      making_pct: o.making,
      making_amount: null,
      wastage: null,
      stones,
      hallmark_pieces: o.hallmark ?? 1,
      own_metal: !!o.own,
      own_metal_weight: o.own ? G(o.own) : null,
      budget: o.budget ? P(o.budget) : null,
      occasion: o.occasion ?? "",
      needed_by: o.key === "sneha" ? d(o.due) : "",
      due: d(o.due),
      stage: o.stage,
      stage_dates: Object.fromEntries([...Object.entries(o.done).map(([k, n]) => [k, { done: d(openBack(n)), by: k === "approval" ? "" : U.owner }]), ...Object.entries(o.planned ?? {}).map(([k, n]) => [k, { planned: d(openAhead(n)) }])]),
      design: null,
      approval: o.approval ?? "none",
      approved_name: o.approval === "approved" ? custName[o.customer] : "",
      approved_at: o.approvedOn !== undefined ? stamp(d(o.approvedOn), "19:20") : "",
      change_note: o.change ?? "",
      rate_locked: rateLocked,
      rate_locked_on: lockDay !== undefined ? d(lockDay) : "",
      advance_pct: 30,
      advance: o.advance?.[0] ? P(o.advance[0].amount) : null,
      designer: U.owner,
      craftsman: U.craftsman,
      ready_told: o.stage === "ready" ? d(-1) : "",
      final_weight: o.final ? G(o.final.weight) : null,
      delivered_on: delivered ? d(o.done.delivered!) : "",
      notes: "",
      status: delivered ? "delivered" : o.stage === "ready" ? "ready" : "active",
    };
    if (o.approval === "changes" || o.approval === "approved" || o.key === "sneha") order.design = { version: o.key === "sneha" ? 2 : 1, note: o.key === "sneha" ? "Version 2: a polki necklace of about 52 g, with drops at the centre, and a pair of jhumkas of about 10 g each." : `Version 1 of the ${o.title.toLowerCase()}.`, files: [], parts: o.key === "sneha" ? [{ label: "Necklace", weight: G(52) }, { label: "Jhumkas, the pair", weight: G(20) }] : [], by: "Nandini Reddy", date: d(openBack(o.done.cad ?? o.created + 4)), sent: d(openBack(o.done.cad ?? o.created + 4)) };
    if (o.key === "meghana") order.design = { version: 1, note: "Version 1: a 2.4 ct emerald at the centre with a line of 30 diamonds, on a 16 inch chain.", files: [], parts: [], by: "Nandini Reddy", date: d(-5), sent: d(-5) };
    // The order's bill: a draft with the estimate (or the final weight once delivered), at the locked rate.
    const forBill = { ...(order as unknown as Record<string, unknown>) };
    const br = priceIt({ purity: o.purity, net: o.final ? G(o.final.weight) : Math.round((G(o.weight[0]) + G(o.weight[1])) / 2), rate: rateLocked ?? rateAt(0)[o.purity], making: makingOf(s, forBill as never), wastage: 0, stones: stones.map((x) => ({ ...x, value: x.value })), hallmark: purityOf(o.purity).metal === "gold" ? { pieces: o.hallmark ?? 1, each: s.hallmark } : null, own_metal: !!o.own, gst: s.gst });
    if (o.advance?.length || o.final) {
      const inv = uid("inv_");
      order.invoice_id = inv;
      const name = `${o.title} (ORD-${o.number})`;
      const sid = saleRec(br, { invoice: inv, date: o.final ? d(o.final.n) : d(o.due), customer: o.customer, source: "order", order: id, desc: name, category: o.category });
      const payments: BillSpec["payments"] = (o.advance ?? []).map((a) => ({ date: d(a.n), amount: P(a.amount), mode: a.mode, reference: a.mode === "cash" ? "" : r.digits(12), note: `Towards order ORD-${o.number}` }));
      const rows = rowsFor(sid, name, br);
      if (o.final) {
        let left = totalOf(rows) - payments.reduce((sum, p) => sum + p.amount, 0);
        for (const p of o.final.pays) {
          const amount = p.amount === "rest" ? left : Math.min(left, P(p.amount));
          left -= amount;
          if (amount > 0) payments.push({ date: d(o.final.n), amount, mode: p.mode, reference: p.mode === "cash" ? "" : r.digits(12) });
        }
      }
      bills.push({ id: inv, date: o.final ? d(o.final.n) : d(o.due), customer: o.customer, rows, link_id: id, status: o.final ? "issued" : "draft", notes: `Custom order ORD-${o.number}. Advances are receipts; this bill is issued with the final weight when the order is delivered.`, payments });
    }
    b.add("order", order, { id, at: stamp(d(o.created), "12:00") });
  }

  // ---------- Repairs ----------

  const repair = (no: number, customer: string, item: string, work: string[], purity: PurityKey, inMg: number, quote: number, received: number, readyBy: number, status: string, o: { out?: number; from?: string; to?: string; details?: string; craftsman?: string; delivered?: number; mode?: string; told?: boolean } = {}) => {
    const id = uid("rep_");
    const data: Record<string, unknown> = { number: `REP-${String(no).padStart(4, "0")}`, customer_id: cust[customer], customer_name: custName[customer], item, purity, weight_in: inMg, weight_out: o.out ?? null, work, details: o.details ?? "", size_from: o.from ?? "", size_to: o.to ?? "", quote: P(quote), quote_ok: true, received: d(received), ready_by: d(readyBy), craftsman_id: o.craftsman ?? "", assigned: o.craftsman ? "" : U.craftsman, ready_told: o.told ? today : "", delivered_on: o.delivered !== undefined ? d(o.delivered) : "", status };
    if (o.delivered !== undefined) {
      const inv = uid("inv_");
      data.invoice_id = inv;
      const rows = [{ id: uid("r_").slice(0, 20), desc: `Repair of ${item.toLowerCase()} (${data.number}): ${work.join(", ")}`, hsn: "998892", qty: 1, rate: P(quote), tax: s.gst.job_work }];
      bills.push({ id: inv, date: d(o.delivered), customer, rows, link_id: id, status: "issued", payments: [{ date: d(o.delivered), amount: totalOf(rows), mode: o.mode ?? "upi", reference: o.mode === "cash" ? "" : r.digits(12) }] });
    }
    b.add("repair", data, { id, at: stamp(d(received), "13:00") });
    return id;
  };
  repair(42, "divya", "Gold ring with a ruby", ["resizing"], "k22", 4210, 600, -3, 1, "with_craftsman", { from: "12", to: "14", details: "Size up from 12 to 14; keep the ruby's setting as it is." });
  repair(41, "ramya", "Gold chain, broken clasp", ["clasp", "soldering"], "k22", 9840, 450, -4, 0, "ready", { out: 9890, details: "New lobster clasp; solder the broken link.", told: true });
  const deepikaRepair = repair(40, "deepika", "White gold ring", ["polishing", "rhodium"], "k18", 3820, 900, -2, 2, "with_craftsman", { craftsman: craft.lakshmi, details: "Polish and re-plate in rhodium." });
  repair(39, "mahesh", "Diamond earrings, one stone missing", ["stone"], "k18", 4100, 2400, 0, 5, "received", { details: "Match and set one 2 cent diamond in the left earring." });
  repair(38, "sushma", "Gold bangle, bent", ["other"], "k22", 12300, 350, -1, 6, "received", { details: "Reshape and polish." });
  repair(37, "saikiran", "Gold necklace", ["polishing"], "k22", 28400, 1200, -9, -3, "delivered", { out: 28380, delivered: openBack(-4) });
  repair(36, "imran", "Silver anklet, broken hook", ["clasp"], "silver", 31000, 150, -13, -8, "delivered", { out: 31050, delivered: openBack(-10), mode: "cash" });
  repair(35, "vikram", "Gold ring", ["resizing"], "k22", 6200, 500, -8, -1, "with_craftsman", { from: "18", to: "16", details: "Size down from 18 to 16." });

  // ---------- Job work ----------

  const job = (no: number, c: string, work: string, desc: string, purity: PurityKey, issued: number, n: number, due: number, o: { order?: string; repair?: string; received?: number; weight?: number; stones?: number; returned?: number; labour?: number; paid?: number; wastage?: number } = {}) =>
    b.add("job", {
      number: `JW-${String(no).padStart(4, "0")}`,
      craftsman_id: c,
      craftsman_name: b.get(c)!.data.name,
      work,
      description: desc,
      order_id: o.order ?? "",
      repair_id: o.repair ?? "",
      purity,
      metal_issued: issued,
      stones: [],
      issued: d(n),
      due: d(due),
      wastage: o.wastage ?? b.get(c)!.data.wastage,
      received_on: o.received !== undefined ? d(o.received) : "",
      received_weight: o.weight ?? null,
      stones_set: o.stones ?? null,
      metal_returned: o.returned ?? null,
      labour: o.labour !== undefined ? P(o.labour) : null,
      labour_paid_on: o.paid !== undefined ? d(o.paid) : "",
      status: o.paid !== undefined ? "settled" : o.received !== undefined ? "received" : "issued",
    }, { at: stamp(d(n), "16:00") });
  job(98, craft.venkat, "casting", "Cast the mangalsutra and its vati", "k18", 21500, -24, -21, { order: orderIds.swathi, received: -21, weight: 21100, stones: 0, returned: 200, labour: 3165, paid: -15 });
  job(99, craft.setters, "polki", "Set the rubies and polki in the jhumkas", "k22", 18600, -30, -25, { order: orderIds.anjali, received: -24, weight: 18950, stones: 600, returned: 0, labour: 2880, paid: -18 });
  job(100, craft.setters, "setting", "Set the 0.5 ct solitaire", "k18", 4600, -7, -4, { order: orderIds.arjun, received: -4, weight: 4220, stones: 100, returned: 420, labour: 900 });
  job(101, craft.venkat, "casting", "Cast the bracelet's links", "k18", 16500, -2, 2, { order: orderIds.kavya });
  job(102, craft.lakshmi, "polishing", "Polish the remade bangles", "k22", 40600, -1, 1, { order: orderIds.lakshmi });
  job(103, craft.lakshmi, "polishing", "Rhodium plating for a white gold ring", "k18", 3820, -1, 2, { repair: deepikaRepair });
  job(104, craft.faisal, "enamel", "Meenakari on the back of the pendant", "k18", 5800, -12, -3, { order: orderIds.sravani });
  job(105, craft.lakshmi, "polishing", `Polish the antique mango mala (${pieceData["Antique mango mala"]!.tag})`, "k22", pieceData["Antique mango mala"]!.net!, -3, 1);

  // ---------- Old gold and stock sales ----------

  const exchange = (no: number, customer: string, n: number, items: { desc: string; gross: number; less: number; purity: PurityKey; fineness: number }[], o: { invoice?: string; order?: string } = {}) => {
    const rt = rateAt(n);
    const value = items.reduce((sum, i) => sum + Math.round(((i.gross - i.less) * rt[i.purity]) / 1000), 0);
    const total = value - Math.round((value * 2) / 100);
    const id = b.add("oldgold", { number: `OG-${String(no).padStart(4, "0")}`, customer_id: cust[customer], customer_name: custName[customer], date: d(n), items, method: "karat_meter", deduction: 2, rates: Object.fromEntries(items.map((i) => [i.purity, rt[i.purity]])), gross: items.reduce((sum, i) => sum + i.gross, 0), net: items.reduce((sum, i) => sum + i.gross - i.less, 0), fine: items.reduce((sum, i) => sum + Math.round(((i.gross - i.less) * i.fineness) / 1000), 0), value: total, used: o.invoice || o.order ? total : 0, invoice_id: o.invoice ?? "", order_id: o.order ?? "", status: o.invoice || o.order ? "used" : "valued" }, { at: stamp(d(n), "15:00") });
    return { id, total };
  };
  const padmaGold = { n: openBack(-12), items: [{ desc: "Two old bangles", gross: 12400, less: 400, purity: "k22" as PurityKey, fineness: 912 }] };
  const padmaValue = (() => {
    const rt = rateAt(padmaGold.n);
    const v = Math.round((12000 * rt.k22) / 1000);
    return v - Math.round((v * 2) / 100);
  })();
  const padma = stockBill("padma", padmaGold.n, ["Diamond tennis bracelet"], (total, date) => [{ date, amount: padmaValue, mode: "old_gold", reference: "OG-0022", note: "Old gold OG-0022" }, { date, amount: total - padmaValue, mode: "card", reference: r.digits(12) }]);
  exchange(22, "padma", padmaGold.n, padmaGold.items, { invoice: padma.id });
  const kiranN = openBack(-25);
  const kiranValue = (() => {
    const v = Math.round((6000 * rateAt(kiranN).k22) / 1000);
    return v - Math.round((v * 2) / 100);
  })();
  const kiran = stockBill("kiran", kiranN, ["Box chain, 18 inch"], (total, date) => [{ date, amount: kiranValue, mode: "old_gold", reference: "OG-0021", note: "Old gold OG-0021" }, { date, amount: total - kiranValue, mode: "cash", reference: "" }]);
  exchange(21, "kiran", kiranN, [{ desc: "A broken chain", gross: 6000, less: 0, purity: "k22", fineness: 914 }], { invoice: kiran.id });
  const harithaN = openBack(-6);
  const haritha = exchange(23, "haritha", harithaN, [{ desc: "An old chain", gross: 18600, less: 0, purity: "k22", fineness: 916 }], { order: orderIds.haritha });
  bills.find((x) => x.link_id === orderIds.haritha)!.payments.push({ date: d(harithaN), amount: haritha.total, mode: "old_gold", reference: "OG-0023", note: "Old gold OG-0023" });
  exchange(24, "zainab", 0, [{ desc: "A pair of old earrings", gross: 8200, less: 300, purity: "k18", fineness: 748 }]);
  stockBill("rahul", openBack(-3), ["Gold hoops"], (total, date) => [{ date, amount: total, mode: "upi", reference: r.digits(12) }]);
  stockBill("nikhat", openBack(-1), ["Silver anklets, pair"], (total, date) => [{ date, amount: total, mode: "cash", reference: "" }]);
  // Meera is buying the diamond studs today: a draft bill, the studs reserved for her.
  {
    const id = uid("inv_");
    const name = "Diamond studs, 0.5 ct";
    const br = priceOf(s, pieceData[name]!, rates0);
    const sid = saleRec(br, { invoice: id, date: today, customer: "meera", source: "piece", piece: pieceIds[name], desc: `${name} (${pieceData[name]!.tag})`, category: "earrings" });
    bills.push({ id, date: today, customer: "meera", rows: rowsFor(sid, `${name} (${pieceData[name]!.tag})`, br), status: "draft", payments: [] });
    Object.assign(b.get(pieceIds[name]!)!.data, { status: "reserved", reserved_for: cust.meera, reserved_name: custName.meera });
  }

  // Savings plans
  const plan = (no: number, customer: string, monthly: number, start: string, paidCount: number, status = "active") => {
    const inst = schedule(start, 11).map((i, k) => (k < paidCount ? { ...i, paid_on: i.due, amount: P(monthly), mode: k % 3 === 0 ? "cash" : "upi", reference: k % 3 === 0 ? "" : r.digits(10) } : i));
    b.add("plan", { number: `SP-${String(no).padStart(4, "0")}`, customer_id: cust[customer], customer_name: custName[customer], scheme: "11 + 1", monthly: P(monthly), months: 11, bonus: P(monthly), start, maturity: addDays(inst[10]!.due, 30), instalments: inst, paid: P(monthly) * paidCount, status }, { at: stamp(start, "12:00") });
  };
  plan(5, "bhavana", 20000, addMonths(d(-40), -10), 11, "matured");
  plan(7, "sravani", 10000, addMonths(d(23), -7), 7);
  plan(8, "mounika", 5000, addMonths(d(3), -2), 2);

  // Consultations this week, and the design enquiries behind some of them
  const enq = (customer: string, kind: string, message: string, brief: string, purity: string, budget: number, source: string, status: string, needed = "") => b.add("enquiry", { name: custName[customer], phone: custPhone[customer], customer_id: cust[customer], kind, message, brief, category: "", purity, budget: P(budget), needed_by: needed, source, status }, { at: stamp(d(-3), "18:00") });
  const eAnanya = enq("ananya", "design", "I'm looking for an engagement ring with a 0.5 ct solitaire, in platinum if possible. Budget around 1.5 lakh.", "A platinum solitaire ring with a 0.5 ct round diamond.", "platinum", 150000, "website", "consultation");
  const eKeerthi = enq("keerthi", "design", "Hi, my wedding is in February. I'd like to see bridal sets, polki or temple.", "Bridal jewellery in 22K, polki or temple work.", "k22", 800000, "whatsapp", "consultation", d(80));
  const eNisha = enq("nisha", "copy", "Can you make this layered necklace? I saw it on Instagram.", "A layered necklace in 22K, about 40 g, with small emeralds and a matte finish.", "k22", 400000, "instagram", "consultation");
  const consult = (customer: string, n: number, time: string, mode: "studio" | "video", topic: string, status: string, source: string, enquiry = "") => {
    const start = `${d(n)}T${time}`;
    b.add("consultation", { customer_id: cust[customer], name: custName[customer], phone: custPhone[customer], start, end: addMinutes(start, s.consult.minutes), mode, host: U.owner, topic, brief: "", video_link: mode === "video" ? "https://meet.example/kanak-design" : "", source, enquiry_id: enquiry, status }, { at: stamp(d(Math.min(n, 0) - 2), "11:00") });
  };
  consult("ananya", openAhead(0), "17:00", "studio", "Engagement ring, a 0.5 ct solitaire", "booked", "website", eAnanya);
  consult("keerthi", openAhead(1), "12:30", "studio", "Bridal jewellery for a February wedding", "booked", "whatsapp", eKeerthi);
  consult("fatima", openAhead(2), "16:00", "video", "Remaking her old gold into a necklace", "booked", "whatsapp");
  consult("vamsi", openAhead(3), "18:00", "studio", "An anniversary gift for his wife", "booked", "phone");
  consult("nisha", openAhead(5), "12:00", "studio", "A layered necklace from a photo", "booked", "instagram", eNisha);
  consult("spandana", openBack(-1), "15:30", "studio", "Diamond earrings", "done", "instagram");
  consult("harsha", openBack(-2), "18:30", "studio", "A chain for his wife", "no_show", "phone");

  // Bills in date order, numbered as the platform would, with their receipts
  bills.sort((x, y) => x.date.localeCompare(y.date));
  const pays: { bill: BillSpec; p: BillSpec["payments"][number] }[] = [];
  for (const bl of bills) {
    const total = totalOf(bl.rows);
    const paid = bl.payments.reduce((sum, p) => sum + p.amount, 0);
    const issued = bl.status === "issued";
    b.add("invoice", { number: issued ? num.next("INV", bl.date) : "", party_entity: "customer", party_id: cust[bl.customer], party_name: custName[bl.customer], party_phone: custPhone[bl.customer], party_gstin: "", party_address: "Hyderabad", link_id: bl.link_id ?? "", date: bl.date, due_date: bl.date, items: bl.rows, discount: 0, notes: bl.notes ?? "", paid, status: !issued ? "draft" : paid >= total ? "paid" : paid > 0 ? "part_paid" : "issued" }, { id: bl.id, at: stamp(bl.date, "17:00") });
    for (const p of bl.payments) pays.push({ bill: bl, p });
  }
  pays.sort((x, y) => x.p.date.localeCompare(y.p.date));
  for (const { bill, p } of pays) b.add("payment", { receipt: num.next("RCT", p.date), invoice_id: bill.id, party_id: cust[bill.customer], party_name: custName[bill.customer], date: p.date, amount: p.amount, mode: p.mode, reference: p.reference, note: p.note ?? "" }, { at: stamp(p.date, "17:30") });

  await b.save(env.DB);
  await num.save(env.DB);
  for (const [k, v] of [["ORD", 1116], ["TAG", PIECES.length], ["REP", 42], ["JW", 105], ["OG", 24], ["SP", 8]] as const) await setCounter(env.DB, k, v);

  await seedUsers(env.DB, [
    { role: "owner", name: "Nandini Reddy", email: "nandini@kanak.example", phone: "+919000000601" },
    { role: "sales", name: "Sameera Khan", email: "sameera@kanak.example", phone: "+919000000602" },
    { role: "craftsman", name: "Arvind Chary", email: "arvind@kanak.example", phone: "+919000000603" },
    { role: "accounts", name: "Suresh Goud", email: "suresh@kanak.example", phone: "+919000000604" },
  ]);

  // The CAD views on Sneha's bridal set and Meghana's emerald necklace, for their approval pages.
  if (env.FILES) {
    const views: [string, string, Uint8Array][] = [
      [orderIds.sneha!, "bridal-set-necklace-v2.png", await necklaceView()],
      [orderIds.sneha!, "bridal-set-jhumkas-v2.png", await jhumkaView()],
      [orderIds.meghana!, "emerald-necklace-v1.png", await necklaceView()],
    ];
    const byOrder: Record<string, string[]> = {};
    for (const [order, name, bytes] of views) {
      const f = await saveFile(env, { name, type: "image/png", bytes, entity: "order", entity_id: order, by: U.owner });
      (byOrder[order] ??= []).push(f.id);
    }
    for (const [order, files] of Object.entries(byOrder)) {
      const rec = await env.DB.prepare("SELECT data FROM records WHERE id = ?").bind(order).first<{ data: string }>();
      const data = JSON.parse(rec!.data) as { design: Record<string, unknown> };
      await updateRec(env.DB, "order", order, { design: { ...data.design, files } }, { quiet: true });
    }
  }
}

function priceOf(s: JewellerySettings, p: Piece, rates: Rates) {
  return priceIt({ purity: p.purity, net: p.net ?? 0, rate: rates[p.purity], making: makingOf(s, p), wastage: p.wastage ?? s.wastage, stones: p.stones.map((x) => ({ type: x.type, count: x.count ?? 0, carat: x.carat, weight: x.weight, value: x.value ?? 0 })), hallmark: p.hallmarked ? { pieces: 1, each: s.hallmark } : null, gst: s.gst });
}

function huid(r: ReturnType<typeof rng>): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    const h = Array.from({ length: 6 }, () => chars[r.int(0, chars.length - 1)]).join("");
    if (/\d/.test(h) && /[A-Z]/.test(h)) return h;
  }
}

// ---------- Sample WhatsApp chats, through the real pipeline ----------

export const JEWELLERY_CHATS = {
  rate: { phone: "+919000099201", name: "Prakash Rao", text: "Hi, what is today's gold rate?" },
  photo: { phone: "+919000099202", name: "Ritika Agarwal", text: "Can you make this in 18K?" },
  ring: { phone: "+919000070005", name: "Divya Sharma", text: "Hi, is my ring resized?" },
  oldgold: { phone: "+919000099203", name: "Farhan Ali", text: "I have about 25 grams of old gold jewellery. How much will I get if I exchange it?" },
  price: { phone: "+919000099205", name: "Karthik Rao", text: "What will a 10 g 22K chain cost?" },
  hindi: { phone: "+919000099204", name: "", text: "आज 22 कैरेट सोने का भाव क्या है?" },
};

/** Today's rate, a photo of a necklace ("can you make this in 18K?"), a repair's status, old gold, a price and a Hindi question. */
export async function jewelleryChats(env: Env): Promise<void> {
  const c = JEWELLERY_CHATS;
  await handleInbound(env, { phone: c.rate.phone, name: c.rate.name, kind: "text", text: c.rate.text });
  await handleInbound(env, { phone: c.photo.phone, name: c.photo.name, kind: "image", text: c.photo.text, bytes: (await necklacePhoto()).buffer as ArrayBuffer, mime: "image/png", filename: "necklace.png" });
  await handleInbound(env, { phone: c.ring.phone, name: c.ring.name, kind: "text", text: c.ring.text });
  await handleInbound(env, { phone: c.oldgold.phone, name: c.oldgold.name, kind: "text", text: c.oldgold.text });
  await handleInbound(env, { phone: c.price.phone, name: c.price.name, kind: "text", text: c.price.text });
  await handleInbound(env, { phone: c.hindi.phone, name: c.hindi.name, kind: "text", text: c.hindi.text });
}
