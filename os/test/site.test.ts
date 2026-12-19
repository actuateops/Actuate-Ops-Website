import { beforeAll, describe, expect, it } from "vitest";
import { browser, makeEnv } from "./harness.ts";
import type { Boot, QueueItem } from "../shared/api.ts";
import type { Rec } from "../shared/schema.ts";
import type { AskResponse, BudgetCard, Card, ComplianceCard, DentistCard, EstimateCard, HoursCard, IdeasCard, MeCa, MeDental, MeEvents, MePage, NoticeCard, PlanCard, PriceCard, SiteAnswer, SiteContent, SiteResponse, SlotsCard, UrgentCard } from "../shared/site.ts";
import { addDays, formatDate, weekdayOf } from "../shared/dates.ts";
import { dueInMonth } from "../shared/compliance.ts";
import { addMessage, conversationFor } from "../worker/messaging.ts";
import { createRec, setSetting } from "../worker/db.ts";
import { expiringToken } from "../worker/guards.ts";
import { sampleBill } from "../worker/seed/ca.ts";
import { siteReplyTask } from "../worker/ai.ts";

/** Every reply and card text the site shows: British style, no exclamation marks or em dashes. */
function plain(a: { reply: string; cards?: Card[] }) {
  const all = `${a.reply} ${JSON.stringify(a.cards ?? [])}`;
  expect(all).not.toMatch(/[!—]/);
}

const card = <T extends Card>(a: { cards: Card[] }, type: T["type"]) => a.cards.find((c) => c.type === type) as T | undefined;

/** A test-only IP, so one test's rate limits don't touch another's. */
let ipSeq = 0;
const ip = () => ({ "cf-connecting-ip": `198.51.100.${++ipSeq}` });

const png = () => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 1, 2, 3, 4, 5, 6, 7, 8]);

/** The next day at least `n` days ahead that the clinic is open (it's closed on Sundays). */
const openDayFrom = (today: string, n: number) => {
  let d = addDays(today, n);
  while (weekdayOf(d) === 0) d = addDays(d, 1);
  return d;
};

