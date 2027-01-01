// Board pieces the Clients and Projects pages share, built on the design
// kit: a client's mark in its colour, service chips, the timeline cell that
// edits start and due dates, the "Show to client" toggle and a title that
// renames in place.
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "../../../components/Icons.tsx";
import { GROUP_SHADES } from "../../../../shared/products/studio/colours.ts";
import { SERVICES, type GroupColour, type StatusColour } from "../../../../shared/products/studio/vocab.ts";
import { initials, Popover, TimelineCell, useInGrid } from "../ui/index.ts";
import { EDIT_ATTR } from "../ui/grid.ts";
/** A status's colour as a board group's colour (dark statuses get navy). */
export const groupColourOf = (c: StatusColour): GroupColour => (c === "dark" ? "navy" : c);
export const serviceLabel = (s: string) => SERVICES.find((x) => x.value === s)?.label ?? s;
/** A client's initials on its own colour (the darker shade, so white letters pass 4.5:1). */
export function ClientMark({ name, colour, size = 26 }: { name: string; colour: GroupColour | string; size?: number }) {
  const shade = GROUP_SHADES[colour as GroupColour] ?? GROUP_SHADES.grey;
  return (
    <span className="sx-mark" aria-hidden="true" style={{ inlineSize: size, blockSize: size, fontSize: Math.round(size * 0.4), background: shade.title }}>
      {initials(name)}
    </span>
  );
}
/** The services a client buys, as small chips in the vocabulary's order. */
export function ServiceChips({ services, room = 16 }: { services: readonly string[]; room?: number }) {
  if (!services.length) return <span className="sx-none">No projects yet</span>;
  // As many as fit in one line (about `room` letters), then "+2" with the rest in its tooltip.
  const labels = services.map(serviceLabel);
  let used = 0;
  const fit = labels.filter((l, i) => {
    used += l.length;
    return i === 0 || used <= room;
  });
  const rest = labels.slice(fit.length);
  return (
    <span className="sx-chips" title={labels.join(", ")}>
      {fit.map((l) => (
        <span key={l} className="sx-chip">
          {l}
        </span>
      ))}
      {rest.length > 0 && (
        <span className="sx-chip sx-chip--more">
          +{rest.length}
          <span className="sr-only">: {rest.join(", ")}</span>
        </span>
      )}
    </span>
  );
}
/** Start to due as a timeline pill; with onChange it opens a small form for both dates. */
export function TimelineEdit({ start, due, today, done, colour, onChange, label = "Timeline" }: { start: string; due: string; today: string; done: boolean; colour: GroupColour; onChange?: (dates: { start: string; due: string }) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ start, due });
  const btn = useRef<HTMLButtonElement>(null);
  const inGrid = useInGrid();
  const id = useId();
  const pill = <TimelineCell start={start || due} end={due || start} today={today} done={done} colour={colour} />;
  if (!onChange) return pill;
  const wrong = !!draft.start && !!draft.due && draft.start > draft.due;
  const save = () => {
    if (wrong) return;
    setOpen(false);
    btn.current?.focus();
    if (draft.start !== start || draft.due !== due) onChange(draft);
  };
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="sx-tl"
        {...{ [EDIT_ATTR]: "" }}
        tabIndex={inGrid ? -1 : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${start || "no start"} to ${due || "no due date"}. Change the dates`}
        onClick={() => {
          setDraft({ start, due });
          setOpen((o) => !o);
        }}
      >
        {pill}
      </button>
      {open && (
        <Popover
          anchor={btn}
          label="Change the start and due dates"
          width={260}
          onClose={(refocus) => {
            setOpen(false);
            if (refocus) btn.current?.focus();
          }}
        >
          <form
            className="sx-dates"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <p className="st-pop__title">Start and due dates</p>
            <label htmlFor={`${id}-s`}>Start</label>
            <input id={`${id}-s`} type="date" value={draft.start} onChange={(e) => setDraft((d) => ({ ...d, start: e.target.value }))} />
            <label htmlFor={`${id}-d`}>Due</label>
            <input id={`${id}-d`} type="date" value={draft.due} aria-describedby={wrong ? `${id}-w` : undefined} onChange={(e) => setDraft((d) => ({ ...d, due: e.target.value }))} />
            {wrong && (
              <p id={`${id}-w`} className="sx-dates__wrong" role="alert">
                The due date is before the start.
              </p>
            )}
            <button type="submit" className="btn" data-variant="primary" data-size="small" disabled={wrong}>
              <span className="btn__label">Save the dates</span>
            </button>
          </form>
        </Popover>
      )}
    </>
  );
}
/** Whether the client sees an item in their portal: an eye and the words, never colour or an icon alone. */
export function ShowToClient({ value, onChange, title }: { value: boolean; onChange?: (v: boolean) => void; title: string }) {
  const inGrid = useInGrid();
  const words = (
    <>
      <Icon name={value ? "eye" : "users"} />
      <span>{value ? "Shown" : "Team only"}</span>
    </>
  );
  if (!onChange)
    return (
      <span className="sx-show" data-on={value || undefined}>
        {words}
      </span>
    );
  return (
    <button type="button" className="sx-show sx-show--edit" data-on={value || undefined} {...{ [EDIT_ATTR]: "" }} tabIndex={inGrid ? -1 : undefined} aria-pressed={value} aria-label={`Show "${title}" to the client in their portal: ${value ? "on" : "off"}`} onClick={() => onChange(!value)}>
      {words}
    </button>
  );
}
/** A page title that renames in place: Rename (or a click on the title) gives an input; Enter saves, Escape puts it back. */
export function InlineTitle({ value, onSave, canEdit, what }: { value: string; onSave: (v: string) => void; canEdit: boolean; what: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  if (!canEdit) return <h1 className="sx-title">{value}</h1>;
  if (editing) {
    const done = (save: boolean) => {
      // Once only: Enter or Escape, then the blur as the input goes.
      if (closing.current) return;
      closing.current = true;
      setEditing(false);
      const v = draft.trim();
      if (save && v && v !== value) onSave(v);
      requestAnimationFrame(() => back.current?.focus());
    };
    return (
      <h1 className="sx-title">
        <input
          ref={input}
          className="sx-title__input"
          value={draft}
          maxLength={120}
          aria-label={`The ${what}'s name`}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => done(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              done(true);
            } else if (e.key === "Escape") {
              e.preventDefault();
              setDraft(value);
              done(false);
            }
          }}
        />
      </h1>
    );
  }
  const start = () => {
    closing.current = false;
    setDraft(value);
    setEditing(true);
  };
  // The heading holds only the name; the Rename button sits beside it, so
  // the heading's text never includes "Rename this project". A click on the
  // name does the same for the mouse; keyboards use the button.
  return (
    <div className="sx-title-row">
      <h1 className="sx-title sx-title--edit" onClick={start}>
        {value}
      </h1>
      <button ref={back} type="button" className="icon-btn sx-title__rename" aria-label={`Rename this ${what}`} title={`Rename this ${what}`} onClick={start}>
        <Icon name="edit" />
      </button>
    </div>
  );
}
