// Kanban: a column per item status, with its colour, words and count, and
// a card per item (title, stage, owner, due date, red when overdue, and
// whether the client sees it). Drag a card to another column to change its
// status (native drag and drop), or use the card's "Move to…" menu, which
// works with a keyboard and on touch screens. Each change shows at once and
// goes back with a toast if the save fails (projects/data.ts, the same
// PATCH as the table). "Add item" in a column adds one with that status.
// Arrow keys move between cards. On phones the columns scroll sideways
// inside the board, snapping to each column.
import { useEffect, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { Button, ButtonLink } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { ITEM_STATUSES } from "../../../../shared/products/studio/entities/projects.ts";
import { STATUS_FILLS } from "../../../../shared/products/studio/colours.ts";
import { Avatar, DateCell, EmptyState, Glyph, Popover } from "../ui/index.ts";
import { useBoard, useBoardActions, type BoardData, type ItemView, type StageView } from "../projects/data.ts";
import { arrowMove, boardOrder, plural, ShownMark, StageChip, statusOf, Under, useItemHref, Waiting } from "./common.tsx";
export function KanbanView({ projectId }: { projectId: string }) {
  const board = useBoard(projectId);
  const actions = useBoardActions(projectId);
  const href = useItemHref();
  const root = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [refocus, setRefocus] = useState<string | null>(null);
  // A moved card is drawn again in its new column: focus follows it there.
  useEffect(() => {
    if (!refocus) return;
    root.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(refocus)}"]`)?.focus();
    setRefocus(null);
  }, [refocus]);
  if (!board.data) return <Waiting board={board} />;
  const d = board.data;
  const edit = d.rights.edit;
  const stages = [...d.stages].sort((a, b) => a.order - b.order);
  if (!stages.length)
    return (
      <>
        <EmptyState icon="layers" title="This project has no stages yet" action={<ButtonLink to={`/projects/${projectId}`}>Open the Table view</ButtonLink>}>
          <p>Items live in stages. Add the first stage and its items in the Table view, then move them across here as the work goes on.</p>
        </EmptyState>
        <Under />
      </>
    );
  if (!d.items.length && adding === null)
    return (
      <>
        <EmptyState
          icon="layers"
          title="No items on this board yet"
          action={
            edit ? (
              <Button variant="primary" icon="plus" onClick={() => setAdding("not_started")}>
                Add an item
              </Button>
            ) : undefined
          }
        >
          <p>{edit ? "Add the first item: it starts in Not started, and you move it across the columns as the work goes on." : "When your team adds items, they show here in a column for each status."}</p>
        </EmptyState>
        <Under />
      </>
    );
  const order = boardOrder(stages);
  const columns = ITEM_STATUSES.map((s) => ({ ...s, items: d.items.filter((i) => i.status === s.value).sort(order) }));
  const move = (it: ItemView, status: string) => {
    if (it.status === status) return;
    const label = statusOf(status).label;
    setRefocus(it.id);
    void actions.changeItem(it.id, { status }, `move "${it.title}" to ${label}`).then((ok) => setSaid(ok ? `Moved "${it.title}" to ${label}.` : ""));
  };
  const drop = (status: string) => (e: DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || dragging;
    const it = d.items.find((i) => i.id === id);
    setOver(null);
    setDragging(null);
    if (it) move(it, status);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (t.matches("[data-nav]") && arrowMove(root.current, t, e.key)) e.preventDefault();
  };
  return (
    <div className="sv-kanban-view">
      <p className="sv-hint" id="sv-kanban-hint">
        {edit ? "Drag a card to another column to change its status, or use the card's Move to… menu. Arrow keys move between cards; Enter opens one." : "Each column is a status. Arrow keys move between cards; Enter opens one."}
        <span className="sv-phone-only"> Swipe sideways for the other columns.</span>
      </p>
      <p className="sr-only" role="status">
        {said}
      </p>
      <div className="sv-kanban" ref={root} onKeyDown={onKey} aria-label={`${d.project.name}: items by status`} role="group">
        {columns.map((col, x) => {
          const fill = STATUS_FILLS[col.colour];
          const head = `sv-col-${col.value}`;
          return (
            <section
              key={col.value}
              className="sv-col"
              aria-labelledby={head}
              data-over={(dragging && over === col.value) || undefined}
              onDragOver={
                edit
                  ? (e) => {
                      if (!dragging) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (over !== col.value) setOver(col.value);
                    }
                  : undefined
              }
              onDragLeave={edit ? (e) => void (!e.currentTarget.contains(e.relatedTarget as Node | null) && setOver((o) => (o === col.value ? null : o))) : undefined}
              onDrop={edit ? drop(col.value) : undefined}
            >
              <h3 className="sv-col__head" id={head} style={{ background: fill.fill, color: fill.text }}>
                <span className="sv-col__name">{col.label}</span>
                <span className="sv-col__count">
                  {col.items.length}
                  <span className="sr-only"> {col.items.length === 1 ? "item" : "items"}</span>
                </span>
              </h3>
              {col.items.length > 0 ? (
                <ul className="sv-col__list">
                  {col.items.map((it, y) => (
                    <Card key={it.id} it={it} x={x} y={y} d={d} stages={stages} href={href(it.id)} edit={edit} dragging={dragging === it.id} onDrag={setDragging} onEnd={() => (setDragging(null), setOver(null))} onMove={(s) => move(it, s)} />
                  ))}
                </ul>
              ) : (
                <p className="sv-col__none">{edit ? "Nothing here. Drop a card here, or pick this status from a card's Move to… menu." : "Nothing here."}</p>
              )}
              {edit &&
                (adding === col.value ? (
                  <AddForm status={col.label} stages={stages} stage={d.current_stage ?? stages[0]!.id} onClose={() => setAdding(null)} onAdd={(stage, title) => actions.addItem(stage, title, { status: col.value })} />
                ) : (
                  <button type="button" className="sv-add" onClick={() => setAdding(col.value)}>
                    <Icon name="plus" />
                    Add item<span className="sr-only"> to {col.label}</span>
                  </button>
                ))}
            </section>
          );
        })}
      </div>
      <Under />
    </div>
  );
}
function Card({ it, x, y, d, stages, href, edit, dragging, onDrag, onEnd, onMove }: { it: ItemView; x: number; y: number; d: BoardData; stages: StageView[]; href: string; edit: boolean; dragging: boolean; onDrag: (id: string) => void; onEnd: () => void; onMove: (status: string) => void }) {
  const stage = stages.find((s) => s.id === it.stage_id);
  const owner = it.owner ? d.people.find((p) => p.id === it.owner)?.name : "";
  return (
    <li
      className="sv-card"
      draggable={edit}
      data-dragging={dragging || undefined}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", it.id);
        e.dataTransfer.effectAllowed = "move";
        onDrag(it.id);
      }}
      onDragEnd={onEnd}
    >
      {stage && <StageChip name={stage.name} colour={stage.colour} />}
      <Link to={href} className="sv-card__title" draggable={false} data-nav="" data-x={x} data-y={y} data-card={it.id}>
        {it.title}
      </Link>
      <div className="sv-card__meta">
        {owner ? (
          <span className="sv-card__owner" title={owner}>
            <Avatar name={owner} size={24} />
            <span className="sr-only">Owner: {owner}</span>
          </span>
        ) : (
          <span className="sv-card__owner sv-card__owner--none" title="No owner yet">
            <Glyph name="person" size={16} />
            <span className="sr-only">No owner yet</span>
          </span>
        )}
        {it.due && (
          <span className="sv-card__due">
            <span className="sr-only">Due </span>
            <DateCell value={it.due} today={d.today} done={it.status === "done"} />
          </span>
        )}
        {it.show_client && <ShownMark />}
        {edit && <MoveTo item={it} onMove={onMove} />}
      </div>
    </li>
  );
}
/** "Move to…": the statuses as a menu, for keyboards and touch screens. */
function MoveTo({ item, onMove }: { item: ItemView; onMove: (status: string) => void }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btn} type="button" className="sv-move" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Move to…<span className="sr-only"> another status: {item.title}</span>
      </button>
      {open && (
        <Popover
          anchor={btn}
          label={`Move "${item.title}" to`}
          width={220}
          onClose={(back) => {
            setOpen(false);
            if (back) btn.current?.focus();
          }}
        >
          <p className="st-pop__title">Move to</p>
          <ul className="sv-moveto">
            {ITEM_STATUSES.map((s) => (
              <li key={s.value}>
                <button
                  type="button"
                  data-opt=""
                  className="sv-moveto__opt"
                  aria-pressed={s.value === item.status}
                  onClick={() => {
                    setOpen(false);
                    if (s.value === item.status) btn.current?.focus();
                    else onMove(s.value);
                  }}
                >
                  <span className="sv-swatch" style={{ background: STATUS_FILLS[s.colour].fill }} aria-hidden="true" />
                  {s.label}
                  {s.value === item.status && <span className="sv-moveto__now">now</span>}
                </button>
              </li>
            ))}
          </ul>
        </Popover>
      )}
    </>
  );
}
/** A new item in a column: its title and stage; it gets the column's status. */
function AddForm({ status, stages, stage, onAdd, onClose }: { status: string; stages: StageView[]; stage: string; onAdd: (stage: string, title: string) => Promise<ItemView | null>; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [where, setWhere] = useState(stages.some((s) => s.id === stage) ? stage : stages[0]!.id);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = `sv-add-${status.replace(/\W+/g, "-").toLowerCase()}`;
  useEffect(() => {
    input.current?.focus();
  }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t || busy) return;
    setBusy(true);
    const made = await onAdd(where, t);
    setBusy(false);
    if (made) setTitle("");
    input.current?.focus();
  };
  return (
    <form className="sv-addform" onSubmit={(e) => void submit(e)} onKeyDown={(e) => e.key === "Escape" && onClose()} aria-label={`Add an item to ${status}`}>
      <label className="sr-only" htmlFor={`${id}-title`}>
        New item&apos;s title
      </label>
      <input ref={input} id={`${id}-title`} className="sv-addform__title" value={title} maxLength={200} placeholder="What needs doing?" onChange={(e) => setTitle(e.target.value)} />
      <label className="sv-addform__stage" htmlFor={`${id}-stage`}>
        Stage
        <select id={`${id}-stage`} value={where} onChange={(e) => setWhere(e.target.value)}>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <div className="sv-addform__actions">
        <Button type="submit" size="small" variant="primary" busy={busy} disabled={!title.trim()}>
          Add item
        </Button>
        <Button size="small" variant="quiet" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
