// Work: every task as a board, from to do to done, and the week's
// timesheets with each person's total.

import { useId, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { keepPreviousData } from "@tanstack/react-query";
import type { Option, Rec } from "../../../shared/schema.ts";
import { DATE } from "../../../shared/schema.ts";
import { addDays, formatDate, weekStart } from "../../../shared/dates.ts";
import { duration, plural } from "../../../shared/format.ts";
import { patch, qs, type ListResult } from "../../lib/api.ts";
import { useApi, useList, useUserName } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { BarList } from "../../components/Charts.tsx";
import { UserSelect } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Tabs } from "../../components/Tabs.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Loading, PageHead, SearchBox, Table, type Column } from "../../components/ui.tsx";
import { StatusSelect, Stepper, Who, shortDate, statusesOf, useRun, type Task, type Timesheet } from "./common.tsx";
import { TaskDialog } from "./TaskDialog.tsx";

export function Work() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get("tab") === "time" ? "time" : "tasks";
  return (
    <>
      <PageHead title="Work" sub="Every task for every client, from to do to done, and the time the team logs against each client." />
      <Tabs
        label="Work"
        value={tab}
        onChange={(t) =>
          setSp(
            (p) => {
              const n = new URLSearchParams(p);
              if (t === "tasks") n.delete("tab");
              else n.set("tab", t);
              n.delete("week");
              return n;
            },
            { replace: true },
          )
        }
        tabs={[
          { id: "tasks", label: "Tasks", panel: <Board /> },
          { id: "time", label: "Timesheets", panel: <Timesheets /> },
        ]}
      />
    </>
  );
}

// ---------- Tasks ----------

const DONE_SHOWN = 8;

function Board() {
  const boot = useBoot();
  const can = useCan();
  const edit = can("work", "edit");
  const q = useList<Task>("task", { limit: 500 });
  const [who, setWho] = useState("");
  const [text, setText] = useState("");
  const [pending, setPending] = useState<Record<string, string>>({});
  const [dialog, setDialog] = useState<{ id?: string } | null>(null);
  const [allDone, setAllDone] = useState(false);
  const { run, busy } = useRun();
  const whoId = useId();
  const statuses = statusesOf("task");
  const meId = boot.me?.id ?? "";

  const statusOf = (r: Rec<Task>) => pending[r.id] ?? r.data.status;
  const move = async (r: Rec<Task>, next: string) => {
    if (next === statusOf(r)) return;
    setPending((p) => ({ ...p, [r.id]: next }));
    await run(r.id, () => patch(`/r/task/${r.id}`, { status: next }), `Moved to ${statuses.find((s) => s.value === next)?.label.toLowerCase() ?? next}: ${r.data.title}`);
    setPending((p) => {
      const n = { ...p };
      delete n[r.id];
      return n;
    });
  };

  const needle = text.trim().toLowerCase();
  const items = (q.data?.items ?? []).filter((r) => (!who || r.data.assignee === who) && (!needle || `${r.data.title} ${r.data.parent_name}`.toLowerCase().includes(needle)));

  return (
    <div className="ca-stack">
      <div className="ca-filters">
        <div className="ca-filter">
          <label htmlFor={whoId} className="sr-only">
            Who
          </label>
          <UserSelect id={whoId} value={who} onChange={setWho} placeholder="Everyone" />
        </div>
        <SearchBox value={text} onChange={setText} placeholder="Search tasks or clients" label="Search tasks" />
        {edit && (
          <Button variant="primary" icon="plus" onClick={() => setDialog({})}>
            New task
          </Button>
        )}
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : !q.data?.items.length ? (
        <Empty icon="checklist" title="No tasks yet" action={edit ? <Button variant="primary" icon="plus" onClick={() => setDialog({})}>New task</Button> : undefined}>
          <p>Add a task for each piece of client work: a reply to a notice, a reconciliation, a stock statement.</p>
        </Empty>
      ) : (
        <div className="ca-board" role="list" aria-label="Tasks by status">
          {statuses.map((s) => {
            let rows = items.filter((r) => statusOf(r) === s.value);
            const all = rows.length;
            if (s.value === "done") {
              rows = [...rows].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
              if (!allDone) rows = rows.slice(0, DONE_SHOWN);
            }
            return (
              <section key={s.value} className="ca-col" role="listitem" aria-label={`${s.label}: ${plural(all, "task")}`}>
                <h3 className="ca-col__head">
                  <span>{s.label}</span>
                  <Badge tone={s.tone}>{all}</Badge>
                </h3>
                {rows.map((r) => (
                  <TaskCard key={r.id} r={r} today={boot.today} mine={!!meId && r.data.assignee === meId} status={statusOf(r)} statuses={statuses} edit={edit} busy={busy(r.id)} onStatus={(v) => void move(r, v)} onOpen={() => setDialog({ id: r.id })} />
                ))}
                {!all && <p className="ca-col__empty">{needle || who ? "No tasks match here." : "Nothing here."}</p>}
                {s.value === "done" && all > DONE_SHOWN && (
                  <Button size="small" variant="quiet" onClick={() => setAllDone((v) => !v)}>
                    {allDone ? "Show the latest only" : `Show all ${all}`}
                  </Button>
                )}
              </section>
            );
          })}
        </div>
      )}
      <TaskDialog open={!!dialog} id={dialog?.id} onClose={() => setDialog(null)} initial={{ assignee: who || meId }} />
    </div>
  );
}

