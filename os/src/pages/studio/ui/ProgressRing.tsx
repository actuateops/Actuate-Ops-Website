// Progress as a ring with the percent in the middle, for cards.
export function ProgressRing({ value, label, size = 56, colour }: { value: number; label: string; size?: number; colour?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const r = 15.5;
  const len = 2 * Math.PI * r;
  return (
    <span className="st-ring" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} style={{ inlineSize: size, blockSize: size }}>
      <svg viewBox="0 0 36 36" width={size} height={size} aria-hidden="true">
        <circle className="st-ring__track" cx="18" cy="18" r={r} />
        <circle className="st-ring__bar" cx="18" cy="18" r={r} strokeDasharray={`${(pct / 100) * len} ${len}`} style={colour ? { stroke: colour } : undefined} />
      </svg>
      <span className="st-ring__pct" aria-hidden="true">
        {pct}%
      </span>
    </span>
  );
}
