// Campaigns and loyalty's demo data, made after the studio's own and the
// other modules': about 60% of customers with a mobile number said yes to
// offers; loyalty points began six months ago, so every bill paid in full
// since then has its points at the default settings (balances are the sum
// of the rows); one adjustment by hand and one redemption on a small new
// bill today; three past campaigns, each sent to its real audience, with
// the messages in the inbox and a few replies (one a STOP, which switches
// that customer's offers off); a draft and one scheduled for next week.
// Only adds records. Deterministic: the same every reset, shifted to today.
import { addDays, addMonths } from "../../../../../shared/dates.ts";
import { createRec, getRec, listAll, setSetting } from "../../../../db.ts";
import { todayOf } from "../../../../context.ts";
import type { Env } from "../../../../env.ts";
import { uid } from "../../../../http.ts";
import { recordPayment, type Inv } from "../../../../billing.ts";
import { rng, stamp } from "../../../../seed/kit.ts";
import { brandOf } from "../../../../settings.ts";
import { currentRates, type Cust } from "../../core.ts";
import { makeBill } from "../../money.ts";
import { audienceOf, stopOffers, stoppedPhones } from "./audience.ts";
import { linkCtx, messageFor, type Campaign } from "./campaigns.ts";
import { addPoints, balanceOf, pointsCheck, syncBillPoints, usePoints } from "./points.ts";
import { DEFAULT_LOYALTY, LOYALTY_KEY, loyaltyOf } from "./settings.ts";

const OWNER = "u_demo_owner";
const ACCOUNTS = "u_demo_accounts";
/** Chats the studio's own demo runs through the pipeline: left alone. */
const LEAVE = new Set(["+919000070005"]);

interface PastCampaign {
  days: number;
  name: string;
  segment: string;
  link: Campaign["link"];
  text: string;
  replies: string[];
}

const PAST: PastCampaign[] = [
  {
    days: 74,
    name: "New polki and temple pieces",
    segment: "all_ok",
    link: "shop",
    text: "our new polki and temple pieces are in the studio and on our website, priced at each day's gold rate. Come and see them in Banjara Hills, or look through them online.",
    replies: ["Is the polki choker with emerald drops still available?", "Please send the price of the temple jhumkas.", "STOP", "Can I come on Sunday evening?"],
  },
  {
    days: 39,
    name: "Bridal consultations",
    segment: "bridal",
    link: "consult",
    text: "thank you for asking us about your bridal jewellery. Our designer can show you polki, temple and kundan sets, and sketch one around your outfit. Book a consultation in the studio or on a video call.",
    replies: ["Booked for Saturday, thank you.", "Can we do a video call? My mother is in Vijayawada."],
  },
  {
    days: 17,
    name: "Your savings plan",
    segment: "plan_holders",
    link: "consult",
    text: "a reminder that your savings plan can go towards any piece in the studio, at the day's rate, when it matures. Our designer is happy to help you choose.",
    replies: ["How much is in my plan now?"],
  },
];

async function setTimes(env: Env, id: string, created: string, updated = created) {
  await env.DB.prepare("UPDATE records SET created_at = ?, updated_at = ? WHERE id = ?").bind(created, updated, id).run();
}

/** A conversation for a number (made if new), its last message moved on only when this one is later. */
async function chatAt(env: Env, phone: string, name: string, customerId: string, at: string, last: string, direction: "in" | "out", body: string, meta: Record<string, unknown> | null) {
  let conv = await env.DB.prepare("SELECT id, last_at FROM conversations WHERE phone = ?").bind(phone).first<{ id: string; last_at: string }>();
  if (!conv) {
    const id = uid("c_");
    await env.DB.prepare("INSERT INTO conversations (id, phone, name, entity, entity_id, last_at, last_text, unread) VALUES (?, ?, ?, 'customer', ?, ?, ?, 0)").bind(id, phone, name, customerId, at, last.slice(0, 140)).run();
    conv = { id, last_at: at };
  } else if (conv.last_at < at) await env.DB.prepare("UPDATE conversations SET last_at = ?, last_text = ? WHERE id = ?").bind(at, last.slice(0, 140), conv.id).run();
  await env.DB.prepare("INSERT INTO messages (id, conversation_id, direction, kind, body, file_id, status, wa_id, meta, created_at, created_by) VALUES (?, ?, ?, 'text', ?, NULL, ?, NULL, ?, ?, ?)")
    .bind(uid("m_"), conv.id, direction, body, direction === "in" ? "received" : "sent", meta ? JSON.stringify(meta) : null, at, direction === "out" ? OWNER : null)
    .run();
}

