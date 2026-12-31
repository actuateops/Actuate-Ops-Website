// The summary "battery": one bar split by each status's share, in the
// statuses' colours. Hovering or focusing it shows a card with each
// status's words, count and share; screen readers hear the counts.
import { STATUS_FILLS } from "../../../../shared/products/studio/colours.ts";
import { countsInWords, statusCounts, type StatusOption } from "./logic.ts";
export function StatusBar({ values, options, label = "Status" }: { values: readonly (string | null | undefined)[]; options: readonly StatusOption[]; label?: string }) {
  const counts = statusCounts(values, options);
  const total = counts.reduce((a, c) => a + c.count, 0);
  return (
    <span className="st-bar" tabIndex={0} role="img" aria-label={`${label}: ${countsInWords(counts)}`}>
      <span className="st-bar__track" aria-hidden="true">
        {counts.map((c) => (
          <span key={c.value} className="st-bar__part" style={{ flexGrow: c.count, background: STATUS_FILLS[c.colour].fill }} />
        ))}
      </span>
      {total > 0 && (
        <span className="st-bar__card" aria-hidden="true">
          <span className="st-bar__head">
            {label}: {total} {total === 1 ? "item" : "items"}
          </span>
          {counts.map((c) => (
            <span key={c.value} className="st-bar__row">
              <span className="st-bar__swatch" style={{ background: STATUS_FILLS[c.colour].fill }} />
              <span className="st-bar__label">{c.label}</span>
              <span className="st-bar__num">{c.count}</span>
              <span className="st-bar__pct">{c.percent}%</span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
