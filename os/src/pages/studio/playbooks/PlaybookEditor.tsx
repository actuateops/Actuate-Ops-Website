// "Edit a copy": a structured editor for one service's playbook. Stage
// names and colours; board items (title, start day, days, whether the
// client sees it, priority); the work the client approves; requests; and
// access items. It checks with validatePlaybook (the same rules the server
// uses) as you go once you've tried to save, shows each problem on its
// field, and saves with PUT /api/studio/onboard/playbooks/:service.
// Renaming a stage or an item keeps the deliverables that point at it.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GROUP_SHADES } from "../../../../shared/products/studio/colours.ts";
import { BILLINGS, DELIVERABLE_KINDS, validatePlaybook, type Playbook, type PlaybookItem, type PlaybookStage } from "../../../../shared/products/studio/playbooks.ts";
import { ACCESS_SYSTEMS, GROUP_COLOURS, PRIORITIES } from "../../../../shared/products/studio/vocab.ts";
import { Button, Note } from "../../../components/ui.tsx";
import { useToast } from "../../../components/Toast.tsx";
import { ApiError, put } from "../../../lib/api.ts";
import { useRefresh } from "../../../lib/data.ts";
import { plural, type PlaybookInUse } from "./common.tsx";

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
/** A playbook with every list present, so a copy changed outside Settings can still be shown and edited. */
export function safePlaybook(p: Playbook): Playbook {
  return {
    ...p,
    name: typeof p.name === "string" ? p.name : "",
    about: typeof p.about === "string" ? p.about : "",
    stages: arr<PlaybookStage>(p.stages).map((s) => ({ ...s, items: arr<PlaybookItem>(s?.items) })),
    deliverables: arr(p.deliverables),
    requests: arr(p.requests),
    access: arr(p.access),
  };
}

const idOf = (path: string) => `pb-${path.replace(/[[\].]+/g, "-").replace(/-$/, "")}`;
const colourName = (c: string) => c[0]!.toUpperCase() + c.slice(1);
/** A day count from an input: "" stays empty (and is refused by the check), not 0. */
const num = (v: string) => (v.trim() === "" ? Number.NaN : Number(v));
const shown = (n: number, plus = 0) => (Number.isFinite(n) ? String(n + plus) : "");

