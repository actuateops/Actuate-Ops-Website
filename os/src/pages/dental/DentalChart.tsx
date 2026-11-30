// The dental chart, in FDI numbering: adult or children's teeth, each
// showing its latest state (done work filled, planned work outlined,
// findings dotted, missing teeth greyed). Choose a tooth to see its history
// and record what was found, planned or done.

import { useId, useState, type CSSProperties } from "react";
import type { Rec } from "../../../shared/schema.ts";
import { optionLabel, optionTone } from "../../../shared/schema.ts";
import { TOOTH_CONDITIONS } from "../../../shared/entities.ts";
import { formatDate } from "../../../shared/dates.ts";
import { post } from "../../lib/api.ts";
import { useAction } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { Select } from "../../components/fields.tsx";
import { IconButton } from "../../components/IconButton.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Segmented } from "../../components/ui.tsx";
import { optionsOf, type ChartEntry } from "./kit.tsx";
import "../clinic/clinic.css";
import "./dental.css";

const ADULT: [string, number[]][] = [
  ["Upper right", [18, 17, 16, 15, 14, 13, 12, 11]],
  ["Upper left", [21, 22, 23, 24, 25, 26, 27, 28]],
  ["Lower right", [48, 47, 46, 45, 44, 43, 42, 41]],
  ["Lower left", [31, 32, 33, 34, 35, 36, 37, 38]],
];
const CHILD: [string, number[]][] = [
  ["Upper right", [55, 54, 53, 52, 51]],
  ["Upper left", [61, 62, 63, 64, 65]],
  ["Lower right", [85, 84, 83, 82, 81]],
  ["Lower left", [71, 72, 73, 74, 75]],
];

const ADULT_NAMES = ["central incisor", "lateral incisor", "canine", "first premolar", "second premolar", "first molar", "second molar", "third molar (wisdom tooth)"];
const CHILD_NAMES = ["central incisor", "lateral incisor", "canine", "first molar", "second molar"];
const QUADS: Record<number, string> = { 1: "Upper right", 2: "Upper left", 3: "Lower left", 4: "Lower right", 5: "Upper right", 6: "Upper left", 7: "Lower left", 8: "Lower right" };

/** "36" → "Lower left first molar". */
export function toothName(t: string): string {
  const q = Number(t[0]);
  const n = Number(t[1]);
  const child = q >= 5;
  const name = (child ? CHILD_NAMES : ADULT_NAMES)[n - 1];
  return QUADS[q] && name ? `${QUADS[q]} ${child ? "baby " : ""}${name}` : `Tooth ${t}`;
}

// Outlines on a 24 × 36 grid, crown at the top (lower teeth; upper ones are flipped).
const SHAPES = {
  molar: "M5 3.2C5 2 6 1.5 7.5 1.5S10 2.5 12 2.5 15 1.5 16.5 1.5 19 2 19 3.2L19.5 13c0 3-1 4.5-2 5.5L16.5 31c-.2 2-1.9 2-2.1 0L13 21h-2l-1.4 10c-.2 2-1.9 2-2.1 0L6.5 18.5c-1-1-2-2.5-2-5.5z",
  premolar: "M7 3C7 2 8.5 1.5 12 1.5S17 2 17 3l.5 10c0 3-1 4.5-2 5.5L13.5 31.5c-.3 2-2.7 2-3 0L8.5 18.5c-1-1-2-2.5-2-5.5z",
  canine: "M8 5 12 1.5 16 5l.5 9c0 2.5-1 4-2 5L13 33c-.2 1.5-1.8 1.5-2 0L9.5 19c-1-1-2-2.5-2-5z",
  incisor: "M7.5 2h9c.5 0 .7.4.7 1l-.7 11c-.2 2.5-1 4-2 5L13 32c-.2 1.5-1.8 1.5-2 0L9.5 19c-1-1-1.8-2.5-2-5L6.8 3c0-.6.2-1 .7-1z",
};

function shapeOf(t: number): string {
  const q = Math.floor(t / 10);
  const n = t % 10;
  if (n <= 2) return SHAPES.incisor;
  if (n === 3) return SHAPES.canine;
  if (q >= 5) return SHAPES.molar;
  return n <= 5 ? SHAPES.premolar : SHAPES.molar;
}

const byNewest = (a: Rec<ChartEntry>, b: Rec<ChartEntry>) => b.data.date.localeCompare(a.data.date) || b.created_at.localeCompare(a.created_at);

interface ToothState {
  /** What's there now: the latest finding or work done. */
  base: Rec<ChartEntry> | null;
  /** Planned work not done yet. */
  plan: Rec<ChartEntry> | null;
}

function stateOf(entries: Rec<ChartEntry>[]): ToothState {
  const base = entries.find((e) => e.data.kind !== "planned") ?? null;
  const plan = entries.find((e) => e.data.kind === "planned" && !entries.some((d) => d.data.kind === "done" && d.data.condition === e.data.condition && d.data.date >= e.data.date)) ?? null;
  return { base, plan };
}

