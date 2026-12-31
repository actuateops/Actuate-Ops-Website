// The client portal's way in (docs/studio/plan.md, section 9).
//
// - A contact's link is /p/studio/link/<token>, signed for that contact
//   and their current portal key, and it works for 14 days. Opening it
//   (POST /enter) swaps it for the os_portal cookie: signed the same way,
//   30 days, HttpOnly, SameSite=Lax, only sent to /api/public/studio, and
//   renewed when fewer than 15 days are left.
// - Nothing is stored per sign-in: a new portal key (Cancel access,
//   removing the contact, turning their portal off, the client leaving)
//   stops every link and cookie of that person at once.
// - portalSession(c) is the first line of every portal handler. It checks
//   the cookie against the contact's current key and gives the contact and
//   their client; everything a handler reads must be filtered by that
//   client. Signed out answers 401 { code: "signed_out" }.
// - View as client: the portal app sends X-Studio-Preview: <contactId>.
//   With a team session that can view clients, the same session is built,
//   read-only: every write answers 403 { code: "preview" }.
// - portalJson() answers with no-store, no-referrer and noindex; the
//   portal's router (index.ts) adds them to errors too.
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Me } from "../../../../shared/api.ts";
import { daysBetween } from "../../../../shared/dates.ts";
import type { Rec } from "../../../../shared/schema.ts";
import { audit, getRec, updateRec } from "../../../db.ts";
import { can, todayOf, type Ctx } from "../../../context.ts";
import type { Env } from "../../../env.ts";
import { HttpError, nowIso } from "../../../http.ts";
import { expiringToken, rateLimit, readExpiring } from "../../../guards.ts";
import { originOf } from "../../../settings.ts";
import type { Client, Contact } from "../core.ts";
/** How long a link works, in days. */
export const LINK_DAYS = 14;
/** How long a sign-in on one device lasts, in days, and when it's renewed. */
export const SESSION_DAYS = 30;
export const RENEW_UNDER = 15;
export const PORTAL_COOKIE = "os_portal";
/** The cookie goes only to the portal's API (and Studio's other public routes), never to the back office's. */
export const PORTAL_PATH = "/api/public/studio";
export const PREVIEW_HEADER = "x-studio-preview";
/** Sent with every portal answer. */
export const PORTAL_HEADERS: Record<string, string> = { "cache-control": "no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" };
/** Hourly limits per contact (section 9). */
export const PORTAL_LIMITS = { post: 60, upload: 60, decision: 20 } as const;
export interface PortalSession {
  contact: Rec<Contact>;
  client: Rec<Client>;
  /** A team member looking through View as client: nothing can be changed. */
  preview: boolean;
  /** The team member previewing (null for the contact themselves). */
  by: Me | null;
}
/** A refusal the portal app understands by its code: signed_out (with why), or one of preview's. */
export class PortalError extends HttpError {
  readonly code: string;
  readonly reason: string | undefined;
  constructor(status: number, message: string, code: string, reason?: string) {
    super(status, message);
    this.code = code;
    this.reason = reason;
  }
}
const SIGNED_OUT = "You're signed out of the portal on this device. Open the newest link we sent you, or ask for a new one.";
const STOPPED = "This link doesn't work any more. Ask for a new one below.";
const EXPIRED = "This link has expired: links work for 14 days. Ask for a new one below.";
export const signedOut = (reason = "signed_out", message = SIGNED_OUT) => new PortalError(401, message, "signed_out", reason);
/** Why this contact can't use the portal now, or null if they can. */
export function portalRefusal(contact: Rec<Contact> | null, client: Rec<Client> | null): string | null {
  if (!contact || !client) return "There's no such contact.";
  if (contact.data.status !== "active") return `${contact.data.name} has been removed from ${client.data.name}'s contacts.`;
  if (!contact.data.portal) return `${contact.data.name} can't use the portal: turn on "Can use the portal" on their contact first.`;
  if (client.data.status === "left") return `${client.data.name} has left, so their portal is closed.`;
  if (!contact.data.portal_key) return `${contact.data.name} has no portal key yet.`;
  return null;
}
/** A contact and their client, by the contact's id. */
export async function contactWithClient(env: Env, id: string): Promise<{ contact: Rec<Contact>; client: Rec<Client> } | null> {
  const contact = await getRec<Contact>(env.DB, id, "contact");
  if (!contact) return null;
  const client = await getRec<Client>(env.DB, contact.data.client_id, "client");
  if (!client || contact.parent_id !== client.id) return null;
  return { contact, client };
}
/** A contact's link into the portal (the caller checks portalRefusal first). */
export async function portalLink(env: Env, contact: Rec<Contact>): Promise<{ link: string; token: string; expires: string }> {
  const { token, expires } = await expiringToken(env, "studio-link", contact.id, LINK_DAYS, contact.data.portal_key);
  return { link: `${await originOf(env)}/p/studio/link/${token}`, token, expires };
}
/** Whose link or cookie this is, if it's still good: a wrong, changed or cancelled one and an expired one are told apart only by `reason`. */
export async function readPortalToken(env: Env, purpose: "studio-link" | "studio-session", token: string): Promise<{ contact: Rec<Contact>; client: Rec<Client>; expires: string }> {
  let found: { contact: Rec<Contact>; client: Rec<Client> } | null = null;
  try {
    const { id, expires } = await readExpiring(env, purpose, token, async (cid) => {
      const hit = await contactWithClient(env, cid);
      // A contact who can't use the portal has no key that works, so their old tokens fail like forged ones.
      found = hit && !portalRefusal(hit.contact, hit.client) ? hit : null;
      return found?.contact.data.portal_key || crypto.randomUUID();
    });
    const hit = found as { contact: Rec<Contact>; client: Rec<Client> } | null;
    if (!hit || hit.contact.id !== id) throw new HttpError(404, STOPPED);
    return { ...hit, expires };
  } catch (e) {
    if (!(e instanceof HttpError) || e instanceof PortalError) throw e;
    if (e.status === 410) throw signedOut("expired", purpose === "studio-link" ? EXPIRED : SIGNED_OUT);
    if (e.status === 404) throw signedOut("stopped", purpose === "studio-link" ? STOPPED : SIGNED_OUT);
    throw e;
  }
}
const isHttps = (c: Ctx) => new URL(c.req.url).protocol === "https:";
/** Signs this device in as the contact, for 30 days. */
export async function startPortalSession(c: Ctx, contact: Rec<Contact>): Promise<void> {
  const { token } = await expiringToken(c.env, "studio-session", contact.id, SESSION_DAYS, contact.data.portal_key);
  setCookie(c, PORTAL_COOKIE, token, { httpOnly: true, secure: isHttps(c), sameSite: "Lax", path: PORTAL_PATH, maxAge: SESSION_DAYS * 86_400 });
}
export const endPortalSession = (c: Ctx) => void deleteCookie(c, PORTAL_COOKIE, { path: PORTAL_PATH, secure: isHttps(c), httpOnly: true, sameSite: "Lax" });
const ID = /^[a-z0-9_]{3,64}$/i;
/** The team member's preview of a contact's portal (header or, for files only, ?preview=). */
async function previewSession(c: Ctx, asked: string, write: boolean): Promise<PortalSession> {
  const by = c.get("user");
  if (!by) throw new PortalError(401, "Sign in to Studio OS again to preview the portal.", "preview_signed_out");
  if (!can(c, "clients", "view")) throw new PortalError(403, "Your role can't see clients, so it can't preview their portal.", "preview_forbidden");
  if (write) throw new PortalError(403, "This is a preview, so nothing can be changed here.", "preview");
  const hit = ID.test(asked) ? await contactWithClient(c.env, asked) : null;
  if (!hit) throw new HttpError(404, "That contact doesn't exist, or was deleted.");
  return { ...hit, preview: true, by };
}
/** The preview asked for, if any: the header, or on file routes the ?preview= query (an <img> can't send headers). */
export const previewAsked = (c: Ctx, query = false): string | undefined => c.req.header(PREVIEW_HEADER) ?? (query ? c.req.query("preview") : undefined);
/**
 * The signed-in contact and their client, or a 401 { code: "signed_out" }.
 * Pass { write: true } in every handler that changes something, so previews
 * are refused. A cookie under 15 days from its end is renewed.
 */
