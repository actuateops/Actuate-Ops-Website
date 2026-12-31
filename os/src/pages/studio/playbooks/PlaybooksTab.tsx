// Settings → Playbooks (owners): each service's playbook, built-in or your
// edited copy, laid out like the board it makes; "Edit a copy" (the
// structured editor, PlaybookEditor.tsx) and "Use the built-in one again".
// Changes apply to new projects only. ?service=seo opens a service and
// &edit=1 its editor (for links and review shots).
import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { formatDate } from "../../../../shared/dates.ts";
import type { Playbook } from "../../../../shared/products/studio/playbooks.ts";
import { Badge, Button, Card, ErrorNote, Explained, Note } from "../../../components/ui.tsx";
import { ConfirmDialog } from "../../../components/Dialog.tsx";
import { useToast } from "../../../components/Toast.tsx";
import { del } from "../../../lib/api.ts";
import { useRefresh } from "../../../lib/data.ts";
import { BoardTable, PriorityCell, Skeleton, type BoardColumn } from "../ui/index.ts";
import { billingLabel, dayRange, kindLabel, plural, systemLabel, usePlaybooks, type PlaybookInUse } from "./common.tsx";
import { PlaybookEditor, safePlaybook } from "./PlaybookEditor.tsx";
import "./playbooks.css";

