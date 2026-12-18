// Print tags: pick the pieces (all in stock, a store, a category, the ones
// added this week, or typed tags), choose the label, check the preview and
// print. Each tag carries the studio's short name, the tag number and its
// barcode, the purity, the gross and net weights and the HUID. Never a
// price or a cost: customers see tags. Printing sends one label a page at
// the label's exact size, without the app around it.
import { useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { plural } from "../../../../../shared/format.ts";
import { useBoot } from "../../../../app/boot.tsx";
import { qs } from "../../../../lib/api.ts";
import { useApi } from "../../../../lib/data.ts";
import { Field, Select } from "../../../../components/fields.tsx";
import { Button, Empty, ErrorNote, Loading, Note, PageHead, Segmented } from "../../../../components/ui.tsx";
import { Barcode } from "./Barcode.tsx";
import type { TagPiece, TagsData } from "./types.ts";
import "../../jewellery.css";
import "./stocktake.css";

type Pick = "all" | "store" | "category" | "week" | "tags";

/** Label sizes jewellers commonly print on. */
export const LABELS = [
  { id: "rattail", name: "Dumbbell tag, 70 × 12 mm", about: "The \"rat-tail\" tag that loops round a ring or a chain: a 25 × 12 mm panel at each end, the barcode on one and the details on the other.", w: 70, h: 12 },
  { id: "l50x25", name: "Plain label, 50 × 25 mm", about: "A flat label for boxes, trays and pouches, everything on one face.", w: 50, h: 25 },
  { id: "l38x25", name: "Small label, 38 × 25 mm", about: "A smaller flat label for ring boxes and small pouches.", w: 38, h: 25 },
] as const;
type LabelId = (typeof LABELS)[number]["id"];

const LABEL_KEY = "jw.tags.label";

export function Tags() {
  const id = useId();
  const boot = useBoot();
  const short = (boot.brand.short || boot.brand.name).trim();
  const [pick, setPick] = useState<Pick>("all");
  const [store, setStore] = useState("");
  const [category, setCategory] = useState("");
  const [typed, setTyped] = useState("");
  const [codes, setCodes] = useState("");
  const [label, setLabel] = useState<LabelId>(() => {
    try {
      const v = localStorage.getItem(LABEL_KEY);
      return LABELS.some((l) => l.id === v) ? (v as LabelId) : "rattail";
    } catch {
      return "rattail";
    }
  });
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const ready = pick === "store" ? !!store : pick === "category" ? !!category : pick === "tags" ? !!codes : true;
  const q = useApi<TagsData>(`/jewellery/stocktake/tags${qs({ pick, store: pick === "store" ? store : "", category: pick === "category" ? category : "", tags: pick === "tags" ? codes : "" })}`, { placeholderData: (prev) => prev, enabled: ready });
  const meta = useApi<TagsData>("/jewellery/stocktake/tags?pick=tags", { staleTime: 60_000 });
  const stores = meta.data?.stores ?? null;
  const categories = meta.data?.categories ?? [];
  const items = useMemo(() => (ready ? (q.data?.items ?? []).filter((p) => !skip.has(p.id)) : []), [q.data, skip, ready]);
  const left = ready ? (q.data?.items ?? []).filter((p) => skip.has(p.id)) : [];
  const size = LABELS.find((l) => l.id === label)!;
  useEffect(() => setSkip(new Set()), [pick, store, category, codes]);
  const chooseLabel = (v: LabelId) => {
    setLabel(v);
    try {
      localStorage.setItem(LABEL_KEY, v);
    } catch {
      // Private browsing: the choice lasts for this page.
    }
  };
  const picks: { value: Pick; label: string }[] = [
    { value: "all", label: "All in stock" },
    ...(stores ? [{ value: "store" as const, label: "A store" }] : []),
    { value: "category", label: "A category" },
    { value: "week", label: "Added this week" },
    { value: "tags", label: "Type tags" },
  ];
  return (
    <>
      <PageHead
        back={{ to: "/stock-check", label: "Stock check" }}
        title="Print tags"
        sub="Barcode tags with the studio's name, the tag number, purity, gross and net weight and the HUID. Tags never show a price, as customers see them."
        actions={
          <Button variant="primary" icon="print" disabled={!items.length} onClick={() => window.print()}>
            Print these tags
          </Button>
        }
      />
      <div className="jw-stack">
        <section className="card st-stackcard" data-pad aria-labelledby={`${id}-which`}>
          <h2 className="card__title" id={`${id}-which`}>
            Which pieces
          </h2>
          <Segmented label="Which pieces" value={pick} onChange={setPick} options={picks} />
          {pick === "store" && stores && (
            <Field label="Store" id={`${id}-store`}>
              <Select id={`${id}-store`} value={store} options={stores.map((s) => ({ value: s.id, label: s.name }))} onChange={setStore} placeholder="Choose a store" />
            </Field>
          )}
          {pick === "category" && (
            <Field label="Category" id={`${id}-cat`}>
              <Select id={`${id}-cat`} value={category} options={categories} onChange={setCategory} placeholder="Choose a category" />
            </Field>
          )}
          {pick === "tags" && (
            <form
              className="st-typed"
              onSubmit={(e) => {
                e.preventDefault();
                setCodes(typed.trim());
              }}
            >
              <Field label="Tags or HUIDs" id={`${id}-tags`} hint="Separate them with commas, spaces or new lines: 42, TAG-0043, AB12CD. A scanner works here too.">
                <textarea id={`${id}-tags`} rows={3} maxLength={4000} value={typed} onChange={(e) => setTyped(e.target.value)} aria-describedby={`${id}-tags-hint`} />
              </Field>
              <Button type="submit" icon="search" disabled={!typed.trim()}>
                Show these tags
              </Button>
            </form>
          )}
          {pick === "all" && <p className="muted small">Every piece in stock or reserved, in tag order.</p>}
          {pick === "week" && <p className="muted small">Pieces added to the catalogue in the last seven days, such as stock just bought.</p>}
        </section>

        <section className="card st-stackcard" data-pad aria-labelledby={`${id}-size`}>
          <h2 className="card__title" id={`${id}-size`}>
            Label size
          </h2>
          <div className="st-sizes" role="radiogroup" aria-labelledby={`${id}-size`}>
            {LABELS.map((l) => (
              <label key={l.id} className="st-size" data-on={label === l.id || undefined}>
                <input type="radio" name={`${id}-label`} value={l.id} checked={label === l.id} onChange={() => chooseLabel(l.id)} />
                <span>
                  <strong>{l.name}</strong>
                  <span className="muted small">{l.about}</span>
                </span>
              </label>
            ))}
          </div>
          <Note tone="info" icon="print">
            To print: choose your label printer, set the paper to {size.w} × {size.h} mm, the scale to actual size (100%) and the margins to none. Each tag prints on its own label. The dumbbell tag's barcode is fine, so print it at 300 dpi if your printer offers that.
          </Note>
        </section>

        <section className="card" data-pad aria-labelledby={`${id}-preview`} aria-busy={q.isFetching || undefined}>
          <div className="st-preview__head">
            <h2 className="card__title" id={`${id}-preview`}>
              Preview {items.length ? `(${plural(items.length, "tag")})` : ""}
            </h2>
            <span className="muted small">Shown larger than life; they print at {size.w} × {size.h} mm.</span>
          </div>
          {!ready ? (
            <p className="muted">{pick === "store" ? "Choose a store to see its pieces." : pick === "category" ? "Choose a category to see its pieces." : "Type the tags, then show them."}</p>
          ) : q.isLoading ? (
            <Loading />
          ) : q.error || !q.data ? (
            <ErrorNote error={q.error} retry={() => void q.refetch()} />
          ) : (
            <>
              {q.data.not_found.length > 0 && (
                <Note tone="warn">
                  {q.data.not_found.map((x) => (
                    <span key={x.code} style={{ display: "block" }}>
                      {x.code}: {x.why}
                    </span>
                  ))}
                </Note>
              )}
              {items.length ? (
                <ul className="st-previews" data-label={label}>
                  {items.map((p) => (
                    <li key={p.id}>
                      <Label p={p} kind={label} short={short} />
                      <span className="st-previews__under">
                        <span className="muted small">{p.name}</span>
                        <Button size="small" variant="quiet" onClick={() => setSkip((s) => new Set(s).add(p.id))} aria-label={`Leave out ${p.name}, ${p.tag}`}>
                          Leave out
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty icon="print" title={left.length ? "Every tag is left out" : "No pieces to tag"}>
                  <p>{left.length ? "Put some back below." : pick === "week" ? "Nothing was added to the catalogue in the last seven days. Choose all in stock, or type the tags." : "Choose other pieces above."}</p>
                </Empty>
              )}
              {left.length > 0 && (
                <p className="muted small jw-gap-top">
                  Left out: {left.map((p) => p.tag).join(", ")}.{" "}
                  <button type="button" className="jw-linklike" onClick={() => setSkip(new Set())}>
                    Put {left.length === 1 ? "it" : "them"} back
                  </button>
                </p>
              )}
            </>
          )}
        </section>
      </div>
      {items.length > 0 && <PrintSheet items={items} kind={label} short={short} w={size.w} h={size.h} />}
    </>
  );
}

/** One tag at its real size in millimetres. */
function Label({ p, kind, short }: { p: TagPiece; kind: LabelId; short: string }) {
  const weights = (
    <>
      <span className="num">G {p.gross_label}</span>
      <span className="num">N {p.net_label}</span>
    </>
  );
  if (kind === "rattail")
    return (
      <div className="st-label" data-kind="rattail" aria-label={`Tag ${p.tag}`}>
        <div className="st-label__panel st-label__code">
          <Barcode value={p.tag} width="23mm" height="7mm" />
          <span className="st-label__tag">{p.tag}</span>
        </div>
        <div className="st-label__tail" aria-hidden="true" />
        <div className="st-label__panel st-label__facts">
          <span>
            <b>{short}</b> {p.purity_label}
          </span>
          {weights}
          {p.huid ? <span>HUID {p.huid}</span> : null}
        </div>
      </div>
    );
  const wide = kind === "l50x25";
  return (
    <div className="st-label" data-kind={kind} aria-label={`Tag ${p.tag}`}>
      <div className="st-label__top">
        <b>{short}</b>
        <span>{p.purity_label}</span>
      </div>
      <Barcode value={p.tag} width={wide ? "46mm" : "35mm"} height={wide ? "9mm" : "8.5mm"} />
      <span className="st-label__tag">{p.tag}</span>
      <div className="st-label__row">{weights}</div>
      {p.huid ? <div className="st-label__row">HUID {p.huid}</div> : null}
    </div>
  );
}

/**
 * The sheet the printer gets, outside the app's frame: one label a page,
 * the page the label's size with no margins. Its print rules live only
 * while this page is open, so other pages print as they always do.
 */
function PrintSheet({ items, kind, short, w, h }: { items: TagPiece[]; kind: LabelId; short: string; w: number; h: number }) {
  const css = `@media print {
  @page { size: ${w}mm ${h}mm; margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
  body > *:not(.st-print) { display: none !important; }
  .st-print { display: block !important; }
}`;
  return createPortal(
    <div className="st-print" aria-hidden="true">
      <style>{css}</style>
      {items.map((p) => (
        <div className="st-print__page" key={p.id} style={{ width: `${w}mm`, height: `${h}mm` }}>
          <Label p={p} kind={kind} short={short} />
        </div>
      ))}
    </div>,
    document.body,
  );
}
