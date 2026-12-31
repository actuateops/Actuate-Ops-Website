// A due date: "12 Jan" (with the year when it isn't this year's), in red
// with a flag when it's passed and the work isn't done. With onChange,
// Enter or a click opens a date input: Enter or leaving it saves, Escape
// puts the old date back.
import { useEffect, useRef, useState } from "react";
import { Glyph } from "./Glyph.tsx";
import { EDIT_ATTR, useInGrid } from "./grid.ts";
import { dayLabel, isOverdue } from "./logic.ts";
export function DateCell({ value, today, done = false, onChange, label = "Due" }: { value: string | null | undefined; today: string; done?: boolean; onChange?: (value: string | null) => void; label?: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const btn = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef(false);
  const closing = useRef(false);
  const inGrid = useInGrid();
  const late = isOverdue(value, today, done);
  useEffect(() => {
    if (editing) {
      input.current?.focus();
    } else if (back.current) {
      back.current = false;
      btn.current?.focus();
    }
  }, [editing]);
  const words = value ? (
    <>
      {late && <Glyph name="flag" size={14} />}
      <span>{dayLabel(value, today)}</span>
      {late && <span className="sr-only">, overdue</span>}
    </>
  ) : (
    <span className="st-date__none">No date</span>
  );
  if (!onChange)
    return (
      <span className="st-date" data-overdue={late || undefined}>
        {words}
      </span>
    );
  if (editing) {
    const finish = (save: boolean) => {
      // Once only: Escape mustn't be followed by a save when the input loses focus as it goes.
      if (closing.current) return;
      closing.current = true;
      back.current = true;
      setEditing(false);
      if (save && draft !== (value ?? "")) onChange(draft || null);
    };
    return (
      <input
        ref={input}
        type="date"
        className="st-date__input"
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            finish(true);
          } else if (e.key === "Escape") {
            e.preventDefault();
            finish(false);
          }
        }}
      />
    );
  }
  return (
    <button
      ref={btn}
      type="button"
      className="st-date st-date--edit"
      data-overdue={late || undefined}
      {...{ [EDIT_ATTR]: "" }}
      tabIndex={inGrid ? -1 : undefined}
      aria-label={`${label}: ${value ? dayLabel(value, today) : "no date"}${late ? ", overdue" : ""}. Change it`}
      onClick={() => {
        closing.current = false;
        setDraft(value ?? "");
        setEditing(true);
      }}
    >
      {words}
    </button>
  );
}
