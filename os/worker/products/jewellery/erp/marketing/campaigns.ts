// Campaigns: a draft (name, who gets it, the words, a link), scheduled for a
// day or sent now by a person. Sending renders the approved template for
// each customer in the audience (their first name, the owner's words, the
// link, the studio's name and the opt-out line) and hands them to the
// shared pipeline as one batch under the "campaigns" workflow: sent at once
// "Within limits", one batch to approve in Needs a person when "Assisted",
// and refused in "Shadow", so nothing goes without a person.
//
// The numbers it went to are kept on the campaign (`recipients`, with
// `sent_at` and the workflow's `mode`), so replies are counted from the
// inbox: messages from those numbers within 7 days of sending.
import type { Rec } from "../../../../../shared/schema.ts";
import { CAMPAIGN_STATUSES } from "../../../../../shared/products/jewellery/erp.ts";
import { optionLabel } from "../../../../../shared/schema.ts";
import { addDays } from "../../../../../shared/dates.ts";
import { plural } from "../../../../../shared/format.ts";
import type { AiMode } from "../../../../../shared/api.ts";
import { createRec, getRec, listAll, mustGet, updateRec } from "../../../../db.ts";
import { nowOf, todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { bad, HttpError, nowIso } from "../../../../http.ts";
import { modeFor, queueItem, say } from "../../../../messaging.ts";
import { sendBatch, type Outgoing } from "../../../../queue.ts";
import { brandOf, firstName, modulesOf, originOf } from "../../../../settings.ts";
import { siteOf } from "../../../../site.ts";
import { meLink } from "../../../../customer.ts";
import { audienceOf, SEGMENT_IDS, segmentLabel, type Audience, type Customer } from "./audience.ts";

export interface Campaign {
  name: string;
  segment: string;
  template: string;
  text: string;
  link: "none" | "shop" | "consult" | "me";
  send_on: string;
  audience: number | null;
  sent: number | null;
  replies: number | null;
  sent_by: string;
  status: "draft" | "scheduled" | "sent" | "cancelled";
  /** Kept beside the record's fields: the numbers it went to, when, and in which workflow mode. */
  recipients?: string[];
  sent_at?: string;
  mode?: AiMode;
}

export const LINKS = ["none", "shop", "consult", "me"] as const;
export const LINK_WORDS: Record<string, string> = { none: "No link", shop: "The online shop", consult: "Book a consultation", me: "Their own page" };
/** Template values can't hold line breaks, and a template's body is 1,024 characters at most. */
export const MAX_TEXT = 700;
export const REPLY_DAYS = 7;
/** The hour scheduled campaigns go, in the studio's time. */
export const SEND_HOUR = 10;

const linksOn = (env: Env) => !!env.LINK_SECRET && env.LINK_SECRET.length >= 16;

/** The words as they go into the template: one paragraph. */
export const oneParagraph = (t: string) => t.replace(/\s+/g, " ").trim();

async function moduleOn(env: Env, id: string) {
  const on = await modulesOf(env);
  return !on || on.includes(id);
}

/** Checks a draft's fields; anything not sent keeps `cur`'s. */
export async function cleanDraft(env: Env, b: Record<string, unknown>, cur?: Campaign): Promise<Pick<Campaign, "name" | "segment" | "text" | "link">> {
  const name = String(b.name ?? cur?.name ?? "").trim();
  if (!name) throw bad("Give the campaign a name your team will know it by.", "name");
  if (name.length > 120) throw bad("Keep the name to 120 characters.", "name");
  const segment = String(b.segment ?? cur?.segment ?? "");
  if (!SEGMENT_IDS.includes(segment)) throw bad("Choose who gets it.", "segment");
  const text = oneParagraph(String(b.text ?? cur?.text ?? ""));
  if (text.length < 10) throw bad("Write what the message says: a sentence or two.", "text");
  if (text.length > MAX_TEXT) throw bad(`Keep the message to ${MAX_TEXT} characters; it's ${text.length}.`, "text");
  const link = String(b.link ?? cur?.link ?? "shop") as Campaign["link"];
  if (!LINKS.includes(link)) throw bad("Choose the link to open, or no link.", "link");
  if (link === "shop" && !(await moduleOn(env, "shop"))) throw bad("The online shop is switched off, so there's no shop to link to. Choose another link.", "link");
  if (link === "me" && !linksOn(env)) throw bad("Customers' own page links are switched off on this install (LINK_SECRET isn't set). Choose another link.", "link");
  return { name, segment, text, link };
}

/** The website's address: its own domain, else /site on the app's. */
async function siteBase(env: Env): Promise<string> {
  const site = await siteOf(env);
  return site.host ? `https://${site.host}` : `${await originOf(env)}/site`;
}

export interface LinkCtx {
  base: string;
  origin: string;
}
export const linkCtx = async (env: Env): Promise<LinkCtx> => ({ base: await siteBase(env), origin: await originOf(env) });

/** The link a customer's message carries ("" for none). `preview` shows their page link without making one. */
async function linkFor(env: Env, kind: Campaign["link"], c: Customer | null, x: LinkCtx, preview = false): Promise<string> {
  if (kind === "shop") return `${x.base}/shop`;
  if (kind === "consult") return `${x.base}/design`;
  if (kind === "me") {
    if (preview || !c) return `${x.origin}/p/me/…`;
    return (await meLink(env, { entity: "customer", id: c.id, name: c.data.name, first: firstName(c.data.name), phone: c.data.phone, language: c.data.language || "en", key: "" })).link;
  }
  return "";
}

/** One customer's message, exactly as it goes out, with the template it goes as. */
export async function messageFor(env: Env, c: Pick<Campaign, "text" | "link">, person: Customer | null, x: LinkCtx, studio: string, preview = false): Promise<{ text: string; template: Outgoing["template"] }> {
  const link = await linkFor(env, c.link, person, x, preview);
  const key = link ? "campaign_link" : "campaign";
  const vars: Record<string, string> = { name: firstName(person?.data.name), message: oneParagraph(c.text), studio, ...(link ? { link } : {}) };
  return { text: await say(env, "jewellery", key, "en", vars), template: { key, lang: "en", vars } };
}

export interface Preview {
  text: string;
  /** Whose message the preview shows. */
  to: string | null;
  template: string;
  count: number;
  sample: string[];
  left_out: number;
}

export async function previewOf(env: Env, c: Pick<Campaign, "text" | "link" | "segment">, aud?: Audience): Promise<Preview> {
  const a = aud ?? (await audienceOf(env, c.segment));
  const brand = await brandOf(env);
  const first = a.people[0] ?? null;
  const m = await messageFor(env, c, first, await linkCtx(env), brand.name, true);
  return { text: m.text, to: first?.data.name ?? null, template: `os_${m.template.key}`, count: a.count, sample: a.sample, left_out: a.left_out };
}

export async function createDraft(env: Env, b: Record<string, unknown>, by: string | null): Promise<Rec<Campaign>> {
  const d = await cleanDraft(env, b);
  return createRec<Campaign>(env.DB, "campaign", { ...d, template: "campaign", status: "draft", send_on: "" }, { user: by, today: todayOf(env) });
}

function editable(c: Rec<Campaign>) {
  if (c.data.status === "sent") throw new HttpError(409, "This campaign has been sent, so it can't change. Make a new one from it.");
  if (c.data.status === "cancelled") throw new HttpError(409, "This campaign is cancelled.");
}

export async function editDraft(env: Env, id: string, b: Record<string, unknown>, by: string | null): Promise<Rec<Campaign>> {
  const c = await mustGet<Campaign>(env.DB, id, "campaign");
  editable(c);
  const d = await cleanDraft(env, b, c.data);
  return updateRec<Campaign>(env.DB, "campaign", id, d, { user: by });
}

/** The day must be later today (before 10 am) or after. */
function checkDay(env: Env, day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw bad("Choose the day to send it.", "send_on");
  const now = nowOf(env);
  if (day < now.date) throw bad("Choose today or a later day.", "send_on");
  if (day === now.date && now.hour >= SEND_HOUR) throw bad("Scheduled campaigns go at 10 am, and that's passed today. Send it now, or choose tomorrow or later.", "send_on");
  if (day > addDays(now.date, 366)) throw bad("Choose a day within the next year.", "send_on");
}

export async function scheduleCampaign(env: Env, id: string, day: string, by: string | null): Promise<Rec<Campaign>> {
  const c = await mustGet<Campaign>(env.DB, id, "campaign");
  editable(c);
  checkDay(env, day);
  await cleanDraft(env, {}, c.data);
  if ((await modeFor(env, "campaigns")) === "shadow") throw new HttpError(409, "Campaigns are set to Shadow in Settings, AI and WhatsApp, so nothing would go. Change it to Assisted or Within limits first.");
  return updateRec<Campaign>(env.DB, "campaign", id, { send_on: day, status: "scheduled", sent_by: by ?? "" }, { user: by });
}

/** Back to a draft (a scheduled one), or cancelled. */
export async function cancelCampaign(env: Env, id: string, by: string | null, toDraft = false): Promise<Rec<Campaign>> {
  const c = await mustGet<Campaign>(env.DB, id, "campaign");
  editable(c);
  if (toDraft) {
    if (c.data.status !== "scheduled") throw new HttpError(409, "Only a scheduled campaign can go back to a draft.");
    return updateRec<Campaign>(env.DB, "campaign", id, { status: "draft", send_on: "", sent_by: "" }, { user: by });
  }
  return updateRec<Campaign>(env.DB, "campaign", id, { status: "cancelled" }, { user: by });
}

/** Keeps the numbers it went to beside the record's own fields. */
async function keepSent(env: Env, id: string, phones: string[], mode: AiMode, at: string) {
  await env.DB.prepare("UPDATE records SET data = json_set(data, '$.recipients', json(?), '$.sent_at', ?, '$.mode', ?) WHERE id = ? AND entity = 'campaign'").bind(JSON.stringify(phones), at, mode, id).run();
}

export interface SendResult {
  campaign: Rec<Campaign>;
  sent: number;
  mode: AiMode;
  /** What happened, in a sentence for the toast. */
  said: string;
}

/** Sends a draft or scheduled campaign to everyone in its audience now. `expect` is the count the person confirmed. */
export async function sendCampaign(env: Env, id: string, by: string | null, expect?: number): Promise<SendResult> {
  const c = await mustGet<Campaign>(env.DB, id, "campaign");
  editable(c);
  const d = await cleanDraft(env, {}, c.data);
  const mode = await modeFor(env, "campaigns");
  if (mode === "shadow") throw new HttpError(409, "Campaigns are set to Shadow in Settings, AI and WhatsApp, so nothing would go. Change it to Assisted or Within limits first.");
  const aud = await audienceOf(env, d.segment);
  if (!aud.count) throw new HttpError(409, `Nobody in "${segmentLabel(d.segment)}" has said yes to offers and has a mobile number, so there's no one to send it to.`);
  if (expect !== undefined && expect !== aud.count) throw new HttpError(409, `The audience changed: it's now ${plural(aud.count, "customer")}, not ${expect}. Check it and send again.`);
  const brand = await brandOf(env);
  const x = await linkCtx(env);
  const items: Outgoing[] = [];
  for (const p of aud.people) {
    const m = await messageFor(env, d, p, x, brand.name);
    items.push({ phone: p.data.phone, name: p.data.name, link: { entity: "customer", id: p.id }, text: m.text, template: m.template });
  }
  const at = nowIso();
  const n = await sendBatch(env, "campaigns", `Send the campaign "${d.name}" to ${plural(items.length, "customer")}`, items);
  const today = todayOf(env);
  await updateRec(env.DB, "campaign", id, { status: "sent", send_on: today, audience: aud.count, sent: n, replies: 0, sent_by: by || c.data.sent_by || "", template: items[0]!.template.key }, { user: by });
  await keepSent(env, id, items.map((i) => i.phone), mode, at);
  const said = mode === "auto" ? `Sent to ${plural(n, "customer")} on WhatsApp` : `${plural(n, "message")} made and waiting in Needs a person: approve the batch there to send them`;
  return { campaign: await mustGet<Campaign>(env.DB, id, "campaign"), sent: n, mode, said };
}

export interface Reply {
  conversation_id: string;
  name: string;
  phone: string;
  at: string;
  text: string;
}

/** Who replied within 7 days of a campaign, from the inbox; the count is kept on the campaign. */
export async function repliesTo(env: Env, c: Rec<Campaign>): Promise<Reply[]> {
  if (c.data.status !== "sent" || !c.data.sent_at || !c.data.recipients?.length) return [];
  const until = new Date(new Date(c.data.sent_at).getTime() + REPLY_DAYS * 86_400_000).toISOString();
  const r = await env.DB.prepare(
    `SELECT c.id AS conversation_id, c.name AS name, c.phone AS phone, MIN(m.created_at) AS at, (SELECT m2.body FROM messages m2 WHERE m2.conversation_id = c.id AND m2.direction = 'in' AND m2.created_at > ? AND m2.created_at <= ? ORDER BY m2.created_at LIMIT 1) AS text
     FROM messages m JOIN conversations c ON c.id = m.conversation_id
     WHERE m.direction = 'in' AND m.created_at > ? AND m.created_at <= ? AND c.phone IN (SELECT value FROM json_each(?))
     GROUP BY c.id ORDER BY at`,
  )
    .bind(c.data.sent_at, until, c.data.sent_at, until, JSON.stringify(c.data.recipients))
    .all<Reply>();
  const out = r.results.map((x) => ({ ...x, text: String(x.text ?? "").slice(0, 200) }));
  if (out.length !== (c.data.replies ?? 0)) await env.DB.prepare("UPDATE records SET data = json_set(data, '$.replies', ?) WHERE id = ? AND entity = 'campaign'").bind(out.length, c.id).run();
  return out;
}

/** Scheduled campaigns due today (or missed) go at 10 am; ones that can't go are flagged for a person. */
export async function sendScheduled(env: Env): Promise<number> {
  const today = todayOf(env);
  const due = await listAll<Campaign>(env.DB, "campaign", { status: ["scheduled"], to: today });
  let n = 0;
  for (const c of due) {
    try {
      n += (await sendCampaign(env, c.id, c.data.sent_by || null)).sent;
    } catch (err) {
      const why = err instanceof Error ? err.message : "It couldn't be sent.";
      await queueItem(env.DB, { kind: "campaign", title: `The campaign "${c.data.name}" didn't go`, detail: `${why} It's back to a draft: open it in Campaigns to send it now, schedule it again or cancel it.`, entity: "campaign", entity_id: c.id });
      await updateRec(env.DB, "campaign", c.id, { status: "draft" }, { quiet: true });
    }
  }
  return n;
}

/** Keeps reply counts current for campaigns sent in the last 8 days (the daily job). */
export async function countReplies(env: Env): Promise<number> {
  const sent = await listAll<Campaign>(env.DB, "campaign", { status: ["sent"], from: addDays(todayOf(env), -(REPLY_DAYS + 1)) });
  let n = 0;
  for (const c of sent) n += (await repliesTo(env, c)).length;
  return n;
}

export interface CampaignView {
  campaign: Rec<Campaign>;
  status_label: string;
  segment_label: string;
  link_label: string;
  preview: Preview | null;
  replies: Reply[];
  mode: AiMode;
  sent_by_name: string;
  shop_on: boolean;
  links_on: boolean;
}

export async function campaignView(env: Env, id: string): Promise<CampaignView> {
  const c = await mustGet<Campaign>(env.DB, id, "campaign");
  const open = c.data.status === "draft" || c.data.status === "scheduled";
  const [preview, replies, mode, user] = await Promise.all([
    c.data.status === "cancelled" ? null : previewOf(env, c.data),
    repliesTo(env, c),
    modeFor(env, "campaigns"),
    c.data.sent_by ? env.DB.prepare("SELECT name FROM users WHERE id = ?").bind(c.data.sent_by).first<{ name: string }>() : null,
  ]);
  const fresh = (await getRec<Campaign>(env.DB, id, "campaign")) ?? c;
  return {
    campaign: fresh,
    status_label: optionLabel(CAMPAIGN_STATUSES, c.data.status),
    segment_label: segmentLabel(c.data.segment),
    link_label: LINK_WORDS[c.data.link] ?? "",
    preview: open || c.data.status === "sent" ? preview : null,
    replies,
    mode: c.data.status === "sent" ? (c.data.mode ?? mode) : mode,
    sent_by_name: user?.name ?? "",
    shop_on: await moduleOn(env, "shop"),
    links_on: linksOn(env),
  };
}
