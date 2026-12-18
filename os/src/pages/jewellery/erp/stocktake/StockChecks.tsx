// Stock check: what it's for, the check counting now (prominent, with
// "Carry on counting"), starting a new one (a store when there are stores,
// all stock or one category), printing tags, and past checks with their
// results.
import { useId, useState } from "react";
import { useNavigate } from "react-router";
import { num, plural } from "../../../../../shared/format.ts";
import { STOCKCHECK_STATUSES } from "../../../../../shared/products/jewellery/erp.ts";
import { post } from "../../../../lib/api.ts";
import { useAction, useApi } from "../../../../lib/data.ts";
import { Dialog } from "../../../../components/Dialog.tsx";
import { Field, Select } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Badge, Button, ButtonLink, Empty, ErrorNote, Loading, Note, PageHead, Progress, Status, Table, type Column } from "../../../../components/ui.tsx";
import type { CheckDetail, CheckRow, ChecksList } from "./types.ts";
import "../../jewellery.css";
import "./stocktake.css";

const where = (r: CheckRow) => [r.store?.name, r.scope_label].filter(Boolean).join(" · ");

function resultWords(r: CheckRow): string {
  if (r.status === "cancelled") return "Cancelled";
  if (r.status === "open") return `${num(r.counts.seen)} of ${num(r.counts.expected)} counted`;
  if (!r.counts.missing) return `All ${num(r.counts.expected)} found`;
  return `${plural(r.counts.missing, "piece")} missing`;
}

const columns: Column<CheckRow>[] = [
  { key: "number", label: "Check", render: (r) => <span className="nowrap">{r.number}</span> },
  { key: "date", label: "Counted", render: (r) => r.date_label },
  { key: "what", label: "What", render: (r) => where(r) },
  { key: "found", label: "Found", align: "end", render: (r) => (r.status === "cancelled" ? "–" : `${num(r.counts.seen)} of ${num(r.counts.expected)}`) },
  { key: "extra", label: "Not expected", align: "end", wide: true, render: (r) => (r.status === "cancelled" ? "–" : num(r.counts.extra)) },
  {
    key: "result",
    label: "Result",
    render: (r) =>
      r.status === "closed" ? (
        <Badge tone={r.counts.missing ? "warn" : "good"} dot>
          {resultWords(r)}
        </Badge>
      ) : (
        <Status options={STOCKCHECK_STATUSES} value={r.status} />
      ),
  },
];

export function StockChecks() {
  const q = useApi<ChecksList>("/jewellery/stocktake");
  const [starting, setStarting] = useState(false);
  const d = q.data;
  return (
    <>
      <PageHead
        title="Stock check"
        sub="Count the stock by scanning each piece's tag. You see what's missing and what turned up that shouldn't be there, and the missing pieces go to Needs a person."
        actions={
          <>
            <ButtonLink to="/stock-check/tags" icon="print">
              Print tags
            </ButtonLink>
            {d?.can_start && (
              <Button variant="primary" icon="qr" onClick={() => setStarting(true)}>
                Start a stock check
              </Button>
            )}
          </>
        }
      />
      {q.isLoading ? (
        <Loading />
      ) : q.error || !d ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <div className="jw-stack">
          {d.open.map((r) => (
            <OpenCard key={r.id} r={r} canCount={d.can_start} />
          ))}
          {!d.open.length && (
            <Note tone="info" icon="qr">
              No check is counting now. {d.can_start ? "Start one with the button above when the shop is quiet, or after closing." : "Sales or the owner start them."}
            </Note>
          )}
          <section className="card jw-tablecard" aria-labelledby="st-past">
            <header className="card__head">
              <div>
                <h2 className="card__title" id="st-past">
                  Past checks
                </h2>
                <p className="card__sub">Open one to see what was missing, where it was last recorded, and what wasn't expected.</p>
              </div>
            </header>
            <Table
              rows={d.past}
              columns={columns}
              to={(r) => `/stock-check/${r.id}`}
              caption="Past stock checks"
              empty={
                <Empty icon="qr" title="No finished checks yet">
                  <p>When a check is finished, its result shows here.</p>
                </Empty>
              }
            />
          </section>
        </div>
      )}
      {d?.can_start && <StartDialog open={starting} onClose={() => setStarting(false)} d={d} />}
    </>
  );
}

