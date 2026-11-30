// CA OS's own website route (under /api/public/site/, answering only on CA
// OS installs): reading a bill, from its text or (with AI on) a photo.

import { Hono } from "hono";
import { SITE_LIMITS, type SiteAnswer } from "../../../shared/site.ts";
import type { AppEnv } from "../../context.ts";
import { bad, body, formBody, HttpError } from "../../http.ts";
import { clientIp, rateLimit } from "../../guards.ts";
import { toBase64 } from "../../files.ts";
import { aiLive, docTask, runTask } from "../../ai.ts";
import { billCard } from "../../ask.ts";
import { liveSite } from "../../site.ts";
import { clean, sniffImage } from "../../website.ts";

export const caSite = new Hono<AppEnv>();

/** CA OS: a photo of a bill, read when AI is on (it isn't kept). JSON with `text` works too. */
caSite.post("/bill", async (c) => {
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
