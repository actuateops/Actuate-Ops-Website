// Who's on it: an avatar stack (three faces, then "+2"), and with onChange
// a picker of the team. One person by default (an item's owner); several
// with `multiple`, where the picker stays open while you tick names.
import { useRef, useState } from "react";
import { Avatar } from "./Avatar.tsx";
import { Glyph } from "./Glyph.tsx";
import { EDIT_ATTR, useInGrid } from "./grid.ts";
import { Popover } from "./Popover.tsx";
export interface Person {
  id: string;
  name: string;
}
export function PeopleCell({ value, people, onChange, label = "Owner", multiple = false, max = 3 }: { value: readonly string[]; people: readonly Person[]; onChange?: (ids: string[]) => void; label?: string; multiple?: boolean; max?: number }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const inGrid = useInGrid();
  const chosen = value.map((id) => people.find((p) => p.id === id)).filter((p): p is Person => !!p);
  const names = chosen.length ? chosen.map((p) => p.name).join(", ") : "nobody";
  const stack = (
    <span className="st-people__stack">
      {chosen.length === 0 ? (
        <span className="st-people__none">
          <Glyph name="person" size={16} />
        </span>
      ) : (
        chosen.slice(0, max).map((p) => <Avatar key={p.id} name={p.name} size={26} />)
      )}
      {chosen.length > max && <span className="st-people__more">+{chosen.length - max}</span>}
      {chosen.length === 1 && <span className="st-people__name">{chosen[0]!.name.split(/\s+/)[0]}</span>}
    </span>
  );
  if (!onChange)
    return (
      <span className="st-people" title={names}>
        {stack}
        <span className="sr-only">
          {label}: {names}
        </span>
      </span>
    );
  const toggle = (id: string) => {
    if (!multiple) {
      setOpen(false);
      btn.current?.focus();
      if (value[0] !== id || value.length !== 1) onChange(id ? [id] : []);
      return;
    }
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  };
  return (
    <>
      <button ref={btn} type="button" className="st-people st-people--edit" {...{ [EDIT_ATTR]: "" }} tabIndex={inGrid ? -1 : undefined} aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${names}`} title={names} onClick={() => setOpen((o) => !o)}>
        {stack}
      </button>
      {open && (
        <Popover
          anchor={btn}
          label={`Choose the ${label.toLowerCase()}`}
          width={250}
          onClose={(refocus) => {
            setOpen(false);
            if (refocus) btn.current?.focus();
          }}
        >
          <p className="st-pop__title">{multiple ? `Pick the people` : `Pick the ${label.toLowerCase()}`}</p>
          <div className="st-picker st-picker--people">
            {people.map((p) => (
              <button key={p.id} type="button" data-opt="" className="st-picker__person" aria-pressed={value.includes(p.id)} onClick={() => toggle(p.id)}>
                <Avatar name={p.name} size={26} />
                <span>{p.name}</span>
                {value.includes(p.id) && <span className="st-picker__tick" aria-hidden="true">✓</span>}
              </button>
            ))}
            {!multiple && (
              <button type="button" data-opt="" className="st-picker__person" aria-pressed={value.length === 0} onClick={() => toggle("")}>
                <span className="st-people__none">
                  <Glyph name="person" size={16} />
                </span>
                <span>Nobody yet</span>
              </button>
            )}
          </div>
        </Popover>
      )}
    </>
  );
}
