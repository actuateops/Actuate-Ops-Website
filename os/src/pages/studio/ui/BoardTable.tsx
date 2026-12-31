// A monday-style board: groups with a coloured strip and head, a sticky
// column header and a sticky first column, 38 px rows of cells built from
// the kit (status, people, dates, timeline, priority), an "+ Add item" row
// and a summary row per group, and row checkboxes for bulk actions.
//
// Keyboard: the board is one tab stop (a roving tabindex). Arrow keys move
// between cells, across groups too; Home/End go to the row's ends (with
// Ctrl or ⌘, the board's); Enter opens the cell's editor or the item;
// Escape closes an editor and puts focus back on its cell.
//
// On phones (under 700 px) each group becomes stacked cards (title, then
// the columns marked `phone`), so nothing scrolls sideways.
//
// Generic over the row type: the page passes its rows and its columns.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { GROUP_SHADES } from "../../../../shared/products/studio/colours.ts";
import type { GroupColour } from "../../../../shared/products/studio/vocab.ts";
import { GroupHeader } from "./GroupHeader.tsx";
import { EDIT_ATTR, InGrid } from "./grid.ts";
import { nextCell, type Cell } from "./logic.ts";
import { PHONE, useMedia } from "./useMedia.ts";

export interface BoardColumn<T> {
  key: string;
  label: string;
  /** Width in px. */
  width: number;
  render: (row: T) => ReactNode;
  /** What the group's summary row shows under this column (a status bar, a date span). */
  summary?: (rows: readonly T[]) => ReactNode;
  /** Shown on the phone cards. */
  phone?: boolean;
  /** A filled cell (status, priority): its colour runs edge to edge. */
  fill?: boolean;
}

export interface BoardGroup<T> {
  id: string;
  title: string;
  colour: GroupColour;
  rows: readonly T[];
  /** Extra controls in the group's head, after its count (a stage's menu). */
  actions?: ReactNode;
}

export interface BoardTableProps<T> {
  /** What the board is, for screen readers: "Website board". */
  label: string;
  groups: readonly BoardGroup<T>[];
  columns: readonly BoardColumn<T>[];
  titleOf: (row: T) => string;
  /** Shown before the title (a client's avatar). Decorative: the title says the name. */
  titleIcon?: (row: T) => ReactNode;
  /** The first column's heading. */
  titleLabel?: string;
  titleWidth?: number;
  /** Opens the item (the side panel). */
  onOpen?: (row: T) => void;
  /** The "+ Add item" row: called with the group and the typed title. */
  onAdd?: (groupId: string, title: string) => void;
  addLabel?: string;
  selected?: ReadonlySet<string>;
  /** Row checkboxes: called with the ids and whether they're now selected. */
  onSelect?: (ids: string[], on: boolean) => void;
  noun?: [string, string];
  /** The group titles' heading level (2 on a board page). */
  groupLevel?: 2 | 3 | 4;
  /**
   * Without it (the usual case), the group heads and column names stick to
   * the top of the page as it scrolls, and a board wider than its space
   * scrolls sideways on its own (then the first column sticks instead).
   * With it, the board scrolls inside this height, both ways.
   */
  maxHeight?: string;
}

const CHECK = 40;

