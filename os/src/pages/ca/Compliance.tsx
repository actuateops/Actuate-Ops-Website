// The compliance calendar: one month of due dates for every client and
// service, grouped by due date, with who's on each and where it stands. A
// partner signs a return off before it's marked filed. The server enforces
// that, and its message shows when a change is refused.

import { useEffect, useId, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { keepPreviousData } from "@tanstack/react-query";
import type { Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { COMPLIANCE_STATUSES } from "../../../shared/entities.ts";
import { daysBetween, formatMonth } from "../../../shared/dates.ts";
import { stateName, stateOfGstin } from "../../../shared/gst.ts";
import { num, plural } from "../../../shared/format.ts";
import { ApiError, patch, post } from "../../lib/api.ts";
import { useApi, useRefresh } from "../../lib/data.ts";
import { useBoot, useCan, useIsAdmin } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, UserSelect } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Explained, Loading, Note, PageHead, SearchBox, Segmented, Status } from "../../components/ui.tsx";
import { GroupTable, MONTH_RE, MonthNav, StatusSelect, Who, dayLabel, daysWord, errorText, groupBy, isOpen, shortDate, toggleIds, useRun, type Col, type Comp, type Group } from "./common.tsx";

interface CompData {
  month: string;
  items: Rec<Comp>[];
  carried: Rec<Comp>[];
  counts: Record<string, number>;
}

const statusLabel = (s: string) => optionLabel(COMPLIANCE_STATUSES, s);

