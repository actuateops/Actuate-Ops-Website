// A priority (Low, Medium, High, Critical) as a filled cell; Critical also
// carries a warning icon. Give it onChange to pick another.
import { PRIORITY_FILLS } from "../../../../shared/products/studio/colours.ts";
import { PRIORITIES, type Priority } from "../../../../shared/products/studio/vocab.ts";
import { FillCell, type FillOption } from "./FillCell.tsx";
import { Glyph } from "./Glyph.tsx";
const OPTIONS: FillOption[] = PRIORITIES.map((p) => ({ value: p.value, label: p.label, fill: PRIORITY_FILLS[p.value], icon: p.value === "critical" ? <Glyph name="warning" size={15} /> : undefined }));
export function PriorityCell({ value, onChange, label = "Priority" }: { value: Priority | null | undefined; onChange?: (value: Priority) => void; label?: string }) {
  return <FillCell value={value} options={OPTIONS} onChange={onChange ? (v) => onChange(v as Priority) : undefined} label={label} />;
}
