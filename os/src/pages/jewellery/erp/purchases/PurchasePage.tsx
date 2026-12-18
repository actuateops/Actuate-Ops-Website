// One purchase. While it's a draft (and for a new one) it's the form: the
// supplier, their bill number and date, what was bought, the store it
// arrives at, and the bill's items, with a live total the server works out.
// "Receive and add to stock" tags finished pieces into the catalogue. Once
// received: the items with the tags they were given, payments, metal given
// against the bill, and what's still owed.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import type { Rec } from "../../../../../shared/schema.ts";
import { money, plural } from "../../../../../shared/format.ts";
import { CATEGORIES } from "../../../../../shared/products/jewellery/entities.ts";
import { PURCHASE_KINDS } from "../../../../../shared/products/jewellery/erp.ts";
import { useBoot, useCan } from "../../../../app/boot.tsx";
import { patch, post } from "../../../../lib/api.ts";
import { useAction, useApi, useList } from "../../../../lib/data.ts";
import { RecordDialog } from "../../../../components/RecordDialog.tsx";
import { Field, MoneyInput, Select } from "../../../../components/fields.tsx";
import { useToast } from "../../../../components/Toast.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Explained, KeyValues, Loading, More, Note, PageHead, Segmented, Table, type Column } from "../../../../components/ui.tsx";
import { g3, GramsInput, useSoldPurities } from "../../common.tsx";
import { CancelDialog, MetalDialog, PayDialog, type PayTarget } from "./dialogs.tsx";
import { metalWords } from "./Purchases.tsx";
import type { PageLine, PurchaseKind, PurchasePageData, Quote, SupplierList } from "./types.ts";
import "../../jewellery.css";
import "./purchases.css";

/** "Mehta Gold Ornaments'", "Rathore Gems'", "Sri Venkateswara Bullion's". */
const theirs = (name: string) => (/s$/i.test(name.trim()) ? `${name}'` : `${name}'s`);
const OTHER_RATES = [0, 5, 12, 18, 28];
const KIND_OF_SUPPLIER: Record<string, PurchaseKind> = { bullion: "bullion", manufacturer: "finished", stones: "stones", refiner: "bullion", other: "other" };

interface FormLine {
  id: string;
  desc: string;
  category: string;
  purity: string;
  gross: number | null;
  net: number | null;
  rate: number | null;
  making: number | null;
  stones: number | null;
  amount: number | null;
}
interface Form {
  supplier_id: string;
  bill_no: string;
  date: string;
  kind: PurchaseKind;
  branch_id: string;
  gst_rate: number;
  notes: string;
  lines: FormLine[];
}
let seq = 0;
const lineId = () => `n${Date.now().toString(36)}${(++seq).toString(36)}`;
const blankLine = (kind: PurchaseKind): FormLine => ({ id: lineId(), desc: "", category: "", purity: kind === "bullion" ? "k24" : kind === "finished" ? "k22" : "", gross: null, net: null, rate: null, making: null, stones: null, amount: null });

export function PurchasePage() {
  const { id = "" } = useParams();
  if (!id || id === "new") return <PurchaseForm />;
  return <PurchaseById id={id} />;
}

