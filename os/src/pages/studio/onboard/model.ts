// The wizard's data: what's been typed so far (kept while moving between
// steps), the request it becomes, and the API's answers. The server checks
// everything (POST /api/studio/onboard, with dryRun on each Next), so the
// rules live in one place and every error names its field.
import type { FieldError } from "../../../../shared/schema.ts";
import { addDays } from "../../../../shared/dates.ts";
import { SERVICES, type GroupColour, type Service } from "../../../../shared/products/studio/vocab.ts";

export const STEPS = ["Company", "People", "Services", "Check and create"] as const;

export interface PersonDraft {
  /** Stable across adds and removes, for ids and keys. */
  key: string;
  name: string;
  title: string;
  email: string;
  phone: string;
  can_approve: boolean;
  portal: boolean;
  notify: "email" | "whatsapp" | "none";
}
export interface ServiceDraft {
  on: boolean;
  name: string;
  start: string;
  billing: "one_time" | "monthly";
  fee: number | null;
  lead: string;
}
export interface Draft {
  client: { name: string; industry: string; city: string; website: string; manager: string; status: string };
  contacts: PersonDraft[];
  services: Partial<Record<Service, ServiceDraft>>;
}

export interface Counts {
  contacts: number;
  projects: number;
  stages: number;
  items: number;
  deliverables: number;
  requests: number;
  access: number;
}
export interface Preview {
  ok: true;
  counts: Counts;
  projects: { service: Service; name: string; playbook: string; source: "built_in" | "saved"; billing: string; start: string; due: string; stages: { name: string; colour: GroupColour }[]; items: number; deliverables: number; requests: number; access: number }[];
}
export interface Created {
  id: string;
  name: string;
  counts: Counts;
  projects: { id: string; name: string; service: Service }[];
}

let n = 0;
export const newKey = () => `p${Date.now().toString(36)}${(n++).toString(36)}`;
export const newPerson = (first: boolean): PersonDraft => ({ key: newKey(), name: "", title: "", email: "", phone: "", can_approve: first, portal: true, notify: "email" });
export const emptyDraft = (manager: string): Draft => ({
  client: { name: "", industry: "", city: "", website: "", manager, status: "onboarding" },
  contacts: [newPerson(true)],
  services: {},
});

/** The services chosen, in the order of SERVICES (the order the request lists them in). */
export const chosen = (d: Draft): Service[] => SERVICES.map((s) => s.value).filter((s) => d.services[s]?.on);

export function payload(d: Draft, withFee: boolean) {
  return {
    client: d.client,
    contacts: d.contacts.map(({ key: _key, ...c }) => c),
    services: chosen(d).map((service) => {
      const { on: _on, fee, ...s } = d.services[service]!;
      return { service, ...s, ...(withFee ? { fee } : {}) };
    }),
  };
}

/** Which step a field is on: client.* is 1, contacts[...] is 2, services[...] is 3. */
export const stepOf = (field: string) => (field.startsWith("client") ? 1 : field.startsWith("contacts") ? 2 : field.startsWith("services") ? 3 : 4);

/** A made-up client for review screenshots on demo installs (?sample=1&step=2). */
export function sampleDraft(today: string, team: { manager: string; owner: string }): Draft {
  return {
    client: { name: "Monsoon Ceramics", industry: "Handmade tableware", city: "Kochi", website: "https://monsoonceramics.example", manager: team.manager, status: "onboarding" },
    contacts: [
      { key: "s1", name: "Meera Pillai", title: "Founder", email: "meera@monsoonceramics.example", phone: "+91 90000 30091", can_approve: true, portal: true, notify: "email" },
      { key: "s2", name: "Joseph Thomas", title: "Studio manager", email: "", phone: "+91 90000 30092", can_approve: false, portal: false, notify: "whatsapp" },
    ],
    services: {
      website: { on: true, name: "Website", start: today, billing: "one_time", fee: 18_000_000, lead: team.owner },
      seo: { on: true, name: "SEO", start: addDays(today, 7), billing: "monthly", fee: 3_500_000, lead: team.manager },
    },
  };
}

export type Sent<T> = { ok: true; data: T } | { ok: false; status: number; error: string; errors: FieldError[] };

/** POST /api/studio/onboard, keeping every field error the server names (the app's api() keeps only the first). */
export async function send<T>(json: unknown): Promise<Sent<T>> {
  let res: Response;
  try {
    res = await fetch("/api/studio/onboard", { method: "POST", credentials: "same-origin", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(json) });
  } catch {
    return { ok: false, status: 0, error: "Can't reach the server. Check the connection and try again.", errors: [] };
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; field?: string | null; errors?: FieldError[] };
  if (res.ok) return { ok: true, data: body as T };
  const error = body.error || `Something went wrong (${res.status}).`;
  return { ok: false, status: res.status, error, errors: body.errors ?? (body.field ? [{ field: body.field, message: error }] : []) };
}
