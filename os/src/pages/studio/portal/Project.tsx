// One project as the client sees it, read-only: progress and dates, then
// the steps we've shared, grouped by stage, as a board (status, dates,
// who's on it) or a simple timeline. A step opens its details in a panel.
// A link with #<itemId> (from "Needs you") opens that step.
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useLocation, useParams, useSearchParams } from "react-router";
import { formatDate, formatMonth, nextMonth } from "../../../../shared/dates.ts";
import { GROUP_SHADES, STATUS_FILLS } from "../../../../shared/products/studio/colours.ts";
import { Icon } from "../../../components/Icons.tsx";
import { BoardTable, Breadcrumbs, DateCell, EmptyState, isOverdue, Legend, ProgressRing, SidePanel, TimelineCell, useMedia, ViewTabs, type BoardColumn, type BoardGroup, type BoardView, type StatusOption } from "../ui/index.ts";
import { usePortal, usePortalData, type PortalItem, type ProjectDetail } from "./api.ts";
import { PageHead, PageState, Pill } from "./parts.tsx";
interface Row extends PortalItem {
  colour: ProjectDetail["stages"][number]["colour"];
  stage: string;
}
/** The statuses a client can meet, in board order, for the legend. */
const LEGEND: StatusOption[] = [
  { value: "not_started", label: "Not started", colour: "grey" },
  { value: "working", label: "Working on it", colour: "orange" },
  { value: "stuck", label: "Stuck", colour: "red" },
  { value: "waiting_client", label: "Waiting on you", colour: "purple" },
  { value: "review", label: "In review", colour: "blue" },
  { value: "done", label: "Done", colour: "green" },
];
export function ProjectPage() {
  const { id = "" } = useParams();
  const { base } = usePortal();
  const q = usePortalData<{ today: string; project: ProjectDetail }>(`/projects/${id}`);
  const [params, setParams] = useSearchParams();
  const view: BoardView = params.get("view") === "timeline" ? "timeline" : "table";
  const setView = (v: BoardView) => setParams(v === "timeline" ? { view: v } : {}, { replace: true });
  const [open, setOpen] = useState<Row | null>(null);
  const { hash } = useLocation();
  // The board fills the page's width on a desktop (its columns are fixed; the step's title takes what's left).
  const narrow = useMedia("(max-width: 1179.98px)");
  const groups = useMemo<BoardGroup<Row>[]>(() => (q.data ? q.data.project.stages.map((s) => ({ id: s.id, title: s.name, colour: s.colour, rows: s.items.map((i) => ({ ...i, colour: s.colour, stage: s.name })) })) : []), [q.data]);
  const rows = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  useEffect(() => {
    const hit = hash && rows.find((r) => r.id === hash.slice(1));
    if (hit) setOpen(hit);
  }, [hash, rows]);
  if (!q.data) return <PageState error={q.error} label="Loading the project" />;
  const { project: p, today } = q.data;
  const columns: BoardColumn<Row>[] = [
    { key: "status", label: "Status", width: 150, fill: true, phone: true, render: (r) => <span className="st-fill" style={{ "--fill": STATUS_FILLS[r.status_colour].fill, "--on-fill": STATUS_FILLS[r.status_colour].text } as CSSProperties}><span className="st-fill__text">{r.status_label}</span></span> },
    { key: "timeline", label: "Timeline", width: 170, render: (r) => <TimelineCell start={r.start} end={r.due} today={today} done={r.done} colour={r.colour} /> },
    { key: "due", label: "Due", width: 120, phone: true, render: (r) => <DateCell value={r.due} today={today} done={r.done} /> },
    { key: "owner", label: "With", width: 150, phone: true, render: (r) => <span className="pt-owner">{r.owner ?? "Our team"}</span> },
  ];
  const shared = rows.length;
  return (
    <div className="pt-page">
      <PageHead title={p.name} sub={p.summary || `${p.service_label} for your business. Here are the steps we've shared, by stage, with their status and dates.`}>
        <Breadcrumbs items={[{ label: "Projects", to: `${base}/projects` }, { label: p.name }]} />
      </PageHead>
      <section className="pt-summary" aria-label="Where it stands">
        <ProgressRing value={p.progress} label={`${p.progress}% done`} size={72} colour="var(--brand)" />
        <dl className="pt-summary__facts">
          <div>
            <dt>Status</dt>
            <dd>
              <Pill colour={p.status_colour}>{p.status_label}</Pill>
            </dd>
          </div>
          <div>
            <dt>Now</dt>
            <dd>{p.stage?.name ?? (p.status === "done" ? "Finished" : "Not started yet")}</dd>
          </div>
          <div>
            <dt>Dates</dt>
            <dd>{p.start || p.due ? `${p.start ? formatDate(p.start) : "…"} to ${p.due ? formatDate(p.due) : "ongoing"}` : "Not set yet"}</dd>
          </div>
          <div>
            <dt>Led by</dt>
            <dd>{p.lead ?? "Our team"}</dd>
          </div>
        </dl>
      </section>
      <section className="pt-section" aria-labelledby="pt-steps">
        <div className="pt-section__head pt-section__head--views">
          <div>
            <h2 id="pt-steps">The steps we've shared</h2>
            <p className="pt-hint">
              {shared ? `${p.done} of ${shared} done. ` : ""}Open a step to read about it. This is read-only: to ask about a step, reply to any message from us.
            </p>
          </div>
          <ViewTabs value={view} onChange={setView} views={["table", "timeline"]} label="How to show the steps" controls="pt-steps-view" />
        </div>
        <div id="pt-steps-view" role="tabpanel" aria-labelledby="pt-steps">
          {!shared ? (
            <EmptyState icon="layers" title="No steps shared yet">
              We share the steps you'll want to follow as the project gets going. They show here with their dates.
            </EmptyState>
          ) : view === "table" ? (
            <BoardTable label={`${p.name} steps`} groups={groups} columns={columns} titleOf={(r) => r.title} titleLabel="Step" titleWidth={narrow ? 320 : 430} onOpen={(r) => setOpen(r)} noun={["step", "steps"]} groupLevel={3} />
          ) : (
            <Timeline groups={groups} today={today} onOpen={setOpen} />
          )}
        </div>
        <Legend options={LEGEND} />
      </section>
      <SidePanel
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.title ?? ""}
        sub={open ? `${open.stage} · ${p.name}` : undefined}
        head={
          open && (
            <dl className="st-panel__fields">
              <dt>Status</dt>
              <dd>
                <Pill colour={open.status_colour}>{open.status_label}</Pill>
              </dd>
              <dt>Due</dt>
              <dd>{open.due ? <DateCell value={open.due} today={today} done={open.done} /> : "No date"}</dd>
              <dt>With</dt>
              <dd>{open.owner ?? "Our team"}</dd>
              {open.done_on && (
                <>
                  <dt>Finished</dt>
                  <dd>{formatDate(open.done_on)}</dd>
                </>
              )}
            </dl>
          )
        }
      >
        {open && (
          <div className="pt-step">
            {open.waiting_on_you && (
              <p className="pt-step__you">
                <Icon name="alert" /> We're waiting on you for this step{open.due ? `, by ${formatDate(open.due)}` : ""}.
              </p>
            )}
            <p>{open.description || "There's nothing more written about this step yet."}</p>
          </div>
        )}
      </SidePanel>
    </div>
  );
}
/** A simple timeline: a row per step, grouped by stage, each bar from its start to its due date, and a line for today. */
function Timeline({ groups, today, onOpen }: { groups: BoardGroup<Row>[]; today: string; onOpen: (r: Row) => void }) {
  const dated = groups.flatMap((g) => g.rows).filter((r) => r.start || r.due);
  if (!dated.length)
    return (
      <EmptyState icon="calendar" title="No dates yet">
        The steps' dates show here once we've set them.
      </EmptyState>
    );
  const day = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
  const from = Math.min(...dated.map((r) => day(r.start || r.due!)), day(today));
  const to = Math.max(...dated.map((r) => day(r.due || r.start!)), day(today)) + 1;
  const pos = (n: number) => `${((n - from) / (to - from)) * 100}%`;
  const at = (d: string) => pos(day(d));
  // A line and a label at the start of each month the timeline covers; a label that would sit on "Today" is left out.
  const now = day(today);
  const months: { label: string; at: number }[] = [];
  for (let m = new Date(from * 86_400_000).toISOString().slice(0, 7); day(`${m}-01`) < to; m = nextMonth(m)) months.push({ label: formatMonth(m).slice(0, 3), at: Math.max(day(`${m}-01`), from) });
  const span = to - from;
  const near = (n: number) => Math.abs(n - now) / span < 0.07;
  return (
    <div className="pt-tl">
      <div className="pt-tl__scale" aria-hidden="true">
        {months.map((m) =>
          near(m.at) ? null : (
            <span key={m.at} style={{ insetInlineStart: pos(m.at) }}>
              {m.label}
            </span>
          ),
        )}
        <span className="pt-tl__today-label" style={{ insetInlineStart: pos(now) }}>
          Today
        </span>
      </div>
      <div className="pt-tl__lines" aria-hidden="true">
        {months.map((m) => (m.at > from ? <span key={m.at} style={{ insetInlineStart: pos(m.at) }} /> : null))}
        <span className="pt-tl__now" style={{ insetInlineStart: pos(now) }} />
      </div>
      {groups
        .filter((g) => g.rows.length)
        .map((g) => (
          <section key={g.id} className="pt-tl__group" style={{ "--g-strip": GROUP_SHADES[g.colour].strip, "--g-title": GROUP_SHADES[g.colour].title } as CSSProperties} aria-label={g.title}>
            <h3 className="pt-tl__stage">{g.title}</h3>
            <ul>
              {g.rows.map((r) => {
                const a = r.start || r.due!;
                const b = r.due || r.start!;
                const fill = STATUS_FILLS[r.status_colour];
                const late = isOverdue(r.due, today, r.done);
                return (
                  <li key={r.id} className="pt-tl__row">
                    <button type="button" className="pt-tl__name" onClick={() => onOpen(r)}>
                      {r.title}
                    </button>
                    <div className="pt-tl__track">
                      {r.start || r.due ? (
                        <span className="pt-tl__bar" data-late={late || undefined} style={{ insetInlineStart: at(a), inlineSize: `max(6px, calc(${at(b)} - ${at(a)} + ${100 / (to - from)}%))`, background: fill.fill } as CSSProperties} title={`${r.status_label}: ${formatDate(a)} to ${formatDate(b)}`}>
                          <span className="sr-only">
                            {r.status_label}, {formatDate(a)} to {formatDate(b)}
                            {late ? ", overdue" : ""}
                          </span>
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
    </div>
  );
}
