// The client's public website and its customer area, on the same install as
// the back office: /api/public/site (the site's content and live data, the
// assistant and its calculators, photos for the dentist, leads) and
// /api/public/me (a customer's own page, opened from a link sent on
// WhatsApp). Nothing here needs a sign-in, so every form is rate limited by
// IP, bodies and uploads are capped, and answers never depend on whether a
// phone number is known.

import { Hono } from "hono";
import { normalisePhone } from "../shared/schema.ts";
import { addDays, lastDayOfMonth, nextMonth } from "../shared/dates.ts";
import { phone as phoneText } from "../shared/format.ts";
import { andList, lowerFirst } from "./site.ts";
import { LEAD_KINDS, PHOTO_TYPES, SITE_LIMITS, type BudgetRequest, type Decor, type EstimateRequest, type LeadCard, type LeadKind, type LeadRequest, type MeLinkResponse, type PhotoCard, type SiteAnswer, type SiteResponse } from "../shared/site.ts";
import { isDemo, nowOf, product, tzOf, type AppEnv } from "./context.ts";
import type { Env } from "./env.ts";
import { bad, body, formBody, HttpError } from "./http.ts";
import { clientIp, rateLimit } from "./guards.ts";
import { brandOf, businessOf } from "./settings.ts";
import { face } from "./public.ts";
import { aiLive, docTask, runTask } from "./ai.ts";
import { toBase64, fileResponse, saveFile } from "./files.ts";
import { conversationFor, queueItem, say, sendNow } from "./messaging.ts";
import { patientByPhone, resources } from "./dental.ts";
import { billCard, askOwn, askSite, cleanContext } from "./ask.ts";
import { cancelOwn, mePage, meLink, peopleByPhone, personFromToken } from "./customer.ts";
import { uid } from "./http.ts";
import { bookedDates, budgetCard, caTeam, citiesOf, contactOf, dentalLive, estimateCard, genericDates, ideasCard, liveSite, packageGroups, packagesOf, photoUrl, portfolioItems, serviceItems } from "./site.ts";

const only = (env: Env, ...ids: string[]) => {
  if (!ids.includes(product(env).id)) throw new HttpError(404, "Not found.");
};

const linksOn = (env: Env) => !!env.LINK_SECRET && env.LINK_SECRET.length >= 16;

/** Text from a form, without control characters. */
const clean = (v: unknown, max: number) =>
  (typeof v === "string" ? v : "")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max);

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

