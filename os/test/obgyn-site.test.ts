// OB/GYN OS's website and a patient's own page, against the demo.

import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Boot } from "../shared/api.ts";
import type { Rec } from "../shared/schema.ts";
import type { AskResponse, Card, MeLinkResponse, MePage, SiteAnswer, SiteResponse, SlotsCard } from "../shared/site.ts";
import type { MeObgyn, ObgynDoctorCard, ObgynDueCard, ObgynExplainCard, ObgynPackagesCard, OpenResponse } from "../shared/products/obgyn/site.ts";
import { addDays, formatDate, weekdayKey } from "../shared/dates.ts";

const { env } = makeEnv("obgyn");
const b = browser(env);
let ipSeq = 0;
const ip = () => ({ "cf-connecting-ip": `198.51.100.${++ipSeq}` });
const plain = (a: { reply: string; cards?: Card[] }) => expect(`${a.reply} ${JSON.stringify(a.cards ?? [])}`).not.toMatch(/[!—]/);
const card = <T extends Card>(a: { cards: Card[] }, type: T["type"]) => a.cards.find((c) => c.type === type) as T | undefined;
const ask = async (message: string, context?: unknown) => {
  const r = await b.call<AskResponse>("POST", "/api/public/site/ask", { message, ...(context ? { context } : {}) }, ip());
  expect(r.status, r.text).toBe(200);
  plain(r.json);
  return r.json;
};
const RAD = ["tue", "thu", "sat"];

