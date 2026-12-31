// What Settings → Playbooks and the new-client wizard share: the playbooks
// API's answer (GET /api/studio/onboard/playbooks), words for days and
// systems, and the small summaries both show (a playbook's stages as
// coloured chips, and what the client will be asked for).
import type { CSSProperties } from "react";
import type { FieldError } from "../../../../shared/schema.ts";
import { GROUP_SHADES } from "../../../../shared/products/studio/colours.ts";
import { DELIVERABLE_KINDS, type Playbook } from "../../../../shared/products/studio/playbooks.ts";
import { ACCESS_SYSTEMS, type Service } from "../../../../shared/products/studio/vocab.ts";
import { useApi } from "../../../lib/data.ts";

export interface PlaybookCounts {
  stages: number;
  items: number;
  deliverables: number;
  requests: number;
  access: number;
}
/** One service's playbook in use (worker/products/studio/features/onboard/saved.ts). */
export interface PlaybookInUse {
  service: Service;
  label: string;
  source: "built_in" | "saved";
  id: string | null;
  updated_at: string | null;
  playbook: Playbook;
  counts: PlaybookCounts;
  errors: FieldError[];
}
export const PLAYBOOKS_PATH = "/studio/onboard/playbooks";
export const usePlaybooks = () => useApi<{ playbooks: PlaybookInUse[] }>(PLAYBOOKS_PATH);

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Days from the project's start, counted from day 1: "Day 1", "Days 2 to 5". */
export const dayRange = (start: number, days: number) => (days <= 1 ? `Day ${start + 1}` : `Days ${start + 1} to ${start + days}`);
export const systemLabel = (v: string) => ACCESS_SYSTEMS.find((s) => s.value === v)?.label ?? v;
export const kindLabel = (v: string) => DELIVERABLE_KINDS.find((k) => k.value === v)?.label ?? v;
export const billingLabel = (v: string) => (v === "monthly" ? "Monthly" : "One-time");

/** A playbook's stages, in order, each with its colour. */
export function StageChips({ stages, label = "Stages" }: { stages: readonly { name: string; colour: keyof typeof GROUP_SHADES }[]; label?: string }) {
  return (
    <ol className="pb-chips" aria-label={label}>
      {stages.map((s) => (
        <li key={s.name} className="pb-chip" style={{ "--g-strip": GROUP_SHADES[s.colour]?.strip ?? "#9aa0a6" } as CSSProperties}>
          {s.name}
        </li>
      ))}
    </ol>
  );
}

/** What the client will be asked for: the requests, then the access, cut short after a few. */
export function AskList({ playbook, max = 4 }: { playbook: Playbook; max?: number }) {
  const asks = [...playbook.requests.map((r) => r.title), ...uniqueSystems(playbook).map((s) => `Access to ${s}`)];
  if (!asks.length) return <p className="pb-muted">Nothing: this playbook asks the client for no files, answers or access.</p>;
  const shown = asks.slice(0, max);
  return (
    <ul className="pb-asks">
      {shown.map((a) => (
        <li key={a}>{a}</li>
      ))}
      {asks.length > max && <li className="pb-muted">and {plural(asks.length - max, "more thing", "more things")}</li>}
    </ul>
  );
}

const uniqueSystems = (p: Playbook) => [...new Set(p.access.map((a) => (a.system === "other" ? "your own tools" : systemLabel(a.system))))];
