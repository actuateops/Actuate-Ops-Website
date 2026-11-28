// The small pieces every screen is built from. Buttons keep their size
// while they work (the label stays; a spinner sits over it), so nothing
// jumps when a state changes.

import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router";
import type { Option, Tone } from "../../shared/schema.ts";
import { optionLabel, optionTone } from "../../shared/schema.ts";
import { money, moneyShort } from "../../shared/format.ts";
import { ApiError } from "../lib/api.ts";
import { Icon, type IconName } from "./Icons.tsx";
import { useToast } from "./Toast.tsx";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet" | "danger" | "link";
  size?: "small" | "normal";
  icon?: IconName;
  busy?: boolean;
};

export function Button({ variant = "secondary", size = "normal", icon, busy, children, className, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button {...rest} type={type} className={`btn${className ? ` ${className}` : ""}`} data-variant={variant} data-size={size} aria-busy={busy || undefined} disabled={disabled || busy}>
      <span className="btn__label">
        {icon && <Icon name={icon} />}
        {children}
      </span>
      {busy && <span className="btn__spin" aria-hidden="true" />}
    </button>
  );
}

export function ButtonLink({ to, variant = "secondary", icon, children, size = "normal", describedBy, target }: { to: string; variant?: ButtonProps["variant"]; icon?: IconName; children: ReactNode; size?: "small" | "normal"; describedBy?: string; target?: string }) {
  return (
    <Link to={to} className="btn" data-variant={variant} data-size={size} aria-describedby={describedBy} target={target} rel={target === "_blank" ? "noopener" : undefined}>
      <span className="btn__label">
        {icon && <Icon name={icon} />}
        {children}
      </span>
    </Link>
  );
}

export function Badge({ tone = "neutral", children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className="badge" data-tone={tone}>
      {dot && <span className="badge__dot" aria-hidden="true" />}
      {children}
    </span>
  );
}

/** A status from an entity's list of statuses, in its colour. */
export function Status({ options, value }: { options: Option[] | undefined; value: unknown }) {
  if (!value) return null;
  return (
    <Badge tone={optionTone(options, value)} dot>
      {optionLabel(options, value)}
    </Badge>
  );
}

export function PageHead({ title, sub, actions, back, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; back?: { to: string; label: string }; children?: ReactNode }) {
  return (
    <header className="page-head">
      {back && (
        <Link to={back.to} className="page-head__back">
          <Icon name="chevronLeft" />
          {back.label}
        </Link>
      )}
      <div className="page-head__row">
        <div className="page-head__titles">
          <h1 tabIndex={-1}>{title}</h1>
          {sub && <p className="page-head__sub">{sub}</p>}
        </div>
        {actions && <div className="page-head__actions">{actions}</div>}
      </div>
      {children}
    </header>
  );
}

