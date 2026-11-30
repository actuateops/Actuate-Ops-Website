// Utsav Weddings & Events, Jaipur: a made-up event company with a price
// list, sixteen vendors, a pipeline of enquiries and proposals, an
// engagement happening tonight (run sheet and check-in), a three-day wedding
// in under three weeks (vendors, guests, RSVPs, payments), a corporate
// dealer meet next month and a birthday that's done and paid.

import { proposalTotals } from "../../shared/entities.ts";
import { addDays, minutesOf } from "../../shared/dates.ts";
import { invoiceTotals } from "../../shared/invoice.ts";
import { shortId } from "../../shared/schema.ts";
import { setSetting } from "../db.ts";
import { nowOf } from "../context.ts";
import type { Env } from "../env.ts";
import { Batch, Numberer, rng, seedUsers, stamp, type Rng } from "./kit.ts";
import { handleInbound } from "../assistant.ts";

const P = (rupees: number) => Math.round(rupees * 100);
const L = (lakh: number) => P(lakh * 100_000);
const U = { owner: "u_demo_owner", manager: "u_demo_manager", coord: "u_demo_coordinator", coord2: "u_demo_coordinator2" };

const VENDORS: [string, string, string, string][] = [
  ["Sheesh Mahal Gardens", "venue", "Jaipur", "Lawns for 800, rooms for 60. Wedding package from ₹7 lakh a day."],
  ["Amber Courtyard Hotel", "venue", "Jaipur", "Banquet for 250, terrace for 150."],
  ["Rajputana Convention Centre", "venue", "Jaipur", "Halls for 50 to 1,200, with AV."],
  ["Annapurna Caterers", "catering", "Jaipur", "Veg ₹1,400 to ₹2,200 a plate; Rajasthani and pan-Indian."],
  ["Spice Route Kitchens", "catering", "Jaipur", "Veg and non-veg, live counters. ₹1,800 to ₹3,000 a plate."],
  ["Gulmohar Decor Studio", "decor", "Jaipur", "Floral and theme decor. Mandap from ₹2.5 lakh."],
  ["Frame & Fable Studios", "photography", "Jaipur", "Photo and film, two cameras. ₹1.6 lakh a day."],
  ["DJ Kabir", "music_and_dj", "Jaipur", "DJ with sound for 500. ₹60,000 a night."],
  ["Lumen Sound & Light", "lighting_and_sound", "Jaipur", "Stage, truss and lighting. Quoted per event."],
  ["Pink City Travels", "transport", "Jaipur", "Tempo travellers, Innovas and vintage cars for the baraat."],
  ["Glow by Sana", "makeup", "Jaipur", "Bridal makeup ₹45,000; family ₹6,000 a person."],
  ["Kagaz Invites", "invitations", "Jaipur", "Printed and digital invitations, gift hampers."],
  ["Langa Folk Troupe", "entertainment", "Jodhpur", "Rajasthani folk music and dance, 8 artists."],
  ["Hotel Nahargarh View", "hotel", "Jaipur", "40 rooms near the venue. Group rate ₹5,500 a night."],
  ["Mehendi by Ruchi", "makeup", "Jaipur", "Bridal mehendi and artists for guests."],
  ["Royal Horse & Baraat Band", "entertainment", "Jaipur", "Ghodi, band and dhol for the baraat."],
];

const PRICE_LIST: [string, string, string, number, number][] = [
  ["Wedding planning and coordination fee", "planning_fee", "event", 250000, 0],
  ["Corporate event management fee", "planning_fee", "event", 175000, 0],
  ["Venue (lawn, per day)", "venue", "day", 750000, 640000],
  ["Banquet hall (per evening)", "venue", "evening", 250000, 210000],
  ["Vegetarian dinner (per plate)", "catering", "plate", 1800, 1450],
  ["High tea (per person)", "catering", "person", 650, 480],
  ["Live counters (set of four)", "catering", "lot", 90000, 70000],
  ["Mandap and stage decor", "decor", "lot", 325000, 255000],
  ["Floral entrance and pathway", "decor", "lot", 120000, 88000],
  ["Mehendi and haldi decor", "decor", "lot", 160000, 118000],
  ["Photography and film (per day)", "photography", "day", 180000, 150000],
  ["Drone coverage", "photography", "day", 30000, 22000],
  ["DJ with sound (per night)", "entertainment", "night", 75000, 60000],
  ["Folk troupe (8 artists)", "entertainment", "show", 75000, 55000],
  ["Stage lighting and truss", "entertainment", "lot", 140000, 110000],
  ["Guest transport (tempo traveller, per day)", "logistics", "vehicle", 7500, 6000],
  ["Vintage car for the baraat", "logistics", "lot", 35000, 26000],
  ["Hotel rooms (per night)", "logistics", "room", 6200, 5500],
  ["Hospitality desk and welcome kits", "logistics", "guest", 450, 320],
  ["Printed invitations with box", "other", "piece", 450, 310],
  ["Conference AV and LED wall", "entertainment", "day", 220000, 175000],
  ["Delegate kits", "other", "kit", 900, 640],
];

