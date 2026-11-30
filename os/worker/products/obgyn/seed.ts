// Janani Women's Clinic and Maternity Home, Kothrud, Pune: OB/GYN OS's
// made-up demo clinic, always about today. Three doctors (the radiologist
// visits on Tuesday, Thursday and Saturday mornings) and a nurse; four rooms
// and a maternity home with a labour room, six ward beds and two private
// rooms; about sixty patients: eighteen ongoing pregnancies from 6 to 39
// weeks (Sneha Patil at 20 weeks is the showcase, two are high-risk), ten
// births in the last three months, gynae patients; scans with their Form F
// (one incomplete), tests (one abnormal, for the doctor), vaccines, bills
// and packages, one woman admitted in labour today, and WhatsApp chats run
// through the real pipeline. Clinical notes are sample content.

import { addDays, addMonths, daysBetween, hhmm, minutesOf, weekdayKey, type Weekday } from "../../../shared/dates.ts";
import type { Hours } from "../../../shared/slots.ts";
import { invoiceTotals } from "../../../shared/invoice.ts";
import { DEFAULT_SCHEDULE, eddFromLmp, formFMissing, type ScheduleStep } from "../../../shared/products/obgyn/pregnancy.ts";
import type { SiteContent } from "../../../shared/site.ts";
import { getRec, setCounter, setSetting, updateRec } from "../../db.ts";
import { nowOf } from "../../context.ts";
import type { Env } from "../../env.ts";
import { Batch, Numberer, rng, seedUsers, stamp, type Rng } from "../../seed/kit.ts";
import { handleInbound } from "../../assistant.ts";
import { approveItem } from "../../queue.ts";
import { DEFAULT_DISCHARGE, type Admission, type ObgynSettings } from "./data.ts";
import { saveLab, saveVisit } from "./records.ts";
import { dischargeSummary } from "./summary.ts";
import { OBGYN_EXPLAIN } from "./content.ts";
import { formFReminder } from "./jobs.ts";

const P = (rupees: number) => rupees * 100;
const SESSIONS: [string, string][] = [
  ["10:00", "13:30"],
  ["17:00", "20:30"],
];
const HOURS: Hours = { mon: SESSIONS, tue: SESSIONS, wed: SESSIONS, thu: SESSIONS, fri: SESSIONS, sat: SESSIONS, sun: [] };
const RAD_HOURS: Hours = { tue: [["10:00", "13:00"]], thu: [["10:00", "13:00"]], sat: [["10:00", "13:00"]] };
const AREAS = ["Karve Nagar", "Kothrud", "Erandwane", "Warje", "Bavdhan", "Mayur Colony", "Dahanukar Colony", "Paud Road", "Ideal Colony", "Shivtirth Nagar"];
const BUILDINGS = ["Shubham Apartments", "Sai Shraddha", "Gulmohar Park", "Mangalmurti Society", "Anand Vihar", "Shree Ganesh Heights", "Om Sai Residency", "Swapnashilp", "Vrindavan Society", "Pushpak Apartments"];
const HUSBANDS = ["Rahul", "Amit", "Sagar", "Nikhil", "Rohit", "Prasad", "Vikram", "Aniket", "Sandeep", "Mahesh", "Ashish", "Kunal", "Tushar", "Yogesh", "Sameer", "Omkar", "Akshay", "Vishal"];

type Lang = "en" | "hi" | "mr";

interface PregSpec {
  name: string;
  age: number;
  lang: Lang;
  /** Days of pregnancy today. */
  ga: number;
  g: [number, number, number, number];
  blood: [string, string];
  risks?: string[];
  riskNote?: string;
  doctor?: "meera" | "aditi";
  pkg?: "paid" | "part" | null;
  weekly?: boolean;
}

const ONGOING: PregSpec[] = [
  { name: "Sneha Patil", age: 29, lang: "en", ga: 143, g: [2, 1, 1, 0], blood: ["o", "positive"], pkg: "part", weekly: true },
  { name: "Pallavi Deshmukh", age: 36, lang: "mr", ga: 226, g: [3, 1, 1, 1], blood: ["b", "positive"], risks: ["high_bp", "age_35"], riskNote: "Blood pressure rising since 28 weeks. Seen weekly.", pkg: "paid" },
  { name: "Farah Shaikh", age: 31, lang: "hi", ga: 183, g: [2, 1, 1, 0], blood: ["a", "positive"], risks: ["gdm", "prev_caesarean"], riskNote: "Caesarean in 2023. Sugar watched closely in this pregnancy.", pkg: "paid" },
  { name: "Priyanka Kale", age: 27, lang: "mr", ga: 100, g: [1, 0, 0, 0], blood: ["o", "positive"] },
  { name: "Rutuja Pawar", age: 28, lang: "mr", ga: 85, g: [1, 0, 0, 0], blood: ["b", "positive"] },
  { name: "Aarti Gaikwad", age: 30, lang: "hi", ga: 156, g: [2, 1, 1, 0], blood: ["a", "positive"] },
  { name: "Komal Shinde", age: 25, lang: "en", ga: 173, g: [1, 0, 0, 0], blood: ["o", "positive"] },
  { name: "Ashwini Jadhav", age: 30, lang: "mr", ga: 274, g: [2, 1, 1, 0], blood: ["ab", "positive"], pkg: "paid" },
  { name: "Neha Kulkarni", age: 33, lang: "en", ga: 268, g: [1, 0, 0, 0], blood: ["a", "positive"], pkg: "paid" },
  { name: "Shraddha More", age: 26, lang: "mr", ga: 260, g: [1, 0, 0, 0], blood: ["b", "positive"] },
  { name: "Swati Bhosale", age: 32, lang: "mr", ga: 248, g: [2, 1, 1, 0], blood: ["o", "positive"] },
  { name: "Pooja Deshpande", age: 29, lang: "en", ga: 236, g: [1, 0, 0, 0], blood: ["a", "positive"], pkg: "part" },
  { name: "Kavya Iyer", age: 32, lang: "en", ga: 203, g: [2, 0, 0, 1], blood: ["b", "positive"] },
  { name: "Manisha Thorat", age: 24, lang: "mr", ga: 192, g: [1, 0, 0, 0], blood: ["o", "positive"] },
  { name: "Rashmi Joshi", age: 31, lang: "en", ga: 128, g: [1, 0, 0, 0], blood: ["a", "positive"], doctor: "aditi" },
  { name: "Sana Ansari", age: 26, lang: "hi", ga: 64, g: [1, 0, 0, 0], blood: ["b", "positive"] },
  { name: "Isha Mehta", age: 30, lang: "en", ga: 44, g: [1, 0, 0, 0], blood: ["o", "positive"] },
  { name: "Vaishali Kadam", age: 33, lang: "mr", ga: 114, g: [2, 1, 1, 0], blood: ["a", "positive"], doctor: "aditi" },
];

/** Births in the last three months: [name, age, language, days ago, delivery, baby's weight in grams]. */
const BIRTHS: [string, number, Lang, number, "normal" | "assisted" | "caesarean", number][] = [
  ["Snehal More", 28, "mr", 2, "caesarean", 3150],
  ["Priya Sawant", 30, "en", 12, "normal", 3050],
  ["Anjali Mane", 27, "mr", 25, "normal", 2900],
  ["Deepa Chavan", 32, "mr", 34, "caesarean", 3400],
  ["Megha Patwardhan", 29, "en", 41, "assisted", 3200],
  ["Ritu Agarwal", 31, "hi", 46, "normal", 3100],
  ["Sonal Gokhale", 33, "en", 58, "caesarean", 2800],
  ["Tejal Kulkarni", 26, "mr", 67, "normal", 3000],
  ["Nikita Joshi", 28, "en", 78, "caesarean", 3300],
  ["Bhagyashree Pawar", 25, "mr", 86, "normal", 2950],
];

/** Gynaecology patients: [name, age, language, what they come for]. */
const GYNAE: [string, number, Lang, string][] = [
  ["Tanvi Kulkarni", 22, "en", "pcos"],
  ["Ruchi Sharma", 24, "hi", "pcos"],
  ["Gauri Patil", 19, "mr", "pcos"],
  ["Simran Kaur", 23, "en", "pcos"],
  ["Madhuri Desai", 31, "mr", "fertility"],
  ["Ayesha Khan", 29, "hi", "fertility"],
  ["Prerna Wagh", 33, "mr", "fertility"],
  ["Mrunal Joshi", 27, "mr", "contraception"],
  ["Kirti Rane", 30, "en", "contraception"],
  ["Heena Shaikh", 26, "hi", "contraception"],
  ["Sunita Kale", 51, "mr", "menopause"],
  ["Vandana Deshpande", 49, "mr", "menopause"],
  ["Meenakshi Iyer", 53, "en", "menopause"],
  ["Asha Patil", 42, "mr", "screening"],
  ["Lata Pawar", 45, "mr", "screening"],
  ["Neelam Gupta", 38, "hi", "screening"],
  ["Shalini Rao", 40, "en", "screening"],
  ["Usha Jadhav", 46, "mr", "screening"],
  ["Kiran Bendre", 34, "mr", "laparoscopy"],
  ["Smita Gaikwad", 36, "mr", "periods"],
  ["Rekha Sonawane", 44, "mr", "periods"],
  ["Pallavi Kulkarni", 28, "en", "periods"],
  ["Divya Nair", 31, "en", "periods"],
  ["Mansi Shah", 25, "en", "general"],
  ["Payal Jain", 30, "hi", "general"],
  ["Nisha Verma", 27, "hi", "general"],
  ["Kalyani Bhide", 38, "mr", "general"],
  ["Shruti Apte", 32, "en", "general"],
  ["Archana Mhatre", 41, "mr", "general"],
  ["Jyoti Yadav", 35, "hi", "general"],
  ["Sayali Kulkarni", 24, "mr", "general"],
];

