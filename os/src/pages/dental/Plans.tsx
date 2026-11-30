// Treatment plans: the treatments proposed for a patient, visit by visit,
// priced from the clinic's price list. Rows are marked done as the work is
// done, and the done ones become a draft bill in one step.

import { useId, useState } from "react";
import { Link, useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { optionLabel } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { money, plural } from "../../../shared/format.ts";
import { invoiceTotals } from "../../../shared/invoice.ts";
import { patch, post } from "../../lib/api.ts";
import { useAction, useDeleteRec, useList, useSaveRec } from "../../lib/data.ts";
import { useBoot } from "../../app/boot.tsx";
import { ConfirmDialog, Dialog } from "../../components/Dialog.tsx";
import { MoneyInput, Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, More, Note, Status } from "../../components/ui.tsx";
import { optionsOf, statusesOf, type Invoice, type Patient, type Plan, type PlanItem, type Treatment } from "./kit.tsx";
import "../clinic/clinic.css";
import "./dental.css";

const PLAN_STATUSES = statusesOf("plan");
const INVOICE_STATUSES = statusesOf("invoice");
const newId = () => Math.random().toString(36).slice(2, 12);
const totalOf = (items: PlanItem[], discount: number | null) => invoiceTotals(items.map((i) => ({ desc: "", qty: 1, rate: i.price || 0 })), discount || 0).total;

export function Plans({ patient, plans, invoices, canEdit, canBill }: { patient: Rec<Patient>; plans: Rec<Plan>[]; invoices: Rec<Invoice>[]; canEdit: boolean; canBill: boolean }) {
  const [editing, setEditing] = useState<Rec<Plan> | "new" | null>(null);
  const sorted = [...plans].sort((a, b) => b.data.date.localeCompare(a.data.date) || b.updated_at.localeCompare(a.updated_at));
  return (
    <div className="dn-stack">
      <div className="dn-tabhead">
        <p className="muted">The treatments proposed, the visit each one happens in, and its price. Mark each one done as it's done; Bill done treatments turns those into a draft bill.</p>
        {canEdit && (
          <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>
            New treatment plan
          </Button>
        )}
      </div>
      {!sorted.length ? (
        <Card>
          <Empty icon="checklist" title="No treatment plans yet" action={canEdit ? <Button icon="plus" onClick={() => setEditing("new")}>New treatment plan</Button> : undefined}>
            <p>Make a plan from the price list to show {patient.data.name} the treatments, the visits and the cost before you start.</p>
          </Empty>
        </Card>
      ) : (
        sorted.map((p) => <PlanCard key={p.id} plan={p} invoices={invoices} canEdit={canEdit} canBill={canBill} onEdit={() => setEditing(p)} />)
      )}
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "New treatment plan" : "Change treatment plan"} size="large">
        {editing && <PlanForm plan={editing === "new" ? null : editing} patientId={patient.id} onClose={() => setEditing(null)} />}
      </Dialog>
    </div>
  );
}

