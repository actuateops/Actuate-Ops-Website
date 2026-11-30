// OB/GYN OS's rules as plain functions: dates, the timeline, Form F's
// completeness, the blood pressure flag, the guard on the baby's sex, and
// reading messages (danger signs first).

import { describe, expect, it } from "vitest";
import { addDays } from "../shared/dates.ts";
import { bpHigh, datesOf, DEFAULT_SCHEDULE, formFMissing, mentionsFoetalSex, nextStep, timelineOf, weeksLabel, type Evidence } from "../shared/products/obgyn/pregnancy.ts";
import { asksSex, dangerSigns, pastDateIn, readObgyn, readSite, serviceWord, weeksIn } from "../shared/products/obgyn/read.ts";
import { INDISCREET, OBGYN_TEMPLATES } from "../shared/products/obgyn/templates.ts";

const none: Evidence = { visits: [], scans: [], labs: [], vaccines: [], appointments: [] };
const schedule = DEFAULT_SCHEDULE.map((s) => ({ ...s, service_id: `svc_${s.id}` }));

describe("A pregnancy's dates", () => {
  it("counts the due date as 280 days from the last period, and the week and trimester from it", () => {
    const d = datesOf({ lmp: "2026-07-08" }, "2026-11-28")!;
    expect(d.edd).toBe("2027-04-14");
    expect(d.label).toBe("20 weeks 3 days");
    expect(d.short).toBe("20+3");
    expect(d.trimester).toBe(2);
    expect(d.by).toBe("lmp");
  });

  it("uses the dating scan's due date when there is one", () => {
    const d = datesOf({ lmp: "2026-07-08", edd_scan: "2027-04-20" }, "2026-11-28")!;
    expect(d.edd).toBe("2027-04-20");
    expect(d.by).toBe("scan");
    expect(d.lmp).toBe(addDays("2027-04-20", -280));
  });

  it("labels the schedule's weeks the way the clinic says them", () => {
    expect(schedule.map(weeksLabel)).toEqual(["6 to 10 weeks", "6 to 10 weeks", "11 to 14 weeks", "Until 28 weeks", "18 to 22 weeks", "24 to 28 weeks", "27 to 36 weeks", "28 to 36 weeks", "32 to 34 weeks", "From 36 weeks", "6 weeks after the birth"]);
  });
});

describe("The timeline", () => {
  const lmp = "2026-07-08";
  const today = "2026-11-28";
  it("marks steps done, booked, due now, overdue and later from her records", () => {
    const ev: Evidence = {
      visits: [
        { id: "v1", date: "2026-08-22" },
        { id: "v2", date: "2026-10-06" },
        { id: "v3", date: "2026-11-02" },
        { id: "v4", date: "2026-11-26" },
      ],
      scans: [
        { id: "s1", date: "2026-08-22", type: "dating" },
        { id: "s2", date: "2026-10-06", type: "nt" },
      ],
      labs: [],
      vaccines: [],
      appointments: [{ id: "a1", start: "2026-12-24T11:00", status: "booked", treatment_id: "svc_visits_4", provider_id: "p1" }],
    };
    const t = timelineOf({ status: "ongoing", lmp }, schedule, ev, `${today}T10:00`);
    const by = Object.fromEntries(t.map((s) => [s.id, s]));
    expect(by.first_visit!.status).toBe("done");
    expect(by.dating_scan!.status).toBe("done");
    expect(by.nt_scan!.status).toBe("done");
    expect(by.visits_4!.status).toBe("booked");
    expect(by.visits_4!.count?.done).toBe(3);
    expect(by.anomaly_scan!.status).toBe("due");
    expect(by.anomaly_scan!.window.to).toBe("2026-12-09");
    expect(by.gtt!.status).toBe("later");
    expect(by.gtt!.window).toEqual({ from: "2026-12-23", to: "2027-01-20" });
    expect(by.postnatal!.status).toBe("later");
    expect(nextStep(t)?.id).toBe("anomaly_scan");
  });

  it("shows a missed scan as overdue for four weeks, then as not done", () => {
    const at16 = timelineOf({ status: "ongoing", lmp }, schedule, none, `${addDays(lmp, 16 * 7)}T10:00`).find((s) => s.id === "nt_scan")!;
    expect(at16.status).toBe("overdue");
    const at20 = timelineOf({ status: "ongoing", lmp }, schedule, none, `${addDays(lmp, 20 * 7)}T10:00`).find((s) => s.id === "nt_scan")!;
    expect(at20.status).toBe("missed");
  });

  it("after the birth, counts the postnatal check from the birth and stops the rest", () => {
    const t = timelineOf({ status: "delivered", lmp, outcome_on: "2027-04-10" }, schedule, none, "2027-05-25T10:00");
    const pn = t.find((s) => s.id === "postnatal")!;
    expect(pn.window.from).toBe(addDays("2027-04-10", 42));
    expect(pn.status).toBe("due");
    expect(t.find((s) => s.id === "visits_1")!.status).toBe("missed");
  });
});