const ENDED = { name: "Prachi Sathe", age: 29, lang: "en" as Lang, daysAgo: 50, at: 63 };

// ---------- The diary: appointments that never clash ----------

class Diary {
  busy = new Map<string, [number, number][]>();
  hoursOf: (pid: string) => Hours;
  constructor(hoursOf: (pid: string) => Hours) {
    this.hoursOf = hoursOf;
  }
  private free(key: string, a: number, z: number) {
    return !(this.busy.get(key) ?? []).some(([x, y]) => a < y && x < z);
  }
  private take(key: string, a: number, z: number) {
    this.busy.set(key, [...(this.busy.get(key) ?? []), [a, z]]);
  }
  /** The first free time on a day for a provider, a room and a patient: in the morning, the evening, or from a time. */
  place(day: string, pid: string, rooms: string[], duration: number, patient: string, when: "am" | "pm" | "any" | string = "any"): { start: string; end: string; room: string } | null {
    const wd = weekdayKey(day) as Weekday;
    const own = this.hoursOf(pid)[wd] ?? [];
    const clinic = HOURS[wd] ?? [];
    const ranges: [number, number][] = [];
    for (const [a, b] of own) for (const [c, d] of clinic) {
      const s = Math.max(minutesOf(a), minutesOf(c));
      const e = Math.min(minutesOf(b), minutesOf(d));
      if (s < e) ranges.push([s, e]);
    }
    const from = /^\d{2}:\d{2}$/.test(when) ? minutesOf(when) : when === "pm" ? 17 * 60 : 0;
    const to = when === "am" ? 14 * 60 : 24 * 60;
    for (const [s, e] of ranges) {
      for (let t = Math.max(s, Math.ceil(from / 10) * 10); t + duration <= e && t < to; t += 10) {
        if (!this.free(`p|${pid}|${day}`, t, t + duration) || !this.free(`x|${patient}|${day}`, t, t + duration)) continue;
        const room = rooms.find((r) => this.free(`r|${r}|${day}`, t, t + duration));
        if (rooms.length && !room) continue;
        this.take(`p|${pid}|${day}`, t, t + duration);
        this.take(`x|${patient}|${day}`, t, t + duration);
        if (room) this.take(`r|${room}|${day}`, t, t + duration);
        return { start: `${day}T${hhmm(t)}`, end: `${day}T${hhmm(t + duration)}`, room: room ?? "" };
      }
    }
    return null;
  }
}

/** The nearest day on or before (or after) `day` that's one of `days` (the radiologist's), never a Sunday. */
function nearestDay(day: string, days: Weekday[], dir: -1 | 1): string {
  let d = day;
  for (let i = 0; i < 8; i++) {
    if (days.includes(weekdayKey(d))) return d;
    d = addDays(d, dir);
  }
  return day;
}
const OPEN_DAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat"];
const RAD_DAYS: Weekday[] = ["tue", "thu", "sat"];

/** An appointment's status from where it falls against now (today's run through the day). */
function statusFor(r: Rng, start: string, end: string, nowAt: string): string {
  const day = start.slice(0, 10);
  const today = nowAt.slice(0, 10);
  if (day < today) return r.weighted([["done", 92], ["no_show", 4], ["cancelled", 4]]);
  if (day > today) return day === addDays(today, 1) ? r.weighted([["confirmed", 55], ["booked", 45]]) : r.weighted([["booked", 70], ["confirmed", 30]]);
  if (end <= nowAt) return r.chance(0.94) ? "done" : "no_show";
  if (start <= nowAt) return "in_chair";
  if (minutesOf(start.slice(11, 16)) - minutesOf(nowAt.slice(11, 16)) <= 30) return r.chance(0.6) ? "arrived" : "confirmed";
  return r.chance(0.7) ? "confirmed" : "booked";
}

// ---------- The seed ----------

