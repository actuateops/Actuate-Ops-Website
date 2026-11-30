// Janani Women's Clinic, Kothrud, Pune: OB/GYN OS's made-up demo clinic.
// So far its business details, its team (one person per role, ids
// u_demo_<role>), two doctors, three rooms and a short list of services, so
// the clinic core's calendar and booking page have something to show.
// Patients, appointments and OB/GYN's own records come later.

import { setSetting } from "../../db.ts";
import type { Env } from "../../env.ts";
import { Batch, seedUsers } from "../../seed/kit.ts";

const P = (rupees: number) => rupees * 100;

export async function seedObgyn(env: Env): Promise<void> {
  await setSetting(env.DB, "business", {
    legal_name: "Janani Women's Clinic",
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

  const b = new Batch();
  const meera = b.add("provider", { name: "Dr Meera Kulkarni", kind: "in_house", specialty: "obstetrician_and_gynaecologist", phone: "+919000000401", reg_no: "MMC 2009/04/1187", colour: "#6d28d9", active: true });
  const aditi = b.add("provider", { name: "Dr Aditi Deshpande", kind: "in_house", specialty: "gynaecologist", phone: "+919000000402", reg_no: "MMC 2014/07/2290", colour: "#0f766e", active: true });
  for (const name of ["Consulting room 1", "Consulting room 2", "Scan room"]) b.add("chair", { name, active: true });
  const service = (name: string, category: string, duration: number, rupees: number) => b.add("treatment", { name, category, duration, price: P(rupees), tax: 0, recall_months: null, active: true });
  service("Consultation", "consultation", 20, 800);
  service("Antenatal check-up", "antenatal_care", 30, 1000);
  service("Pregnancy ultrasound", "scan", 30, 2500);
  service("Pap smear", "gynaecology", 20, 1200);
  await b.save(env.DB);

  await seedUsers(env.DB, [
    { role: "owner", name: "Dr Meera Kulkarni", email: "meera@janani.example", phone: "+919000000401", link_id: meera },
    { role: "doctor", name: "Dr Aditi Deshpande", email: "aditi@janani.example", phone: "+919000000402", link_id: aditi },
    { role: "nurse", name: "Sunita Pawar", email: "sunita@janani.example", phone: "+919000000403" },
    { role: "frontdesk", name: "Rohini Joshi", email: "frontdesk@janani.example", phone: "+919000000404" },
  ]);
}
