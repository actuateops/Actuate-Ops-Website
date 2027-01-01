// A project's page (/projects/:id): where you are (Clients › client ›
// project), its name (renamed in place), summary, status, lead, dates and
// progress, then its board's views as tabs (Table here; features add
// Kanban, Timeline and Calendar through projectViews(), at ?view=<id>) and
// any tabs features add to the page (projectTabs(), at /projects/:id/<tab>).
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useCan } from "../../../app/boot.tsx";
import { ButtonLink, ErrorNote, Money } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { ApiError } from "../../../lib/api.ts";
import { PROJECT_STATUSES } from "../../../../shared/products/studio/entities/projects.ts";
import { Breadcrumbs, DateCell, EmptyState, Glyph, PeopleCell, ProgressBar, Skeleton, StatusPill, TimelineCell } from "../ui/index.ts";
import { projectTabs, projectViews } from "../slots.ts";
import { InlineTitle, serviceLabel } from "./cells.tsx";
import { useBoard, useBoardActions, type BoardData } from "./data.ts";
import { TableView } from "./TableView.tsx";
import { ItemPanel } from "./ItemPanel.tsx";
import { ITEM_PARAM } from "./open.ts";
import "./projects.css";
interface ViewTab {
  id: string;
  label: string;
  icon: ReactNode;
  panel: (d: BoardData) => ReactNode;
}
const GLYPHS = new Set(["table", "kanban", "timeline"]);
export function ProjectPage() {
  const { id = "", tab } = useParams();
  const [params, setParams] = useSearchParams();
  const can = useCan();
  const board = useBoard(id);
  const actions = useBoardActions(id);
  const extraTabs = projectTabs().filter((t) => can(t.module));
  if (board.isPending) return <Skeleton rows={8} label="Loading the board" />;
  if (board.error)
    return board.error instanceof ApiError && board.error.status === 404 ? (
      <EmptyState icon="briefcase" title="This project doesn't exist, or it was deleted" action={<ButtonLink to="/projects">Open every project</ButtonLink>}>
        <p>Pick it again from the Projects board.</p>
      </EmptyState>
    ) : (
      <ErrorNote error={board.error} retry={() => void board.refetch()} />
    );
  const d = board.data;
  const p = d.project;
  const edit = d.rights.edit;
  const views: ViewTab[] = [
    { id: "table", label: "Table", icon: <Glyph name="table" />, panel: (x) => <TableView data={x} actions={actions} /> },
    ...projectViews().map((v) => ({ id: v.id, label: v.label, icon: GLYPHS.has(v.id) ? <Glyph name={v.id as "kanban" | "timeline"} /> : <Icon name={v.icon} />, panel: () => v.element(id) })),
  ];
  const view = views.find((v) => v.id === params.get("view")) ?? views[0]!;
  const pageTab = extraTabs.find((t) => t.id === tab);
  const stage = d.stages.find((s) => s.id === d.current_stage);
  // ?item=<id> opens that item's side panel over any view (useOpenItem() in open.ts).
  const openItem = params.get(ITEM_PARAM);
  return (
    <div className="sx-page sx-project">
      <Breadcrumbs items={[{ label: "Clients", to: "/clients" }, { label: d.client.name, to: `/clients/${d.client.id}` }, { label: p.name }]} />
      <header className="sx-head">
        <div className="sx-head__titles">
          <InlineTitle value={p.name} canEdit={edit} what="project" onSave={(name) => void actions.changeProject({ name }, "rename the project")} />
          <p className="sx-head__sub">{p.summary || "This project's board: its stages, items, owners and due dates."}</p>
        </div>
      </header>
      <dl className="sx-facts">
        <div>
          <dt>Status</dt>
          <dd className="sx-facts__fill">
            <StatusPill value={p.status} options={PROJECT_STATUSES} label="Project status" onChange={edit ? (v) => void actions.changeProject({ status: v }, "change the project's status") : undefined} />
          </dd>
        </div>
        <div>
          <dt>Service</dt>
          <dd>{serviceLabel(p.service)}</dd>
        </div>
        <div>
          <dt>Lead</dt>
          <dd>
            <PeopleCell value={p.lead ? [p.lead] : []} people={d.people} label="Project lead" onChange={edit ? (v) => void actions.changeProject({ lead: v[0] ?? "" }, "change the lead") : undefined} />
          </dd>
        </div>
        <div>
          <dt>Timeline</dt>
          <dd>{p.start && p.due ? <TimelineCell start={p.start} end={p.due} today={d.today} done={p.status === "done"} colour={d.client.colour} /> : p.billing === "monthly" ? "Monthly, ongoing" : "No dates yet"}</dd>
        </div>
        <div>
          <dt>Next due</dt>
          <dd>{d.next_due ? <DateCell value={d.next_due} today={d.today} /> : "Nothing open"}</dd>
        </div>
        <div>
          <dt>Stage now</dt>
          <dd>{stage ? stage.name : "No stages yet"}</dd>
        </div>
        <div className="sx-facts__progress">
          <dt>Progress</dt>
          <dd>
            <ProgressBar value={p.progress} label={`${p.name} progress: the share of its items done`} />
          </dd>
        </div>
        {d.rights.billing && p.fee != null && (
          <div>
            <dt>{p.billing === "monthly" ? "Fee a month" : "Fee"}</dt>
            <dd>
              <Money value={p.fee} />
            </dd>
          </div>
        )}
      </dl>
      {extraTabs.length > 0 && (
        <nav className="sx-pagetabs" aria-label="Parts of this project">
          <Link to={`/projects/${id}`} aria-current={!pageTab ? "page" : undefined}>
            Board
          </Link>
          {extraTabs.map((t) => (
            <Link key={t.id} to={`/projects/${id}/${t.id}`} aria-current={pageTab?.id === t.id ? "page" : undefined}>
              {t.label}
            </Link>
          ))}
        </nav>
      )}
      {pageTab ? (
        <section aria-label={pageTab.label}>{pageTab.element(id)}</section>
      ) : (
        <>
          <ViewStrip
            views={views}
            value={view.id}
            onChange={(v) =>
              setParams(
                (cur) => {
                  const n = new URLSearchParams(cur);
                  if (v === "table") n.delete("view");
                  else n.set("view", v);
                  return n;
                },
                { replace: true },
              )
            }
          />
          <div id="sx-view" role="tabpanel" aria-label={`${view.label} view`} className="sx-view">
            {view.panel(d)}
          </div>
        </>
      )}
      {openItem && <ItemPanel data={d} actions={actions} itemId={openItem} />}
    </div>
  );
}
/** The board's views as tabs with icons (the kit's ViewTabs look, for any feature's views). */
function ViewStrip({ views, value, onChange }: { views: ViewTab[]; value: string; onChange: (id: string) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const at = Math.max(0, views.findIndex((v) => v.id === value));
  const onKey = (e: KeyboardEvent) => {
    const last = views.length - 1;
    const next = e.key === "ArrowRight" ? (at === last ? 0 : at + 1) : e.key === "ArrowLeft" ? (at === 0 ? last : at - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (next === null) return;
    e.preventDefault();
    onChange(views[next]!.id);
    refs.current[next]?.focus();
  };
  return (
    <div className="st-views" role="tablist" aria-label="Board views" onKeyDown={onKey}>
      {views.map((v, i) => (
        <button key={v.id} ref={(el) => void (refs.current[i] = el)} type="button" role="tab" className="st-views__tab" aria-selected={v.id === value} aria-controls={v.id === value ? "sx-view" : undefined} tabIndex={v.id === value ? 0 : -1} onClick={() => onChange(v.id)}>
          {v.icon}
          {v.label}
        </button>
      ))}
    </div>
  );
}
