// A filled cell with centred words (status, priority): a button that opens
// a picker of coloured options when it can be changed, plain text when it
// can't. StatusPill and PriorityCell are built on it.
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Fill } from "../../../../shared/products/studio/colours.ts";
import { EDIT_ATTR, useInGrid } from "./grid.ts";
import { Popover } from "./Popover.tsx";
export interface FillOption {
  value: string;
  label: string;
  fill: Fill;
  icon?: ReactNode;
}
const paint = (o: FillOption | undefined): CSSProperties | undefined => (o ? ({ "--fill": o.fill.fill, "--on-fill": o.fill.text } as CSSProperties) : undefined);
export function FillCell({ value, options, onChange, label, empty = "Not set" }: { value: string | null | undefined; options: readonly FillOption[]; onChange?: (value: string) => void; label: string; empty?: string }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const inGrid = useInGrid();
  const opt = options.find((o) => o.value === value);
  const words = (
    <>
      {opt?.icon}
      <span className="st-fill__text">{opt?.label ?? empty}</span>
    </>
  );
  if (!onChange)
    return (
      <span className="st-fill" data-empty={!opt || undefined} style={paint(opt)}>
        {words}
      </span>
    );
  return (
    <>
      <button ref={btn} type="button" className="st-fill st-fill--edit" data-empty={!opt || undefined} style={paint(opt)} {...{ [EDIT_ATTR]: "" }} tabIndex={inGrid ? -1 : undefined} aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${opt?.label ?? empty}`} onClick={() => setOpen((o) => !o)}>
        {words}
      </button>
      {open && (
        <Popover
          anchor={btn}
          label={`Choose the ${label.toLowerCase()}`}
          width={220}
          onClose={(refocus) => {
            setOpen(false);
            if (refocus) btn.current?.focus();
          }}
        >
          <div className="st-picker">
            {options.map((o) => (
              <button
                key={o.value}
                type="button"
                data-opt=""
                className="st-picker__opt"
                style={paint(o)}
                aria-pressed={o.value === value}
                onClick={() => {
                  setOpen(false);
                  btn.current?.focus();
                  if (o.value !== value) onChange(o.value);
                }}
              >
                {o.icon}
                {o.label}
              </button>
            ))}
          </div>
        </Popover>
      )}
    </>
  );
}
