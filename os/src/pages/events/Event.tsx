// One event, in tabs: the overview (functions and the numbers that matter),
// the run sheet, vendors, guests, planning and money. The tab is in the
// address (?tab=guests), so links can open it directly.

import { useMemo, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { EVENT_STATUSES } from "../../../shared/entities.ts";
import { formatDate, relativeDay } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { patch } from "../../lib/api.ts";
import { useAction, useApi, useUserName } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Tabs, type TabDef } from "../../components/Tabs.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, KeyValues, Loading, More, PageHead, Stat, StatGrid, Status } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Count, countdown, DateTile, dateRange, dueWords, isOn, pct, RunTimeline, statusesOf, timeRange, typeLabel, useLocalNow, useLocalValues, useVendorNames, type EventView, type Run, type Task } from "./common.tsx";
import { GuestsTab } from "./EventGuests.tsx";
import { MoneyTab, VendorsTab } from "./EventMoney.tsx";
import "./events.css";

export function EventPage() {
  const { id = "" } = useParams();
  const { today } = useBoot();
  // On the day, ticks and check-ins from the rest of the team show up within half a minute.
  const q = useApi<EventView>(`/events/events/${id}`, { refetchInterval: (query) => (query.state.data && isOn(query.state.data.event.data.start, query.state.data.event.data.end, today) ? 30_000 : false) });
  const back = { to: "/events", label: "Events" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Event" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Event" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <EventBody key={id} view={q.data} />;
}

function EventBody({ view }: { view: EventView }) {
  const boot = useBoot();
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState(false);
  const e = view.event;
  const d = e.data;
  const today = boot.today;
  const live = isOn(d.start, d.end, today);
  const bookings = view.money.bookings.filter((b) => b.data.status !== "cancelled");
  const openTasks = view.tasks.filter((t) => t.data.status !== "done").length;

  const tabs: TabDef[] = [{ id: "overview", label: "Overview", panel: <Overview view={view} today={today} /> }];
  tabs.push({ id: "run", label: <>Run sheet <Count n={view.run.length} /></>, panel: <RunSheet view={view} today={today} /> });
  if (can("vendors")) tabs.push({ id: "vendors", label: <>Vendors <Count n={bookings.length} /></>, panel: <VendorsTab view={view} today={today} /> });
  if (can("guests")) tabs.push({ id: "guests", label: <>Guests <Count n={view.guests.total} /></>, panel: <GuestsTab view={view} /> });
  if (can("work")) tabs.push({ id: "planning", label: <>Planning <Count n={openTasks} /></>, panel: <Planning view={view} today={today} /> });
  if (can("billing")) tabs.push({ id: "money", label: "Money", panel: <MoneyTab view={view} today={today} /> });
  const asked = params.get("tab");
  const tab = tabs.some((t) => t.id === asked) ? asked! : "overview";

  return (
    <>
      <PageHead
        back={{ to: "/events", label: "Events" }}
        title={d.name}
        sub={
          <span className="ev-headsub">
            <Status options={EVENT_STATUSES} value={d.status} />
            <span>{[d.customer_name, typeLabel(d.type), dateRange(d.start, d.end, today, true), d.venue || d.city, d.guests ? `${num(d.guests)} guests` : ""].filter(Boolean).join(" · ")}</span>
            {!live && <span className="ev-when">{countdown(d.start, d.end, today)}</span>}
          </span>
        }
        actions={
          <>
            {live && can("guests") && (
              <ButtonLink to={`/checkin/${e.id}`} variant="primary" icon="qr">
                Open check-in
              </ButtonLink>
            )}
            {can("events", "edit") && (
              <Button icon="edit" onClick={() => setEditing(true)}>
                Edit event
              </Button>
            )}
          </>
        }
      />
      <Tabs label={`About ${d.name}`} value={tab} onChange={(v) => setParams(v === "overview" ? {} : { tab: v }, { replace: true })} tabs={tabs} />
      <RecordDialog
        entity="event"
        id={e.id}
        open={editing}
        onClose={() => setEditing(false)}
        exclude={d.customer_id ? ["functions", "customer_id", "customer_name"] : ["functions", "customer_id"]}
        title="Edit event"
        intro={d.customer_id ? `For ${d.customer_name}. Change the functions on the Overview tab.` : "Change the functions on the Overview tab."}
      />
    </>
  );
}

// ---------- Overview ----------

function Overview({ view, today }: { view: EventView; today: string }) {
  const can = useCan();
  const userName = useUserName();
  const [editingFns, setEditingFns] = useState(false);
  const e = view.event;
  const d = e.data;
  const g = view.guests;
  const m = view.money;
  const bookings = m.bookings.filter((b) => b.data.status !== "cancelled");
  const agreed = bookings.reduce((s, b) => s + b.data.amount, 0);
  const fns = [...(d.functions ?? [])].sort((a, b) => `${a.date}T${a.start}`.localeCompare(`${b.date}T${b.start}`));
  const canEdit = can("events", "edit");

  const stats: ReactNode[] = [];
  if (can("guests")) stats.push(<Stat key="guests" label="Guests coming" value={num(g.yes)} detail={g.total ? `${plural(g.total, "invitation")}, ${num(g.waiting)} not replied` : "No guest list yet"} to="?tab=guests" />);
  if (can("vendors")) stats.push(<Stat key="vendors" label="Vendors booked" value={num(bookings.length)} detail={bookings.length ? `${moneyShort(agreed)} agreed` : "None booked yet"} to="?tab=vendors" />);
  if (can("billing")) {
    stats.push(<Stat key="received" label="Received from the customer" value={moneyShort(m.received)} detail={m.dueFromCustomer ? `${moneyShort(m.dueFromCustomer)} more due on invoices sent` : m.received ? "Nothing due right now" : "No payments yet"} to="?tab=money" />);
    stats.push(<Stat key="margin" label="Margin" value={moneyShort(m.margin)} tone={m.margin < 0 ? "bad" : undefined} detail={m.marginPct !== null ? `${pct(m.marginPct)} after vendors and expenses` : "Shows once there's a contract value"} to="?tab=money" />);
  }
  if (stats.length < 2) stats.push(<Stat key="run" label="On the run sheet" value={num(view.run.length)} detail={`${num(view.run.filter((r) => r.data.done).length)} done`} to="?tab=run" />);
  if (stats.length < 2) stats.push(<Stat key="tasks" label="Tasks to do" value={num(view.tasks.filter((t) => t.data.status !== "done").length)} detail={`${num(view.tasks.length)} in all`} />);

  return (
    <div className="ev-stack">
      <StatGrid count={stats.length}>{stats}</StatGrid>
      <div className="grid-3">
        <Card
          title="Functions"
          sub="Each part of the event, with its date, times and venue."
          actions={
            canEdit && (
              <Button size="small" icon={fns.length ? "edit" : "plus"} onClick={() => setEditingFns(true)}>
                {fns.length ? "Edit functions" : "Add functions"}
              </Button>
            )
          }
        >
          {fns.length ? (
            <ol className="ev-fns">
              {fns.map((f) => (
                <li key={f.id} className="ev-fn" data-today={f.date === today || undefined}>
                  <DateTile date={f.date || d.start} tone={f.date === today ? "live" : undefined} />
                  <div className="ev-fn__main">
                    <p className="ev-fn__name">{f.name}</p>
                    <p className="muted small">{[f.date ? formatDate(f.date, { weekday: true, noYear: f.date.slice(0, 4) === today.slice(0, 4) }) : "", timeRange(f.start, f.end), f.venue].filter(Boolean).join(" · ")}</p>
                  </div>
                  {f.date === today && <Badge tone="warn">Today</Badge>}
                </li>
              ))}
            </ol>
          ) : (
            <Empty icon="calendar" title="No functions yet">
              <p>Add each part of the event, like a mehendi, a conference day or an awards night, with its date, times and venue.</p>
            </Empty>
          )}
        </Card>
        <Card title="About">
          <KeyValues
            items={[
              ["Customer", d.customer_name],
              ["Type", typeLabel(d.type)],
              ["Dates", dateRange(d.start, d.end, today, true)],
              ["City", d.city],
              ["Main venue", d.venue],
              ["Guests expected", d.guests ? num(d.guests) : ""],
              ["Customer's budget", can("billing") && d.budget ? money(d.budget) : ""],
              ["Lead planner", userName(d.owner)],
              ["Enquiry", d.enquiry_id && can("enquiries") ? <Link to={`/enquiries/${d.enquiry_id}`}>Open the enquiry</Link> : ""],
            ]}
          />
          {d.notes && <p className="ev-pre ev-notesline">{d.notes}</p>}
        </Card>
      </div>
      <RecordDialog entity="event" id={e.id} open={editingFns} onClose={() => setEditingFns(false)} only={["functions"]} title="Functions" intro="One row for each part of the event. The run sheet and check-in use them." />
    </div>
  );
}

// ---------- Run sheet ----------

function RunSheet({ view, today }: { view: EventView; today: string }) {
  const can = useCan();
  const now = useLocalNow();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const vendorName = useVendorNames(can("vendors"));
  const booked = useMemo(() => new Map(view.money.bookings.map((b) => [b.data.vendor_id, b.data.vendor_name])), [view.money.bookings]);
  const nameOf = (id: string) => vendorName(id) || booked.get(id) || "";
  const e = view.event;
  const canEdit = can("events", "edit");
  const days = useMemo(() => {
    const map = new Map<string, Rec<Run>[]>();
    for (const r of view.run) {
      const day = r.data.at.slice(0, 10);
      map.set(day, [...(map.get(day) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [view.run]);
  const fns = e.data.functions ?? [];
  const live = isOn(e.data.start, e.data.end, today);
  const startAt = `${live ? today : e.data.start}T${live ? `${String(Math.min(23, now.hour + 1)).padStart(2, "0")}:00` : "10:00"}`;
  const done = view.run.filter((r) => r.data.done).length;

  return (
    <Card
      title="Run sheet"
      sub={view.run.length ? `What happens when, and who's on it. ${num(done)} of ${num(view.run.length)} done; tick each one off as it happens.` : "What happens when, and who's on it."}
      actions={
        canEdit && (
          <Button variant="primary" size="small" icon="plus" onClick={() => setAdding(true)}>
            Add to the run sheet
          </Button>
        )
      }
    >
      {days.length ? (
        <div className="ev-stack">
          {days.map(([day, items]) => {
            const full = formatDate(day, { weekday: true, noYear: day.slice(0, 4) === today.slice(0, 4) });
            const rel = relativeDay(day, today);
            const dayFns = fns.filter((f) => f.date === day);
            return (
              <section key={day} className="ev-runday" aria-label={rel === full ? full : `${rel}, ${full}`}>
                <header className="ev-runday__head">
                  <h3 className="ev-runday__title">{rel === full ? full : `${rel}, ${full}`}</h3>
                  {dayFns.length > 0 && (
                    <p className="ev-runday__fns">
                      {dayFns.map((f) => (
                        <span key={f.id} className="ev-chip">
                          {[f.name, timeRange(f.start, f.end)].filter(Boolean).join(" ")}
                        </span>
                      ))}
                    </p>
                  )}
                </header>
                <RunTimeline items={items} nowAt={day === now.date ? now.at : null} editable={canEdit} vendorName={nameOf} onOpen={canEdit ? (r) => setOpen(r.id) : undefined} />
              </section>
            );
          })}
        </div>
      ) : (
        <Empty icon="clock" title="No run sheet yet">
          <p>Add each step of the day with its time and who's on it, from the decor team arriving to the send-off. On the day, tick them off as they happen.</p>
        </Empty>
      )}
      <RecordDialog entity="runsheet" open={adding} onClose={() => setAdding(false)} initial={{ event_id: e.id, at: startAt }} exclude={["event_id", "function_id"]} title="Add to the run sheet" saveLabel="Add it to the run sheet" />
      <RecordDialog entity="runsheet" id={open} open={!!open} onClose={() => setOpen(null)} exclude={["event_id", "function_id"]} title="Change this step" />
    </Card>
  );
}

// ---------- Planning ----------

function Planning({ view, today }: { view: EventView; today: string }) {
  const can = useCan();
  const toast = useToast();
  const userName = useUserName();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const canEdit = can("work", "edit");
  const server = useMemo(() => Object.fromEntries(view.tasks.map((t) => [t.id, t.data.status])), [view.tasks]);
  const local = useLocalValues(server);
  const setStatus = useAction((v: { id: string; status: string }) => patch(`/r/task/${v.id}`, { status: v.status }));
  const byDue = (a: Rec<Task>, b: Rec<Task>) => (a.data.due || "9999").localeCompare(b.data.due || "9999");
  const todo = view.tasks.filter((t) => t.data.status !== "done").sort(byDue);
  const done = view.tasks.filter((t) => t.data.status === "done").sort(byDue);

  const tick = (t: Rec<Task>, on: boolean) => {
    const status = on ? "done" : "todo";
    local.set(t.id, status);
    setStatus.mutate(
      { id: t.id, status },
      {
        onSuccess: () => toast(on ? `Done: ${t.data.title}` : `Back on the list: ${t.data.title}`),
        onError: (err) => {
          local.drop(t.id);
          toast(err.message || "Couldn't save that. Try again.", "error");
        },
      },
    );
  };

  const row = (t: Rec<Task>) => {
    const status = local.get(t.id) ?? t.data.status;
    const isDone = status === "done";
    const late = !isDone && !!t.data.due && t.data.due < today;
    return (
      <li key={t.id} className="ev-task" data-done={isDone || undefined}>
        {canEdit ? (
          <label className="ev-tick" title={isDone ? "Done. Untick to put it back on the list." : "Tick when it's done"}>
            <input type="checkbox" checked={isDone} onChange={(ev) => tick(t, ev.target.checked)} />
            <span className="sr-only">Done: {t.data.title}</span>
          </label>
        ) : (
          <span className="ev-tick ev-tick--read" aria-label={isDone ? "Done" : "Not done"}>
            {isDone && <Icon name="check" />}
          </span>
        )}
        <div className="ev-task__main">
          {canEdit ? (
            <button type="button" className="ev-linklike ev-task__title" onClick={() => setOpen(t.id)}>
              {t.data.title}
            </button>
          ) : (
            <span className="ev-task__title">{t.data.title}</span>
          )}
          <span className="ev-task__sub" data-late={late || undefined}>
            {[t.data.due ? dueWords(t.data.due, today) : "No due date", userName(t.data.assignee)].filter(Boolean).join(" · ")}
          </span>
        </div>
        <span className="ev-task__end">
          {t.data.priority === "high" && !isDone && <Badge tone="bad">High priority</Badge>}
          {!["todo", "done"].includes(status) && <Status options={statusesOf("task")} value={status} />}
        </span>
      </li>
    );
  };

  return (
    <Card
      title="Planning"
      sub={view.tasks.length ? `${num(todo.length)} to do, ${num(done.length)} done.` : "What needs doing before the day, and who's on it."}
      actions={
        canEdit && (
          <Button variant="primary" size="small" icon="plus" onClick={() => setAdding(true)}>
            Add task
          </Button>
        )
      }
    >
      {todo.length ? (
        <ul className="ev-tasks">{todo.map(row)}</ul>
      ) : view.tasks.length ? (
        <p className="muted">Everything's done.</p>
      ) : (
        <Empty icon="checklist" title="No tasks yet">
          <p>Add what needs doing before the day, like the final count to the caterer or the rooming list, each with a due date and who's on it.</p>
        </Empty>
      )}
      {done.length > 0 && (
        <div className="ev-donefold">
          <More label={`Done (${num(done.length)})`}>
            <ul className="ev-tasks">{done.map(row)}</ul>
          </More>
        </div>
      )}
      <RecordDialog entity="task" open={adding} onClose={() => setAdding(false)} initial={{ parent_entity: "event", parent_id: view.event.id }} exclude={["period", "minutes"]} title="Add a task" saveLabel="Add the task" />
      <RecordDialog entity="task" id={open} open={!!open} onClose={() => setOpen(null)} exclude={["period", "minutes"]} title="Change this task" />
    </Card>
  );
}
