// An item's side panel (task 6), on the project page at ?item=<id>: the
// kit's SidePanel with the item's title (renamed in place), its status,
// owner, priority, due date, dates and "Show to client" (the board's own
// cells, saved through the same API and rules), its description and the
// team's internal note, then tabs (at &tab=files|activity, so each can be
// linked): Updates (the team's discussion, with @mentions and files),
// Files (those attached to updates) and Activity (the audit trail in
// plain words). Updates come from /api/studio/updates/items/:id.
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { Button, ErrorNote } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { Tabs } from "../../../components/Tabs.tsx";
import { upload } from "../../../lib/api.ts";
import { useApi } from "../../../lib/data.ts";
import { ITEM_STATUSES } from "../../../../shared/products/studio/entities/projects.ts";
import { Avatar, DateCell, PeopleCell, Popover, PriorityCell, SidePanel, Skeleton, StatusPill } from "../ui/index.ts";
import { ShowToClient, TimelineEdit } from "./cells.tsx";
import type { BoardActions, BoardData, ItemView, Person } from "./data.ts";
import { TAB_PARAM, useOpenItem, type PanelTab } from "./open.ts";
import "./panel.css";
interface FileView {
  id: string;
  name: string;
  type: string;
  size: number;
  at: string;
  by: string;
  update_id: string;
}
interface UpdateView {
  id: string;
  at: string;
  author: Person;
  body: string;
  mentions: Person[];
  files: FileView[];
}
export interface PanelData {
  item: { id: string; title: string };
  updates: UpdateView[];
  files: FileView[];
  activity: { id: string; at: string; who: string; text: string }[];
  people: Person[];
}
const TABS: PanelTab[] = ["updates", "files", "activity"];
const MAX_FILES = 10;
const MAX_SIZE = 15 * 1024 * 1024;
export const panelPath = (itemId: string) => `/studio/updates/items/${itemId}`;
const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const atText = (iso: string) => when.format(new Date(iso));
const sizeText = (n: number) => (n < 1024 ? `${n} bytes` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
export function ItemPanel({ data, actions, itemId }: { data: BoardData; actions: BoardActions; itemId: string }) {
  const open = useOpenItem();
  const [params, setParams] = useSearchParams();
  const asked = params.get(TAB_PARAM) ?? "";
  const tab: PanelTab = (TABS as string[]).includes(asked) ? (asked as PanelTab) : "updates";
  const setTab = (t: string) =>
    setParams(
      (cur) => {
        const n = new URLSearchParams(cur);
        if (t === "updates") n.delete(TAB_PARAM);
        else n.set(TAB_PARAM, t);
        return n;
      },
      { replace: true },
    );
  const close = () => open(null);
  const item = data.items.find((i) => i.id === itemId);
  if (!item)
    return (
      <SidePanel open onClose={close} title="This item isn't on the board">
        <div className="sx-panel-missing">
          <p>It may have been deleted, or the link is for another project&apos;s item. Close the panel to see this board.</p>
          <Button onClick={close}>Close the panel</Button>
        </div>
      </SidePanel>
    );
  return <Body key={item.id} data={data} actions={actions} item={item} tab={tab} setTab={setTab} close={close} />;
}
function Body({ data, actions, item, tab, setTab, close }: { data: BoardData; actions: BoardActions; item: ItemView; tab: PanelTab; setTab: (t: string) => void; close: () => void }) {
  const qc = useQueryClient();
  const path = panelPath(item.id);
  const q = useApi<PanelData>(item.id.startsWith("new-") ? null : path);
  const edit = data.rights.edit;
  const stage = data.stages.find((s) => s.id === item.stage_id);
  const [renaming, setRenaming] = useState(false);
  const renameBtn = useRef<HTMLButtonElement>(null);
  const refresh = () => void qc.invalidateQueries({ queryKey: ["api", path] });
  const change = async (c: Partial<ItemView>, what: string) => {
    if (await actions.changeItem(item.id, c, what)) refresh();
  };
  const done = item.status === "done";
  const title = renaming ? (
    <TitleInput
      value={item.title}
      onDone={(v) => {
        setRenaming(false);
        requestAnimationFrame(() => renameBtn.current?.focus());
        if (v && v !== item.title) void change({ title: v }, "rename the item");
      }}
    />
  ) : (
    item.title
  );
  const sub = (
    <>
      <span>
        {stage?.name ?? "No stage"} · {data.project.name} · {data.client.name}
      </span>
      {edit && !renaming && (
        <button ref={renameBtn} type="button" className="sx-panel__rename" onClick={() => setRenaming(true)}>
          <Icon name="edit" />
          Rename this item
        </button>
      )}
    </>
  );
  const head = (
    <>
      <dl className="st-panel__fields">
        <dt>Status</dt>
        <dd>
          <StatusPill value={item.status} options={ITEM_STATUSES} onChange={edit ? (v) => void change({ status: v }, "change the status") : undefined} />
        </dd>
        <dt>Owner</dt>
        <dd>
          <PeopleCell value={item.owner ? [item.owner] : []} people={data.people} onChange={edit ? (v) => void change({ owner: v[0] ?? "" }, "change the owner") : undefined} />
        </dd>
        <dt>Priority</dt>
        <dd>
          <PriorityCell value={item.priority} onChange={edit ? (v) => void change({ priority: v }, "change the priority") : undefined} />
        </dd>
        <dt>Due</dt>
        <dd>
          <DateCell value={item.due} today={data.today} done={done} onChange={edit ? (v) => void change({ due: v ?? "" }, "change the due date") : undefined} />
        </dd>
        <dt>Dates</dt>
        <dd>
          <TimelineEdit start={item.start} due={item.due} today={data.today} done={done} colour={stage?.colour ?? "grey"} label="Start to due" onChange={edit ? (d) => void change(d, "change the dates") : undefined} />
        </dd>
        <dt>Show to client</dt>
        <dd>
          <ShowToClient value={item.show_client} title={item.title} onChange={edit ? (v) => void change({ show_client: v }, v ? "show it to the client" : "hide it from the client") : undefined} />
        </dd>
      </dl>
      <TextField label="Description" hint={`What the work is. The client sees it when the item is shown to them.${edit ? " Saved when you click away." : ""}`} value={item.description} edit={edit} empty="No description yet." onSave={(v) => void change({ description: v }, "save the description")} />
      <TextField
        label={
          <>
            Internal note
            <span className="sx-team-only">
              <Icon name="users" />
              Only your team sees this
            </span>
          </>
        }
        hint={edit ? "Saved when you click away." : undefined}
        value={item.internal_note}
        edit={edit}
        empty="No internal note."
        onSave={(v) => void change({ internal_note: v }, "save the internal note")}
      />
    </>
  );
  const d = q.data;
  const count = (n: number | undefined) => (n ? <span className="sx-count">{n}</span> : null);
  const body = (panel: (x: PanelData) => ReactNode) => (q.isPending ? <Skeleton rows={3} label="Loading the updates" /> : q.error ? <ErrorNote error={q.error} retry={() => void q.refetch()} /> : d ? panel(d) : null);
  return (
    <SidePanel open onClose={close} title={title} sub={sub} head={head}>
      <div className="st-panel__tabs">
        <Tabs
          label="Item details"
          value={tab}
          onChange={setTab}
          tabs={[
            {
              id: "updates",
              label: <>Updates{count(d?.updates.length)}</>,
              panel: body((x) => (
                <>
                  {edit && <Composer itemId={item.id} people={x.people} onPosted={(r) => qc.setQueryData(["api", path], r)} />}
                  <UpdateList updates={x.updates} />
                </>
              )),
            },
            { id: "files", label: <>Files{count(d?.files.length)}</>, panel: body((x) => <FileList files={x.files} onWrite={edit ? () => setTab("updates") : undefined} />) },
            { id: "activity", label: "Activity", panel: body((x) => <Activity entries={x.activity} />) },
          ]}
        />
      </div>
    </SidePanel>
  );
}
/** The title as an input: Enter or leaving saves, Escape puts it back (and keeps the panel open). */
function TitleInput({ value, onDone }: { value: string; onDone: (v: string | null) => void }) {
  const [draft, setDraft] = useState(value);
  const closing = useRef(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.select(), []);
  const finish = (save: boolean) => {
    if (closing.current) return;
    closing.current = true;
    onDone(save ? draft.trim() : null);
  };
  return (
    <input
      ref={ref}
      className="sx-panel__title-input"
      value={draft}
      maxLength={200}
      aria-label="The item's title"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          finish(true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          finish(false);
        }
      }}
    />
  );
}
/** A longer text (description, internal note): a textarea saved when focus leaves it, or the words for people who can't edit. */
function TextField({ label, hint, value, edit, empty, onSave }: { label: ReactNode; hint?: string; value: string; edit: boolean; empty: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value ?? "");
  const id = useId();
  useEffect(() => setDraft(value ?? ""), [value]);
  return (
    <div className="field sx-panel__text">
      {edit ? (
        <label htmlFor={id} className="field__label">
          {label}
        </label>
      ) : (
        <p className="field__label">{label}</p>
      )}
      {hint && (
        <p id={`${id}-h`} className="field__hint">
          {hint}
        </p>
      )}
      {edit ? (
        <textarea
          id={id}
          rows={3}
          value={draft}
          maxLength={5000}
          aria-describedby={hint ? `${id}-h` : undefined}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (draft !== (value ?? "")) onSave(draft);
          }}
        />
      ) : (
        <p className="sx-panel__read">{value || empty}</p>
      )}
    </div>
  );
}
/** Writing an update: the text, people mentioned (from a simple picker) and files to attach. */
function Composer({ itemId, people, onPosted }: { itemId: string; people: Person[]; onPosted: (d: PanelData) => void }) {
  const [text, setText] = useState("");
  const [mentioned, setMentioned] = useState<Person[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const pickBtn = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const id = useId();
  // A mention counts while its "@Name" is still in the text.
  const live = mentioned.filter((p) => text.includes(`@${p.name}`));
  const mention = (p: Person) => {
    setPicking(false);
    const el = area.current;
    const at = el ? el.selectionStart : text.length;
    const before = text.slice(0, at);
    const tag = `${before && !/\s$/.test(before) ? " " : ""}@${p.name} `;
    setText(before + tag + text.slice(at));
    setMentioned((m) => (m.some((x) => x.id === p.id) ? m : [...m, p]));
    requestAnimationFrame(() => {
      const pos = (before + tag).length;
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !files.length) return setError("Write an update or attach a file.");
    if (files.length > MAX_FILES) return setError(`Attach ${MAX_FILES} files or fewer to one update.`);
    const big = files.find((f) => f.size > MAX_SIZE);
    if (big) return setError(`"${big.name}" is larger than 15 MB.`);
    const form = new FormData();
    form.append("body", text);
    form.append("mentions", JSON.stringify(live.map((p) => p.id)));
    for (const f of files) form.append("file", f);
    setBusy(true);
    setError("");
    try {
      onPosted(await upload<PanelData>(panelPath(itemId), form));
      setText("");
      setMentioned([]);
      setFiles([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't post the update.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="sx-compose" onSubmit={submit}>
      <label htmlFor={`${id}-t`} className="field__label">
        Write an update
      </label>
      <p id={`${id}-h`} className="field__hint">
        Only your team sees updates. Mention someone and it goes in their Needs a person list.
      </p>
      <textarea id={`${id}-t`} ref={area} rows={3} value={text} maxLength={10_000} placeholder="Share progress, ask a question or mention someone" aria-invalid={error ? true : undefined} aria-describedby={`${id}-h${error ? ` ${id}-e` : ""}`} onChange={(e) => setText(e.target.value)} />
      {live.length > 0 && (
        <ul className="sx-compose__chips" aria-label="People this update mentions">
          {live.map((p) => (
            <li key={p.id} className="sx-mention">
              @{p.name}
              <button type="button" aria-label={`Don't mention ${p.name}`} onClick={() => setMentioned((m) => m.filter((x) => x.id !== p.id))}>
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <ul className="sx-compose__files" aria-label="Files to attach">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`}>
              <Icon name="file" />
              <span className="sx-compose__fname">{f.name}</span>
              <span className="sx-muted">{sizeText(f.size)}</span>
              <button type="button" className="icon-btn" aria-label={`Don't attach ${f.name}`} onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}>
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={`${id}-e`} className="field__error" role="alert">
          {error}
        </p>
      )}
      <div className="sx-compose__bar">
        <button ref={pickBtn} type="button" className="btn" data-variant="quiet" data-size="small" aria-haspopup="dialog" aria-expanded={picking} onClick={() => setPicking((o) => !o)}>
          <span className="btn__label">
            <span aria-hidden="true" className="sx-at">
              @
            </span>
            Mention someone
          </span>
        </button>
        <Button size="small" variant="quiet" icon="attach" aria-describedby={`${id}-f`} onClick={() => fileInput.current?.click()}>
          Attach files
        </Button>
        <input
          ref={fileInput}
          type="file"
          multiple
          hidden
          accept="image/*,application/pdf,.csv,.txt,.xls,.xlsx,.docx,.json,.xml,.zip"
          onChange={(e) => {
            const picked = Array.from(e.target.files ?? []);
            setFiles((cur) => [...cur, ...picked]);
            e.target.value = "";
          }}
        />
        <Button type="submit" variant="primary" size="small" busy={busy}>
          Post the update
        </Button>
      </div>
      <p id={`${id}-f`} className="field__hint">
        Photos, PDFs, Word, Excel or CSV files: up to 15 MB each, 10 at a time.
      </p>
      {picking && (
        <Popover
          anchor={pickBtn}
          label="Mention someone on your team"
          width={240}
          onClose={(refocus) => {
            setPicking(false);
            if (refocus) pickBtn.current?.focus();
          }}
        >
          <p className="st-pop__title">Mention someone</p>
          <div className="sx-menu">
            {people.map((p) => (
              <button key={p.id} type="button" data-opt="" onClick={() => mention(p)}>
                <Avatar name={p.name} size={22} />
                {p.name}
              </button>
            ))}
          </div>
        </Popover>
      )}
    </form>
  );
}
function FileLink({ f }: { f: FileView }) {
  return (
    <a className="sx-file" href={`/api/files/${f.id}`} target="_blank" rel="noopener">
      <Icon name="file" />
      <span className="sx-file__name">{f.name}</span>
      <span className="sx-muted">{sizeText(f.size)}</span>
    </a>
  );
}
/** The updates, newest first. */
function UpdateList({ updates }: { updates: UpdateView[] }) {
  if (!updates.length) return <p className="sx-panel__empty">No updates yet. Write the first one: share progress, ask a question or mention someone to get their attention.</p>;
  return (
    <ol className="sx-updates" aria-label="Updates, newest first">
      {updates.map((u) => (
        <li key={u.id} className="sx-update">
          <Avatar name={u.author.name} size={32} />
          <div className="sx-update__main">
            <p className="sx-update__who">
              <strong>{u.author.name}</strong>
              <time dateTime={u.at}>{atText(u.at)}</time>
            </p>
            {u.body && <p className="sx-update__body">{u.body}</p>}
            {u.mentions.length > 0 && (
              <ul className="sx-update__chips" aria-label="Mentioned">
                {u.mentions.map((m) => (
                  <li key={m.id} className="sx-mention">
                    @{m.name}
                  </li>
                ))}
              </ul>
            )}
            {u.files.length > 0 && (
              <ul className="sx-update__files" aria-label="Attached files">
                {u.files.map((f) => (
                  <li key={f.id}>
                    <FileLink f={f} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
/** Every file attached to the item's updates, newest first. */
function FileList({ files, onWrite }: { files: FileView[]; onWrite?: () => void }) {
  if (!files.length)
    return (
      <div className="sx-panel__empty">
        <p>No files yet. Files attached to this item&apos;s updates are listed here.</p>
        {onWrite && (
          <Button size="small" icon="attach" onClick={onWrite}>
            Attach a file to an update
          </Button>
        )}
      </div>
    );
  return (
    <ul className="sx-pfiles" aria-label="Files on this item">
      {files.map((f) => (
        <li key={f.id}>
          <FileLink f={f} />
          <span className="sx-muted">
            {f.by} · <time dateTime={f.at}>{atText(f.at)}</time>
          </span>
        </li>
      ))}
    </ul>
  );
}
/** What happened to the item, newest first, from the audit trail. */
function Activity({ entries }: { entries: PanelData["activity"] }) {
  if (!entries.length) return <p className="sx-panel__empty">Nothing has happened to this item yet. Changes and updates show here as they happen.</p>;
  return (
    <ol className="sx-activity" aria-label="Activity, newest first">
      {entries.map((a) => (
        <li key={a.id}>
          <Avatar name={a.who} size={24} />
          <p>
            <strong>{a.who}</strong> {a.text}
          </p>
          <time dateTime={a.at}>{atText(a.at)}</time>
        </li>
      ))}
    </ol>
  );
}