export function Compliance() {
  const boot = useBoot();
  const can = useCan();
  const admin = useIsAdmin();
  const edit = can("compliance", "edit");
  const [sp, setSp] = useSearchParams();
  const home = boot.today.slice(0, 7);
  const month = MONTH_RE.test(sp.get("month") ?? "") ? sp.get("month")! : home;
  const status = sp.get("status") ?? "";
  const who = sp.get("who") ?? "";
  const [text, setText] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [pending, setPending] = useState<Record<string, string>>({});
  const [filing, setFiling] = useState<Rec<Comp> | null>(null);
  const [bulkTo, setBulkTo] = useState("");
  const { run, busy } = useRun();
  const q = useApi<CompData>(`/ca/compliance?month=${month}`, { placeholderData: keepPreviousData });
  const whoId = useId();
  const bulkId = useId();

  const setParam = (k: string, v: string) =>
    setSp(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true },
    );
  const setMonth = (m: string) => {
    setSelected(new Set());
    setParam("month", m === home ? "" : m);
  };

  const statusOf = (r: Rec<Comp>) => pending[r.id] ?? r.data.status;
  const change = async (r: Rec<Comp>, next: string) => {
    if (next === statusOf(r)) return;
    if (next === "filed") return setFiling(r);
    setPending((p) => ({ ...p, [r.id]: next }));
    await run(r.id, () => patch(`/r/compliance/${r.id}`, { status: next }), next === "approved" ? `Signed off: ${r.data.form} for ${r.data.client_name}` : `${r.data.form} for ${r.data.client_name} is now ${statusLabel(next).toLowerCase()}`);
    setPending((p) => {
      const n = { ...p };
      delete n[r.id];
      return n;
    });
  };
  const bulk = async () => {
    const ids = [...selected];
    const r = await run("bulk", () => post<{ updated: number }>("/ca/compliance/bulk", { ids, status: bulkTo }), (x) => `${plural(x.updated, "item")} changed to ${statusLabel(bulkTo).toLowerCase()}`);
    if (r) {
      setSelected(new Set());
      setBulkTo("");
    }
  };

  const needle = text.trim().toLowerCase();
  const matches = (r: Rec<Comp>) =>
    (!status || statusOf(r) === status) && (!who || r.data.assignee === who) && (!needle || `${r.data.client_name} ${r.data.form} ${r.data.period} ${r.data.gstin}`.toLowerCase().includes(needle));
  const groupsOf = (rows: Rec<Comp>[]): Group<Rec<Comp>>[] =>
    groupBy(rows, (r) => r.data.due).map(([due, list]) => {
      const open = list.filter((r) => isOpen(statusOf(r))).length;
      const late = due < boot.today && open > 0;
      return {
        key: due,
        late,
        rows: list,
        label: (
          <>
            {dayLabel(due, boot.today)}
            <span className="ca-group__count">
              {plural(list.length, "item")}
              {late ? `, ${num(open)} still open` : ""}
            </span>
          </>
        ),
      };
    });

  // A render function, not a component: a component made inside this one
  // would be new on every render, and the button would lose focus.
  const nextStep = (r: Rec<Comp>) => {
    const s = statusOf(r);
    if (s === "filed")
      return (
        <span className="ca-sub">
          {r.data.filed_on ? `Filed ${shortDate(r.data.filed_on, boot.today)}` : "Filed"}
          {r.data.ack && (
            <>
              <br />
              <span className="ca-code">{r.data.ack}</span>
            </>
          )}
        </span>
      );
    if (edit && s === "review" && admin)
      return (
        <Button size="small" icon="check" busy={busy(r.id)} onClick={() => void change(r, "approved")}>
          Sign off
        </Button>
      );
    if (edit && s === "approved")
      return (
        <Button size="small" variant="primary" busy={busy(r.id)} onClick={() => setFiling(r)}>
          Mark as filed
        </Button>
      );
    if (isOpen(s) && r.data.due < boot.today) return <Badge tone="bad">{daysWord(daysBetween(boot.today, r.data.due), "late")}</Badge>;
    if (s === "review") return <span className="ca-sub">Waiting for a partner</span>;
    return null;
  };

  const columns: Col<Rec<Comp>>[] = [
    {
      key: "client",
      label: "Client",
      render: (r) => (
        <>
          <Link to={`/clients/${r.data.client_id}`} className="table__link">
            {r.data.client_name}
          </Link>
          {/* Which registration a GST return is for; on wide screens only. */}
          {r.data.gstin && (
            <span className="ca-sub ca-wide-only">
              <span className="ca-code ca-code--small">{r.data.gstin}</span> {stateName(stateOfGstin(r.data.gstin))}
            </span>
          )}
        </>
      ),
    },
    {
      key: "form",
      label: "Return or form",
      render: (r) => (
        <>
          {r.data.form}
          <span className="ca-sub">{r.data.period}</span>
        </>
      ),
    },
    { key: "who", label: "Who", render: (r) => <Who id={r.data.assignee} /> },
    {
      key: "status",
      label: "Status",
      render: (r) =>
        edit ? (
          <StatusSelect value={statusOf(r)} options={COMPLIANCE_STATUSES} label={`Status of ${r.data.form} for ${r.data.client_name}`} disabled={busy(r.id)} onChange={(v) => void change(r, v)} />
        ) : (
          <Status options={COMPLIANCE_STATUSES} value={r.data.status} />
        ),
    },
    { key: "next", label: "Next step", render: nextStep },
  ];

  const d = q.data;
  const items = (d?.items ?? []).filter(matches);
  const carried = (d?.carried ?? []).filter(matches);
  const counts = d?.counts ?? {};
  const total = d?.items.length ?? 0;
  const filed = counts.filed ?? 0;
  const openCount = (d?.items ?? []).filter((r) => isOpen(r.data.status)).length;
  const filtered = !!(status || who || needle);
  const tableProps = {
    columns,
    selected: edit ? selected : undefined,
    onSelect: edit ? (ids: string[], on: boolean) => setSelected((s) => toggleIds(s, ids, on)) : undefined,
    rowLabel: (r: Rec<Comp>) => `${r.data.form} for ${r.data.client_name}`,
    mine: (r: Rec<Comp>) => !!boot.me && r.data.assignee === boot.me.id,
    stale: q.isPlaceholderData,
  };

  return (
    <>
      <PageHead title="Compliance calendar" sub="Every return and payment due for every client, who's on it and where it stands. A partner signs each return off before it's marked filed.">
        {edit && (
          <div className="ca-utils">
            <Explained why="Adds the standard due dates for every active client and service. It's safe to run again: it never makes duplicates.">
              {(id) => (
                <Button
                  icon="calendar"
                  aria-describedby={id}
                  busy={busy("generate")}
                  onClick={() => void run("generate", () => post<{ added: number }>("/ca/compliance/generate", { months: 3 }), (r) => (r.added ? `${plural(r.added, "due date")} added` : "Nothing new to add. Every due date is already in the calendar."))}
                >
                  Add due dates for the next three months
                </Button>
              )}
            </Explained>
          </div>
        )}
      </PageHead>

      <div className="ca-filters">
        <MonthNav month={month} onChange={setMonth} home={home} />
        <div className="ca-filter">
          <label htmlFor={whoId} className="sr-only">
            Who
          </label>
          <UserSelect id={whoId} value={who} onChange={(v) => setParam("who", v)} placeholder="Everyone" />
        </div>
        <SearchBox value={text} onChange={setText} placeholder="Search clients, forms or GSTINs" label="Search due items" />
      </div>
      <div>
        <Segmented
          label="Status"
          value={status}
          onChange={(v) => setParam("status", v)}
          options={[{ value: "", label: "All", count: total }, ...COMPLIANCE_STATUSES.map((s) => ({ value: s.value, label: s.label, count: counts[s.value] ?? 0 }))]}
        />
      </div>

      {edit && (d?.items.length || d?.carried.length) ? (
        <Explained why="Tick due items, choose a status, then change them all at once. Handy at month-end, for example to mark every GSTR-1 as waiting on the client.">
          {(id) => (
            <div className="ca-bulk">
              <span className="ca-bulk__count" aria-live="polite">
                {selected.size ? `${plural(selected.size, "item")} selected` : "None selected"}
              </span>
              <label htmlFor={bulkId} className="sr-only">
                New status for the selected items
              </label>
              <select id={bulkId} value={bulkTo} onChange={(e) => setBulkTo(e.target.value)}>
                <option value="">Choose a status</option>
                {COMPLIANCE_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <Button aria-describedby={id} disabled={!selected.size || !bulkTo} busy={busy("bulk")} onClick={() => void bulk()}>
                Change status
              </Button>
              <Button variant="quiet" disabled={!selected.size} onClick={() => setSelected(new Set())}>
                Clear selection
              </Button>
            </div>
          )}
        </Explained>
      ) : null}

      {q.isLoading ? (
        <Loading />
      ) : q.error || !d ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <>
          {carried.length > 0 && (
            <Card title="Carried over" sub={`Still open from before ${formatMonth(month)}, so already late.`} pad={false}>
              <GroupTable {...tableProps} groups={groupsOf(carried)} caption="Due items carried over from earlier months" />
            </Card>
          )}
          <Card title={formatMonth(month)} sub={total ? `${plural(total, "due item")}: ${num(filed)} filed, ${num(openCount)} still open.` : "No due items this month."} pad={false}>
            {items.length ? (
              <GroupTable {...tableProps} groups={groupsOf(items)} caption={`Due items in ${formatMonth(month)}`} />
            ) : filtered && total ? (
              <Empty icon="search" title="No due items match">
                <p>Try another status, person or search.</p>
              </Empty>
            ) : (
              <Empty icon="calendar" title={`No due dates in ${formatMonth(month)}`}>
                <p>{edit ? "Add due dates for the next three months at the top, or give clients their services on each client's page." : "A partner or manager adds due dates for each client's services."}</p>
              </Empty>
            )}
          </Card>
        </>
      )}
      <FiledDialog item={filing} onClose={() => setFiling(null)} />
    </>
  );
}

