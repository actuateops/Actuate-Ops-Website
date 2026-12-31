// Grey placeholder rows while a board loads, in place of a spinner. The
// shimmer stops for people who ask for less motion.
export function Skeleton({ rows = 5, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <div className="st-skeleton" role="status">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="st-skeleton__row" aria-hidden="true">
          <span style={{ inlineSize: `${38 + ((i * 17) % 30)}%` }} />
          <span />
          <span />
          <span />
        </span>
      ))}
    </div>
  );
}