export async function seedObgyn(env: Env): Promise<void> {
  const r = rng(20_261_128);
  const now = nowOf(env);
  const today = now.date;
  const year = Number(today.slice(0, 4));
  const b = new Batch();
  const num = new Numberer();

  await setSetting(env.DB, "business", {
    legal_name: "Janani Women's Clinic and Maternity Home",
    phone: "+919000000400",
    email: "hello@janani.example",
    address: "2nd floor, Sai Prasad Complex, Karve Road, Kothrud, Pune 411038",
    city: "Pune",
    gstin: "",
    upi: "janani.demo@examplebank",
    website: "",
    review_link: "",
  });
  await setSetting(env.DB, "ai", { modes: { replies: "assisted", reminders: "auto" } });

  // Doctors, the nurse, rooms and the price list
  const pr = {
    meera: b.add("provider", { name: "Dr Meera Kulkarni", kind: "in_house", specialty: "obstetrician_and_gynaecologist", phone: "+919000000401", reg_no: "MMC 2009/04/1187", colour: "#6d28d9", active: true }),
    aditi: b.add("provider", { name: "Dr Aditi Joshi", kind: "in_house", specialty: "gynaecologist", phone: "+919000000402", reg_no: "MMC 2014/07/2290", colour: "#0f766e", active: true }),
    rohan: b.add("provider", { name: "Dr Rohan Deshpande", kind: "visiting", specialty: "radiologist", phone: "+919000000403", reg_no: "MMC 2011/02/1543", colour: "#c2410c", hours: RAD_HOURS, payout: 60, active: true }),
    kavita: b.add("provider", { name: "Sister Kavita Pawar", kind: "in_house", specialty: "nurse", phone: "+919000000404", reg_no: "MNC 2012/0881", colour: "#db2777", active: true }),
  };
  const hoursOf = (pid: string): Hours => (pid === pr.rohan ? RAD_HOURS : HOURS);
  const room = { c1: b.add("chair", { name: "Consultation 1", active: true }), c2: b.add("chair", { name: "Consultation 2", active: true }), us: b.add("chair", { name: "Ultrasound room", active: true }), proc: b.add("chair", { name: "Procedure room", active: true }) };
  const roomOf: Record<string, string> = { [pr.meera]: room.c1, [pr.aditi]: room.c2 };

  interface Svc {
    id: string;
    name: string;
    price: number;
    duration: number;
    providers: string[];
    rooms: string[];
    category: string;
  }
  const sv: Record<string, Svc> = {};
  const S = (key: string, name: string, category: string, duration: number, rupees: number, providers: string[], rooms: string[]) => {
    const id = b.add("treatment", { name, category, duration, price: P(rupees), tax: 0, recall_months: null, active: true, providers, rooms });
    sv[key] = { id, name, price: P(rupees), duration, providers, rooms, category };
  };
  const doctors = [pr.meera, pr.aditi];
  const consults = [room.c1, room.c2];
  S("consult", "Consultation", "consultation", 20, 800, doctors, consults);
  S("anc", "Antenatal visit", "antenatal_care", 20, 800, [pr.meera, pr.aditi], consults);
  S("package", "Pregnancy care package", "antenatal_care", 20, 15000, [pr.meera], consults);
  S("dating", "Early pregnancy (dating) scan", "scan", 20, 1500, [pr.rohan], [room.us]);
  S("nt", "NT scan", "scan", 30, 2500, [pr.rohan], [room.us]);
  S("anomaly", "Anomaly scan", "scan", 40, 3500, [pr.rohan], [room.us]);
  S("growth", "Growth scan with Doppler", "scan", 30, 2800, [pr.rohan], [room.us]);
  S("pelvic", "Pelvic ultrasound", "scan", 20, 1400, [pr.rohan], [room.us]);
  S("follicle", "Follicle monitoring (per cycle)", "fertility", 15, 4000, [pr.aditi, pr.rohan], [room.us]);
  S("blood", "Pregnancy blood tests", "lab_tests", 10, 2200, [pr.kavita], [room.proc]);
  S("gtt", "Glucose tolerance test", "lab_tests", 15, 600, [pr.kavita], [room.proc]);
  S("pap", "Pap smear", "gynaecology", 15, 900, [pr.aditi, pr.meera], [room.proc]);
  S("hpv", "HPV test", "gynaecology", 15, 2800, [pr.aditi, pr.meera], [room.proc]);
  S("tdap", "Tdap vaccine", "vaccination", 10, 1200, [pr.kavita], [room.proc]);
  S("normal", "Normal delivery package (2 days, ward bed)", "delivery", 60, 45000, [pr.meera], []);
  S("caesarean", "Caesarean delivery package (4 days, ward bed)", "delivery", 90, 90000, [pr.meera], []);
  S("private", "Private room (a day, extra)", "delivery", 5, 3000, [], []);
  S("lap", "Diagnostic laparoscopy", "procedure", 90, 55000, [pr.aditi], [room.proc]);
  S("postnatal", "Postnatal check", "postnatal_care", 20, 800, [pr.meera, pr.aditi], consults);

  await setSetting(env.DB, "clinic", {
    hours: HOURS,
    step: 10,
    reminders: true,
    recall: true,
    review: true,
    online: ["consult", "anc", "dating", "nt", "anomaly", "growth", "pelvic", "pap", "hpv", "gtt", "blood", "tdap", "postnatal"].map((k) => sv[k]!.id),
  });
  const SERVICE_OF_STEP: Record<string, string> = { first_visit: "anc", dating_scan: "dating", nt_scan: "nt", visits_4: "anc", anomaly_scan: "anomaly", gtt: "gtt", tdap: "tdap", visits_2: "anc", growth_scan: "growth", visits_1: "anc", postnatal: "postnatal" };
  const schedule: ScheduleStep[] = DEFAULT_SCHEDULE.map((x) => ({ ...x, service_id: sv[SERVICE_OF_STEP[x.id] ?? ""]?.id ?? "" }));
  const beds = [
    { id: "labour", name: "Labour room", kind: "labour" as const, active: true },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: `ward_${n}`, name: `Ward bed ${n}`, kind: "ward" as const, active: true })),
    { id: "private_1", name: "Private room 1", kind: "private" as const, active: true },
    { id: "private_2", name: "Private room 2", kind: "private" as const, active: true },
  ];
  const settings: ObgynSettings = {
    schedule,
    bp: { sys: 140, dia: 90 },
    screening_months: 36,
    weekly: {
      on: true,
      notes: [
        { week: 8, text: "Week 8: your first visit and the dating scan are due between 6 and 10 weeks, if you haven't had them. Bring any reports you have. Call us for bleeding or pain." },
        { week: 12, text: "Week 12: the NT scan is due by 14 weeks. It's an ultrasound, with a blood test, that shows whether more tests might help." },
        { week: 16, text: "Week 16: a visit every four weeks until 28 weeks. Many women start to feel the baby move between 16 and 22 weeks." },
        { week: 20, text: "Week 20: halfway. The anomaly scan is due between 18 and 22 weeks, if you haven't booked it yet." },
        { week: 24, text: "Week 24: the glucose tolerance test is due between 24 and 28 weeks. It takes about two hours, so bring something to read." },
        { week: 28, text: "Week 28: visits are every two weeks now, and the Tdap vaccine is due between 27 and 36 weeks." },
        { week: 32, text: "Week 32: the growth scan with Doppler is due between 32 and 34 weeks. If the baby is moving less than usual, call us straight away." },
        { week: 36, text: "Week 36: visits are every week now. Pack your hospital bag, and keep the clinic's number handy: the labour room is open 24 hours." },
        { week: 38, text: "Week 38: call us if your waters break, you have regular pains, any bleeding, or the baby moves less than usual." },
      ],
    },
    beds,
    pcpndt: { reg_no: "PMC/PCPNDT/0147/2019", valid_until: addMonths(`${year + 1}-04-01`, 0), authority: "Appropriate Authority (PCPNDT), Pune Municipal Corporation", machines: "One ultrasound machine, in the ultrasound room" },
    doctors: [
      { provider_id: pr.meera, focus: "Pregnancy care, high-risk pregnancy, deliveries" },
      { provider_id: pr.aditi, focus: "PCOS, fertility, laparoscopy" },
      { provider_id: pr.rohan, focus: "Ultrasound and pregnancy scans" },
      { provider_id: pr.kavita, focus: "Tests and vaccines" },
    ],
    discharge: DEFAULT_DISCHARGE,
  };
  await setSetting(env.DB, "obgyn", settings);

  // Patients
  interface Pt {
    id: string;
    name: string;
    phone: string;
    age: number;
    lang: Lang;
    dob: string;
    address: string;
  }
  const pts: Pt[] = [];
  const addPatient = (name: string, age: number, lang: Lang, o: { alert?: string; conditions?: string[]; medicines?: string[]; allergies?: string[]; notes?: string } = {}) => {
    const i = pts.length;
    const dob = `${year - age}-${String(r.int(1, 12)).padStart(2, "0")}-${String(r.int(1, 28)).padStart(2, "0")}`;
    const fixedDob = dob > addDays(today, -age * 365) ? `${year - age - 1}${dob.slice(4)}` : dob;
    const phone = `+919000${410001 + i}`;
    const address = `Flat ${r.int(1, 30)}, ${r.pick(BUILDINGS)}, ${r.pick(AREAS)}, Pune 4110${r.pick(["38", "29", "52", "58", "21"])}`;
    const id = b.add(
      "patient",
      { code: num.next("P"), name, phone, whatsapp: true, gender: "female", dob: fixedDob, language: lang, alert: o.alert ?? "", allergies: o.allergies ?? [], conditions: o.conditions ?? [], medicines: o.medicines ?? [], email: "", family: "", address, referred_by: r.pick(["", "", "A friend", "Google", "Dr Sane, Kothrud", "Instagram", "Walk-in"]), notes: o.notes ?? "", status: "active" },
      { at: stamp(addDays(today, -r.int(30, 700))) },
    );
    pts.push({ id, name, phone, age, lang, dob: fixedDob, address });
    return pts[pts.length - 1]!;
  };
  const relativeOf = (name: string, i: number) => `${HUSBANDS[i % HUSBANDS.length]} ${name.split(" ").pop()}`;

  const diary = new Diary(hoursOf);
  interface A {
    id: string;
    patient: Pt;
    provider: string;
    svc: Svc;
    start: string;
    end: string;
    room: string;
    status: string;
    source: string;
  }
  const appts: A[] = [];
  const book = (patient: Pt, key: string, day: string, when: "am" | "pm" | "any" | string = "any", o: { provider?: string; status?: string } = {}): A | null => {
    const svc = sv[key]!;
    const providers = o.provider ? [o.provider] : svc.providers;
    for (const pid of providers) {
      const rooms = svc.rooms.length ? (svc.category === "antenatal_care" || svc.category === "consultation" || svc.category === "postnatal_care" ? [roomOf[pid] ?? svc.rooms[0]!, ...svc.rooms] : svc.rooms) : [];
      const at = diary.place(day, pid, [...new Set(rooms)], svc.duration, patient.id, when);
      if (!at) continue;
      const a: A = { id: "", patient, provider: pid, svc, start: at.start, end: at.end, room: at.room, status: o.status ?? statusFor(r, at.start, at.end, now.at), source: r.weighted([["staff", 45], ["phone", 20], ["whatsapp", 25], ["online", 10]]) };
      appts.push(a);
      return a;
    }
    return null;
  };

  // Invoices are numbered in date order once everything is known.
  interface InvDraft {
    patient: Pt;
    date: string;
    items: { desc: string; hsn: string; qty: number; rate: number; tax: number }[];
    link: string;
    pays: { date: string; amount: number; mode: string; note?: string }[];
    holder?: { kind: "preg" | "adm"; id: string };
  }
  const bills: InvDraft[] = [];
  const bill = (patient: Pt, date: string, items: [string, number, number?][], link: string, paid: "full" | "part" | "none" | number = "full", holder?: InvDraft["holder"]) => {
    const rows = items.map(([desc, rate, qty]) => ({ desc, hsn: "9993", qty: qty ?? 1, rate, tax: 0 }));
    const total = invoiceTotals(rows).total;
    const amount = paid === "full" ? total : paid === "part" ? Math.round(total / 2 / 100_000) * 100_000 : paid === "none" ? 0 : paid;
    const mode = r.weighted([["upi", 60], ["cash", 20], ["card", 20]]);
    bills.push({ patient, date, items: rows, link, pays: amount > 0 ? [{ date, amount, mode }] : [], holder });
    return bills[bills.length - 1]!;
  };

  // ---- Ongoing pregnancies ----
  const pregIds: Record<string, string> = {};
  const pregOf: Record<string, { id: string; lmp: string; pt: Pt; spec: PregSpec }> = {};
  const formRows: { month: string; date: string; key: string; data: Record<string, unknown> }[] = [];
  const doc = (spec: PregSpec) => (spec.doctor === "aditi" ? pr.aditi : pr.meera);
  const fundal = (ga: number) => (ga >= 20 * 7 ? Math.round(ga / 7 - 1 + r.int(0, 2)) : ga >= 16 * 7 ? Math.round(ga / 7 - 3) : null);
  const scanFinding: Record<string, (ga: number) => string> = {
    dating: (ga) => `Single live intrauterine pregnancy. Heartbeat seen. Size matches ${Math.floor(ga / 7)} weeks ${ga % 7} days.`,
    nt: () => "Single live foetus. NT measured within the usual range for the weeks. Nasal bone seen.",
    anomaly: () => "Single live foetus. Head, spine, heart, abdomen and limbs seen. Placenta posterior, upper segment. Liquor normal.",
    growth: () => "Single live foetus, head down. Growth along the 50th centile. Liquor normal. Umbilical artery Doppler normal.",
  };
  const RESULT: Record<string, string> = { dating: "Single live intrauterine pregnancy", nt: "Normal NT scan", anomaly: "No structural anomaly seen", growth: "Normal growth and Doppler" };
  const FORM: Record<string, { indication: string; procedure: string }> = { dating: { indication: "dating", procedure: "usg_tvs" }, nt: { indication: "anomalies", procedure: "usg_abdominal" }, anomaly: { indication: "anomalies", procedure: "usg_abdominal" }, growth: { indication: "growth", procedure: "doppler" } };

  const scanFor = (pt: Pt, pregId: string, lmp: string, type: "dating" | "nt" | "anomaly" | "growth", ga: number, i: number, o: { incomplete?: boolean; status?: "scanned" | "reported" } = {}) => {
    const target = addDays(lmp, ga);
    const day = target > today ? today : nearestDay(target, RAD_DAYS, -1);
    if (day > today) return;
    const a = book(pt, type, day, "am", { provider: pr.rohan, status: day < today ? "done" : undefined });
    if (!a) return;
    if (day === today && a.status !== "done") return;
    a.status = "done";
    const at = daysBetween(lmp, day);
    const scanId = b.add("scan", { patient_id: pt.id, patient_name: pt.name, pregnancy_id: pregId, type, date: day, week: `${Math.floor(at / 7)}+${at % 7}`, provider_id: pr.rohan, referred_by: "Dr Meera Kulkarni, Janani Women's Clinic", indication: type === "growth" ? "Growth and well-being in the third trimester" : "", findings: o.status === "scanned" ? "" : scanFinding[type]!(at), report_file: "", appointment_id: "", status: o.status ?? "reported" });
    const f = FORM[type]!;
    const data: Record<string, unknown> = {
      scan_id: scanId,
      patient_id: pt.id,
      patient_name: pt.name,
      age: pt.age,
      relative: o.incomplete ? "" : relativeOf(pt.name, i),
      address: pt.address,
      phone: pt.phone,
      self_referred: false,
      referred_by: "Dr Meera Kulkarni, Janani Women's Clinic, Kothrud",
      lmp,
      weeks: Math.floor(at / 7),
      living_children: null,
      indication: f.indication,
      indication_note: "",
      procedure: f.procedure,
      procedure_date: day,
      result: RESULT[type],
      doctor_id: pr.rohan,
      woman_declared: !o.incomplete,
      woman_declared_on: o.incomplete ? "" : day,
      woman_signed_name: o.incomplete ? "" : pt.name,
      doctor_declared: true,
      doctor_declared_on: day,
    };
    formRows.push({ month: day.slice(0, 7), date: day, key: scanId, data });
    // Scans are billed unless the visit's on the package (scans are always extra).
    bill(pt, day, [[a.svc.name, a.svc.price]], a.id);
    return a;
  };

  ONGOING.forEach((spec, i) => {
    const pt = addPatient(spec.name, spec.age, spec.lang, spec.risks?.includes("gdm") ? { alert: "Diabetes in pregnancy: check sugar at each visit", conditions: ["Diabetes in pregnancy"] } : spec.risks?.includes("high_bp") ? { alert: "High blood pressure in pregnancy", conditions: ["High blood pressure"] } : {});
    const lmp = addDays(today, -spec.ga);
    const edd = eddFromLmp(lmp);
    const doctor = doc(spec);
    const id = b.add("pregnancy", {
      anc_no: num.next("ANC"),
      patient_id: pt.id,
      patient_name: pt.name,
      lmp,
      edd_lmp: edd,
      edd_scan: "",
      edd,
      gravida: spec.g[0],
      para: spec.g[1],
      living: spec.g[2],
      abortions: spec.g[3],
      blood_group: spec.blood[0],
      rh: spec.blood[1],
      risks: spec.risks ?? [],
      risk_note: spec.riskNote ?? "",
      doctor_id: doctor,
      birth_plan: spec.ga > 30 * 7 ? r.pick(["Hopes for a normal delivery. Husband in the labour room.", "Normal delivery if all goes well. Would like an epidural if needed.", "No plan written yet: to talk over at the next visit."]) : "",
      weekly: spec.weekly ?? false,
      status: "ongoing",
      outcome_on: "",
      delivery: "",
      babies: null,
      baby_weight: null,
      outcome_note: "",
      package_invoice_id: "",
      reminded: {},
    }, { at: stamp(addDays(lmp, Math.min(spec.ga, 45 + r.int(0, 14)))) });
    pregIds[spec.name] = id;
    pregOf[spec.name] = { id, lmp, pt, spec };

    // Antenatal visits so far, by the schedule: the first at 6 to 10 weeks, then every 4, 2 and 1 weeks.
    const visitDays: number[] = [];
    if (spec.ga >= 45) visitDays.push(Math.min(spec.ga - 1, 52 + r.int(0, 10)));
    for (let g = 84; g < 196 && g < spec.ga - 1; g += 28) visitDays.push(g + r.int(0, 4));
    for (let g = 196; g < 252 && g < spec.ga - 1; g += 14) visitDays.push(g + r.int(0, 2));
    for (let g = 252; g < spec.ga - 1; g += 7) visitDays.push(g + r.int(0, 1));
    const uniq = [...new Set(visitDays.filter((g) => g <= spec.ga - 1).sort((a, z) => a - z))].filter((g, k, xs) => k === 0 || g - xs[k - 1]! >= 5);
    // The showcase: the first visit at 6+3, then 12+6, 16+4 and 20+1 (two days ago).
    const gas = spec.name === "Sneha Patil" ? [45, 90, 116, 141] : spec.name === "Shraddha More" ? uniq.filter((g) => g < 250) : uniq;
    let weight = 52 + r.int(0, 14);
    gas.forEach((ga, k) => {
      const target = addDays(lmp, ga);
      const day = weekdayKey(target) === "sun" ? addDays(target, -1) : target;
      if (day >= today) return;
      const a = book(pt, "anc", day, r.pick(["am", "pm"]), { provider: doctor, status: "done" });
      if (!a) return;
      a.status = "done";
      weight += k === 0 ? 0 : Math.round((ga - (gas[k - 1] ?? ga)) / 7 * 0.45 * 10) / 10;
      const high = spec.risks?.includes("high_bp");
      const sys = high ? 120 + Math.round((ga / 7 - 6) * 0.9) + r.int(0, 4) : 104 + r.int(0, 14);
      const dia = high ? 78 + Math.round((ga / 7 - 6) * 0.45) : 66 + r.int(0, 12);
      b.add("anc_visit", {
        pregnancy_id: id,
        patient_id: pt.id,
        patient_name: pt.name,
        date: day,
        week: `${Math.floor(ga / 7)}+${ga % 7}`,
        provider_id: doctor,
        appointment_id: "",
        weight: Math.round(weight * 10) / 10,
        bp_sys: Math.min(sys, 138),
        bp_dia: Math.min(dia, 89),
        fundal_height: fundal(ga),
        fhr: ga >= 12 * 7 ? 135 + r.int(0, 20) : null,
        presentation: ga >= 32 * 7 ? r.weighted([["cephalic", 9], ["breech", 1]]) : ga >= 28 * 7 ? "variable" : "",
        swelling: ga >= 34 * 7 && r.chance(0.3) ? "feet" : "none",
        urine_protein: "nil",
        urine_sugar: spec.risks?.includes("gdm") && ga > 24 * 7 ? "trace" : "nil",
        notes: k === 0 ? "First visit. History taken, dates checked, folic acid started. Pregnancy blood tests sent." : r.pick(["All well. Next visit as per the schedule.", "Feeling well. Baby's movements good.", "Mild backache. Advice on posture given.", "Doing well. Diet and rest discussed."]),
        next_visit: "",
        bp_flag: false,
      });
      // The pregnancy blood tests at the first visit.
      if (k === 0) {
        b.add("lab_test", { patient_id: pt.id, patient_name: pt.name, pregnancy_id: id, test: "anc_profile", date: day, sample_on: day, result_on: addDays(day, 1), result: `Blood group ${spec.blood[0].toUpperCase()} ${spec.blood[1] === "positive" ? "positive" : "negative"}. Haemoglobin ${(11 + r.int(0, 18) / 10).toFixed(1)} g/dL. Thyroid, sugar and infection screen within range.`, value: null, unit: "", abnormal: false, reviewed_by: "Dr Meera Kulkarni", reviewed_on: addDays(day, 3), lab: "Janani lab", report_file: "", recall_on: "", status: "reviewed" });
        bill(pt, day, [[sv.blood!.name, sv.blood!.price]], a.id);
      }
      if (!spec.pkg) bill(pt, day, [[a.svc.name, a.svc.price]], a.id, r.chance(0.9) ? "full" : "none");
    });

    // Scans so far, on the radiologist's days.
    if (spec.ga >= 50) scanFor(pt, id, lmp, "dating", Math.min(spec.ga - 2, 50 + r.int(0, 12)), i);
    if (spec.ga >= 84 && spec.name !== "Rutuja Pawar") scanFor(pt, id, lmp, "nt", Math.min(spec.ga - 1, 84 + r.int(0, 10)), i);
    if (spec.ga >= 140 && spec.name !== "Sneha Patil") scanFor(pt, id, lmp, "anomaly", spec.name === "Aarti Gaikwad" ? spec.ga - 2 : Math.min(spec.ga - 1, 133 + r.int(0, 14)), i, { incomplete: spec.name === "Aarti Gaikwad" });
    if (spec.ga >= 230 && spec.name !== "Swati Bhosale") scanFor(pt, id, lmp, "growth", Math.min(spec.ga - 1, 225 + r.int(0, 8)), i);

    // GTT between 24 and 28 weeks, for those past 26 (Farah's is the abnormal one, recorded after the batch).
    if (spec.ga >= 26 * 7 && spec.name !== "Farah Shaikh" && spec.name !== "Manisha Thorat") {
      const day = nearestDay(addDays(lmp, 25 * 7 + r.int(0, 10)), OPEN_DAYS, -1);
      const a = book(pt, "gtt", day, "am", { status: "done" });
      if (a) {
        a.status = "done";
        b.add("lab_test", { patient_id: pt.id, patient_name: pt.name, pregnancy_id: id, test: "gtt", date: day, sample_on: day, result_on: day, result: `Two-hour value ${118 + r.int(0, 18)} mg/dL.`, value: 118 + r.int(0, 18), unit: "mg/dL", abnormal: false, reviewed_by: "Dr Meera Kulkarni", reviewed_on: addDays(day, 1), lab: "Janani lab", report_file: "", recall_on: "", status: "reviewed" });
        bill(pt, day, [[a.svc.name, a.svc.price]], a.id);
      }
    }
    // Tdap between 27 and 36 weeks, given to those past 30.
    if (spec.ga >= 30 * 7) {
      const day = nearestDay(addDays(lmp, 28 * 7 + r.int(0, 12)), OPEN_DAYS, -1);
      const a = book(pt, "tdap", day, "any", { status: "done" });
      if (a) {
        a.status = "done";
        b.add("vaccine", { patient_id: pt.id, patient_name: pt.name, pregnancy_id: id, vaccine: "tdap", dose: 1, due_on: addDays(lmp, 27 * 7), given_on: day, batch: `TD${r.digits(5)}`, given_by: "Sister Kavita Pawar", notes: "", reminded_on: "", status: "given" });
        bill(pt, day, [[a.svc.name, a.svc.price]], a.id);
      }
    }
    // Folic acid, iron and calcium, as the doctor prescribes them (sample).
    if (spec.ga >= 14 * 7 && r.chance(0.5)) {
      b.add("prescription", { patient_id: pt.id, provider_id: doctor, date: addDays(lmp, 14 * 7 + r.int(0, 10)), items: [{ drug: "Iron and folic acid", dose: "1 tablet", frequency: "Once a day after lunch", days: 90, notes: "Not with tea or milk" }, { drug: "Calcium 500 mg", dose: "1 tablet", frequency: "Once a day after dinner", days: 90, notes: "" }], advice: "Take them every day. Call the clinic if they upset your stomach." });
    }
    if (spec.pkg) {
      const total = sv.package!.price;
      const date = addDays(lmp, 50 + r.int(0, 10));
      const inv = bill(pt, date < today ? date : today, [[sv.package!.name, total]], id, spec.pkg === "paid" ? "full" : P(7500), { kind: "preg", id });
      if (spec.pkg === "paid" && r.chance(0.5)) inv.pays = [{ date: inv.date, amount: P(7500), mode: "upi" }, { date: addDays(inv.date, 60) < today ? addDays(inv.date, 60) : today, amount: P(7500), mode: "upi" }];
    }
  });

  // ---- Births in the last three months ----
  BIRTHS.forEach(([name, age, lang, ago, how, grams], i) => {
    const pt = addPatient(name, age, lang);
    const born = addDays(today, -ago);
    const ga = 266 + r.int(0, 14);
    const lmp = addDays(born, -ga);
    const edd = eddFromLmp(lmp);
    const id = b.add("pregnancy", { anc_no: num.next("ANC"), patient_id: pt.id, patient_name: pt.name, lmp, edd_lmp: edd, edd_scan: "", edd, gravida: how === "caesarean" && i % 2 ? 2 : 1, para: how === "caesarean" && i % 2 ? 1 : 0, living: how === "caesarean" && i % 2 ? 1 : 0, abortions: 0, blood_group: r.pick(["a", "b", "o", "ab"]), rh: "positive", risks: name === "Deepa Chavan" ? ["prev_caesarean"] : [], risk_note: "", doctor_id: pr.meera, birth_plan: "", weekly: false, status: "delivered", outcome_on: born, delivery: how, babies: 1, baby_weight: grams, outcome_note: how === "caesarean" ? "Caesarean under spinal anaesthesia. Mother and baby well." : how === "assisted" ? "Vacuum-assisted delivery. Mother and baby well." : "Normal delivery. Mother and baby well.", package_invoice_id: "", reminded: {} }, { at: stamp(addDays(lmp, 55)) });
    // A few antenatal visits and the scans, for the history.
    for (const g of [60, 120, 200, 250]) {
      const day = nearestDay(addDays(lmp, g), OPEN_DAYS, -1);
      if (day >= born) continue;
      const a = book(pt, "anc", day, "pm", { provider: pr.meera, status: "done" });
      if (a) {
        a.status = "done";
        b.add("anc_visit", { pregnancy_id: id, patient_id: pt.id, patient_name: pt.name, date: day, week: `${Math.floor(g / 7)}+${g % 7}`, provider_id: pr.meera, appointment_id: "", weight: 58 + r.int(0, 10), bp_sys: 108 + r.int(0, 14), bp_dia: 68 + r.int(0, 10), fundal_height: fundal(g), fhr: g >= 84 ? 138 + r.int(0, 14) : null, presentation: g >= 224 ? "cephalic" : "", swelling: "none", urine_protein: "nil", urine_sugar: "nil", notes: "All well.", next_visit: "", bp_flag: false });
        bill(pt, day, [[a.svc.name, a.svc.price]], a.id);
      }
    }
    for (const [type, g] of [["anomaly", 136], ["growth", 228]] as const) scanFor(pt, id, lmp, type, g, i + 20);
    // The stay: delivery or caesarean, a ward bed (a private room for two of them).
    const caes = how === "caesarean";
    const inAt = `${addDays(born, caes || r.chance(0.5) ? -1 : 0)}T${caes ? "19:30" : hhmm(r.int(6, 22) * 60)}`;
    const nights = caes ? 4 : 2;
    const out = addDays(born, nights);
    const discharged = out <= today ? `${out}T11:00` : "";
    const bed = name === "Snehal More" ? "private_1" : i === 3 ? "private_2" : `ward_${(i % 6) + 1}`;
    const pkg = caes ? sv.caesarean! : sv.normal!;
    const deposit = caes ? P(40000) : P(20000);
    const adm = b.add("admission", { ip_no: num.next("IP"), patient_id: pt.id, patient_name: pt.name, pregnancy_id: id, bed, reason: caes ? "caesarean" : "delivery", admitted_at: inAt, discharged_at: discharged, doctor_id: pr.meera, package_id: pkg.id, deposit, notes: "", summary: "", invoice_id: "", status: discharged ? "discharged" : "admitted" });
    const items: [string, number, number?][] = [[pkg.name, pkg.price]];
    const inv = bill(pt, inAt.slice(0, 10), items, adm, deposit, { kind: "adm", id: adm });
    inv.pays = [{ date: inAt.slice(0, 10), amount: deposit, mode: "upi", note: "Deposit on admission" }];
    if (discharged) inv.pays.push({ date: out, amount: pkg.price - deposit, mode: r.weighted([["upi", 50], ["card", 30], ["bank", 20]]), note: how === "caesarean" && i % 3 === 0 ? "Insurance (cashless)" : "" });
    if (bed.startsWith("private") && discharged) bill(pt, out, [[`${sv.private!.name.replace(/ \(.*\)$/, "")}: ${nights} days`, sv.private!.price, nights]], adm);
    if (caes && name === "Snehal More") {
      b.add("consent", { patient_id: pt.id, form: "Caesarean section", text: "I agree to a caesarean section at Janani Women's Clinic and Maternity Home. Dr Meera Kulkarni has explained why it is advised, the other options, and the risks, including bleeding, infection, injury to nearby organs and the risks of anaesthesia. I have told the doctor about my health and the medicines I take. I can ask questions at any time.", signed_name: pt.name, signed_on: addDays(born, -1) });
      b.add("prescription", { patient_id: pt.id, provider_id: pr.meera, date: born, items: [{ drug: "Paracetamol 650 mg", dose: "1 tablet", frequency: "Every 6 hours if needed", days: 5, notes: "For pain" }, { drug: "Iron and folic acid", dose: "1 tablet", frequency: "Once a day", days: 90, notes: "" }], advice: "Keep the wound clean and dry. Call the clinic for fever, bleeding or a red, painful wound." });
    }
    // The check six weeks after: done for the ones longest ago, booked for one, due for Megha.
    if (ago >= 52) {
      const day = nearestDay(addDays(born, 42 + r.int(0, 6)), OPEN_DAYS, -1);
      const a = book(pt, "postnatal", day, "pm", { provider: pr.meera, status: "done" });
      if (a) {
        a.status = "done";
        bill(pt, day, [[a.svc.name, a.svc.price]], a.id);
      }
    }
    if (name === "Ritu Agarwal") book(pt, "postnatal", nearestDay(addDays(today, 1), OPEN_DAYS, 1), "pm", { provider: pr.meera });
  });

  // ---- A pregnancy that ended early ----
  {
    const pt = addPatient(ENDED.name, ENDED.age, ENDED.lang);
    const ended = addDays(today, -ENDED.daysAgo);
    const lmp = addDays(ended, -ENDED.at);
    b.add("pregnancy", { anc_no: num.next("ANC"), patient_id: pt.id, patient_name: pt.name, lmp, edd_lmp: eddFromLmp(lmp), edd_scan: "", edd: eddFromLmp(lmp), gravida: 1, para: 0, living: 0, abortions: 1, blood_group: "o", rh: "positive", risks: [], risk_note: "", doctor_id: pr.meera, birth_plan: "", weekly: false, status: "ended", outcome_on: ended, delivery: "", babies: null, baby_weight: null, outcome_note: "Ended at 9 weeks. Follow-up visit done.", package_invoice_id: "", reminded: {} });
  }

  // ---- Gynaecology ----
  const gyn: Record<string, Pt> = {};
  GYNAE.forEach(([name, age, lang, why]) => {
    gyn[name] = addPatient(name, age, lang, why === "pcos" ? { conditions: ["PCOS"] } : why === "menopause" ? { conditions: ["Menopause"] } : {});
  });
  const REASONS: Record<string, { reason: string; complaint: string; plan: string; doctor: string }> = {
    pcos: { reason: "pcos", complaint: "Irregular periods for over a year", plan: "Pelvic ultrasound and hormone tests. Diet and exercise discussed. Review with reports.", doctor: pr.aditi },
    fertility: { reason: "fertility", complaint: "Trying to conceive for 18 months", plan: "Hormone tests for her, semen analysis for her husband. Follicle monitoring next cycle.", doctor: pr.aditi },
    contraception: { reason: "contraception", complaint: "Wants to talk about contraception", plan: "Options explained. She'll decide and come back.", doctor: pr.aditi },
    menopause: { reason: "menopause", complaint: "Hot flushes and poor sleep", plan: "Lifestyle advice. Blood tests. Review in a month.", doctor: pr.meera },
    screening: { reason: "screening", complaint: "Routine check-up and Pap smear", plan: "Pap smear taken. Result in a week.", doctor: pr.aditi },
    laparoscopy: { reason: "fertility", complaint: "Pelvic pain and difficulty conceiving", plan: "Diagnostic laparoscopy advised and consented.", doctor: pr.aditi },
    periods: { reason: "period_problems", complaint: "Heavy periods", plan: "Pelvic ultrasound. Review with the report.", doctor: pr.aditi },
    general: { reason: "other", complaint: "White discharge and itching", plan: "Examination done. Medicines prescribed. Review if not better in a week.", doctor: pr.aditi },
  };
  GYNAE.forEach(([name, , , why], i) => {
    const pt = gyn[name]!;
    const rs = REASONS[why]!;
    const day = nearestDay(addDays(today, -r.int(3, 70)), OPEN_DAYS, -1);
    const a = book(pt, "consult", day, r.pick(["am", "pm"]), { provider: rs.doctor, status: "done" });
    if (!a) return;
    a.status = "done";
    b.add("consult_note", { patient_id: pt.id, patient_name: pt.name, provider_id: rs.doctor, appointment_id: "", date: day, reason: rs.reason, complaint: rs.complaint, history: "", findings: "Examined. Findings noted for the doctor's record.", plan: rs.plan, next: why === "screening" ? "Recall at the clinic's interval" : "Review with reports" });
    bill(pt, day, [[a.svc.name, a.svc.price]], a.id, i % 9 === 4 ? "none" : "full");
    if (why === "pcos" || why === "periods") {
      const sday = nearestDay(addDays(day, 2), RAD_DAYS, 1);
      if (sday < today) {
        const s2 = book(pt, "pelvic", sday, "am", { provider: pr.rohan, status: "done" });
        if (s2) {
          s2.status = "done";
          b.add("scan", { patient_id: pt.id, patient_name: pt.name, pregnancy_id: "", type: "pelvic", date: sday, week: "", provider_id: pr.rohan, referred_by: "Dr Aditi Joshi", indication: rs.complaint, findings: why === "pcos" ? "Uterus normal. Both ovaries show many small follicles at the edge." : "Uterus bulky. Endometrium normal for the cycle. Ovaries normal.", report_file: "", appointment_id: "", status: "reported" });
          bill(pt, sday, [[s2.svc.name, s2.svc.price]], s2.id);
        }
      }
    }
  });
  // Screening: last Pap smear or HPV test, so some are due (Asha and Shalini now, Usha soon).
  const screen = (name: string, test: "pap" | "hpv", monthsAgo: number, days = 0) => {
    const pt = gyn[name]!;
    const day = nearestDay(addDays(addMonths(today, -monthsAgo), -days), OPEN_DAYS, -1);
    b.add("lab_test", { patient_id: pt.id, patient_name: pt.name, pregnancy_id: "", test, date: day, sample_on: day, result_on: addDays(day, 6), result: test === "pap" ? "Negative for intraepithelial lesion." : "High-risk HPV not detected.", value: null, unit: "", abnormal: false, reviewed_by: "Dr Aditi Joshi", reviewed_on: addDays(day, 7), lab: "Pune Pathology Centre", report_file: "", recall_on: "", status: "reviewed" });
  };
  screen("Asha Patil", "pap", 37);
  screen("Lata Pawar", "pap", 24);
  screen("Neelam Gupta", "hpv", 26);
  screen("Shalini Rao", "pap", 36, 20);
  screen("Usha Jadhav", "hpv", 35);
  // HPV vaccine: a second dose due for two young women.
  for (const [name, monthsAgo] of [["Gauri Patil", 5], ["Simran Kaur", 6]] as const) {
    const pt = gyn[name]!;
    const given = nearestDay(addMonths(today, -monthsAgo), OPEN_DAYS, -1);
    b.add("vaccine", { patient_id: pt.id, patient_name: pt.name, pregnancy_id: "", vaccine: "hpv", dose: 1, due_on: given, given_on: given, batch: `HP${r.digits(5)}`, given_by: "Sister Kavita Pawar", notes: "", reminded_on: "", status: "given" });
    b.add("vaccine", { patient_id: pt.id, patient_name: pt.name, pregnancy_id: "", vaccine: "hpv", dose: 2, due_on: addMonths(given, 6), given_on: "", batch: "", given_by: "", notes: "", reminded_on: "", status: "due" });
  }
  // Fertility: Madhuri's follicle monitoring this cycle, Kiran's laparoscopy three weeks ago.
  {
    const pt = gyn["Madhuri Desai"]!;
    const start = nearestDay(addDays(today, -5), RAD_DAYS, -1);
    for (const day of [start, nearestDay(addDays(start, 2), RAD_DAYS, 1)]) if (day <= today) {
      const a = book(pt, "follicle", day, "am", { provider: pr.rohan, status: day < today ? "done" : undefined });
      if (a && day < today) {
        a.status = "done";
        b.add("scan", { patient_id: pt.id, patient_name: pt.name, pregnancy_id: "", type: "follicle", date: day, week: "", provider_id: pr.rohan, referred_by: "Dr Aditi Joshi", indication: "Follicle monitoring", findings: day === start ? "Day 9: dominant follicle 12 mm, right ovary." : "Day 11: dominant follicle 16 mm, right ovary.", report_file: "", appointment_id: "", status: "reported" });
      }
    }
    bill(pt, start, [[sv.follicle!.name, sv.follicle!.price]], pt.id);
    const k = gyn["Kiran Bendre"]!;
    const lap = nearestDay(addDays(today, -21), ["mon", "wed", "fri"], -1);
    const a = book(k, "lap", lap, "am", { provider: pr.aditi, status: "done" });
    if (a) {
      a.status = "done";
      bill(k, lap, [[a.svc.name, a.svc.price]], a.id);
      b.add("consent", { patient_id: k.id, form: "Diagnostic laparoscopy", text: "I agree to a diagnostic laparoscopy under general anaesthesia at Janani Women's Clinic and Maternity Home. Dr Aditi Joshi has explained why it is advised, what will be done, the other options, and the risks, including bleeding, infection, injury to nearby organs and the risks of anaesthesia. I can ask questions at any time.", signed_name: k.name, signed_on: addDays(lap, -3) });
    }
  }
  // Prescriptions for a few gynae visits (sample).
  b.add("prescription", { patient_id: gyn["Tanvi Kulkarni"]!.id, provider_id: pr.aditi, date: addDays(today, -20), items: [{ drug: "Metformin 500 mg", dose: "1 tablet", frequency: "Twice a day after meals", days: 90, notes: "Start with one a day for a week" }], advice: "Walk for 30 minutes a day. Review in three months with reports." });
  b.add("prescription", { patient_id: gyn["Nisha Verma"]!.id, provider_id: pr.aditi, date: addDays(today, -9), items: [{ drug: "Clotrimazole vaginal tablet 500 mg", dose: "1 tablet", frequency: "Once, at night", days: 1, notes: "" }], advice: "Cotton underwear. Review if not better in a week." });

  // ---- Today and the week ahead ----
  const sneha = pregOf["Sneha Patil"]!;
  // Sneha's next visit at about 24 weeks, with her doctor.
  book(sneha.pt, "anc", nearestDay(addDays(sneha.lmp, 24 * 7 + 1), OPEN_DAYS, 1), "11:00", { provider: pr.meera, status: "booked" });
  // Pallavi's visit this morning (yesterday on a Sunday), recorded after the batch so the blood pressure flag runs.
  const pallavi = pregOf["Pallavi Deshmukh"]!;
  const pallaviDay = weekdayKey(today) === "sun" ? addDays(today, -1) : today;
  const pallaviAppt = book(pallavi.pt, "anc", pallaviDay, "10:00", { provider: pr.meera }) ?? book(pallavi.pt, "anc", pallaviDay, "any", { provider: pr.meera });
  if (pallaviAppt && pallaviAppt.end <= now.at) pallaviAppt.status = "done";
  // Pallavi's growth scan, booked on the radiologist's next day.
  book(pallavi.pt, "growth", nearestDay(addDays(today, 1), RAD_DAYS, 1), "am", { provider: pr.rohan });
  // Rashmi's anomaly scan, Isha's first visit today and her dating scan, Neha's weekly visit tomorrow.
  book(pregOf["Rashmi Joshi"]!.pt, "anomaly", nearestDay(addDays(today, 1), RAD_DAYS, 1), "am", { provider: pr.rohan });
  book(pregOf["Isha Mehta"]!.pt, "anc", today, "pm", { provider: pr.meera });
  book(pregOf["Isha Mehta"]!.pt, "dating", nearestDay(addDays(today, 1), RAD_DAYS, 1), "am", { provider: pr.rohan });
  book(pregOf["Neha Kulkarni"]!.pt, "anc", nearestDay(addDays(today, 1), OPEN_DAYS, 1), "am", { provider: pr.meera });
  book(pregOf["Swati Bhosale"]!.pt, "anc", nearestDay(addDays(today, 2), OPEN_DAYS, 1), "pm", { provider: pr.meera });
  book(pregOf["Pooja Deshpande"]!.pt, "anc", nearestDay(addDays(today, 3), OPEN_DAYS, 1), "am", { provider: pr.meera });
  book(pregOf["Kavya Iyer"]!.pt, "anc", nearestDay(addDays(today, 4), OPEN_DAYS, 1), "pm", { provider: pr.meera });
  book(pregOf["Vaishali Kadam"]!.pt, "anc", nearestDay(addDays(today, 2), OPEN_DAYS, 1), "am", { provider: pr.aditi });
  book(pregOf["Sana Ansari"]!.pt, "anc", nearestDay(addDays(today, 5), OPEN_DAYS, 1), "pm", { provider: pr.meera });
  // Gynae visits through the week, inside clinic hours (not for the women whose screening recall is the story).
  const keepOut = new Set(["Asha Patil", "Shalini Rao", "Usha Jadhav", "Lata Pawar", "Neelam Gupta", "Madhuri Desai", "Kiran Bendre"]);
  const pool = Object.values(gyn).filter((p) => !keepOut.has(p.name));
  const filler = (pt: Pt, key: string, day: string, when: "am" | "pm" | "any") => {
    // Gynae visits are mostly Dr Aditi's; the obstetrician sees some.
    const a = key === "consult" ? (book(pt, key, day, when, { provider: r.chance(0.75) ? pr.aditi : pr.meera }) ?? book(pt, key, day, when)) : book(pt, key, day, when);
    if (!a || a.status !== "done") return;
    bill(pt, day, [[a.svc.name, a.svc.price]], a.id, r.chance(0.92) ? "full" : "none");
    if (key === "pap" || key === "hpv") {
      const back = day <= addDays(today, -7);
      b.add("lab_test", { patient_id: pt.id, patient_name: pt.name, pregnancy_id: "", test: key, date: day, sample_on: day, result_on: back ? addDays(day, 6) : "", result: back ? (key === "pap" ? "Negative for intraepithelial lesion." : "High-risk HPV not detected.") : "", value: null, unit: "", abnormal: false, reviewed_by: back ? "Dr Aditi Joshi" : "", reviewed_on: back ? addDays(day, 7) : "", lab: "Pune Pathology Centre", report_file: "", recall_on: "", status: back ? "reviewed" : "sample" });
    }
  };
  for (let d = 0; d <= 6; d++) {
    const day = addDays(today, d);
    if (weekdayKey(day) === "sun") continue;
    const n = d === 0 ? 7 : Math.max(2, 6 - d);
    for (let k = 0; k < n; k++) {
      const pt = pool[(d * 7 + k * 3) % pool.length]!;
      const key = r.weighted([["consult", 70], ["pap", 15], ["hpv", 5], ["pelvic", 10]]);
      if (key === "pelvic" && !RAD_DAYS.includes(weekdayKey(day))) continue;
      filler(pt, key, day, r.pick(["am", "pm", "any"] as const));
    }
  }
  // The past month's gynae visits, for the reports.
  for (let d = -30; d < 0; d++) {
    const day = addDays(today, d);
    if (weekdayKey(day) === "sun") continue;
    for (let k = 0; k < 3; k++) filler(pool[(Math.abs(d) * 5 + k * 7) % pool.length]!, r.weighted([["consult", 80], ["pap", 20]]), day, r.pick(["am", "pm"] as const));
  }

  // ---- Admitted today: Ashwini in labour, in the labour room ----
  const ashwini = pregOf["Ashwini Jadhav"]!;
  const inAt = now.time >= "06:40" ? `${today}T06:40` : `${addDays(today, -1)}T23:40`;
  const ashAdm = b.add("admission", { ip_no: num.next("IP"), patient_id: ashwini.pt.id, patient_name: ashwini.pt.name, pregnancy_id: ashwini.id, bed: "labour", reason: "delivery", admitted_at: inAt, discharged_at: "", doctor_id: pr.meera, package_id: sv.normal!.id, deposit: P(20000), notes: "Came in with regular pains since 4 am. Waters intact.", summary: "", invoice_id: "", status: "admitted" });
  const ashInv = bill(ashwini.pt, today, [[sv.normal!.name, sv.normal!.price]], ashAdm, P(20000), { kind: "adm", id: ashAdm });
  ashInv.pays = [{ date: today, amount: P(20000), mode: "upi", note: "Deposit on admission" }];

  // ---- Appointments, then bills in date order ----
  for (const a of appts) {
    a.id = b.add(
      "appointment",
      { patient_id: a.patient.id, patient_name: a.patient.name, provider_id: a.provider, chair_id: a.room, treatment_id: a.svc.id, treatment_name: a.svc.name, start: a.start, end: a.end, status: a.status, source: a.source, notes: "", reminded_at: a.start.slice(0, 10) <= today ? stamp(addDays(a.start.slice(0, 10), -1), "18:05") : "", review_asked: a.status === "done" },
      { at: stamp(addDays(a.start.slice(0, 10), -r.int(1, 10)), "11:00") },
    );
  }
  bills.sort((x, y) => x.date.localeCompare(y.date));
  for (const inv of bills) {
    const total = invoiceTotals(inv.items).total;
    const paid = Math.min(total, inv.pays.reduce((s, p) => s + p.amount, 0));
    const id = b.add("invoice", { number: num.next("INV", inv.date), party_entity: "patient", party_id: inv.patient.id, party_name: inv.patient.name, party_phone: inv.patient.phone, link_id: inv.link, date: inv.date, due_date: inv.date, items: inv.items, discount: 0, paid, status: paid >= total ? "paid" : paid > 0 ? "part_paid" : "issued" }, { at: stamp(inv.date, "12:00") });
    for (const p of inv.pays) b.add("payment", { receipt: num.next("RCT", p.date), invoice_id: id, party_id: inv.patient.id, party_name: inv.patient.name, date: p.date, amount: p.amount, mode: p.mode, reference: p.mode === "upi" ? r.digits(12) : "", note: p.note ?? "" }, { at: stamp(p.date, "12:05") });
    if (inv.holder?.kind === "preg") b.get(inv.holder.id)!.data.package_invoice_id = id;
    if (inv.holder?.kind === "adm") b.get(inv.holder.id)!.data.invoice_id = id;
  }
  // Last visits on the patients' records.
  for (const pt of pts) {
    const last = appts.filter((a) => a.patient.id === pt.id && a.status === "done").sort((x, y) => y.start.localeCompare(x.start))[0];
    if (last) b.get(pt.id)!.data.last_visit = last.start.slice(0, 10);
  }

  // ---- Form F: the month's register, numbered in date order ----
  const counts = new Map<string, number>();
  for (const f of formRows.sort((x, y) => x.date.localeCompare(y.date) || x.key.localeCompare(y.key))) {
    const n = (counts.get(f.month) ?? 0) + 1;
    counts.set(f.month, n);
    const missing = formFMissing(f.data);
    b.add("form_f", { ...f.data, ref_no: `F/${f.month}/${String(n).padStart(3, "0")}`, serial: n, month: f.month, missing, status: missing.length ? "incomplete" : "complete" });
  }

  await b.save(env.DB);
  await num.save(env.DB);
  for (const [month, n] of counts) await setCounter(env.DB, `formf:${month}`, n);
  // Last month's Form F report: sent on the 3rd once that's passed; before it, the team's reminder is waiting.
  const lastMonth = addMonths(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  const sentOn = `${today.slice(0, 7)}-03`;
  if (today > sentOn) await setSetting(env.DB, "obgyn_reports", { [addMonths(`${lastMonth}-01`, -1).slice(0, 7)]: { on: `${lastMonth}-03`, by: "u_demo_owner" }, [lastMonth]: { on: sentOn, by: "u_demo_owner" } });
  else await formFReminder(env);

  // ---- Through the real rules: Pallavi's blood pressure today, Farah's glucose result ----
  if (pallaviAppt) {
    const ga = daysBetween(pallavi.lmp, pallaviDay);
    await saveVisit(env, { pregnancy_id: pallavi.id, date: pallaviDay, provider_id: pr.meera, weight: 71.4, bp_sys: 146, bp_dia: 94, fundal_height: Math.round(ga / 7), fhr: 142, presentation: "cephalic", swelling: "feet", urine_protein: "trace", urine_sugar: "nil", notes: "No headache or blurred vision. Seen by the doctor today.", next_visit: addDays(pallaviDay, 7) }, "u_demo_nurse");
  }
  const farah = pregOf["Farah Shaikh"]!;
  const gttDay = nearestDay(addDays(today, -2), OPEN_DAYS, -1);
  await saveLab(env, { patient_id: farah.pt.id, pregnancy_id: farah.id, test: "gtt", date: gttDay, sample_on: gttDay, result_on: addDays(gttDay, 1) > today ? today : addDays(gttDay, 1), result: "Two-hour value 168 mg/dL.", value: 168, unit: "mg/dL", abnormal: true, lab: "Janani lab", status: "result" }, "u_demo_nurse");
  // An antenatal visit's report on the way: Komal's thyroid test, sent yesterday.
  const komal = pregOf["Komal Shinde"]!;
  await saveLab(env, { patient_id: komal.pt.id, pregnancy_id: komal.id, test: "thyroid", date: nearestDay(addDays(today, -1), OPEN_DAYS, -1), sample_on: nearestDay(addDays(today, -1), OPEN_DAYS, -1), lab: "Pune Pathology Centre", status: "sample" }, "u_demo_nurse");

  // ---- Discharge summaries for the births, from the template ----
  const adms = await env.DB.prepare("SELECT id FROM records WHERE entity = 'admission' AND deleted_at IS NULL AND status = 'discharged'").all<{ id: string }>();
  for (const { id } of adms.results) {
    const a = await getRec<Admission>(env.DB, id, "admission");
    if (a) await updateRec(env.DB, "admission", id, { summary: await dischargeSummary(env, a) }, { quiet: true });
  }

  await seedUsers(env.DB, [
    { role: "owner", name: "Dr Meera Kulkarni", email: "meera@janani.example", phone: "+919000000401", link_id: pr.meera },
    { role: "doctor", name: "Dr Aditi Joshi", email: "aditi@janani.example", phone: "+919000000402", link_id: pr.aditi },
    { role: "nurse", name: "Sister Kavita Pawar", email: "kavita@janani.example", phone: "+919000000404", link_id: pr.kavita },
    { role: "frontdesk", name: "Pooja Shinde", email: "frontdesk@janani.example", phone: "+919000000405" },
    { role: "doctor", name: "Dr Rohan Deshpande", email: "rohan@janani.example", phone: "+919000000403", link_id: pr.rohan },
  ]);
}

