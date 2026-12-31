// A board's views (Table, Kanban, Timeline, Calendar) as tabs with icons.
// Arrow keys move between them, Home and End jump to the ends.
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { Icon } from "../../../components/Icons.tsx";
import { Glyph } from "./Glyph.tsx";
export type BoardView = "table" | "kanban" | "timeline" | "calendar";
const VIEWS: Record<BoardView, { label: string; icon: ReactNode }> = {
  table: { label: "Table", icon: <Glyph name="table" /> },
  kanban: { label: "Kanban", icon: <Glyph name="kanban" /> },
  timeline: { label: "Timeline", icon: <Glyph name="timeline" /> },
  calendar: { label: "Calendar", icon: <Icon name="calendar" /> },
};
export function ViewTabs({ value, onChange, views = ["table", "kanban", "timeline", "calendar"], label = "Board views", controls }: { value: BoardView; onChange: (view: BoardView) => void; views?: BoardView[]; label?: string; controls?: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const at = Math.max(0, views.indexOf(value));
  const onKey = (e: KeyboardEvent) => {
    const last = views.length - 1;
    const next = e.key === "ArrowRight" ? (at === last ? 0 : at + 1) : e.key === "ArrowLeft" ? (at === 0 ? last : at - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (next === null) return;
    e.preventDefault();
    onChange(views[next]!);
    refs.current[next]?.focus();
  };
  return (
    <div className="st-views" role="tablist" aria-label={label} onKeyDown={onKey}>
      {views.map((v, i) => (
        <button key={v} ref={(el) => void (refs.current[i] = el)} type="button" role="tab" className="st-views__tab" aria-selected={v === value} aria-controls={v === value ? controls : undefined} tabIndex={v === value ? 0 : -1} onClick={() => onChange(v)}>
          {VIEWS[v].icon}
          {VIEWS[v].label}
        </button>
      ))}
    </div>
  );
}
