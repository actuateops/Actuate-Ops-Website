// Saved playbooks: an owner's edited copy (a "playbook" record) replaces
// the built-in playbook for its service, for new projects only. There's
// one saved copy per service at most; if the generic records API ever left
// several, the newest is the one in use. A copy is checked twice: by
// validatePlaybook (playbooks.ts), then by the records' own rules on the
// exact records it would make (shape.ts), so stage names and access lines
// that pass the first check but are too long for their records are caught
// on save, not halfway through an onboarding.
import { cleanRecord, type FieldError, type Rec } from "../../../../../shared/schema.ts";
import { planFromPlaybook, playbookFor, validatePlaybook, type Playbook } from "../../../../../shared/products/studio/playbooks.ts";
import { SERVICES, type Service } from "../../../../../shared/products/studio/vocab.ts";
import { listAll } from "../../../../db.ts";
import type { Env } from "../../../../env.ts";
import { studioDef } from "../../core.ts";
import { accessData, deliverableData, itemData, requestData, stageData } from "./shape.ts";

export interface PlaybookCounts {
  stages: number;
  items: number;
  deliverables: number;
  requests: number;
  access: number;
}

/** One service's playbook as Settings and the wizard show it. */
export interface PlaybookInUse {
  service: Service;
  /** The service's name: "Website", "SEO"... */
  label: string;
  source: "built_in" | "saved";
  /** The saved copy's record id and when it was last saved; null for the built-in one. */
  id: string | null;
  updated_at: string | null;
  playbook: Playbook;
  counts: PlaybookCounts;
  /** Problems with a saved copy (one changed outside Settings). Onboarding refuses it until it's fixed. */
  errors: FieldError[];
}

/** Every saved playbook, newest first. */
export const savedPlaybooks = (env: Env) => listAll<Playbook>(env.DB, "playbook", { sort: "-updated" });

const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : []);
const text = (v: unknown) => (typeof v === "string" ? v.trim() : v);

/**
 * A playbook with only the fields a playbook has, and text trimmed, for
 * saving. Call it on a playbook that passed problemsOf.
 */
export function normalise(p: Record<string, unknown>, service: Service): Playbook {
  return {
    service,
    name: text(p.name) as string,
    about: text(p.about) as string,
    billing: p.billing as Playbook["billing"],
    stages: list(p.stages).map((s) => ({
      name: text(s.name) as string,
      colour: s.colour as Playbook["stages"][number]["colour"],
      items: list(s.items).map((it) => ({
        title: text(it.title) as string,
        start: it.start as number,
        days: it.days as number,
        show_client: it.show_client as boolean,
        priority: it.priority as Playbook["stages"][number]["items"][number]["priority"],
        ...(typeof it.description === "string" && it.description.trim() ? { description: it.description.trim() } : {}),
      })),
    })),
    deliverables: list(p.deliverables).map((d) => ({
      title: text(d.title) as string,
      kind: d.kind as Playbook["deliverables"][number]["kind"],
      stage: text(d.stage) as string,
      ...(typeof d.item === "string" && d.item.trim() ? { item: d.item.trim() } : {}),
      ...(typeof d.description === "string" && d.description.trim() ? { description: d.description.trim() } : {}),
    })),
    requests: list(p.requests).map((r) => ({ title: text(r.title) as string, details: text(r.details) as string, due: r.due as number })),
    access: list(p.access).map((a) => ({ system: a.system as Playbook["access"][number]["system"], what: text(a.what) as string, how: text(a.how) as string })),
  };
}

/** The playbook kept in a saved record. */
const fromRecord = (rec: Rec<Playbook>): Playbook => {
  const d = rec.data as unknown as Record<string, unknown>;
  return { service: d.service, name: d.name, about: d.about, billing: d.billing, stages: d.stages, deliverables: d.deliverables, requests: d.requests, access: d.access } as Playbook;
};

/** The records' own rules on what the playbook would make, with each problem at its place in the playbook. */
function fitErrors(p: Playbook): FieldError[] {
  const plan = planFromPlaybook(p, "2026-01-01");
  const out: FieldError[] = [];
  const check = (entity: string, data: Record<string, unknown>, at: (field: string) => string) => {
    const res = cleanRecord(studioDef(entity), data);
    if (!res.ok) out.push({ field: at(res.error.field), message: res.error.message });
  };
  const x = "x";
  plan.stages.forEach((s, i) => check("stage", stageData(x, s), (f) => `stages[${i}].${f}`));
  plan.items.forEach((it) => check("item", itemData(x, x, x, it), (f) => `stages[${it.stage}].items[${it.order}].${f === "due" ? "days" : f}`));
  plan.deliverables.forEach((d, i) => check("deliverable", deliverableData(x, x, x, d), (f) => `deliverables[${i}].${f}`));
  plan.requests.forEach((r, i) => check("request", requestData(x, x, r), (f) => `requests[${i}].${f}`));
  plan.access.forEach((a, i) => check("access", accessData(x, x, x, a), (f) => `access[${i}].${f}`));
  return out;
}

/** Every problem with a playbook: its own rules first, then its records'. Empty when it can be used. */
export function problemsOf(p: unknown): FieldError[] {
  const errors = validatePlaybook(p);
  return errors.length ? errors : fitErrors(p as Playbook);
}

export function countsOf(p: Playbook): PlaybookCounts {
  const stages = list(p.stages);
  return {
    stages: stages.length,
    items: stages.reduce((n, s) => n + list(s.items).length, 0),
    deliverables: list(p.deliverables).length,
    requests: list(p.requests).length,
    access: list(p.access).length,
  };
}

/** The playbook in use for each service, in the order of SERVICES: the newest saved copy, otherwise the built-in one. */
export function playbooksInUse(saved: Rec<Playbook>[]): PlaybookInUse[] {
  return SERVICES.map(({ value: service, label }) => {
    const rec = saved.find((r) => r.data.service === service) ?? null;
    const playbook = rec ? fromRecord(rec) : playbookFor(service);
    return { service, label, source: rec ? "saved" : "built_in", id: rec?.id ?? null, updated_at: rec?.updated_at ?? null, playbook, counts: countsOf(playbook), errors: rec ? problemsOf(playbook) : [] };
  });
}