function PurchaseById({ id }: { id: string }) {
  const q = useApi<PurchasePageData>(`/jewellery/purchases/${id}`);
  const back = { to: "/purchases", label: "Purchases" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Purchase" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Purchase" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return q.data.purchase.data.status === "draft" ? <PurchaseForm existing={q.data} /> : <Received d={q.data} />;
}

// ---------- The form ----------

function useStores() {
  const can = useCan();
  const on = can("branches");
  const q = useList<{ name: string; main: boolean; status: string }>("branch", { sort: "title", limit: 50 }, on);
  const items = on ? (q.data?.items ?? []).filter((b) => b.data.status !== "closed") : [];
  return { on: items.length > 0, items };
}

function PurchaseForm({ existing }: { existing?: PurchasePageData }) {
  const boot = useBoot();
  const nav = useNavigate();
  const toast = useToast();
  const can = useCan();
  const id = useId();
  const [params] = useSearchParams();
  const edit = can("purchases", "edit");
  const purities = useSoldPurities();
  const sups = useApi<SupplierList>("/jewellery/purchases/suppliers");
  const stores = useStores();
  const [adding, setAdding] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(() => {
    const p = existing?.purchase.data;
    if (p) return { supplier_id: p.supplier_id, bill_no: p.bill_no, date: p.date, kind: p.kind, branch_id: p.branch_id, gst_rate: existing.gst.rate, notes: p.notes, lines: p.lines.map((l) => ({ ...l, amount: (l.net && l.rate ? Math.round((l.net * l.rate) / 1000) : 0) + (l.making ?? 0) + (l.stones ?? 0) > 0 ? null : l.amount })) };
    return { supplier_id: params.get("supplier") ?? "", bill_no: "", date: boot.today, kind: "finished", branch_id: "", gst_rate: 18, notes: "", lines: [blankLine("finished")] };
  });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setLine = (lid: string, patchLine: Partial<FormLine>) => setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.id === lid ? { ...l, ...patchLine } : l)) }));
  // The main store, once the stores have loaded, for a new purchase.
  useEffect(() => {
    if (!existing && stores.on && !form.branch_id) set("branch_id", (stores.items.find((s) => s.data.main) ?? stores.items[0])!.id);
  }, [stores.on]); // eslint-disable-line react-hooks/exhaustive-deps
  const supplier = sups.data?.items.find((s) => s.id === form.supplier_id) ?? null;
  // A new purchase takes what the supplier usually sells, until an item is typed in.
  const pickSupplier = (sid: string, kind?: string) => {
    setForm((f) => {
      const untouched = !existing && f.lines.every((l) => !l.desc && !l.gross && !l.net && !l.amount);
      const k = untouched && kind ? (KIND_OF_SUPPLIER[kind] ?? f.kind) : f.kind;
      return { ...f, supplier_id: sid, kind: k, lines: untouched && k !== f.kind ? [blankLine(k)] : f.lines };
    });
  };

  // The live total: the server works out each line and the bill, a moment after typing stops.
  const body = useMemo(() => ({ kind: form.kind, gst_rate: form.kind === "other" ? form.gst_rate : undefined, lines: form.lines.map((l) => ({ ...l, amount: l.amount ?? undefined })) }), [form.kind, form.gst_rate, form.lines]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [checking, setChecking] = useState(false);
  const turn = useRef(0);
  useEffect(() => {
    const mine = ++turn.current;
    setChecking(true);
    const t = setTimeout(() => {
      post<Quote>("/jewellery/purchases/quote", body)
        .then((r) => mine === turn.current && setQuote(r))
        .catch(() => mine === turn.current && setQuote(null))
        .finally(() => mine === turn.current && setChecking(false));
    }, 350);
    return () => clearTimeout(t);
  }, [body]);

  const payload = () => ({ supplier_id: form.supplier_id, bill_no: form.bill_no, date: form.date, kind: form.kind, branch_id: stores.on ? form.branch_id : "", gst_rate: form.kind === "other" ? form.gst_rate : undefined, notes: form.notes, lines: body.lines });
  const save = useAction(async () => (existing ? patch<Rec<{ number: string }>>(`/jewellery/purchases/${existing.purchase.id}`, payload()) : post<Rec<{ number: string }>>("/jewellery/purchases", payload())));
  const receive = useAction(async (pid: string) => post<{ pieces: { tag: string }[] }>(`/jewellery/purchases/${pid}/receive`));
  const check = () => {
    if (!form.supplier_id) return "Choose the supplier.";
    if (!form.lines.length) return "Add at least one item from the bill.";
    return null;
  };
  const busy = save.isPending || receive.isPending;
  const receiveLabel = form.kind === "finished" || form.kind === "bullion" ? "Receive and add to stock" : "Mark as received";
  const receiveWhy =
    form.kind === "finished" ? "Each item becomes a piece in the catalogue with the next tag number and its cost price. The bill's items can't change after this."
    : form.kind === "bullion" ? "The metal is added to the metal in hand. The bill's items can't change after this."
    : "The bill is counted in what's owed to the supplier. Its items can't change after this.";
  const amountOf = (lid: string) => quote?.lines.find((x) => x.id === lid)?.amount ?? null;

  const title = existing ? `${existing.purchase.data.number}, draft` : "Enter a purchase";
  return (
    <>
      <PageHead
        back={{ to: "/purchases", label: "Purchases" }}
        title={title}
        sub={existing ? `From ${existing.purchase.data.supplier_name}. Check it against their bill, then receive it.` : "Type in the supplier's bill as it is. Save it as a draft to finish later, or receive it now to add the stock."}
      />
      <div className="grid-3 pu-make">
        <div className="jw-stack">
          <Card title="The bill">
            <div className="form-grid">
              <Field label="Supplier" id={`${id}-s`} required>
                <div className="pu-picker">
                  <Select id={`${id}-s`} value={form.supplier_id} options={(sups.data?.items ?? []).map((s) => ({ value: s.id, label: s.name }))} onChange={(v) => pickSupplier(v, sups.data?.items.find((s) => s.id === v)?.kind)} placeholder={sups.isLoading ? "Loading suppliers" : "Choose the supplier"} />
                  {edit && (
                    <Button icon="plus" onClick={() => setAdding(true)}>
                      Add a supplier
                    </Button>
                  )}
                </div>
              </Field>
              <Field label="Their bill number" id={`${id}-b`} hint="As printed on their bill. The same number from the same supplier can't be entered twice.">
                <input id={`${id}-b`} value={form.bill_no} maxLength={40} placeholder="MGO/1452" aria-describedby={`${id}-b-hint`} onChange={(e) => set("bill_no", e.target.value)} />
              </Field>
              <Field label="Bill date" id={`${id}-d`} required hint={supplier ? `Due ${supplier.terms_days} days later, on ${theirs(supplier.name)} terms.` : undefined}>
                <input id={`${id}-d`} type="date" max={boot.today} value={form.date} required aria-describedby={`${id}-d-hint`} onChange={(e) => set("date", e.target.value)} />
              </Field>
              {stores.on && (
                <Field label="Received at" id={`${id}-st`} hint="The store the stock arrives at.">
                  <Select id={`${id}-st`} value={form.branch_id} options={stores.items.map((s) => ({ value: s.id, label: s.data.name }))} onChange={(v) => set("branch_id", v)} placeholder="Choose the store" describedBy={`${id}-st-hint`} />
                </Field>
              )}
              <div className="field" data-wide>
                <span className="field__label" id={`${id}-k`}>
                  What was bought
                </span>
                <Segmented
                  label="What was bought"
                  value={form.kind}
                  options={PURCHASE_KINDS.map((k) => ({ value: k.value as PurchaseKind, label: k.label }))}
                  onChange={(k) => setForm((f) => ({ ...f, kind: k, lines: f.lines.every((l) => !l.desc && !l.gross && !l.net && !l.amount) ? [blankLine(k)] : f.lines }))}
                />
                <p className="muted small">{form.kind === "finished" ? "Each item becomes a tagged piece in the catalogue when it's received." : form.kind === "bullion" ? "Bars and grain, added to the metal in hand. Leave the rate empty for metal on metal terms." : form.kind === "stones" ? "Stones are recorded on the bill, not added to the catalogue." : "Anything else: packing, tools, refining or hallmarking charges."}</p>
              </div>
              {form.kind === "other" && (
                <Field label="GST rate" id={`${id}-g`} required hint="The rate on their bill.">
                  <Select id={`${id}-g`} value={String(form.gst_rate)} options={OTHER_RATES.map((r) => ({ value: String(r), label: `${r}%` }))} onChange={(v) => set("gst_rate", Number(v))} required describedBy={`${id}-g-hint`} />
                </Field>
              )}
            </div>
          </Card>
          {form.lines.map((l, i) => (
            <LineCard key={l.id} n={i + 1} kind={form.kind} line={l} amount={amountOf(l.id)} purities={purities} onChange={(p) => setLine(l.id, p)} onRemove={form.lines.length > 1 ? () => setForm((f) => ({ ...f, lines: f.lines.filter((x) => x.id !== l.id) })) : undefined} />
          ))}
          <div className="pu-addline">
            <Explained why="Add each item on the supplier's bill as its own line, so each finished piece gets its own tag.">
              {(db) => (
                <Button icon="plus" aria-describedby={db} onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, blankLine(f.kind)] }))}>
                  Add an item
                </Button>
              )}
            </Explained>
          </div>
        </div>
        <aside className="jw-stack jw-sticky" aria-label="The bill's total">
          <Card title="Total">
            <div className="jw-billside">
              <dl className="jw-sums">
                {form.lines.map((l, i) => (
                  <div key={l.id}>
                    <dt>
                      {i + 1}. {l.desc || "Item"}
                    </dt>
                    <dd className="num">{amountOf(l.id) ? money(amountOf(l.id)) : "–"}</dd>
                  </div>
                ))}
                <div>
                  <dt>Before GST</dt>
                  <dd className="num">{quote ? money(quote.subtotal) : "–"}</dd>
                </div>
                <div>
                  <dt>GST at {quote?.gst_rate ?? (form.kind === "other" ? form.gst_rate : 3)}%</dt>
                  <dd className="num">{quote ? money(quote.tax) : "–"}</dd>
                </div>
                <div className="jw-sums__total">
                  <dt>Total</dt>
                  <dd className="num">{quote ? money(quote.total) : "–"}</dd>
                </div>
              </dl>
              <p className="muted small pu-check" aria-live="polite">
                {checking ? "Working out the total…" : quote?.problem ? quote.problem : quote ? "Worked out by the studio's system, as it will be saved." : "The total shows once an item is filled in."}
              </p>
              {supplier && !supplier.gstin && <Note tone="warn">{supplier.name} has no GSTIN on file, so the GST on this bill can't be claimed back. Add it on their page.</Note>}
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              {edit && (
                <div className="pu-actions">
                  <Button
                    variant="primary"
                    icon="download"
                    busy={receive.isPending}
                    disabled={busy}
                    onClick={async () => {
                      setError(null);
                      const problem = check() ?? quote?.problem ?? null;
                      if (problem) return setError(problem);
                      try {
                        const saved = await save.mutateAsync(undefined);
                        const r = await receive.mutateAsync(saved.id);
                        toast(r.pieces.length ? `${saved.data.number} received: ${plural(r.pieces.length, "piece")} tagged ${r.pieces[0]!.tag}${r.pieces.length > 1 ? ` to ${r.pieces[r.pieces.length - 1]!.tag}` : ""}` : `${saved.data.number} received`);
                        if (!existing) nav(`/purchases/${saved.id}`, { replace: true });
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Couldn't receive it.");
                      }
                    }}
                  >
                    {receiveLabel}
                  </Button>
                  <Button
                    icon="check"
                    busy={save.isPending && !receive.isPending}
                    disabled={busy}
                    onClick={async () => {
                      setError(null);
                      const problem = check();
                      if (problem) return setError(problem);
                      try {
                        const saved = await save.mutateAsync(undefined);
                        toast(`${saved.data.number} saved as a draft`);
                        if (!existing) nav(`/purchases/${saved.id}`, { replace: true });
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Couldn't save it.");
                      }
                    }}
                  >
                    Save draft
                  </Button>
                  <p className="muted small">{receiveWhy} A draft changes nothing until it's received.</p>
                </div>
              )}
            </div>
          </Card>
          <More>
            <div className="jw-stack">
              <Field label="Notes" id={`${id}-n`}>
                <textarea id={`${id}-n`} rows={3} maxLength={2000} value={form.notes} placeholder="Waiting for the hallmark cards" onChange={(e) => set("notes", e.target.value)} />
              </Field>
              {existing && edit && (
                <Explained why="The draft is kept, marked as cancelled. Nothing else changes.">
                  {(db) => (
                    <Button variant="quiet" icon="close" aria-describedby={db} onClick={() => setCancelling(true)}>
                      Cancel this draft
                    </Button>
                  )}
                </Explained>
              )}
            </div>
          </More>
        </aside>
      </div>
      <RecordDialog entity="supplier" open={adding} onClose={() => setAdding(false)} title="Add a supplier" saveLabel="Add the supplier" intro="Their GSTIN is checked as you save it. Pays within sets when their bills are due." onSaved={(r) => pickSupplier(r.id, (r.data as { kind?: string }).kind)} />
      <CancelDialog purchase={cancelling && existing ? { id: existing.purchase.id, number: existing.purchase.data.number, draft: true, pieces: 0 } : null} onClose={() => setCancelling(false)} />
    </>
  );
}