export async function seedMarketing(env: Env): Promise<void> {
  const today = todayOf(env);
  const d = (n: number) => addDays(today, n);
  const r = rng(5507);
  // Loyalty points began six months ago, at the default settings.
  await setSetting(env.DB, LOYALTY_KEY, { ...DEFAULT_LOYALTY, started: addMonths(today, -6) });
  // About 60% of customers with a mobile number said yes to offers (Sneha always, as the demo's customer).
  const customers = await listAll<Cust>(env.DB, "customer", { sort: "title" });
  for (const c of customers) {
    if (!c.data.phone) continue;
    const yes = c.data.name === "Sneha Reddy" || r.chance(0.6);
    await env.DB.prepare("UPDATE records SET data = json_set(data, '$.offers_ok', json(?), '$.points', 0) WHERE id = ?").bind(yes ? "true" : "false", c.id).run();
  }
  // Points on every bill paid in full since the programme began.
  const paid = await listAll<Inv>(env.DB, "invoice", { status: ["paid"], from: addMonths(today, -7), sort: "day" });
  for (const inv of paid) await syncBillPoints(env, inv.id, null);
  // One adjustment by hand.
  const sneha = customers.find((c) => c.data.name === "Sneha Reddy");
  if (sneha) {
    const row = await addPoints(env, { customer_id: sneha.id, customer_name: sneha.data.name, date: d(-12), kind: "adjust", points: 250, invoice_id: "", note: "Goodwill: her bridal set's fitting needed an extra visit to the studio" }, ACCOUNTS);
    await setTimes(env, row.id, stamp(d(-12), "16:20"));
  }
  // One redemption: the customer with the most points buys a small coin today and uses some of them.
  const s = await loyaltyOf(env);
  const cur = await currentRates(env);
  const top = await env.DB.prepare("SELECT id FROM records WHERE entity = 'customer' AND deleted_at IS NULL AND json_extract(data, '$.phone') != '' AND CAST(json_extract(data, '$.points') AS INTEGER) > 0 ORDER BY CAST(json_extract(data, '$.points') AS INTEGER) DESC, title LIMIT 1").first<{ id: string }>();
  if (top && cur.today) {
    const { invoice } = await makeBill(env, { customer_id: top.id, lines: [{ desc: "Lakshmi coin, 22K, 4 g", category: "pendant", purity: "k22", net: 4000, hallmark_pieces: 1 }], notes: "Paid partly with loyalty points." }, OWNER);
    const fresh = await getRec<Inv>(env.DB, invoice.id, "invoice");
    if (fresh) {
      const check = await pointsCheck(env, fresh, s);
      const use = Math.min(check.usable, Math.floor((await balanceOf(env, top.id)) / 2));
      if (use > 0) {
        await usePoints(env, invoice.id, use, OWNER);
        const after = (await getRec<Inv>(env.DB, invoice.id, "invoice"))!;
        const due = (after.amount ?? 0) - (after.data.paid ?? 0);
        if (due > 0) await recordPayment(env, invoice.id, { amount: due, mode: "upi", reference: r.digits(12) }, OWNER);
      }
    }
  }
  // Three past campaigns, each to its real audience, with the messages and a few replies in the inbox.
  const brand = await brandOf(env);
  const x = await linkCtx(env);
  const stops: string[] = [];
  for (const p of PAST) {
    const aud = await audienceOf(env, p.segment);
    if (!aud.count) continue;
    const day = d(-p.days);
    const sentAt = stamp(day, "10:00");
    const people = aud.people.filter((c) => !LEAVE.has(c.data.phone));
    for (const c of people) {
      const m = await messageFor(env, p, c, x, brand.name);
      await chatAt(env, c.data.phone, c.data.name, c.id, sentAt, `You: ${m.text}`, "out", m.text, { workflow: "campaigns", scheduled: true, approved_by: OWNER, simulated: true });
    }
    // Replies from a few of them, within two days.
    const order = [...people];
    for (let i = order.length - 1; i > 0; i--) {
      const j = r.int(0, i);
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    const repliers = order.slice(0, p.replies.length);
    for (const [i, c] of repliers.entries()) {
      const text = p.replies[i]!;
      const at = new Date(Date.parse(sentAt) + (2 + r.int(0, 40)) * 3_600_000).toISOString();
      await chatAt(env, c.data.phone, c.data.name, c.id, at, text, "in", text, null);
      if (text === "STOP") stops.push(c.data.phone);
    }
    const rec = await createRec<Campaign>(env.DB, "campaign", { name: p.name, segment: p.segment, template: p.link === "none" ? "campaign" : "campaign_link", text: p.text, link: p.link, send_on: day, audience: people.length, sent: people.length, replies: repliers.length, sent_by: OWNER, status: "sent" }, { user: OWNER, quiet: true });
    await env.DB.prepare("UPDATE records SET data = json_set(data, '$.recipients', json(?), '$.sent_at', ?, '$.mode', 'assisted') WHERE id = ?").bind(JSON.stringify(people.map((c) => c.data.phone)), sentAt, rec.id).run();
    // The latest one's reply count was refreshed today, so it's the one at the top of the list.
    await setTimes(env, rec.id, stamp(addDays(day, -2), "18:00"), p.days === 17 ? new Date().toISOString() : stamp(addDays(day, 7), "10:00"));
  }
  // The STOP reply switches that customer's offers off, as the hourly job does.
  if (stops.length) await stopOffers(env, await stoppedPhones(env));
  // A draft, and one scheduled for next week.
  const draft = await createRec(env.DB, "campaign", { name: "Diamond studs for everyday", segment: "points", template: "campaign_link", text: "you have loyalty points with us, and they can pay for part of your next piece. Our new everyday diamond studs are in the studio and on our website.", link: "shop", send_on: "", status: "draft" }, { user: OWNER, quiet: true });
  await setTimes(env, draft.id, stamp(d(-3), "12:10"), stamp(d(-2), "17:40"));
  const sched = await createRec(env.DB, "campaign", { name: "Gold coins and small gifts", segment: "all_ok", template: "campaign_link", text: "gold coins, small pendants and silver gifts are in the studio this month, each priced at the day's rate and hallmarked. Visit us in Banjara Hills or look online.", link: "shop", send_on: d(7), sent_by: OWNER, status: "scheduled" }, { user: OWNER, quiet: true });
  await setTimes(env, sched.id, stamp(d(-1), "11:30"));
}

