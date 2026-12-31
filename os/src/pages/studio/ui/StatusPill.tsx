// A status, filled with its colour and written out (colour is never the
// only signal). Give it onChange and it opens a picker of the statuses.
import { STATUS_FILLS } from "../../../../shared/products/studio/colours.ts";
import { FillCell, type FillOption } from "./FillCell.tsx";
import type { StatusOption } from "./logic.ts";
export const statusFills = (options: readonly StatusOption[]): FillOption[] => options.map((o) => ({ value: o.value, label: o.label, fill: STATUS_FILLS[o.colour] }));
export function StatusPill({ value, options, onChange, label = "Status" }: { value: string | null | undefined; options: readonly StatusOption[]; onChange?: (value: string) => void; label?: string }) {
  return <FillCell value={value} options={statusFills(options)} onChange={onChange} label={label} />;
}