/** What kind of picture the bytes are, whatever the upload claimed. */
function sniffImage(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

function suggestionsFor(p: string, city: string): string[] {
  if (p === "dental") return ["Book a check-up this week", "How much is a root canal?", "My tooth hurts when I drink cold water", "What is a root canal?", "Are you open on Sunday?"];
  if (p === "ca") return ["What do I need to file?", "Check a GSTIN", "I got an ASMT-10 notice", "What are your fees?"];
  return [`Wedding${city ? ` in ${city}` : ""} for 300 guests in February, budget 40 lakh`, "Are you free on 14 February?", "Show me decor ideas", "What does catering cost per plate?"];
}

export const website = new Hono<AppEnv>();

/** The edge cache, where there is one (Workers on a custom domain): a page view needn't recount every free time. */
const edge = () => (typeof caches !== "undefined" ? (caches as unknown as { default?: Cache }).default : undefined);

/** The site: its content, the business, and the live data the pages show (cached for 30 seconds). */
website.get("/", async (c) => {
  const env = c.env;
  const cache = edge();
  const key = new Request(c.req.url, { method: "GET" });
  const hit = cache ? await cache.match(key) : undefined;
  if (hit) return hit;
  const site = await liveSite(env);
  const p = product(env).id;
  const [f, business] = await Promise.all([face(env), businessOf(env)]);
  const now = nowOf(env);
  const out: SiteResponse = {
    product: p,
    brand: f.brand,
    business: f.business,
    site: { ...site, photo_urls: site.photos.map(photoUrl) },
    contact: contactOf(business, site),
    today: now.date,
    now: now.at,
    tz: tzOf(env),
    suggestions: suggestionsFor(p, business.city),
  };
  if (p === "dental") out.dental = await dentalLive(env);
  if (p === "ca") out.ca = { services: serviceItems(site), team: await caTeam(env), dates: await genericDates(env, { from: now.date, to: lastDayOfMonth(nextMonth(now.date.slice(0, 7))) }) };
  if (p === "events") {
    const items = await packagesOf(env);
    out.events = { packages: packageGroups(items), portfolio: portfolioItems(site), themes: site.themes, booked: await bookedDates(env, now.date, addDays(now.date, 365)), cities: citiesOf(site, business) };
  }
  const res = c.json(out);
  res.headers.set("cache-control", "public, max-age=30");
  if (cache) c.executionCtx.waitUntil(cache.put(key, res.clone()));
  return res;
});

/** The site's own photos: only the ones its content lists. */
website.get("/photos/:id", async (c) => {
  const site = await liveSite(c.env);
  const id = c.req.param("id");
  if (!site.photos.includes(id) && !site.portfolio.some((x) => x.photo === id)) throw new HttpError(404, "Not found.");
  const res = await fileResponse(c.env, id);
  if (!(res.headers.get("content-type") ?? "").startsWith("image/")) throw new HttpError(404, "Not found.");
  res.headers.set("cache-control", "public, max-age=3600");
  return res;
});

/** The assistant: one turn. `context` is what the last answer sent back. */
website.post("/ask", async (c) => {
  const site = await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-ask", 60);
  const b = await body<{ message?: unknown; context?: unknown }>(c.req.raw, 16_000);
  const message = typeof b.message === "string" ? b.message.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim() : "";
  if (!message) throw bad("Type a question first.", "message");
  if (message.length > SITE_LIMITS.message) throw bad(`That's a long message. Keep it under ${SITE_LIMITS.message.toLocaleString("en-IN")} characters.`, "message");
  return c.json(await askSite(c.env, site, message, cleanContext(b.context)));
});

/** Dental OS: an estimate from the price list. */
website.post("/estimate", async (c) => {
  only(c.env, "dental");
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-estimate", 60);
  const b = await body<EstimateRequest>(c.req.raw, 4000);
  const ids = Array.isArray(b.treatment_ids) ? b.treatment_ids.filter((s): s is string => typeof s === "string" && /^[a-z0-9_]{3,64}$/i.test(s)).slice(0, 20) : [];
  const res = await resources(c.env);
  const card = estimateCard(res.treatments, { ids, text: clean(b.text, 1000), tooth: clean(b.tooth, 3) });
  card.actions = [{ kind: "ask", label: "Book a consultation", message: "Book a consultation" }];
  const tooth = card.tooth;
  const reply = card.lines.length
    ? `${tooth ? `For tooth ${tooth.number}, the ${lowerFirst(tooth.name)}, ` : ""}this comes to ${card.range ? card.range.label : card.total.label}${card.tax.amount ? `, including ${card.tax.label} GST` : ""}${card.visits_label ? `, over ${card.visits_label.toLowerCase()}` : ""}. The dentist confirms the plan and the cost after looking.`
    : `For tooth ${tooth!.number}, the ${lowerFirst(tooth!.name)}, the usual treatments are ${andList(tooth!.usual.map((u) => lowerFirst(u.name)))}. The dentist tells you what, if anything, it needs after looking.`;
  const answer: SiteAnswer = { reply: reply[0]!.toUpperCase() + reply.slice(1), cards: [card], suggestions: ["Book a consultation", "What is a root canal?"] };
  return c.json(answer);
});

const photoSent = (phone: string): SiteAnswer => {
  const card: PhotoCard = { type: "photo", state: "sent", title: "Photo sent", text: `A dentist will look at it and reply on WhatsApp${phone ? ` on ${phoneText(phone)}` : ""}.`, accept: [...PHOTO_TYPES], max_bytes: SITE_LIMITS.photoBytes, actions: [] };
  return { reply: "Thank you. A dentist will look at your photo and reply on WhatsApp. It isn't a diagnosis: if it needs a closer look, they'll suggest a visit.", cards: [card], suggestions: ["Book a consultation"] };
};

/** Dental OS: a photo for a dentist to look at (multipart: file, name, phone, note). */
website.post("/photo", async (c) => {
  only(c.env, "dental");
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-photo", 3);
  const form = await formBody(c.req.raw, SITE_LIMITS.photoBytes + 64 * 1024, "That photo is larger than 8 MB.");
  const phone = normalisePhone(String(form.get("phone") ?? "")) ?? "";
  if (form.get("website")) return c.json(photoSent(phone));
  const name = clean(form.get("name"), 80);
  if (name.length < 2) throw bad("Enter your name.", "name");
  if (!phone) throw bad("Enter your mobile number, so the dentist can reply on WhatsApp.", "phone");
  const note = clean(form.get("note"), 500);
  const file = form.get("file");
  if (!file || typeof file === "string") throw bad("Choose a photo.", "file");
  if (file.size > SITE_LIMITS.photoBytes) throw new HttpError(413, "That photo is larger than 8 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) throw new HttpError(415, "Send a photo: a JPEG, PNG or WebP picture.", "file");
  await rateLimit(c.env, phone, "site-photo-phone", 3);
  // The number isn't checked, so the photo stays with a queue item for the team and is never written into anyone's WhatsApp chat.
  const patient = await patientByPhone(c.env, phone);
  const chat = await c.env.DB.prepare("SELECT id FROM conversations WHERE phone = ?").bind(phone).first<{ id: string }>();
  const saved = await saveFile(c.env, { name: `photo-from-website.${type.split("/")[1]}`, type, bytes, entity: "misc" });
  await queueItem(c.env.DB, {
    kind: "follow_up",
    title: `${name} sent a photo for a dentist to look at`,
    detail: `${note ? `They wrote: "${note}". ` : ""}From the website, for ${phoneText(phone)}, a number nobody has checked${patient ? ` (it's on ${patient.data.name}'s record)` : ""}. The photo is kept with this item. They haven't written to you on WhatsApp, so reply with a template message or call them.`,
    entity: patient ? "patient" : null,
    entity_id: patient?.id ?? null,
    conversation_id: chat?.id ?? null,
    payload: { file_id: saved.id, via: "website", name, phone },
  });
  return c.json(photoSent(phone));
});

/** CA OS: a photo of a bill, read when AI is on (it isn't kept). JSON with `text` works too. */
website.post("/bill", async (c) => {
  only(c.env, "ca");
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-bill", 10);
  const json = (c.req.header("content-type") ?? "").toLowerCase().startsWith("application/json");
  let x;
  let by = "rules";
  let read = true;
  if (json) {
    const b = await body<{ text?: unknown }>(c.req.raw, 24_000);
    const text = clean(b.text, 20_000).replace(/ {2,}/g, " ");
    if (!text) throw bad("Paste the bill's text.", "text");
    const r = await runTask(c.env, docTask, { text, own: [] });
    x = r.out;
    by = r.provider;
  } else {
    const form = await formBody(c.req.raw, SITE_LIMITS.billBytes + 64 * 1024, "That photo is larger than 4 MB.");
    const file = form.get("file");
    if (!file || typeof file === "string") throw bad("Choose a photo of the bill.", "file");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) throw new HttpError(415, "Send a photo: a JPEG, PNG or WebP picture.", "file");
    const r = await runTask(c.env, docTask, { image: aiLive(c.env) ? { type, base64: toBase64(bytes.buffer as ArrayBuffer) } : undefined, own: [] });
    x = r.out;
    by = r.provider;
    read = r.provider === "model" && [x.party, x.gstin, x.number, x.total].some((v) => v !== null && v !== undefined);
  }
  const card = billCard(x, by, read);
  const reply = !read
    ? "Reading photos of bills needs AI, which is off on this site. Paste the bill's text instead, or send it to us and a person will look."
    : `This is ${x.kind === "credit_note" ? "a credit note" : x.kind === "debit_note" ? "a debit note" : "a tax invoice"}${x.party ? ` from ${x.party}` : ""}${x.total ? ` for ${card.total!.label}` : ""}.${card.adds_up === true ? " The taxable value and the tax add up to the total." : card.adds_up === false ? " The taxable value and the tax don't add up to the total." : ""}`;
  const answer: SiteAnswer = { reply, cards: [card], suggestions: ["Check a GSTIN", "Become a client"] };
  return c.json(answer);
});

/** Event OS: a budget range by category, from the price list. */
website.post("/budget", async (c) => {
  only(c.env, "events");
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-budget", 60);
  const b = await body<BudgetRequest>(c.req.raw, 2000);
  const guests = Math.round(Number(b.guests));
  if (!(guests >= 1 && guests <= 100_000)) throw bad("Enter roughly how many guests, from 1 to 1,00,000.", "guests");
  const per = b.per_plate === undefined || b.per_plate === null ? null : Number(b.per_plate);
  if (per !== null && !(Number.isInteger(per) && per >= 1000 && per <= 10_000_000)) throw bad("The price a plate must be in whole paise, like 180000 for ₹1,800.", "per_plate");
  const decor: Decor = b.decor === undefined ? "classic" : b.decor;
  if (!["simple", "classic", "premium"].includes(decor)) throw bad("Choose simple, classic or premium decor.", "decor");
  const functions = Array.isArray(b.functions) ? b.functions.map((f) => clean(f, 60)).filter(Boolean).slice(0, 10) : [];
  const card = budgetCard(await packagesOf(c.env), { guests, per_plate: per, decor, functions });
  card.actions = [{ kind: "enquiry", label: "Get a proposal", facts: { event_type: null, date: null, city: null, guests, budget: null, functions: card.functions, message: `About ${guests} guests, ${decor} decor.` } }];
  const answer: SiteAnswer = { reply: `For ${guests} guests over ${card.functions.length} ${card.functions.length === 1 ? "function" : "functions"}, a typical budget is ${card.range_label} (${card.per_guest_label.toLowerCase()}).`, cards: [card], suggestions: ["Simple decor", "Premium decor", "Get a proposal"] };
  return c.json(answer);
});

/** Event OS: the idea theme closest to what someone asked for. */
website.post("/ideas", async (c) => {
  only(c.env, "events");
  const site = await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-ideas", 60);
  const b = await body<{ theme?: unknown }>(c.req.raw, 1000);
  const theme = clean(b.theme, 200);
  if (!theme) throw bad("Describe the look you have in mind.", "theme");
  const card = ideasCard(site, theme);
  if (!card) throw new HttpError(404, "There are no idea themes on this site yet.");
  card.actions = [{ kind: "enquiry", label: "Plan with this look", facts: { event_type: null, date: null, city: null, guests: null, budget: null, functions: [], message: `I like the ${card.name} look.` } }];
  const line = card.lines[0] ? ` ${card.lines[0].replace(/[.]?$/, ".")}` : "";
  const answer: SiteAnswer = { reply: `${card.fallback ? "Here's one of our favourite looks" : "Here's a look that fits"}: ${card.name}.${line}`, cards: [card], suggestions: card.others.slice(0, 3).map((o) => `Show me ${o}`) };
  return c.json(answer);
});

const LEAD_TEXT: Record<LeadKind, { title: (name: string) => string; reply: string; hint: string }> = {
  become_client: { title: (n) => `${n} wants to become a client`, reply: "Thank you. We'll call you to talk about your work.", hint: "Call them today." },
  notice: { title: (n) => `${n} wants help with a notice`, reply: "Thank you. A partner will look at it and call you. Keep the notice to hand, and note the reply date on it.", hint: "Call them today: notices have reply dates." },
  remind: { title: (n) => `${n} asked for reminders of their due dates`, reply: "Thank you. We'll call you to set up reminders of your due dates.", hint: "Call them to set up reminders, or to take them on as a client." },
  callback: { title: (n) => `${n} asked the clinic to call back`, reply: "Thank you. The clinic will call you back.", hint: "Call them back today." },
};

/** CA OS and Dental OS: a person to call back (become a client, a notice, reminders, a call back). */
website.post("/lead", async (c) => {
  const p = product(c.env).id;
  const kinds = LEAD_KINDS[p];
  if (!kinds.length) throw new HttpError(404, "Not found.");
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-lead", 5);
  const b = await body<Partial<LeadRequest>>(c.req.raw, 8000);
  const kind = (kinds as string[]).includes(String(b.kind)) ? (b.kind as LeadKind) : null;
  if (!kind) throw bad("Choose what you'd like help with.", "kind");
  const t = LEAD_TEXT[kind];
  const card: LeadCard = { type: "lead", lead: kind, state: "sent", title: "Thank you", text: t.reply, actions: [] };
  const sent: SiteAnswer & { ok: true } = { ok: true, reply: t.reply, cards: [card], suggestions: [] };
  if (b.website) return c.json(sent);
  const name = clean(b.name, 80);
  if (name.length < 2) throw bad("Enter your name.", "name");
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter your mobile number, so we can call you.", "phone");
  const email = clean(b.email, 120).toLowerCase();
  if (email && !EMAIL.test(email)) throw bad("That email doesn't look right.", "email");
  const message = clean(b.message, 2000);
  const details =
    b.details && typeof b.details === "object" && !Array.isArray(b.details)
      ? Object.entries(b.details)
          .filter(([k, v]) => /^[a-z_]{1,30}$/.test(k) && v !== null && v !== "" && ["string", "number", "boolean"].includes(typeof v))
          .slice(0, 12)
          .map(([k, v]) => `${k.replace(/_/g, " ")}: ${typeof v === "boolean" ? (v ? "yes" : "no") : clean(String(v), 200)}`)
      : [];
  await queueItem(c.env.DB, {
    kind: "follow_up",
    title: t.title(name),
    detail: `${phoneText(phone)}${email ? `, ${email}` : ""}. ${message ? `They wrote: "${message}". ` : ""}${details.length ? `${details.join("; ")}. ` : ""}From the website. ${t.hint}`,
    payload: { via: "website", lead: kind, phone, email },
  });
  return c.json(sent);
});

// ---------- The customer area ----------

export const customerArea = new Hono<AppEnv>();

const LINK_SENT = "If this number is on our records, we've sent a link to it on WhatsApp. It opens your page and works for 30 days.";

/** Sends a link to someone's own page to their WhatsApp. The answer is the same for any number. */
customerArea.post("/link", async (c) => {
  const env = c.env;
  await liveSite(env);
  if (!linksOn(env)) throw new HttpError(503, "Links are switched off on this install.");
  await rateLimit(env, clientIp(c.req.raw), "me-link", 5);
  const b = await body<{ phone?: unknown; website?: unknown }>(c.req.raw, 500);
  const phone = normalisePhone(String(b.phone ?? ""));
  if (!phone) throw bad("Enter your mobile number.", "phone");
  const reply: MeLinkResponse = { ok: true, message: LINK_SENT };
  if (b.website) return c.json(reply);
  await rateLimit(env, phone, "me-link-phone", 3);
  const send = async (): Promise<string[]> => {
    const people = await peopleByPhone(env, phone);
    if (!people.length) return [];
    // At most three requests' worth of links to one number a day, so the form can't be used to message someone over and over.
    const since = new Date(Date.now() - 86_400_000).toISOString();
    const recent = await env.DB.prepare("SELECT COUNT(DISTINCT json_extract(m.meta, '$.batch')) AS n FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE c.phone = ? AND json_extract(m.meta, '$.link') = 'me' AND m.created_at >= ?")
      .bind(phone, since)
      .first<{ n: number }>();
    if ((recent?.n ?? 0) >= 3) return [];
    const brand = await brandOf(env);
    const conv = await conversationFor(env.DB, phone, people[0]!.name, { entity: people[0]!.entity, id: people[0]!.id });
    const batch = uid("ml_");
    const links: string[] = [];
    for (const person of people) {
      const { link } = await meLink(env, person);
      const lang = person.language === "hi" ? "hi" : "en";
      const vars = { name: person.first, clinic: brand.name, firm: brand.name, company: brand.name, client: person.name, link };
      const msg = await sendNow(env, conv, await say(env, product(env).id, "me_link", lang, vars), { meta: { via: "website", link: "me", batch }, template: { key: "me_link", lang, vars } });
      if (msg.status === "failed")
        await queueItem(env.DB, { kind: "follow_up", title: `Couldn't send ${person.name} the link to their page`, detail: `They asked for it on the website, for ${phoneText(phone)}. WhatsApp said: ${String(msg.meta?.error ?? "it didn't go through")}. Call them, or ask them to try again later.`, entity: person.entity, entity_id: person.id, conversation_id: conv.id });
      links.push(link);
    }
    return links;
  };
  // Demos hand the links back so they can be opened there and then; real installs do the work after answering, so the timing doesn't tell either.
  if (isDemo(env)) {
    const links = await send();
    return c.json(links.length ? { ...reply, link: links[0], links } : reply);
  }
  c.executionCtx.waitUntil(send().then(() => undefined, (e: unknown) => console.error("me link failed", e instanceof Error ? e.message : e)));
  return c.json(reply);
});

/** Someone's own page. */
customerArea.get("/:token", async (c) => {
  await liveSite(c.env);
  const { person, expires } = await personFromToken(c.env, c.req.param("token"));
  return c.json(await mePage(c.env, person, expires));
});

/** Questions about their own records, answered from those records only. */
customerArea.post("/:token/ask", async (c) => {
  await liveSite(c.env);
  const { person, expires } = await personFromToken(c.env, c.req.param("token"));
  await rateLimit(c.env, `me|${person.id}`, "me-ask", 60);
  const b = await body<{ message?: unknown }>(c.req.raw, 4000);
  const message = clean(b.message, 1000);
  if (!message) throw bad("Type a question first.", "message");
  return c.json(await askOwn(c.env, await mePage(c.env, person, expires), message));
});

/** Dental OS: a patient cancels one of their own future appointments. */
customerArea.post("/:token/appointments/:id/cancel", async (c) => {
  only(c.env, "dental");
  await liveSite(c.env);
  const { person } = await personFromToken(c.env, c.req.param("token"));
  await rateLimit(c.env, `me|${person.id}`, "me-cancel", 10);
  const b = await body<{ reason?: unknown }>(c.req.raw, 1000);
  const visit = await cancelOwn(c.env, person, c.req.param("id"), clean(b.reason, 300));
  const when = /^(Today|Tomorrow)/.test(visit.label) ? lowerFirst(visit.label) : `on ${visit.label}`;
  return c.json({ ok: true, reply: `Your visit ${when} is cancelled, and the clinic has been told. Book another time whenever you're ready.`, appointment: visit });
});