export function PlaybooksTab() {
  const q = usePlaybooks();
  const [params, setParams] = useSearchParams();
  const list = q.data?.playbooks;
  const service = list?.some((p) => p.service === params.get("service")) ? params.get("service")! : "website";
  const editing = params.get("edit") === "1";
  const open = (s: string, edit = false) => setParams(edit ? { service: s, edit: "1" } : { service: s }, { replace: true });
  const entry = list?.find((p) => p.service === service);
  return (
    <div className="pb">
      <Card title="Service playbooks" sub="What a new project of each service starts with: its stages and board items with their days, the work the client approves, what we ask them for, and the access we need.">
        <div className="pb">
          <Note>Changes apply to new projects only. Projects you've already made keep their boards as they are.</Note>
          {q.error ? (
            <ErrorNote error={q.error} retry={() => void q.refetch()} />
          ) : !list || !entry ? (
            <Skeleton rows={6} label="Loading the playbooks" />
          ) : editing ? (
            <PlaybookEditor key={`${entry.service}-${entry.updated_at ?? "built-in"}`} entry={entry} onDone={() => open(service)} />
          ) : (
            <div className="pb-layout">
              <ul className="pb-rail" aria-label="Services">
                {list.map((p) => (
                  <li key={p.service}>
                    <button type="button" className="pb-rail__btn" aria-current={p.service === service ? "true" : undefined} onClick={() => open(p.service)}>
                      <span className="pb-rail__name">
                        {p.label}
                        {p.source === "saved" && <Badge tone={p.errors.length ? "bad" : "info"}>{p.errors.length ? "Needs a fix" : "Edited"}</Badge>}
                      </span>
                      <span className="pb-rail__meta">
                        {plural(p.counts.stages, "stage", "stages")}, {plural(p.counts.items, "item", "items")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <PlaybookView entry={entry} onEdit={() => open(service, true)} />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}

interface Row {
  id: string;
  title: string;
  start: number;
  days: number;
  show_client: boolean;
  priority: Playbook["stages"][number]["items"][number]["priority"];
}
const COLUMNS: BoardColumn<Row>[] = [
  { key: "days", label: "When", width: 150, phone: true, render: (r) => <span className="pb-muted">{dayRange(r.start, r.days)}</span> },
  { key: "client", label: "The client", width: 150, phone: true, render: (r) => (r.show_client ? "Sees it" : <span className="pb-muted">Team only</span>) },
  { key: "priority", label: "Priority", width: 130, fill: true, phone: true, render: (r) => <PriorityCell value={r.priority} /> },
];

function Part({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="pb-part">
      <div className="pb-part__head">
        <h4>{title}</h4>
        {sub && <span className="pb-muted">{sub}</span>}
      </div>
      {children}
    </section>
  );
}

function PlaybookView({ entry, onEdit }: { entry: PlaybookInUse; onEdit: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const refresh = useRefresh();
  const p = safePlaybook(entry.playbook);
  const saved = entry.source === "saved";
  const label = entry.label;
  const reset = async () => {
    setBusy(true);
    try {
      await del(`/studio/onboard/playbooks/${entry.service}`);
      await refresh();
      setConfirm(false);
      toast(`New ${label} projects use the built-in playbook again.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't change it. Try again.", "error");
    } finally {
      setBusy(false);
    }
  };
  const groups = p.stages.map((s, si) => ({ id: `s${si}`, title: s.name || `Stage ${si + 1}`, colour: s.colour, rows: s.items.map((it, ii) => ({ id: `s${si}-i${ii}`, title: it.title, start: it.start, days: it.days, show_client: it.show_client, priority: it.priority })) }));
  return (
    <div className="pb-detail">
      <header className="pb-head">
        <div>
          <h3>
            {p.name || label}
            <Badge tone={saved ? "info" : "neutral"}>{saved ? "Your edited copy" : "Built-in"}</Badge>
          </h3>
          {p.about && <p>{p.about}</p>}
          <p className="pb-muted">
            {billingLabel(p.billing)} billing by default · {plural(entry.counts.stages, "stage", "stages")}, {plural(entry.counts.items, "board item", "board items")}
            {saved && entry.updated_at ? ` · saved ${formatDate(entry.updated_at.slice(0, 10))}` : ""}
          </p>
        </div>
        <div className="pb-actions">
          <Explained why={saved ? `Change your copy. New ${label} projects use it.` : `Your copy replaces the built-in playbook for new ${label} projects. The built-in one stays, so you can go back to it.`}>
            {(db) => (
              <Button variant="primary" icon="edit" aria-describedby={db} onClick={onEdit}>
                {saved ? "Edit your copy" : "Edit a copy"}
              </Button>
            )}
          </Explained>
          {saved && (
            <Explained why={`Deletes your copy, so new ${label} projects use the built-in playbook again.`}>
              {(db) => (
                <Button icon="refresh" aria-describedby={db} onClick={() => setConfirm(true)}>
                  Use the built-in one again
                </Button>
              )}
            </Explained>
          )}
        </div>
      </header>
      {entry.errors.length > 0 && (
        <Note tone="bad">
          This copy can't be used for new {label} projects until it's fixed ({entry.errors[0]!.field}: {entry.errors[0]!.message}). Edit your copy to fix it, or use the built-in one again.
        </Note>
      )}
      <Part title="Stages and board items" sub="Days count from the project's start, which is day 1.">
        {groups.length ? (
          <div className="pb-board">
            <BoardTable label={`${label} playbook`} groups={groups} columns={COLUMNS} titleOf={(r) => r.title} titleLabel="Board item" titleWidth={320} groupLevel={4} />
          </div>
        ) : (
          <p className="pb-muted">No stages yet.</p>
        )}
      </Part>
      <Part title="Work the client approves" sub={plural(p.deliverables.length, "piece of work", "pieces of work")}>
        {p.deliverables.length ? (
          <ul className="pb-rows">
            {p.deliverables.map((d) => (
              <li key={d.title}>
                <span className="pb-rows__title">
                  {d.title}
                  <span className="pb-rows__meta">
                    {kindLabel(d.kind)} · {d.stage}
                    {d.item ? `, from "${d.item}"` : ""}
                  </span>
                </span>
                {d.description && <span className="pb-muted">{d.description}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="pb-muted">Nothing to approve in this playbook.</p>
        )}
      </Part>
      <Part title="What we ask the client for" sub={plural(p.requests.length, "request", "requests")}>
        {p.requests.length ? (
          <ul className="pb-rows">
            {p.requests.map((r) => (
              <li key={r.title}>
                <span className="pb-rows__title">
                  {r.title}
                  <span className="pb-rows__meta">Needed by day {r.due + 1}</span>
                </span>
                <span>{r.details}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pb-muted">This playbook asks the client for nothing.</p>
        )}
      </Part>
      <Part title="Access we need" sub={p.access.length ? "Never a password: the client adds our team email, or gives read-only access." : undefined}>
        {p.access.length ? (
          <ul className="pb-rows">
            {p.access.map((a) => (
              <li key={`${a.system}-${a.what}`}>
                <span className="pb-rows__title">
                  {systemLabel(a.system)}
                  <span className="pb-rows__meta">{a.what}</span>
                </span>
                <details>
                  <summary>How the client gives it</summary>
                  <p className="pb-steps">{a.how}</p>
                </details>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pb-muted">No access is needed for this service.</p>
        )}
      </Part>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Use the built-in ${label} playbook again?`}
        body={
          <p>
            Your edited copy is deleted, and new {label} projects are made from the built-in playbook. Projects you've already made keep their boards.
          </p>
        }
        confirmLabel="Delete my copy"
        danger
        busy={busy}
        onConfirm={() => void reset()}
      />
    </div>
  );
}
