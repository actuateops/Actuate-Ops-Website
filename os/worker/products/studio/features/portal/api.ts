// The team's side of the client portal, at /api/studio/portal/:
//   GET  /contacts/:id         whether the contact can use the portal, and when they were last in
//   POST /contacts/:id/link    a link to copy and send yourself (14 days)
//   POST /contacts/:id/send    the link as a portal_link notification (notify())
//   POST /contacts/:id/cancel  a new portal key: every link and sign-in of that person stops at once
// "View as client" needs no route: the app opens /p/studio/preview/<id>,
// and the portal's routes check the team session themselves.
// Links, sending and cancelling change who can get in, so they need edit
// rights on Clients; anyone who can view clients sees the state.
import { Hono } from "hono";
import { formatDate } from "../../../../../shared/dates.ts";
import type { AppEnv, Ctx } from "../../../../context.ts";
import { need } from "../../../../context.ts";
import { HttpError } from "../../../../http.ts";
import { rateLimit } from "../../../../guards.ts";
import { updateRec } from "../../../../db.ts";
import { brandOf, firstName } from "../../../../settings.ts";
import { newPortalKey, type Contact } from "../../core.ts";
import { notify } from "../../notify.ts";
import { contactWithClient, LINK_DAYS, portalAudit, portalLink, portalRefusal } from "../../portal/session.ts";
export const portalTeamApi = new Hono<AppEnv>();
async function load(c: Ctx) {
  const hit = await contactWithClient(c.env, c.req.param("id") ?? "");
  if (!hit) throw new HttpError(404, "That contact doesn't exist, or was deleted.");
  return hit;
}
/** The contact must be able to use the portal for a link to work. */
async function usable(c: Ctx) {
  const hit = await load(c);
  const why = portalRefusal(hit.contact, hit.client);
  if (why) throw new HttpError(409, why);
  return hit;
}
portalTeamApi.get("/contacts/:id", async (c) => {
  need(c, "clients", "view");
  const { contact, client } = await load(c);
  const last = await c.env.DB.prepare("SELECT created_at, status FROM records WHERE entity = 'notification' AND ref_id = ? AND json_extract(data, '$.kind') = 'portal_link' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1")
    .bind(contact.id)
    .first<{ created_at: string; status: string }>();
  return c.json({
    id: contact.id,
    name: contact.data.name,
    client: client.data.name,
    can_open: !portalRefusal(contact, client),
    why: portalRefusal(contact, client),
    last_seen: contact.data.last_seen || null,
    last_link: last ? { at: last.created_at, status: last.status } : null,
    link_days: LINK_DAYS,
  });
});
portalTeamApi.post("/contacts/:id/link", async (c) => {
  const u = need(c, "clients", "edit");
  const { contact } = await usable(c);
  const { link, expires } = await portalLink(c.env, contact);
  await portalAudit(c.env, { contact, by: u }, `Made a portal link for ${contact.data.name}`);
  return c.json({ link, expires, expires_label: formatDate(expires), message: `This link signs ${firstName(contact.data.name)} in to the portal until ${formatDate(expires)}. Send it to them only.` });
});
portalTeamApi.post("/contacts/:id/send", async (c) => {
  const u = need(c, "clients", "edit");
  const { contact, client } = await usable(c);
  await rateLimit(c.env, `team|${contact.id}`, "studio-portal-send", 10);
  const brand = await brandOf(c.env);
  const { link, expires } = await portalLink(c.env, contact);
  const [n] = await notify(c.env, {
    client_id: client.id,
    to: [contact.id],
    kind: "portal_link",
    subject: `Your link to ${brand.name}'s client portal`,
    text: `Hello ${firstName(contact.data.name)}, here is your private link to ${brand.name}'s client portal for ${client.data.name}: your projects, what we need from you and our updates, in one place. It signs you in on the device you open it on and works for ${LINK_DAYS} days. It's yours alone, so please don't forward it.`,
    link,
    entity: "contact",
    entity_id: contact.id,
  });
  await portalAudit(c.env, { contact, by: u }, `Sent ${contact.data.name} a portal link`);
  const first = firstName(contact.data.name);
  const how = n?.data.channel === "whatsapp" ? "on WhatsApp" : "by email";
  const message = !n ? `${first} isn't an active contact, so nothing was sent.` : n.data.status === "skipped" ? `Not sent: ${n.data.error} Copy the link and send it yourself instead.` : `The link is queued to go to ${first} ${how}. It works until ${formatDate(expires)}.`;
  return c.json({ status: n?.data.status ?? "skipped", channel: n?.data.channel ?? "", message });
});
portalTeamApi.post("/contacts/:id/cancel", async (c) => {
  const u = need(c, "clients", "edit");
  const { contact } = await load(c);
  await updateRec<Contact>(c.env.DB, "contact", contact.id, { portal_key: newPortalKey() }, { user: u.id, quiet: true });
  await portalAudit(c.env, { contact, by: u }, `Cancelled ${contact.data.name}'s portal access: their links and sign-ins stopped`);
  return c.json({ ok: true, message: `${firstName(contact.data.name)}'s links and sign-ins have stopped working. Send a new link when they should come back.` });
});