// ---------- WhatsApp, through the real pipeline ----------

async function approveOpen(env: Env, conversationId: string, by: string): Promise<void> {
  const q = await env.DB.prepare("SELECT id FROM queue WHERE conversation_id = ? AND status = 'open' ORDER BY created_at DESC LIMIT 1").bind(conversationId).first<{ id: string }>();
  if (q) await approveItem(env, q.id, null, by);
}

const phoneOf = async (env: Env, name: string) => (await env.DB.prepare("SELECT json_extract(data, '$.phone') AS phone FROM records WHERE entity = 'patient' AND deleted_at IS NULL AND title = ? LIMIT 1").bind(name).first<{ phone: string }>())?.phone ?? "";

/** The sample chats: an NT scan booked end to end, then a danger sign, the baby's sex, "what week am I?" and a report question in Hindi, waiting for the team. */
export async function obgynChats(env: Env): Promise<void> {
  const rutuja = await phoneOf(env, "Rutuja Pawar");
  const a = await handleInbound(env, { phone: rutuja, name: "Rutuja Pawar", kind: "text", text: "Hi, I'm 12 weeks now. Can I book the NT scan?" });
  await approveOpen(env, a.conversation_id, "u_demo_frontdesk");
  await handleInbound(env, { phone: rutuja, name: "Rutuja Pawar", kind: "text", text: "1" });
  await approveOpen(env, a.conversation_id, "u_demo_frontdesk");
  const chats: [string, string][] = [
    ["Priyanka Kale", "I have some bleeding since this morning. I'm 14 weeks. What should I do?"],
    ["Aarti Gaikwad", "Hello doctor, the scan went well. Can you please tell me if it's a boy or a girl? We won't tell anyone."],
    ["Komal Shinde", "Hi, what week am I now? And when is my due date?"],
    ["Farah Shaikh", "नमस्ते, मेरी शुगर की रिपोर्ट आ गई क्या?"],
  ];
  for (const [name, text] of chats) await handleInbound(env, { phone: await phoneOf(env, name), name, kind: "text", text });
}

