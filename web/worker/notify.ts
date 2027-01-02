// Email alerts: every new "Talk to us" message is emailed to the owner's own
// inbox, so nothing waits unseen in the database.
//
// - Sent through Resend's web API (RESEND_API_KEY, a secret) from NOTIFY_FROM,
//   an address on actuateops.com, to NOTIFY_TO (one address or several). The domain's mail itself is at
//   Hostinger, so Cloudflare Email Routing isn't used. Each message has an
//   idempotency key, so a retry can't deliver the same alert twice.
// - Plain text only, so nothing a visitor typed can render as HTML. The
//   subject is flattened to one line. Reply-To is the visitor, so answering
//   is just pressing reply.
// - It never holds up or breaks the form. The message is saved first and the
//   email goes after the response. Anything not emailed yet (email wasn't set
//   up, or a send failed) is retried by the hourly run for 14 days.

import type { Owner, Xray } from "../src/lib/xray.ts";
import type { GuardEnv } from "./lib/guards.ts";

export interface NotifyEnv extends GuardEnv {
  /** Resend API key with sending access. A secret. */
  RESEND_API_KEY?: string;
  /**
   * Where alerts go: one address, or several separated by commas (the company
   * inbox plus a backup, so an alert one mail server blocks still arrives).
   * A secret, so it stays out of the repository.
   */
  NOTIFY_TO?: string;
  /** Who they come from: an address on the domain verified in Resend (wrangler.jsonc). */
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

/** The addresses in NOTIFY_TO ("a@x.com, b@y.com"), without blanks or repeats. */
export const recipients = (env: NotifyEnv): string[] => [
  ...new Set((env.NOTIFY_TO ?? "").split(/[,;\s]+/).map((a) => a.trim()).filter(Boolean)),
];
export const alertsReady = (env: NotifyEnv): boolean => Boolean(env.RESEND_API_KEY && recipients(env).length && env.NOTIFY_FROM);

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

const SENDER_NAME = "Actuate Ops website";

/** Posts one alert to Resend. Throws an Error carrying the HTTP status when it isn't accepted. */
async function deliver(env: NotifyEnv, row: StoredApplication, replyTo: boolean): Promise<void> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      "content-type": "application/json",
      "user-agent": "actuateops-web",
      // The same message always gets the same key, with or without Reply-To.
      "idempotency-key": `alert-${row.id}-${replyTo ? "r" : "n"}`,
    },
    body: JSON.stringify({
      from: `${SENDER_NAME} <${env.NOTIFY_FROM}>`,
      to: recipients(env),
      ...alertFor(row, replyTo),
      ...(replyTo ? { reply_to: row.email } : {}),
    }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw Object.assign(new Error(`Resend ${res.status}: ${detail.slice(0, 200)}`), { status: res.status });
  }
}

const statusOf = (err: unknown) => (err && typeof err === "object" && "status" in err ? Number((err as { status: unknown }).status) : 0);

/**
 * Emails one message and records when. Returns false, without throwing, when
 * email isn't set up or the send fails; the hourly run tries again.
 */
export async function sendAlert(env: NotifyEnv, row: StoredApplication, now = Date.now()): Promise<boolean> {
  if (!alertsReady(env)) {
    console.warn("alert not sent: email isn't set up (RESEND_API_KEY, NOTIFY_TO, NOTIFY_FROM)");
    return false;
  }
  try {
    try {
      await deliver(env, row, true);
    } catch (err) {
      // An address Resend won't take as a Reply-To mustn't stop the alert.
      if (statusOf(err) !== 422) throw err;
      await deliver(env, row, false);
    }
  } catch (err) {
    console.error("alert email failed", statusOf(err) || "", err instanceof Error ? err.message : String(err));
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
