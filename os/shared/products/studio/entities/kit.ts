// Helpers for Studio OS's entity files. Each status carries two colours:
// the platform's tone, so the shared screens (lists, the status chip) still
// colour it, and the monday-style colour name from vocab.ts that Studio's
// own screens fill it with (entities/index.ts gathers them as
// STATUS_COLOURS). Option lists come from the shared words in vocab.ts.
import type { FieldDef, Option, Tone } from "../../../schema.ts";
import { GROUP_COLOURS, type StatusColour } from "../vocab.ts";
/** A status with its colour name. */
export interface StudioStatus extends Option {
  colour: StatusColour;
}
/** The platform tone nearest each colour name (the shared screens' fallback; the words always show). */
const TONE: Record<StatusColour, Tone> = { grey: "neutral", orange: "warn", red: "bad", purple: "brand", blue: "info", green: "good", dark: "neutral" };
/** Statuses as [value, label, colour name]. */
export const statuses = (...rows: [string, string, StatusColour][]): StudioStatus[] => rows.map(([value, label, colour]) => ({ value, label, tone: TONE[colour], colour }));
/** Options from one of vocab.ts's lists. */
export const options = (list: readonly { value: string; label: string }[]): Option[] => list.map((o) => ({ value: o.value, label: o.label }));
/** Stage and client colours, by name. */
export const GROUP_COLOUR_OPTIONS: Option[] = GROUP_COLOURS.map((c) => ({ value: c, label: c[0]!.toUpperCase() + c.slice(1) }));
/** How a project, playbook or proposal phase is billed. */
export const BILLING_OPTIONS: Option[] = [
  { value: "one_time", label: "One-off" },
  { value: "monthly", label: "Monthly retainer" },
];
/** Who wrote or uploaded something. */
export const BY_KIND: Option[] = [
  { value: "team", label: "Our team" },
  { value: "client", label: "The client" },
  { value: "system", label: "Studio OS" },
];
/** The status field, with the record's statuses as its options. */
export const statusField = (list: Option[], dflt: string, extra: Partial<FieldDef> = {}): FieldDef => ({ key: "status", label: "Status", type: "select", options: list, default: dflt, list: true, ...extra });
/** The client a record belongs to, with its name kept beside it (filled on every generic write). */
export const clientFields = (): FieldDef[] => [
  { key: "client_id", label: "Client", type: "ref", ref: "client", required: true },
  { key: "client_name", label: "Client", type: "text", readOnly: true, list: true },
];
/** The project a record belongs to, with its name kept beside it. */
export const projectFields = (): FieldDef[] => [
  { key: "project_id", label: "Project", type: "ref", ref: "project", required: true },
  { key: "project_name", label: "Project", type: "text", readOnly: true, list: true },
];
/** An optional link to one of the client's projects. */
export const projectLink = (): FieldDef => ({ key: "project_id", label: "Project", type: "ref", ref: "project" });
/** Team-only notes: never shown to the client. */
export const internalNote = (): FieldDef => ({ key: "internal_note", label: "Internal note", type: "textarea", more: true, wide: true, hint: "Only your team sees this." });
/** A time something happened (an ISO timestamp), set by Studio OS itself. */
export const stampField = (key: string, label: string): FieldDef => ({ key, label, type: "text", readOnly: true });
/** A list Studio OS keeps itself (files, versions, decisions...). */
export const listField = (key: string, label: string): FieldDef => ({ key, label, type: "json", hidden: true, default: [] });