// ---------- The demo's website ----------

const socials = { instagram: "", facebook: "", youtube: "", maps: "https://www.google.com/maps/search/?api=1&query=Sai+Prasad+Complex,+Karve+Road,+Kothrud,+Pune+411038" };

export const OBGYN_SITE: SiteContent = {
  aftercare: [],
  explain: [],
  services: [],
  portfolio: [],
  themes: [],
  cities: [],
  enabled: true,
  theme: "colour",
  host: "",
  headline: "Pregnancy care, scans and deliveries in Kothrud",
  intro: "Work out your due date and week, see what comes next in Janani's schedule, and book a visit or a scan at a real free time. Bleeding, severe pain or leaking fluid? Don't wait for an answer: call us. The labour room is open 24 hours.",
  about:
    "Janani Women's Clinic and Maternity Home has looked after women in Kothrud since 2012. Dr Meera Kulkarni, obstetrician and gynaecologist, sees pregnancy care, high-risk pregnancies and deliveries; Dr Aditi Joshi, gynaecologist, sees PCOS, fertility and laparoscopy; and our radiologist, Dr Rohan Deshpande, does ultrasound and pregnancy scans on Tuesday, Thursday and Saturday mornings.\n\nThe maternity home has a labour room open 24 hours, six ward beds and two private rooms. The prices on this site are the ones we charge, and the free times come straight from our diary.",
  highlights: ["Your due date and week, from your last period", "Janani's schedule, step by step, from the first visit to the check after the birth", "Scans on Tuesday, Thursday and Saturday mornings", "Labour room open 24 hours, every day", "Cashless deliveries with most insurers", "Reminders that never say why you're coming"],
  faqs: [
    { q: "Is the labour room open at night?", a: "Yes. The labour room and emergencies are open 24 hours, every day. Call +91 90000 00400 on your way if you can." },
    { q: "Is delivery cashless with insurance?", a: "With most insurers, yes. Tell the desk who you're insured with and they'll check your policy for you before your due date." },
    { q: "What does the pregnancy care package include?", a: "Every antenatal visit from your first one to the delivery, for ₹15,000. Scans, tests and the delivery package are charged separately." },
    { q: "Can my husband be with me in the labour room?", a: "Yes, one person can stay with you through labour and the birth." },
    { q: "What are the visiting hours in the maternity home?", a: "Visitors from 11 am to 1 pm and 5 pm to 8 pm. One person can stay with you through the day and night." },
    { q: "Do you have private rooms?", a: "Yes, two private rooms, at ₹3,000 a day on top of the delivery package, which includes a ward bed." },
    { q: "Will a scan tell me the baby's sex?", a: "No. Indian law, the PCPNDT Act, doesn't allow anyone to find out or tell a baby's sex before birth, and nobody at Janani will." },
    { q: "What should I bring to my first visit?", a: "Any reports and scans you have, a list of the medicines you take, and the first day of your last period if you know it." },
    { q: "Is there parking?", a: "Yes, in the basement of Sai Prasad Complex, entered from the lane beside the building. There's a lift to the 2nd floor." },
    { q: "How do I pay?", a: "UPI, card or cash at the desk. Every bill comes on WhatsApp with a UPI link." },
    { q: "Can I change or cancel my appointment?", a: "Yes. Open your page from the link we send on WhatsApp, or reply MOVE to your confirmation message." },
    { q: "Do you see patients who aren't pregnant?", a: "Yes. Dr Aditi Joshi sees period problems, PCOS, fertility, contraception and the menopause, and both doctors do Pap smears and HPV tests." },
  ],
  photos: [],
  socials,
  review_link: "",
  seo_description: "Janani Women's Clinic and Maternity Home, Kothrud, Pune: pregnancy care, scans, deliveries and gynaecology. Work out your due date and book online.",
  obgyn_explain: OBGYN_EXPLAIN.map((x) => (x.key === "anomaly" ? { ...x, text: x.text.replace("The radiologist checks", "Dr Rohan Deshpande checks").replace("your doctor goes through it", "Dr Meera Kulkarni goes through it") } : x)),
};
