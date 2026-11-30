// Lab orders: crowns, bridges, dentures and aligners, from the day they go
// to the lab to the day they're fitted. Work that's late back is flagged.

import { useId, useState } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { num } from "../../../shared/format.ts";
import { patch } from "../../lib/api.ts";
import { useAction, useList } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Button, Empty, ErrorNote, Loading, PageHead, Segmented, Stat, StatGrid, Status, Table, Toolbar, type Column } from "../../components/ui.tsx";
import { labelOf, statusesOf, type LabOrder } from "./kit.tsx";
import "../clinic/clinic.css";
import "./dental.css";

const LAB_STATUSES = statusesOf("lab_order");
type Show = "open" | "fitted" | "all";

/** "36" → "tooth 36", "24-26" → "teeth 24-26", "Upper and lower" → "upper and lower". */
const teeth = (t: string) => (!t ? "" : /^\d+$/.test(t.trim()) ? `tooth ${t.trim()}` : /^[\d\s,-]+$/.test(t) ? `teeth ${t.trim()}` : t.trim().toLowerCase());

export function Lab() {
  const boot = useBoot();
  const can = useCan();
  const toast = useToast();
  const today = boot.today;
  const q = useList<LabOrder>("lab_order", { limit: 500, sort: "day" });
  const [show, setShow] = useState<Show>("open");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [redo, setRedo] = useState<Rec<LabOrder> | null>(null);
  const change = useAction((v: { id: string; data: Record<string, unknown> }) => patch<Rec<LabOrder>>(`/r/lab_order/${v.id}`, v.data));
  const edit = can("lab", "edit");
  const date = (d: string) => (d ? formatDate(d, { noYear: d.slice(0, 4) === today.slice(0, 4) }) : "");
  const late = (r: Rec<LabOrder>) => r.data.status === "sent" && !!r.data.due_on && r.data.due_on < today;
  const what = (r: Rec<LabOrder>) => labelOf("lab_order", "work", r.data.work) || "Lab work";

  const act = async (r: Rec<LabOrder>, data: Record<string, unknown>, said: string) => {
    const before = { status: r.data.status, received_on: r.data.received_on ?? "" };
    try {
      await change.mutateAsync({ id: r.id, data });
      toast(said, "info", { label: "Undo", run: () => void change.mutateAsync({ id: r.id, data: before }).catch(() => toast("Couldn't undo that.", "error")) });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't change the order.", "error");
    }
  };

  const head = (
    <PageHead
      title="Lab orders"
      sub="Crowns, bridges, dentures and aligners, from the day they go to the lab to the day they're fitted."
      actions={
        edit && (
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            New lab order
          </Button>
        )
      }
    />
  );

  const dialogs = (
    <>
      <RecordDialog entity="lab_order" open={adding} onClose={() => setAdding(false)} title="New lab order" saveLabel="Add lab order" initial={{ sent_on: today, status: "sent" }} />
      <RecordDialog entity="lab_order" id={editing} open={!!editing} onClose={() => setEditing(null)} title="Lab order" />
      <Dialog open={!!redo} onClose={() => setRedo(null)} title="Send back for redo" size="small">
        {redo && <RedoForm order={redo} onClose={() => setRedo(null)} />}
      </Dialog>
    </>
  );

  if (q.isLoading)
    return (
      <>
        {head}
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        {head}
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );

  const all = q.data.items;
  const atLab = all.filter((r) => r.data.status === "sent" || r.data.status === "redo");
  const overdue = all.filter(late);
  const back = all.filter((r) => r.data.status === "received");
  const rows = (show === "open" ? all.filter((r) => r.data.status !== "fitted") : show === "fitted" ? all.filter((r) => r.data.status === "fitted") : all).sort((a, b) =>
    show === "fitted" ? (b.data.received_on || b.data.due_on || "").localeCompare(a.data.received_on || a.data.due_on || "") : (a.data.due_on || "9999").localeCompare(b.data.due_on || "9999"),
  );

  const columns: Column<Rec<LabOrder>>[] = [
    {
      key: "work",
      label: "Work",
      render: (r) => (
        <span className="dn-cellstack">
          <span>{what(r)}</span>
          <span className="dn-cellsub">{[labelOf("lab_order", "material", r.data.material), teeth(r.data.tooth), r.data.shade ? `shade ${r.data.shade}` : ""].filter(Boolean).join(", ")}</span>
        </span>
      ),
    },
    {
      key: "patient",
      label: "Patient",
      render: (r) => (
        <Link to={`/patients/${r.data.patient_id}`} className="dn-plainlink dn-nowrap" onClick={(e) => e.stopPropagation()}>
          {r.data.patient_name}
        </Link>
      ),
    },
    { key: "lab", label: "Lab", wide: true, render: (r) => r.data.lab },
    { key: "sent", label: "Sent", wide: true, render: (r) => <span className="dn-nowrap">{date(r.data.sent_on) || <span className="muted">Not yet</span>}</span> },
    {
      key: "due",
      label: "Due back",
      render: (r) =>
        late(r) ? (
          <span className="dn-overdue dn-nowrap">
            <Icon name="alert" />
            Overdue since {date(r.data.due_on)}
          </span>
        ) : r.data.status === "received" || r.data.status === "fitted" ? (
          <span className="muted dn-nowrap">Back {date(r.data.received_on) || "in"}</span>
        ) : (
          <span className="dn-nowrap">{date(r.data.due_on) || <span className="muted">No date</span>}</span>
        ),
    },
    { key: "status", label: "Status", render: (r) => <Status options={LAB_STATUSES} value={r.data.status} /> },
  ];
  if (edit)
    columns.push({
      key: "actions",
      label: "Next step",
      render: (r) => {
        const s = r.data.status;
        const busy = change.isPending && change.variables?.id === r.id;
        return (
          <div className="dn-acts dn-acts--lab">
            <span className="dn-acts__main">
              {(s === "sent" || s === "redo") && (
                <Button
                  size="small"
                  busy={busy}
                  aria-label={`Mark received: ${what(r)} for ${r.data.patient_name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void act(r, { status: "received", received_on: today }, `${what(r)} for ${r.data.patient_name} is back from the lab`);
                  }}
                >
                  Mark received
                </Button>
              )}
              {s === "received" && (
                <Button
                  size="small"
                  busy={busy}
                  aria-label={`Mark fitted: ${what(r)} for ${r.data.patient_name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void act(r, { status: "fitted" }, `${what(r)} fitted for ${r.data.patient_name}`);
                  }}
                >
                  Mark fitted
                </Button>
              )}
            </span>
            <span className="dn-acts__side dn-acts__side--wide">
              {s === "received" && (
                <Button
                  size="small"
                  variant="quiet"
                  disabled={busy}
                  aria-label={`Send back for redo: ${what(r)} for ${r.data.patient_name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setRedo(r);
                  }}
                >
                  Send back for redo
                </Button>
              )}
            </span>
          </div>
        );
      },
    });

  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="At the lab" value={num(atLab.filter((r) => r.data.status === "sent").length)} detail="Sent and waiting" />
        <Stat label="Being redone" value={num(atLab.filter((r) => r.data.status === "redo").length)} detail="Sent back to the lab" tone={atLab.some((r) => r.data.status === "redo") ? "warn" : undefined} />
        <Stat label="Late back" value={num(overdue.length)} detail={overdue.length ? "Past the due date. Worth a call to the lab." : "Nothing is late"} tone={overdue.length ? "bad" : undefined} />
        <Stat label="Back, to be fitted" value={num(back.length)} detail="Received from the lab" />
      </StatGrid>
      <Toolbar>
        <Segmented
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "open", label: "Not fitted yet", count: all.filter((r) => r.data.status !== "fitted").length },
            { value: "fitted", label: "Fitted" },
            { value: "all", label: "All" },
          ]}
        />
      </Toolbar>
      <Table
        rows={rows}
        columns={columns}
        caption="Lab orders"
        onOpen={(r) => setEditing(r.id)}
        empty={
          <Empty icon="flask" title={show === "fitted" ? "Nothing fitted yet" : "No lab work out"} action={edit && show !== "fitted" ? <Button icon="plus" onClick={() => setAdding(true)}>New lab order</Button> : undefined}>
            <p>{show === "fitted" ? "Work shows here once it's fitted." : "Add an order when an impression or scan goes to the lab, with the day it's due back."}</p>
          </Empty>
        }
      />
      {dialogs}
    </>
  );
}

function RedoForm({ order, onClose }: { order: Rec<LabOrder>; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const [why, setWhy] = useState("");
  const [due, setDue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useAction((b: Record<string, unknown>) => patch<Rec<LabOrder>>(`/r/lab_order/${order.id}`, b));
  const submit = async () => {
    setError(null);
    const notes = [order.data.notes, why.trim() ? `Redo (${formatDate(boot.today)}): ${why.trim()}` : ""].filter(Boolean).join("\n");
    try {
      await save.mutateAsync({ status: "redo", notes, ...(due ? { due_on: due } : {}) });
      toast(`${labelOf("lab_order", "work", order.data.work) || "The work"} for ${order.data.patient_name} is going back to the lab`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save it.");
    }
  };
  return (
    <form
      className="dialog__body"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="muted">
        {labelOf("lab_order", "work", order.data.work)} for {order.data.patient_name}, from {order.data.lab}.
      </p>
      <div className="field">
        <label className="field__label" htmlFor={`${base}-why`}>
          What needs fixing
        </label>
        <textarea id={`${base}-why`} rows={3} value={why} placeholder="For example: margins open on 26, shade too light" onChange={(e) => setWhy(e.target.value)} />
      </div>
      <div className="field">
        <label className="field__label" htmlFor={`${base}-due`}>
          New due date
        </label>
        <input id={`${base}-due`} type="date" value={due} min={boot.today} onChange={(e) => setDue(e.target.value)} aria-describedby={`${base}-due-hint`} />
        <p className="field__hint" id={`${base}-due-hint`}>
          When the lab says it'll be back. Leave it empty to keep the current date.
        </p>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          Send back for redo
        </Button>
      </div>
    </form>
  );
}
