// A contact as the team's pages see it: never their portal key.
import type { Rec } from "../../../../../shared/schema.ts";
import type { Contact } from "../../core.ts";
export type ContactView = Omit<Contact, "portal_key"> & { id: string; updated_at: string };
export function contactView(r: Rec<Contact>): ContactView {
  const { portal_key: _key, ...rest } = r.data;
  return { ...rest, id: r.id, can_approve: rest.can_approve === true, portal: rest.portal === true, updated_at: r.updated_at };
}
