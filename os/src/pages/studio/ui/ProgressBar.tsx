// Progress as a bar with its percent beside it.
import type { CSSProperties } from "react";
export function ProgressBar({ value, label, colour }: { value: number; label: string; colour?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <span className="st-progress">
      <span className="st-progress__track" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} style={{ "--pg": `${pct}%`, "--pg-colour": colour } as CSSProperties}>
        <span className="st-progress__bar" />
      </span>
      <span className="st-progress__pct" aria-hidden="true">
        {pct}%
      </span>
    </span>
  );
}