const KIND_LABEL: Record<string, string> = { finding: "found", planned: "planned", done: "done" };
const describe = (e: Rec<ChartEntry>) => `${optionLabel(TOOTH_CONDITIONS, e.data.condition)} ${KIND_LABEL[e.data.kind] ?? ""}`.trim();

function ToothGlyph({ tooth, state, size }: { tooth: number; state: string; size?: number }) {
  return (
    <svg className="dn-tooth__svg" data-state={state} viewBox="0 0 24 36" width={size} height={size ? (size * 36) / 24 : undefined} aria-hidden="true" focusable="false">
      <path d={shapeOf(tooth)} />
    </svg>
  );
}

export function DentalChart({ patientId, entries, providerName, canEdit, age }: { patientId: string; entries: Rec<ChartEntry>[]; providerName: (id: string) => string; canEdit: boolean; age: number | null }) {
  const boot = useBoot();
  const kids = entries.filter((e) => Number(e.data.tooth[0]) >= 5).length;
  const grown = entries.length - kids;
  const [set, setSet] = useState<"adult" | "child">((age !== null && age < 12) || (kids > 0 && grown === 0) ? "child" : "adult");
  const [tooth, setTooth] = useState<string | null>(null);
  const sorted = [...entries].sort(byNewest);
  const of = (t: string) => sorted.filter((e) => e.data.tooth === t);
  const quads = set === "adult" ? ADULT : CHILD;

  const toothButton = (t: number, jaw: "upper" | "lower") => {
    const id = String(t);
    const mine = of(id);
    const s = stateOf(mine);
    const state = s.base ? (s.base.data.condition === "missing" ? "missing" : s.base.data.kind) : s.plan ? "planned" : "none";
    const tone = s.base ? optionTone(TOOTH_CONDITIONS, s.base.data.condition) : s.plan ? optionTone(TOOTH_CONDITIONS, s.plan.data.condition) : undefined;
    const ring = s.base && s.plan ? optionTone(TOOTH_CONDITIONS, s.plan.data.condition) : undefined;
    const said = [s.base ? describe(s.base) : "", s.plan ? describe(s.plan) : ""].filter(Boolean).join(", ") || "nothing recorded";
    return (
      <button
        key={t}
        type="button"
        className="dn-tooth dn-t"
        data-jaw={jaw}
        data-tone={tone}
        data-ring={ring}
        aria-pressed={tooth === id}
        aria-label={`Tooth ${id}, ${toothName(id).toLowerCase()}: ${said}`}
        title={`${id}: ${said}`}
        onClick={() => setTooth(tooth === id ? null : id)}
      >
        <ToothGlyph tooth={t} state={state} />
        <span className="dn-tooth__n">{id}</span>
      </button>
    );
  };

  const quad = ([label, teeth]: [string, number[]], jaw: "upper" | "lower") => (
    <div className="dn-quad" role="group" aria-label={label} style={{ ["--n" as string]: teeth.length } as CSSProperties}>
      <p className="dn-quad__label">{label}</p>
      <div className="dn-quad__teeth">{teeth.map((t) => toothButton(t, jaw))}</div>
    </div>
  );

  return (
    <div className="dn-chart-layout">
      <section className="card dn-chart" data-pad aria-label="Dental chart">
        <div className="dn-chart__bar">
          <Segmented
            label="Teeth"
            value={set}
            onChange={(v) => setSet(v)}
            options={[
              { value: "adult", label: "Adult teeth", count: grown || undefined },
              { value: "child", label: "Children's teeth", count: kids || undefined },
            ]}
          />
          <p className="dn-chart__hint">As you face the patient: their right is on your left.</p>
        </div>
        <div className="dn-mouth" data-set={set}>
          <div className="dn-jaw" data-jaw="upper">
            {quad(quads[0]!, "upper")}
            {quad(quads[1]!, "upper")}
          </div>
          <div className="dn-jaw" data-jaw="lower">
            {quad(quads[2]!, "lower")}
            {quad(quads[3]!, "lower")}
          </div>
        </div>
        <Legend />
      </section>
      <ToothPanel key={tooth ?? "none"} patientId={patientId} tooth={tooth} entries={tooth ? of(tooth) : sorted.slice(0, 6)} providerName={providerName} canEdit={canEdit} today={boot.today} onPick={setTooth} onClose={() => setTooth(null)} />
    </div>
  );
}

