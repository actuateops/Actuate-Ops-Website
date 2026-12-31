// notify(): the one way Studio OS tells a client's contacts about
// something (docs/studio/plan.md, section 10). It writes one record per
// contact to the notification log and returns them: "queued", or
// "skipped" with the reason when the contact chose no messages or has no
// address for their channel. It sends nothing: delivery (email, WhatsApp,
// daily digests, approval in Needs a person) is task 14's, and reads the
// queued records. Features call it from the start.
import type { Rec } from "../../../shared/schema.ts";
import { createRec } from "../../db.ts";
import type { Env } from "../../env.ts";
import { clientOf, contactsOf, type Contact, type Notification, type NotificationKind } from "./core.ts";
export interface NotifyInput {
  client_id: string;
  /** Every active contact, those who can approve, or these contacts (anyone not an active contact of this client is left out). */
  to: "all" | "approvers" | string[];
  kind: NotificationKind;
  subject: string;
  text: string;
  link?: string;
  /** The record it's about. */
  entity?: string;
  entity_id?: string;
}
/** Why a contact can't get a message on their channel, or null if they can. */
export function cannotReach(c: Pick<Contact, "notify" | "email" | "phone">): string | null {
  if (c.notify === "none") return "They chose not to get messages.";
  if (c.notify === "whatsapp" && !c.phone) return "There's no mobile number for WhatsApp.";
  if (c.notify !== "whatsapp" && !c.email) return "There's no email address.";
  return null;
}
/** Writes the notification log for one message to a client's contacts, and returns the records. */
export async function notify(env: Env, n: NotifyInput): Promise<Rec<Notification>[]> {
  await clientOf(env, n.client_id);
  const contacts = await contactsOf(env, n.client_id);
  const chosen = n.to === "all" ? contacts : n.to === "approvers" ? contacts.filter((c) => c.data.can_approve) : contacts.filter((c) => (n.to as string[]).includes(c.id));
  const out: Rec<Notification>[] = [];
  for (const c of chosen) {
    const why = cannotReach(c.data);
    const channel = c.data.notify === "none" ? "" : c.data.notify;
    out.push(
      await createRec<Notification>(
        env.DB,
        "notification",
        {
          client_id: n.client_id,
          contact_id: c.id,
          contact_name: c.data.name,
          channel,
          kind: n.kind,
          subject: n.subject,
          body: n.text,
          link: n.link ?? "",
          entity: n.entity ?? "",
          entity_id: n.entity_id ?? "",
          status: why ? "skipped" : "queued",
          error: why ?? "",
        },
        { quiet: true },
      ),
    );
  }
  return out;
}