function LineCard({ n, kind, line: l, amount, purities, onChange, onRemove }: { n: number; kind: PurchaseKind; line: FormLine; amount: number | null; purities: { value: string; label: string }[]; onChange: (p: Partial<FormLine>) => void; onRemove?: () => void }) {
  const id = useId();
  const metalTerms = kind === "bullion" && !l.rate && !!(l.net ?? l.gross);
  return (
    <Card
      title={`Item ${n}`}
      actions={
        onRemove && (
          <Button size="small" variant="quiet" icon="trash" onClick={onRemove}>
            Remove item {n}
          </Button>
        )
      }
    >
      <div className="pu-line" data-kind={kind}>
        <Field label="What it is" id={`${id}-d`} required wide>
          <input id={`${id}-d`} value={l.desc} maxLength={120} placeholder={kind === "bullion" ? "24K gold bar, 100 g, 999.9" : kind === "finished" ? "22K temple necklace" : kind === "stones" ? "Rubies, 24 pieces, 3 mm" : "Display trays"} onChange={(e) => onChange({ desc: e.target.value })} />
        </Field>
        {kind === "finished" && (
          <Field label="Category" id={`${id}-c`} required>
            <Select id={`${id}-c`} value={l.category} options={CATEGORIES} onChange={(v) => onChange({ category: v })} placeholder="Choose" />
          </Field>
        )}
        {(kind === "finished" || kind === "bullion") && (
          <Field label="Metal" id={`${id}-p`} required>
            <Select id={`${id}-p`} value={l.purity} options={purities} onChange={(v) => onChange({ purity: v })} placeholder="Choose" />
          </Field>
        )}
        {kind === "finished" && (
          <>
            <Field label="Gross weight" id={`${id}-g`} required>
              <GramsInput id={`${id}-g`} value={l.gross} onChange={(v) => onChange({ gross: v })} />
            </Field>
            <Field label="Net weight" id={`${id}-nw`} hint="Without stones. Empty: the same as gross.">
              <GramsInput id={`${id}-nw`} value={l.net} onChange={(v) => onChange({ net: v })} describedBy={`${id}-nw-hint`} />
            </Field>
          </>
        )}
        {kind === "bullion" && (
          <Field label="Weight" id={`${id}-w`} required>
            <GramsInput id={`${id}-w`} value={l.net} onChange={(v) => onChange({ net: v, gross: v })} />
          </Field>
        )}
        {(kind === "finished" || kind === "bullion") && (
          <Field label="Rate a gram" id={`${id}-r`} hint={kind === "bullion" ? "Empty if it's on metal terms." : "On the net weight."}>
            <MoneyInput id={`${id}-r`} value={l.rate} onChange={(v) => onChange({ rate: v })} describedBy={`${id}-r-hint`} />
          </Field>
        )}
        {kind === "finished" && (
          <>
            <Field label="Making" id={`${id}-m`}>
              <MoneyInput id={`${id}-m`} value={l.making} onChange={(v) => onChange({ making: v })} />
            </Field>
            <Field label="Stones" id={`${id}-sv`}>
              <MoneyInput id={`${id}-sv`} value={l.stones} onChange={(v) => onChange({ stones: v })} />
            </Field>
          </>
        )}
        {kind === "bullion" && (
          <Field label="Their charges" id={`${id}-m`} hint="Premium or delivery, if any.">
            <MoneyInput id={`${id}-m`} value={l.making} onChange={(v) => onChange({ making: v })} describedBy={`${id}-m-hint`} />
          </Field>
        )}
        {(kind === "stones" || kind === "other" || kind === "finished") && (
          <Field label={kind === "finished" ? "Or one amount" : "Amount"} id={`${id}-a`} required={kind !== "finished"} hint={kind === "finished" ? "When the bill has no rate or making for it." : "Before GST."}>
            <MoneyInput id={`${id}-a`} value={l.amount} onChange={(v) => onChange({ amount: v })} describedBy={`${id}-a-hint`} />
          </Field>
        )}
      </div>
      <p className="pu-linefoot">
        {metalTerms ? <Badge tone="info">On metal terms: the same weight is owed back</Badge> : <span className="muted small">{kind === "finished" ? "Metal at the rate, plus making and stones." : kind === "bullion" ? "Weight at the rate, plus their charges." : "As on their bill."}</span>}
        <span>
          <span className="muted small">Amount </span>
          <strong className="num">{amount ? money(amount) : "–"}</strong>
        </span>
      </p>
    </Card>
  );
}

