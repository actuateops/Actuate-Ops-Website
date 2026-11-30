// A form for any entity, from its definition: the everyday fields first,
// the rest folded under "More details". The server checks everything again.

import type { EntityDef, FieldDef } from "../../shared/schema.ts";
import { FieldInput } from "./fields.tsx";
import { More } from "./ui.tsx";
import { showValue } from "../lib/show.tsx";
import { useUserName } from "../lib/data.ts";
import { useCan } from "../app/boot.tsx";

export function EntityForm({ def, value, onChange, errors, only, exclude = [], showMore = true }: { def: EntityDef; value: Record<string, unknown>; onChange: (v: Record<string, unknown>) => void; errors: Record<string, string>; only?: string[]; exclude?: string[]; showMore?: boolean }) {
  const userName = useUserName();
  const can = useCan();
  // A field that needs another module: hidden without it, read-only without edit.
  const fields = def.fields
    .filter((f) => !f.hidden && f.type !== "json" && !exclude.includes(f.key) && (!only || only.includes(f.key)) && (!f.module || can(f.module)))
    .map((f) => (f.module && !f.readOnly && !can(f.module, "edit") ? { ...f, readOnly: true } : f));
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  const render = (f: FieldDef) =>
    f.readOnly ? (
      value[f.key] !== undefined && value[f.key] !== "" && value[f.key] !== null ? (
        <div key={f.key} className="field field--read">
          <span className="field__label">{f.label}</span>
          <span>{showValue(f, value[f.key], userName)}</span>
        </div>
      ) : null
    ) : (
      <FieldInput key={f.key} f={f} value={value[f.key] ?? f.default} onChange={(v) => set(f.key, v)} error={errors[f.key]} />
    );
  const main = fields.filter((f) => !f.more);
  const more = fields.filter((f) => f.more);
  const moreHasError = more.some((f) => errors[f.key]);
  return (
    <div className="form-grid">
      {main.map(render)}
      {showMore && more.length > 0 && (
        <div className="field" data-wide>
          <More open={moreHasError} label={`More details (${more.map((f) => f.label.toLowerCase()).slice(0, 3).join(", ")}${more.length > 3 ? "…" : ""})`}>
            <div className="form-grid">{more.map(render)}</div>
          </More>
        </div>
      )}
    </div>
  );
}
