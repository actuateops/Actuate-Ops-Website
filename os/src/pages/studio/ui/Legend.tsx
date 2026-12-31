// What each colour means: a swatch and the words, for every status.
import { STATUS_FILLS } from "../../../../shared/products/studio/colours.ts";
import type { StatusOption } from "./logic.ts";
export function Legend({ options, title = "What the colours mean" }: { options: readonly StatusOption[]; title?: string }) {
  return (
    <div className="st-legend">
      <p className="st-legend__title">{title}</p>
      <ul className="st-legend__list">
        {options.map((o) => (
          <li key={o.value}>
            <span className="st-legend__swatch" style={{ background: STATUS_FILLS[o.colour].fill }} aria-hidden="true" />
            {o.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
