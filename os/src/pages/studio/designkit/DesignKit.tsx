// /kit: Studio OS's design kit on one page, with made-up sample data (a
// website project for the demo client Saffron Table), so the look can be
// judged in one place. Everything here works on the sample data in this
// page only: nothing is saved. For review shots, ?open=i5 opens an item's
// side panel and ?select=i2,i6 selects rows (the bulk bar).
import { useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { useBoot } from "../../../app/boot.tsx";
import { Button, PageHead } from "../../../components/ui.tsx";
import { GROUP_SHADES, PRIORITY_FILLS, STATUS_FILLS } from "../../../../shared/products/studio/colours.ts";
import { GROUP_COLOURS, PRIORITIES, STATUS_COLOURS, type GroupColour, type Priority, type StatusColour } from "../../../../shared/products/studio/vocab.ts";
import { Avatar, BoardTable, Breadcrumbs, BulkBar, DateCell, EmptyState, Legend, PeopleCell, PriorityCell, ProgressBar, ProgressRing, SidePanel, Skeleton, StatusBar, StatusPill, TimelineCell, Toolbar, ViewTabs, WidgetCard, type BoardColumn, type BoardView, type Person, type StatusOption } from "../ui/index.ts";
import "./designkit.css";

const STATUSES: StatusOption[] = [
  { value: "not_started", label: "Not started", colour: "grey" },
  { value: "working", label: "Working on it", colour: "orange" },
  { value: "stuck", label: "Stuck", colour: "red" },
  { value: "waiting_client", label: "Waiting on client", colour: "purple" },
  { value: "review", label: "In review", colour: "blue" },
  { value: "done", label: "Done", colour: "green" },
];
const TEAM: Person[] = [
  { id: "u1", name: "Neelesh Jain" },
  { id: "u2", name: "Riya Sharma" },
  { id: "u3", name: "Kabir Rao" },
];
const COLOUR_USES: Record<StatusColour, string> = {
  grey: "Not started, Draft, Lead",
  orange: "Working on it, Asked, On hold",
  red: "Stuck, Changes asked, Urgent",
  purple: "Waiting on client, Waiting for approval",
  blue: "In review, Onboarding, Given, Sent",
  green: "Done, Active, Approved, Checked, Published",
  dark: "Left, Closed, Cancelled",
};
const COLOUR_NAMES: Record<string, string> = { grey: "Grey", orange: "Orange", red: "Red", purple: "Purple", blue: "Blue", green: "Green", dark: "Dark", teal: "Teal", pink: "Pink", navy: "Navy", brown: "Brown" };

interface Item {
  id: string;
  stage: string;
  title: string;
  status: string;
  priority: Priority;
  owner: string[];
  start: string;
  due: string;
}

const STAGES: { id: string; title: string; colour: GroupColour }[] = [
  { id: "kickoff", title: "Kick-off and content", colour: "blue" },
  { id: "design", title: "Design", colour: "purple" },
  { id: "build", title: "Build and test", colour: "green" },
];

/** today + n days, as YYYY-MM-DD. */
const plus = (today: string, n: number) => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const sample = (t: string): Item[] => [
  { id: "i1", stage: "kickoff", title: "Kick-off call and goals", status: "done", priority: "medium", owner: ["u1"], start: plus(t, -21), due: plus(t, -18) },
  { id: "i2", stage: "kickoff", title: "Collect brand files and photos", status: "waiting_client", priority: "high", owner: ["u2"], start: plus(t, -16), due: plus(t, -2) },
  { id: "i3", stage: "kickoff", title: "Content check of the current site", status: "done", priority: "medium", owner: ["u3"], start: plus(t, -16), due: plus(t, -9) },
  { id: "i4", stage: "kickoff", title: "Sitemap and page list", status: "review", priority: "low", owner: ["u2", "u1"], start: plus(t, -8), due: plus(t, 1) },
  { id: "i5", stage: "design", title: "Home page design", status: "working", priority: "high", owner: ["u3"], start: plus(t, -5), due: plus(t, 6) },
  { id: "i6", stage: "design", title: "Table booking flow", status: "stuck", priority: "critical", owner: ["u2"], start: plus(t, -6), due: plus(t, -1) },
  { id: "i7", stage: "design", title: "Menu and locations pages", status: "not_started", priority: "medium", owner: ["u3"], start: plus(t, 3), due: plus(t, 12) },
  { id: "i8", stage: "design", title: "Design sign-off", status: "not_started", priority: "high", owner: [], start: plus(t, 13), due: plus(t, 15) },
  { id: "i9", stage: "build", title: "Build the pages", status: "not_started", priority: "medium", owner: ["u3", "u1", "u2"], start: plus(t, 16), due: plus(t, 30) },
  { id: "i10", stage: "build", title: "Speed and search checks", status: "not_started", priority: "low", owner: ["u1"], start: plus(t, 28), due: plus(t, 33) },
  { id: "i11", stage: "build", title: "Launch checklist", status: "not_started", priority: "critical", owner: ["u2"], start: plus(t, 34), due: plus(t, 35) },
];

function Section({ id, title, sub, children }: { id: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section className="kit-section" aria-labelledby={`kit-${id}`}>
      <header className="kit-section__head">
        <h2 id={`kit-${id}`}>{title}</h2>
        <p>{sub}</p>
      </header>
      {children}
    </section>
  );
}

function Spec({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return (
    <div className="kit-spec">
      <p className="kit-spec__label">{label}</p>
      <div className="kit-spec__demo">{children}</div>
      {note && <p className="kit-spec__note">{note}</p>}
    </div>
  );
}

export function DesignKit() {
  const today = useBoot().today;
  const [params] = useSearchParams();
  const [items, setItems] = useState<Item[]>(() => sample(today));
  const [view, setView] = useState<BoardView>("table");
  const [q, setQ] = useState("");
  const [person, setPerson] = useState("");
  const [status, setStatus] = useState("");
  const [hideDone, setHideDone] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(params.get("select")?.split(",").filter(Boolean) ?? []));
  const [open, setOpen] = useState<string | null>(() => params.get("open"));
  const [cell, setCell] = useState({ status: "working", priority: "high" as Priority, owner: ["u2"], team: ["u1", "u2", "u3"], due: plus(today, -3), date: plus(today, 4) });
  const patch = (id: string, change: Partial<Item>) => setItems((list) => list.map((it) => (it.id === id ? { ...it, ...change } : it)));
  const shown = items.filter((it) => (!q || it.title.toLowerCase().includes(q.toLowerCase())) && (!person || it.owner.includes(person)) && (!status || it.status === status) && (!hideDone || it.status !== "done"));
  const groups = STAGES.map((s) => ({ ...s, rows: shown.filter((it) => it.stage === s.id) }));
  const columns = useMemo<BoardColumn<Item>[]>(
    () => [
      { key: "owner", label: "Owner", width: 150, phone: true, render: (it) => <PeopleCell value={it.owner} people={TEAM} onChange={(owner) => patch(it.id, { owner })} /> },
      { key: "status", label: "Status", width: 160, fill: true, phone: true, render: (it) => <StatusPill value={it.status} options={STATUSES} onChange={(v) => patch(it.id, { status: v })} />, summary: (rows) => <StatusBar values={rows.map((r) => r.status)} options={STATUSES} /> },
      { key: "priority", label: "Priority", width: 130, fill: true, render: (it) => <PriorityCell value={it.priority} onChange={(v) => patch(it.id, { priority: v })} /> },
      { key: "due", label: "Due", width: 120, phone: true, render: (it) => <DateCell value={it.due} today={today} done={it.status === "done"} onChange={(v) => v && patch(it.id, { due: v })} /> },
      {
        key: "timeline",
        label: "Timeline",
        width: 180,
        render: (it) => <TimelineCell start={it.start} end={it.due} today={today} done={it.status === "done"} colour={STAGES.find((s) => s.id === it.stage)?.colour} />,
        summary: (rows) => (rows.length ? <TimelineCell start={rows.map((r) => r.start).sort()[0]} end={rows.map((r) => r.due).sort().at(-1)} today={today} done={rows.every((r) => r.status === "done")} colour="grey" /> : null),
      },
    ],
    [today],
  );
  const select = (ids: string[], on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      for (const id of ids) if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const add = (stage: string, title: string) => setItems((list) => [...list, { id: `n${Date.now()}`, stage, title, status: "not_started", priority: "medium", owner: [], start: today, due: plus(today, 7) }]);
  const item = items.find((it) => it.id === open) ?? null;
  const done = items.filter((it) => it.status === "done").length;
  const overdue = items.filter((it) => it.status !== "done" && it.due < today);
  return (
    <div className="kit">
      <PageHead title="Design kit" sub="Every piece Studio OS pages are built from, with made-up sample data, so the look can be judged in one place. Changes here aren't saved." />

      <Section id="colours" title="Colours" sub="Status cells are filled with colour and always say their words; every text colour passes 4.5:1 on its fill.">
        <div className="kit-swatches">
          {STATUS_COLOURS.map((c) => (
            <div key={c} className="kit-swatch">
              <span className="st-fill" style={{ ["--fill" as string]: STATUS_FILLS[c].fill, ["--on-fill" as string]: STATUS_FILLS[c].text }}>
                {COLOUR_NAMES[c]}
              </span>
              <p>{COLOUR_USES[c]}</p>
            </div>
          ))}
        </div>
        <h3 className="kit-sub">Stage colours</h3>
        <ul className="kit-groups">
          {GROUP_COLOURS.map((c) => (
            <li key={c} style={{ ["--g-strip" as string]: GROUP_SHADES[c].strip, ["--g-title" as string]: GROUP_SHADES[c].title }}>
              <span className="kit-groups__strip" aria-hidden="true" />
              {COLOUR_NAMES[c]} stage
            </li>
          ))}
        </ul>
        <h3 className="kit-sub">Priorities</h3>
        <div className="kit-row">
          {PRIORITIES.map((p) => (
            <span key={p.value} className="kit-priority">
              <PriorityCell value={p.value} />
            </span>
          ))}
          <span className="kit-hint">Low&apos;s blue is light, so it takes near-black text ({PRIORITY_FILLS.low.text}).</span>
        </div>
        <Legend options={STATUSES} />
      </Section>

      <Section id="cells" title="Cells" sub="The parts board rows are built from. Click one, or Tab to it and press Enter, to change it; Escape closes the picker.">
        <div className="kit-specs">
          <Spec label="Status" note="A picker of coloured buttons.">
            <StatusPill value={cell.status} options={STATUSES} onChange={(v) => setCell((c) => ({ ...c, status: v }))} />
          </Spec>
          <Spec label="Priority" note="Critical carries a warning icon.">
            <PriorityCell value={cell.priority} onChange={(v) => setCell((c) => ({ ...c, priority: v }))} />
          </Spec>
          <Spec label="Owner" note="One person, picked from the team.">
            <PeopleCell value={cell.owner} people={TEAM} onChange={(owner) => setCell((c) => ({ ...c, owner }))} />
          </Spec>
          <Spec label="People" note="Several people: an avatar stack.">
            <PeopleCell value={cell.team} people={TEAM} multiple max={2} label="People" onChange={(team) => setCell((c) => ({ ...c, team }))} />
          </Spec>
          <Spec label="Due, overdue" note="Red with a flag: passed and not done.">
            <DateCell value={cell.due} today={today} onChange={(v) => v && setCell((c) => ({ ...c, due: v }))} />
          </Spec>
          <Spec label="Due, done" note="Passed, but done: not flagged.">
            <DateCell value={cell.due} today={today} done />
          </Spec>
          <Spec label="Due, coming" note="A date input when changed.">
            <DateCell value={cell.date} today={today} onChange={(v) => v && setCell((c) => ({ ...c, date: v }))} />
          </Spec>
          <Spec label="Timeline" note="The part behind us is filled.">
            <TimelineCell start={plus(today, -6)} end={plus(today, 8)} today={today} colour="purple" />
          </Spec>
          <Spec label="Timeline, done" note="Filled once the work is done.">
            <TimelineCell start={plus(today, 2)} end={plus(today, 9)} today={today} done colour="green" />
          </Spec>
          <Spec label="Avatars" note="Initials on a colour from the name.">
            <span className="kit-row">
              {TEAM.map((p) => (
                <Avatar key={p.id} name={p.name} size={32} />
              ))}
            </span>
          </Spec>
        </div>
      </Section>

      <Section id="board" title="A project board" sub="Groups are the project's stages. Arrow keys move between cells, Enter changes one, and the checkboxes bring up the bar for several items.">
        <div className="kit-board">
          <Breadcrumbs items={[{ label: "Clients", to: "/kit" }, { label: "Saffron Table", to: "/kit" }, { label: "Website" }]} />
          <div className="kit-board__titles">
            <h3 className="kit-board__title">Website</h3>
            <p className="kit-board__sub">A new website for the restaurant group: menus, locations and table booking.</p>
          </div>
          <ViewTabs value={view} onChange={setView} controls="kit-view" />
          <div id="kit-view" role="tabpanel" aria-label={`${view} view`} className="kit-board__view">
            {view === "table" ? (
              <>
                <Toolbar onNew={() => add("kickoff", "New item")} search={q} onSearch={setQ} people={TEAM} person={person} onPerson={setPerson} statuses={STATUSES} status={status} onStatus={setStatus} hideDone={hideDone} onHideDone={setHideDone} />
                {shown.length ? (
                  <BoardTable label="Website board" groupLevel={4} groups={groups.filter((g) => g.rows.length || (!q && !person && !status && !hideDone))} columns={columns} titleOf={(it) => it.title} onOpen={(it) => setOpen(it.id)} onAdd={add} selected={selected} onSelect={select} />
                ) : (
                  <EmptyState icon="search" title="No items match these filters" action={<Button onClick={() => (setQ(""), setPerson(""), setStatus(""), setHideDone(false))}>Clear the filters</Button>}>
                    <p>Try another word, person or status, or show every item again.</p>
                  </EmptyState>
                )}
                <Legend options={STATUSES} />
              </>
            ) : (
              <p className="kit-hint kit-board__soon">This is the tab strip. The {view} view itself comes with the project board; the kit shows the table.</p>
            )}
          </div>
        </div>
        <BulkBar count={selected.size} onClear={() => setSelected(new Set())}>
          <Button size="small" variant="quiet" icon="check" onClick={() => (setItems((l) => l.map((it) => (selected.has(it.id) ? { ...it, status: "done" } : it))), setSelected(new Set()))}>
            Mark done
          </Button>
          <label className="kit-move">
            <span className="sr-only">Move the selected items to a stage</span>
            <select
              value=""
              onChange={(e) => {
                const stage = e.target.value;
                if (!stage) return;
                setItems((l) => l.map((it) => (selected.has(it.id) ? { ...it, stage } : it)));
                setSelected(new Set());
              }}
            >
              <option value="">Move to stage</option>
              {STAGES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          <Button size="small" variant="quiet" icon="trash" onClick={() => (setItems((l) => l.filter((it) => !selected.has(it.id))), setSelected(new Set()))}>
            Delete
          </Button>
        </BulkBar>
        <SidePanel
          open={!!item}
          onClose={() => setOpen(null)}
          title={item?.title}
          sub={item ? `${STAGES.find((s) => s.id === item.stage)?.title} · Website · Saffron Table` : undefined}
          head={
            item && (
              <dl className="st-panel__fields">
                <dt>Status</dt>
                <dd>
                  <StatusPill value={item.status} options={STATUSES} onChange={(v) => patch(item.id, { status: v })} />
                </dd>
                <dt>Owner</dt>
                <dd>
                  <PeopleCell value={item.owner} people={TEAM} onChange={(owner) => patch(item.id, { owner })} />
                </dd>
                <dt>Due</dt>
                <dd>
                  <DateCell value={item.due} today={today} done={item.status === "done"} onChange={(v) => v && patch(item.id, { due: v })} />
                </dd>
                <dt>Timeline</dt>
                <dd>
                  <TimelineCell start={item.start} end={item.due} today={today} done={item.status === "done"} colour={STAGES.find((s) => s.id === item.stage)?.colour} />
                </dd>
                <dt>Priority</dt>
                <dd>
                  <PriorityCell value={item.priority} onChange={(v) => patch(item.id, { priority: v })} />
                </dd>
              </dl>
            )
          }
          tabs={[
            {
              id: "updates",
              label: "Updates",
              panel: (
                <ul className="kit-updates">
                  <li>
                    <Avatar name="Riya Sharma" size={32} />
                    <div>
                      <p className="kit-updates__who">
                        Riya Sharma <span>· sample update</span>
                      </p>
                      <p>Shared the first draft with the client and asked for their photos by Friday.</p>
                    </div>
                  </li>
                </ul>
              ),
            },
            { id: "files", label: "Files", panel: <EmptyState icon="file" title="No files on this item yet">Files added to the item show here, with their versions.</EmptyState> },
            { id: "activity", label: "Activity", panel: <p className="kit-hint">Each change to the item shows here: who changed what, and when.</p> },
          ]}
        />
      </Section>

      <Section id="summary" title="Status bar and progress" sub="The summary under each group: a bar split by each status's share. Hover over it, or Tab to it, for the counts.">
        <div className="kit-specs kit-specs--wide">
          <Spec label="Status bar, whole project">
            <StatusBar values={items.map((it) => it.status)} options={STATUSES} />
          </Spec>
          <Spec label="Progress bar">
            <ProgressBar value={(done / Math.max(1, items.length)) * 100} label="Website progress" />
          </Spec>
          <Spec label="Progress ring">
            <ProgressRing value={(done / Math.max(1, items.length)) * 100} label="Website progress" />
          </Spec>
        </div>
      </Section>

      <Section id="widgets" title="Dashboard cards" sub="White cards in a grid, each saying what it counts. The numbers here come from the sample board above.">
        <div className="kit-widgets">
          <WidgetCard title="Items done" sub="On the sample board">
            <p className="kit-number">
              {done} <span>of {items.length}</span>
            </p>
          </WidgetCard>
          <WidgetCard title="Overdue" sub="Past their due date and not done">
            <p className="kit-number" data-bad={overdue.length > 0 || undefined}>
              {overdue.length}
            </p>
          </WidgetCard>
          <WidgetCard title="Where the work is" sub="Every item, by status">
            <StatusBar values={items.map((it) => it.status)} options={STATUSES} />
          </WidgetCard>
          <WidgetCard title="Overdue items" sub="Oldest first">
            {overdue.length ? (
              <ul className="kit-list">
                {[...overdue]
                  .sort((a, b) => a.due.localeCompare(b.due))
                  .map((it) => (
                    <li key={it.id}>
                      <span>{it.title}</span>
                      <DateCell value={it.due} today={today} />
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="kit-hint">Nothing is overdue.</p>
            )}
          </WidgetCard>
        </div>
      </Section>

      <Section id="states" title="Empty and loading" sub="Empty states say what will show and offer the next step; boards load with grey rows, not a spinner.">
        <div className="kit-states">
          <EmptyState icon="briefcase" title="No projects for this client yet" action={<Button variant="primary" icon="plus" onClick={() => add("kickoff", "New item")}>Add an item to the sample board</Button>}>
            <p>Start one from a service playbook: its stages, items and dates are filled in for you.</p>
          </EmptyState>
          <Skeleton rows={5} label="Loading the board" />
        </div>
      </Section>
    </div>
  );
}