function TaskCard({ r, today, mine, status, statuses, edit, busy, onStatus, onOpen }: { r: Rec<Task>; today: string; mine: boolean; status: string; statuses: Option[]; edit: boolean; busy: boolean; onStatus: (v: string) => void; onOpen: () => void }) {
  const x = r.data;
  const late = !!x.due && status !== "done" && x.due < today;
  const steps = x.checklist?.length ? `${x.checklist.filter((c) => c.done).length} of ${x.checklist.length} steps` : "";
  return (
    <article className="ca-task" data-mine={mine || undefined}>
      {edit ? (
        <button type="button" className="ca-task__title" onClick={onOpen}>
          {x.title}
        </button>
      ) : (
        <p className="ca-task__title">{x.title}</p>
      )}
      {x.parent_name &&
        (x.parent_entity === "client" && x.parent_id ? (
          <Link to={`/clients/${x.parent_id}`} className="ca-task__client">
            {x.parent_name}
          </Link>
        ) : (
          <span className="ca-task__client">{x.parent_name}</span>
        ))}
      <div className="ca-task__meta">
        {x.due && (
          <span className="ca-task__due" data-late={late || undefined}>
            <Icon name="clock" />
            {late ? `Overdue, was due ${shortDate(x.due, today)}` : `Due ${shortDate(x.due, today)}`}
          </span>
        )}
        {x.priority === "high" && <Badge tone="bad">High priority</Badge>}
        {steps && <span>{steps}</span>}
        <Who id={x.assignee} mine={mine} />
      </div>
      {edit && <StatusSelect value={status} options={statuses} label={`Status of ${x.title}`} disabled={busy} onChange={onStatus} />}
    </article>
  );
}

// ---------- Timesheets ----------

