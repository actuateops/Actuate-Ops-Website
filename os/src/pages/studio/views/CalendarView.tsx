// Calendar: a month from Monday to Sunday with each item on its due date,
// as a chip in its status colour; "+2 more" lists the rest of a full day.
// Previous, Today and Next change the month. Arrow keys move between days
// (Page Up and Page Down change the month), Enter goes to the day's first
// item. On phones the days show dots, with the month's items listed under
// the grid. The grid comes from monthGrid() in layout.ts.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { Button, ButtonLink } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { EmptyState, isOverdue, Popover } from "../ui/index.ts";
import { useBoard, type ItemView } from "../projects/data.ts";
import { boardOrder, fillOf, plural, statusOf, StatusTag, Under, useItemHref, Waiting } from "./common.tsx";
import { addDays, monthGrid, monthLabel, monthOf, placeOnDays, shiftMonth, type DayItems } from "./layout.ts";
const WEEKDAYS = [
  ["Mon", "Monday"],
  ["Tue", "Tuesday"],
  ["Wed", "Wednesday"],
  ["Thu", "Thursday"],
  ["Fri", "Friday"],
  ["Sat", "Saturday"],
  ["Sun", "Sunday"],
] as const;
const ROOM = 3;
export function CalendarView({ projectId }: { projectId: string }) {
  const board = useBoard(projectId);
  const href = useItemHref();
  const today = board.data?.today ?? "";
  const [picked, setPicked] = useState("");
  const [focusDay, setFocusDay] = useState("");
  const grid = useRef<HTMLTableElement>(null);
  const moveFocus = useRef(false);
  const month = picked || (today ? monthOf(today) : "");
  const g = useMemo(() => (month ? monthGrid(month, today) : null), [month, today]);
  const dated = useMemo(() => {
    if (!board.data) return [];
    const order = boardOrder(board.data.stages);
    return board.data.items.filter((i) => i.due).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : order(a, b)));
  }, [board.data]);
  const placed = useMemo(() => (g ? placeOnDays(g, dated, ROOM) : new Map<string, DayItems<ItemView>>()), [g, dated]);
  // After arrow keys or a new month, focus goes to the chosen day once it's drawn.
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-day="${focusDay}"]`)?.focus();
  }, [focusDay, month]);
  if (!board.data || !g) return <Waiting board={board} />;
  const d = board.data;
  const inMonth = dated.filter((i) => monthOf(i.due) === month);
  const current = g.weeks.flat().some((x) => x.date === focusDay) ? focusDay : g.weeks.flat().some((x) => x.date === today) ? today : `${month}-01`;
  const go = (n: number) => setPicked(shiftMonth(month, n));
  // The nearest month with something due, for "Nothing is due" months.
  const nextUp = dated.find((i) => i.due > `${month}-31`) ?? [...dated].reverse().find((i) => i.due < `${month}-01`);
  const focusOn = (date: string) => {
    moveFocus.current = true;
    setFocusDay(date);
    if (monthOf(date) !== month && !g.weeks.flat().some((x) => x.date === date)) setPicked(monthOf(date));
  };
  const onKey = (e: KeyboardEvent<HTMLTableCellElement>, date: string) => {
    if (e.target !== e.currentTarget) return;
    const wd = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -wd, End: 6 - wd };
    if (e.key in step) {
      e.preventDefault();
      focusOn(addDays(date, step[e.key]!));
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const m = shiftMonth(monthOf(date), e.key === "PageUp" ? -1 : 1);
      const day = Math.min(+date.slice(8, 10), monthGrid(m).weeks.flat().filter((x) => x.inMonth).length);
      moveFocus.current = true;
      setPicked(m);
      setFocusDay(`${m}-${String(day).padStart(2, "0")}`);
    } else if (e.key === "Enter" || e.key === " ") {
      const first = e.currentTarget.querySelector<HTMLElement>("a, button");
      if (first) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  const chip = (it: ItemView, inMenu = false) => {
    const f = fillOf(it.status);
    const late = isOverdue(it.due, today, it.status === "done");
    const words = statusOf(it.status).label;
    return (
      <Link to={href(it.id)} className="sv-chip" style={{ background: f.fill, color: f.text }} title={`${it.title} · ${words}${late ? " · overdue" : ""}`} data-late={late || undefined} data-opt={inMenu ? "" : undefined}>
        <span className="sv-chip__text">{it.title}</span>
        <span className="sr-only">
          , {words}
          {late ? ", overdue" : ""}
        </span>
      </Link>
    );
  };
  if (!dated.length)
    return (
      <>
        <EmptyState icon="calendar" title={d.items.length ? "No item has a due date yet" : "No items on this board yet"} action={<ButtonLink to={`/projects/${projectId}`}>Open the Table view</ButtonLink>}>
          <p>{d.items.length ? "Give items due dates in the Table view, and each one shows here on its day." : "Add items with due dates in the Table view, and each one shows here on its day."}</p>
        </EmptyState>
        <Under />
      </>
    );
  return (
    <div className="sv-calendar">
      <div className="sv-bar">
        <h3 className="sv-cal__month" id="sv-cal-month" aria-live="polite">
          {g.label}
        </h3>
        <div className="sv-bar__tools">
          <Button size="small" icon="chevronLeft" onClick={() => go(-1)}>
            Previous<span className="sr-only"> month</span>
          </Button>
          <Button size="small" onClick={() => setPicked(monthOf(today))} disabled={month === monthOf(today)}>
            Today
          </Button>
          <Button size="small" onClick={() => go(1)}>
            Next<span className="sr-only"> month</span>
            <Icon name="chevronRight" />
          </Button>
        </div>
      </div>
      <p className="sv-hint">
        Each item sits on its due date, in its status colour. {inMonth.length ? `${plural(inMonth.length, "item is", "items are")} due in ${g.label}.` : `Nothing is due in ${g.label}.`}
        {!inMonth.length && nextUp && (
          <>
            {" "}
            <button type="button" className="sv-linkbtn" onClick={() => setPicked(monthOf(nextUp.due))}>
              Go to {monthLabel(monthOf(nextUp.due))}
            </button>
          </>
        )}
      </p>
      <table className="sv-cal" ref={grid} aria-labelledby="sv-cal-month">
        <thead>
          <tr>
            {WEEKDAYS.map(([short, long]) => (
              <th key={short} scope="col" abbr={long}>
                {short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {g.weeks.map((w) => (
            <tr key={w[0]!.date}>
              {w.map((day, i) => {
                const here = placed.get(day.date);
                return (
                  <td key={day.date} data-day={day.date} data-out={!day.inMonth || undefined} data-today={day.today || undefined} data-weekend={day.weekend || undefined} tabIndex={day.date === current ? 0 : -1} onKeyDown={(e) => onKey(e, day.date)} onFocus={(e) => e.target === e.currentTarget && setFocusDay(day.date)}>
                    <span className="sv-cal__num">
                      <span aria-hidden="true">{day.day}</span>
                      <span className="sr-only">
                        {WEEKDAYS[i]![1]} {day.day} {monthLabel(monthOf(day.date))}
                        {day.today ? ", today" : ""}
                        {here ? `, ${plural(here.all.length, "item", "items")} due` : ""}
                      </span>
                    </span>
                    {here && (
                      <>
                        <ul className="sv-cal__chips">
                          {here.shown.map((it) => (
                            <li key={it.id}>{chip(it)}</li>
                          ))}
                        </ul>
                        {here.more > 0 && <More count={here.more} date={day.date} items={here.all} chip={chip} />}
                        <span className="sv-cal__dots" aria-hidden="true">
                          {here.all.slice(0, 4).map((it) => (
                            <span key={it.id} style={{ background: fillOf(it.status).fill }} />
                          ))}
                        </span>
                      </>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {inMonth.length > 0 && (
        <section className="sv-agenda" aria-label={`Due in ${g.label}`}>
          <h3>Due in {g.label}</h3>
          <ul>
            {inMonth.map((it) => (
              <li key={it.id}>
                <span className="sv-agenda__day">{+it.due.slice(8, 10)}</span>
                <Link to={href(it.id)}>{it.title}</Link>
                <StatusTag value={it.status} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <Under />
    </div>
  );
}
/** "+2 more": every item due that day, in a small list. */
function More({ count, date, items, chip }: { count: number; date: string; items: ItemView[]; chip: (it: ItemView, inMenu?: boolean) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btn} type="button" className="sv-cal__more" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        +{count} more<span className="sr-only"> due {date}</span>
      </button>
      {open && (
        <Popover
          anchor={btn}
          label={`Due on ${date}`}
          width={260}
          onClose={(back) => {
            setOpen(false);
            if (back) btn.current?.focus();
          }}
        >
          <p className="st-pop__title">{plural(items.length, "item", "items")} due</p>
          <ul className="sv-cal__all">
            {items.map((it) => (
              <li key={it.id}>{chip(it, true)}</li>
            ))}
          </ul>
        </Popover>
      )}
    </>
  );
}