export async function portalSession(c: Ctx, o: { write?: boolean; query?: boolean } = {}): Promise<PortalSession> {
  const asked = previewAsked(c, o.query);
  if (asked !== undefined) return previewSession(c, asked, !!o.write);
  const token = getCookie(c, PORTAL_COOKIE);
  if (!token) throw signedOut();
  let s: Awaited<ReturnType<typeof readPortalToken>>;
  try {
    s = await readPortalToken(c.env, "studio-session", token);
  } catch (e) {
    if (e instanceof PortalError) endPortalSession(c);
    throw e;
  }
  if (daysBetween(todayOf(c.env), s.expires) < RENEW_UNDER) await startPortalSession(c, s.contact);
  // "Last in the portal" for the team, at most once an hour.
  if (!s.contact.data.last_seen || Date.now() - Date.parse(s.contact.data.last_seen) > 3_600_000) s.contact = await touch(c.env, s.contact);
  return { contact: s.contact, client: s.client, preview: false, by: null };
}
/** Records when the contact was last in the portal (a protected field only this code sets; no portal rule depends on it). */
export async function touch(env: Env, contact: Rec<Contact>): Promise<Rec<Contact>> {
  return updateRec<Contact>(env.DB, "contact", contact.id, { last_seen: nowIso() }, { quiet: true });
}
/** Refuses previews before a write (call it first in handlers that need no session, like signing in). */
export async function noPreview(c: Ctx): Promise<void> {
  if (previewAsked(c) !== undefined) await portalSession(c, { write: true });
}
/** A portal answer: JSON that's never cached, never sent on as a referrer and never indexed. */
export function portalJson(c: Ctx, data: unknown, status = 200): Response {
  return c.json(data as Record<string, unknown>, status as 200, PORTAL_HEADERS);
}
/** The hourly limit per contact for posts, uploads or decisions (section 9). */
export async function portalLimit(c: Ctx, s: PortalSession, action: keyof typeof PORTAL_LIMITS): Promise<void> {
  await rateLimit(c.env, `contact:${s.contact.id}`, `studio-portal-${action}`, PORTAL_LIMITS[action]);
}
/** Who wrote something in the portal: the contact, by id and name. */
export const authorOf = (s: PortalSession) => ({ kind: "client" as const, id: s.contact.id, name: s.contact.data.name });
/**
 * In a preview, whether the team member's own role can't see this module
 * (a team member without Billing previewing invoices): features showing a
 * module's records leave them out then, so a preview never shows a team
 * member more than their role does.
 */
export const previewHides = (c: Ctx, s: PortalSession, module: string) => s.preview && !can(c, module, "view");
/** A portal event in the contact's activity. */
export const portalAudit = (env: Env, s: Pick<PortalSession, "contact" | "by">, summary: string) => audit(env.DB, s.by?.id ?? null, "portal", "contact", s.contact.id, summary);
