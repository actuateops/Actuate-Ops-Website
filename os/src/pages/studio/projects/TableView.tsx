// A project's Table view: its stages as coloured groups (collapse, counts,
// a summary row with the status bar and the stage's time span), items
// edited in place (status, owner, priority, due date, start-to-due
// timeline, Show to client), "+ Add item" in each stage, stages added,
// renamed, recoloured, reordered and deleted, rows selected for the bulk
// bar, and filters (person, status, search, Hide done). Arrow keys move
// between cells (the kit's BoardTable). Every change shows at once and is
// put back with a toast if the save fails (data.ts).
import { useMemo, useRef, useState, type FormEvent } from "react";
import { Button } from "../../../components/ui.tsx";
import { ConfirmDialog, Dialog } from "../../../components/Dialog.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { ITEM_STATUSES } from "../../../../shared/products/studio/entities/projects.ts";
import { GROUP_SHADES } from "../../../../shared/products/studio/colours.ts";
import { GROUP_COLOURS, type GroupColour } from "../../../../shared/products/studio/vocab.ts";
import { BoardTable, BulkBar, DateCell, EmptyState, Legend, PeopleCell, Popover, PriorityCell, StatusBar, StatusPill, TimelineCell, Toolbar, type BoardColumn, type BoardGroup } from "../ui/index.ts";
import { ShowToClient, TimelineEdit } from "./cells.tsx";
import type { BoardActions, BoardData, ItemView, StageView } from "./data.ts";
import { useOpenItem } from "./open.ts";
const COLOUR_WORDS: Record<GroupColour, string> = { blue: "Blue", purple: "Purple", green: "Green", orange: "Orange", red: "Red", teal: "Teal", pink: "Pink", navy: "Navy", brown: "Brown", grey: "Grey" };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export function TableView({ data, actions }: { data: BoardData; actions: BoardActions }) {
  const { project, today, people, rights } = data;
  const stages = useMemo(() => [...data.stages].sort((a, b) => a.order - b.order), [data.stages]);
  const [q, setQ] = useState("");
  const [person, setPerson] = useState("");
  const [status, setStatus] = useState("");
  const [hideDone, setHideDone] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const [newItem, setNewItem] = useState(false);
  const [stageForm, setStageForm] = useState<StageView | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const openItem = useOpenItem();
  const colourOf = (stageId: string) => stages.find((s) => s.id === stageId)?.colour ?? "grey";
  const filtering = !!(q || person || status || hideDone);
  const words = q.trim().toLowerCase();
  const shown = data.items.filter((it) => (!words || it.title.toLowerCase().includes(words)) && (!person || it.owner === person) && (!status || it.status === status) && (!hideDone || it.status !== "done"));
  const selected = new Set([...picked].filter((id) => data.items.some((i) => i.id === id)));
  const ids = [...selected];
  const edit = rights.edit;
  const columns = useMemo<BoardColumn<ItemView>[]>(
    () => [
      { key: "owner", label: "Owner", width: 120, phone: true, render: (it) => <PeopleCell value={it.owner ? [it.owner] : []} people={people} onChange={edit ? (v) => void actions.changeItem(it.id, { owner: v[0] ?? "" }, "change the owner") : undefined} /> },
      {
        key: "status",
        label: "Status",
        width: 140,
        fill: true,
        phone: true,
        render: (it) => <StatusPill value={it.status} options={ITEM_STATUSES} onChange={edit ? (v) => void actions.changeItem(it.id, { status: v }, "change the status") : undefined} />,
        summary: (rows) => <StatusBar values={rows.map((r) => r.status)} options={ITEM_STATUSES} />,
      },
      { key: "priority", label: "Priority", width: 104, fill: true, render: (it) => <PriorityCell value={it.priority} onChange={edit ? (v) => void actions.changeItem(it.id, { priority: v }, "change the priority") : undefined} /> },
      { key: "due", label: "Due", width: 120, phone: true, render: (it) => <DateCell value={it.due} today={today} done={it.status === "done"} onChange={edit ? (v) => void actions.changeItem(it.id, { due: v ?? "" }, "change the due date") : undefined} /> },
      {
        key: "timeline",
        label: "Timeline",
        width: 168,
        render: (it) => <TimelineEdit start={it.start} due={it.due} today={today} done={it.status === "done"} colour={colourOf(it.stage_id)} onChange={edit ? (d) => void actions.changeItem(it.id, d, "change the dates") : undefined} />,
        summary: (rows) => {
          const starts = rows.map((r) => r.start || r.due).filter(Boolean).sort();
          const ends = rows.map((r) => r.due || r.start).filter(Boolean).sort();
          return starts.length ? <TimelineCell start={starts[0]} end={ends.at(-1)} today={today} done={rows.every((r) => r.status === "done")} colour={colourOf(rows[0]!.stage_id)} /> : null;
        },
      },
      { key: "client", label: "Show to client", width: 120, phone: true, render: (it) => <ShowToClient value={it.show_client} title={it.title} onChange={edit ? (v) => void actions.changeItem(it.id, { show_client: v }, v ? "show it to the client" : "hide it from the client") : undefined} /> },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [people, today, edit, stages],
  );
  const groups: BoardGroup<ItemView>[] = stages
    .map((s, i) => ({
      id: s.id,
      title: s.name,
      colour: s.colour,
      rows: shown.filter((it) => it.stage_id === s.id).sort((a, b) => a.order - b.order),
      actions: (
        <>
          {!s.client_visible && (
            <span className="sx-hidden">
              <Icon name="users" />
              Team only: the client doesn&apos;t see this stage
            </span>
          )}
          {edit && <StageMenu stage={s} first={i === 0} last={i === stages.length - 1} onEdit={() => setStageForm(s)} onMove={(d) => void actions.orderStages(moved(stages, s.id, d))} onVisible={(v) => void actions.changeStage(s.id, { client_visible: v })} />}
        </>
      ),
    }))
    .filter((g) => g.rows.length || !filtering);
  const select = (list: string[], on: boolean) =>
    setPicked((cur) => {
      const n = new Set(cur);
      for (const id of list) if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const clearFilters = () => (setQ(""), setPerson(""), setStatus(""), setHideDone(false));
  const bulk = (change: Partial<ItemView>, what: string, clear = false) => {
    void actions.changeItems(ids, change, what);
    if (clear) setPicked(new Set());
  };
  if (!stages.length)
    return (
      <>
        <EmptyState
          icon="layers"
          title="This project has no stages yet"
          action={
            edit ? (
              <Button variant="primary" icon="plus" onClick={() => setStageForm("new")}>
                Add a stage
              </Button>
            ) : undefined
          }
        >
          <p>Stages are the board&apos;s groups, such as Kick-off, Design and Launch. Add the first one, then add its items.</p>
        </EmptyState>
        <StageDialog stage={stageForm} items={data.items} onClose={() => setStageForm(null)} actions={actions} />
      </>
    );
  return (
    <div className="sx-table">
      <Toolbar onNew={edit ? () => setNewItem(true) : undefined} newLabel="New item" search={q} onSearch={setQ} searchLabel="Search this board's items" people={people} person={person} onPerson={setPerson} statuses={ITEM_STATUSES} status={status} onStatus={setStatus} hideDone={hideDone} onHideDone={setHideDone}>
        {filtering && (
          <button type="button" className="sx-clear" onClick={clearFilters}>
            Clear the filters
          </button>
        )}
      </Toolbar>
      {groups.length ? (
        <BoardTable label={`${project.name} board`} groups={groups} columns={columns} titleOf={(it) => it.title} titleLabel="Item" titleWidth={286} onOpen={(it) => void (it.id.startsWith("new-") || openItem(it.id))} onAdd={edit ? (stageId, title) => void actions.addItem(stageId, title) : undefined} selected={edit ? selected : undefined} onSelect={edit ? select : undefined} />
      ) : (
        <EmptyState icon="search" title="No items match these filters" action={<Button onClick={clearFilters}>Clear the filters</Button>}>
          <p>Try another word, person or status, or show every item again.</p>
        </EmptyState>
      )}
      <div className="sx-under">
        {edit && (
          <Button icon="plus" onClick={() => setStageForm("new")}>
            Add a stage
          </Button>
        )}
        <Legend options={ITEM_STATUSES} title="What the status colours mean" />
      </div>
      {edit && (
        <BulkBar count={selected.size} onClear={() => setPicked(new Set())}>
          <BulkSelect label="Status" options={ITEM_STATUSES.map((s) => ({ value: s.value, label: s.label }))} onPick={(v) => bulk({ status: v }, "change the status")} />
          <BulkSelect label="Owner" options={[...people.map((p) => ({ value: p.id, label: p.name })), { value: "-", label: "Nobody yet" }]} onPick={(v) => bulk({ owner: v === "-" ? "" : v }, "change the owner")} />
          <BulkSelect label="Move to stage" options={stages.map((s) => ({ value: s.id, label: s.name }))} onPick={(v) => bulk({ stage_id: v }, "move the items", true)} />
          <Button size="small" variant="quiet" icon="eye" onClick={() => bulk({ show_client: true }, "show the items to the client")}>
            Show to client
          </Button>
          <Button size="small" variant="quiet" icon="users" onClick={() => bulk({ show_client: false }, "hide the items from the client")}>
            Team only
          </Button>
          <Button size="small" variant="quiet" icon="trash" onClick={() => setConfirmDelete(true)}>
            Delete
          </Button>
        </BulkBar>
      )}
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Delete ${plural(selected.size, "item", "items")}?`}
        body={<p>{selected.size === 1 ? "It's" : "They're"} taken off this board for everyone, and the client stops seeing {selected.size === 1 ? "it" : "them"} in their portal. The project&apos;s progress is worked out again.</p>}
        confirmLabel={`Delete ${plural(selected.size, "item", "items")}`}
        danger
        busy={busy}
        onConfirm={async () => {
          setBusy(true);
          const ok = await actions.removeItems(ids);
          setBusy(false);
          setConfirmDelete(false);
          if (ok) setPicked(new Set());
        }}
      />
      <NewItemDialog open={newItem} stages={stages} onClose={() => setNewItem(false)} actions={actions} />
      <StageDialog stage={stageForm} items={data.items} onClose={() => setStageForm(null)} actions={actions} />
    </div>
  );
}
/** The stage ids with one moved up (-1) or down (+1). */
function moved(stages: StageView[], id: string, by: -1 | 1): string[] {
  const list = stages.map((s) => s.id);
  const i = list.indexOf(id);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  [list[i], list[j]] = [list[j]!, list[i]!];
  return list;
}
/** A bulk bar choice: a select that acts as soon as something is picked. */
function BulkSelect({ label, options, onPick }: { label: string; options: { value: string; label: string }[]; onPick: (v: string) => void }) {
  return (
    <label className="sx-bulk-select">
      <span className="sr-only">{label} for the selected items</span>
      <select
        value=""
        onChange={(e) => {
          if (e.target.value) onPick(e.target.value);
        }}
      >
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
/** A stage's menu in its group head: rename and recolour, move, show or hide, delete. */
function StageMenu({ stage, first, last, onEdit, onMove, onVisible }: { stage: StageView; first: boolean; last: boolean; onEdit: () => void; onMove: (by: -1 | 1) => void; onVisible: (v: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const run = (fn: () => void) => () => {
    setOpen(false);
    btn.current?.focus();
    fn();
  };
  return (
    <>
      <button ref={btn} type="button" className="sx-stage-menu" aria-haspopup="dialog" aria-expanded={open} aria-label={`Change the stage ${stage.name}`} title="Change this stage" onClick={() => setOpen((o) => !o)}>
        <Icon name="more" />
      </button>
      {open && (
        <Popover
          anchor={btn}
          label={`Change the stage ${stage.name}`}
          width={250}
          onClose={(refocus) => {
            setOpen(false);
            if (refocus) btn.current?.focus();
          }}
        >
          <p className="st-pop__title">{stage.name}</p>
          <div className="sx-menu">
            <button type="button" data-opt="" onClick={run(onEdit)}>
              <Icon name="edit" />
              Rename, recolour or delete…
            </button>
            <button type="button" data-opt="" disabled={first} onClick={run(() => onMove(-1))}>
              <Icon name="chevronDown" className="icon sx-up" />
              Move up
            </button>
            <button type="button" data-opt="" disabled={last} onClick={run(() => onMove(1))}>
              <Icon name="chevronDown" />
              Move down
            </button>
            <button type="button" data-opt="" onClick={run(() => onVisible(!stage.client_visible))}>
              <Icon name={stage.client_visible ? "users" : "eye"} />
              {stage.client_visible ? "Hide this stage from the client" : "Show this stage to the client"}
            </button>
          </div>
        </Popover>
      )}
    </>
  );
}
/** Colour choices as labelled swatches (a radio group). */
function ColourPick({ value, onChange, name }: { value: GroupColour; onChange: (c: GroupColour) => void; name: string }) {
  return (
    <fieldset className="sx-colours">
      <legend className="field__label">Colour</legend>
      <div className="sx-colours__list">
        {GROUP_COLOURS.map((c) => (
          <label key={c} className="sx-colours__opt" style={{ ["--sw" as string]: GROUP_SHADES[c].strip }}>
            <input type="radio" name={name} value={c} checked={value === c} onChange={() => onChange(c)} />
            <span className="sx-colours__sw" aria-hidden="true" />
            {COLOUR_WORDS[c]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
/** Add a stage, or rename, recolour, show or delete one. It stays mounted, so focus goes back to what opened it. */
function StageDialog({ stage, items, onClose, actions }: { stage: StageView | "new" | null; items: ItemView[]; onClose: () => void; actions: BoardActions }) {
  const isNew = stage === "new";
  return (
    <Dialog open={!!stage} onClose={onClose} title={isNew ? "Add a stage" : stage ? `Change the stage "${stage.name}"` : ""} description={isNew ? "Stages are the board's groups. A new stage goes at the end; move it with its menu." : undefined} size="small">
      {stage && <StageForm key={isNew ? "new" : stage.id} stage={stage} items={items} onClose={onClose} actions={actions} />}
    </Dialog>
  );
}
function StageForm({ stage, items, onClose, actions }: { stage: StageView | "new"; items: ItemView[]; onClose: () => void; actions: BoardActions }) {
  const isNew = stage === "new";
  const [name, setName] = useState(isNew ? "" : stage.name);
  const [colour, setColour] = useState<GroupColour>(isNew ? "blue" : stage.colour);
  const [visible, setVisible] = useState(isNew ? true : stage.client_visible);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const count = isNew ? 0 : items.filter((i) => i.stage_id === stage.id).length;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Give the stage a name.");
    setBusy(true);
    setError("");
    try {
      if (isNew) await actions.addStage(name.trim(), colour);
      else await actions.changeStage(stage.id, { name: name.trim(), colour, client_visible: visible });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the stage.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <form className="sx-form" onSubmit={submit}>
        <div className="field" data-error={error || undefined}>
          <label htmlFor="sx-stage-name" className="field__label">
            Name <span className="field__req">(needed)</span>
          </label>
          <input id="sx-stage-name" value={name} maxLength={80} autoFocus aria-invalid={error ? true : undefined} aria-describedby={error ? "sx-stage-err" : undefined} onChange={(e) => setName(e.target.value)} placeholder="e.g. Design" />
          {error && (
            <p id="sx-stage-err" className="field__error" role="alert">
              {error}
            </p>
          )}
        </div>
        <ColourPick value={colour} onChange={setColour} name="sx-stage-colour" />
        {!isNew && (
          <div className="field">
            <label className="check">
              <input type="checkbox" checked={visible} aria-describedby="sx-stage-vis" onChange={(e) => setVisible(e.target.checked)} />
              <span>The client sees this stage</span>
            </label>
            <p id="sx-stage-vis" className="field__hint">
              When it&apos;s off, the whole stage stays with your team, even items marked &quot;Show to client&quot;.
            </p>
          </div>
        )}
        <div className="dialog__actions">
          {!isNew && (
            <div className="sx-form__danger">
              <Button variant="danger" icon="trash" disabled={count > 0} aria-describedby="sx-stage-del" onClick={() => setAsking(true)}>
                Delete this stage
              </Button>
              <p id="sx-stage-del" className="field__hint">
                {count > 0 ? `Only an empty stage can be deleted. Move or delete its ${plural(count, "item", "items")} first.` : "It has no items, so nothing else goes with it."}
              </p>
            </div>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {isNew ? "Add the stage" : "Save the stage"}
          </Button>
        </div>
      </form>
      {!isNew && (
        <ConfirmDialog
          open={asking}
          onClose={() => setAsking(false)}
          title={`Delete the stage "${stage.name}"?`}
          body={<p>It comes off this board for everyone. It has no items, so nothing else is deleted.</p>}
          confirmLabel="Delete the stage"
          danger
          busy={busy}
          onConfirm={async () => {
            setBusy(true);
            try {
              await actions.removeStage(stage.id);
              setAsking(false);
              onClose();
            } catch (err) {
              setAsking(false);
              setError(err instanceof Error ? err.message : "Couldn't delete the stage.");
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </>
  );
}
/** The toolbar's New item: a title and the stage it goes in. */
function NewItemDialog({ open, stages, onClose, actions }: { open: boolean; stages: StageView[]; onClose: () => void; actions: BoardActions }) {
  return (
    <Dialog open={open} onClose={onClose} title="New item" description="It goes at the end of its stage. Change its owner, dates and status on the board." size="small">
      {open && <NewItemForm stages={stages} onClose={onClose} actions={actions} />}
    </Dialog>
  );
}
function NewItemForm({ stages, onClose, actions }: { stages: StageView[]; onClose: () => void; actions: BoardActions }) {
  const [title, setTitle] = useState("");
  const [stageId, setStageId] = useState(stages[0]?.id ?? "");
  const [due, setDue] = useState("");
  const [error, setError] = useState("");
  return (
    <form
        className="sx-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return setError("Give the item a title.");
          void actions.addItem(stageId, title.trim(), due ? { due } : {});
          onClose();
        }}
      >
        <div className="field" data-error={error || undefined}>
          <label htmlFor="sx-item-title" className="field__label">
            Title <span className="field__req">(needed)</span>
          </label>
          <input id="sx-item-title" value={title} maxLength={200} autoFocus aria-invalid={error ? true : undefined} aria-describedby={error ? "sx-item-err" : undefined} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Menu page copy" />
          {error && (
            <p id="sx-item-err" className="field__error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="sx-item-stage" className="field__label">
            Stage
          </label>
          <select id="sx-item-stage" value={stageId} onChange={(e) => setStageId(e.target.value)}>
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="sx-item-due" className="field__label">
            Due
          </label>
          <input id="sx-item-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            Add the item
          </Button>
        </div>
      </form>
  );
}
