// Inputs for every field type in the record model. Money is typed in rupees
// and kept in paise; dates are the browser's own pickers; references search
// the records they point at.

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { FieldDef, Option } from "../../shared/schema.ts";
import { optionLabel } from "../../shared/schema.ts";
import { parseRupees, rupeesInput } from "../../shared/format.ts";
import { entity as entityDef } from "../../shared/entities.ts";
import { useList, useRec, useTeam } from "../lib/data.ts";
import { Icon } from "./Icons.tsx";

export function Field({ label, hint, error, required, children, id, wide }: { label: ReactNode; hint?: ReactNode; error?: string | null; required?: boolean; children: ReactNode; id: string; wide?: boolean }) {
  return (
    <div className="field" data-wide={wide || undefined} data-error={error ? true : undefined}>
      <label htmlFor={id} className="field__label">
        {label}
        {required && <span className="field__req"> (needed)</span>}
      </label>
      {children}
      {hint && !error && (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field__error" id={`${id}-err`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const describedBy = (id: string, f: FieldDef, error?: string | null) => (error ? `${id}-err` : f.hint ? `${id}-hint` : undefined);

export function MoneyInput({ id, value, onChange, invalid, placeholder, describedBy: db }: { id: string; value: number | null | undefined; onChange: (v: number | null) => void; invalid?: boolean; placeholder?: string; describedBy?: string }) {
  const [text, setText] = useState(rupeesInput(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setText(rupeesInput(value));
    }
  }, [value]);
  return (
    <span className="money-input" data-invalid={invalid || undefined}>
      <span aria-hidden="true">₹</span>
      <input
        id={id}
        inputMode="decimal"
        value={text}
        placeholder={placeholder ?? "0"}
        aria-invalid={invalid || undefined}
        aria-describedby={db}
        onChange={(e) => {
          setText(e.target.value);
          const p = parseRupees(e.target.value);
          last.current = p;
          onChange(p);
        }}
      />
    </span>
  );
}

export function Select({ id, value, options, onChange, required, placeholder = "Choose…", describedBy: db }: { id: string; value: string; options: Option[]; onChange: (v: string) => void; required?: boolean; placeholder?: string; describedBy?: string }) {
  return (
    <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-describedby={db} required={required}>
      {(!required || !value) && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function Tags({ id, value, onChange }: { id: string; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");
  const add = () => {
    const t = text.trim().replace(/,$/, "");
    if (t && !value.includes(t)) onChange([...value, t]);
    setText("");
  };
  return (
    <div className="tags">
      {value.map((t) => (
        <span key={t} className="tag">
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))}>
            <Icon name="close" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={text}
        placeholder={value.length ? "Add another" : "Type and press Enter"}
        onChange={(e) => (e.target.value.endsWith(",") ? (setText(e.target.value.slice(0, -1)), setTimeout(add)) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          } else if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={add}
      />
    </div>
  );
}

function Multi({ id, value, options, onChange }: { id: string; value: string[]; options: Option[]; onChange: (v: string[]) => void }) {
  return (
    <div className="chips" role="group" id={id}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" className="chip" aria-pressed={on} onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}>
            {on && <Icon name="check" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Search and pick a record (a patient, a client, a vendor). */
export function RefPicker({ id, entity, value, onChange, placeholder, params, describedBy: db, autoFocus }: { id: string; entity: string; value: string; onChange: (id: string, title: string) => void; placeholder?: string; params?: Record<string, string>; describedBy?: string; autoFocus?: boolean }) {
  const def = entityDef(entity);
  const chosen = useRec(entity, value || null);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const list = useList(entity, { q: text, limit: 8, ...params }, open);
  const listId = useId();
  const items = list.data?.items ?? [];
  useEffect(() => setActive(0), [text]);
  const pick = (i: number) => {
    const r = items[i];
    if (!r) return;
    onChange(r.id, r.title);
    setText("");
    setOpen(false);
  };
  return (
    <div className="ref">
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && items[active] ? `${listId}-${active}` : undefined}
        aria-describedby={db}
        autoComplete="off"
        autoFocus={autoFocus}
        value={open ? text : (chosen.data?.title ?? (value ? "…" : ""))}
        placeholder={placeholder ?? `Search ${def?.plural.toLowerCase() ?? ""}`}
        onFocus={() => setOpen(true)}
        onChange={(e) => (setText(e.target.value), setOpen(true))}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") (e.preventDefault(), setOpen(true), setActive((a) => Math.min(items.length - 1, a + 1)));
          else if (e.key === "ArrowUp") (e.preventDefault(), setActive((a) => Math.max(0, a - 1)));
          else if (e.key === "Enter" && open) (e.preventDefault(), pick(active));
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {value && !open && (
        <button type="button" className="ref__clear" aria-label="Clear" onClick={() => onChange("", "")}>
          <Icon name="close" />
        </button>
      )}
      {open && (
        <ul id={listId} role="listbox" className="ref__list">
          {list.isLoading && <li className="ref__note">Searching…</li>}
          {!list.isLoading && !items.length && <li className="ref__note">{text ? `No ${def?.plural.toLowerCase() ?? "matches"} match "${text}".` : "Type to search."}</li>}
          {items.map((r, i) => (
            <li key={r.id} id={`${listId}-${i}`} role="option" aria-selected={i === active} className="ref__item" onMouseDown={(e) => (e.preventDefault(), pick(i))} onMouseEnter={() => setActive(i)}>
              <span>{r.title || "(no name)"}</span>
              {refDetail(entity, r.data as Record<string, unknown>) && <span className="ref__detail">{refDetail(entity, r.data as Record<string, unknown>)}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function refDetail(entity: string, d: Record<string, unknown>): string {
  const bits = [d.code, d.phone, d.category, d.city, d.pan].filter((x): x is string => typeof x === "string" && !!x);
  if (entity === "vendor" && typeof d.category === "string") return [optionLabel(entityDef("vendor")?.fields.find((f) => f.key === "category")?.options, d.category), d.city].filter(Boolean).join(" · ");
  return bits.slice(0, 2).join(" · ");
}

export function UserSelect({ id, value, onChange, describedBy: db, placeholder = "Nobody yet" }: { id: string; value: string; onChange: (v: string) => void; describedBy?: string; placeholder?: string }) {
  const team = useTeam();
  const users = (team.data?.users ?? []).filter((u) => u.status !== "disabled" || u.id === value);
  return (
    <select id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value)} aria-describedby={db}>
      <option value="">{placeholder}</option>
      {users.map((u) => (
        <option key={u.id} value={u.id}>
          {u.name}
        </option>
      ))}
    </select>
  );
}

/** Rows with their own columns (invoice items, medicines, functions), compact. */
export function ItemsEditor({ f, value, onChange, error }: { f: FieldDef; value: Record<string, unknown>[]; onChange: (v: Record<string, unknown>[]) => void; error?: string | null }) {
  const cols = (f.columns ?? []).filter((c) => !c.hidden);
  const blank = () => Object.fromEntries([["id", Math.random().toString(36).slice(2, 12)], ...cols.map((c) => [c.key, c.default ?? (c.type === "boolean" ? false : ["money", "number", "percent"].includes(c.type) ? null : "")])]);
  const set = (i: number, k: string, v: unknown) => onChange(value.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
  const base = useId();
  return (
    <div className="items" data-error={error ? true : undefined}>
      {value.length > 0 && (
        <div className="items__table" role="table" aria-label={f.label}>
          <div className="items__row items__head" role="row" style={{ ["--cols" as string]: cols.map((c) => colWidth(c)).join(" ") }}>
            {cols.map((c) => (
              <span key={c.key} role="columnheader">
                {c.label}
              </span>
            ))}
            <span aria-hidden="true" />
          </div>
          {value.map((row, i) => (
            <div key={String(row.id ?? i)} className="items__row" role="row" style={{ ["--cols" as string]: cols.map((c) => colWidth(c)).join(" ") }}>
              {cols.map((c) => (
                <span key={c.key} role="cell" data-label={c.label}>
                  <CellInput c={c} id={`${base}-${i}-${c.key}`} value={row[c.key]} onChange={(v) => set(i, c.key, v)} label={`${c.label}, row ${i + 1}`} />
                </span>
              ))}
              <button type="button" className="items__remove" aria-label={`Remove row ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
                <Icon name="close" />
              </button>
            </div>
          ))}
        </div>
      )}
      <button type="button" className="btn" data-variant="quiet" data-size="small" onClick={() => onChange([...value, blank()])}>
        <span className="btn__label">
          <Icon name="plus" />
          Add {value.length ? "another" : "a row"}
        </span>
      </button>
    </div>
  );
}

const colWidth = (c: FieldDef) => (["desc", "drug", "name", "text", "item"].includes(c.key) ? "minmax(10rem, 3fr)" : c.type === "money" ? "minmax(6.5rem, 1.2fr)" : c.type === "boolean" ? "4rem" : ["qty", "tax", "days", "visit"].includes(c.key) ? "minmax(4rem, .7fr)" : "minmax(6rem, 1fr)");

function CellInput({ c, id, value, onChange, label }: { c: FieldDef; id: string; value: unknown; onChange: (v: unknown) => void; label: string }) {
  if (c.type === "money") return <MoneyInput id={id} value={value as number | null} onChange={onChange} />;
  if (c.type === "boolean") return <input id={id} type="checkbox" aria-label={label} checked={value === true} onChange={(e) => onChange(e.target.checked)} />;
  if (c.type === "select") return <Select id={id} value={String(value ?? "")} options={c.options ?? []} onChange={onChange} required={c.required} />;
  if (c.type === "ref" && c.ref) return <RefPicker id={id} entity={c.ref} value={String(value ?? "")} onChange={(v) => onChange(v)} />;
  if (["number", "percent"].includes(c.type)) return <input id={id} aria-label={label} inputMode="decimal" value={value === null || value === undefined ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />;
  if (c.type === "date") return <input id={id} aria-label={label} type="date" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
  if (c.type === "time") return <input id={id} aria-label={label} type="time" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
  return <input id={id} aria-label={label} value={String(value ?? "")} maxLength={c.max} onChange={(e) => onChange(e.target.value)} />;
}

/** The right input for a field. */
export function FieldInput({ f, value, onChange, error }: { f: FieldDef; value: unknown; onChange: (v: unknown) => void; error?: string | null }) {
  const id = useId();
  const db = describedBy(id, f, error);
  const common = { id, "aria-invalid": error ? true : undefined, "aria-describedby": db } as const;
  const input = (() => {
    switch (f.type) {
      case "textarea":
        return <textarea {...common} rows={f.max && f.max > 8000 ? 8 : 3} value={String(value ?? "")} placeholder={f.placeholder} maxLength={f.max} onChange={(e) => onChange(e.target.value)} />;
      case "money":
        return <MoneyInput id={id} value={value as number | null} onChange={onChange} invalid={!!error} describedBy={db} placeholder={f.placeholder} />;
      case "number":
      case "percent":
        return (
          <span className={f.type === "percent" ? "suffix-input" : undefined}>
            <input {...common} inputMode="decimal" value={value === null || value === undefined ? "" : String(value)} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value.replace(/,/g, "")))} />
            {f.type === "percent" && <span aria-hidden="true">%</span>}
          </span>
        );
      case "date":
        return <input {...common} type="date" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
      case "time":
        return <input {...common} type="time" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
      case "datetime":
        return <input {...common} type="datetime-local" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
      case "select":
        return <Select id={id} value={String(value ?? "")} options={f.options ?? []} onChange={onChange} required={f.required} describedBy={db} />;
      case "multiselect":
        return <Multi id={id} value={(value as string[]) ?? []} options={f.options ?? []} onChange={onChange} />;
      case "tags":
        return <Tags id={id} value={(value as string[]) ?? []} onChange={onChange} />;
      case "boolean":
        return (
          <label className="check">
            <input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} aria-describedby={db} />
            <span>{f.label}</span>
          </label>
        );
      case "colour":
        return (
          <span className="colour-input">
            <input type="color" aria-label={`${f.label}: pick`} value={String(value || "#2563eb")} onChange={(e) => onChange(e.target.value)} />
            <input {...common} value={String(value ?? "")} maxLength={7} onChange={(e) => onChange(e.target.value)} />
          </span>
        );
      case "ref":
        return <RefPicker id={id} entity={f.ref!} value={String(value ?? "")} onChange={(v) => onChange(v)} describedBy={db} />;
      case "user":
        return <UserSelect id={id} value={String(value ?? "")} onChange={onChange} describedBy={db} />;
      case "phone":
        return <input {...common} type="tel" inputMode="tel" autoComplete="tel" value={String(value ?? "")} placeholder={f.placeholder ?? "98450 12345"} onChange={(e) => onChange(e.target.value)} />;
      case "email":
        return <input {...common} type="email" autoComplete="email" value={String(value ?? "")} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />;
      default:
        return <input {...common} value={String(value ?? "")} placeholder={f.placeholder} maxLength={f.max} onChange={(e) => onChange(e.target.value)} />;
    }
  })();
  if (f.type === "items") {
    return (
      <Field label={f.label} hint={f.hint} error={error} id={id} wide>
        <ItemsEditor f={f} value={(value as Record<string, unknown>[]) ?? []} onChange={onChange} error={error} />
      </Field>
    );
  }
  if (f.type === "boolean") {
    return (
      <div className="field" data-wide={f.wide || undefined}>
        {input}
        {f.hint && <p className="field__hint" id={`${id}-hint`}>{f.hint}</p>}
        {error && <p className="field__error" id={`${id}-err`} role="alert">{error}</p>}
      </div>
    );
  }
  return (
    <Field label={f.label} hint={f.hint} error={error} required={f.required} id={id} wide={f.wide || f.type === "textarea" || f.type === "multiselect"}>
      {input}
    </Field>
  );
}