describe("OB/GYN OS website", () => {
  let boot: Boot;
  let site: SiteResponse;
  beforeAll(async () => {
    boot = (await b.get<Boot>("/api/boot")).json;
    const r = await b.get<SiteResponse>("/api/public/site");
    expect(r.status, r.text).toBe(200);
    site = r.json;
  });

  it("serves the live data the pages show: doctors and their next free times, prices, packages, hours, the labour room and the schedule", () => {
    expect(site.product).toBe("obgyn");
    const o = site.obgyn!;
    expect(o.doctors.map((d) => d.name)).toEqual(["Dr Meera Kulkarni", "Dr Aditi Joshi", "Dr Rohan Deshpande"]);
    const rohan = o.doctors.find((d) => d.name === "Dr Rohan Deshpande")!;
    expect(rohan.kind).toBe("visiting");
    expect(rohan.days).toEqual(["tue", "thu", "sat"]);
    expect(rohan.days_label).toBe("Tuesdays, Thursdays and Saturdays, 10 am to 1 pm");
    if (rohan.next) expect(RAD).toContain(weekdayKey(rohan.next.date));
    expect(o.doctors[0]!.focus).toBe("Pregnancy care, high-risk pregnancy, deliveries");
    expect(o.packages.map((p) => [p.name, p.price_label])).toEqual([
      ["Pregnancy care package", "₹15,000"],
      ["Normal delivery package", "₹45,000"],
      ["Caesarean delivery package", "₹90,000"],
      ["Private room", "₹3,000"],
    ]);
    expect(o.scans_tests.slice(0, 5).map((x) => `${x.name}: ${x.weeks_label}`)).toEqual(["Early pregnancy (dating) scan: 6 to 10 weeks", "NT scan: 11 to 14 weeks", "Anomaly scan: 18 to 22 weeks", "Glucose tolerance test: 24 to 28 weeks", "Growth scan with Doppler: 32 to 34 weeks"]);
    expect(o.labour_room.label).toBe("Open 24 hours, every day");
    expect(o.schedule).toHaveLength(11);
    expect(o.hours_text).toBe("Monday to Saturday, 10 am to 1:30 pm and 5 pm to 8:30 pm; Sunday closed");
    expect(site.site.obgyn_explain?.length).toBeGreaterThan(10);
  });

  it("answers danger signs with one answer: call now, the labour room is open 24 hours", async () => {
    for (const q of ["I'm bleeding a little since an hour, 20 weeks", "baby not moving since morning", "मुझे बहुत तेज़ दर्द है"]) {
      const a = await ask(q);
      expect(a.context.topic, q).toBe("urgent");
      const c = card<Card & { type: "obgyn_danger"; contact: { phone: string } }>(a, "obgyn_danger")!;
      expect(c.contact.phone).toBe("+919000000400");
    }
    const a = await ask("I'm bleeding a little since an hour, 20 weeks");
    expect(a.reply).toMatch(/^Please call us now on \+91 90000 00400\. Bleeding needs a doctor straight away/);
    expect(a.reply).toMatch(/labour room is open 24 hours/);
    // Two signs: "need", not "needs".
    expect((await ask("I'm bleeding and have bad pain")).reply).toMatch(/\. Bleeding and severe pain need a doctor straight away/);
  });

  it("never discusses the baby's sex, and offers everything else", async () => {
    for (const q of ["Can you tell if it's a boy or girl?", "ladka hai ya ladki", "बेटा या बेटी?", "What's the baby's gender at 20 weeks?"]) {
      const a = await ask(q);
      expect(a.context.topic, q).toBe("pcpndt");
      expect(a.reply, q).toMatch(/PCPNDT Act/);
    }
  });

  it("works out the due date, week and what's next from the last period, with free times for the next step", async () => {
    const lmp = addDays(boot.today, -143);
    const a = await ask(`My last period started on ${formatDate(lmp, { long: true })}`);
    expect(a.context.topic).toBe("due");
    const due = card<ObgynDueCard>(a, "obgyn_due")!;
    expect(due.label).toBe("20 weeks 3 days");
    expect(due.edd).toBe(addDays(lmp, 280));
    expect(due.trimester).toBe(2);
    expect(due.next?.name).toBe("Anomaly scan");
    expect(due.steps).toHaveLength(11);
    const slots = card<SlotsCard>(a, "slots");
    if (slots?.slots.length) for (const s of slots.slots) expect(RAD).toContain(weekdayKey(s.date));
    // Asked first, then answered with the date.
    const q = await ask("When is my baby due?");
    expect(q.reply).toMatch(/first day of your last period/);
    const then = await ask(formatDate(lmp, { long: true, noYear: true }), q.context);
    expect(card<ObgynDueCard>(then, "obgyn_due")?.label).toBe("20 weeks 3 days");
    expect((await ask(formatDate(addDays(boot.today, 30), { long: true }))).reply).toMatch(/still to come|first day/);
  });

  it("says what comes next from the weeks someone gives", async () => {
    const a = await ask("I'm 12 weeks pregnant, what's next?");
    expect(a.context.topic).toBe("weeks");
    expect(a.reply).toMatch(/^At 12 weeks, this is what comes next in Janani Women's Clinic and Maternity Home's schedule: nt scan \(11 to 14 weeks\)|^At 12 weeks/);
    expect(card<ObgynDueCard>(a, "obgyn_due")?.next?.name).toBe("NT scan");
  });

  it("the due-date tool answers the same, and checks what it's given", async () => {
    const lmp = addDays(boot.today, -85);
    const r = await b.call<SiteAnswer>("POST", "/api/public/site/due-date", { lmp }, ip());
    expect(r.status, r.text).toBe(200);
    expect(card<ObgynDueCard>(r.json, "obgyn_due")?.label).toBe("12 weeks 1 day");
    const w = await b.call<SiteAnswer>("POST", "/api/public/site/due-date", { weeks: 30 }, ip());
    expect(card<ObgynDueCard>(w.json, "obgyn_due")?.week).toBe(30);
    expect((await b.call("POST", "/api/public/site/due-date", { lmp: addDays(boot.today, 10) }, ip())).status).toBe(400);
    expect((await b.call("POST", "/api/public/site/due-date", { lmp: addDays(boot.today, -400) }, ip())).status).toBe(400);
    expect((await b.call("POST", "/api/public/site/due-date", {}, ip())).status).toBe(400);
  });

  it("books scans with the radiologist on his days, and asks which scan when it isn't clear", async () => {
    const which = await ask("Book a scan");
    expect(which.reply).toMatch(/^Which scan would you like\? Scans are with Dr Rohan Deshpande, on Tuesdays, Thursdays and Saturdays/);
    const a = await ask("Book the anomaly scan");
    const s = card<SlotsCard>(a, "slots")!;
    expect(s.treatment.name).toBe("Anomaly scan");
    for (const x of s.slots) {
      expect(x.dentist).toBe("Dr Rohan Deshpande");
      expect(RAD).toContain(weekdayKey(x.date));
    }
    const more = await ask("Show me more free times", a.context);
    expect(card<SlotsCard>(more, "slots")?.treatment.name).toBe("Anomaly scan");
    // The slot books through the clinic core's booking page, with the room the scan needs.
    const slot = s.slots[0];
    if (slot) {
      const booked = await b.call<{ ok: boolean }>("POST", "/api/public/booking", { name: "Web Visitor", phone: "9876522221", treatment_id: slot.treatment_id, start: slot.start, provider_id: slot.provider_id }, ip());
      expect(booked.status, booked.text).toBe(200);
      await b.as("owner");
      const appts = await b.get<{ items: Rec<{ chair_id: string; treatment_name: string }>[] }>(`/api/r/appointment?startFrom=${slot.start}&startTo=${slot.end}`);
      const rooms = (await b.get<{ items: Rec<{ name: string }>[] }>("/api/r/chair")).json.items;
      const mine = appts.json.items.find((x) => x.data.treatment_name === "Anomaly scan")!;
      expect(rooms.find((x) => x.id === mine.data.chair_id)?.data.name).toBe("Ultrasound room");
      b.signOut();
    }
  });

  it("the booking page offers scans with the visiting radiologist on his days, and consultations without him", async () => {
    type Booking = { treatments: { id: string; name: string; providers: string[] }[]; dentists: { id: string; name: string }[]; today: string };
    const bk = await b.get<Booking>("/api/public/booking");
    expect(bk.status, bk.text).toBe(200);
    const rad = bk.json.dentists.find((d) => d.name === "Dr Rohan Deshpande")!;
    expect(rad, "the radiologist is listed, for his scans").toBeTruthy();
    const nt = bk.json.treatments.find((t) => t.name === "NT scan")!;
    const consult = bk.json.treatments.find((t) => t.name === "Consultation")!;
    expect(nt.providers).toEqual([rad.id]);
    expect(consult.providers).not.toContain(rad.id);
    const free = async (t: string, day: string) => {
      const r = await b.get<{ slots: { start: string; provider_id: string }[] }>(`/api/public/booking/slots?treatment_id=${t}&day=${day}`);
      expect(r.status, r.text).toBe(200);
      return r.json.slots;
    };
    let scans = 0;
    for (let i = 0; i < 8; i++) {
      const day = addDays(bk.json.today, i);
      const [n, c] = await Promise.all([free(nt.id, day), free(consult.id, day)]);
      for (const s of n) expect(s.provider_id).toBe(rad.id);
      if (n.length) expect(RAD).toContain(weekdayKey(day));
      for (const s of c) expect(s.provider_id).not.toBe(rad.id);
      scans += n.length;
    }
    expect(scans).toBeGreaterThan(0);
  });

  it("suggests which doctor, never a diagnosis", async () => {
    const a = await ask("My periods are irregular");
    const d = card<ObgynDoctorCard>(a, "obgyn_doctor")!;
    expect(d.name).toBe("Dr Aditi Joshi");
    expect(a.reply).toMatch(/This isn't a diagnosis/);
    expect((await ask("I think I'm pregnant")).cards.find((c) => c.type === "obgyn_doctor")).toMatchObject({ name: "Dr Meera Kulkarni" });
    expect(card<ObgynDoctorCard>(await ask("We're trying for a baby"), "obgyn_doctor")?.name).toBe("Dr Aditi Joshi");
    const which = await ask("Which doctor do I need?");
    expect(which.suggestions).toEqual(["I think I'm pregnant", "My periods are irregular", "We're trying for a baby"]);
  });

  it("answers prices, packages, cashless insurance and hours from the clinic's own data", async () => {
    const p = await ask("What does a delivery cost?");
    const pk = card<ObgynPackagesCard>(p, "obgyn_packages")!;
    expect(pk.items.length).toBe(4);
    expect(p.reply).toMatch(/₹45,000/);
    expect(p.reply).toMatch(/₹90,000/);
    const ins = await ask("Is delivery cashless with insurance?");
    expect(ins.reply).toMatch(/most insurers/);
    expect(card<ObgynPackagesCard>(ins, "obgyn_packages")?.actions[0]).toMatchObject({ kind: "lead", lead: "insurance" });
    expect((await ask("How much is the NT scan?")).reply).toBe("The NT scan is ₹2,500, at 11 to 14 weeks.");
    const h = await ask("What are your timings?");
    expect(h.reply).toMatch(/The labour room is open 24 hours, every day\./);
  });

  it("explains scans and tests in plain words, with the law on the baby's sex for pregnancy scans, and in Hindi", async () => {
    const a = await ask("What happens at the anomaly scan?");
    const e = card<ObgynExplainCard>(a, "obgyn_explain")!;
    expect(e.text).toMatch(/Dr Rohan Deshpande checks how your baby is growing/);
    expect(e.law).toMatch(/PCPNDT Act/);
    expect(e.price_label).toBe("₹3,500");
    const hi = await ask("Explain in Hindi", a.context);
    expect(hi.lang).toBe("hi");
    expect(hi.reply).toMatch(/एनॉमली स्कैन/);
    const pap = await ask("What is a Pap smear?");
    expect(card<ObgynExplainCard>(pap, "obgyn_explain")?.law).toBe("");
    const h = await ask("हिंदी में बात करें");
    expect(h.lang).toBe("hi");
  });

  it("takes insurance and call-back requests for a person", async () => {
    const r = await b.call<SiteAnswer>("POST", "/api/public/site/lead", { name: "Ritika", phone: "9876522222", kind: "insurance", message: "Star Health family floater" }, ip());
    expect(r.status, r.text).toBe(200);
    await b.as("owner");
    const q = await b.get<{ items: { title: string }[] }>("/api/queue");
    expect(q.json.items.some((x) => x.title === "Ritika asked the desk to check their insurance policy")).toBe(true);
    b.signOut();
  });

  describe("her own page", () => {
    let token = "";
    let dob = "";
    let key = "";
    beforeAll(async () => {
      await b.as("owner");
      const pt = (await b.get<{ items: Rec<{ name: string; phone: string; dob: string }>[] }>("/api/r/patient?q=Sneha%20Patil")).json.items[0]!;
      dob = pt.data.dob;
      b.signOut();
      const r = await b.call<MeLinkResponse>("POST", "/api/public/me/link", { phone: pt.data.phone }, ip());
      expect(r.status, r.text).toBe(200);
      token = r.json.link!.split("/p/me/")[1]!;
    });

    it("says the same for a number it doesn't know", async () => {
      const known = await b.call<MeLinkResponse>("POST", "/api/public/me/link", { phone: "9876500999" }, ip());
      expect(known.status).toBe(200);
      expect(known.json.message).toMatch(/^If this number is on our records/);
      expect(known.json.link).toBeUndefined();
    });

    it("opens locked: nothing about her until her date of birth", async () => {
      const r = await b.get<MePage & MeObgyn>(`/api/public/me/${token}`);
      expect(r.status, r.text).toBe(200);
      expect(r.json.locked).toBe(true);
      expect(r.json.check?.kind).toBe("dob");
      expect(r.json.pregnancy).toBeNull();
      expect(r.json.upcoming).toEqual([]);
      // The same shape for every patient, with nothing in it about her care.
      expect(JSON.stringify(r.json)).not.toMatch(/anomaly|scan|weeks?\b|due date|visit/i);
      expect(r.json.suggestions).toEqual([]);
      const shared = await b.call<SiteAnswer>("POST", `/api/public/me/${token}/ask`, { message: "What week am I?" }, ip());
      expect(shared.json.reply).toMatch(/^Open your page with your date of birth first/);
      const danger = await b.call<SiteAnswer>("POST", `/api/public/me/${token}/ask`, { message: "I'm bleeding" }, ip());
      expect(danger.json.cards[0]?.type).toBe("obgyn_danger");
    });

    it("opens with her date of birth, and only hers", async () => {
      const wrong = await b.call("POST", `/api/public/me/${token}/obgyn/open`, { dob: "1990-01-01" }, ip());
      expect(wrong.status).toBe(403);
      const [y, m, d] = dob.split("-");
      const r = await b.call<OpenResponse>("POST", `/api/public/me/${token}/obgyn/open`, { dob: `${d}/${m}/${y}` }, ip());
      expect(r.status, r.text).toBe(200);
      key = r.json.key;
      const page = r.json.page;
      expect(page.locked).toBe(false);
      expect(page.first_name).toBe("Sneha");
      expect(page.pregnancy?.label).toBe("20 weeks 3 days");
      expect(page.pregnancy?.next?.name).toBe("Anomaly scan");
      expect(page.pregnancy?.steps.find((s) => s.id === "visits_4")?.note).toMatch(/^3 done\. Booked: /);
      expect(page.pregnancy?.week_note).toMatch(/^Week 20/);
      expect(page.upcoming.length).toBeGreaterThan(0);
      expect(page.reports.length).toBeGreaterThan(0);
      expect(page.invoices.length).toBeGreaterThan(0);
      const again = await b.call<MePage & MeObgyn>("POST", `/api/public/me/${token}/obgyn/page`, { key: r.json.key }, ip());
      expect(again.json.pregnancy?.edd).toBe(page.pregnancy?.edd);
      expect((await b.call("POST", `/api/public/me/${token}/obgyn/page`, { key: `${r.json.key.slice(0, -2)}00` }, ip())).status).toBe(401);
      expect((await b.call("POST", `/api/public/me/${token}/obgyn/page`, {}, ip())).status).toBe(401);
      // The key works with this link only.
      const ask2 = async (message: string) => (await b.call<SiteAnswer>("POST", `/api/public/me/${token}/obgyn/ask`, { key: r.json.key, message }, ip())).json;
      expect((await ask2("What week am I?")).reply).toMatch(/^You're 20 weeks 3 days today, and your due date is .*Next: the anomaly scan/);
      expect((await ask2("Is my report ready?")).cards[0]?.type).toBe("obgyn_reports");
      expect((await ask2("What do I still owe?")).cards[0]?.type).toBe("money");
      expect((await ask2("Is it a boy?")).cards[0]?.type).toBe("obgyn_pcpndt");
      const book = await ask2("Book the anomaly scan");
      expect(book.cards.some((c) => c.type === "slots")).toBe(true);
    });

    it("cancels a visit on her page only with the key, only hers, and tells the front desk", async () => {
      const page = (await b.call<MePage & MeObgyn>("POST", `/api/public/me/${token}/obgyn/page`, { key }, ip())).json;
      const visit = page.upcoming.find((v) => v.can_cancel)!;
      expect(visit, "a visit she can cancel").toBeTruthy();
      const url = `/api/public/me/${token}/obgyn/appointments/${visit.id}/cancel`;
      expect((await b.call("POST", url, { reason: "Travelling" }, ip())).status).toBe(401);
      // The clinic core's shared route, which has no date-of-birth check, is closed on OB/GYN installs.
      expect((await b.call("POST", `/api/public/me/${token}/appointments/${visit.id}/cancel`, { reason: "Travelling" }, ip())).status).toBe(403);
      expect((await b.call("POST", `/api/public/me/${token}/appointments/${visit.id}/move`, { start: visit.start }, ip())).status).toBe(403);
      const r = await b.call<{ ok: boolean; reply: string; appointment: { status: string } }>("POST", url, { key, reason: "Travelling that week" }, ip());
      expect(r.status, r.text).toBe(200);
      plain(r.json);
      expect(r.json.reply).toMatch(/is cancelled, and the clinic has been told/);
      expect(r.json.appointment.status).toBe("cancelled");
      expect((await b.call("POST", url, { key }, ip())).status).toBe(409);
      await b.as("owner");
      const q = await b.get<{ items: { title: string; detail: string }[] }>("/api/queue");
      expect(q.json.items.find((x) => x.title.startsWith("Sneha Patil cancelled"))?.detail).toMatch(/^Their reason: "Travelling that week"/);
      const others = await b.get<{ items: Rec<{ patient_name: string; status: string }>[] }>(`/api/r/appointment?startFrom=${addDays(boot.today, 1)}T00:00&startTo=${addDays(boot.today, 30)}T00:00`);
      const theirs = others.json.items.find((a) => ["booked", "confirmed"].includes(a.data.status) && a.data.patient_name !== "Sneha Patil")!;
      expect(theirs, others.text).toBeTruthy();
      b.signOut();
      // Someone else's visit looks the same as one that doesn't exist.
      expect((await b.call("POST", `/api/public/me/${token}/obgyn/appointments/${theirs.id}/cancel`, { key }, ip())).status).toBe(404);
    });

    it("allows five tries an hour", async () => {
      let status = 0;
      for (let i = 0; i < 6; i++) status = (await b.call("POST", `/api/public/me/${token}/obgyn/open`, { dob: "1991-02-02" }, ip())).status;
      expect(status).toBe(429);
    });
  });
});