function Timesheets() {
  const boot = useBoot();
  const can = useCan();
  const edit = can("work", "edit");
  const name = useUserName();
  const [sp, setSp] = useSearchParams();
  const home = weekStart(boot.today);
  const asked = sp.get("week") ?? "";
  const week = DATE.test(asked) ? weekStart(asked) : home;
  const end = addDays(week, 6);
  const q = useApi<ListResult<Timesheet>>(`/r/timesheet${qs({ from: week, to: end, limit: 1000, sort: "-day" })}`, { placeholderData: keepPreviousData });
  const [dialog, setDialog] = useState<{ id?: string } | null>(null);

  const setWeek = (w: string) =>
    setSp(
      (p) => {
        const n = new URLSearchParams(p);
        n.set("tab", "time");
        if (w === home) n.delete("week");
        else n.set("week", w);
        return n;
      },
      { replace: true },
    );
  const sameYear = week.slice(0, 4) === end.slice(0, 4);
  const label = `${formatDate(week, { noYear: sameYear })} to ${formatDate(end)}`;

  const rows = q.data?.items ?? [];
  const total = rows.reduce((s, r) => s + (r.data.minutes || 0), 0);
  const sum = (key: (r: Rec<Timesheet>) => string, label: (k: string, r: Rec<Timesheet>) => string) => {
    const m = new Map<string, { label: string; value: number }>();
    for (const r of rows) {
      const k = key(r);
      const e = m.get(k) ?? { label: label(k, r), value: 0 };
      e.value += r.data.minutes || 0;
      m.set(k, e);
    }
    return [...m.values()].sort((a, b) => b.value - a.value);
  };
  const byPerson = sum((r) => r.data.user_id, (k) => name(k) || "Someone no longer on the team");
  const byClient = sum((r) => r.data.client_id, (_, r) => r.data.client_name || "No client").slice(0, 8);

  const columns: Column<Rec<Timesheet>>[] = [
    { key: "date", label: "Date", render: (r) => formatDate(r.data.date, { weekday: true, noYear: true }) },
    { key: "who", label: "Who", render: (r) => <Who id={r.data.user_id} /> },
    {
      key: "client",
      label: "Client",
      render: (r) =>
        r.data.client_id ? (
          <Link to={`/clients/${r.data.client_id}?tab=time`} onClick={(e) => e.stopPropagation()}>
            {r.data.client_name}
          </Link>
        ) : (
          <span className="muted">No client</span>
        ),
    },
    { key: "note", label: "What", render: (r) => r.data.note || <span className="muted">Not noted</span> },
    { key: "minutes", label: "Time", align: "end", render: (r) => <span className="num">{duration(r.data.minutes)}</span> },
  ];

  return (
    <div className="ca-stack">
      <div className="ca-filters">
        <Stepper
          label="Week"
          size="week"
          value={label}
          prevLabel="Previous week"
          nextLabel="Next week"
          onPrev={() => setWeek(addDays(week, -7))}
          onNext={() => setWeek(addDays(week, 7))}
          onReset={() => setWeek(home)}
          resetLabel="This week"
          atReset={week === home}
        />
        {edit && (
          <Button variant="primary" icon="clock" onClick={() => setDialog({})}>
            Log time
          </Button>
        )}
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <div className="grid-3">
          <Card title="Time logged" sub={rows.length ? `${duration(total)} across ${plural(rows.length, "entry", "entries")}.` : "Nothing logged this week."} pad={false}>
            <div className={q.isPlaceholderData ? "ca-table-wrap" : undefined} data-stale={q.isPlaceholderData || undefined}>
              <Table
                rows={rows}
                columns={columns}
                onOpen={edit ? (r) => setDialog({ id: r.id }) : undefined}
                caption={`Time logged, ${label}`}
                empty={
                  <Empty icon="clock" title="No time logged this week">
                    <p>{edit ? "Log time against a client with Log time, so the firm can see where its hours go." : "Time the team logs shows here."}</p>
                  </Empty>
                }
              />
            </div>
          </Card>
          <div className="ca-stack">
            <Card title="By person" sub="Each person's total for the week.">
              <BarList items={byPerson} format={duration} empty="No time logged yet." />
            </Card>
            <Card title="By client" sub="Where the week's hours went.">
              <BarList items={byClient} format={duration} empty="No time logged yet." />
            </Card>
          </div>
        </div>
      )}
      <RecordDialog
        entity="timesheet"
        id={dialog?.id ?? null}
        open={!!dialog}
        onClose={() => setDialog(null)}
        initial={dialog?.id ? undefined : { user_id: boot.me?.id ?? "", date: boot.today }}
        title={dialog?.id ? "Change time entry" : "Log time"}
        saveLabel={dialog?.id ? undefined : "Log time"}
      />
    </div>
  );
}
