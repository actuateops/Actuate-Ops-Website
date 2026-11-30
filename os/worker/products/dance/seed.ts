// Laya Dance Studio, Bandra West, Mumbai: a made-up studio. Tanvi Shah and
// four instructors, two rooms, nine batches from Bollywood kids to early
// dance fitness, about 120 students (children with their parents'
// contacts, brothers and sisters, adults and couples), four weeks of roll
// calls with make-ups, three months of fees with a few overdue, this
// week's free trials, Rang (the annual show) and a competition with
// costume fees, sangeet and first dance bookings, private lessons, studio
// hire, grade exams, practice notes, the website's content and sample
// WhatsApp chats run through the real pipeline. Every date is relative to
// today, so the demo is always current.

import { addDays, addMonths, daysBetween, formatDate, lastDayOfMonth, minutesOf, weekdayKey, type Weekday } from "../../../shared/dates.ts";
import { invoiceTotals } from "../../../shared/invoice.ts";
import { shortId } from "../../../shared/schema.ts";
import type { SiteContent } from "../../../shared/site.ts";
import { setSetting } from "../../db.ts";
import { nowOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { Batch as Records, Numberer, rng, seedUsers, stamp } from "../../seed/kit.ts";
import { handleInbound } from "../../assistant.ts";
import { DANCE_WEAR } from "./site.ts";
import type { DanceSettings } from "./core.ts";

const P = (rupees: number) => Math.round(rupees * 100);
const U = { owner: "u_demo_owner", arjun: "u_demo_instructor", riya: "u_demo_frontdesk", radhika: "u_demo_instructor2", smita: "u_demo_instructor3", karan: "u_demo_instructor4" };

/** The demo's sample chats: a parent asking about a class, an absence, a sangeet enquiry, a fee question and a Hindi question. */
export const DANCE_CHATS = {
  newParent: { phone: "+919000098101", name: "Neha Kapoor", text: "Hi, do you have Bollywood classes for my 7 year old daughter? After school on weekdays would be best." },
  absent: { text: "Aarav can't come today, he has a fever" },
  sangeet: { phone: "+919000098102", name: "Ritika Bhatia" },
  fees: { text: "Hi, how much do we owe for this month? Can I pay by UPI?" },
  hindi: { phone: "+919000098103", name: "Sunita Joshi", text: "मेरी 8 साल की बेटी के लिए कथक क्लास है क्या?" },
};

/** Phones of the demo families the chats come from. */
export const PHONES = { mehta: "+919000051001", kulkarni: "+919000051002" };

const SETTINGS = (today: string): DanceSettings => {
  const next = (mmdd: string) => (`${today.slice(0, 4)}-${mmdd}` >= today ? `${today.slice(0, 4)}-${mmdd}` : `${Number(today.slice(0, 4)) + 1}-${mmdd}`);
  const polish = addDays(today, 10);
  const holidays = [
    { date: next("12-25"), end: next("12-25"), name: "Christmas" },
    { date: next("01-01"), end: next("01-01"), name: "New Year's Day" },
    { date: next("01-26"), end: next("01-26"), name: "Republic Day" },
    { date: polish, end: polish, name: "floor polishing" },
  ].sort((a, b) => a.date.localeCompare(b.date));
  return {
    rooms: [
      { id: "a", name: "Studio A", about: "the big room", capacity: 30, hire_rate: P(1200) },
      { id: "b", name: "Studio B", about: "the small room", capacity: 14, hire_rate: P(800) },
    ],
    styles: [
      { id: "bollywood", label: "Bollywood", classical: false },
      { id: "bharatanatyam", label: "Bharatanatyam", classical: true },
      { id: "kathak", label: "Kathak", classical: true },
      { id: "hip_hop", label: "Hip-hop", classical: false },
      { id: "contemporary", label: "Contemporary", classical: false },
      { id: "salsa", label: "Salsa", classical: false },
      { id: "dance_fitness", label: "Dance fitness", classical: false },
    ],
    levels: [
      { id: "beginners", label: "Beginners" },
      { id: "intermediate", label: "Intermediate" },
      { id: "advanced", label: "Advanced" },
      { id: "open", label: "All levels" },
    ],
    hours: { mon: [["07:00", "21:30"]], tue: [["07:00", "21:30"]], wed: [["07:00", "21:30"]], thu: [["07:00", "21:30"]], fri: [["07:00", "21:30"]], sat: [["07:00", "21:30"]], sun: [["09:00", "13:00"]] },
    holidays,
    makeup: { enabled: true, window: "month", absent_earns: true, age_leeway: 1, per_month: 4 },
    fees: { invoice_day: 1, due_day: 5, reminders: [1, 7], registration: P(1000), registration_note: "with a studio T-shirt", sibling_pct: 10, tax: 0, hsn: "" },
    payouts: { basis: "per_class", per_class: P(800), share_pct: 45, extras: true },
    choreo: {
      packages: [
        { id: "sangeet", name: "Sangeet", kind: "sangeet", songs: 4, sessions: 6, price: P(25000), about: "Up to 4 songs and 6 sessions, at your home or the studio" },
        { id: "first_dance", name: "Couple's first dance", kind: "first_dance", songs: 1, sessions: 4, price: P(12000), about: "One song and 4 sessions, at your home or the studio" },
      ],
      extra_song: P(5000),
      extra_session: P(3000),
      note: "",
    },
    private_rate: P(1500),
    trials: { online: true },
    birthdays: true,
  };
};

const GIRLS = ["Aadhya", "Anaya", "Diya", "Ira", "Kiara", "Myra", "Navya", "Pari", "Saanvi", "Siya", "Tara", "Zara", "Aditi", "Avni", "Ishita", "Khushi", "Mahi", "Prisha", "Rhea", "Sara", "Vanya", "Mira", "Inaya", "Alisha", "Naira", "Ahana", "Jiya", "Meher", "Anvi", "Riddhi"];
const BOYS = ["Aarav", "Ayaan", "Dhruv", "Ishaan", "Kabir", "Krish", "Reyansh", "Rohan", "Vihaan", "Vivaan", "Yash", "Atharv", "Advait", "Neil", "Om", "Parth", "Shaurya", "Veer", "Zayan", "Aryan", "Kunal", "Nikhil", "Sahil", "Dev"];
const WOMEN = ["Neha", "Pooja", "Sneha", "Priyanka", "Shruti", "Kavita", "Anjali", "Meera", "Nandini", "Rashmi", "Swati", "Tanya", "Ritu", "Divya", "Aparna", "Sonal", "Amruta", "Farah", "Leena", "Gauri", "Nisha", "Payal", "Ruchi", "Simran", "Trisha"];
const MEN = ["Rahul", "Rohit", "Amit", "Vikram", "Siddharth", "Varun", "Karthik", "Aditya", "Sameer", "Manish", "Gaurav", "Akash", "Nitin", "Sanjay", "Hemant", "Imran", "Jayesh", "Ketan", "Mihir", "Pranav"];
const LAST = ["Mehta", "Kulkarni", "Desai", "Patel", "Joshi", "Deshpande", "Sawant", "Naik", "Kapoor", "Khanna", "Bhatia", "Sethi", "Chopra", "Nair", "Menon", "Pillai", "Rao", "Reddy", "D'Souza", "Pereira", "Rodrigues", "Pinto", "Gomes", "Irani", "Mistry", "Bharucha", "Shaikh", "Khan", "Qureshi", "Ansari", "Gupta", "Agarwal", "Jain", "Thakkar", "Parekh", "Vora", "Lalwani", "Advani", "Wadhwa", "Kamath", "Shetty", "Gokhale", "Bapat", "Chitnis"];
const MEDICAL = ["Mild asthma: keeps an inhaler in her bag.", "Peanut allergy.", "Recovering from a sprained left ankle; no jumps for two weeks.", "Wears glasses; sports band for class.", "Asthma: inhaler with the front desk.", "Knee surgery in 2025; low-impact moves only."];

interface Kid {
  id: string;
  name: string;
  age: number;
  dob: string;
  guardian: string;
  relation: string;
  phone: string;
  batches: string[];
  start: string;
  status: string;
  medical: string;
  size: string;
  wishes: boolean;
  source: string;
  lang: string;
  email: string;
  emergency: [string, string];
}

export async function seedDance(env: Env): Promise<void> {
  const r = rng(20_270_314);
  const now = nowOf(env);
  const today = now.date;
  const d = (n: number) => addDays(today, n);
  const month = today.slice(0, 7);
  const rec = new Records();
  const num = new Numberer();
  const s = SETTINGS(today);

  await setSetting(env.DB, "business", {
    legal_name: "Laya Dance Studio",
    phone: "+919000000500",
    email: "hello@laya.example",
    address: "1st floor, Sea Breeze Arcade, Hill Road, Bandra West, Mumbai 400050",
    city: "Mumbai",
    gstin: "",
    upi: "laya.demo@examplebank",
    website: "",
    review_link: "",
  });
  await setSetting(env.DB, "ai", { modes: { replies: "assisted", fees: "assisted", reminders: "auto" } });
  await setSetting(env.DB, "dance", s);

  // ---------- Instructors and plans ----------
  const ins = {
    tanvi: rec.add("instructor", { name: "Tanvi Shah", user_id: U.owner, phone: "+919000000501", styles: ["bollywood", "contemporary"], bio: "Tanvi started Laya in 2014. She teaches the kids, juniors and adults Bollywood batches, and contemporary for 16 and up, and choreographs the studio's sangeets.", pay_basis: "none", on_site: true, status: "active" }),
    arjun: rec.add("instructor", { name: "Arjun Fernandes", user_id: U.arjun, phone: "+919000000504", styles: ["hip_hop", "dance_fitness"], bio: "Arjun has danced with crews across Mumbai for ten years. He runs the early-morning dance fitness classes, and his hip-hop crew competes every year.", pay_basis: "default", per_class: P(700), on_site: true, status: "active" }),
    radhika: rec.add("instructor", { name: "Radhika Iyer", user_id: U.radhika, phone: "+919000000502", styles: ["bharatanatyam"], bio: "Radhika trained at Kalakshetra in Chennai and has taught Bharatanatyam for twelve years. She prepares students for their grade exams.", pay_basis: "default", per_class: P(900), on_site: true, status: "active" }),
    smita: rec.add("instructor", { name: "Smita Bhatt", user_id: U.smita, phone: "+919000000503", styles: ["kathak"], bio: "Smita is a Kathak dancer of the Jaipur gharana. She teaches footwork, spins and abhinaya, and prepares students for their grade exams.", pay_basis: "default", per_class: P(900), on_site: true, status: "active" }),
    karan: rec.add("instructor", { name: "Karan Malhotra", user_id: U.karan, phone: "+919000000505", styles: ["salsa"], bio: "Karan teaches salsa and bachata to adults, alone or as a couple, and choreographs couples' first dances.", pay_basis: "share", share_pct: 45, on_site: true, status: "active" }),
  };
  const plan = {
    monthly: rec.add("fee_plan", { name: "Two classes a week", kind: "monthly", price: P(3000), classes_per_week: 2, audience: "any", sibling: true, online: true, about: "Any batch that meets twice a week", status: "active" }),
    classical: rec.add("fee_plan", { name: "Bharatanatyam or Kathak", kind: "monthly", price: P(2500), classes_per_week: 2, styles: ["bharatanatyam", "kathak"], audience: "any", sibling: true, online: true, about: "Two classes a week", status: "active" }),
    fitness: rec.add("fee_plan", { name: "Dance fitness", kind: "monthly", price: P(2200), classes_per_week: 3, styles: ["dance_fitness"], audience: "adults", sibling: false, online: true, about: "Three early mornings a week", status: "active" }),
    quarterly: rec.add("fee_plan", { name: "Quarterly, two classes a week", kind: "quarterly", price: P(8400), months: 3, classes_per_week: 2, audience: "any", sibling: true, online: true, about: "Three months, paid together", status: "active" }),
    pack: rec.add("fee_plan", { name: "10-class pack for adults", kind: "pack", price: P(4000), classes: 10, valid_days: 90, audience: "adults", sibling: false, online: true, about: "Suits a once-a-week class like salsa", status: "active" }),
    dropin: rec.add("fee_plan", { name: "Drop-in class", kind: "dropin", price: P(500), audience: "adults", sibling: false, online: true, about: "One class, for adults", status: "active" }),
    trial: rec.add("fee_plan", { name: "First class", kind: "trial", price: 0, audience: "any", sibling: false, online: true, about: "Free, for anyone new", status: "active" }),
  };
  const planName: Record<string, string> = { [plan.monthly]: "Two classes a week", [plan.classical]: "Bharatanatyam or Kathak", [plan.fitness]: "Dance fitness", [plan.quarterly]: "Quarterly, two classes a week", [plan.pack]: "10-class pack for adults", [plan.dropin]: "Drop-in class", [plan.trial]: "First class" };
  const planPrice: Record<string, number> = { [plan.monthly]: P(3000), [plan.classical]: P(2500), [plan.fitness]: P(2200), [plan.quarterly]: P(8400), [plan.pack]: P(4000), [plan.dropin]: P(500) };

  // ---------- The timetable ----------
  const slot = (day: Weekday, start: string, end: string) => ({ id: shortId(), day, start, end });
  const B = (k: string, x: { name: string; style: string; level: string; min: number | null; max: number | null; ins: keyof typeof ins; insName: string; room: string; slots: ReturnType<typeof slot>[]; cap: number; plan: string; about: string }) =>
    rec.add("batch", { name: x.name, style: x.style, level: x.level, age_min: x.min, age_max: x.max, instructor_id: ins[x.ins], instructor_name: x.insName, room: x.room, slots: x.slots, capacity: x.cap, plan_id: x.plan, plan_name: planName[x.plan], about: x.about, online_trials: true, starts_on: "2024-06-03", status: "open" }, { id: `bat_${k}` });
  const bat = {
    kids: B("kids", { name: "Bollywood kids", style: "bollywood", level: "beginners", min: 6, max: 9, ins: "tanvi", insName: "Tanvi Shah", room: "a", slots: [slot("mon", "16:30", "17:30"), slot("wed", "16:30", "17:30")], cap: 20, plan: plan.monthly, about: "Right after school, two classes a week: rhythm, stretching and routines to film songs, with a dance for Rang every March." }),
    juniors: B("juniors", { name: "Bollywood juniors", style: "bollywood", level: "beginners", min: 10, max: 14, ins: "tanvi", insName: "Tanvi Shah", room: "a", slots: [slot("mon", "17:45", "18:45"), slot("wed", "17:45", "18:45")], cap: 20, plan: plan.monthly, about: "Bollywood for 10 to 14, with more technique and longer routines." }),
    adults: B("adults", { name: "Bollywood adults", style: "bollywood", level: "open", min: 18, max: null, ins: "tanvi", insName: "Tanvi Shah", room: "a", slots: [slot("tue", "19:00", "20:00"), slot("thu", "19:00", "20:00"), slot("sat", "10:00", "11:30")], cap: 24, plan: plan.monthly, about: "For every level: come twice a week, on weekday evenings or Saturday mornings." }),
    bharat: B("bharat", { name: "Bharatanatyam", style: "bharatanatyam", level: "open", min: 7, max: null, ins: "radhika", insName: "Radhika Iyer", room: "b", slots: [slot("sat", "09:00", "10:30"), slot("sun", "09:00", "10:30")], cap: 14, plan: plan.classical, about: "Adavus, items and abhinaya, with grade exams for those who want them." }),
    kathak: B("kathak", { name: "Kathak", style: "kathak", level: "open", min: 8, max: null, ins: "smita", insName: "Smita Bhatt", room: "b", slots: [slot("tue", "17:00", "18:15"), slot("fri", "17:00", "18:15")], cap: 14, plan: plan.classical, about: "Footwork, spins and storytelling in the Jaipur gharana, with grade exams." }),
    hiphop: B("hiphop", { name: "Hip-hop", style: "hip_hop", level: "open", min: 12, max: null, ins: "arjun", insName: "Arjun Fernandes", room: "a", slots: [slot("tue", "18:00", "19:00"), slot("thu", "18:00", "19:00")], cap: 20, plan: plan.monthly, about: "Grooves, popping and crew routines. The crew competes every year." }),
    contemp: B("contemp", { name: "Contemporary", style: "contemporary", level: "open", min: 16, max: null, ins: "tanvi", insName: "Tanvi Shah", room: "a", slots: [slot("wed", "19:30", "20:30"), slot("fri", "19:30", "20:30")], cap: 18, plan: plan.monthly, about: "Floor work, release and improvisation, for 16 and up." }),
    salsa: B("salsa", { name: "Salsa", style: "salsa", level: "beginners", min: 18, max: null, ins: "karan", insName: "Karan Malhotra", room: "a", slots: [slot("sat", "19:00", "20:30")], cap: 20, plan: plan.pack, about: "For adults, alone or as a couple. The 10-class pack suits a weekly class." }),
    fitness: B("fitness", { name: "Dance fitness", style: "dance_fitness", level: "open", min: 18, max: null, ins: "arjun", insName: "Arjun Fernandes", room: "a", slots: [slot("mon", "07:00", "08:00"), slot("wed", "07:00", "08:00"), slot("fri", "07:00", "08:00")], cap: 25, plan: plan.fitness, about: "An hour of dance workout before work, three mornings a week." }),
  };
  const batchInfo: Record<string, { name: string; slots: { day: Weekday; start: string; end: string }[]; ins: string; user: string; plan: string; style: string }> = {
    [bat.kids]: { name: "Bollywood kids", slots: [{ day: "mon", start: "16:30", end: "17:30" }, { day: "wed", start: "16:30", end: "17:30" }], ins: ins.tanvi, user: U.owner, plan: plan.monthly, style: "bollywood" },
    [bat.juniors]: { name: "Bollywood juniors", slots: [{ day: "mon", start: "17:45", end: "18:45" }, { day: "wed", start: "17:45", end: "18:45" }], ins: ins.tanvi, user: U.owner, plan: plan.monthly, style: "bollywood" },
    [bat.adults]: { name: "Bollywood adults", slots: [{ day: "tue", start: "19:00", end: "20:00" }, { day: "thu", start: "19:00", end: "20:00" }, { day: "sat", start: "10:00", end: "11:30" }], ins: ins.tanvi, user: U.owner, plan: plan.monthly, style: "bollywood" },
    [bat.bharat]: { name: "Bharatanatyam", slots: [{ day: "sat", start: "09:00", end: "10:30" }, { day: "sun", start: "09:00", end: "10:30" }], ins: ins.radhika, user: U.radhika, plan: plan.classical, style: "bharatanatyam" },
    [bat.kathak]: { name: "Kathak", slots: [{ day: "tue", start: "17:00", end: "18:15" }, { day: "fri", start: "17:00", end: "18:15" }], ins: ins.smita, user: U.smita, plan: plan.classical, style: "kathak" },
    [bat.hiphop]: { name: "Hip-hop", slots: [{ day: "tue", start: "18:00", end: "19:00" }, { day: "thu", start: "18:00", end: "19:00" }], ins: ins.arjun, user: U.arjun, plan: plan.monthly, style: "hip_hop" },
    [bat.contemp]: { name: "Contemporary", slots: [{ day: "wed", start: "19:30", end: "20:30" }, { day: "fri", start: "19:30", end: "20:30" }], ins: ins.tanvi, user: U.owner, plan: plan.monthly, style: "contemporary" },
    [bat.salsa]: { name: "Salsa", slots: [{ day: "sat", start: "19:00", end: "20:30" }], ins: ins.karan, user: U.karan, plan: plan.pack, style: "salsa" },
    [bat.fitness]: { name: "Dance fitness", slots: [{ day: "mon", start: "07:00", end: "08:00" }, { day: "wed", start: "07:00", end: "08:00" }, { day: "fri", start: "07:00", end: "08:00" }], ins: ins.arjun, user: U.arjun, plan: plan.fitness, style: "dance_fitness" },
  };
  const meets = (batchId: string, date: string) => batchInfo[batchId]!.slots.find((x) => x.day === weekdayKey(date)) ?? null;
  /** The batch's classes between two dates (inclusive). */
  const classesOf = (batchId: string, from: string, to: string) => {
    const out: { date: string; start: string; end: string }[] = [];
    for (let x = from; x <= to; x = addDays(x, 1)) {
      const sl = meets(batchId, x);
      if (sl && !s.holidays.some((h) => h.date <= x && x <= h.end)) out.push({ date: x, start: sl.start, end: sl.end });
    }
    return out;
  };
  const done = (c: { date: string; end: string }) => c.date < today || (c.date === today && minutesOf(c.end) <= minutesOf(now.time));
  const ahead = (c: { date: string; start: string }) => c.date > today || (c.date === today && minutesOf(c.start) > minutesOf(now.time));

  // ---------- Students ----------
  const people: Kid[] = [];
  let phoneNo = 1003;
  const newPhone = () => `+9190000${String(51_000 + phoneNo++).padStart(5, "0")}`;
  const used = new Set<string>();
  const pickName = (pool: string[], last: string) => {
    for (let i = 0; i < 40; i++) {
      const f = r.pick(pool);
      if (!used.has(`${f} ${last}`)) {
        used.add(`${f} ${last}`);
        return `${f} ${last}`;
      }
    }
    return `${r.pick(pool)} ${last}`;
  };
  const dobFor = (age: number, mmdd?: string) => {
    const md = mmdd ?? `${String(r.int(1, 12)).padStart(2, "0")}-${String(r.int(1, 28)).padStart(2, "0")}`;
    const y = Number(today.slice(0, 4)) - age - (md > today.slice(5) ? 1 : 0);
    return `${y}-${md}`;
  };
  const sizeFor = (age: number) => (age <= 5 ? "kids_xs" : age <= 7 ? "kids_s" : age <= 9 ? "kids_m" : age <= 11 ? "kids_l" : age <= 13 ? "kids_xl" : r.pick(["xs", "s", "m", "l"]));
  const started = () => (r.chance(0.12) ? d(-r.int(5, 55)) : addDays(today, -r.int(70, 900)));
  const add = (k: Omit<Kid, "id">, id?: string): Kid => {
    const kid = { ...k, id: id ?? `stu_${String(people.length + 1).padStart(3, "0")}` };
    people.push(kid);
    return kid;
  };
  const child = (age: number, batches: string[], o: Partial<Kid> & { last?: string } = {}): Kid => {
    const last = o.last ?? r.pick(LAST);
    const girl = r.chance(0.62);
    const mother = r.chance(0.7);
    return add({
      name: o.name ?? pickName(girl ? GIRLS : BOYS, last),
      age,
      dob: o.dob ?? dobFor(age),
      guardian: o.guardian ?? `${r.pick(mother ? WOMEN : MEN)} ${last}`,
      relation: o.relation ?? (mother ? "mother" : "father"),
      phone: o.phone ?? newPhone(),
      batches,
      start: o.start ?? started(),
      status: o.status ?? "active",
      medical: o.medical ?? (r.chance(0.07) ? r.pick(MEDICAL) : ""),
      size: sizeFor(age),
      wishes: o.wishes ?? r.chance(0.7),
      source: o.source ?? r.weighted([["referral", 4], ["walk_in", 3], ["instagram", 2], ["school", 2], ["free_trial", 3], ["website", 1]] as const),
      lang: o.lang ?? (r.chance(0.12) ? "hi" : "en"),
      email: "",
      emergency: [o.guardian ? "" : `${r.pick(MEN)} ${last}`, newPhone()],
    });
  };
  const adult = (age: number, batches: string[], o: Partial<Kid> & { last?: string; woman?: boolean } = {}): Kid => {
    const last = o.last ?? r.pick(LAST);
    const woman = o.woman ?? r.chance(0.68);
    const name = o.name ?? pickName(woman ? WOMEN : MEN, last);
    return add({ name, age, dob: o.dob ?? dobFor(age), guardian: "", relation: "", phone: o.phone ?? newPhone(), batches, start: o.start ?? started(), status: o.status ?? "active", medical: o.medical ?? (r.chance(0.08) ? r.pick(MEDICAL.slice(2)) : ""), size: r.pick(["s", "m", "l", "xl"]), wishes: o.wishes ?? r.chance(0.5), source: o.source ?? r.weighted([["instagram", 3], ["referral", 3], ["walk_in", 2], ["website", 2], ["free_trial", 2]] as const), lang: "en", email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@mail.example`, emergency: [`${r.pick(woman ? MEN : WOMEN)} ${last}`, newPhone()] });
  };

  // The Mehtas: Aarav (10, juniors and Kathak; Bharatanatyam on weekends) and Anaya (7, kids). Aarav's class today is what the sample absence is about.
  const wd = weekdayKey(today);
  const aaravBatches = [bat.juniors, bat.kathak, ...(wd === "sat" || wd === "sun" ? [bat.bharat] : [])];
  const aarav = child(10, aaravBatches, { name: "Aarav Mehta", last: "Mehta", guardian: "Priya Mehta", relation: "mother", phone: PHONES.mehta, start: "2025-06-09", medical: "", wishes: true, source: "referral", lang: "en", dob: dobFor(10, "08-14") });
  const anaya = child(7, [bat.kids], { name: "Anaya Mehta", last: "Mehta", guardian: "Priya Mehta", relation: "mother", phone: PHONES.mehta, start: "2025-09-01", wishes: true, source: "referral", lang: "en", dob: dobFor(7, "02-03") });
  // The Kulkarnis: Ira (8, kids), whose father asks what they owe.
  const ira = child(8, [bat.kids], { name: "Ira Kulkarni", last: "Kulkarni", guardian: "Rohit Kulkarni", relation: "father", phone: PHONES.kulkarni, start: "2025-07-07", source: "school", lang: "en" });
  // A birthday today, for the wishes.
  child(9, [bat.kids], { name: "Myra Desai", last: "Desai", dob: dobFor(9, today.slice(5)), wishes: true });

  // Bollywood kids (6 to 9): 17, with brothers and sisters in juniors.
  const families: Kid[] = [];
  // 16 here, and Kiara joins after her free trial this week.
  while (people.filter((p) => p.batches.includes(bat.kids)).length < 16) {
    const k = child(r.int(6, 9), [bat.kids]);
    if (r.chance(0.35) && families.length < 5) families.push(k);
  }
  // Bollywood juniors (10 to 14): 15, five of them the older brother or sister of a kid.
  for (const f of families) child(r.int(10, 13), [bat.juniors], { last: f.name.split(" ").slice(1).join(" "), guardian: f.guardian, relation: f.relation, phone: f.phone, lang: f.lang });
  while (people.filter((p) => p.batches.includes(bat.juniors)).length < 15) child(r.int(10, 14), [bat.juniors]);
  // Some juniors (12 to 14) also do hip-hop; some kids and juniors do Bharatanatyam or Kathak.
  const kidsAndJuniors = people.filter((p) => p.age < 18 && ![aarav.id, anaya.id, ira.id].includes(p.id));
  for (const p of kidsAndJuniors.filter((x) => x.age >= 12).slice(0, 5)) p.batches.push(bat.hiphop);
  for (const p of kidsAndJuniors.filter((x) => x.age >= 7 && !x.batches.includes(bat.bharat)).slice(0, 5)) p.batches.push(bat.bharat);
  for (const p of kidsAndJuniors.filter((x) => x.age >= 8 && !x.batches.includes(bat.bharat)).slice(5, 8)) p.batches.push(bat.kathak);
  // Hip-hop (12 and up): teens with their parents' numbers, and young adults.
  while (people.filter((p) => p.batches.includes(bat.hiphop)).length < 11) child(r.int(14, 17), [bat.hiphop]);
  while (people.filter((p) => p.batches.includes(bat.hiphop)).length < 19) adult(r.int(18, 24), [bat.hiphop]);
  // Classical: teens and adults.
  while (people.filter((p) => p.batches.includes(bat.bharat)).length < 8) child(r.int(15, 17), [bat.bharat]);
  while (people.filter((p) => p.batches.includes(bat.bharat)).length < 10) adult(r.int(24, 42), [bat.bharat], { woman: true });
  while (people.filter((p) => p.batches.includes(bat.kathak)).length < 6) child(r.int(14, 17), [bat.kathak]);
  adult(27, [bat.kathak], { woman: true, name: "Ishita Rao", last: "Rao" });
  while (people.filter((p) => p.batches.includes(bat.kathak)).length < 8) adult(r.int(22, 40), [bat.kathak], { woman: true });
  // Contemporary (16 and up).
  while (people.filter((p) => p.batches.includes(bat.contemp)).length < 3) child(r.int(16, 17), [bat.contemp]);
  while (people.filter((p) => p.batches.includes(bat.contemp)).length < 11) adult(r.int(18, 30), [bat.contemp]);
  // Bollywood adults, and dance fitness (five come to both).
  const bAdults: Kid[] = [];
  while (bAdults.length < 18) bAdults.push(adult(r.int(22, 45), [bat.adults]));
  for (const p of bAdults.slice(0, 5)) p.batches.push(bat.fitness);
  while (people.filter((p) => p.batches.includes(bat.fitness)).length < 17) adult(r.int(25, 55), [bat.fitness]);
  // Salsa: eight couples, each with their own number.
  for (let i = 0; i < 8; i++) {
    const last = r.pick(LAST);
    adult(r.int(26, 40), [bat.salsa], { last, woman: true });
    adult(r.int(27, 42), [bat.salsa], { last, woman: false });
  }
  // A few on a break, and a few who left.
  for (let i = 0; i < 6; i++) child(i % 2 ? r.int(10, 13) : r.int(6, 9), [i % 2 ? bat.juniors : bat.kids], { status: "paused" });
  for (let i = 0; i < 4; i++) child(r.int(8, 14), [], { status: "left", start: addDays(today, -r.int(200, 500)) });
  for (let i = 0; i < 4; i++) adult(r.int(20, 40), [], { status: "left", start: addDays(today, -r.int(200, 500)) });

  // ---------- Free trials this week (and the last three months) ----------
  const lastClass = (batchId: string, from: number, to: number) => classesOf(batchId, d(from), d(to)).filter(done).pop() ?? null;
  const nextClass = (batchId: string, from: number, to: number) => classesOf(batchId, d(from), d(to)).find(ahead) ?? null;
  const trials: { name: string; phone: string; child: string; age: number | null; batch: string; date: string; time: string; source: string; status: string; student?: string; followed?: boolean; reminded?: boolean }[] = [];
  // One joined this week: she's a new student now.
  const joinedClass = lastClass(bat.kids, -7, -1);
  if (joinedClass) {
    const k = child(7, [bat.kids], { name: "Kiara Bhatia", last: "Bhatia", guardian: "Sonal Bhatia", relation: "mother", start: joinedClass.date, source: "free_trial" });
    trials.push({ name: "Sonal Bhatia", phone: k.phone, child: "Kiara Bhatia", age: 7, batch: bat.kids, date: joinedClass.date, time: joinedClass.start, source: "instagram", status: "joined", student: k.id, followed: true, reminded: true });
  } else child(r.int(6, 9), [bat.kids]);
  const noShow = lastClass(bat.hiphop, -7, -1);
  if (noShow) trials.push({ name: "Amruta Gokhale", phone: "+919000098201", child: "Vivaan Gokhale", age: 13, batch: bat.hiphop, date: noShow.date, time: noShow.start, source: "website", status: "no_show", reminded: true });
  const came = lastClass(bat.contemp, -4, -1);
  if (came) trials.push({ name: "Shreya Rao", phone: "+919000098202", child: "", age: 24, batch: bat.contemp, date: came.date, time: came.start, source: "instagram", status: "attended", reminded: true });
  // Coming up: tomorrow (for the reminder), later this week and on Saturday.
  for (const [batchId, who] of [
    [bat.kids, { name: "Sana Khan", child: "Ayaan Khan", age: 8, phone: "+919000098203", source: "whatsapp" }],
    [bat.kathak, { name: "Leena Advani", child: "Riddhi Advani", age: 9, phone: "+919000098204", source: "website" }],
    [bat.salsa, { name: "Meher Sethi", child: "", age: 29, phone: "+919000098205", source: "instagram" }],
    [bat.fitness, { name: "Gauri Kamath", child: "", age: 38, phone: "+919000098206", source: "walk_in" }],
  ] as const) {
    const c = nextClass(batchId, 0, 9);
    if (c) trials.push({ name: who.name, phone: who.phone, child: who.child, age: who.age, batch: batchId, date: c.date, time: c.start, source: who.source, status: "booked" });
  }
  // Older ones, for conversion.
  const outcomes = ["joined", "joined", "not_joined", "joined", "no_show", "joined", "not_joined", "joined", "joined", "no_show", "not_joined", "joined", "joined", "not_joined", "no_show", "joined", "joined", "not_joined"];
  for (const [i, status] of outcomes.entries()) {
    const batchId = r.pick([bat.kids, bat.juniors, bat.adults, bat.hiphop, bat.kathak, bat.bharat, bat.contemp, bat.salsa, bat.fitness]);
    const c = classesOf(batchId, d(-90 + i * 4), d(-90 + i * 4 + 7))[0];
    if (!c) continue;
    const kid = ![bat.adults, bat.contemp, bat.salsa, bat.fitness].includes(batchId);
    const last = r.pick(LAST);
    trials.push({ name: `${r.pick(WOMEN)} ${last}`, phone: `+9190000${String(98_300 + i).padStart(5, "0")}`, child: kid ? `${r.pick(r.chance(0.6) ? GIRLS : BOYS)} ${last}` : "", age: kid ? r.int(7, 13) : r.int(20, 40), batch: batchId, date: c.date, time: c.start, source: r.weighted([["whatsapp", 4], ["website", 3], ["instagram", 3], ["walk_in", 2], ["referral", 2]] as const), status, followed: true, reminded: true });
  }

  // ---------- The students' records ----------
  const styleLabel: Record<string, string> = { bollywood: "Bollywood", bharatanatyam: "Bharatanatyam", kathak: "Kathak", hip_hop: "Hip-hop", contemporary: "Contemporary", salsa: "Salsa", dance_fitness: "Dance fitness" };
  for (const p of people) {
    rec.add(
      "student",
      {
        name: p.name,
        dob: p.dob,
        age: null,
        guardian_name: p.guardian,
        guardian_relation: p.relation,
        phone: p.phone,
        email: p.email,
        language: p.lang,
        batches: p.batches,
        styles: [...new Set(p.batches.map((b) => styleLabel[batchInfo[b]!.style]!))],
        level: "",
        start_date: p.start,
        left_on: p.status === "left" ? addDays(today, -r.int(20, 150)) : "",
        medical: p.medical,
        emergency_name: p.guardian ? "" : p.emergency[0],
        emergency_phone: p.guardian ? "" : p.emergency[1],
        costume_size: p.size,
        birthday_wishes: p.wishes,
        source: p.source,
        registration_billed: true,
        notes: "",
        status: p.status,
      },
      { id: p.id, at: stamp(p.start < "2026-01-01" ? "2026-01-01" : p.start) },
    );
  }

  // ---------- Enrolments, and three months of fees ----------
  type InvSpec = { date: string; due: string; student: Kid; items: { desc: string; qty: number; rate: number }[]; discount: number; notes: string; link: string; paid: "all" | "part" | "none" | number; payDate?: string; entity?: string };
  const invs: InvSpec[] = [];
  const firstName = (n: string) => n.split(" ")[0]!;
  const forWho = (p: Kid) => (p.age < 18 ? ` (${firstName(p.name)})` : "");
  const familyCount = new Map<string, number>();
  const ym = (n: number) => addMonths(`${month}-01`, n).slice(0, 7);
  const monthLabel = (m2: string) => `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][Number(m2.slice(5, 7)) - 1]} ${m2.slice(0, 4)}`;
  const onTime = today.slice(8, 10) > "05";
  const quarterly = new Set(people.filter((p) => p.status === "active" && p.batches.some((b) => batchInfo[b]!.plan === plan.monthly) && p.id !== ira.id && p.id !== aarav.id).filter(() => r.chance(0.08)).map((p) => p.id));
  const packs: { id: string; student: Kid; start: string }[] = [];
  for (const p of people) {
    if (!["active", "paused"].includes(p.status)) continue;
    const kidSibling = p.age < 18 && (familyCount.get(p.phone) ?? 0) > 0;
    if (p.age < 18) familyCount.set(p.phone, (familyCount.get(p.phone) ?? 0) + 1);
    for (const batchId of p.batches) {
      const info = batchInfo[batchId]!;
      let planId = info.plan;
      if (planId === plan.monthly && quarterly.has(p.id) && batchId === p.batches[0]) planId = plan.quarterly;
      const price = planPrice[planId]!;
      const sibling = kidSibling && planId !== plan.fitness && planId !== plan.pack;
      const pct = sibling ? 10 : 0;
      const enrolStart = p.start;
      const id = `enr_${p.id.slice(4)}_${batchId.slice(4)}`;
      if (planId === plan.pack) {
        const start = d(-r.int(10, 80));
        packs.push({ id, student: p, start });
        rec.add("enrolment", { student_id: p.id, student_name: p.name, plan_id: planId, plan_name: planName[planId], batches: [batchId], start, renews_on: addDays(start, 90), price, sibling: false, discount_pct: 0, classes_left: 10, valid_until: addDays(start, 90), billed_until: "", status: p.status === "paused" ? "paused" : "active" }, { id });
        invs.push({ date: start, due: start, student: p, items: [{ desc: `${planName[planId]}: ${info.name}, valid until ${formatDate(addDays(start, 90))}`, qty: 1, rate: price }], discount: 0, notes: "", link: id, paid: "all", payDate: start });
        continue;
      }
      if (planId === plan.quarterly) {
        const qStart = ym(-r.int(0, 2));
        const qEnd = addMonths(`${qStart}-01`, 2).slice(0, 7);
        rec.add("enrolment", { student_id: p.id, student_name: p.name, plan_id: planId, plan_name: planName[planId], batches: [batchId], start: enrolStart, renews_on: `${addMonths(`${qStart}-01`, 3).slice(0, 7)}-01`, price, sibling, discount_pct: pct, billed_until: qEnd, status: "active" }, { id });
        invs.push({ date: `${qStart}-01`, due: `${qStart}-05`, student: p, items: [{ desc: `${planName[planId]}: ${info.name}, ${monthLabel(qStart)} to ${monthLabel(qEnd)}${forWho(p)}`, qty: 1, rate: price }], discount: Math.round((price * pct) / 100), notes: sibling ? "10% off for a brother or sister." : "", link: id, paid: "all" });
        continue;
      }
      rec.add("enrolment", { student_id: p.id, student_name: p.name, plan_id: planId, plan_name: planName[planId], batches: [batchId], start: enrolStart, renews_on: `${ym(1)}-01`, price, sibling, discount_pct: pct, billed_until: p.status === "paused" ? ym(-1) : month, status: p.status === "paused" ? "paused" : "active" }, { id });
      for (const [k, m2] of [ym(-2), ym(-1), month].entries()) {
        if (p.status === "paused" && k === 2) continue;
        if (enrolStart > lastDayOfMonth(m2)) continue;
        const first = enrolStart.slice(0, 7) === m2;
        const date = first && enrolStart > `${m2}-01` ? enrolStart : `${m2}-01`;
        const items = [{ desc: `${planName[planId]}: ${info.name}, ${monthLabel(m2)}${forWho(p)}`, qty: 1, rate: price }];
        if (first && batchId === p.batches[0]) items.push({ desc: `Registration, with a studio T-shirt${forWho(p)}`, qty: 1, rate: P(1000) });
        let paid: InvSpec["paid"] = "all";
        if (k === 1 && r.chance(0.05)) paid = "none";
        if (k === 2) paid = p.id === ira.id ? "none" : p.id === aarav.id || p.id === anaya.id ? "all" : onTime ? r.weighted([["all", 82], ["part", 5], ["none", 13]] as const) : r.weighted([["all", 50], ["none", 50]] as const);
        invs.push({ date: date > today ? today : date, due: `${m2}-05` < date ? addDays(date, 5) : `${m2}-05`, student: p, items, discount: Math.round((price * pct) / 100), notes: sibling ? "10% off for a brother or sister." : "", link: id, paid });
      }
    }
  }

  // ---------- Roll calls for four weeks, with make-ups ----------
  const att: { batch: string; date: string; student: Kid; status: string; credit: string; note: string; by: string; id: string; makeupFor?: string }[] = [];
  const makeupBy = (date: string) => lastDayOfMonth(date.slice(0, 7));
  for (const batchId of Object.values(bat)) {
    for (const c of classesOf(batchId, d(-28), today).filter(done)) {
      for (const p of people.filter((x) => x.status === "active" && x.batches.includes(batchId) && x.start <= c.date)) {
        if (p.id === aarav.id && c.date === today) continue;
        const status = r.weighted([["present", 85], ["excused", 7], ["absent", 8]] as const);
        att.push({ batch: batchId, date: c.date, student: p, status, credit: status === "present" ? "" : makeupBy(c.date), note: status === "excused" ? r.pick(["Unwell", "School exams", "Family function", "Travelling"]) : "", by: batchInfo[batchId]!.user, id: `att_${batchId.slice(4)}_${c.date.replace(/-/g, "")}_${p.id.slice(4)}` });
      }
    }
  }
  // Make-ups between Bollywood kids and juniors (the same style and level), this month.
  const credits = att.filter((a) => a.status !== "present" && a.date.slice(0, 7) === month && (a.batch === bat.kids || a.batch === bat.juniors) && (a.student.age === 9 || a.student.age === 10));
  for (const cr of credits.slice(0, 4)) {
    const other = cr.batch === bat.kids ? bat.juniors : bat.kids;
    const c = classesOf(other, addDays(cr.date, 1), makeupBy(cr.date))[0];
    if (!c) continue;
    const id = `att_mk_${cr.id.slice(4)}`;
    att.push({ batch: other, date: c.date, student: cr.student, status: done(c) ? "makeup" : "booked", credit: "", note: `Make-up for ${batchInfo[cr.batch]!.name} on ${formatDate(cr.date, { noYear: true })}`, by: batchInfo[other]!.user, id, makeupFor: cr.id });
    (cr as { used?: string }).used = id;
  }
  for (const a of att) {
    rec.add("attendance", { batch_id: a.batch, batch_name: batchInfo[a.batch]!.name, date: a.date, student_id: a.student.id, student_name: a.student.name, makeup_for: a.makeupFor ?? "", credit_until: a.credit, used_by: (a as { used?: string }).used ?? "", note: a.note, marked_by: a.status === "booked" ? "" : a.by, marked_at: a.status === "booked" ? "" : `${a.date}T${batchInfo[a.batch]!.slots.find((x) => x.day === weekdayKey(a.date))?.end ?? "20:00"}`, status: a.status }, { id: a.id });
  }
  // Class packs lose a class for every class their holders came to.
  for (const pk of packs) {
    const usedClasses = att.filter((a) => a.student.id === pk.student.id && a.date >= pk.start && (a.status === "present" || a.status === "makeup")).length + r.int(0, 3);
    const left = Math.max(1, 10 - usedClasses);
    const item = rec.get(pk.id);
    if (item) item.data.classes_left = left;
  }

  // Free trials, now the students exist.
  for (const t of trials) {
    rec.add("trial", { name: t.name, phone: t.phone, child_name: t.child, age: t.age, style: batchInfo[t.batch]!.style, batch_id: t.batch, batch_name: batchInfo[t.batch]!.name, date: t.date, time: t.time, source: t.source, follow_up: addDays(t.date, 1), student_id: t.student ?? "", reminded_at: t.reminded ? stamp(addDays(t.date, -1), "18:00") : "", followed_at: t.followed ? stamp(addDays(t.date, 1), "11:00") : "", notes: "", status: t.status }, { at: stamp(addDays(t.date, -3)) });
  }

  // ---------- Shows ----------
  const year = Number(today.slice(0, 4));
  const secondSunday = (y: number) => {
    let x = `${y}-03-01`;
    while (weekdayKey(x) !== "sun") x = addDays(x, 1);
    return addDays(x, 7);
  };
  const rangDate = daysBetween(today, secondSunday(year)) >= 21 ? secondSunday(year) : secondSunday(year + 1);
  const rehearsals: { id: string; date: string; start: string; end: string; place: string; items: string; note: string }[] = [];
  for (let x = `${rangDate.slice(0, 4)}-02-01`; x < rangDate; x = addDays(x, 1)) if (weekdayKey(x) === "sun") rehearsals.push({ id: shortId(), date: x, start: "11:00", end: "13:00", place: "Studio A", items: "", note: "" });
  rehearsals.push({ id: shortId(), date: addDays(rangDate, -1), start: "16:00", end: "20:00", place: "Sagar Auditorium", items: "", note: "Dress rehearsal, in costume" });
  const rang = rec.add("show", { name: "Rang", kind: "annual", date: rangDate, time: "17:30", venue: "Sagar Auditorium, Bandra", address: "Off Turner Road, Bandra West", costume_fee: P(2500), rehearsals, about: "The whole studio dances at Rang every March: every batch has a dance, and families watch from the auditorium.", on_site: true, status: "confirmed" });
  let comp = `${d(16)}`;
  while (weekdayKey(comp) !== "sun") comp = addDays(comp, 1);
  const compRehearsals = [d(1), d(8), addDays(comp, -2)].map((x) => ({ id: shortId(), date: x, start: "19:00", end: "20:30", place: "Studio B", items: "", note: "" }));
  const championship = rec.add("show", { name: "Mumbai Youth Dance Championship", kind: "competition", date: comp, time: "10:00", venue: "Worli Arena", address: "", costume_fee: P(1500), rehearsals: compRehearsals, about: "Arjun's hip-hop crew competes in the under-18 group.", on_site: false, status: "confirmed" });
  const items: { id: string; batch: string; name: string; fee: number; show: string; billed: number | null }[] = [
    { id: "", batch: bat.kids, name: "Kids: Chak Dhoom Dhoom medley", fee: P(2500), show: rang, billed: -12 },
    { id: "", batch: bat.juniors, name: "Juniors: Gallan Goodiyaan", fee: P(2500), show: rang, billed: -12 },
    { id: "", batch: bat.bharat, name: "Alarippu and Thillana", fee: P(2500), show: rang, billed: -12 },
    { id: "", batch: bat.kathak, name: "Tarana in teen taal", fee: P(2500), show: rang, billed: null },
    { id: "", batch: bat.hiphop, name: "Street medley", fee: P(2500), show: rang, billed: null },
    { id: "", batch: bat.adults, name: "Bollywood retro medley", fee: P(2500), show: rang, billed: null },
    { id: "", batch: bat.contemp, name: "Rain", fee: P(2500), show: rang, billed: null },
    { id: "", batch: bat.salsa, name: "Salsa showcase", fee: P(2500), show: rang, billed: null },
    { id: "", batch: bat.hiphop, name: "Hip-hop crew: Bombay beats", fee: P(1500), show: championship, billed: -5 },
  ];
  for (const [i, it] of items.entries()) {
    it.id = rec.add("show_item", { show_id: it.show, show_name: it.show === rang ? "Rang" : "Mumbai Youth Dance Championship", name: it.name, batch_id: it.batch, batch_name: batchInfo[it.batch]!.name, song: "", minutes: r.int(4, 7), order: it.show === rang ? i + 1 : 1, costume_fee: it.fee, notes: "" });
  }
  const costumeBills = new Map<string, { student: Kid; lines: { desc: string; rate: number }[]; date: string; entries: string[]; show: string }>();
  for (const it of items) {
    const members = people.filter((p) => p.status === "active" && p.batches.includes(it.batch) && (it.show !== championship || p.age < 18));
    for (const p of members) {
      // Most of each batch dances at Rang; the Mehtas always do (their page shows it).
      if (it.show === rang && p.id !== aarav.id && p.id !== anaya.id && !r.chance(0.85)) continue;
      const entry = rec.add("show_entry", { show_id: it.show, item_id: it.id, item_name: it.name, student_id: p.id, student_name: p.name, costume_fee: it.fee, invoice_id: "", status: "in" });
      if (it.billed !== null) {
        const key = `${p.id}|${it.show}`;
        const bill = costumeBills.get(key) ?? { student: p, lines: [], date: d(it.billed), entries: [], show: it.show };
        bill.lines.push({ desc: `Costume for ${it.name}, ${it.show === rang ? "Rang" : "Mumbai Youth Dance Championship"}${forWho(p)}`, rate: it.fee });
        bill.entries.push(entry);
        costumeBills.set(key, bill);
      }
    }
  }
  const costumeInvoiceIds: { ids: string[]; spec: InvSpec }[] = [];
  for (const bill of costumeBills.values()) {
    const spec: InvSpec = { date: bill.date, due: addDays(bill.date, 14), student: bill.student, items: bill.lines.map((l) => ({ ...l, qty: 1 })), discount: 0, notes: bill.show === rang ? `Rang on ${formatDate(rangDate, { weekday: true })} at Sagar Auditorium, Bandra.` : "Mumbai Youth Dance Championship at Worli Arena.", link: bill.show, paid: r.chance(0.55) ? "all" : "none" };
    invs.push(spec);
    costumeInvoiceIds.push({ ids: bill.entries, spec });
  }

  // ---------- Choreography, private lessons, studio hire ----------
  const sessionsAt = (days: number[], start: string, end: string, place: string) => days.map((n) => ({ id: shortId(), date: d(n), start, end, place, note: n === days[days.length - 1] ? "Full run-through" : "", done: d(n) < today }));
  const kavya = rec.add("choreo", { customer: "Kavya Desai", phone: "+919000097001", email: "kavya@mail.example", kind: "sangeet", event_date: d(16), venue: "Juhu Sea View banquets", dancers: 10, songs: 5, sessions: 6, location: "home", address: "Pali Hill, Bandra West", package: "sangeet", price: P(30000), advance: P(15000), schedule: sessionsAt([-5, -2, 1, 5, 9, 14], "19:00", "21:00", "At their home, Pali Hill"), instructor_id: ins.tanvi, instructor_name: "Tanvi Shah", source: "referral", message: "Sangeet for my sister's wedding: ten of us, five songs, at home.", status: "confirmed" });
  rec.add("choreo", { customer: "Mehul Joshi", phone: "+919000097002", email: "", kind: "sangeet", event_date: d(27), venue: "Seasons Banquet Hall, Khar", dancers: 12, songs: 6, sessions: 8, location: "studio", address: "", package: "sangeet", price: P(41000), advance: P(20000), schedule: [], instructor_id: ins.tanvi, instructor_name: "Tanvi Shah", source: "whatsapp", message: "Sangeet for 12 people, about 6 songs, at the studio if possible.", status: "quoted" });
  const firstDance = rec.add("choreo", { customer: "Sneha Pillai and Rahul Menon", phone: "+919000097003", email: "sneha.pillai@mail.example", kind: "first_dance", event_date: d(20), venue: "Harbour View hall, Colaba", dancers: 2, songs: 1, sessions: 4, location: "studio", address: "", package: "first_dance", price: P(12000), advance: P(6000), schedule: sessionsAt([2, 6, 11, 16], "20:30", "21:30", "Studio B"), instructor_id: ins.karan, instructor_name: "Karan Malhotra", source: "instagram", message: "Our first dance, to a slow Hindi song.", status: "confirmed" });
  const farah = rec.add("choreo", { customer: "Farah Irani", phone: "+919000097004", email: "", kind: "sangeet", event_date: d(-25), venue: "the Carter Road lawns", dancers: 8, songs: 4, sessions: 6, location: "home", address: "Carter Road, Bandra West", package: "sangeet", price: P(25000), advance: P(12500), schedule: sessionsAt([-45, -41, -38, -34, -31, -27], "18:30", "20:30", "At their home, Carter Road"), instructor_id: ins.tanvi, instructor_name: "Tanvi Shah", source: "referral", message: "", status: "done" });
  rec.add("choreo", { customer: "Aditya Khanna", phone: "+919000097005", email: "", kind: "sangeet", event_date: d(40), venue: "Thane", dancers: 15, songs: 6, sessions: 8, location: "home", address: "Thane West", package: "sangeet", price: P(41000), advance: null, schedule: [], instructor_id: "", instructor_name: "", source: "website", message: "", lost_reason: "Chose a choreographer nearer Thane", status: "lost" });
  const other = (who: string, phone: string, entity: string, id: string, date: string, desc: string, rate: number, paid: InvSpec["paid"]) => invs.push({ date, due: date, student: { id, name: who, phone, age: 30, guardian: "" } as Kid, items: [{ desc, qty: 1, rate }], discount: 0, notes: "", link: id, paid, entity });
  other("Kavya Desai", "+919000097001", "choreo", kavya, d(-8), `Advance: Sangeet for ${formatDate(d(16))}`, P(15000), "all");
  other("Sneha Pillai and Rahul Menon", "+919000097003", "choreo", firstDance, d(-3), `Advance: Couple's first dance for ${formatDate(d(20))}`, P(6000), "all");
  other("Farah Irani", "+919000097004", "choreo", farah, d(-48), `Advance: Sangeet for ${formatDate(d(-25))}`, P(12500), "all");
  other("Farah Irani", "+919000097004", "choreo", farah, d(-28), `Balance: Sangeet for ${formatDate(d(-25))}`, P(12500), "all");
  const ishita = people.find((p) => p.name === "Ishita Rao");
  const lesson1 = rec.add("private_lesson", { name: ishita?.name ?? "Ishita Rao", student_id: ishita?.id ?? "", phone: ishita?.phone ?? "+919000098401", instructor_id: ins.smita, instructor_name: "Smita Bhatt", style: "kathak", date: d(-6), start: "11:00", end: "12:00", room: "b", price: P(1500), invoice_id: "", notes: "Tatkar and chakkars before her exam.", status: "done" });
  rec.add("private_lesson", { name: "Neel Thakkar", student_id: "", phone: "+919000098402", instructor_id: ins.tanvi, instructor_name: "Tanvi Shah", style: "bollywood", date: d(3), start: "15:00", end: "16:00", room: "a", price: P(1500), invoice_id: "", notes: "A surprise dance for his sister's wedding.", status: "booked" });
  rec.add("private_lesson", { name: "Anaya Mehta", student_id: anaya.id, phone: PHONES.mehta, instructor_id: ins.radhika, instructor_name: "Radhika Iyer", style: "bharatanatyam", date: d(4), start: "11:00", end: "12:00", room: "b", price: P(1500), invoice_id: "", notes: "", status: "booked" });
  const lesson4 = rec.add("private_lesson", { name: "Zoya Shaikh", student_id: "", phone: "+919000098403", instructor_id: ins.arjun, instructor_name: "Arjun Fernandes", style: "hip_hop", date: d(-2), start: "14:00", end: "15:30", room: "a", price: P(2250), invoice_id: "", notes: "A solo for her college fest.", status: "done" });
  if (ishita) invs.push({ date: d(-6), due: d(-6), student: ishita, items: [{ desc: `Private lesson with Smita Bhatt, ${formatDate(d(-6), { weekday: true })}, 11:00 to 12:00`, qty: 1, rate: P(1500) }], discount: 0, notes: "", link: lesson1, paid: "all" });
  other("Zoya Shaikh", "+919000098403", "private_lesson", lesson4, d(-2), `Private lesson with Arjun Fernandes, ${formatDate(d(-2), { weekday: true })}, 14:00 to 15:30`, P(2250), "none");
  const hire1 = rec.add("hire", { name: "FitBeat Zumba workshop", phone: "+919000098501", room: "a", date: d(-9), start: "11:00", end: "13:00", purpose: "A Zumba workshop", price: P(2400), invoice_id: "", notes: "", status: "done" });
  rec.add("hire", { name: "Lens & Light Studio", phone: "+919000098502", room: "b", date: d(5), start: "12:00", end: "15:00", purpose: "A photo shoot", price: P(2400), invoice_id: "", notes: "Bringing their own lights.", status: "booked" });
  rec.add("hire", { name: "Rangmanch theatre group", phone: "+919000098503", room: "b", date: d(12), start: "14:00", end: "17:00", purpose: "Play rehearsals", price: P(2400), invoice_id: "", notes: "Asked on WhatsApp; to confirm.", status: "enquiry" });
  other("FitBeat Zumba workshop", "+919000098501", "hire", hire1, d(-9), `Studio hire: Studio A, ${formatDate(d(-9), { weekday: true })}, 11:00 to 13:00 (A Zumba workshop)`, P(2400), "all");

  // ---------- Exams ----------
  const board = "Akhil Bharatiya Gandharva Mahavidyalaya Mandal";
  const classical = (batchId: string) => people.filter((p) => p.status === "active" && p.batches.includes(batchId));
  const examIds: { id: string; student: Kid; fee: number; date: string; paid: boolean }[] = [];
  for (const [i, p] of classical(bat.bharat).slice(0, 5).entries()) {
    const grade = p.age < 10 ? "Prarambhik" : p.age < 15 ? "Praveshika Pratham" : "Madhyama Pratham";
    const fee = grade === "Prarambhik" ? P(1200) : grade === "Praveshika Pratham" ? P(1500) : P(2000);
    examIds.push({ id: rec.add("exam", { student_id: p.id, student_name: p.name, style: "Bharatanatyam", board, grade, exam_date: d(40), centre: "Vile Parle centre", fee, invoice_id: "", marks: "", status: "entered" }), student: p, fee, date: d(-7), paid: i % 2 === 0 });
  }
  for (const [i, p] of classical(bat.kathak).slice(0, 3).entries()) {
    const grade = p.age < 12 ? "Prarambhik" : "Praveshika Pratham";
    const fee = grade === "Prarambhik" ? P(1200) : P(1500);
    examIds.push({ id: rec.add("exam", { student_id: p.id, student_name: p.name, style: "Kathak", board, grade, exam_date: d(40), centre: "Vile Parle centre", fee, invoice_id: "", marks: "", status: "entered" }), student: p, fee, date: d(-7), paid: i === 0 });
  }
  for (const [i, p] of [...classical(bat.bharat).slice(5, 7), ...classical(bat.kathak).slice(3, 5)].entries()) {
    rec.add("exam", { student_id: p.id, student_name: p.name, style: p.batches.includes(bat.bharat) ? "Bharatanatyam" : "Kathak", board, grade: "Prarambhik", exam_date: d(-150), centre: "Vile Parle centre", fee: P(1200), invoice_id: "", marks: ["86/100", "74/100", "68/100", "62/100"][i] ?? "", status: ["distinction", "first_class", "passed", "passed"][i] ?? "passed" });
  }
  const examInvoices: { exam: string; spec: InvSpec }[] = [];
  for (const e of examIds) {
    const spec: InvSpec = { date: e.date, due: addDays(e.date, 7), student: e.student, items: [{ desc: `${board} exam fee, ${formatDate(d(40))}${forWho(e.student)}`, qty: 1, rate: e.fee }], discount: 0, notes: "", link: e.id, paid: e.paid ? "all" : "none" };
    invs.push(spec);
    examInvoices.push({ exam: e.id, spec });
  }

  // ---------- Invoices and payments, numbered in date order ----------
  const ids = new Map<InvSpec, string>();
  invs.sort((a, b) => a.date.localeCompare(b.date) || a.student.name.localeCompare(b.student.name));
  const pays: { invoice: string; party: string; name: string; date: string; amount: number }[] = [];
  for (const spec of invs) {
    const total = invoiceTotals(spec.items.map((i) => ({ ...i, hsn: "", tax: 0 })), spec.discount, true).total;
    const paid = spec.paid === "all" ? total : spec.paid === "part" ? Math.round(total / 2 / 10_000) * 10_000 : typeof spec.paid === "number" ? spec.paid : 0;
    const entity = spec.entity ?? "student";
    const minor = spec.student.age < 18 && spec.student.guardian;
    const id = rec.add(
      "invoice",
      {
        number: num.next("INV", spec.date),
        party_entity: entity,
        party_id: spec.student.id,
        party_name: minor ? spec.student.guardian : spec.student.name,
        party_phone: spec.student.phone,
        link_id: spec.link,
        date: spec.date,
        due_date: spec.due,
        items: spec.items.map((i) => ({ id: shortId(), desc: i.desc, hsn: "", qty: i.qty, rate: i.rate, tax: 0 })),
        discount: spec.discount,
        notes: spec.notes,
        paid,
        status: paid >= total ? "paid" : paid > 0 ? "part_paid" : "issued",
      },
      { at: stamp(spec.date, "09:30") },
    );
    ids.set(spec, id);
    if (paid > 0) {
      const late = r.int(-3, 4);
      const payDate = spec.payDate ?? (addDays(spec.due, late) > today ? today : addDays(spec.due, late) < spec.date ? spec.date : addDays(spec.due, late));
      pays.push({ invoice: id, party: spec.student.id, name: minor ? spec.student.guardian : spec.student.name, date: payDate, amount: paid });
    }
  }
  pays.sort((a, b) => a.date.localeCompare(b.date));
  for (const p of pays) rec.add("payment", { receipt: num.next("RCT", p.date), invoice_id: p.invoice, party_id: p.party, party_name: p.name, date: p.date, amount: p.amount, mode: r.weighted([["upi", 75], ["cash", 15], ["bank", 10]] as const), reference: r.digits(12), note: "" }, { at: stamp(p.date, "18:00") });
  for (const c of costumeInvoiceIds) for (const e of c.ids) rec.get(e)!.data.invoice_id = ids.get(c.spec)!;
  for (const e of examInvoices) rec.get(e.exam)!.data.invoice_id = ids.get(e.spec)!;
  const lessonInv = invs.find((x) => x.link === lesson1);
  if (lessonInv) rec.get(lesson1)!.data.invoice_id = ids.get(lessonInv)!;
  const lesson4Inv = invs.find((x) => x.link === lesson4);
  if (lesson4Inv) rec.get(lesson4)!.data.invoice_id = ids.get(lesson4Inv)!;
  const hireInv = invs.find((x) => x.link === hire1);
  if (hireInv) rec.get(hire1)!.data.invoice_id = ids.get(hireInv)!;

  // ---------- Class changes ----------
  const cancel = classesOf(bat.contemp, d(3), d(14))[0];
  if (cancel) rec.add("class_change", { batch_id: bat.contemp, batch_name: "Contemporary", date: cancel.date, kind: "cancelled", cover_id: "", cover_name: "", start: "", end: "", room: "", reason: "Tanvi is judging a competition", notified_at: stamp(today, "09:00") });
  const covered = classesOf(bat.hiphop, d(-14), d(-1))[0];
  if (covered) rec.add("class_change", { batch_id: bat.hiphop, batch_name: "Hip-hop", date: covered.date, kind: "cover", cover_id: ins.tanvi, cover_name: "Tanvi Shah", start: "", end: "", room: "", reason: "Arjun was at a workshop", notified_at: stamp(addDays(covered.date, -1), "09:00") });

  // ---------- Practice notes ----------
  const NOTES: [string, string][] = [
    [bat.bharat, "Lovely expressions in the Thillana. Practise the araimandi for five minutes a day."],
    [bat.bharat, "Adavus are cleaner. Keep the hands in mudra all the way to the end of each line."],
    [bat.kathak, "Footwork is getting crisper. Count the tatkar out loud at home, slowly first."],
    [bat.kathak, "The chakkars are steady now. Spot the wall each time, and finish on the sam."],
    [bat.kids, "Great energy today. Remember the claps on the chorus of the Rang dance."],
    [bat.kids, "Learning the steps quickly. Ask her to show you the first verse at home."],
    [bat.juniors, "Strong arms and good timing. Practise the turn sequence with the music twice a week."],
    [bat.juniors, "Please bring water: he got tired in the last ten minutes."],
    [bat.hiphop, "Grooves are much better. Watch the crew video before Thursday."],
    [bat.contemp, "Good release in the floor work. Keep stretching the hamstrings at home."],
    [bat.adults, "Picked up the retro medley fast. Work on the hip isolations."],
    [bat.salsa, "Lead is clearer now. Keep the frame on the cross-body lead."],
  ];
  for (const [i, [batchId, text]] of NOTES.entries()) {
    const p = people.filter((x) => x.status === "active" && x.batches.includes(batchId))[i % 3];
    if (!p) continue;
    rec.add("practice_note", { student_id: p.id, student_name: p.name, batch_id: batchId, batch_name: batchInfo[batchId]!.name, date: d(-r.int(1, 20)), text, shared: true, author: batchInfo[batchId]!.user });
  }
  rec.add("practice_note", { student_id: aarav.id, student_name: aarav.name, batch_id: bat.kathak, batch_name: "Kathak", date: d(-3), text: "Good tatkar. Keep practising the first tihai of the Tarana for Rang.", shared: true, author: U.smita });
  rec.add("practice_note", { student_id: anaya.id, student_name: anaya.name, batch_id: bat.kids, batch_name: "Bollywood kids", date: d(-5), text: "Remembers the whole first verse. Smile on stage, Anaya.", shared: true, author: U.owner });

  // ---------- Last month's instructor pay ----------
  const lastMonth = ym(-1);
  for (const [who, name, rate] of [[ins.arjun, "Arjun Fernandes", P(700)], [ins.radhika, "Radhika Iyer", P(900)], [ins.smita, "Smita Bhatt", P(900)]] as const) {
    const batches = Object.entries(batchInfo).filter(([, b]) => b.ins === who).map(([id]) => id);
    const classes = batches.reduce((t, b) => t + classesOf(b, `${lastMonth}-01`, lastDayOfMonth(lastMonth)).length, 0);
    rec.add("payout", { instructor_id: who, instructor_name: name, month: lastMonth, classes, basis: `${classes} classes at ₹${rate / 100}`, amount: classes * rate, breakdown: { sessions: classes }, paid_on: `${month}-03` > today ? today : `${month}-03`, mode: "bank", reference: r.digits(10), status: "paid" });
  }

  await rec.save(env.DB);
  await num.save(env.DB);
  await seedUsers(env.DB, [
    { role: "owner", name: "Tanvi Shah", email: "tanvi@laya.example", phone: "+919000000501", link_id: ins.tanvi },
    { role: "instructor", name: "Arjun Fernandes", email: "arjun@laya.example", phone: "+919000000504", link_id: ins.arjun },
    { role: "frontdesk", name: "Riya Fernandes", email: "frontdesk@laya.example", phone: "+919000000506" },
    { role: "instructor", name: "Radhika Iyer", email: "radhika@laya.example", phone: "+919000000502", link_id: ins.radhika },
    { role: "instructor", name: "Smita Bhatt", email: "smita@laya.example", phone: "+919000000503", link_id: ins.smita },
    { role: "instructor", name: "Karan Malhotra", email: "karan@laya.example", phone: "+919000000505", link_id: ins.karan },
  ]);
}

/** The sample chats, through the real pipeline: what's in "Needs a person" is what Dance OS drafts. */
export async function danceChats(env: Env): Promise<void> {
  const today = nowOf(env).date;
  const c = DANCE_CHATS;
  await handleInbound(env, { phone: c.newParent.phone, name: c.newParent.name, kind: "text", text: c.newParent.text });
  await handleInbound(env, { phone: PHONES.mehta, name: "Priya Mehta", kind: "text", text: c.absent.text });
  const wedding = addDays(today, 20);
  await handleInbound(env, { phone: c.sangeet.phone, name: c.sangeet.name, kind: "text", text: `Hi, we're looking for sangeet choreography for my sister's wedding on ${Number(wedding.slice(8, 10))} ${formatDate(wedding).split(" ")[1]}. About 8 of us, 4 songs, at our place in Khar. What would it cost?` });
  await handleInbound(env, { phone: PHONES.kulkarni, name: "Rohit Kulkarni", kind: "text", text: c.fees.text });
  await handleInbound(env, { phone: c.hindi.phone, name: c.hindi.name, kind: "text", text: c.hindi.text });
}

// ---------- The website's content ----------

export const DANCE_SITE: SiteContent = {
  aftercare: [],
  explain: [],
  services: [],
  portfolio: [],
  themes: [],
  cities: [],
  enabled: true,
  theme: "colour",
  host: "",
  headline: "Dance classes in Bandra West for children and adults. Your first class is free.",
  intro: "Say who the class is for and when you're free, in your own words. Laya's assistant finds a batch with free places and books the free trial right here, in the chat.",
  about:
    "Laya Dance Studio has taught Bollywood, Bharatanatyam, Kathak, hip-hop, contemporary, salsa and dance fitness on Hill Road since 2014. Tanvi Shah and four instructors teach children from six and adults of every age, in two studios on the first floor of Sea Breeze Arcade.\n\nEvery March, the whole studio dances at Rang, our annual show at Sagar Auditorium.",
  highlights: ["Your first class is free", "Free places shown live from the timetable", "Missed a class? Make it up in the same month", "Fees and reminders on WhatsApp", "Rang, the annual show, every March", "Sangeet and first dance choreography"],
  faqs: [
    { q: "Is the first class free?", a: "Yes. Book a free trial here or on WhatsApp, and come 10 minutes early to meet the instructor." },
    { q: "What age can children start?", a: "From six, in Bollywood kids. Bharatanatyam starts at seven and Kathak at eight." },
    { q: "Do you have classes for adults?", a: "Yes: Bollywood, contemporary, salsa and dance fitness, on weekday evenings, early mornings and Saturdays." },
    { q: "Is there a discount for brothers and sisters?", a: "Yes, 10% off the second child's monthly fees." },
    { q: "When are the fees due?", a: "Fees are invoiced on the 1st and due by the 5th of each month. Every invoice comes on WhatsApp with a UPI link." },
    { q: "What if my child misses a class?", a: "Tell us on WhatsApp. A missed class can be made up in another batch of the same style and level within the month." },
    { q: "Can parents watch the class?", a: "Parents can watch the last class of each month, so the children can show what they've learnt. The rest of the time there's a waiting area downstairs." },
    { q: "Do you prepare students for grade exams?", a: "Yes. Radhika and Smita prepare Bharatanatyam and Kathak students for the Gandharva Mahavidyalaya grade exams." },
    { q: "Do you choreograph for weddings?", a: "Yes: sangeet choreography for families and friends, and couples' first dances, at your home or the studio." },
    { q: "Can I hire the studio?", a: "Yes, by the hour: Studio A is ₹1,200 an hour and Studio B ₹800, for rehearsals, workshops and shoots." },
    { q: "Is there parking?", a: "There's paid parking on Hill Road and in the lane behind Sea Breeze Arcade." },
  ],
  photos: [],
  socials: { instagram: "", facebook: "", youtube: "", maps: "" },
  review_link: "",
  seo_description: "Laya Dance Studio, Hill Road, Bandra West, Mumbai: Bollywood, Bharatanatyam, Kathak, hip-hop, contemporary, salsa and dance fitness. See the timetable and book a free trial.",
  dance: {
    wear: DANCE_WEAR,
    rules: ["Missed a class? Make it up in another batch of the same style and level, within the month.", "Fees are due by the 5th. A brother or sister gets 10% off.", "Please come 5 minutes early; latecomers join at the next break.", "Photos from Rang are shared on each family's page."],
  },
};