function OpenCard({ r, canCount }: { r: CheckRow; canCount: boolean }) {
  const pct = r.counts.expected ? Math.round((r.counts.seen / r.counts.expected) * 100) : 0;
  return (
    <section className="card st-open" data-pad aria-labelledby={`st-open-${r.id}`}>
      <div className="st-open__head">
        <div>
          <h2 className="card__title" id={`st-open-${r.id}`}>
            Counting now: {r.store ? r.store.name : r.number}
          </h2>
          <p className="card__sub">
            {r.number} · {r.scope_label} · started {r.date_label}
            {r.started_by ? ` by ${r.started_by}` : ""}
          </p>
        </div>
        <ButtonLink to={`/stock-check/${r.id}`} variant="primary" icon="qr">
          {canCount ? "Carry on counting" : "See the count"}
        </ButtonLink>
      </div>
      <Progress value={r.counts.seen} max={r.counts.expected} label={`${r.number} counted`} />
      <p className="st-open__nums">
        <strong className="num">{pct}%</strong>
        <span>
          {num(r.counts.seen)} of {plural(r.counts.expected, "piece")} counted · {num(r.counts.missing)} still to find
          {r.counts.extra ? ` · ${num(r.counts.extra)} not expected` : ""}
        </span>
      </p>
    </section>
  );
}

function StartDialog({ open, onClose, d }: { open: boolean; onClose: () => void; d: ChecksList }) {
  return (
    <Dialog open={open} onClose={onClose} title="Start a stock check" description="The check lists every piece that should be here now. Then scan each tag; anything left over is what's missing.">
      {open && <StartForm d={d} onClose={onClose} />}
    </Dialog>
  );
}

function StartForm({ d, onClose }: { d: ChecksList; onClose: () => void }) {
  const id = useId();
  const nav = useNavigate();
  const toast = useToast();
  const free = (d.stores ?? []).filter((s) => !s.counting);
  const [store, setStore] = useState(() => free.find((s) => s.id === d.main_id)?.id ?? free[0]?.id ?? "");
  const [scope, setScope] = useState("all");
  const [out, setOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = useAction(() => post<CheckDetail>("/jewellery/stocktake/checks", { branch_id: store || undefined, scope, include_out: out }));
  const busyStore = d.stores?.find((s) => s.id === store && s.counting);
  const blocked = d.stores ? !free.length : d.counting_without_store;
  return (
    <div className="dialog__body">
      {d.stores && (
        <Field label="Store" id={`${id}-store`} required hint={free.length < d.stores.length ? "A store that's already counting finishes that check first." : "Count one store at a time."}>
          <Select id={`${id}-store`} value={store} options={d.stores.map((s) => ({ value: s.id, label: s.counting ? `${s.name} (counting now)` : s.name }))} onChange={setStore} required describedBy={`${id}-store-hint`} />
        </Field>
      )}
      <Field label="What to count" id={`${id}-scope`} hint="All stock, or one category to count a showcase at a time.">
        <Select id={`${id}-scope`} value={scope} options={[{ value: "all", label: "All stock" }, ...d.categories]} onChange={(v) => setScope(v || "all")} describedBy={`${id}-scope-hint`} />
      </Field>
      <label className="st-check">
        <input type="checkbox" checked={out} onChange={(e) => setOut(e.target.checked)} />
        <span>
          Include pieces with a craftsman or out on approval
          <span className="muted small"> Leave this off unless they're back in the shop for the count.</span>
        </span>
      </label>
      {(busyStore || blocked) && (
        <Note tone="warn">
          {busyStore ? `${busyStore.name} is already counting. Carry on with that check, or finish it first.` : "A check is already counting. Carry on with it, or finish it first."}
        </Note>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          icon="qr"
          busy={start.isPending}
          disabled={!!busyStore || blocked || (!!d.stores && !store)}
          onClick={async () => {
            setError(null);
            try {
              const r = await start.mutateAsync(undefined);
              toast(r.message ?? "Started");
              nav(`/stock-check/${r.check.id}`);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Couldn't start it.");
            }
          }}
        >
          Start counting
        </Button>
      </div>
    </div>
  );
}
