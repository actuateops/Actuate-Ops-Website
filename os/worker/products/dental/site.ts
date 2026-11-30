// Dental OS's own website routes (under /api/public/site/, answering only
// on Dental OS installs): an estimate from the price list, and a photo for
// a dentist to look at.

import { Hono } from "hono";
import { normalisePhone } from "../../../shared/schema.ts";
import { phone as phoneText } from "../../../shared/format.ts";
import { PHOTO_TYPES, SITE_LIMITS, type EstimateRequest, type PhotoCard, type SiteAnswer } from "../../../shared/site.ts";
import type { AppEnv } from "../../context.ts";
import { bad, body, formBody, HttpError } from "../../http.ts";
import { clientIp, rateLimit } from "../../guards.ts";
import { saveFile } from "../../files.ts";
import { queueItem } from "../../messaging.ts";
import { patientByPhone, resources } from "../../clinic.ts";
import { andList, estimateCard, liveSite, lowerFirst } from "../../site.ts";
import { clean, sniffImage } from "../../website.ts";

export const dentalSite = new Hono<AppEnv>();

/** Dental OS: an estimate from the price list. */
dentalSite.post("/estimate", async (c) => {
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
dentalSite.post("/photo", async (c) => {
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
  const saved = await saveFile(c.env, { name: `photo-from-dentalSite.${type.split("/")[1]}`, type, bytes, entity: "misc" });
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