export function PlaybookEditor({ entry, onDone }: { entry: PlaybookInUse; onDone: () => void }) {
  const [p, setP] = useState<Playbook>(() => structuredClone(safePlaybook(entry.playbook)));
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const focusFirst = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const refresh = useRefresh();
  const label = entry.label;
  const problems = useMemo(() => (tried ? validatePlaybook(p) : []), [tried, p]);
  const errors = useMemo(() => {
    const m: Record<string, string> = { ...server };
    for (const e of problems) m[e.field] ??= e.message;
    return m;
  }, [problems, server]);
  const count = Object.keys(errors).length;
  useEffect(() => {
    if (!focusFirst.current) return;
    focusFirst.current = false;
    root.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-error-anchor]')?.focus();
  });

  const change = (f: (d: Playbook) => Playbook) => {
    setServer({});
    setP((d) => f(structuredClone(d)));
  };
  const stage = (si: number, f: (s: PlaybookStage, d: Playbook) => void) =>
    change((d) => {
      f(d.stages[si]!, d);
      return d;
    });
  const save = async () => {
    setTried(true);
    if (validatePlaybook(p).length) {
      focusFirst.current = true;
      return;
    }
    setBusy(true);
    try {
      await put(`/studio/onboard/playbooks/${entry.service}`, p);
      await refresh();
      toast(`Saved. New ${label} projects use your copy.`);
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.field) {
        setServer({ [err.field]: err.message });
        focusFirst.current = true;
      } else toast(err instanceof Error ? err.message : "Couldn't save it. Try again.", "error");
    } finally {
      setBusy(false);
    }
  };

  /** A labelled field whose input gets its id, error and description from the playbook path. */
  const field = (path: string, labelText: string, input: (a: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode, o: { hint?: string; wide?: boolean; className?: string } = {}) => {
    const id = idOf(path);
    const error = errors[path];
    return (
      <div className={`field${o.className ? ` ${o.className}` : ""}`} data-wide={o.wide || undefined} data-error={error ? true : undefined}>
        <label className="field__label" htmlFor={id}>
          {labelText}
        </label>
        {input({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-err` : o.hint ? `${id}-hint` : undefined })}
        {error ? (
          <p className="field__error" id={`${id}-err`}>
            {error}
          </p>
        ) : (
          o.hint && (
            <p className="field__hint" id={`${id}-hint`}>
              {o.hint}
            </p>
          )
        )}
      </div>
    );
  };
  const listError = (path: string) =>
    errors[path] && (
      <p className="field__error" data-error-anchor tabIndex={-1}>
        {errors[path]}
      </p>
    );
  const remove = (what: string, onClick: () => void) => (
    <Button size="small" variant="quiet" icon="trash" className="pb-grid__remove" aria-label={`Remove ${what}`} onClick={onClick}>
      <span className="sr-only">Remove</span>
    </Button>
  );

  return (
    <div className="pb-edit" ref={root}>
      <header className="pb-head">
        <div>
          <h3>{entry.source === "saved" ? `Edit your ${label} playbook` : `Edit a copy of the ${label} playbook`}</h3>
          <p className="pb-muted">Your copy replaces the built-in playbook for new {label} projects. Days count from the project's start, which is day 1.</p>
        </div>
      </header>
      {tried && count > 0 && (
        <Note tone="bad">
          {plural(count, "thing needs", "things need")} fixing before you can save. Each one is marked below.
        </Note>
      )}
      <section className="pb-part">
        <h4>About it</h4>
        <div className="form-grid">
          {field("name", "Name", (a) => <input {...a} value={p.name} maxLength={80} onChange={(e) => change((d) => ({ ...d, name: e.target.value }))} />)}
          {field("billing", "Billing by default", (a) => (
            <select {...a} value={p.billing} onChange={(e) => change((d) => ({ ...d, billing: e.target.value as Playbook["billing"] }))}>
              {BILLINGS.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          ))}
          {field("about", "What it covers", (a) => <textarea {...a} rows={2} value={p.about} maxLength={500} onChange={(e) => change((d) => ({ ...d, about: e.target.value }))} />, { wide: true, hint: "One or two sentences. The new-client wizard shows it on this service's card." })}
        </div>
      </section>

      <section className="pb-part">
        <div className="pb-part__head">
          <h4>Stages and board items</h4>
          <span className="pb-muted">{plural(p.stages.length, "stage", "stages")}</span>
        </div>
        {listError("stages")}
        {p.stages.map((s, si) => {
          const at = `stages[${si}]`;
          return (
            <section key={si} className="pb-stage" style={{ "--g-strip": GROUP_SHADES[s.colour]?.strip } as CSSProperties} aria-label={`Stage ${si + 1}: ${s.name}`}>
              <div className="pb-stage__head">
                {field(`${at}.name`, `Stage ${si + 1}`, (a) => (
                  <input
                    {...a}
                    value={s.name}
                    maxLength={80}
                    onChange={(e) =>
                      stage(si, (st, d) => {
                        const old = st.name;
                        st.name = e.target.value;
                        for (const dl of d.deliverables) if (dl.stage === old) dl.stage = st.name;
                      })
                    }
                  />
                ))}
                {field(`${at}.colour`, "Colour", (a) => (
                  <select {...a} value={s.colour} onChange={(e) => stage(si, (st) => void (st.colour = e.target.value as PlaybookStage["colour"]))}>
                    {GROUP_COLOURS.map((c) => (
                      <option key={c} value={c}>
                        {colourName(c)}
                      </option>
                    ))}
                  </select>
                ))}
                <div className="pb-stage__tools">
                  <Button size="small" variant="quiet" icon="chevronDown" className="pb-up" aria-label={`Move ${s.name || `stage ${si + 1}`} up`} disabled={si === 0} onClick={() => change((d) => ((d.stages = move(d.stages, si, si - 1)), d))}>
                    <span className="sr-only">Up</span>
                  </Button>
                  <Button size="small" variant="quiet" icon="chevronDown" className="pb-down" aria-label={`Move ${s.name || `stage ${si + 1}`} down`} disabled={si === p.stages.length - 1} onClick={() => change((d) => ((d.stages = move(d.stages, si, si + 1)), d))}>
                    <span className="sr-only">Down</span>
                  </Button>
                  {remove(`the stage ${s.name || si + 1} and its items`, () => change((d) => ((d.stages = d.stages.filter((_, j) => j !== si)), d)))}
                </div>
              </div>
              {listError(`${at}.items`)}
              <div className="pb-grid">
                {s.items.map((it, ii) => {
                  const iat = `${at}.items[${ii}]`;
                  const setItem = (f: (x: PlaybookItem) => void) => stage(si, (st) => f(st.items[ii]!));
                  return (
                    <div key={ii} className="pb-grid__row" data-kind="item">
                      {field(`${iat}.title`, "Board item", (a) => (
                        <input
                          {...a}
                          value={it.title}
                          maxLength={120}
                          onChange={(e) =>
                            stage(si, (st, d) => {
                              const old = st.items[ii]!.title;
                              st.items[ii]!.title = e.target.value;
                              for (const dl of d.deliverables) if (dl.stage === st.name && dl.item === old) dl.item = e.target.value;
                            })
                          }
                        />
                      ))}
                      {field(`${iat}.start`, "Starts on day", (a) => <input {...a} type="number" min={1} max={365} step={1} inputMode="numeric" value={shown(it.start, 1)} onChange={(e) => setItem((x) => void (x.start = num(e.target.value) - 1))} />)}
                      {field(`${iat}.days`, "Days", (a) => <input {...a} type="number" min={1} max={365} step={1} inputMode="numeric" value={shown(it.days)} onChange={(e) => setItem((x) => void (x.days = num(e.target.value)))} />)}
                      <div className="field">
                        <span className="field__label" aria-hidden="true">
                          The client
                        </span>
                        <label className="check">
                          <input type="checkbox" checked={it.show_client} onChange={(e) => setItem((x) => void (x.show_client = e.target.checked))} />
                          <span>Sees it</span>
                        </label>
                      </div>
                      {field(`${iat}.priority`, "Priority", (a) => (
                        <select {...a} value={it.priority} onChange={(e) => setItem((x) => void (x.priority = e.target.value as PlaybookItem["priority"]))}>
                          {PRIORITIES.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      ))}
                      {remove(`the item ${it.title || ii + 1}`, () => stage(si, (st) => void st.items.splice(ii, 1)))}
                    </div>
                  );
                })}
              </div>
              <div>
                <Button size="small" icon="plus" onClick={() => stage(si, (st) => void st.items.push({ title: "", start: lastDay(st), days: 1, show_client: false, priority: "medium" }))}>
                  Add a board item to {s.name || `stage ${si + 1}`}
                </Button>
              </div>
            </section>
          );
        })}
        <div>
          <Button icon="plus" disabled={p.stages.length >= 20} onClick={() => change((d) => (d.stages.push({ name: "", colour: GROUP_COLOURS[d.stages.length % GROUP_COLOURS.length]!, items: [{ title: "", start: 0, days: 1, show_client: false, priority: "medium" }] }), d))}>
            Add a stage
          </Button>
        </div>
      </section>

      <section className="pb-part">
        <div className="pb-part__head">
          <h4>Work the client approves</h4>
          <span className="pb-muted">Each one becomes a draft to send for approval, linked to the item that makes it.</span>
        </div>
        {listError("deliverables")}
        <div className="pb-grid">
          {p.deliverables.map((dl, i) => {
            const at = `deliverables[${i}]`;
            const items = p.stages.find((s) => s.name === dl.stage)?.items ?? [];
            const setD = (f: (x: Playbook["deliverables"][number]) => void) => change((d) => (f(d.deliverables[i]!), d));
            return (
              <div key={i} className="pb-grid__row" data-kind="deliverable">
                {field(`${at}.title`, "Title", (a) => <input {...a} value={dl.title} maxLength={120} onChange={(e) => setD((x) => void (x.title = e.target.value))} />)}
                {field(`${at}.kind`, "Kind", (a) => (
                  <select {...a} value={dl.kind} onChange={(e) => setD((x) => void (x.kind = e.target.value as typeof x.kind))}>
                    {DELIVERABLE_KINDS.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                ))}
                {field(`${at}.stage`, "Stage", (a) => (
                  <select {...a} value={p.stages.some((s) => s.name === dl.stage) ? dl.stage : ""} onChange={(e) => setD((x) => ((x.stage = e.target.value), delete x.item))}>
                    <option value="">Choose…</option>
                    {p.stages.map((s, si) => (
                      <option key={si} value={s.name}>
                        {s.name || `Stage ${si + 1}`}
                      </option>
                    ))}
                  </select>
                ))}
                {field(`${at}.item`, "Made by the item", (a) => (
                  <select {...a} value={dl.item && items.some((it) => it.title === dl.item) ? dl.item : ""} onChange={(e) => setD((x) => (e.target.value ? (x.item = e.target.value) : delete x.item))}>
                    <option value="">No item</option>
                    {items.map((it, ii) => (
                      <option key={ii} value={it.title}>
                        {it.title || `Item ${ii + 1}`}
                      </option>
                    ))}
                  </select>
                ))}
                {remove(`the deliverable ${dl.title || i + 1}`, () => change((d) => ((d.deliverables = d.deliverables.filter((_, j) => j !== i)), d)))}
              </div>
            );
          })}
        </div>
        <div>
          <Button size="small" icon="plus" disabled={!p.stages.length} onClick={() => change((d) => (d.deliverables.push({ title: "", kind: "design", stage: d.stages[0]?.name ?? "" }), d))}>
            Add work to approve
          </Button>
        </div>
      </section>

      <section className="pb-part">
        <div className="pb-part__head">
          <h4>What we ask the client for</h4>
          <span className="pb-muted">Shown in their portal under "Needs from you".</span>
        </div>
        {listError("requests")}
        <div className="pb-grid">
          {p.requests.map((r, i) => {
            const at = `requests[${i}]`;
            const setR = (f: (x: Playbook["requests"][number]) => void) => change((d) => (f(d.requests[i]!), d));
            return (
              <div key={i} className="pb-grid__row" data-kind="request">
                {field(`${at}.title`, "What we need", (a) => <input {...a} value={r.title} maxLength={120} onChange={(e) => setR((x) => void (x.title = e.target.value))} />)}
                {field(`${at}.details`, "Details", (a) => <input {...a} value={r.details} maxLength={2000} onChange={(e) => setR((x) => void (x.details = e.target.value))} />)}
                {field(`${at}.due`, "Needed by day", (a) => <input {...a} type="number" min={1} max={366} step={1} inputMode="numeric" value={shown(r.due, 1)} onChange={(e) => setR((x) => void (x.due = num(e.target.value) - 1))} />)}
                {remove(`the request ${r.title || i + 1}`, () => change((d) => ((d.requests = d.requests.filter((_, j) => j !== i)), d)))}
              </div>
            );
          })}
        </div>
        <div>
          <Button size="small" icon="plus" onClick={() => change((d) => (d.requests.push({ title: "", details: "", due: 2 }), d))}>
            Add a request
          </Button>
        </div>
      </section>

      <section className="pb-part">
        <div className="pb-part__head">
          <h4>Access we need</h4>
          <span className="pb-muted">Never ask for a password: ask the client to add our team email as a user, or to give read-only access.</span>
        </div>
        {listError("access")}
        <div className="pb-grid">
          {p.access.map((a, i) => {
            const at = `access[${i}]`;
            const setA = (f: (x: Playbook["access"][number]) => void) => change((d) => (f(d.access[i]!), d));
            return (
              <div key={i} className="pb-grid__row" data-kind="access">
                {field(`${at}.system`, "System", (x) => (
                  <select {...x} value={a.system} onChange={(e) => setA((y) => void (y.system = e.target.value as typeof y.system))}>
                    {ACCESS_SYSTEMS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                ))}
                {field(`${at}.what`, "What we need", (x) => <input {...x} value={a.what} maxLength={200} onChange={(e) => setA((y) => void (y.what = e.target.value))} />)}
                {remove(`the access ${a.what || i + 1}`, () => change((d) => ((d.access = d.access.filter((_, j) => j !== i)), d)))}
                {field(`${at}.how`, "How the client gives it", (x) => <textarea {...x} rows={4} value={a.how} maxLength={2000} onChange={(e) => setA((y) => void (y.how = e.target.value))} />, { className: "pb-grid__wide", hint: "Numbered steps, one per line: 1. Open …" })}
              </div>
            );
          })}
        </div>
        <div>
          <Button size="small" icon="plus" disabled={p.access.length >= 30} onClick={() => change((d) => (d.access.push({ system: "other", what: "", how: "" }), d))}>
            Add access
          </Button>
        </div>
      </section>

      <div className="pb-savebar">
        <p className="pb-savebar__why" id="pb-save-why">
          New {label} projects use your copy once it's saved. Projects already made keep their boards.
        </p>
        <div className="pb-savebar__buttons">
          <Button onClick={onDone} disabled={busy}>
            Cancel without saving
          </Button>
          <Button variant="primary" icon="check" busy={busy} aria-describedby="pb-save-why" onClick={() => void save()}>
            Save my copy
          </Button>
        </div>
      </div>
    </div>
  );
}

function move<T>(list: T[], from: number, to: number): T[] {
  const out = [...list];
  const [x] = out.splice(from, 1);
  out.splice(to, 0, x!);
  return out;
}

/** Where a new item in a stage starts: the day after the stage's last item ends. */
const lastDay = (s: PlaybookStage) => s.items.reduce((m, it) => Math.max(m, Number.isFinite(it.start + it.days) ? it.start + it.days : 0), 0);