function Legend() {
  const kinds: [string, string][] = [
    ["done", "Done"],
    ["planned", "Planned"],
    ["finding", "Found"],
    ["missing", "Missing"],
  ];
  return (
    <div className="dn-legend" aria-label="Key">
      <ul className="dn-legend__kinds">
        {kinds.map(([k, label]) => (
          <li key={k} className="dn-legend__kind dn-t" data-tone={k === "missing" ? undefined : "brand"}>
            <ToothGlyph tooth={36} state={k} size={14} />
            {label}
          </li>
        ))}
      </ul>
      <ul className="dn-legend__colours">
        {TOOTH_CONDITIONS.filter((c) => c.value !== "missing").map((c) => (
          <li key={c.value}>
            <span className="dn-legend__dot" data-tone={c.tone} aria-hidden="true" />
            {c.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ToothPanel({
  patientId,
  tooth,
  entries,
  providerName,
  canEdit,
  today,
  onPick,
  onClose,
}: {
  patientId: string;
  tooth: string | null;
  entries: Rec<ChartEntry>[];
  providerName: (id: string) => string;
  canEdit: boolean;
  today: string;
  onPick: (t: string) => void;
  onClose: () => void;
}) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const [kind, setKind] = useState("finding");
  const [condition, setCondition] = useState("");
  const [surfaces, setSurfaces] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const save = useAction((b: Record<string, unknown>) => post<Rec<ChartEntry>>("/r/chart", b));
  const surfaceOptions = optionsOf("chart", "surfaces");
  const kinds = optionsOf("chart", "kind");

  const history = (list: Rec<ChartEntry>[], withTooth: boolean) => (
    <ul className="dn-history">
      {list.map((e) => (
        <li key={e.id}>
          <span className="dn-legend__dot" data-tone={optionTone(TOOTH_CONDITIONS, e.data.condition)} aria-hidden="true" />
          <div className="dn-history__main">
            <p className="dn-history__title">
              {withTooth && (
                <button type="button" className="dn-linkbtn" onClick={() => onPick(e.data.tooth)}>
                  Tooth {e.data.tooth}
                </button>
              )}
              {withTooth ? ": " : ""}
              {optionLabel(TOOTH_CONDITIONS, e.data.condition)}
              {e.data.surfaces?.length ? <span className="dn-history__surf"> ({e.data.surfaces.join("")})</span> : null}
            </p>
            {e.data.note && <p className="dn-history__note">{e.data.note}</p>}
            <p className="dn-history__meta">
              {formatDate(e.data.date, { noYear: e.data.date.slice(0, 4) === today.slice(0, 4) })}
              {e.data.provider_id && providerName(e.data.provider_id) ? ` · ${providerName(e.data.provider_id)}` : ""}
            </p>
          </div>
          <Badge tone={kinds.find((k) => k.value === e.data.kind)?.tone ?? "neutral"}>{optionLabel(kinds, e.data.kind)}</Badge>
        </li>
      ))}
    </ul>
  );

  if (!tooth)
    return (
      <aside className="card dn-tooth-panel" data-pad aria-label="Tooth details">
        <h3>Choose a tooth</h3>
        <p className="muted">See its history and record what you found, what's planned and what was done.</p>
        {entries.length > 0 && (
          <>
            <p className="dn-subhead">Latest on this chart</p>
            {history(entries, true)}
          </>
        )}
      </aside>
    );

  const submit = async () => {
    setError(null);
    if (!condition) return setError("Choose the condition or treatment.");
    try {
      await save.mutateAsync({ patient_id: patientId, tooth, kind, condition, surfaces, note: note.trim(), date, provider_id: boot.me?.link_id ?? "" });
      toast(`Added to tooth ${tooth}`);
      setCondition("");
      setSurfaces([]);
      setNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save it.");
    }
  };

  return (
    <aside className="card dn-tooth-panel" data-pad aria-label={`Tooth ${tooth}`}>
      <header className="dn-tooth-panel__head">
        <div>
          <h3>Tooth {tooth}</h3>
          <p className="muted">{toothName(tooth)}</p>
        </div>
        <IconButton icon="close" label="Close tooth details" onClick={onClose} delay={800} />
      </header>
      <p className="dn-subhead">History</p>
      {entries.length ? history(entries, false) : <p className="muted">Nothing recorded on this tooth yet.</p>}
      {canEdit && (
        <form
          className="dn-tooth-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <p className="dn-subhead">Add to tooth {tooth}</p>
          <Segmented label="Type" value={kind} onChange={setKind} options={kinds.map((k) => ({ value: k.value, label: k.label }))} />
          <div className="field">
            <label className="field__label" htmlFor={`${base}-cond`}>
              Condition or treatment
            </label>
            <Select id={`${base}-cond`} value={condition} options={TOOTH_CONDITIONS} onChange={setCondition} placeholder="Choose…" />
          </div>
          <div className="field">
            <span className="field__label" id={`${base}-surf`}>
              Surfaces
            </span>
            <div className="chips" role="group" aria-labelledby={`${base}-surf`}>
              {surfaceOptions.map((o) => {
                const on = surfaces.includes(o.value);
                return (
                  <button key={o.value} type="button" className="chip dn-surface" aria-pressed={on} title={o.label} onClick={() => setSurfaces(on ? surfaces.filter((s) => s !== o.value) : [...surfaces, o.value])}>
                    {o.value}
                    <span className="sr-only"> ({o.label.toLowerCase()})</span>
                  </button>
                );
              })}
            </div>
            <p className="field__hint">M mesial, O occlusal, D distal, B buccal, L lingual.</p>
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${base}-note`}>
              Note
            </label>
            <input id={`${base}-note`} value={note} maxLength={200} placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${base}-date`}>
              Date
            </label>
            <input id={`${base}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value || today)} />
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" variant="primary" busy={save.isPending}>
            Add to chart
          </Button>
        </form>
      )}
    </aside>
  );
}
