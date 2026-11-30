// Repairs as job cards: the item, the work, weights in and out, the price
// quoted, when it's promised and where it is. A repair moves on from the
// card: to a craftsman, ready (weighed out; the customer is told on
// WhatsApp) and handed back (billed at the quote as job work).

import { useEffect, useId, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { REPAIR_STATUSES } from "../../../shared/products/jewellery/entities.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { ConfirmDialog, Dialog } from "../../components/Dialog.tsx";
import { Field, Select } from "../../components/fields.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, ButtonLink, Empty, ErrorNote, Loading, PageHead, SearchBox, Segmented, Status, Toolbar } from "../../components/ui.tsx";
import { Code, dayLabel, g3, gs, GramsInput, pLabel, whenWords, type Craftsman, type Repair, type RepairView } from "./common.tsx";
import type { CraftsmanPick } from "./jobs.tsx";
import "./jewellery.css";

type RepairItem = Rec<Repair> & { view: RepairView; late: boolean };

/** Craftsmen to give work to: the workshop's list, or the craftsmen's (for roles with one of them). */
export function useCraftsmanPicks(enabled = true): CraftsmanPick[] {
  const can = useCan();
  const w = useApi<{ craftsmen: CraftsmanPick[] }>(enabled && can("workshop") ? "/jewellery/workshop" : null);
  const c = useApi<{ items: Rec<Craftsman>[] }>(enabled && !can("workshop") && can("craftsmen") ? "/jewellery/craftsmen" : null);
  return useMemo(() => w.data?.craftsmen ?? (c.data?.items ?? []).filter((x) => x.data.active).map((x) => ({ id: x.id, name: x.data.name, wastage: x.data.wastage })), [w.data, c.data]);
}

const VIEWS = [
  { value: "open", label: "In the workshop", statuses: ["received", "with_craftsman"] },
  { value: "ready", label: "Ready to collect", statuses: ["ready"] },
  { value: "delivered", label: "Handed back", statuses: ["delivered"] },
  { value: "all", label: "All", statuses: [] as string[] },
];

export function Repairs() {
  const boot = useBoot();
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const openId = params.get("open");
  const q = useApi<{ items: RepairItem[] }>("/jewellery/repairs");
  const craftsmen = useCraftsmanPicks();
  const [view, setView] = useState("open");
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const items = q.data?.items ?? [];
  // Opened from a link (Today, search): show the view it's in, and scroll to it.
  useEffect(() => {
    if (!openId || !q.data) return;
    const hit = items.find((r) => r.id === openId);
    if (hit) setView(VIEWS.find((v) => v.statuses.includes(hit.data.status))?.value ?? "all");
    const t = setTimeout(() => {
      document.getElementById(`repair-${openId}`)?.scrollIntoView({ block: "center" });
    }, 80);
    return () => clearTimeout(t);
  }, [openId, q.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const words = text.trim().toLowerCase();
  const shown = items.filter((r) => {
    const v = VIEWS.find((x) => x.value === view)!;
    if (v.statuses.length && !v.statuses.includes(r.data.status)) return false;
    return !words || [r.data.number, r.data.item, r.data.customer_name, r.view.work_label].join(" ").toLowerCase().includes(words);
  });
  const head = (
    <PageHead
      title="Repairs"
      sub="Job cards from the counter to collection: the work, weights in and out, the price quoted and the day it's promised. The customer gets a WhatsApp message when it's ready."
      actions={
        can("repairs", "edit") && (
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            New repair
          </Button>
        )
      }
    />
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
  const count = (statuses: string[]) => (statuses.length ? items.filter((r) => statuses.includes(r.data.status)).length : items.length);
  return (
    <>
      {head}
      <Toolbar>
        <Segmented label="Show repairs" value={view} onChange={setView} options={VIEWS.map((v) => ({ value: v.value, label: v.label, count: count(v.statuses) }))} />
        <SearchBox value={text} onChange={setText} placeholder="Find a job card, item or customer" label="Find a repair" />
      </Toolbar>
      {shown.length ? (
        <ul className="jw-cards" aria-label="Repairs" data-count={shown.length}>
          {shown.map((r) => (
            <li key={r.id} id={`repair-${r.id}`} data-open={r.id === openId || undefined}>
              <RepairCard r={r} today={boot.today} craftsmen={craftsmen} onEdit={can("repairs", "edit") ? () => setEditing(r.id) : undefined} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="refresh" title={words ? "No repairs match" : view === "open" ? "Nothing in the workshop" : view === "ready" ? "Nothing waiting to be collected" : "No repairs here yet"}>
          <p>{words ? "Try another search, or show all repairs." : "Take in a repair with New repair: weigh it, note the work and the price, and give it a ready date."}</p>
        </Empty>
      )}
      <RecordDialog entity="repair" open={adding} onClose={() => setAdding(false)} exclude={["status", "weight_out", "assigned"]} title="New repair" intro="Weigh the piece in front of the customer and note what's to be done. The ready date is filled in from the studio's usual time if you leave it." saveLabel="Open the job card" />
      <RecordDialog
        entity="repair"
        id={editing}
        open={!!editing}
        onClose={() => {
          setEditing(null);
          if (openId) setParams({}, { replace: true });
        }}
        exclude={["status"]}
        title="Change the job card"
      />
    </>
  );
}

function RepairCard({ r, today, craftsmen, onEdit }: { r: RepairItem; today: string; craftsmen: CraftsmanPick[]; onEdit?: () => void }) {
  const d = r.data;
  const done = ["ready", "delivered", "cancelled"].includes(d.status);
  const who = craftsmen.find((c) => c.id === d.craftsman_id)?.name;
  const can = useCan();
  return (
    <article className="jw-jobcard" data-late={r.late || undefined}>
      <header className="jw-jobcard__head">
        <Code value={d.number} what="job card" />
        <Status options={REPAIR_STATUSES} value={d.status} />
      </header>
      <h2 className="jw-jobcard__title">{d.item}</h2>
      <p className="jw-jobcard__who">
        {can("customers") && d.customer_id ? <Link to={`/customers/${d.customer_id}`}>{d.customer_name}</Link> : d.customer_name}
        {d.purity ? ` · ${pLabel(d.purity)}` : ""}
      </p>
      {r.view.work_label && <p className="jw-jobcard__work">{r.view.work_label}</p>}
      {d.details && <p className="jw-jobcard__details jw-clamp">{d.details}</p>}
      <dl className="jw-facts">
        {(d.size_from || d.size_to) && (
          <div>
            <dt>Size</dt>
            <dd>{[d.size_from, d.size_to].filter(Boolean).join(" to ")}</dd>
          </div>
        )}
        <div>
          <dt>Weight in</dt>
          <dd className="num">{d.weight_in ? g3(d.weight_in) : "Not weighed"}</dd>
        </div>
        <div>
          <dt>Weight out</dt>
          <dd className="num">{d.weight_out ? g3(d.weight_out) : "–"}</dd>
        </div>
        {r.view.quote !== undefined && (
          <div>
            <dt>Quote</dt>
            <dd>
              {r.view.quote ? (
                <>
                  <span className="num">{r.view.quote.label}</span> <span className="muted small">{d.quote_ok ? "agreed" : "not agreed yet"}</span>
                </>
              ) : (
                <span className="muted">No charge set</span>
              )}
            </dd>
          </div>
        )}
        {d.status === "delivered" ? (
          <div>
            <dt>Handed back</dt>
            <dd>{d.delivered_on ? dayLabel(d.delivered_on, today) : "–"}</dd>
          </div>
        ) : (
          <div>
            <dt>{done ? "Was due" : "Ready by"}</dt>
            <dd>
              <span className="jw-due" data-late={(r.late && !done) || undefined}>
                {done ? r.view.ready_by_label || "–" : whenWords(d.ready_by, today)}
              </span>
            </dd>
          </div>
        )}
        {who && (
          <div>
            <dt>Craftsman</dt>
            <dd>{who}</dd>
          </div>
        )}
      </dl>
      <footer className="jw-jobcard__foot">
        <RepairActions r={r} craftsmen={craftsmen} />
        {onEdit && (
          <Button size="small" variant="quiet" icon="edit" className="jw-jobcard__change" onClick={onEdit}>
            Change
          </Button>
        )}
      </footer>
    </article>
  );
}

/** What can happen to a repair next, by its status and the signed-in role. */
export function RepairActions({ r, craftsmen }: { r: { id: string; data: Pick<Repair, "number" | "item" | "status" | "invoice_id" | "craftsman_id" | "customer_name" | "weight_in" | "ready_told"> }; craftsmen: CraftsmanPick[] }) {
  const can = useCan();
  const toast = useToast();
  const id = useId();
  const [dialog, setDialog] = useState<"craftsman" | "ready" | "deliver" | null>(null);
  const [craftsman, setCraftsman] = useState(r.data.craftsman_id ?? "");
  const [weight, setWeight] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const move = useAction((b: Record<string, unknown>) => post<Rec<Repair>>(`/jewellery/repairs/${r.id}/status`, b));
  const tell = useAction(() => post<{ sent: number }>(`/jewellery/repairs/${r.id}/ready-message`));
  const edit = can("repairs", "edit") || can("workshop", "edit");
  const s = r.data.status;
  const go = async (b: Record<string, unknown>, ok: string) => {
    setError(null);
    try {
      await move.mutateAsync(b);
      toast(ok);
      setDialog(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't move it on.");
    }
  };
  if (!edit) return r.data.invoice_id && can("billing") ? <ButtonLink to={`/billing/${r.data.invoice_id}`} size="small" icon="receipt">Open the bill</ButtonLink> : null;
  return (
    <div className="jw-actions">
      {s === "received" && (
        <Button size="small" icon="arrowRight" onClick={() => setDialog("craftsman")}>
          Give to a craftsman
        </Button>
      )}
      {(s === "received" || s === "with_craftsman") && (
        <Button size="small" variant="primary" icon="check" onClick={() => (setWeight(null), setDialog("ready"))}>
          Mark it ready
        </Button>
      )}
      {s === "ready" && can("repairs", "edit") && (
        <>
          <Button size="small" variant="primary" icon="check" onClick={() => setDialog("deliver")}>
            Hand back and bill
          </Button>
          <Button
            size="small"
            icon="send"
            busy={tell.isPending}
            onClick={() =>
              void tell.mutateAsync(undefined).then(
                (x) => toast(x.sent ? `Told ${r.data.customer_name} on WhatsApp` : `${r.data.customer_name} has no mobile number on file`),
                (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't send it.", "error"),
              )
            }
          >
            {r.data.ready_told ? "Tell them again" : "Tell them it's ready"}
          </Button>
        </>
      )}
      {s === "ready" && !can("repairs", "edit") && <span className="muted small">Ready, waiting for the customer.</span>}
      {s === "delivered" && r.data.invoice_id && can("billing") && (
        <ButtonLink to={`/billing/${r.data.invoice_id}`} size="small" icon="receipt">
          Open the bill
        </ButtonLink>
      )}
      <Dialog open={dialog === "craftsman"} onClose={() => setDialog(null)} title={`Give ${r.data.number} to a craftsman`} description={r.data.item} size="small">
        <form className="dialog__body" onSubmit={(e) => (e.preventDefault(), void go({ status: "with_craftsman", craftsman_id: craftsman || undefined }, `${r.data.number} is with ${craftsmen.find((c) => c.id === craftsman)?.name ?? "a craftsman"}`))}>
          {craftsmen.length > 0 ? (
            <Field label="Craftsman" id={`${id}-c`} hint="Optional: who has it, so the team knows where to ask.">
              <Select id={`${id}-c`} value={craftsman} options={craftsmen.map((c) => ({ value: c.id, label: c.name }))} onChange={setCraftsman} placeholder="Our own workshop" describedBy={`${id}-c-hint`} />
            </Field>
          ) : (
            <p>It's marked as with a craftsman.</p>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit" variant="primary" busy={move.isPending}>
              Give it to them
            </Button>
          </div>
        </form>
      </Dialog>
      <Dialog open={dialog === "ready"} onClose={() => setDialog(null)} title={`Mark ${r.data.number} ready`} description={`Weigh it before it goes back. ${r.data.customer_name} gets a WhatsApp message that it's ready to collect.`} size="small">
        <form
          className="dialog__body"
          onSubmit={(e) => {
            e.preventDefault();
            if (!weight) return setError("Weigh it and enter the weight out.");
            void go({ status: "ready", weight_out: weight }, `${r.data.number} is ready, and ${r.data.customer_name} has been told`);
          }}
        >
          <Field label="Weight out" id={`${id}-w`} required hint={r.data.weight_in ? `It came in at ${g3(r.data.weight_in)}.` : "It wasn't weighed in."}>
            <GramsInput id={`${id}-w`} value={weight} onChange={setWeight} describedBy={`${id}-w-hint`} />
          </Field>
          {weight && r.data.weight_in ? <p className="muted small">{weight === r.data.weight_in ? "The same as it came in." : `${gs(Math.abs(weight - r.data.weight_in))} ${weight > r.data.weight_in ? "more" : "less"} than it came in.`}</p> : null}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog__actions">
            <Button onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit" variant="primary" busy={move.isPending}>
              Mark it ready
            </Button>
          </div>
        </form>
      </Dialog>
      <ConfirmDialog
        open={dialog === "deliver"}
        onClose={() => setDialog(null)}
        title={`Hand back ${r.data.number}?`}
        body={
          <>
            <p>It's marked as collected today. If a price was quoted, a bill for it is made and issued as job work, ready to take payment.</p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </>
        }
        confirmLabel="Hand it back"
        busy={move.isPending}
        onConfirm={() => void go({ status: "delivered" }, `${r.data.number} handed back`)}
      />
    </div>
  );
}