const FIRST = ["Aarav", "Vihaan", "Kabir", "Ishaan", "Arjun", "Reyansh", "Rohan", "Kunal", "Siddharth", "Nikhil", "Rahul", "Amit", "Varun", "Yash", "Manish", "Gaurav", "Ananya", "Diya", "Ishita", "Kavya", "Meera", "Riya", "Saanvi", "Tanya", "Neha", "Pooja", "Sneha", "Shreya", "Aditi", "Nidhi", "Kritika", "Sonal"];
const LAST = ["Agarwal", "Sharma", "Jain", "Gupta", "Khandelwal", "Mathur", "Rathore", "Shekhawat", "Singhal", "Maheshwari", "Bansal", "Mittal", "Saxena", "Kapoor", "Malhotra", "Bhatia", "Verma", "Chaturvedi", "Joshi", "Goyal"];

function guests(r: Rng, b: Batch, eventId: string, n: number, sides: string[], o: { yes: number; maybe: number; no: number; phoneFrom: number; functions?: string[]; rooms?: number; checkedIn?: (i: number) => string | null }) {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const name = `${r.pick(FIRST)} ${r.pick(LAST)}`;
    const roll = r.next();
    const status = roll < o.yes ? "yes" : roll < o.yes + o.maybe ? "maybe" : roll < o.yes + o.maybe + o.no ? "no" : "invited";
    const pax = r.weighted([[1, 3], [2, 5], [3, 2], [4, 2], [5, 1]]);
    const outOfTown = o.rooms ? i < o.rooms : false;
    const at = o.checkedIn?.(i);
    out.push(
      b.add("guest", {
        event_id: eventId,
        name: pax > 1 && r.chance(0.6) ? `${name} and family` : name,
        phone: r.chance(0.85) ? `+9190000${String(o.phoneFrom + i).padStart(5, "0")}` : "",
        side: r.pick(sides).toLowerCase().replace(/[^a-z0-9]+/g, "_"),
        pax,
        functions: o.functions ?? null,
        room: outOfTown && status === "yes" ? `${r.int(1, 4)}${String(r.int(1, 20)).padStart(2, "0")}` : "",
        pickup: outOfTown && r.chance(0.5),
        dietary: r.weighted([["vegetarian", 6], ["jain", 2], ["non_vegetarian", 1], ["no_onion_or_garlic", 1]]),
        checked_in: at && status === "yes" ? { event: at } : null,
        status,
      }),
    );
  }
  return out;
}