describe("Dental OS website", () => {
  const { env } = makeEnv("dental");
  const b = browser(env);
  let boot: Boot;
  let site: SiteResponse;
  const ask = async (message: string, context?: unknown, headers = ip()) => {
    const r = await b.call<AskResponse>("POST", "/api/public/site/ask", { message, ...(context ? { context } : {}) }, headers);
    expect(r.status, r.text).toBe(200);
    plain(r.json);
    return r.json;
  };

  beforeAll(async () => {
    boot = (await b.get<Boot>("/api/boot")).json;
    const r = await b.get<SiteResponse>("/api/public/site");
    expect(r.status, r.text).toBe(200);
    site = r.json;
  });

  it("serves the site's content with live prices, dentists, hours and free times", async () => {
    expect(site.product).toBe("dental");
    expect(site.brand.name).toBe("Smileline Dental");
    expect(site.site.headline).toMatch(/Jayanagar/);
    expect(site.site.faqs.length).toBeGreaterThanOrEqual(10);
    expect(site.contact.call).toBe("tel:+919000000100");
    const d = site.dental!;
    const names = d.prices.flatMap((g) => g.items.map((i) => i.name));
    expect(names).toContain("Zirconia crown");
    expect(names).not.toContain("Review visit");
    expect(d.prices.find((g) => g.category === "cosmetic")!.items[0]).toMatchObject({ name: "Teeth whitening", price: 800000, tax: 18, tax_label: "plus 18% GST" });
    expect(d.dentists.map((x) => x.name)).toEqual(["Dr Ananya Rao", "Dr Karthik Iyer", "Dr Sameer Khan"]);
    const sameer = d.dentists.find((x) => x.name === "Dr Sameer Khan")!;
    expect(sameer).toMatchObject({ kind: "visiting", specialty: "orthodontist", days: ["tue", "thu", "sat"] });
    expect(sameer.days_label).toBe("Tuesdays and Thursdays, 5 pm to 9 pm; Saturdays, 5 pm to 8 pm");
    expect(d.dentists.every((x) => x.next && x.next.start > boot.now)).toBe(true);
    expect(d.hours).toHaveLength(7);
    expect(d.hours.find((h) => h.day === "sun")!.closed).toBe(true);
    expect(d.open.label).toMatch(/^(Open now until|Closed now)/);
    expect(d.days).toHaveLength(14);
    expect(d.days.filter((x) => x.closed).every((x) => x.free === 0)).toBe(true);
    expect(d.board.length).toBeGreaterThanOrEqual(4);
    // Free times and prices only: nobody's appointment, name or number.
    expect(JSON.stringify(site)).not.toMatch(/Priya|Rahul|Kavya|\+919000010/);
  });

  it("shows free times that really are free: one books, and the same time can't be booked twice", async () => {
    const s = site.dental!.board.find((x) => x.dentist !== "Dr Sameer Khan")!;
    const r = await b.call<{ ok: boolean; card: Card }>("POST", "/api/public/booking", { name: "Board Person", phone: "9876511001", treatment_id: s.treatment_id, start: s.start, provider_id: s.provider_id }, ip());
    expect(r.status, r.text).toBe(200);
    expect(r.json.card).toMatchObject({ type: "booked", dentist: s.dentist, treatment: "Consultation" });
    const again = await b.call("POST", "/api/public/booking", { name: "Second Person", phone: "9876511002", treatment_id: s.treatment_id, start: s.start, provider_id: s.provider_id }, ip());
    expect(again.status).toBe(409);
  });

  it("finds real free times for a treatment, day and time of day, and keeps them across turns", async () => {
    const day = openDayFrom(boot.today, 8);
    const a = await ask(`Can I get a cleaning on ${formatDate(day, { noYear: true })} evening?`);
    const slots = card<SlotsCard>(a, "slots")!;
    expect(slots.treatment.name).toBe("Check-up and cleaning");
    expect(slots.slots.length).toBeGreaterThan(0);
    expect(slots.slots.every((s) => s.date === day && s.time >= "17:00")).toBe(true);
    expect(a.context).toMatchObject({ topic: "book", treatment_id: slots.treatment.id, day, window: "evening" });
    // The next turn changes only the time of day; the treatment and day carry over.
    const morning = await ask("Any morning times?", a.context);
    const m = card<SlotsCard>(morning, "slots")!;
    expect(m.treatment.id).toBe(slots.treatment.id);
    expect(m.slots.every((s) => s.time < "12:00")).toBe(true);
    // And an offered time books.
    const s = slots.slots[0]!;
    const booked = await b.call<{ ok: boolean }>("POST", "/api/public/booking", { name: "Cleaning Person", phone: "9876511003", treatment_id: s.treatment_id, start: s.start, provider_id: s.provider_id }, ip());
    expect(booked.status, booked.text).toBe(200);
  });

  it("offers the next days with space when the day asked for is closed", async () => {
    let sunday = addDays(boot.today, 1);
    while (weekdayOf(sunday) !== 0) sunday = addDays(sunday, 1);
    const a = await ask(`Book a check-up on ${formatDate(sunday, { noYear: true })}`);
    const slots = card<SlotsCard>(a, "slots")!;
    expect(a.reply).toMatch(/^The clinic is closed on Sundays\./);
    expect(slots.slots.every((s) => s.date > sunday)).toBe(true);
    expect(slots.days.length).toBeGreaterThan(0);
  });

  it("finds times asked for without the word book, and carries on in Hindi when asked", async () => {
    for (const q of ["Find me a time after 6 pm", "Any evening times this week?"]) {
      const r = await ask(q);
      expect(r.context?.topic, q).toBe("book");
      expect(r.cards.some((c) => c.type === "slots" || c.type === "handoff"), q).toBe(true);
    }
    expect((await ask("Find me a time after 6 pm")).context?.after).toBe("18:00");
    for (const q of ["हिंदी में बात करें", "Talk in Hindi"]) {
      const r = await ask(q);
      expect(r.context?.topic, q).toBe("language");
      expect(r.context?.lang, q).toBe("hi");
      expect(r.cards.some((c) => c.type === "handoff"), q).toBe(false);
    }
    const rct = site.dental!.prices.flatMap((g) => g.items).find((i) => i.category === "endodontics")!;
    const hi = await ask("Explain in Hindi", { lang: "en", turns: 1, topic: "price", treatment_id: rct.id });
    expect(hi.cards.map((c) => c.type)).toEqual(["explain"]);
    expect(hi.context?.lang).toBe("hi");
    // Hours questions with a time of day stay hours questions.
    expect((await ask("What times are you open on Saturday?")).context?.topic).toBe("hours");
  });

  it("treats severe pain and swelling as urgent: call now, and the earliest time", async () => {
    const a = await ask("Severe pain and swelling near my lower tooth since last night");
    const u = card<UrgentCard>(a, "urgent")!;
    expect(u.reasons).toEqual(["severe pain", "swelling"]);
    expect(u.contact.call).toBe("tel:+919000000100");
    expect(u.contact.whatsapp).toMatch(/^https:\/\/wa\.me\/919000000100\?text=/);
    expect(u.earliest).not.toBeNull();
    expect(u.actions.map((x) => x.kind)).toEqual(["call", "whatsapp", "book"]);
    expect(u.note).toMatch(/hospital emergency/);
    expect(a.reply).toMatch(/^This sounds urgent\. Please call us now on \+91 90000 00100/);
    for (const m of ["My front tooth broke in an accident", "The bleeding after my extraction won't stop", "I have a fever and pus coming from my gum", "It's an emergency, please help", "I can't open my mouth properly"]) expect(card(await ask(m), "urgent"), m).toBeTruthy();
    // Sensitivity isn't an emergency.
    expect(card(await ask("My teeth are sensitive to cold"), "urgent")).toBeUndefined();
  });

  it("books only what patients may book themselves, even when a treatment carries over", async () => {
    const price = await ask("How much is an implant?");
    const later = await ask("Can I book one tomorrow?", price.context);
    const slots = card<SlotsCard>(later, "slots")!;
    expect(slots.treatment.name).toBe("Consultation");
    expect(later.reply).toMatch(/^Implant placement starts with a consultation/);
    const whitening = site.dental!.prices.find((g) => g.category === "cosmetic")!.items[0]!;
    const s = slots.slots[0]!;
    const refused = await b.call("POST", "/api/public/booking", { name: "Whitening Person", phone: "9876511009", treatment_id: whitening.id, start: s.start, provider_id: s.provider_id }, ip());
    expect(refused.status).toBe(400);
    // General bookings are with the clinic's own dentists; the visiting orthodontist only for braces.
    const check = card<SlotsCard>(await ask("Book a check-up this week"), "slots")!;
    expect(check.slots.some((x) => x.dentist === "Dr Sameer Khan")).toBe(false);
    expect(site.dental!.board.some((x) => x.dentist === "Dr Sameer Khan")).toBe(false);
    const sameer = site.dental!.dentists.find((x) => x.name === "Dr Sameer Khan")!;
    expect(site.dental!.prices.flatMap((g) => g.items).find((i) => i.id === sameer.next!.treatment_id)!.name).toBe("Braces consultation");
    // A day carried over from an earlier visit to the site that has passed isn't "fully booked".
    const stale = await ask("Any evening times?", { topic: "book", treatment_id: check.treatment.id, day: addDays(boot.today, -1) });
    expect(stale.reply).not.toMatch(/fully booked/);
  });

  it("answers prices from the price list, with a range for alternatives", async () => {
    const a = await ask("How much is a crown?");
    const p = card<PriceCard>(a, "price")!;
    expect(p.items.map((i) => [i.name, i.price])).toEqual([
      ["Metal-ceramic crown", 700000],
      ["Zirconia crown", 1200000],
    ]);
    expect(p.range).toEqual({ low: 700000, high: 1200000, label: "₹7,000 to ₹12,000" });
    expect(a.reply).toBe("A metal-ceramic crown is ₹7,000 and a zirconia crown is ₹12,000. The dentist confirms the cost after looking.");
    expect((await ask("Do you do implants?")).reply).toMatch(/^Yes, we do implants\. An implant placement is ₹35,000\./);
  });

  it("says which visit and which dentist suit a problem, with the earliest time, never a diagnosis", async () => {
    const a = await ask("My tooth hurts when I drink cold water");
    const d = card<DentistCard>(a, "dentist")!;
    expect(d).toMatchObject({ name: "Dr Karthik Iyer", specialty: "endodontist", kind: "in_house" });
    expect(d.visit?.name).toBe("Consultation");
    expect(d.note).toBe("This isn't a diagnosis. The dentist will look and tell you what's needed.");
    expect(a.reply).toMatch(/This isn't a diagnosis/);
    expect(card<SlotsCard>(a, "slots")!.slots.every((s) => s.dentist === "Dr Karthik Iyer")).toBe(true);
    expect(card(a, "photo")).toBeTruthy();
    const braces = card<DentistCard>(await ask("I'd like braces for my crooked teeth"), "dentist")!;
    expect(braces).toMatchObject({ name: "Dr Sameer Khan", kind: "visiting" });
    expect(braces.visit?.name).toBe("Braces consultation");
    expect(braces.next && ["tue", "thu", "sat"].includes(["sun", "mon", "tue", "wed", "thu", "fri", "sat"][weekdayOf(braces.next.date)]!)).toBe(true);
    expect(card<DentistCard>(await ask("I have a missing tooth and want it replaced"), "dentist")!.name).toBe("Dr Ananya Rao");
    const gums = await ask("My gums bleed when I brush");
    expect(card(gums, "dentist")).toBeUndefined();
    expect(card<SlotsCard>(gums, "slots")!.treatment.name).toBe("Check-up and cleaning");
  });

  it("explains treatments in plain words, and gives the clinic's aftercare", async () => {
    const e = await ask("What is a root canal?");
    expect(card(e, "explain")).toMatchObject({ category: "endodontics", title: "Root canal, in plain words" });
    expect(e.reply).toMatch(/^A root canal treats the inside of a tooth/);
    const after = await ask("What should I do after my extraction?");
    const care = card<Extract<Card, { type: "aftercare" }>>(after, "aftercare")!;
    expect(care.items[0]).toMatchObject({ category: "surgery" });
    expect(care.items[0]!.text).toMatch(/Bite on the gauze/);
    expect(care.contact_note).toMatch(/^Call the clinic straight away if bleeding doesn't stop/);
    const which = await ask("What's the aftercare?");
    expect(which.reply).toBe("Which treatment did you have? The clinic's advice depends on it.");
    expect(which.suggestions).toContain("After an extraction");
  });

  it("answers hours, payment and nerves from the settings and FAQs, and hands over what it can't answer", async () => {
    const h = await ask("Are you open on Sunday?");
    expect(card<HoursCard>(h, "hours")!.days).toHaveLength(7);
    expect(h.reply).toMatch(/^We're closed on Sundays\./);
    expect((await ask("Is there parking?")).reply).toMatch(/^Yes, on 9th Main outside the clinic/);
    const emi = await ask("Do you take EMI?");
    expect(card<Extract<Card, { type: "faq" }>>(emi, "faq")!.items[0]!.q).toBe("Can I pay in instalments or EMI?");
    expect((await ask("I'm scared of dentists")).reply).toMatch(/^Tell us when you book\./);
    const off = await ask("Can you fix my car?");
    expect(card(off, "handoff")).toBeTruthy();
    expect(off.reply).toBe("We can't answer that here. Message us on WhatsApp or call +91 90000 00100, and someone from Smileline Dental will help.");
  });

  it("replies in Hindi to Hindi messages for booking and urgent problems", async () => {
    const book = await ask("कल शाम को दाँत की सफ़ाई के लिए समय है?");
    expect(book.lang).toBe("hi");
    expect(book.reply).toMatch(/[\u0900-\u097f]/);
    expect(card<SlotsCard>(book, "slots")!.treatment.name).toBe("Check-up and cleaning");
    const urgent = await ask("दाँत में बहुत दर्द और सूजन है");
    expect(urgent.lang).toBe("hi");
    expect(card(urgent, "urgent")).toBeTruthy();
    expect(urgent.reply).toMatch(/^यह ज़रूरी लगता है/);
    expect((await ask("रूट कैनाल क्या होता है?")).reply).toMatch(/^रूट कैनाल में/);
  });

  it("estimates from the price list: alternatives as a range, visits, GST and the tooth", async () => {
    const r = await b.call<SiteAnswer>("POST", "/api/public/site/estimate", { text: "A root canal and a crown on tooth 36" }, ip());
    expect(r.status, r.text).toBe(200);
    plain(r.json);
    const e = card<EstimateCard>(r.json, "estimate")!;
    expect(e.lines.map((l) => [l.name, l.price, l.tooth])).toEqual([
      ["Root canal treatment", 750000, "36"],
      ["Metal-ceramic crown", 700000, "36"],
    ]);
    expect(e.lines[1]!.alternatives.map((x) => x.name)).toEqual(["Zirconia crown"]);
    expect(e.range).toEqual({ low: 1450000, high: 1950000, label: "₹14,500 to ₹19,500" });
    expect(e.visits).toBe(4);
    expect(e.tooth).toMatchObject({ number: "36", name: "Lower left first molar", area: "back", jaw: "lower" });
    expect(r.json.reply).toBe("For tooth 36, the lower left first molar, this comes to ₹14,500 to ₹19,500, over about 4 visits. The dentist confirms the plan and the cost after looking.");
    // A treatment picked from the list is priced as picked, with the other option beside it.
    const zirconia = site.dental!.prices.flatMap((g) => g.items).find((i) => i.name === "Zirconia crown")!;
    const z = card<EstimateCard>((await b.call<SiteAnswer>("POST", "/api/public/site/estimate", { treatment_ids: [zirconia.id] }, ip())).json, "estimate")!;
    expect(z.lines.map((l) => [l.name, l.price])).toEqual([["Zirconia crown", 1200000]]);
    expect(z.lines[0]!.alternatives.map((x) => x.name)).toEqual(["Metal-ceramic crown"]);
    expect(z.range).toBeNull();
    // Visits around a treatment aren't options for it.
    const braces = card<EstimateCard>((await b.call<SiteAnswer>("POST", "/api/public/site/estimate", { text: "braces" }, ip())).json, "estimate")!;
    expect(braces.lines.map((l) => [l.name, l.alternatives.length])).toEqual([["Braces consultation", 0]]);
    const whitening = site.dental!.prices.find((g) => g.category === "cosmetic")!.items[0]!;
    const w = card<EstimateCard>((await b.call<SiteAnswer>("POST", "/api/public/site/estimate", { treatment_ids: [whitening.id] }, ip())).json, "estimate")!;
    expect([w.subtotal.amount, w.tax.amount, w.total.amount]).toEqual([800000, 144000, 944000]);
    const front = card<EstimateCard>((await b.call<SiteAnswer>("POST", "/api/public/site/estimate", { tooth: "11" }, ip())).json, "estimate")!;
    expect(front.tooth).toMatchObject({ area: "front", name: "Upper right central incisor" });
    expect(front.tooth!.usual.map((u) => u.name)).toEqual(["Tooth-coloured filling", "Root canal treatment", "Metal-ceramic crown", "Teeth whitening"]);
    const wisdom = await b.call<SiteAnswer>("POST", "/api/public/site/estimate", { tooth: "38" }, ip());
    expect(wisdom.json.reply).toBe("For tooth 38, the lower left third molar (wisdom tooth), the usual treatments are wisdom tooth removal, tooth-coloured filling and X-ray (IOPA). The dentist tells you what, if anything, it needs after looking.");
    expect((await b.call("POST", "/api/public/site/estimate", { tooth: "19" }, ip())).status).toBe(400);
    expect((await b.call("POST", "/api/public/site/estimate", {}, ip())).status).toBe(400);
  });

  it("takes a photo for a dentist to look at, and puts it in front of a person", async () => {
    const send = (bytes: Uint8Array, type: string, headers = ip(), phone = "98765 22001") => {
      const form = new FormData();
      form.append("file", new File([bytes.slice().buffer as ArrayBuffer], "tooth.png", { type }));
      form.append("name", "Photo Person");
      form.append("phone", phone);
      form.append("note", "A dark spot on my back tooth");
      return b.call<SiteAnswer>("POST", "/api/public/site/photo", form, headers);
    };
    const r = await send(png(), "image/png");
    expect(r.status, r.text).toBe(200);
    plain(r.json);
    expect(r.json.cards[0]).toMatchObject({ type: "photo", state: "sent" });
    expect(r.json.reply).toMatch(/reply on WhatsApp\. It isn't a diagnosis/);
    // Not a picture, whatever it says it is.
    expect((await send(new TextEncoder().encode("not really a png file"), "image/png")).status).toBe(415);
    const big = new Uint8Array(8 * 1024 * 1024 + 1);
    big.set(png());
    expect((await send(big, "image/png")).status).toBe(413);
    // Three an hour from one address, and three an hour for one number.
    const same = ip();
    for (let i = 0; i < 3; i++) expect((await send(png(), "image/png", same, `98765 2201${i}`)).status).toBe(200);
    expect((await send(png(), "image/png", same, "98765 22019")).status).toBe(429);
    expect((await send(png(), "image/png", ip(), "98765 22010")).status).toBe(200);
    expect((await send(png(), "image/png", ip(), "98765 22010")).status).toBe(200);
    expect((await send(png(), "image/png", ip(), "98765 22010")).status).toBe(429);
    // Sent with a patient's number: it reaches the team, but nothing is written into that patient's chat.
    const before = (await b.call<{ ok: boolean }>("POST", "/api/simulate", {})).status;
    expect(before).toBe(401);
    const priya = (await send(png(), "image/png", ip(), "+91 90000 10001")).status;
    expect(priya).toBe(200);
    await b.as("frontdesk");
    const q = await b.get<{ items: QueueItem[] }>("/api/queue");
    const item = q.json.items.find((i) => i.title === "Photo Person sent a photo for a dentist to look at" && i.detail.includes("+91 98765 22001"))!;
    expect(item.detail).toMatch(/^They wrote: "A dark spot on my back tooth"\. From the website, for \+91 98765 22001, a number nobody has checked\./);
    expect(item.conversation_id).toBeNull();
    const fileId = item.payload!.file_id as string;
    expect((await b.get(`/api/files/${fileId}`)).status).toBe(200);
    const onRecord = q.json.items.find((i) => i.title === "Photo Person sent a photo for a dentist to look at" && i.entity === "patient")!;
    expect(onRecord.detail).toMatch(/it's on Priya Sharma's record/);
    const written = await env.DB.prepare("SELECT COUNT(*) AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.phone = ? AND m.kind = 'image'").bind("+919000010001").first<{ n: number }>();
    expect(written?.n).toBe(0);
    b.signOut();
    // A visitor's photo is for the clinic only: the site never serves it.
    expect((await b.get(`/api/public/site/photos/${fileId}`)).status).toBe(404);
    expect((await b.get(`/api/files/${fileId}`)).status).toBe(401);
  });

  it("takes call-back requests, and ignores the honeypot", async () => {
    const r = await b.call<SiteAnswer & { ok: boolean }>("POST", "/api/public/site/lead", { kind: "callback", name: "Callback Person", phone: "9876533001", message: "Please call about a crown." }, ip());
    expect(r.status, r.text).toBe(200);
    expect(r.json.cards[0]).toMatchObject({ type: "lead", state: "sent" });
    const bot = await b.call<SiteAnswer>("POST", "/api/public/site/lead", { kind: "callback", name: "Bot", phone: "9876533002", message: "x", website: "https://spam.example" }, ip());
    expect(bot.json).toEqual(r.json);
    expect((await b.call("POST", "/api/public/site/lead", { kind: "become_client", name: "Wrong Kind", phone: "9876533003", message: "x" }, ip())).status).toBe(400);
    await b.as("frontdesk");
    const titles = (await b.get<{ items: QueueItem[] }>("/api/queue")).json.items.map((i) => i.title);
    expect(titles).toContain("Callback Person asked the clinic to call back");
    expect(titles.some((t) => t.startsWith("Bot "))).toBe(false);
    b.signOut();
  });

  describe("the patient's own page", () => {
    let token = "";
    let page: MeDental & MePage;
    beforeAll(async () => {
      const r = await b.call<{ ok: boolean; message: string; link?: string }>("POST", "/api/public/me/link", { phone: "+91 90000 10001" }, ip());
      expect(r.status, r.text).toBe(200);
      token = r.json.link!.split("/p/me/")[1]!;
      const p = await b.get<MeDental & MePage>(`/api/public/me/${token}`);
      expect(p.status, p.text).toBe(200);
      page = p.json;
    });

    it("sends the link on WhatsApp, and says the same for numbers it doesn't know", async () => {
      const unknown = await b.call<{ ok: boolean; message: string; link?: string }>("POST", "/api/public/me/link", { phone: "9876544001" }, ip());
      expect(unknown.status).toBe(200);
      expect(unknown.json).toEqual({ ok: true, message: "If this number is on our records, we've sent a link to it on WhatsApp. It opens your page and works for 30 days." });
      await b.as("frontdesk");
      const convs = await b.get<{ items: { id: string; phone: string }[] }>("/api/conversations?q=10001");
      const chat = await b.get<{ messages: { body: string }[] }>(`/api/conversations/${convs.json.items.find((c) => c.phone === "+919000010001")!.id}`);
      expect(chat.json.messages.some((m) => /^Hi Priya, here's your page at Smileline Dental.*\/p\/me\/.* The link works for 30 days\.$/.test(m.body))).toBe(true);
      b.signOut();
    });

    it("shows their visits, plan, bills, prescriptions and aftercare, and nobody else's", () => {
      expect(page.first_name).toBe("Priya");
      expect(page.upcoming.some((v) => v.treatment === "Zirconia crown" && v.dentist === "Dr Ananya Rao" && v.can_cancel)).toBe(true);
      const plan = page.plans.find((p) => p.title === "Root canal and crown, lower left")!;
      expect(plan).toMatchObject({ status: "in_progress", done: 2, total: 3 });
      expect(plan.progress).toBeCloseTo(0.67, 2);
      expect(page.prescriptions[0]!.link).toMatch(/\/p\/rx\//);
      expect(page.invoices.every((i) => !i.link || /\/p\/invoice\//.test(i.link))).toBe(true);
      expect(page.contact.call).toBe("tel:+919000000100");
      expect(page.expires).toBe(addDays(boot.today, 30));
      expect(page.prescriptions[0]!.link).toMatch(/_x[0-9a-z]+\.[0-9a-f]{24}$/);
      expect(JSON.stringify(page)).not.toMatch(/Rahul|Geetha|Fatima|alert|Penicillin/);
    });

    it("answers questions about their own records", async () => {
      const ask1 = async (message: string) => {
        const r = await b.call<SiteAnswer>("POST", `/api/public/me/${token}/ask`, { message }, ip());
        expect(r.status, r.text).toBe(200);
        plain(r.json);
        return r.json;
      };
      const next = await ask1("When is my next visit?");
      expect(next.reply).toMatch(/^Your next visit is .* with Dr /);
      expect(card(next, "visits")).toBeTruthy();
      expect(card(await ask1("What do I still owe?"), "money")).toBeTruthy();
      expect(card(await ask1("Where's my prescription?"), "prescriptions")).toBeTruthy();
      expect(card(await ask1("Can you fix my car?"), "handoff")).toBeTruthy();
    });

    it("lets them move their own future visit to a free time with the same dentist, and tells the front desk", async () => {
      const now = (await b.call<MePage & MeDental>("GET", `/api/public/me/${token}`, undefined, ip())).json;
      const visit = now.upcoming.find((v) => v.can_cancel)!;
      expect(visit, "a visit they can move").toBeTruthy();
      const base = `/api/public/me/${token}/appointments/${visit.id}`;
      // A day with free times in the next week.
      let day = "";
      let slots: { start: string; label: string }[] = [];
      for (let i = 1; i <= 7 && !slots.length; i++) {
        day = addDays(boot.today, i);
        const t = await b.call<{ closed: boolean; slots: { start: string; label: string }[] }>("GET", `${base}/times?day=${day}`, undefined, ip());
        expect(t.status, t.text).toBe(200);
        slots = t.json.slots;
      }
      expect(slots.length, "free times to move to").toBeGreaterThan(0);
      expect(slots.some((s) => s.start === visit.start)).toBe(false);
      // Only in the next 30 days, and only a time that's free.
      expect((await b.call("GET", `${base}/times?day=${addDays(boot.today, 40)}`, undefined, ip())).status).toBe(400);
      expect((await b.call("POST", `${base}/move`, { start: `${day}T03:00` }, ip())).status).toBe(409);
      const r = await b.call<{ ok: boolean; reply: string; appointment: { start: string; dentist: string; status: string } }>("POST", `${base}/move`, { start: slots[0]!.start }, ip());
      expect(r.status, r.text).toBe(200);
      expect(r.json.appointment.start).toBe(slots[0]!.start);
      expect(r.json.appointment.dentist).toBe(visit.dentist);
      expect(r.json.reply).toMatch(/^Done\. Your visit is now .*the clinic has been told/);
      await b.as("frontdesk");
      expect((await b.get<Rec<{ start: string }>>(`/api/r/appointment/${visit.id}`)).json.data.start).toBe(slots[0]!.start);
      const q = await b.get<{ items: QueueItem[] }>("/api/queue");
      expect(q.json.items.find((i) => i.entity_id === visit.id && /moved their visit/.test(i.title))?.detail).toMatch(/^Was /);
      // Someone else's visit can't be moved from this page.
      const other = await b.get<{ items: Rec<{ patient_id: string; start: string }>[] }>(`/api/r/appointment?status=booked&limit=50`);
      const mine = token.split("_x")[0]!;
      const theirs = other.json.items.find((x) => x.data.patient_id !== mine && x.data.start > boot.now)!;
      b.signOut();
      expect((await b.call("GET", `/api/public/me/${token}/appointments/${theirs.id}/times?day=${day}`, undefined, ip())).status).toBe(404);
      expect((await b.call("POST", `/api/public/me/${token}/appointments/${theirs.id}/move`, { start: slots[0]!.start }, ip())).status).toBe(404);
    });
    it("lets them cancel their own future appointment, and tells the front desk", async () => {
      const visit = page.upcoming.find((v) => v.treatment === "Zirconia crown")!;
      const r = await b.call<{ ok: boolean; reply: string; appointment: { status: string } }>("POST", `/api/public/me/${token}/appointments/${visit.id}/cancel`, { reason: "Travelling that week" }, ip());
      expect(r.status, r.text).toBe(200);
      expect(r.json.appointment.status).toBe("cancelled");
      expect((await b.call("POST", `/api/public/me/${token}/appointments/${visit.id}/cancel`, {}, ip())).status).toBe(409);
      await b.as("frontdesk");
      const appt = await b.get<Rec<{ status: string }>>(`/api/r/appointment/${visit.id}`);
      expect(appt.json.data.status).toBe("cancelled");
      const q = await b.get<{ items: QueueItem[] }>("/api/queue");
      expect(q.json.items.find((i) => i.entity_id === visit.id)?.detail).toMatch(/Their reason: "Travelling that week"/);
      // Someone else's appointment can't be cancelled from this page.
      const other = await b.get<{ items: Rec<{ patient_id: string; start: string; status: string }>[] }>(`/api/r/appointment?status=booked&limit=50`);
      const mine = token.split("_x")[0]!;
      const theirs = other.json.items.find((x) => x.data.patient_id !== mine && x.data.start > boot.now)!;
      expect(theirs).toBeTruthy();
      b.signOut();
      expect((await b.call("POST", `/api/public/me/${token}/appointments/${theirs.id}/cancel`, {}, ip())).status).toBe(404);
    });

    it("sends at most three links a day to one number, and one link for each person on a shared number", async () => {
      const conv = await conversationFor(env.DB, "+919000010003", "Rahul Verma");
      for (const batch of ["b1", "b2", "b3"]) await addMessage(env.DB, conv.id, { direction: "out", body: "An earlier link", status: "sent", meta: { via: "website", link: "me", batch } });
      const capped = await b.call<{ link?: string }>("POST", "/api/public/me/link", { phone: "+919000010003" }, ip());
      expect(capped.status).toBe(200);
      expect(capped.json.link).toBeUndefined();
      await createRec(env.DB, "patient", { name: "Asha Iyer", phone: "+919812300001", whatsapp: true, status: "active" });
      await createRec(env.DB, "patient", { name: "Ravi Iyer", phone: "+919812300001", whatsapp: true, status: "active" });
      const family = await b.call<{ links?: string[] }>("POST", "/api/public/me/link", { phone: "98123 00001" }, ip());
      expect(family.json.links).toHaveLength(2);
      const names = [];
      for (const l of family.json.links!) names.push((await b.get<MePage & MeDental>(`/api/public/me/${l.split("/p/me/")[1]}`)).json.first_name);
      expect(names.sort()).toEqual(["Asha", "Ravi"]);
    });

    it("refuses wrong and expired links, and links sent to an old number", async () => {
      expect((await b.get(`/api/public/me/${token.slice(0, -2)}00`)).status).toBe(404);
      const id = token.split("_x")[0]!;
      const old = await expiringToken(env, "me", id, 30, "+919000010001|", addDays(boot.today, -31));
      // The last day still works.
      const last = await expiringToken(env, "me", id, 30, "+919000010001|", addDays(boot.today, -30));
      expect((await b.get(`/api/public/me/${last.token}`)).status).toBe(200);
      expect((await b.get(`/api/public/me/${old.token}`)).status).toBe(410);
      await b.as("frontdesk");
      expect((await b.patch(`/api/r/patient/${id}`, { phone: "9876555001" })).status).toBe(200);
      b.signOut();
      expect((await b.get(`/api/public/me/${token}`)).status).toBe(404);
    });
  });

  it("is edited in Settings, and switched off there too", async () => {
    await b.as("owner");
    const s = await b.get<{ site: SiteContent; defaults: { site: SiteContent } }>("/api/admin/settings");
    expect(s.json.site.headline).toBe(site.site.headline);
    expect(s.json.defaults.site.aftercare.length).toBeGreaterThan(5);
    const same = await b.put<{ value: SiteContent }>("/api/admin/settings/site", s.json.site);
    expect(same.status, same.text).toBe(200);
    expect(same.json.value).toEqual(s.json.site);
    expect((await b.put("/api/admin/settings/site", { host: "not a host" })).status).toBe(400);
    expect((await b.put("/api/admin/settings/site", { faqs: Array.from({ length: 21 }, (_, i) => ({ q: `Q${i}`, a: "A" })) })).status).toBe(400);
    expect((await b.put("/api/admin/settings/site", { photos: ["f_doesnotexist1"] })).status).toBe(400);
    expect((await b.put("/api/admin/settings/site", { aftercare: [{ category: "astrology", text: "No." }] })).status).toBe(400);
    const host = await b.put<{ value: SiteContent }>("/api/admin/settings/site", { host: "https://www.smileline.example/" });
    expect(host.json.value.host).toBe("www.smileline.example");
    expect((await b.put("/api/admin/settings/site", { enabled: false })).status).toBe(200);
    b.signOut();
    expect((await b.get("/api/public/site")).status).toBe(404);
    expect((await b.call("POST", "/api/public/site/ask", { message: "Hello" }, ip())).status).toBe(404);
    expect((await b.call("POST", "/api/public/me/link", { phone: "9876500009" }, ip())).status).toBe(404);
    await b.as("owner");
    await b.put("/api/admin/settings/site", { enabled: true, host: "" });
    b.signOut();
    expect((await b.get("/api/public/site")).status).toBe(200);
  });

  it("serves the photos the owner puts on the site, and nothing else", async () => {
    await b.as("owner");
    const form = new FormData();
    form.append("file", new File([png().slice().buffer as ArrayBuffer], "front.png", { type: "image/png" }));
    form.append("entity", "brand");
    const up = await b.call<{ id: string }>("POST", "/api/files", form);
    expect(up.status, up.text).toBe(201);
    const saved = await b.put<{ value: SiteContent }>("/api/admin/settings/site", { photos: [up.json.id] });
    expect(saved.status, saved.text).toBe(200);
    b.signOut();
    const pub = await b.get<SiteResponse>("/api/public/site");
    expect(pub.json.site.photo_urls).toEqual([`/api/public/site/photos/${up.json.id}`]);
    const img = await b.get(`/api/public/site/photos/${up.json.id}`);
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/png");
    expect(img.headers.get("cache-control")).toBe("public, max-age=3600");
    expect((await b.get("/api/public/site/photos/f_notonthesite")).status).toBe(404);
  });

  it("keeps the website through a demo reset", async () => {
    await b.as("owner");
    expect((await b.put("/api/admin/settings/site", { headline: "A headline for one meeting" })).status).toBe(200);
    expect((await b.post("/api/admin/demo/reset", {})).status).toBe(200);
    b.signOut();
    const after = await b.get<SiteResponse>("/api/public/site");
    expect(after.status).toBe(200);
    expect(after.json.site.headline).toBe(site.site.headline);
    expect(after.json.site.faqs.length).toBe(site.site.faqs.length);
  });

  it("refuses posts from other sites, caps message sizes and rate-limits by address", async () => {
    expect((await b.call("POST", "/api/public/site/ask", { message: "Hello" }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await b.call("POST", "/api/public/site/ask", { message: "Hello" }, { origin: "http://localhost", ...ip() })).status).toBe(200);
    expect((await b.call("POST", "/api/public/site/ask", { message: "x".repeat(4001) }, ip())).status).toBe(400);
    expect((await b.call("POST", "/api/public/site/ask", { message: "x".repeat(20_000) }, ip())).status).toBe(413);
    expect((await b.call("POST", "/api/public/site/ask", { message: "" }, ip())).status).toBe(400);
    const same = ip();
    for (let i = 0; i < 60; i++) expect((await b.call("POST", "/api/public/site/ask", { message: "Are you open on Saturday?" }, same)).status).toBe(200);
    expect((await b.call("POST", "/api/public/site/ask", { message: "Are you open on Saturday?" }, same)).status).toBe(429);
    const links = ip();
    for (let i = 0; i < 5; i++) expect((await b.call("POST", "/api/public/me/link", { phone: `98765660${String(i).padStart(2, "0")}` }, links)).status).toBe(200);
    expect((await b.call("POST", "/api/public/me/link", { phone: "9876566099" }, links)).status).toBe(429);
  });

  it("doesn't trust the context the browser sends back", async () => {
    const a = await ask("Any evening times?", { topic: "book", treatment_id: "tre_' OR 1=1 --", day: "not-a-date", provider_id: 42, facts: { guests: -5 } });
    expect(a.context).not.toHaveProperty("day");
    expect(a.context.treatment_id ?? "").not.toMatch(/OR/);
  });
});

describe("site links on an install that isn't a demo", () => {
  const { env, db } = makeEnv("dental", { DEMO: "0" });
  const b = browser(env);
  beforeAll(async () => {
    await setSetting(env.DB, "site", { enabled: true });
    await createRec(env.DB, "patient", { name: "Known Patient", phone: "+919811100001", whatsapp: true, status: "active" });
  });

  it("answers exactly the same for a known and an unknown number, and never shows the link", async () => {
    const known = await b.call("POST", "/api/public/me/link", { phone: "98111 00001" }, ip());
    const unknown = await b.call("POST", "/api/public/me/link", { phone: "98111 00002" }, ip());
    expect(known.status).toBe(200);
    expect(known.text).toBe(unknown.text);
    expect(known.text).not.toMatch(/p\/me/);
    await b.settle();
    const sent = db.prepare("SELECT c.phone, m.body FROM messages m JOIN conversations c ON c.id = m.conversation_id").all() as { phone: string; body: string }[];
    expect(sent.map((m) => m.phone)).toEqual(["+919811100001"]);
    expect(sent[0]!.body).toMatch(/^Hi Known, here's your page at Dental OS.*\/p\/me\//);
  });
});

describe("CA OS website", () => {
  const { env } = makeEnv("ca");
  const b = browser(env);
  let boot: Boot;
  let site: SiteResponse;
  const ask = async (message: string, context?: unknown) => {
    const r = await b.call<AskResponse>("POST", "/api/public/site/ask", { message, ...(context ? { context } : {}) }, ip());
    expect(r.status, r.text).toBe(200);
    plain(r.json);
    return r.json;
  };
  const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

  beforeAll(async () => {
    boot = (await b.get<Boot>("/api/boot")).json;
    const r = await b.get<SiteResponse>("/api/public/site");
    expect(r.status, r.text).toBe(200);
    site = r.json;
  });

  it("serves services with fees, the team by name and role, and the standard due dates", () => {
    const ca = site.ca!;
    expect(ca.services.find((s) => s.name === "GST returns")).toMatchObject({ from_fee: 250000, from_label: "From ₹2,500 a month" });
    expect(ca.services.find((s) => s.name === "Notice replies")?.from_label).toBe("Quoted after a short call");
    expect(ca.team).toEqual([
      { name: "CA Kavita Mehra", role: "Partner" },
      { name: "CA Vikram Rao", role: "Partner" },
      { name: "Rohan Shah", role: "Manager" },
    ]);
    expect(ca.dates.length).toBeGreaterThan(3);
    expect(ca.dates.every((d) => d.due >= boot.today && d.who)).toBe(true);
    expect(ca.dates.some((d) => d.form === "GSTR-3B" && d.who === "Monthly GST filers")).toBe(true);
    expect(JSON.stringify(site)).not.toMatch(/Shreeji|Patel Agro|Kothari|kavita@|rohan@|neha@/);
  });

  it("checks a GSTIN's format, state and check digit", async () => {
    const ok = await ask("Can you check 27AAPFU0939F1ZV?");
    expect(card(ok, "gstin")).toMatchObject({ valid: true, state: "Maharashtra", pan: "AAPFU0939F", holder: "Firm or LLP" });
    expect(ok.reply).toMatch(/^27AAPFU0939F1ZV is a correctly formed GSTIN\. It's registered in Maharashtra, and the PAN in it is AAPFU0939F, held by a firm or LLP\./);
    const bad = await ask("Is 27AAPFU0939F1ZW valid?");
    expect(card(bad, "gstin")).toMatchObject({ valid: false, problem: "The check digit is wrong: probably a typo." });
  });

  it("says what a notice is, when the reply is due, and offers to handle it", async () => {
    const by = addDays(boot.today, 12);
    const text = `FORM GST ASMT-10\nNotice for intimating discrepancies in the return after scrutiny\nGSTIN: 24AAAAA0000A1Z5\nTax period: FY 2025-26\nExcess input tax credit of Rs. 84,320 claimed in GSTR-3B compared with GSTR-2B.\nYou are directed to explain the reasons by ${dmy(by)}.`;
    const a = await ask(text);
    const n = card<NoticeCard>(a, "notice")!;
    expect(n).toMatchObject({ authority: "GST", form: "ASMT-10", reply_by: by, days_left: 12, days_label: "In 12 days" });
    expect(n.demand?.amount).toBe(8432000);
    expect(n.about).toMatch(/^a scrutiny notice/);
    expect(n.actions[0]).toMatchObject({ kind: "lead", lead: "notice" });
    expect(a.reply).toMatch(/^This looks like ASMT-10, a scrutiny notice: .* The reply is due by .*, in 12 days\. We can handle the reply for you\.$/);
    const short = card<NoticeCard>(await ask("I got an intimation u/s 143(1) for AY 2026-27"), "notice")!;
    expect(short).toMatchObject({ authority: "Income tax", form: "Section 143(1)" });
  });

  it("builds a filing calendar from a few questions, from the compliance rules", async () => {
    const q1 = await ask("What do I need to file?");
    expect(q1.context).toMatchObject({ topic: "compliance", asked: "entity" });
    expect(q1.suggestions).toContain("Proprietorship");
    const q2 = await ask("Proprietorship", q1.context);
    expect(q2.context.asked).toBe("gst");
    const q3 = await ask("GST monthly", q2.context);
    expect(q3.context.asked).toBe("turnover");
    const q4 = await ask("Under ₹1 crore", q3.context);
    // Between ₹50 lakh and ₹10 crore a tax audit depends on more than turnover, so it asks.
    expect(q4.context.asked).toBe("audit");
    const q5 = await ask("No tax audit", q4.context);
    expect(q5.context.asked).toBe("tds");
    const done = await ask("Yes, we deduct TDS", q5.context);
    const c = card<ComplianceCard>(done, "compliance")!;
    expect(c.profile).toMatchObject({ entity: "proprietorship", gst: "monthly", tds: true, audit: "no", tax_audit: false, entity_label: "Proprietorship" });
    expect(c.notes.join(" ")).toMatch(/If your accounts need a tax audit, the income tax return is due on 31 October instead of 31 July/);
    // The same dates as the rules give a client with this profile, for the next 90 days.
    const client = { id: "x", name: "", kind: "proprietorship", services: ["itr", "advance_tax", "gst", "tds"], gstins: [{ gstin: "24AAAAA0000A1Z0", filing: "monthly" }], audit: false };
    const end = addDays(boot.today, 90);
    const want = [0, 31, 62, 93].map((n) => addDays(`${boot.today.slice(0, 7)}-01`, n).slice(0, 7)).filter((ym, i, all) => all.indexOf(ym) === i).flatMap((ym) => dueInMonth(client, ym)).filter((d) => d.due >= boot.today && d.due <= end);
    expect(c.items.map((i) => `${i.due} ${i.form}`).sort()).toEqual(want.map((d) => `${d.due} ${d.form}`).sort());
    expect(c.items.some((i) => i.form === "GSTR-3B")).toBe(true);
    expect(done.reply).toMatch(/^Here are your due dates for the next three months, as a proprietorship filing GST every month, with TDS\./);
    expect(c.actions.map((x) => x.kind === "lead" && x.lead)).toEqual(["remind", "become_client"]);
    // Everything in one message works too.
    const one = await ask("I'm a private limited company, GST quarterly, turnover 3 crore, no TDS, and a tax audit applies. What do I need to file?");
    const oc = card<ComplianceCard>(one, "compliance")!;
    expect(oc.profile).toMatchObject({ entity: "company", gst: "qrmp", tds: false, tax_audit: true });
    expect(oc.notes.join(" ")).toMatch(/The quarterly GSTR-3B is due on the 22nd for businesses registered in .*Gujarat.*, and on the 24th everywhere else\./);
    expect(oc.items.filter((i) => i.form === "GSTR-3B (quarterly)").every((i) => i.who === "The 22nd or the 24th, depending on your state")).toBe(true);
    // Above ₹10 crore, the tax audit is assumed and said so.
    const big = card<ComplianceCard>(await ask("Partnership firm, GST monthly, turnover 12 crore, we deduct TDS. What are my due dates?"), "compliance")!;
    expect(big.profile).toMatchObject({ tax_audit: true });
    expect(big.notes.join(" ")).toMatch(/With a turnover over ₹10 crore a tax audit applies/);
  });

  it("gives the standard due date for a form", async () => {
    const a = await ask("When is GSTR-3B due?");
    const c = card<ComplianceCard>(a, "compliance")!;
    expect(c.items.length).toBeGreaterThan(0);
    expect(c.items.every((i) => i.form.startsWith("GSTR-3B") && i.due >= boot.today)).toBe(true);
    expect(a.reply).toMatch(/^GSTR-3B for .* is due on .*\(monthly GST filers\)/);
  });

  it("reads a pasted bill and checks that it adds up", async () => {
    const text = sampleBill("Maninagar Hardware Mart", "Navrang Interiors", "24AAKPS5150D1Z9", addDays(boot.today, -2));
    const a = await ask(text);
    const bill = card<Extract<Card, { type: "bill" }>>(a, "bill")!;
    expect(bill).toMatchObject({ read: true, read_by: "rules", party: "Maninagar Hardware Mart", gstin_valid: true, adds_up: true });
    expect(bill.total?.amount).toBe(2725800);
    expect(a.reply).toMatch(/^This is a tax invoice from Maninagar Hardware Mart dated .* for ₹27,258\. The taxable value and the tax add up to the total\./);
    // A photo needs AI, which is off: it says so rather than guessing.
    const form = new FormData();
    form.append("file", new File([png().slice().buffer as ArrayBuffer], "bill.png", { type: "image/png" }));
    const photo = await b.call<SiteAnswer>("POST", "/api/public/site/bill", form, ip());
    expect(photo.status, photo.text).toBe(200);
    expect(photo.json.cards[0]).toMatchObject({ type: "bill", read: false });
    expect(photo.json.reply).toMatch(/^Reading photos of bills needs AI, which is off on this site\./);
  });

  it("answers fees from the services, and hands over what it can't answer", async () => {
    const f = await ask("What are your fees?");
    expect(card<Extract<Card, { type: "services" }>>(f, "services")!.items).toHaveLength(10);
    expect(f.reply).toBe("Our fees start from the amounts below. We confirm the fee after a short call about your work.");
    const off = await ask("Should I buy gold or property?");
    expect(card(off, "handoff")).toBeTruthy();
    expect(off.reply).toMatch(/^We can't answer that here\./);
  });

  it("puts would-be clients, notices and reminder requests in front of a person", async () => {
    const post = (kind: string, extra: Record<string, unknown> = {}) => b.call<SiteAnswer>("POST", "/api/public/site/lead", { kind, name: `Lead ${kind}`, phone: "9876577001", email: "lead@example.com", message: "Please call me.", ...extra }, ip());
    expect((await post("become_client")).status).toBe(200);
    expect((await post("notice", { details: { form: "ASMT-10", reply_by: addDays(boot.today, 12), demand: 8432000 } })).status).toBe(200);
    expect((await post("remind")).status).toBe(200);
    expect((await post("callback")).status).toBe(400);
    expect((await post("remind", { email: "not-an-email" })).status).toBe(400);
    await b.as("partner");
    const q = (await b.get<{ items: QueueItem[] }>("/api/queue")).json.items;
    expect(q.find((i) => i.title === "Lead become_client wants to become a client")?.kind).toBe("follow_up");
    expect(q.find((i) => i.title === "Lead notice wants help with a notice")?.detail).toMatch(/form: ASMT-10; reply by: /);
    expect(q.some((i) => i.title === "Lead remind asked for reminders of their due dates")).toBe(true);
    b.signOut();
  });

  it("gives a client their page: upload link, what's still needed, due dates and fees", async () => {
    const link = await b.call<{ link?: string }>("POST", "/api/public/me/link", { phone: "+919000020001" }, ip());
    const token = link.json.link!.split("/p/me/")[1]!;
    const page = (await b.get<MeCa & MePage>(`/api/public/me/${token}`)).json;
    expect(page).toMatchObject({ product: "ca", client: "Shreeji Textiles", first_name: "Mahesh" });
    expect(page.portal).toMatch(/\/p\/portal\//);
    expect(page.needed).toHaveLength(3);
    expect(page.due.length).toBeGreaterThan(0);
    expect(page.due.every((d) => d.due >= boot.today && d.status_label)).toBe(true);
    expect(page.invoices.length).toBeGreaterThan(0);
    expect(JSON.stringify(page)).not.toMatch(/Patel Agro|Kothari|Navrang/);
    const own = async (message: string) => (await b.call<SiteAnswer>("POST", `/api/public/me/${token}/ask`, { message }, ip())).json;
    expect(card(await own("What do you still need from me?"), "needed")).toBeTruthy();
    expect(card(await own("What's due this month?"), "compliance")).toBeTruthy();
    expect(card(await own("Do I owe any fees?"), "money")).toBeTruthy();
    // Cancelling appointments is a Dental OS thing.
    expect((await b.call("POST", `/api/public/me/${token}/appointments/x/cancel`, {}, ip())).status).toBe(404);
  });
});

describe("Event OS website", () => {
  const { env } = makeEnv("events");
  const b = browser(env);
  let boot: Boot;
  let site: SiteResponse;
  const ask = async (message: string, context?: unknown) => {
    const r = await b.call<AskResponse>("POST", "/api/public/site/ask", { message, ...(context ? { context } : {}) }, ip());
    expect(r.status, r.text).toBe(200);
    plain(r.json);
    return r.json;
  };
  const freeDay = () => {
    let d = addDays(boot.today, 45);
    while (site.events!.booked.includes(d)) d = addDays(d, 1);
    return d;
  };

  beforeAll(async () => {
    boot = (await b.get<Boot>("/api/boot")).json;
    const r = await b.get<SiteResponse>("/api/public/site");
    expect(r.status, r.text).toBe(200);
    site = r.json;
  });

  it("serves the price list without costs, curated past events, idea themes and booked dates only", () => {
    const e = site.events!;
    expect(JSON.stringify(e.packages)).not.toMatch(/"cost"/);
    expect(e.packages.find((g) => g.section === "catering")!.items.find((i) => i.name === "Vegetarian dinner (per plate)")).toMatchObject({ price: 180000, price_label: "₹1,800 a plate" });
    expect(e.portfolio).toHaveLength(7);
    expect(e.portfolio[0]).toMatchObject({ type_label: "Wedding", month_label: "February 2026" });
    expect(e.themes.map((t) => t.name)).toContain("Pastel garden");
    expect(e.booked).toEqual(expect.arrayContaining([boot.today, addDays(boot.today, 18), addDays(boot.today, 19), addDays(boot.today, 20)]));
    expect(e.booked.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))).toBe(true);
    expect(e.cities[0]).toBe("Jaipur");
    expect(JSON.stringify(site)).not.toMatch(/Ishita|Tanvi|Zentrix|Kabir/);
  });

  it("keeps the team's notes on the price list off the site", async () => {
    await b.as("manager");
    const pk = await b.get<{ items: Rec[] }>("/api/r/package?q=drone");
    expect((await b.patch(`/api/r/package/${pk.json.items[0]!.id}`, { notes: "Internal: ask the vendor for 10% off" })).status).toBe(200);
    b.signOut();
    expect((await b.get("/api/public/site")).text).not.toMatch(/Internal: ask the vendor/);
    expect(JSON.stringify(await ask("Show me your price list"))).not.toMatch(/Internal: ask the vendor/);
  });

  it("plans an event from one line: functions, a budget split, whether the date is free, and a proposal", async () => {
    const taken = addDays(boot.today, 19);
    const a = await ask(`Wedding in Jaipur for 300 guests on ${formatDate(taken)}, budget 40 lakh`);
    const plan = card<PlanCard>(a, "plan")!;
    expect(plan).toMatchObject({ event_type: "wedding", city: "Jaipur", guests: 300, date: taken });
    expect(plan.functions.map((f) => f.name)).toEqual(["Mehendi", "Haldi", "Sangeet", "Wedding", "Reception"]);
    expect(plan.availability).toMatchObject({ date: taken, free: false });
    const total = plan.split.reduce((s, x) => s + x.amount, 0);
    expect(Math.abs(total - 400000000)).toBeLessThanOrEqual(plan.split.length * 100000);
    expect(plan.split.map((x) => x.category)).toEqual(expect.arrayContaining(["catering", "venue", "decor", "photography", "planning_fee"]));
    expect(plan.estimate.low).toBeLessThan(plan.estimate.high);
    expect(a.reply).toMatch(/We already have an event on .*, so a planner will check whether we can take yours too\./);
    // The next turn keeps what it knows and changes the guests.
    const more = card<PlanCard>(await ask("What about 250 guests?", a.context), "plan")!;
    expect(more).toMatchObject({ guests: 250, date: taken, event_type: "wedding" });
    // "Get a proposal" goes to the enquiry form with the facts filled in.
    const action = plan.actions.find((x) => x.kind === "enquiry")!;
    if (action.kind !== "enquiry") throw new Error("no proposal action");
    const enq = await b.call<{ ok: boolean; card: Card }>("POST", "/api/public/enquiry", { ...action.facts, name: "Planner Person", phone: "9876588001" }, ip());
    expect(enq.status, enq.text).toBe(200);
    expect(enq.json.card).toMatchObject({ type: "lead", state: "sent" });
    await b.as("manager");
    const e = await b.get<{ items: Rec<{ budget: number; guests: number; notes: string; source: string; date: string }>[] }>("/api/r/enquiry?q=planner%20person");
    expect(e.json.items[0]!.data).toMatchObject({ budget: 400000000, guests: 300, source: "website", date: taken });
    expect(e.json.items[0]!.data.notes).toMatch(/Mehendi, Haldi, Sangeet, Wedding, Reception/);
    b.signOut();
  });

  it("checks whether a date is free, with free days nearby when it isn't", async () => {
    const free = freeDay();
    const yes = await ask(`Are you free on ${formatDate(free)}?`);
    expect(card(yes, "availability")).toMatchObject({ date: free, free: true });
    const taken = addDays(boot.today, 18);
    const no = await ask(`Is ${formatDate(taken)} available?`);
    const c = card<Extract<Card, { type: "availability" }>>(no, "availability")!;
    expect(c.free).toBe(false);
    expect(c.nearby.length).toBeGreaterThan(0);
    expect(c.nearby.every((d) => !site.events!.booked.includes(d.date))).toBe(true);
  });

  it("works out a budget range by category from the price list", async () => {
    const r = await b.call<SiteAnswer>("POST", "/api/public/site/budget", { guests: 300, decor: "premium", functions: ["Sangeet", "Wedding", "Reception"] }, ip());
    expect(r.status, r.text).toBe(200);
    plain(r.json);
    const bc = card<BudgetCard>(r.json, "budget")!;
    expect(bc.functions).toEqual(["Sangeet", "Wedding", "Reception"]);
    expect(bc.lines.find((l) => l.category === "catering")!.basis).toBe("₹1,800 a plate × 300 guests × 3 meals");
    expect(bc.low).toBeLessThan(bc.high);
    expect(bc.lines.reduce((s, l) => s + l.low, 0)).toBe(bc.low);
    const simple = card<BudgetCard>((await b.call<SiteAnswer>("POST", "/api/public/site/budget", { guests: 300, decor: "simple", functions: ["Sangeet", "Wedding", "Reception"] }, ip())).json, "budget")!;
    expect(simple.lines.find((l) => l.category === "decor")!.high).toBeLessThan(bc.lines.find((l) => l.category === "decor")!.high);
    const plate = card<BudgetCard>((await b.call<SiteAnswer>("POST", "/api/public/site/budget", { guests: 100, per_plate: 250000 }, ip())).json, "budget")!;
    expect(plate.lines.find((l) => l.category === "catering")!.basis).toMatch(/^₹2,500 a plate × 100 guests/);
    expect((await b.call("POST", "/api/public/site/budget", { guests: 0 }, ip())).status).toBe(400);
    expect((await b.call("POST", "/api/public/site/budget", { guests: 100, decor: "gold" }, ip())).status).toBe(400);
  });

  it("finds the closest idea theme", async () => {
    const r = await b.call<SiteAnswer>("POST", "/api/public/site/ideas", { theme: "soft pastel flowers on a lawn" }, ip());
    expect(r.status, r.text).toBe(200);
    expect(card<IdeasCard>(r.json, "ideas")).toMatchObject({ name: "Pastel garden", fallback: false });
    expect(card<IdeasCard>(await ask("Decor ideas for a mehendi"), "ideas")!.name).toBe("Marigold mehendi");
    expect(card<IdeasCard>(await ask("A royal theme with gold"), "ideas")!.name).toBe("Royal Rajputana");
  });

  it("answers from the price list and FAQs, and keeps leads on the enquiry form", async () => {
    const p = await ask("What does catering cost per plate?");
    expect(card<Extract<Card, { type: "packages" }>>(p, "packages")!.groups.map((g) => g.section)).toEqual(["catering"]);
    expect(JSON.stringify(p)).not.toMatch(/"cost"/);
    expect((await ask("Do you plan destination weddings?")).reply).toMatch(/^Yes, in Udaipur, Jodhpur/);
    expect(card(await ask("Show me your past weddings"), "portfolio")).toBeTruthy();
    expect((await b.call("POST", "/api/public/site/lead", { kind: "callback", name: "X Y", phone: "9876599001", message: "x" }, ip())).status).toBe(404);
    // Fees in other words are the price list; asking for a person opens the enquiry form.
    expect(card(await ask("What do you charge?"), "packages")).toBeTruthy();
    const person = await ask("Talk to a planner");
    expect(card<Extract<Card, { type: "lead" }>>(person, "lead")).toMatchObject({ lead: "enquiry", state: "ask", title: "Talk to a planner" });
    expect(person.reply).toMatch(/a planner will call you today/);
    // Planning words in Hindi read the same (answers stay in English for now).
    expect(card<PlanCard>(await ask("जयपुर में शादी, 300 मेहमान"), "plan")).toMatchObject({ event_type: "wedding", city: "Jaipur", guests: 300 });
  });

  it("gives a customer their event page: functions, payments, RSVPs and the proposal", async () => {
    const link = await b.call<{ link?: string }>("POST", "/api/public/me/link", { phone: "+919000030001" }, ip());
    const token = link.json.link!.split("/p/me/")[1]!;
    const page = (await b.get<MeEvents & MePage>(`/api/public/me/${token}`)).json;
    expect(page.first_name).toBe("Ishita");
    const ev = page.events.find((e) => e.name === "Ishita & Kabir's wedding")!;
    expect(ev.functions.map((f) => f.name)).toEqual(["Mehendi", "Sangeet", "Haldi", "Wedding", "Reception"]);
    expect(ev.paid.amount).toBeGreaterThan(0);
    expect(ev.due.amount).toBeGreaterThan(0);
    expect(ev.upcoming.amount).toBeGreaterThan(0);
    expect(ev.payments.find((x) => x.status === "upcoming")?.link).toBeNull();
    expect(ev.rsvp.invited).toBeGreaterThan(0);
    expect(ev.proposal?.link).toMatch(/\/p\/proposal\//);
    expect(JSON.stringify(page)).not.toMatch(/Tanvi|Zentrix|"cost"|margin/);
    const own = async (message: string) => (await b.call<SiteAnswer>("POST", `/api/public/me/${token}/ask`, { message }, ip())).json;
    const pay = await own("When is my next payment?");
    expect(pay.reply).toMatch(/^Your next payment is ₹.* for second payment \(50%\) for Ishita & Kabir's wedding, due on /);
    expect(card(await own("How many guests have said yes?"), "rsvp")).toBeTruthy();
    expect(card(await own("What's the schedule?"), "event")).toBeTruthy();
  });
});

describe("the website assistant's wording task (AI on)", () => {
  // Checked here as plain functions: AI stays off in tests, so no model is called.
  const input = { question: "How much is a crown?", draft: "A metal-ceramic crown is ₹7,000 and a zirconia crown is ₹12,000.", answered: true, lang: "en" as const, business: "Smileline Dental", product: "dental", facts: "Price: Zirconia crown ₹12,000." };
  const task = siteReplyTask(input);

  it("falls back to the rules' reply", () => {
    expect(task.rules(input)).toEqual({ reply: input.draft, answered: true });
  });

  it("refuses made-up numbers, exclamation marks and em dashes", () => {
    expect(task.check({ reply: "Crowns start at ₹7,000; zirconia is ₹12,000.", answered: true })).toEqual([]);
    expect(task.check({ reply: "Crowns are ₹5,000 this week.", answered: true }).join()).toMatch(/aren't in the facts or the draft: 5000/);
    expect(task.check({ reply: "Great news! Crowns are ₹7,000.", answered: true }).join()).toMatch(/exclamation/);
    expect(task.check({ reply: "Crowns — from ₹7,000.", answered: true }).join()).toMatch(/em dashes/);
    expect(task.check({ reply: "", answered: "yes" })).toHaveLength(2);
    const sly = siteReplyTask({ ...input, question: "Is a crown only ₹500 this week?" });
    expect(sly.check({ reply: "Yes, a crown is ₹500 this week.", answered: true }).join()).toMatch(/aren't in the facts or the draft: 500/);
  });
});
