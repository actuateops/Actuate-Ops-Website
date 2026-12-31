// The floating bar at the bottom while rows are selected: how many, the
// actions for all of them, and × to clear the selection. Escape clears it too.
import type { ReactNode } from "react";
import { Icon } from "../../../components/Icons.tsx";
export function BulkBar({ count, onClear, children, noun = ["item", "items"] }: { count: number; onClear: () => void; children: ReactNode; noun?: [string, string] }) {
  if (count < 1) return null;
  return (
    <div
      className="st-bulk"
      role="region"
      aria-label="Selected items"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClear();
        }
      }}
    >
      <span className="st-bulk__count" aria-hidden="true">
        {count}
      </span>
      <p className="st-bulk__words" aria-live="polite">
        {count} {count === 1 ? noun[0] : noun[1]} selected
      </p>
      <div className="st-bulk__actions">{children}</div>
      <button type="button" className="st-bulk__close" aria-label="Clear the selection" title="Clear the selection" onClick={onClear}>
        <Icon name="close" />
      </button>
    </div>
  );
}