describe("Flags and checks", () => {
  it("flags blood pressure at or over the limit on either number", () => {
    expect(bpHigh(140, 80)).toBe(true);
    expect(bpHigh(130, 90)).toBe(true);
    expect(bpHigh(139, 89)).toBe(false);
    expect(bpHigh(135, 85, { sys: 135, dia: 85 })).toBe(true);
  });

  it("lists what a Form F still needs", () => {
    const m = formFMissing({ patient_name: "Sneha Patil", age: 29, address: "Kothrud", procedure: "usg_abdominal", procedure_date: "2026-11-28", doctor_id: "p1", weeks: 20, indication: "other" });
    expect(m.map((x) => x.field)).toEqual(["relative", "referred_by", "indication", "result", "woman_declared", "doctor_declared"]);
    expect(formFMissing({ patient_name: "A", age: 30, relative: "B", address: "C", self_referred: true, weeks: 12, indication: "dating", procedure: "usg_tvs", procedure_date: "2026-11-28", result: "Normal", doctor_id: "p1", woman_declared: true, woman_declared_on: "2026-11-28", doctor_declared: true, doctor_declared_on: "2026-11-28" })).toEqual([]);
  });

  it("refuses text that states a baby's sex, and lets everything else through", () => {
    for (const t of ["Male foetus seen", "Gender: F", "It's a girl", "baby boy, growing well", "sex of the foetus noted"]) expect(mentionsFoetalSex(t), t).toBe(true);
    for (const t of ["Single live foetus, head down", "Female patient, 29 years", "Placenta posterior", "Discussed the boys' school timings"]) expect(mentionsFoetalSex(t), t).toBe(false);
  });

  it("keeps every message that starts a conversation discreet", () => {
    const starts = OBGYN_TEMPLATES.filter((t) => t.starts);
    expect(starts.length).toBeGreaterThanOrEqual(12);
    for (const t of starts) for (const [lang, text] of Object.entries(t.text)) expect(INDISCREET.test(text!), `${t.key} (${lang}): ${text}`).toBe(false);
    for (const t of OBGYN_TEMPLATES) for (const text of Object.values(t.text)) expect(text, t.key).not.toMatch(/[!—]/);
  });
});