// ---------- Received ----------

function Received({ d }: { d: PurchasePageData }) {
  const can = useCan();
  const nav = useNavigate();
  const p = d.purchase.data;
  const edit = can("purchases", "edit");
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [giving, setGiving] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const live = p.status !== "cancelled";
  const pieces = d.lines.filter((l) => l.piece).length;
  const columns: Column<PageLine>[] = [
    { key: "desc", label: "Item", render: (l) => <span className="pu-who"><span>{l.desc}</span>{(l.category_label || l.purity_label) && <span className="muted small">{[l.purity_label, l.category_label].filter(Boolean).join(" ")}</span>}</span> },
    ...(p.kind === "finished"
      ? [
          {
            key: "tag",
            label: "Tag given",
            render: (l: PageLine) => (l.piece ? <Link to={`/catalogue/${l.piece.id}`}>{l.tag}</Link> : l.tag ? <span className="muted">{l.tag}, taken out</span> : <span className="muted">–</span>),
          },
        ]
      : []),
    ...(p.kind === "finished" || p.kind === "bullion"
      ? [
          { key: "gross", label: p.kind === "bullion" ? "Weight" : "Gross", align: "end" as const, render: (l: PageLine) => <span className="num nowrap">{g3(p.kind === "bullion" ? l.net : l.gross)}</span> },
          ...(p.kind === "finished" ? [{ key: "net", label: "Net", align: "end" as const, wide: true, render: (l: PageLine) => <span className="num nowrap">{g3(l.net)}</span> }] : []),
          { key: "rate", label: "Rate a gram", align: "end" as const, wide: true, render: (l: PageLine) => (l.metal_terms ? <Badge tone="info">Metal terms</Badge> : <span className="num">{l.rate ? money(l.rate) : "–"}</span>) },
        ]
      : []),
    ...(p.kind === "finished"
      ? [
          { key: "making", label: "Making", align: "end" as const, wide: true, render: (l: PageLine) => <span className="num">{l.making ? money(l.making) : "–"}</span> },
          { key: "stones", label: "Stones", align: "end" as const, wide: true, render: (l: PageLine) => <span className="num">{l.stones ? money(l.stones) : "–"}</span> },
        ]
      : []),
    { key: "amount", label: "Amount", align: "end", render: (l) => <span className="num">{money(l.amount)}</span> },
  ];
  return (
    <>
      <PageHead
        back={{ to: "/purchases", label: "Purchases" }}
        title={
          <span className="pu-title">
            {p.number} <Badge tone={d.row.tone}>{d.row.status_label}</Badge>
          </span>
        }
        sub={
          <>
            From {d.supplier ? <Link to={`/purchases/suppliers/${d.supplier.id}`}>{p.supplier_name}</Link> : p.supplier_name}
            {p.bill_no ? `, their bill ${p.bill_no}` : ""}, dated {d.row.date_label}. {d.row.kind_label}
            {d.store ? `, received at ${d.store.name}` : ""}.
          </>
        }
        actions={
          edit &&
          live && (
            <>
              {d.metal_owed.length > 0 && (
                <Button icon="scale" onClick={() => setGiving(true)}>
                  Give metal against this bill
                </Button>
              )}
              {d.owed > 0 && (
                <Button variant="primary" icon="rupee" onClick={() => setPaying({ kind: "purchase", id: d.purchase.id, name: p.supplier_name, owed: d.owed })}>
                  Record a payment
                </Button>
              )}
            </>
          )
        }
      />
      {p.status === "cancelled" && <Note tone="neutral">This purchase was cancelled{pieces ? "" : p.kind === "finished" ? ", and its pieces were taken out of the catalogue" : ""}. It's kept for your records.</Note>}
      {d.row.overdue && (
        <Note tone="warn" icon="clock">
          {money(d.owed)} was due {d.row.due_label}, {plural(d.row.days_late, "day")} ago.
        </Note>
      )}
      <div className="grid-2 jw-even">
        <Card title="What's owed">
          <dl className="jw-sums">
            <div>
              <dt>Before GST</dt>
              <dd className="num">{money(p.subtotal)}</dd>
            </div>
            <div>
              <dt>{d.gst.same_state ? `CGST and SGST, ${d.gst.rate}%` : `IGST, ${d.gst.rate}%`}</dt>
              <dd className="num">{money(p.tax)}</dd>
            </div>
            <div className="jw-sums__total">
              <dt>Total</dt>
              <dd className="num">{money(p.total)}</dd>
            </div>
            <div>
              <dt>Paid</dt>
              <dd className="num">{money(p.paid)}</dd>
            </div>
            <div className="jw-sums__total">
              <dt>Still owed</dt>
              <dd className="num">{money(d.owed)}</dd>
            </div>
            {d.metal_owed.length > 0 && (
              <div>
                <dt>Metal still owed</dt>
                <dd className="num">{metalWords(d.metal_owed)}</dd>
              </div>
            )}
          </dl>
          <p className="muted small jw-gap-top">{d.owed > 0 && p.due ? `Due ${d.row.due_label}, on ${d.supplier ? theirs(d.supplier.name) : "the supplier's"} terms of ${d.supplier?.terms_days ?? 30} days.` : live ? "Nothing more is owed in money." : ""}</p>
        </Card>
        <Card title="Payments" sub={d.payments.length ? undefined : "None yet."}>
          {d.payments.length ? (
            <ul className="pu-paylist">
              {d.payments.map((x) => (
                <li key={x.id}>
                  <span>
                    <strong className="num">{money(x.amount)}</strong> by {x.mode_label.toLowerCase()}
                    {x.reference ? <span className="muted small">, {x.reference}</span> : null}
                  </span>
                  <span className="muted small nowrap">{x.date_label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">{live && d.owed > 0 ? "Record each payment as it's made, with its UTR or cheque number, so it can be matched with the bank." : "Nothing to pay on this bill."}</p>
          )}
          {(d.metal_taken.length > 0 || d.metal_given.length > 0) && (
            <>
              <h3 className="jw-label jw-gap-top">Metal</h3>
              <ul className="pu-paylist">
                {d.metal_taken.map((m) => (
                  <li key={`t-${m.purity}`}>
                    <span>
                      <strong className="num">{m.weight_label}</strong> of {m.label} taken on metal terms
                    </span>
                    <span className="muted small nowrap">{d.row.date_label}</span>
                  </li>
                ))}
                {d.metal_given.map((m) => (
                  <li key={m.id}>
                    <span>
                      <strong className="num">{m.weight_label}</strong> of {m.label} given back{m.note ? <span className="muted small">, {m.note}</span> : null}
                    </span>
                    <span className="muted small nowrap">{m.date_label}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>
      <Card title="Items" sub={p.kind === "finished" ? `Each item came in as a piece with its own tag. Open a tag to see the piece, its photos and its price at today's rate.` : p.kind === "bullion" ? "Added to the metal in hand when the bill was received." : "Recorded on the bill."} pad={false} className="jw-tablecard">
        <Table rows={d.lines} columns={columns} caption={`Items on ${p.number}`} empty={<Empty title="No items">{null}</Empty>} />
      </Card>
      <More>
        <div className="grid-2 jw-even">
          <Card title="GST">
            <KeyValues
              items={[
                ["Supplier's GSTIN", d.supplier?.gstin ? <code>{d.supplier.gstin}</code> : "None on file"],
                ["Their state", d.gst.state],
                ["Tax", d.gst.same_state ? `CGST ${money(d.gst.split.cgst)} and SGST ${money(d.gst.split.sgst)}` : `IGST ${money(d.gst.split.igst)}`],
                ["Input credit", d.gst.claimable ? "Can be claimed, once it shows in your GSTR-2B" : "Can't be claimed without a valid GSTIN on their bill"],
              ]}
            />
          </Card>
          <Card title="Notes and changes">
            {p.notes ? <p className="pu-notes">{p.notes}</p> : <p className="muted small">No notes.</p>}
            {edit && live && (
              <div className="jw-gap-top">
                {d.cancel_block ? (
                  <p className="muted small">This purchase can't be cancelled: {d.cancel_block}</p>
                ) : (
                  <Explained why={p.kind === "finished" ? "Its pieces and their cost prices are taken out of the catalogue. Only while none has been sold, reserved or moved." : "What's owed to the supplier goes down, and its metal comes off the metal in hand."}>
                    {(db) => (
                      <Button variant="danger" icon="close" aria-describedby={db} onClick={() => setCancelling(true)}>
                        Cancel this purchase
                      </Button>
                    )}
                  </Explained>
                )}
              </div>
            )}
          </Card>
        </div>
      </More>
      <PayDialog target={paying} onClose={() => setPaying(null)} />
      <MetalDialog purchase={giving ? { id: d.purchase.id, name: p.supplier_name, owed: d.metal_owed } : null} onClose={() => setGiving(false)} />
      <CancelDialog purchase={cancelling ? { id: d.purchase.id, number: p.number, draft: false, pieces } : null} onClose={() => setCancelling(false)} onDone={() => nav(`/purchases/${d.purchase.id}`, { replace: true })} />
    </>
  );
}