export function Card({ title, sub, actions, children, className, pad = true, id }: { title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean; id?: string }) {
  return (
    <section className={`card${className ? ` ${className}` : ""}`} data-pad={pad || undefined} id={id}>
      {(title || actions) && (
        <header className="card__head">
          <div>
            {title && <h2 className="card__title">{title}</h2>}
            {sub && <p className="card__sub">{sub}</p>}
          </div>
          {actions && <div className="card__actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, detail, tone, to }: { label: string; value: ReactNode; detail?: ReactNode; tone?: Tone; to?: string }) {
  const body = (
    <>
      <p className="stat__label">{label}</p>
      <p className="stat__value">{value}</p>
      {detail && <p className="stat__detail">{detail}</p>}
    </>
  );
  return to ? (
    <Link to={to} className="stat stat--link" data-tone={tone}>
      {body}
    </Link>
  ) : (
    <div className="stat" data-tone={tone}>
      {body}
    </div>
  );
}

/** Stats in rows that always fill: 2, 3, 4, 6 or 8 at a time, never one alone. */
export function StatGrid({ children, count }: { children: ReactNode; count: number }) {
  const cols = count <= 4 ? count : count % 3 === 0 ? 3 : 4;
  return (
    <div className="stat-grid" style={{ ["--cols" as string]: cols }} data-odd={count % 2 === 1 || undefined}>
      {children}
    </div>
  );
}

export function Empty({ icon = "layers", title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty__icon">
        <Icon name={icon} />
      </span>
      <p className="empty__title">{title}</p>
      {children && <div className="empty__text">{children}</div>}
      {action && <div className="empty__action">{action}</div>}
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <p className="loading" role="status">
      <span className="loading__dot" aria-hidden="true" />
      {label}…
    </p>
  );
}

export function ErrorNote({ error, retry }: { error: unknown; retry?: () => void }) {
  const message = error instanceof ApiError || error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div className="note" data-tone="bad" role="alert">
      <Icon name="alert" />
      <p>{message}</p>
      {retry && (
        <Button size="small" variant="quiet" onClick={retry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Note({ tone = "info", icon, children }: { tone?: Tone; icon?: IconName; children: ReactNode }) {
  return (
    <div className="note" data-tone={tone}>
      <Icon name={icon ?? (tone === "bad" || tone === "warn" ? "alert" : "help")} />
      <div>{children}</div>
    </div>
  );
}

/**
 * A utility control with a visible line saying why and when to use it,
 * tied to the control for screen readers.
 */
export function Explained({ why, children }: { why: ReactNode; children: (describedBy: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="explained">
      {children(id)}
      <p id={id} className="explained__why">
        {why}
      </p>
    </div>
  );
}

/** A small copy icon beside a code or link. */
export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const toast = useToast();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1500);
    return () => clearTimeout(t);
  }, [done]);
  return (
    <button
      type="button"
      className="copy"
      aria-label={label}
      title={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          toast("Copied");
        } catch {
          toast("Couldn't copy. Select the text and copy it instead.", "error");
        }
      }}
    >
      <Icon name={done ? "check" : "copy"} />
    </button>
  );
}

export function Money({ value, short, muted }: { value: number | null | undefined; short?: boolean; muted?: boolean }) {
  return <span className={`num${muted ? " muted" : ""}`}>{short ? moneyShort(value) : money(value)}</span>;
}

/** A brand's mark: an acronym like "MRA" as it is, otherwise initials. */
export const brandLetters = (b: { short: string; name: string }) => (/^[A-Z0-9&]{2,3}$/.test(b.short.trim()) ? b.short.trim() : undefined);

export function Avatar({ name, colour, size = 32, letters: given }: { name: string; colour?: string; size?: number; letters?: string }) {
  const letters = given ?? name
    .replace(/^(dr|ca|mr|mrs|ms)\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * (letters.length > 2 ? 0.32 : 0.4), background: colour }} aria-hidden="true">
      {letters || "?"}
    </span>
  );
}

/** Folded-away detail: "More details". */
export function More({ label = "More details", children, open: initial = false }: { label?: string; children: ReactNode; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  const id = useId();
  return (
    <div className="more" data-open={open || undefined}>
      <button type="button" className="more__toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <Icon name="chevronDown" />
        {open ? "Fewer details" : label}
      </button>
      <div id={id} hidden={!open} className="more__body">
        {open && children}
      </div>
    </div>
  );
}

export function KeyValues({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="kv">
      {items
        .filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== false)
        .map(([k, v], i) => (
          <div key={i} className="kv__row">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
    </dl>
  );
}

/** One choice from a few, as a row of buttons. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode; count?: number }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="seg__item" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count !== undefined && <span className="seg__count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder = "Search", label = "Search" }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string }) {
  return (
    <label className="search-box">
      <Icon name="search" />
      <span className="sr-only">{label}</span>
      <input type="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

/** A table that becomes stacked cards on a phone. Rows can open something. */
export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  align?: "end";
  /** Hidden on narrow screens. */
  wide?: boolean;
  width?: string;
}

export function Table<T extends { id: string }>({ rows, columns, onOpen, to, empty, caption }: { rows: T[]; columns: Column<T>[]; onOpen?: (row: T) => void; to?: (row: T) => string; empty?: ReactNode; caption?: string }) {
  if (!rows.length) return <>{empty ?? <p className="muted">Nothing here yet.</p>}</>;
  return (
    <div className="table-wrap">
      <table className="table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" data-align={c.align} data-wide={c.wide || undefined} style={c.width ? { width: c.width } : undefined}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-click={onOpen || to ? true : undefined} onClick={onOpen ? () => onOpen(r) : undefined}>
              {columns.map((c, i) => (
                <td key={c.key} data-align={c.align} data-wide={c.wide || undefined} data-label={c.label}>
                  <span className="table__cell">
                    {i === 0 && to ? (
                      <Link to={to(r)} className="table__link">
                        {c.render(r)}
                      </Link>
                    ) : i === 0 && onOpen ? (
                      <button type="button" className="table__link" onClick={(e) => (e.stopPropagation(), onOpen(r))}>
                        {c.render(r)}
                      </button>
                    ) : (
                      c.render(r)
                    )}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="toolbar">{children}</div>;
}

export function Pager({ total, limit, offset, onChange }: { total: number; limit: number; offset: number; onChange: (offset: number) => void }) {
  if (total <= limit) return null;
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.ceil(total / limit);
  return (
    <nav className="pager" aria-label="Pages">
      <Button size="small" icon="chevronLeft" disabled={page <= 1} onClick={() => onChange(Math.max(0, offset - limit))}>
        Previous
      </Button>
      <span className="muted">
        Page {page} of {pages}
      </span>
      <Button size="small" disabled={page >= pages} onClick={() => onChange(offset + limit)}>
        Next
        <Icon name="chevronRight" />
      </Button>
    </nav>
  );
}

/** Progress as a bar with its numbers beside it. */
export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <span className="progress__bar" style={{ inlineSize: `${pct}%` }} />
    </div>
  );
}

export function HelpButton({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="help">
      <button type="button" className="help__btn" aria-expanded={open} aria-controls={id} aria-label={`Help: ${title}`} onClick={() => setOpen((o) => !o)}>
        <Icon name="help" />
      </button>
      {open && (
        <div id={id} className="help__pop" role="note">
          <p className="help__title">{title}</p>
          {children}
        </div>
      )}
    </span>
  );
}