describe("Reading messages", () => {
  const today = "2026-11-28";
  it("finds danger signs first, in English, Hinglish and Hindi", () => {
    expect(dangerSigns("I have some bleeding since morning")).toEqual(["bleeding"]);
    expect(dangerSigns("my waters broke")).toEqual(["fluid"]);
    expect(dangerSigns("the baby is moving less since yesterday")).toEqual(["movement"]);
    expect(dangerSigns("severe headache and blurry vision")).toEqual(["headache", "vision"]);
    expect(dangerSigns("bahut dard ho raha hai")).toEqual(["pain"]);
    expect(dangerSigns("मुझे खून आ रहा है")).toEqual(["bleeding"]);
    expect(dangerSigns("can't keep anything down, vomiting all day")).toEqual(["vomiting"]);
    expect(dangerSigns("Can I book a blood test and check my blood pressure?")).toEqual([]);
    expect(dangerSigns("Saturday fits me best")).toEqual([]);
    const it = readObgyn("Can I book the NT scan? Also some spotting today", today);
    expect(it.intent).toBe("clinical");
    expect(it.danger).toEqual(["bleeding"]);
  });

  it("knows a question about the baby's sex, without catching daughters and schools", () => {
    for (const t of ["Is it a boy or a girl?", "can you tell me the gender", "ladka hai ya ladki?", "बेटा या बेटी?", "Can the scan show if it's a boy?"]) expect(asksSex(t), t).toBe(true);
    for (const t of ["Book a Pap smear for my daughter", "My girl's school ends at 1", "Is the scan safe for the baby?"]) expect(asksSex(t), t).toBe(false);
  });

  it("reads weeks, due-date questions, reports, prescriptions and bookings", () => {
    expect(readObgyn("what week am I?", today).intent).toBe("week");
    expect(readObgyn("मैं कितने हफ़्ते की हूँ?", today).intent).toBe("week");
    expect(readObgyn("is my report ready?", today).intent).toBe("report");
    expect(readObgyn("please send my prescription", today).intent).toBe("rx");
    const b = readObgyn("Can I book the NT scan on Thursday morning?", today);
    expect(b.intent).toBe("book");
    expect(b.service).toBe("nt");
    expect(b.window).toBe("morning");
    expect(readObgyn("2", today).intent).toBe("choose");
    expect(serviceWord("my periods are irregular")).toBe("pcos");
    expect(serviceWord("we're trying for a baby")).toBe("fertility");
    expect(serviceWord("anomaly scan")).toBe("anomaly");
  });

  it("reads the first day of the last period, and weeks", () => {
    expect(pastDateIn("8 July 2026", today)).toBe("2026-07-08");
    expect(pastDateIn("my last period was on 8 July", today)).toBe("2026-07-08");
    expect(pastDateIn("July 8", today)).toBe("2026-07-08");
    expect(pastDateIn("8/7/2026", today)).toBe("2026-07-08");
    expect(pastDateIn("2026-07-08", today)).toBe("2026-07-08");
    expect(pastDateIn("20 December", today)).toBe("2025-12-20");
    expect(pastDateIn("8 जुलाई", today)).toBe("2026-07-08");
    expect(weeksIn("I'm 12 weeks pregnant")).toEqual({ weeks: 12, days: 0, approx: false });
    expect(weeksIn("20+3")).toEqual({ weeks: 20, days: 3, approx: false });
    expect(weeksIn("Can I come in 2 weeks?")).toBeNull();
  });

  it("sorts what website visitors ask", () => {
    expect(readSite("When is my baby due?", today).topic).toBe("due");
    expect(readSite("My last period started on 8 July", today).topic).toBe("due");
    expect(readSite("I'm 12 weeks pregnant, what's next?", today).topic).toBe("weeks");
    expect(readSite("What does a delivery cost?", today).topic).toBe("packages");
    expect(readSite("Is delivery cashless with insurance?", today).topic).toBe("insurance");
    expect(readSite("What happens at the anomaly scan?", today).topic).toBe("explain");
    expect(readSite("Book a scan", today).topic).toBe("book");
    expect(readSite("My periods are irregular", today).topic).toBe("doctor");
    expect(readSite("Which doctor do I need?", today).topic).toBe("doctor");
    expect(readSite("What are your timings?", today).topic).toBe("hours");
    expect(readSite("Is it a boy?", today).topic).toBe("pcpndt");
    expect(readSite("leaking fluid since an hour", today).topic).toBe("urgent");
    expect(readSite("हिंदी में बात करें", today).topic).toBe("hindi");
  });
});
