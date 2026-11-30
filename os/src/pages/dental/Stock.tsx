// Stock: consumables and materials, with what's running low. Note what's
// used and what arrives, and the counts stay right.

import { useId, useState } from "react";
import type { Rec } from "../../../shared/schema.ts";
import { formatDate } from "../../../shared/dates.ts";
import { num } from "../../../shared/format.ts";
import { ApiError, post } from "../../lib/api.ts";
import { useAction, useList } from "../../lib/data.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Loading, PageHead, SearchBox, Segmented, Table, Toolbar, type Column } from "../../components/ui.tsx";
import { labelOf, unitText, type StockItem, type StockMove } from "./kit.tsx";
import "../clinic/clinic.css";
import "./dental.css";

const isLow = (s: StockItem) => (s.qty ?? 0) <= (s.reorder_at ?? 0);
const qtyText = (n: number, unit: string) => unitText(n, unit);

export function Stock() {
  const boot = useBoot();
  const can = useCan();
  const q = useList<StockItem>("stock_item", { limit: 500, sort: "title" });
  const moves = useList<StockMove>("stock_move", { limit: 10, sort: "-day" });
  const [show, setShow] = useState<"all" | "low">("all");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [moving, setMoving] = useState<{ item: Rec<StockItem>; kind: "used" | "purchase" } | null>(null);
  const edit = can("stock", "edit");

  const head = (
    <PageHead
      title="Stock"
      sub="Consumables and materials, with what's running low. Note what's used and what arrives, and the counts stay right."
      actions={
        edit && (
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Add item
          </Button>
        )
      }
    />
  );
  const dialogs = (
    <>
      <RecordDialog entity="stock_item" open={adding} onClose={() => setAdding(false)} title="Add stock item" saveLabel="Add item" />
      <RecordDialog entity="stock_item" id={editing} open={!!editing} onClose={() => setEditing(null)} title="Stock item" />
      <Dialog open={!!moving} onClose={() => setMoving(null)} title={moving?.kind === "used" ? "Note what was used" : "Note what arrived"} size="small">
        {moving && <MoveForm item={moving.item} kind={moving.kind} onClose={() => setMoving(null)} />}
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
  const low = all.filter((r) => isLow(r.data));
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = (show === "low" ? low : all).filter((r) => words.every((w) => `${r.data.name} ${r.data.supplier} ${labelOf("stock_item", "category", r.data.category)}`.toLowerCase().includes(w)));
  const nameOf = (id: string) => all.find((r) => r.id === id)?.data.name ?? "An item no longer listed";

  const columns: Column<Rec<StockItem>>[] = [
    { key: "name", label: "Item", render: (r) => r.data.name },
    { key: "category", label: "Category", wide: true, render: (r) => labelOf("stock_item", "category", r.data.category) || <span className="muted">None</span> },
    {
      key: "qty",
      label: "In stock",
      align: "end",
      render: (r) => (
        <span className="dn-qty" data-low={isLow(r.data) || undefined}>
          {isLow(r.data) && <Badge tone={(r.data.qty ?? 0) <= 0 ? "bad" : "warn"}>{(r.data.qty ?? 0) <= 0 ? "Out" : "Low"}</Badge>}
          <span className="num">{qtyText(r.data.qty ?? 0, r.data.unit)}</span>
        </span>
      ),
    },
    { key: "reorder", label: "Reorder at", align: "end", wide: true, render: (r) => <span className="num">{num(r.data.reorder_at ?? 0)}</span> },
    { key: "supplier", label: "Supplier", wide: true, render: (r) => r.data.supplier || <span className="muted">None</span> },
  ];
  if (edit)
    columns.push({
      key: "moves",
      label: "Note a change",
      render: (r) => (
        <div className="dn-acts dn-acts--stock">
          <Button
            size="small"
            aria-label={`Used: ${r.data.name}`}
            disabled={(r.data.qty ?? 0) <= 0}
            onClick={(e) => {
              e.stopPropagation();
              setMoving({ item: r, kind: "used" });
            }}
          >
            Used
          </Button>
          <Button
            size="small"
            aria-label={`Received: ${r.data.name}`}
            onClick={(e) => {
              e.stopPropagation();
              setMoving({ item: r, kind: "purchase" });
            }}
          >
            Received
          </Button>
        </div>
      ),
    });

  return (
    <>
      {head}
      <div className="dn-list">
        <Toolbar>
          <SearchBox value={search} onChange={setSearch} placeholder="Search items or suppliers" label="Search stock" />
        <Segmented
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "All", count: all.length },
              { value: "low", label: "Low stock", count: low.length },
            ]}
          />
        </Toolbar>
      </div>
      <Table
        rows={rows}
        columns={columns}
        caption="Stock"
        onOpen={edit ? (r) => setEditing(r.id) : undefined}
        empty={
          search || show === "low" ? (
            <Empty icon={show === "low" ? "check" : "search"} title={show === "low" && !search ? "Nothing is running low" : "No items match"}>
              <p>{show === "low" && !search ? "Every item is above the level you reorder at." : "Try another search, or show all items."}</p>
            </Empty>
          ) : (
            <Empty icon="box" title="No stock items yet" action={edit ? <Button icon="plus" onClick={() => setAdding(true)}>Add item</Button> : undefined}>
              <p>Add the materials you keep, with the level you reorder at. Items at or below it show up as low stock on Today.</p>
            </Empty>
          )
        }
      />
      <Card title="Recent changes" sub="The latest uses and deliveries, newest first.">
        {moves.isLoading ? (
          <Loading />
        ) : !moves.data?.items.length ? (
          <p className="muted">Nothing noted yet. Use Used and Received on an item as stock goes out and comes in.</p>
        ) : (
          <ul className="list">
            {moves.data.items.map((m) => {
              const item = all.find((r) => r.id === m.data.item_id);
              return (
                <li key={m.id}>
                  <span className="dn-move" data-dir={m.data.qty < 0 ? "out" : "in"}>
                    {m.data.qty < 0 ? "−" : "+"}
                    {num(Math.abs(m.data.qty))}
                  </span>
                  <div className="list__main">
                    <span className="list__title">{nameOf(m.data.item_id)}</span>
                    <span className="list__sub">
                      {labelOf("stock_move", "reason", m.data.reason)}
                      {item?.data.unit ? `, ${item.data.unit}` : ""}
                      {m.data.note ? ` · ${m.data.note}` : ""}
                    </span>
                  </div>
                  <span className="list__end muted">{formatDate(m.data.date, { noYear: m.data.date.slice(0, 4) === boot.today.slice(0, 4) })}</span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {dialogs}
    </>
  );
}

function MoveForm({ item, kind, onClose }: { item: Rec<StockItem>; kind: "used" | "purchase"; onClose: () => void }) {
  const boot = useBoot();
  const toast = useToast();
  const base = useId();
  const [qty, setQty] = useState("1");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useAction((b: Record<string, unknown>) => post<Rec<StockMove>>("/r/stock_move", b));
  const n = Number(qty);
  const valid = Number.isInteger(n) && n > 0;
  const have = item.data.qty ?? 0;
  const after = kind === "used" ? have - (valid ? n : 0) : have + (valid ? n : 0);
  const unit = item.data.unit || "pcs";

  const submit = async () => {
    setError(null);
    if (!valid) return setError("Enter a whole number above zero.");
    if (kind === "used" && n > have) return setError(`Only ${qtyText(have, unit)} in stock.`);
    try {
      await save.mutateAsync({ item_id: item.id, qty: kind === "used" ? -n : n, reason: kind === "used" ? "used" : "purchase", date: boot.today, note: note.trim() });
      toast(kind === "used" ? `${qtyText(n, unit)} of ${item.data.name} taken out of stock` : `${qtyText(n, unit)} of ${item.data.name} added to stock`);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : "Couldn't save it.");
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
      <p className="dn-strong">{item.data.name}</p>
      <div className="form-grid">
        <div className="field">
          <label className="field__label" htmlFor={`${base}-qty`}>
            {kind === "used" ? "How many were used" : "How many arrived"}
          </label>
          <span className="suffix-input">
            <input id={`${base}-qty`} inputMode="numeric" value={qty} autoFocus onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ""))} aria-describedby={`${base}-after`} />
            <span aria-hidden="true">{unit}</span>
          </span>
          <p className="field__hint" id={`${base}-after`}>
            {qtyText(have, unit)} in stock now, {qtyText(Math.max(0, after), unit)} after this.
          </p>
        </div>
        <div className="field">
          <label className="field__label" htmlFor={`${base}-note`}>
            Note
          </label>
          <input id={`${base}-note`} value={note} maxLength={200} placeholder={kind === "used" ? "Optional" : "Invoice or batch, optional"} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="dialog__actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="primary" busy={save.isPending}>
          {kind === "used" ? "Take out of stock" : "Add to stock"}
        </Button>
      </div>
    </form>
  );
}