function PlanCard({ plan, invoices, canEdit, canBill, onEdit }: { plan: Rec<Plan>; invoices: Rec<Invoice>[]; canEdit: boolean; canBill: boolean; onEdit: () => void }) {
  const boot = useBoot();
  const nav = useNavigate();
  const toast = useToast();
  const base = useId();
  const save = useAction((b: Record<string, unknown>) => patch<Rec<Plan>>(`/r/plan/${plan.id}`, b));
  const bill = useAction(() => post<Rec<Invoice>>(`/dental/plans/${plan.id}/invoice`, {}));
  const [row, setRow] = useState<number | null>(null);
  const [again, setAgain] = useState(false);
  const d = plan.data;
  const items = d.items ?? [];
  const subtotal = items.reduce((s, i) => s + (i.price || 0), 0);
  const total = plan.amount ?? totalOf(items, d.discount);
  const done = items.filter((i) => i.status === "done");
  const doneValue = done.reduce((s, i) => s + (i.price || 0), 0);
  const billed = invoices.filter((i) => i.data.link_id === plan.id && i.data.status !== "cancelled");
  const allDone = items.length > 0 && done.length === items.length;
  const visits = new Set(items.map((i) => i.visit || 1)).size;

  const toggle = async (i: number) => {
    const next = items.map((it, j) => (j === i ? { ...it, status: it.status === "done" ? "planned" : "done" } : it));
    setRow(i);
    try {
      await save.mutateAsync({ items: next });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't save the plan.", "error");
    } finally {
      setRow(null);
    }
  };

  const setStatus = async (s: string) => {
    try {
      await save.mutateAsync({ status: s });
      toast(`Plan marked ${optionLabel(PLAN_STATUSES, s).toLowerCase()}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't save the plan.", "error");
    }
  };

  const makeBill = async () => {
    try {
      const inv = await bill.mutateAsync(undefined);
      toast("Draft bill made from the done treatments");
      nav(`/billing/${inv.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't make the bill.", "error");
    } finally {
      setAgain(false);
    }
  };

  return (
    <Card
      className="dn-plan"
      title={d.title}
      sub={`${formatDate(d.date, { noYear: d.date.slice(0, 4) === boot.today.slice(0, 4) })} · ${plural(items.length, "treatment")} over ${plural(visits, "visit")}`}
      actions={
        canEdit ? (
          <span className="dn-plan__status">
            <label className="sr-only" htmlFor={`${base}-status`}>
              Status of {d.title}
            </label>
            <Select id={`${base}-status`} value={d.status} options={PLAN_STATUSES} onChange={(v) => void setStatus(v)} required />
          </span>
        ) : (
          <Status options={PLAN_STATUSES} value={d.status} />
        )
      }
    >
      <div className="table-wrap dn-plan__table">
        <table className="table">
          <caption className="sr-only">Treatments in {d.title}</caption>
          <thead>
            <tr>
              <th scope="col">Tooth</th>
              <th scope="col">Treatment</th>
              <th scope="col" data-align="end">
                Visit
              </th>
              <th scope="col" data-align="end">
                Price
              </th>
              <th scope="col" className="dn-plan__donecol">
                <span className="sr-only">Done</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={it.id ?? i} data-done={it.status === "done" || undefined}>
                <td data-label="Tooth">{it.tooth || <span className="muted">Any</span>}</td>
                <td data-label="Treatment" className="dn-strong">
                  {it.desc}
                </td>
                <td data-label="Visit" data-align="end" className="num">
                  {it.visit || 1}
                </td>
                <td data-label="Price" data-align="end" className="num">
                  {money(it.price)}
                </td>
                <td data-label="Done" className="dn-plan__donecol">
                  {canEdit ? (
                    <button type="button" className="dn-done" aria-pressed={it.status === "done"} aria-busy={row === i || undefined} disabled={row !== null} onClick={() => void toggle(i)} aria-label={`${it.desc}${it.tooth ? `, tooth ${it.tooth}` : ""}: ${it.status === "done" ? "done. Mark as not done" : "mark as done"}`}>
                      <Icon name="check" />
                      <span>{it.status === "done" ? "Done" : "Mark done"}</span>
                    </button>
                  ) : (
                    <Badge tone={it.status === "done" ? "good" : "neutral"}>{it.status === "done" ? "Done" : "Planned"}</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="dn-totals">
        {(d.discount ?? 0) > 0 && (
          <>
            <div>
              <dt>Treatments</dt>
              <dd>{money(subtotal)}</dd>
            </div>
            <div>
              <dt>Discount</dt>
              <dd>−{money(d.discount)}</dd>
            </div>
          </>
        )}
        <div className="dn-totals__grand">
          <dt>Plan total</dt>
          <dd>{money(total)}</dd>
        </div>
        <div>
          <dt>Done so far</dt>
          <dd>{money(doneValue)}</dd>
        </div>
      </dl>
      {d.notes && (
        <p className="dn-plan__notes">
          <span className="dn-subhead">Notes for the patient</span>
          {d.notes}
        </p>
      )}
      {billed.length > 0 && (
        <p className="dn-plan__billed">
          <Icon name="receipt" />
          <span>
            Billed:{" "}
            {billed.map((b, i) => (
              <span key={b.id}>
                {i ? ", " : ""}
                <Link to={`/billing/${b.id}`}>{b.data.number || "a draft bill"}</Link>
                {b.data.number ? ` (${optionLabel(INVOICE_STATUSES, b.data.status).toLowerCase()})` : ""}
              </span>
            ))}
          </span>
        </p>
      )}
      {allDone && d.status !== "done" && canEdit && (
        <Note tone="good" icon="check">
          <div className="dn-note-row">
            <span>Every treatment on this plan is done.</span>
            <Button size="small" busy={save.isPending && row === null} onClick={() => void setStatus("done")}>
              Mark plan completed
            </Button>
          </div>
        </Note>
      )}
      {(canEdit || canBill) && (
        <div className="dn-plan__foot">
          {canBill && !done.length && <span className="muted small">Mark treatments done to bill them.</span>}
          {canEdit && (
            <Button icon="edit" onClick={onEdit}>
              Edit plan
            </Button>
          )}
          {canBill && (
            <Button variant="primary" icon="receipt" busy={bill.isPending} disabled={!done.length} onClick={() => (billed.length ? setAgain(true) : void makeBill())}>
              Bill done treatments
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={again}
        onClose={() => setAgain(false)}
        title="This plan already has a bill"
        body={
          <p>
            A new bill includes every treatment marked done, including any already on {billed.length === 1 ? (billed[0]!.data.number ? `bill ${billed[0]!.data.number}` : "the draft bill") : "the earlier bills"}. Remove those rows from the new bill before you issue it.
          </p>
        }
        confirmLabel="Make another bill"
        busy={bill.isPending}
        onConfirm={() => void makeBill()}
      />
    </Card>
  );
}

function PlanForm({ plan, patientId, onClose }: { plan: Rec<Plan> | null; patientId: string; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const treatments = useList<Treatment>("treatment", { limit: 200 });
  const priceList = (treatments.data?.items ?? []).filter((t) => t.data.active !== false);
  const categories = optionsOf("treatment", "category");
  const blank = (): PlanItem => ({ id: newId(), tooth: "", treatment_id: "", desc: "", price: null, visit: 1, status: "planned" });
  const [title, setTitle] = useState(plan?.data.title ?? "Treatment plan");
  const [date, setDate] = useState(plan?.data.date ?? boot.today);
  const [items, setItems] = useState<PlanItem[]>(() => (plan?.data.items?.length ? plan.data.items.map((i) => ({ ...i, id: i.id || newId() })) : [blank()]));
  const [custom, setCustom] = useState<Set<string>>(() => new Set((plan?.data.items ?? []).filter((i) => !i.treatment_id).map((i) => i.id ?? "")));
  const [discount, setDiscount] = useState<number | null>(plan?.data.discount ?? null);
  const [notes, setNotes] = useState(plan?.data.notes ?? "");
  const [status, setStatus] = useState(plan?.data.status ?? "proposed");
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const save = useSaveRec<Plan>("plan");
  const remove = useDeleteRec("plan");

  const set = (i: number, p: Partial<PlanItem>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const choose = (i: number, value: string) => {
    const id = items[i]!.id ?? "";
    if (value === "__other") {
      setCustom((s) => new Set(s).add(id));
      set(i, { treatment_id: "" });
      return;
    }
    const t = priceList.find((x) => x.id === value);
    if (t) set(i, { treatment_id: t.id, desc: t.data.name, price: t.data.price });
  };
  const toList = (i: number) => {
    const id = items[i]!.id ?? "";
    setCustom((s) => {
      const n = new Set(s);
      n.delete(id);
      return n;
    });
    set(i, { treatment_id: "", desc: "", price: null });
  };

  const total = totalOf(items, discount);

  const submit = async () => {
    setError(null);
    if (!title.trim()) return setError("Give the plan a name.");
    if (!items.length) return setError("Add at least one treatment.");
    const bad = items.findIndex((i) => !i.desc.trim() || i.price === null);
    if (bad >= 0) return setError(`Row ${bad + 1}: choose a treatment and check its price.`);
    try {
      await save.mutateAsync({ id: plan?.id ?? null, data: { patient_id: patientId, title: title.trim(), date, items: items.map((i) => ({ ...i, desc: i.desc.trim(), visit: i.visit || 1 })), discount, notes: notes.trim(), status } });
      toast(plan ? "Plan saved" : "Plan added");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the plan.");
    }
  };

  const groups = categories.map((c) => ({ c, list: priceList.filter((t) => t.data.category === c.value) })).filter((g) => g.list.length);
  const loose = priceList.filter((t) => !categories.some((c) => c.value === t.data.category));

  return (
    <form
      className="dialog__body"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="form-grid">
        <div className="field">
          <label className="field__label" htmlFor={`${base}-title`}>
            Plan
          </label>
          <input id={`${base}-title`} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="field">
          <label className="field__label" htmlFor={`${base}-date`}>
            Date
          </label>
          <input id={`${base}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value || boot.today)} />
        </div>
      </div>

      <div className="dn-rows" role="table" aria-label="Treatments">
        <div className="dn-rows__row dn-rows__head" role="row">
          <span role="columnheader">Tooth</span>
          <span role="columnheader">Treatment</span>
          <span role="columnheader">Visit</span>
          <span role="columnheader">Price</span>
          <span role="columnheader">Done</span>
          <span aria-hidden="true" />
        </div>
        {items.map((it, i) => {
          const rid = `${base}-${it.id}`;
          const isCustom = custom.has(it.id ?? "") || (!it.treatment_id && !!it.desc && !priceList.some((t) => t.data.name === it.desc));
          return (
            <div key={it.id} className="dn-rows__row" role="row">
              <span role="cell" className="dn-rows__tooth">
                <input aria-label={`Tooth, row ${i + 1}`} value={it.tooth} maxLength={24} placeholder="36" onChange={(e) => set(i, { tooth: e.target.value })} />
              </span>
              <span role="cell" className="dn-rows__treat">
                {isCustom ? (
                  <span className="dn-rows__custom">
                    <input aria-label={`Treatment, row ${i + 1}`} value={it.desc} maxLength={200} placeholder="Name the treatment" onChange={(e) => set(i, { desc: e.target.value })} />
                    <button type="button" className="dn-linkbtn small" onClick={() => toList(i)}>
                      From the price list
                    </button>
                  </span>
                ) : (
                  <select aria-label={`Treatment, row ${i + 1}`} value={it.treatment_id} onChange={(e) => choose(i, e.target.value)}>
                    <option value="">{treatments.isLoading ? "Loading the price list…" : "Choose a treatment"}</option>
                    {groups.map((g) => (
                      <optgroup key={g.c.value} label={g.c.label}>
                        {g.list.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.data.name}, {money(t.data.price)}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                    {loose.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.data.name}, {money(t.data.price)}
                      </option>
                    ))}
                    <option value="__other">Something else (type it)</option>
                  </select>
                )}
              </span>
              <span role="cell" className="dn-rows__visit">
                <input aria-label={`Visit, row ${i + 1}`} inputMode="numeric" value={it.visit ?? ""} onChange={(e) => set(i, { visit: e.target.value === "" ? null : Math.max(1, Math.min(20, Number(e.target.value.replace(/\D/g, "")) || 1)) })} />
              </span>
              <span role="cell" className="dn-rows__price">
                <label className="sr-only" htmlFor={`${rid}-price`}>
                  Price, row {i + 1}
                </label>
                <MoneyInput id={`${rid}-price`} value={it.price} onChange={(v) => set(i, { price: v })} />
              </span>
              <span role="cell" className="dn-rows__done">
                <input type="checkbox" aria-label={`Done, row ${i + 1}`} checked={it.status === "done"} onChange={(e) => set(i, { status: e.target.checked ? "done" : "planned" })} />
              </span>
              <button type="button" className="items__remove" aria-label={`Remove row ${i + 1}`} onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}>
                <Icon name="close" />
              </button>
            </div>
          );
        })}
        <div>
          <Button size="small" variant="quiet" icon="plus" onClick={() => setItems((xs) => [...xs, blank()])}>
            Add treatment
          </Button>
        </div>
      </div>

      <More label="More details (discount, notes for the patient, status)">
        <div className="form-grid">
          <div className="field">
            <label className="field__label" htmlFor={`${base}-discount`}>
              Discount
            </label>
            <MoneyInput id={`${base}-discount`} value={discount} onChange={setDiscount} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={`${base}-status`}>
              Status
            </label>
            <Select id={`${base}-status`} value={status} options={PLAN_STATUSES} onChange={setStatus} required />
          </div>
          <div className="field" data-wide>
            <label className="field__label" htmlFor={`${base}-notes`}>
              Notes for the patient
            </label>
            <textarea id={`${base}-notes`} rows={3} value={notes} maxLength={8000} placeholder="What to expect, how to look after the tooth, ways to pay" onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
      </More>

      <p className="dn-plan__sum">
        {plural(items.length, "treatment")} · Plan total <strong className="num">{money(total)}</strong>
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        {plan && (
          <Button variant="quiet" className="dialog__delete" icon="trash" onClick={() => setConfirm(true)}>
            Delete plan
          </Button>
        )}
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          {plan ? "Save plan" : "Add plan"}
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Delete this treatment plan?"
        body={<p>It disappears from the patient's record. Bills already made from it stay.</p>}
        confirmLabel="Delete plan"
        danger
        busy={remove.isPending}
        onConfirm={async () => {
          try {
            await remove.mutateAsync(plan!.id);
            toast("Plan deleted");
            setConfirm(false);
            onClose();
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't delete the plan.", "error");
            setConfirm(false);
          }
        }}
      />
    </form>
  );
}