export function BoardTable<T extends { id: string }>(props: BoardTableProps<T>) {
  const phone = useMedia(PHONE);
  const { groups, onSelect } = props;
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string) =>
    setCollapsed((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const base = useId();
  const groupOf = (g: BoardGroup<T>) => {
    const ids = g.rows.map((r) => r.id);
    const picked = ids.filter((id) => props.selected?.has(id)).length;
    const shade = GROUP_SHADES[g.colour];
    return { ids, picked, style: { "--g-strip": shade.strip, "--g-title": shade.title } as CSSProperties, bodyId: `${base}-${g.id}`, isCollapsed: collapsed.has(g.id) };
  };
  if (phone)
    return (
      <div className="st-board st-board--cards">
        {groups.map((g) => {
          const { style, bodyId, isCollapsed } = groupOf(g);
          return (
            <section key={g.id} className="st-mgroup" style={style} aria-label={g.title}>
              <GroupHeader title={g.title} colour={g.colour} count={g.rows.length} collapsed={isCollapsed} onToggle={() => toggle(g.id)} controls={bodyId} noun={props.noun} level={props.groupLevel}>
                {g.actions}
              </GroupHeader>
              {!isCollapsed && (
                <div id={bodyId}>
                  <ul className="st-cards">
                    {g.rows.map((row) => (
                      <li key={row.id} className="st-card" data-selected={props.selected?.has(row.id) || undefined}>
                        <div className="st-card__top">
                          {onSelect && <input type="checkbox" aria-label={`Select ${props.titleOf(row)}`} checked={!!props.selected?.has(row.id)} onChange={(e) => onSelect([row.id], e.target.checked)} />}
                          {props.onOpen ? (
                            <button type="button" className="st-card__title" onClick={() => props.onOpen!(row)}>
                              {props.titleIcon?.(row)}
                              {props.titleOf(row)}
                            </button>
                          ) : (
                            <p className="st-card__title">
                              {props.titleIcon?.(row)}
                              {props.titleOf(row)}
                            </p>
                          )}
                        </div>
                        <dl className="st-card__fields">
                          {props.columns
                            .filter((c) => c.phone)
                            .map((c) => (
                              <div key={c.key} className="st-card__field" data-fill={c.fill || undefined}>
                                <dt>{c.label}</dt>
                                <dd>{c.render(row)}</dd>
                              </div>
                            ))}
                        </dl>
                      </li>
                    ))}
                  </ul>
                  {props.onAdd && <AddItem group={g} onAdd={props.onAdd} label={props.addLabel} />}
                  {props.columns
                    .filter((c) => c.summary && c.phone)
                    .map((c) => (
                      <div key={c.key} className="st-card__summary">
                        <span>{c.label}</span>
                        {c.summary!(g.rows)}
                      </div>
                    ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  return <Grid {...props} collapsed={collapsed} toggle={toggle} groupOf={groupOf} />;
}

function Grid<T extends { id: string }>({ label, groups, columns, titleOf, titleIcon, titleLabel = "Item", titleWidth = 300, onOpen, onAdd, addLabel, selected, onSelect, noun, groupLevel, maxHeight, collapsed, toggle, groupOf }: BoardTableProps<T> & { collapsed: ReadonlySet<string>; toggle: (id: string) => void; groupOf: (g: BoardGroup<T>) => { ids: string[]; picked: number; style: CSSProperties; bodyId: string; isCollapsed: boolean } }) {
  const lead = onSelect ? 1 : 0;
  const cols = lead + 1 + columns.length;
  const [active, setActive] = useState<Cell>({ row: 0, col: lead });
  const root = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const flatCount = useMemo(() => groups.reduce((n, g) => n + (collapsed.has(g.id) ? 0 : g.rows.length), 0), [groups, collapsed]);
  const at: Cell = { row: Math.max(0, Math.min(active.row, flatCount - 1)), col: Math.min(active.col, cols - 1) };
  const width = (onSelect ? CHECK : 0) + titleWidth + columns.reduce((a, c) => a + c.width, 0);
  // Wider than its space: scroll sideways inside the board (headers then stop sticking to the page).
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || maxHeight) return;
    const check = () => setWide(el.scrollWidth > el.clientWidth + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [maxHeight, width, flatCount]);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    root.current?.querySelector<HTMLElement>(`[data-r="${at.row}"][data-c="${at.col}"]`)?.focus({ preventScroll: false });
  });
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    const cell = t.closest<HTMLElement>("[data-r]");
    if (!cell || t.closest(".st-pop")) return;
    if ((t.tagName === "INPUT" && (t as HTMLInputElement).type !== "checkbox") || t.tagName === "SELECT" || t.tagName === "TEXTAREA") return;
    const here = { row: Number(cell.dataset.r), col: Number(cell.dataset.c) };
    if (e.key === "Enter" || e.key === " " || e.key === "F2") {
      if (t !== cell) return;
      const control = cell.querySelector<HTMLElement>(`[${EDIT_ATTR}]`) ?? cell.querySelector<HTMLElement>('input[type="checkbox"]');
      if (!control) return;
      e.preventDefault();
      control.click();
      return;
    }
    const next = nextCell(here, e.key, flatCount, cols, { ctrl: e.ctrlKey || e.metaKey });
    if (!next) return;
    e.preventDefault();
    moved.current = true;
    setActive(next);
  };
  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>("[data-r]");
    if (!cell) return;
    const r = Number(cell.dataset.r);
    const c = Number(cell.dataset.c);
    if (r !== active.row || c !== active.col) setActive({ row: r, col: c });
  };
  const cell = (r: number, c: number) => ({ role: "gridcell", "data-r": r, "data-c": c, tabIndex: r === at.row && c === at.col ? 0 : -1 });
  let r = -1;
  return (
    <div ref={root} className="st-board" data-wide={wide || undefined} data-scroll={maxHeight ? true : undefined} style={maxHeight ? { maxBlockSize: maxHeight } : undefined} onKeyDown={onKey} onFocus={onFocus}>
      {groups.map((g) => {
        const { ids, picked, style, bodyId, isCollapsed } = groupOf(g);
        return (
          <section key={g.id} className="st-group" style={style} aria-label={g.title}>
            <GroupHeader title={g.title} colour={g.colour} count={g.rows.length} collapsed={isCollapsed} onToggle={() => toggle(g.id)} controls={bodyId} noun={noun} level={groupLevel}>
              {g.actions}
            </GroupHeader>
            {!isCollapsed && (
              <table id={bodyId} className="st-table" role="grid" aria-label={`${label}: ${g.title}`} style={{ inlineSize: width }}>
                <colgroup>
                  {onSelect && <col style={{ inlineSize: CHECK }} />}
                  <col style={{ inlineSize: titleWidth }} />
                  {columns.map((c) => (
                    <col key={c.key} style={{ inlineSize: c.width }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    {onSelect && (
                      <th scope="col" className="st-c-check">
                        <input type="checkbox" aria-label={`Select every item in ${g.title}`} disabled={!ids.length} checked={ids.length > 0 && picked === ids.length} ref={(el) => void (el && (el.indeterminate = picked > 0 && picked < ids.length))} onChange={(e) => onSelect(ids, e.target.checked)} />
                      </th>
                    )}
                    <th scope="col" className="st-c-title" data-lead={!onSelect || undefined}>
                      {titleLabel}
                    </th>
                    {columns.map((c) => (
                      <th key={c.key} scope="col" data-center={c.fill || undefined}>
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((row) => {
                    r += 1;
                    const on = !!selected?.has(row.id);
                    const title = titleOf(row);
                    return (
                      <tr key={row.id} aria-selected={onSelect ? on : undefined}>
                        {onSelect && (
                          <td {...cell(r, 0)} className="st-c-check">
                            <input type="checkbox" tabIndex={-1} aria-label={`Select ${title}`} checked={on} onChange={(e) => onSelect([row.id], e.target.checked)} />
                          </td>
                        )}
                        <td {...cell(r, lead)} className="st-c-title" data-lead={!onSelect || undefined}>
                          {onOpen ? (
                            <button type="button" className="st-title" tabIndex={-1} {...{ [EDIT_ATTR]: "" }} onClick={() => onOpen(row)}>
                              {titleIcon?.(row)}
                              <span className="st-title__text">{title}</span>
                              <span className="st-title__open" aria-hidden="true">
                                Open
                              </span>
                            </button>
                          ) : (
                            <span className="st-title">
                              {titleIcon?.(row)}
                              <span className="st-title__text">{title}</span>
                            </span>
                          )}
                        </td>
                        {columns.map((c, i) => (
                          <td key={c.key} {...cell(r, lead + 1 + i)} data-fill={c.fill || undefined}>
                            <InGrid.Provider value={true}>{c.render(row)}</InGrid.Provider>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  {onAdd && (
                    <tr className="st-add">
                      {onSelect && <td className="st-c-check" />}
                      <td className="st-c-title" data-lead={!onSelect || undefined} colSpan={1 + columns.length}>
                        <AddItem group={g} onAdd={onAdd} label={addLabel} />
                      </td>
                    </tr>
                  )}
                  {columns.some((c) => c.summary) && (
                    <tr className="st-sum">
                      {onSelect && <td className="st-c-check" />}
                      <td className="st-c-title" data-lead={!onSelect || undefined}>
                        <span className="sr-only">Summary of {g.title}</span>
                      </td>
                      {columns.map((c) => (
                        <td key={c.key}>{c.summary?.(g.rows)}</td>
                      ))}
                    </tr>
                  )}
                </tfoot>
              </table>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** "+ Add item": type a title, Enter adds it to the group, Escape clears. */
function AddItem<T>({ group, onAdd, label = "+ Add item" }: { group: BoardGroup<T>; onAdd: (groupId: string, title: string) => void; label?: string }) {
  const [text, setText] = useState("");
  return (
    <input
      className="st-additem"
      type="text"
      value={text}
      placeholder={label}
      aria-label={`Add an item to ${group.title}: type its title, then press Enter`}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && text.trim()) {
          e.preventDefault();
          onAdd(group.id, text.trim());
          setText("");
        } else if (e.key === "Escape") {
          setText("");
          e.currentTarget.blur();
        }
      }}
    />
  );
}