export async function seedEvents(env: Env): Promise<void> {
  const r = rng(20_261_212);
  const now = nowOf(env);
  const today = now.date;
  const d = (n: number) => addDays(today, n);
  const b = new Batch();
  const num = new Numberer();

  await setSetting(env.DB, "business", {
    legal_name: "Utsav Weddings & Events LLP",
    phone: "+919000000300",
    email: "hello@utsav.example",
    address: "B-12, Bhawani Singh Road, C-Scheme, Jaipur 302001",
    city: "Jaipur",
    gstin: "08AAJFU4821K1ZQ",
    upi: "utsav.demo@examplebank",
    website: "",
    review_link: "",
  });
  await setSetting(env.DB, "ai", { modes: { enquiries: "assisted", rsvp: "auto", reminders: "assisted" } });

  // Vendors and the price list
  const vendor: Record<string, string> = {};
  for (const [name, category, city, rates] of VENDORS) {
    vendor[name] = b.add("vendor", { name, category, city, rates, contact: `${r.pick(FIRST)} ${r.pick(LAST)}`, phone: `+9190000${String(31_001 + Object.keys(vendor).length).padStart(5, "0")}`, rating: r.weighted([["5", 3], ["4", 4], ["3", 1]]), upi: "" });
  }
  const pkg: Record<string, { name: string; section: string; unit: string; price: number; cost: number }> = {};
  for (const [name, section, unit, price, cost] of PRICE_LIST) {
    b.add("package", { name, section, unit, price: P(price), cost: P(cost) });
    pkg[name] = { name, section, unit, price: P(price), cost: P(cost) };
  }
  const line = (name: string, qty: number, label?: string) => {
    const p = pkg[name]!;
    return { id: shortId(), section: p.section.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()), desc: label ?? p.name, qty, unit: p.unit, cost: p.cost, price: p.price };
  };

  // Customers
  const cust = {
    ishita: b.add("customer", { name: "Ishita Agarwal", phone: "+919000030001", email: "ishita@agarwal.example", address: "Malviya Nagar, Jaipur" }),
    tanvi: b.add("customer", { name: "Tanvi Khandelwal", phone: "+919000030002", email: "tanvi@khandelwal.example", address: "Vaishali Nagar, Jaipur" }),
    zentrix: b.add("customer", { name: "Zentrix Appliances Ltd", phone: "+919000030003", email: "events@zentrix.example", company: "Zentrix Appliances Ltd", gstin: "08AABCZ3149M1Z2", address: "Sitapura Industrial Area, Jaipur" }),
    meera: b.add("customer", { name: "Rohit Agarwal", phone: "+919000030004", email: "rohit@agarwal.example", address: "C-Scheme, Jaipur" }),
  };

  // Events
  const fn = (name: string, date: string, start: string, end: string, venue: string) => ({ id: shortId(), name, date, start, end, venue });
  const wFns = [fn("Mehendi", d(18), "16:00", "20:00", "Poolside lawn"), fn("Sangeet", d(18), "20:30", "23:59", "Main lawn"), fn("Haldi", d(19), "10:00", "13:00", "Courtyard"), fn("Wedding", d(19), "19:00", "23:59", "Main lawn"), fn("Reception", d(20), "19:30", "23:30", "Main lawn")];
  const wedding = b.add("event", { name: "Ishita & Kabir's wedding", customer_id: cust.ishita, customer_name: "Ishita Agarwal", type: "wedding", start: d(18), end: d(20), city: "Jaipur", venue: "Sheesh Mahal Gardens", guests: 350, budget: L(65), functions: wFns, owner: U.manager, status: "confirmed", notes: "Bride's family from Jaipur, groom's from Mumbai (about 120 guests flying in)." });
  const eFns = [fn("Engagement", today, "18:00", "23:00", "Terrace and banquet")];
  const engagement = b.add("event", { name: "Tanvi & Arjun's engagement", customer_id: cust.tanvi, customer_name: "Tanvi Khandelwal", type: "engagement", start: today, end: today, city: "Jaipur", venue: "Amber Courtyard Hotel", guests: 130, budget: L(9), functions: eFns, owner: U.coord, status: "live" });
  const zFns = [fn("Dealer conference", d(40), "10:00", "17:30", "Hall A"), fn("Awards night", d(40), "19:30", "23:00", "Lawn"), fn("Product showcase", d(41), "10:00", "14:00", "Hall B")];
  const zentrix = b.add("event", { name: "Zentrix Dealer Meet 2026", customer_id: cust.zentrix, customer_name: "Zentrix Appliances Ltd", type: "conference", start: d(40), end: d(41), city: "Jaipur", venue: "Rajputana Convention Centre", guests: 220, budget: L(28), functions: zFns, owner: U.owner, status: "confirmed" });
  const bday = b.add("event", { name: "Meera Agarwal's 60th birthday", customer_id: cust.meera, customer_name: "Rohit Agarwal", type: "birthday", start: d(-20), end: d(-20), city: "Jaipur", venue: "Amber Courtyard Hotel", guests: 90, budget: L(7), functions: [fn("Dinner", d(-20), "19:30", "23:30", "Banquet")], owner: U.coord2, status: "completed" });

  // Enquiries through to proposals
  const enq = (name: string, phone: string, type: string, date: string, city: string, guests: number, budget: number, source: string, status: string, message: string, o: { follow?: string; owner?: string; lost?: string; ago?: number } = {}) =>
    b.add("enquiry", { name, phone, event_type: type, date, city, guests, budget: L(budget), source, status, message, follow_up: o.follow ?? "", owner: o.owner ?? U.manager, lost_reason: o.lost ?? "" }, { at: stamp(d(-(o.ago ?? 5))) });
  const eIshita = enq("Ishita Agarwal", "+919000030001", "wedding", d(18), "Jaipur", 350, 65, "referral", "won", "Wedding in Jaipur, three days, about 350 guests.", { ago: 120 });
  const eTanvi = enq("Tanvi Khandelwal", "+919000030002", "engagement", today, "Jaipur", 130, 9, "instagram", "won", "Engagement dinner for 130.", { ago: 60, owner: U.coord });
  const eZentrix = enq("Zentrix Appliances Ltd", "+919000030003", "conference", d(40), "Jaipur", 220, 28, "phone", "won", "Two-day dealer meet with an awards night.", { ago: 75, owner: U.owner });
  enq("Rohit Agarwal", "+919000030004", "birthday", d(-20), "Jaipur", 90, 7, "referral", "won", "60th birthday dinner for my mother.", { ago: 90 });
  const eAnjali = enq("Anjali Mathur", "+919000032001", "wedding", d(96), "Udaipur", 250, 45, "wedding_portal", "proposal", "Destination wedding in Udaipur, Feb or early March. 250 guests. Looking for full planning.", { follow: today, ago: 12 });
  const eKunal = enq("Kunal Singhal", "+919000032002", "reception", d(64), "Jaipur", 400, 22, "whatsapp", "proposal", "Reception for 400 at a lawn in Jaipur.", { follow: d(2), ago: 9 });
  enq("Deepika Rathore", "+919000032003", "wedding", d(140), "Jaipur", 500, 80, "instagram", "contacted", "Royal theme wedding for 500, budget around 80 lakh.", { follow: today, ago: 4 });
  enq("Saxena Infotech", "+919000032004", "corporate", d(30), "Jaipur", 120, 6, "website", "contacted", "Annual day with dinner and a DJ for 120 employees.", { follow: d(1), ago: 3, owner: U.owner });
  enq("Neeraj Goyal", "+919000032005", "social", d(25), "Jaipur", 80, 3, "phone", "new", "25th anniversary party for my parents, about 80 people.", { follow: today, ago: 1 });
  enq("Pallavi Jain", "+919000032006", "wedding", d(200), "Jodhpur", 300, 50, "wedding_portal", "new", "Wedding at a fort in Jodhpur next winter.", { follow: d(1), ago: 0 });
  enq("Mohit Bansal", "+919000032007", "birthday", d(16), "Jaipur", 60, 2, "instagram", "new", "Kids birthday party, circus theme.", { follow: today, ago: 0 });
  enq("Ritika Malhotra", "+919000032008", "wedding", d(70), "Jaipur", 200, 18, "referral", "lost", "Wedding for 200.", { lost: "Went with a cheaper planner", ago: 40 });
  enq("Abhinav Mittal", "+919000032009", "corporate", d(10), "Jaipur", 60, 4, "website", "lost", "Offsite for 60 with team activities.", { lost: "Dates moved to next year", ago: 30 });

  // Proposals
  const prop = (o: { enquiry: string; event?: string; customer: string; title: string; type: string; date: string; guests: number; items: ReturnType<typeof line>[]; status: string; discount?: number; ago: number; accepted?: string }) => {
    const date = d(-o.ago);
    return b.add("proposal", {
      number: num.next("PR", date),
      enquiry_id: o.enquiry,
      event_id: o.event ?? "",
      customer_name: o.customer,
      title: o.title,
      event_type: o.type,
      date: o.date,
      guests: o.guests,
      items: o.items,
      discount: P(o.discount ?? 0),
      tax: 18,
      terms: "30% on booking, 50% a month before, the balance three days before the first function. Vendor prices are held for 15 days. Cancellation charges as per vendor terms.",
      valid_until: addDays(date, 15),
      accepted_name: o.accepted ?? "",
      accepted_at: o.accepted ? stamp(addDays(date, 3), "21:10") : "",
      status: o.status,
    });
  };
  const wItems = [
    line("Wedding planning and coordination fee", 1),
    line("Venue (lawn, per day)", 3, "Sheesh Mahal Gardens (3 days)"),
    line("Vegetarian dinner (per plate)", 1000, "Dinners across sangeet, wedding and reception"),
    line("High tea (per person)", 300, "Haldi brunch and high tea"),
    line("Live counters (set of four)", 2),
    line("Mandap and stage decor", 1),
    line("Mehendi and haldi decor", 1),
    line("Floral entrance and pathway", 2),
    line("Photography and film (per day)", 3),
    line("DJ with sound (per night)", 2),
    line("Folk troupe (8 artists)", 1),
    line("Stage lighting and truss", 1),
    line("Guest transport (tempo traveller, per day)", 12),
    line("Vintage car for the baraat", 1),
    line("Hospitality desk and welcome kits", 120),
    line("Printed invitations with box", 250),
  ];
  prop({ enquiry: eIshita, event: wedding, customer: "Ishita Agarwal", title: "Ishita & Kabir's wedding", type: "wedding", date: d(18), guests: 350, items: wItems, status: "accepted", discount: 150000, ago: 100, accepted: "Ishita Agarwal" });
  const eItems = [line("Banquet hall (per evening)", 1, "Amber Courtyard terrace and banquet"), line("Vegetarian dinner (per plate)", 130), line("Floral entrance and pathway", 1), line("DJ with sound (per night)", 1), line("Photography and film (per day)", 1), line("Wedding planning and coordination fee", 1, "Planning and coordination")];
  eItems[eItems.length - 1]!.price = P(90000);
  prop({ enquiry: eTanvi, event: engagement, customer: "Tanvi Khandelwal", title: "Tanvi & Arjun's engagement", type: "engagement", date: today, guests: 130, items: eItems, status: "accepted", ago: 50, accepted: "Tanvi Khandelwal" });
  const zItems = [line("Corporate event management fee", 1), line("Conference AV and LED wall", 2), line("Vegetarian dinner (per plate)", 230, "Awards night dinner"), line("High tea (per person)", 440, "Tea and lunch, two days"), line("Delegate kits", 220), line("Stage lighting and truss", 1), line("Hotel rooms (per night)", 90), line("Guest transport (tempo traveller, per day)", 8)];
  prop({ enquiry: eZentrix, event: zentrix, customer: "Zentrix Appliances Ltd", title: "Zentrix Dealer Meet 2026", type: "conference", date: d(40), guests: 220, items: zItems, status: "accepted", ago: 60, accepted: "Shalini Verma, Zentrix" });
  prop({ enquiry: eAnjali, customer: "Anjali Mathur", title: "Anjali's wedding in Udaipur", type: "wedding", date: d(96), guests: 250, items: [line("Wedding planning and coordination fee", 1), line("Venue (lawn, per day)", 2), line("Vegetarian dinner (per plate)", 700), line("Mandap and stage decor", 1), line("Photography and film (per day)", 2), line("Hotel rooms (per night)", 120)], status: "sent", ago: 6 });
  prop({ enquiry: eKunal, customer: "Kunal Singhal", title: "Kunal's reception", type: "reception", date: d(64), guests: 400, items: [line("Venue (lawn, per day)", 1), line("Vegetarian dinner (per plate)", 400), line("Mandap and stage decor", 1, "Stage decor"), line("DJ with sound (per night)", 1)], status: "draft", ago: 1 });

  // Vendor bookings, payments made and the customer's invoices
  const booking = (event: string, v: string, service: string, amount: number, paidPct: number, due: string, status = "confirmed") => {
    const amt = P(amount);
    const paid = Math.round((amt * paidPct) / 100 / 10000) * 10000;
    const id = b.add("booking", { event_id: event, vendor_id: vendor[v]!, vendor_name: v, service, amount: amt, paid, due_on: due, status: paid >= amt ? "paid" : status });
    if (paid > 0) b.add("payout", { booking_id: id, event_id: event, vendor_name: v, date: d(-r.int(5, 60)), amount: paid, mode: r.weighted([["bank", 6], ["upi", 3], ["cash", 1]]), reference: r.digits(10) });
    return id;
  };
  booking(wedding, "Sheesh Mahal Gardens", "Venue, 3 days", 2_050_000, 50, d(11));
  booking(wedding, "Annapurna Caterers", "Catering", 1_680_000, 30, d(15));
  booking(wedding, "Gulmohar Decor Studio", "Decor for all functions", 640_000, 40, d(14));
  booking(wedding, "Frame & Fable Studios", "Photo and film", 450_000, 25, d(20));
  booking(wedding, "DJ Kabir", "Sangeet and reception DJ", 120_000, 20, d(18));
  booking(wedding, "Lumen Sound & Light", "Stage lighting", 110_000, 0, d(17), "booked");
  booking(wedding, "Pink City Travels", "Guest transport and baraat car", 98_000, 0, d(20), "booked");
  booking(wedding, "Glow by Sana", "Bridal and family makeup", 85_000, 30, d(18));
  booking(wedding, "Kagaz Invites", "Invitations", 77_500, 100, d(-30));
  booking(wedding, "Langa Folk Troupe", "Folk music at the sangeet", 55_000, 0, d(18), "booked");
  booking(wedding, "Hotel Nahargarh View", "40 rooms for 2 nights", 440_000, 50, d(16));
  booking(engagement, "Amber Courtyard Hotel", "Terrace, banquet and dinner", 410_000, 70, today);
  booking(engagement, "Gulmohar Decor Studio", "Floral decor", 88_000, 100, d(-2));
  booking(engagement, "DJ Kabir", "DJ", 60_000, 50, today);
  booking(engagement, "Frame & Fable Studios", "Photography", 150_000, 30, d(7));
  booking(zentrix, "Rajputana Convention Centre", "Halls and lawn, 2 days", 720_000, 30, d(30));
  booking(zentrix, "Lumen Sound & Light", "AV, LED wall and stage", 460_000, 0, d(35), "booked");
  booking(zentrix, "Spice Route Kitchens", "Meals and awards dinner", 640_000, 0, d(36), "booked");
  booking(bday, "Amber Courtyard Hotel", "Banquet and dinner", 260_000, 100, d(-20));
  booking(bday, "Gulmohar Decor Studio", "Decor", 95_000, 100, d(-20));
  booking(bday, "Langa Folk Troupe", "Folk performance", 55_000, 100, d(-20));
  booking(bday, "Frame & Fable Studios", "Photography", 80_000, 100, d(-20));

  const invoice = (event: string, customer: string, cname: string, phone: string, gstin: string, label: string, taxable: number, date: string, due: string, paidAll: boolean | "draft") => {
    const items = [{ desc: label, hsn: "998596", qty: 1, rate: taxable, tax: 18 }];
    const total = invoiceTotals(items).total;
    if (paidAll === "draft") {
      b.add("invoice", { party_entity: "customer", party_id: customer, party_name: cname, party_phone: phone, party_gstin: gstin, link_id: event, date: due, due_date: due, items, discount: 0, paid: 0, status: "draft" });
      return;
    }
    const id = b.add("invoice", { number: num.next("INV", date), party_entity: "customer", party_id: customer, party_name: cname, party_phone: phone, party_gstin: gstin, link_id: event, date, due_date: due, items, discount: 0, paid: paidAll ? total : 0, status: paidAll ? "paid" : "issued" }, { at: stamp(date, "12:00") });
    if (paidAll) b.add("payment", { receipt: num.next("RCT", addDays(date, 2) > today ? today : addDays(date, 2)), invoice_id: id, party_id: customer, party_name: cname, date: addDays(date, 2) > today ? today : addDays(date, 2), amount: total, mode: "bank", reference: r.digits(12) });
  };
  const share = (propItems: typeof wItems, discount: number, pct: number) => Math.round((proposalTotals({ items: propItems, discount: P(discount), tax: 18 }).taxable * pct) / 100);
  // Birthday: all paid (in date order so the numbers run in sequence)
  const bdayTaxable = P(640000);
  invoice(bday, cust.meera, "Rohit Agarwal", "+919000030004", "", "Advance (50%) for Meera Agarwal's 60th birthday", bdayTaxable / 2, d(-55), d(-55), true);
  invoice(wedding, cust.ishita, "Ishita Agarwal", "+919000030001", "", "Advance on booking (30%) for Ishita & Kabir's wedding", share(wItems, 150000, 30), d(-97), d(-97), true);
  invoice(zentrix, cust.zentrix, "Zentrix Appliances Ltd", "+919000030003", "08AABCZ3149M1Z2", "Advance on booking (30%) for Zentrix Dealer Meet 2026", share(zItems, 0, 30), d(-57), d(-57), true);
  invoice(engagement, cust.tanvi, "Tanvi Khandelwal", "+919000030002", "", "Advance on booking (50%) for Tanvi & Arjun's engagement", share(eItems, 0, 50), d(-48), d(-48), true);
  invoice(bday, cust.meera, "Rohit Agarwal", "+919000030004", "", "Balance (50%) for Meera Agarwal's 60th birthday", bdayTaxable / 2, d(-23), d(-21), true);
  invoice(engagement, cust.tanvi, "Tanvi Khandelwal", "+919000030002", "", "Balance (50%) for Tanvi & Arjun's engagement", share(eItems, 0, 50), d(-6), d(-3), false);
  invoice(wedding, cust.ishita, "Ishita Agarwal", "+919000030001", "", "Second payment (50%) for Ishita & Kabir's wedding", share(wItems, 150000, 50), d(-10), d(3), false);
  invoice(wedding, cust.ishita, "Ishita Agarwal", "+919000030001", "", "Balance (20%) for Ishita & Kabir's wedding", share(wItems, 150000, 20), d(15), d(15), "draft");
  invoice(zentrix, cust.zentrix, "Zentrix Appliances Ltd", "+919000030003", "08AABCZ3149M1Z2", "Second payment (50%) for Zentrix Dealer Meet 2026", share(zItems, 0, 50), d(10), d(10), "draft");
  b.add("expense", { event_id: bday, date: d(-20), category: "food_for_staff", amount: P(6400), note: "Dinner for the crew" });
  b.add("expense", { event_id: bday, date: d(-21), category: "material", amount: P(11800), note: "Props and signage" });
  b.add("expense", { event_id: engagement, date: d(-1), category: "printing", amount: P(4200), note: "Welcome boards and table cards" });
  b.add("expense", { event_id: wedding, date: d(-14), category: "travel", amount: P(18500), note: "Recce trip to the venue with the family" });

  // Guests: the engagement (tonight) and the wedding
  const started = minutesOf(now.time) >= minutesOf("18:15");
  guests(r, b, engagement, 58, ["Family", "Friends", "Bride's side", "Groom's side"], { yes: 0.82, maybe: 0.06, no: 0.06, phoneFrom: 40_001, checkedIn: (i) => (started && i % 3 !== 0 ? `${today}T18:${String(10 + (i % 40)).padStart(2, "0")}` : null) });
  guests(r, b, wedding, 140, ["Bride's side", "Groom's side", "Family", "Friends", "VIP"], { yes: 0.55, maybe: 0.1, no: 0.07, phoneFrom: 41_001, rooms: 45 });

  // Run sheets
  const run = (event: string, at: string, title: string, owner: string, v?: string) => b.add("runsheet", { event_id: event, at, title, owner, vendor_id: v ? vendor[v] : "", done: at < now.at });
  run(engagement, `${today}T13:00`, "Decor team arrives, floral entrance and stage", "Pooja", "Gulmohar Decor Studio");
  run(engagement, `${today}T15:30`, "Sound check with DJ Kabir", "Imran", "DJ Kabir");
  run(engagement, `${today}T16:30`, "Tasting and final count with the banquet manager", "Pooja", "Amber Courtyard Hotel");
  run(engagement, `${today}T17:30`, "Photographers in place; welcome desk open", "Imran", "Frame & Fable Studios");
  run(engagement, `${today}T18:00`, "Guests arrive: check-in at the welcome desk", "Pooja");
  run(engagement, `${today}T19:15`, "Ring ceremony on stage", "Pooja");
  run(engagement, `${today}T19:45`, "Dinner opens", "Imran", "Amber Courtyard Hotel");
  run(engagement, `${today}T21:00`, "DJ and dance floor", "Imran", "DJ Kabir");
  run(engagement, `${today}T22:45`, "Send-off; settle the balance with the hotel", "Pooja", "Amber Courtyard Hotel");
  run(wedding, `${d(18)}T09:00`, "Decor set-up starts at Sheesh Mahal Gardens", "Aditya", "Gulmohar Decor Studio");
  run(wedding, `${d(18)}T12:00`, "Hotel check-in desk for the groom's family", "Imran", "Hotel Nahargarh View");
  run(wedding, `${d(18)}T16:00`, "Mehendi begins", "Pooja");
  run(wedding, `${d(18)}T20:30`, "Sangeet: family performances, then DJ", "Aditya", "DJ Kabir");
  run(wedding, `${d(19)}T10:00`, "Haldi brunch", "Pooja", "Annapurna Caterers");
  run(wedding, `${d(19)}T18:00`, "Baraat leaves the hotel with the band", "Imran", "Royal Horse & Baraat Band");
  run(wedding, `${d(19)}T19:30`, "Varmala, then pheras at the mandap", "Aditya");
  run(wedding, `${d(20)}T19:30`, "Reception and dinner", "Aditya", "Annapurna Caterers");

  // Planning tasks for the wedding
  const tasks: [string, number, string, string][] = [
    ["Final guest count to the caterer", 8, U.manager, "todo"],
    ["Rooming list to Hotel Nahargarh View", 6, U.coord, "doing"],
    ["Confirm the baraat band and ghodi", 4, U.coord2, "todo"],
    ["Menu tasting with the family", 2, U.manager, "todo"],
    ["Mandap design sign-off", -3, U.manager, "done"],
    ["Airport pick-up schedule for the groom's family", 12, U.coord2, "todo"],
    ["Collect the second payment", 3, U.owner, "waiting"],
    ["Sangeet rehearsal slots", 10, U.coord, "todo"],
    ["Welcome kits ordered", -5, U.coord, "done"],
    ["Backup generator confirmed with the venue", 9, U.manager, "review"],
  ];
  for (const [title, due, who, status] of tasks) b.add("task", { title, parent_entity: "event", parent_id: wedding, parent_name: "Ishita & Kabir's wedding", due: d(due), assignee: who, priority: due < 5 ? "high" : "normal", status, details: "", checklist: [] });

  await b.save(env.DB);
  await num.save(env.DB);
  await seedUsers(env.DB, [
    { role: "owner", name: "Rhea Kapoor", email: "rhea@utsav.example", phone: "+919000000301" },
    { role: "manager", name: "Aditya Singh Rathore", email: "aditya@utsav.example", phone: "+919000000302" },
    { role: "coordinator", name: "Pooja Sharma", email: "pooja@utsav.example", phone: "+919000000303" },
    { role: "coordinator", name: "Imran Qureshi", email: "imran@utsav.example", phone: "+919000000304" },
  ]);
}

