// Email alerts: every new "Talk to us" message is emailed to the owner's own
// inbox, so nothing waits unseen in the database.
//
// - Sent with the send_email binding (NOTIFY) to NOTIFY_TO, an inbox verified
//   as a destination address in Cloudflare Email Routing. Sending to a
//   verified address is free on every plan and needs no sending setup beyond
//   Email Routing on the domain.
// - Plain text only, so nothing a visitor typed can render as HTML. The
//   subject is flattened to one line. Reply-To is the visitor, so answering
//   is just pressing reply.
// - It never holds up or breaks the form. The message is saved first and the
//   email goes after the response. Anything not emailed yet (email wasn't set
//   up, or a send failed) is retried by the hourly run for 14 days.

import type { Owner, Xray } from "../src/lib/xray.ts";
import type { GuardEnv } from "./lib/guards.ts";

export interface NotifyEnv extends GuardEnv {
  NOTIFY?: SendEmail;
  /** Where alerts go: your own inbox, verified in Email Routing. A secret, so it stays out of the repository. */
  NOTIFY_TO?: string;
  /** Who they come from: any address on the domain with Email Routing (wrangler.jsonc). */
  NOTIFY_FROM?: string;
}

/** A row of the applications table, as the alert needs it. */
export interface StoredApplication {
  id: string;
  created_at: string;
  name: string;
  email: string;
  phone: string;
  business: string;
  city: string;
  team_size: string;
  task: string;
  mode: string;
  message: string;
  xray_json: string | null;
}

export const RETRY_DAYS = 14;
/** The hourly run leaves messages this new to the send that follows the form. */
export const RETRY_AFTER_MS = 10 * 60_000;
export const RETRY_BATCH = 20;

const MODES: Record<string, string> = { "in-person": "In person (Bengaluru)", remote: "Remote", either: "Either" };
const OWNERS: Record<Owner, string> = { software: "Software", ai: "AI", person: "A person" };

export const alertsReady = (env: NotifyEnv): boolean => Boolean(env.NOTIFY && env.NOTIFY_TO && env.NOTIFY_FROM);

// Line breaks, other control characters, and the Unicode characters that
// break lines or reverse text, so a subject can't be split or disguised.
const UNSAFE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g;

/** One line of plain text, at most `max` characters. */
export function oneLine(s: string, max = 120): string {
  const flat = s.replace(UNSAFE, " ").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/** A wa.me link for a number with a country code, or a 10-digit Indian mobile. */
export function whatsappLink(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (phone.trim().startsWith("+") && digits.length >= 8 && digits.length <= 15) return `https://wa.me/${digits}`;
  if (/^[6-9]\d{9}$/.test(digits)) return `https://wa.me/91${digits}`;
  return null;
}

/** "Sun 8 Nov 2026, 5:30 pm IST", built from parts so the punctuation doesn't depend on the runtime's locale data. */
function sentAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const format = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const p = Object.fromEntries(format.formatToParts(date).map((part) => [part.type, part.value]));
  return `${p.weekday} ${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${String(p.dayPeriod).toLowerCase()} IST`;
}

function readXray(json: string | null): Xray | null {
  if (!json) return null;
  try {
    const x = (JSON.parse(json) as { xray?: Xray }).xray;
    return x && typeof x.workflow === "string" && Array.isArray(x.steps) ? x : null;
  } catch {
    return null;
  }
}

/**
 * The alert for one message. With `replyTo` false (the mail service refused
 * the visitor's address as a Reply-To), the email says to write to them
 * instead of pressing reply.
 */
export function alertFor(row: StoredApplication, replyTo = true): { subject: string; text: string } {
  const name = oneLine(row.name, 80);
  const business = oneLine(row.business, 100);
  const wa = whatsappLink(row.phone);
  const facts: [string, string][] = [
    ["Name", name],
    ["Email", row.email],
    ["Business", business],
    ["Phone or WhatsApp", oneLine(row.phone, 40)],
    ["WhatsApp them", wa ?? ""],
    ["City", oneLine(row.city, 60)],
    ["Team size", oneLine(row.team_size, 20)],
    ["Would like to work", MODES[row.mode] ?? oneLine(row.mode, 20)],
    ["Sent", sentAt(row.created_at)],
  ];

  const parts = [
    `${name} from ${business} sent a message through the website.`,
    replyTo
      ? `Reply to this email to answer them at ${row.email}.`
      : `Write to them at ${row.email}. Replying to this email won't reach them.`,
    facts
      .filter(([, value]) => value)
      .map(([label, value]) => `${label}: ${value}`)
      .join("\n"),
    `The task that eats the most time\n${row.task.trim()}`,
  ];
  if (row.message.trim()) parts.push(`Anything else\n${row.message.trim()}`);
  const xray = readXray(row.xray_json);
  if (xray) {
    const steps = xray.steps.map((s, i) => `${i + 1}. ${oneLine(s.name, 80)} (${OWNERS[s.owner] ?? s.owner})`);
    parts.push(`Their X-ray: ${oneLine(xray.workflow, 80)}\n${steps.join("\n")}`);
  }
  parts.push(`Saved on the site as message ${row.id}. It's deleted automatically after 12 months.`);

  return { subject: oneLine(`New message from ${name}, ${business}`, 150), text: `${parts.join("\n\n")}\n` };
}

const codeOf = (err: unknown) => (err && typeof err === "object" && "code" in err ? String((err as { code: unknown }).code) : "");

/**
 * Emails one message and records when. Returns false, without throwing, when
 * email isn't set up or the send fails; the hourly run tries again.
 */
export async function sendAlert(env: NotifyEnv, row: StoredApplication, now = Date.now()): Promise<boolean> {
  if (!alertsReady(env)) {
    console.warn("alert not sent: email isn't set up (NOTIFY, NOTIFY_TO, NOTIFY_FROM)");
    return false;
  }
  const base = { to: env.NOTIFY_TO!, from: { name: "Actuate Ops website", email: env.NOTIFY_FROM! } };
  try {
    try {
      await env.NOTIFY!.send({ ...base, ...alertFor(row), replyTo: row.email });
    } catch (err) {
      // An address the mail service won't take as a Reply-To mustn't stop the alert.
      if (codeOf(err) !== "E_VALIDATION_ERROR") throw err;
      await env.NOTIFY!.send({ ...base, ...alertFor(row, false) });
    }
  } catch (err) {
    console.error("alert email failed", codeOf(err), err instanceof Error ? err.message : String(err));
    return false;
  }
  await env.DB.prepare("UPDATE applications SET notified_at = ? WHERE id = ?").bind(new Date(now).toISOString(), row.id).run();
  return true;
}

/** Hourly: emails recent messages whose alert hasn't gone out yet, oldest first. */
export async function retryAlerts(env: NotifyEnv, now = Date.now()): Promise<number> {
  if (!alertsReady(env)) return 0;
  const { results } = await env.DB.prepare(
    `SELECT id, created_at, name, email, phone, business, city, team_size, task, mode, message, xray_json
       FROM applications
      WHERE notified_at IS NULL AND created_at > ? AND created_at < ?
      ORDER BY created_at
      LIMIT ?`,
  )
    .bind(new Date(now - RETRY_DAYS * 86_400_000).toISOString(), new Date(now - RETRY_AFTER_MS).toISOString(), RETRY_BATCH)
    .all<StoredApplication>();
  let sent = 0;
  for (const row of results) if (await sendAlert(env, row, now)) sent++;
  return sent;
}
