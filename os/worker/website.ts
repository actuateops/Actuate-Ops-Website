// The client's public website and its customer area, on the same install as
// the back office: /api/public/site (the site's content and live data, the
// assistant, leads) and /api/public/me (a customer's own page, opened from a
// link sent on WhatsApp). Each product adds its own live data, assistant,
// calculators and customer page (worker/products/<id>/); without them the
// site shows the shared parts and the assistant hands questions to a
// person. Nothing here needs a sign-in, so every form is rate limited by
// IP, bodies and uploads are capped, and answers never depend on whether a
// phone number is known.

import { Hono } from "hono";
import { normalisePhone } from "../shared/schema.ts";
import { phone as phoneText } from "../shared/format.ts";
import { LEAD_KINDS, SITE_LIMITS, type LeadCard, type LeadKind, type LeadRequest, type MeLinkResponse, type SiteAnswer, type SiteResponse } from "../shared/site.ts";
import { isDemo, nowOf, product, tzOf, type AppEnv } from "./context.ts";
import { bad, body, HttpError } from "./http.ts";
import { clientIp, rateLimit } from "./guards.ts";
import { brandOf, businessOf } from "./settings.ts";
import { face } from "./public.ts";
import { fileResponse } from "./files.ts";
import { conversationFor, queueItem, say, sendNow } from "./messaging.ts";
import { askOwn, askSite, cleanContext } from "./ask.ts";
import { mePage, meLink, peopleByPhone, personFromToken } from "./customer.ts";
import { uid } from "./http.ts";
import { serverOf } from "./products.ts";
import { contactOf, liveSite, photoUrl } from "./site.ts";

const linksOn = (env: { LINK_SECRET?: string }) => !!env.LINK_SECRET && env.LINK_SECRET.length >= 16;

/** Text from a form, without control characters. */
export const clean = (v: unknown, max: number) =>
  (typeof v === "string" ? v : "")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max);

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

/** What kind of picture the bytes are, whatever the upload claimed. */
export function sniffImage(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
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
  const web = serverOf(env).web;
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
    suggestions: web.suggestions?.(env, business) ?? [],
  };
  // The product's own live data, under its id (free times, due dates, booked dates...).
  const block = web.live ? await web.live(env, site, business) : undefined;
  if (block !== undefined) (out as unknown as Record<string, unknown>)[p] = block;
  const res = c.json(out);
  res.headers.set("cache-control", "public, max-age=30");
  if (cache) c.executionCtx.waitUntil(cache.put(key, res.clone()));
  return res;
});

/** The site's own photos: only the ones its content lists. */
website.get("/photos/:id", async (c) => {
  const site = await liveSite(c.env);
  const id = c.req.param("id");
  if (!site.photos.includes(id) && !(site.portfolio ?? []).some((x) => x.photo === id)) throw new HttpError(404, "Not found.");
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

/** A person to call back, for the product's lead kinds (become a client, a notice, reminders, a call back). */
website.post("/lead", async (c) => {
  const p = product(c.env).id;
  const kinds = LEAD_KINDS[p] ?? [];
  const texts = serverOf(c.env).web.leads ?? {};
  if (!kinds.length) throw new HttpError(404, "Not found.");
  await liveSite(c.env);
  await rateLimit(c.env, clientIp(c.req.raw), "site-lead", 5);
  const b = await body<Partial<LeadRequest>>(c.req.raw, 8000);
  const kind = (kinds as string[]).includes(String(b.kind)) && texts[String(b.kind)] ? (b.kind as LeadKind) : null;
  if (!kind) throw bad("Choose what you'd like help with.", "kind");
  const t = texts[kind]!;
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
      // The business's name under each product's placeholder: {clinic}, {firm}, {company}, {studio}.
      const vars = { name: person.first, clinic: brand.name, firm: brand.name, company: brand.name, [product(env).business.noun]: brand.name, client: person.name, link };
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
