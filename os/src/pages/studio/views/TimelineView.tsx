// Timeline: the items with dates as bars from start to due, in their
// status colour and labelled, in rows grouped by stage, over a day grid
// with month and week headers that scrolls sideways. A red line marks
// today; Week and Month change the zoom; "Today" scrolls back to it. Items
// with no dates are listed under the grid as Unscheduled. Up and down
// arrows move between items, left and right scroll a week. The layout is
// worked out by timelineLayout() in layout.ts.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { Button, ButtonLink } from "../../../components/ui.tsx";
import { GROUP_SHADES } from "../../../../shared/products/studio/colours.ts";
import { EmptyState, timelineLabel, useMedia } from "../ui/index.ts";
import { useBoard } from "../projects/data.ts";
import { arrowMove, boardOrder, fillOf, plural, StageChip, statusOf, StatusTag, Under, useItemHref, Waiting } from "./common.tsx";
import { timelineLayout, type Zoom } from "./layout.ts";
export function TimelineView({ projectId }: { projectId: string }) {
  const board = useBoard(projectId);
  const href = useItemHref();
  const [zoom, setZoom] = useState<Zoom>("week");
  const scroller = useRef<HTMLDivElement>(null);
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const d = board.data;
  const L = useMemo(() => (d ? timelineLayout([...d.items].sort(boardOrder(d.stages)), d.stages, d.today, zoom) : null), [d, zoom]);
  const toToday = (smooth: boolean) => {
    const el = scroller.current;
    if (!el || !L) return;
    const left = el.querySelector<HTMLElement>(".sv-tl__corner")?.offsetWidth ?? 0;
    el.scrollTo({ left: Math.max(0, L.todayX - (el.clientWidth - left) / 3), behavior: smooth && !still ? "smooth" : "auto" });
  };
  // Open at today, and come back to it when the zoom changes.
  useEffect(() => {
    toToday(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L?.todayX, zoom, !!L?.groups.length]);
  if (!d || !L) return <Waiting board={board} />;
  const table = <ButtonLink to={`/projects/${projectId}`}>Open the Table view</ButtonLink>;
  const stageOf = new Map(d.stages.map((s) => [s.id, s]));
  let row = 0;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (!t.matches("[data-nav]")) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      scroller.current?.scrollBy({ left: (e.key === "ArrowLeft" ? -7 : 7) * L.dayWidth, behavior: still ? "auto" : "smooth" });
    } else if (arrowMove(scroller.current, t, e.key)) e.preventDefault();
  };
  return (
    <div className="sv-timeline">
      <div className="sv-bar">
        <p className="sv-hint">Each bar runs from an item&apos;s start date to its due date, in its status colour. Open an item to change its dates.</p>
        <div className="sv-bar__tools">
          <div className="sv-seg" role="group" aria-label="Zoom">
            {(["week", "month"] as const).map((z) => (
              <button key={z} type="button" aria-pressed={zoom === z} onClick={() => setZoom(z)}>
                {z === "week" ? "Week" : "Month"}
              </button>
            ))}
          </div>
          <Button size="small" onClick={() => toToday(true)} disabled={!L.groups.length}>
            Today
          </Button>
        </div>
      </div>
      {!d.items.length ? (
        <EmptyState icon="calendar" title="No items on this board yet" action={table}>
          <p>Add items with a start and due date in the Table view: each one shows here as a bar from start to due.</p>
        </EmptyState>
      ) : !L.groups.length ? (
        <EmptyState icon="calendar" title="No item has dates yet" action={table}>
          <p>Give items a start and due date in the Table view, or open one from the list below, and they show here as bars.</p>
        </EmptyState>
      ) : (
        <div className="sv-tl" ref={scroller} onKeyDown={onKey} role="group" aria-label={`${d.project.name}: timeline from ${timelineLabel(L.start, L.end)}`}>
          <div className="sv-tl__inner" style={{ "--sv-w": `${L.width}px` } as CSSProperties} data-zoom={zoom}>
            <div className="sv-tl__head">
              <div className="sv-tl__corner">Stage and item</div>
              <div className="sv-tl__scale" aria-hidden="true">
                <div className="sv-tl__months">
                  {L.months.map((m) => (
                    <span key={m.key} style={{ left: m.x, width: m.width }}>
                      <span>{m.width >= 84 ? m.label : m.width >= 36 ? m.label.slice(0, 3) : ""}</span>
                    </span>
                  ))}
                </div>
                <div className="sv-tl__weeks">
                  {L.weeks.map((w) => (
                    <span key={w.key} style={{ left: w.x, width: w.width }}>
                      {w.width >= 44 ? w.label : ""}
                    </span>
                  ))}
                </div>
                {zoom === "week" && (
                  <div className="sv-tl__days">
                    {L.daysList.map((day) => (
                      <span key={day.date} style={{ left: day.x, width: L.dayWidth }} data-weekend={day.weekend || undefined} data-today={day.date === d.today || undefined}>
                        {day.day}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="sv-tl__body">
              <div className="sv-tl__lines" aria-hidden="true">
                {zoom === "week" &&
                  L.daysList
                    .filter((day) => day.weekend)
                    .map((day) => <span key={day.date} className="sv-tl__weekend" style={{ left: day.x, width: L.dayWidth }} />)}
                {L.weeks.map((w) => (
                  <span key={w.key} className="sv-tl__line" style={{ left: w.x }} />
                ))}
                <span className="sv-tl__today" style={{ left: L.todayX }}>
                  <span>Today</span>
                </span>
              </div>
              {L.groups.map((g) => {
                const shade = GROUP_SHADES[stageOf.get(g.id)?.colour ?? "grey"];
                return (
                  <section key={g.id} className="sv-tl__group" aria-labelledby={`sv-tl-${g.id}`} style={{ "--sv-strip": shade.strip, "--sv-title": shade.title } as CSSProperties}>
                    <h3 className="sv-tl__ghead" id={`sv-tl-${g.id}`}>
                      <span>
                        {g.name}
                        <span className="sv-tl__count">{plural(g.rows.length, "item", "items")}</span>
                      </span>
                    </h3>
                    <ul className="sv-tl__rows">
                      {g.rows.map((r) => {
                        const f = fillOf(r.item.status);
                        const when = timelineLabel(r.start, r.end);
                        const words = statusOf(r.item.status).label;
                        return (
                          <li key={r.item.id} className="sv-tl__row">
                            <div className="sv-tl__label">
                              <Link to={href(r.item.id)} data-nav="" data-x={0} data-y={row++} className="sv-tl__title">
                                {r.item.title}
                                <span className="sr-only">
                                  , {words}, {when}
                                </span>
                              </Link>
                              <span className="sv-tl__meta" aria-hidden="true">
                                {words} · {when}
                              </span>
                            </div>
                            <div className="sv-tl__track">
                              <Link to={href(r.item.id)} tabIndex={-1} aria-hidden="true" className="sv-tl__bar" style={{ left: r.x, width: r.width, background: f.fill, color: f.text }} title={`${r.item.title} · ${words} · ${when}`}>
                                {r.inside && <span>{r.label}</span>}
                              </Link>
                              {!r.inside && (
                                <span className="sv-tl__after" style={{ left: r.x + r.width + 6 }} aria-hidden="true">
                                  {r.label}
                                </span>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {L.unscheduled.length > 0 && (
        <section className="sv-unsched" aria-labelledby="sv-unsched">
          <h3 id="sv-unsched">
            Unscheduled <span className="sv-muted">{plural(L.unscheduled.length, "item", "items")}</span>
          </h3>
          <p className="sv-hint">These have no start or due date yet. Open one to give it dates, and it moves onto the timeline.</p>
          <ul className="sv-unsched__list">
            {L.unscheduled.map((it) => {
              const s = stageOf.get(it.stage_id);
              return (
                <li key={it.id}>
                  <Link to={href(it.id)} className="sv-unsched__title">
                    {it.title}
                  </Link>
                  {s && <StageChip name={s.name} colour={s.colour} />}
                  <StatusTag value={it.status} />
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <Under />
    </div>
  );
}