export const EVENTS_CHATS = [
  { phone: "+919000099101", name: "Neha Bhatia", text: "Hi, I'm Neha. Looking for a planner for my sister's wedding in Jaipur on 14 Feb, around 300 guests, budget 40 lakh. Can we talk?" },
  { phone: "+919000041003", name: "", text: "Yes we will come, 3 of us" },
  { phone: "+919000041007", name: "", text: "Can you send the venue location? Is there parking?" },
];

/** The sample chats: a new enquiry, and two wedding guests replying to their invitation. */
export async function eventsChats(env: Env): Promise<void> {
  await handleInbound(env, { phone: EVENTS_CHATS[0]!.phone, name: EVENTS_CHATS[0]!.name, kind: "text", text: EVENTS_CHATS[0]!.text });
  const invited = await env.DB.prepare(
    "SELECT g.id, json_extract(g.data, '$.phone') AS phone, g.title AS name FROM records g JOIN records e ON e.id = g.parent_id WHERE g.entity = 'guest' AND e.entity = 'event' AND e.title LIKE '%wedding%' AND g.status = 'invited' AND json_extract(g.data, '$.phone') != '' ORDER BY g.title LIMIT 2",
  ).all<{ id: string; phone: string; name: string }>();
  for (const [i, g] of invited.results.entries()) await handleInbound(env, { phone: g.phone, name: g.name, kind: "text", text: EVENTS_CHATS[i + 1]!.text });
}