/** Asks for the acknowledgement (or ARN) and the date, then marks the item filed. */
function FiledDialog({ item, onClose }: { item: Rec<Comp> | null; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const refresh = useRefresh();
  const [ack, setAck] = useState("");
  const [date, setDate] = useState(boot.today);
  const [error, setError] = useState<{ message: string; review: boolean } | null>(null);
  const [busy, setBusy] = useState<"" | "file" | "review">("");
  const ackId = useId();
  const dateId = useId();

  useEffect(() => {
    if (!item) return;
    setAck(item.data.ack || "");
    setDate(item.data.filed_on || boot.today);
    setError(null);
  }, [item?.id]); // eslint-disable-line

  const file = async () => {
    if (!item) return;
    setBusy("file");
    setError(null);
    try {
      await patch(`/r/compliance/${item.id}`, { status: "filed", ack: ack.trim(), filed_on: date });
      toast(`Marked as filed: ${item.data.form} for ${item.data.client_name}`);
      await refresh();
      onClose();
    } catch (err) {
      const message = errorText(err);
      setError({ message, review: err instanceof ApiError && err.status === 409 && item.data.status !== "review" });
      toast(message, "error");
    } finally {
      setBusy("");
    }
  };
  const review = async () => {
    if (!item) return;
    setBusy("review");
    try {
      await patch(`/r/compliance/${item.id}`, { status: "review", ...(ack.trim() ? { ack: ack.trim() } : {}) });
      toast(`Sent for partner review: ${item.data.form} for ${item.data.client_name}`);
      await refresh();
      onClose();
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy("");
    }
  };

  return (
    <Dialog open={!!item} onClose={onClose} title="Mark as filed" description={item ? `${item.data.form} for ${item.data.client_name}, ${item.data.period}.` : undefined} size="small">
      <form
        className="dialog__body"
        onSubmit={(e) => {
          e.preventDefault();
          void file();
        }}
      >
        <Field label="Acknowledgement or ARN" id={ackId} hint="From the portal's confirmation, so anyone can find the filing later.">
          <input id={ackId} value={ack} maxLength={40} autoComplete="off" spellCheck={false} aria-describedby={`${ackId}-hint`} onChange={(e) => setAck(e.target.value)} />
        </Field>
        <Field label="Filed on" id={dateId} required>
          <input id={dateId} type="date" value={date} max={boot.today} required onChange={(e) => setDate(e.target.value)} />
        </Field>
        {error && (
          <Note tone="warn">
            <p>{error.message}</p>
            {error.review && (
              <p className="ca-note-action">
                <Button size="small" busy={busy === "review"} onClick={() => void review()}>
                  Send for partner review
                </Button>
              </p>
            )}
          </Note>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" icon="check" busy={busy === "file"}>
            Mark as filed
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
