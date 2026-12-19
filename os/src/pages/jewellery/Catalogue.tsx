// The catalogue: every piece as a card with its photo (or a drawing of its
// kind until it has one), tag, metal, net weight and today's price,
// filtered by category, purity, where it is and whether it's sold; and the
// stock by purity in grams, valued at today's rate (and at cost for the
// owner and accounts).

import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { CATEGORIES, LOCATIONS, PIECE_STATUSES } from "../../../shared/products/jewellery/entities.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { qs } from "../../lib/api.ts";
import { useApi } from "../../lib/data.ts";
import { BarList } from "../../components/Charts.tsx";
import { Select } from "../../components/fields.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Tabs } from "../../components/Tabs.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, Explained, Loading, Note, PageHead, Pager, SearchBox, Segmented, Stat, StatGrid, Table, Toolbar, type Column } from "../../components/ui.tsx";
import { PieceImage } from "./art.tsx";
import { Code, dayLabel, labelOf, pLabel, useSoldPurities, type Piece } from "./common.tsx";
import { StoreCode, StoreFilter, useStorePick, useStores, type StoreLite } from "./erp/branches/storeKit.tsx";
import { MissingDescriptions } from "./erp/writing/parts.tsx";
import "./jewellery.css";

export type PieceRow = Rec<Piece> & { net: number; net_label: string; gross_label: string; price: { total: number; about: number; label: string; value: number; making: number }; cost?: number | null; store?: StoreLite | null; on_the_way?: { transfer_id: string; number: string; to: StoreLite | null } | null };

interface PiecesData {
  items: PieceRow[];
  total: number;
  rates: { date: string; today: boolean };
}

interface StockRow {
  purity: string;
  label: string;
  pieces: number;
  gross: number;
  net: number;
  net_label: string;
  fine: number;
  fine_label: string;
  metal_value: number;
  price_value: number;
  cost?: number;
  /** Stores module, two stores or more: pieces at each store. */
  by_store?: { id: string; code: string; pieces: number }[];
}

interface StockData {
  rates: { date: string; today: boolean };
  by_purity: StockRow[];
  by_category: { category: string; label: string; pieces: number }[];
  totals: { pieces: number; metal_value: number; price_value: number; cost?: number };
}

const LIMIT = 48;

export function Catalogue() {
  const can = useCan();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "stock" ? "stock" : "pieces";
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHead
        title="Catalogue and stock"
        sub="Every piece with its tag, weights, stones and HUID, priced at today's rate. Prices change with the rates each morning; cost prices are seen only by the owner and accounts."
        actions={
          <>
            {can("rates") && (
              <ButtonLink to="/calculator" icon="file">
                Price a piece
              </ButtonLink>
            )}
            {can("catalogue", "edit") && (
              <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
                Add a piece
              </Button>
            )}
          </>
        }
      />
      <Tabs
        label="Catalogue"
        value={tab}
        onChange={(v) => setParams(v === "stock" ? { tab: "stock" } : {}, { replace: true })}
        tabs={[
          { id: "pieces", label: "Pieces", panel: <Pieces /> },
          { id: "stock", label: "Stock by purity", panel: <Stock /> },
        ]}
      />
      <RecordDialog
        entity="piece"
        open={adding}
        onClose={() => setAdding(false)}
        exclude={["status", "photo", "reserved_for"]}
        title="Add a piece"
        intro="Weigh it and type the gross weight in milligrams (10.250 g is 10250). Leave the net weight empty and it's worked out from the stones. Add photos on its page once it's saved."
        saveLabel="Add the piece"
        onSaved={(r) => nav(`/catalogue/${r.id}`)}
      />
    </>
  );
}

function Pieces() {
  const boot = useBoot();
  const can = useCan();
  const purities = useSoldPurities();
  const [params] = useSearchParams();
  const [text, setText] = useState("");
  // Reports' "What the stock says" links here with ?category=.
  const [category, setCategory] = useState(() => (CATEGORIES.some((c) => c.value === params.get("category")) ? params.get("category")! : ""));
  const [purity, setPurity] = useState("");
  const [location, setLocation] = useState("");
  const [status, setStatus] = useState("in_stock,reserved");
  const [offset, setOffset] = useState(0);
  const stores = useStores();
  const [store, setStore] = useStorePick(stores);
  const q = useApi<PiecesData>(`/jewellery/pieces${qs({ q: text, category, purity, location, status, branch: store, limit: LIMIT, offset })}`, { placeholderData: (prev) => prev });
  const reset = (fn: () => void) => {
    fn();
    setOffset(0);
  };
  const filtered = !!(text || category || purity || location || store || status !== "in_stock,reserved");
  return (
    <div className="jw-stack">
      <Toolbar>
        <SearchBox value={text} onChange={(v) => reset(() => setText(v))} placeholder="Find a name, tag or HUID" label="Find a piece" />
        <label className="jw-filter">
          <span className="sr-only">Category</span>
          <Select id="pc-cat" value={category} options={CATEGORIES} onChange={(v) => reset(() => setCategory(v))} placeholder="Every category" />
        </label>
        <label className="jw-filter">
          <span className="sr-only">Metal</span>
          <Select id="pc-pur" value={purity} options={purities} onChange={(v) => reset(() => setPurity(v))} placeholder="Every metal" />
        </label>
        <label className="jw-filter">
          <span className="sr-only">Where it is</span>
          <Select id="pc-loc" value={location} options={LOCATIONS} onChange={(v) => reset(() => setLocation(v))} placeholder="Anywhere" />
        </label>
        <StoreFilter info={stores} value={store} onChange={(v) => reset(() => setStore(v))} />
        <Segmented
          label="Show"
          value={status}
          onChange={(v) => reset(() => setStatus(v))}
          options={[
            { value: "in_stock,reserved", label: "For sale" },
            { value: "reserved", label: "Reserved" },
            { value: "sold", label: "Sold" },
            { value: "", label: "All" },
          ]}
        />
      </Toolbar>
      {q.data && !q.data.rates.today && (
        <Note tone="warn">
          Today's rates aren't set yet, so these prices use the rates of {dayLabel(q.data.rates.date, boot.today) || "the last day they were set"}. {can("rates", "edit") ? <Link to="/rates">Set today's rates</Link> : "Ask the owner or accounts to set today's rates."}
        </Note>
      )}
      <MissingDescriptions />
      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : q.data.items.length ? (
        <>
          <p className="muted small" role="status">
            {plural(q.data.total, "piece")}
            {filtered ? " match" : " for sale"}
            {stores.on && store ? ` at ${stores.byId(store)?.name}` : ""}.{stores.on ? " The store you choose is remembered on this device." : ""} Prices are at {q.data.rates.today ? "today's rate" : `the rate of ${dayLabel(q.data.rates.date, boot.today)}`}, to the nearest ₹100, with making, stones, hallmarking and GST.
          </p>
          <ul className="jw-grid" aria-label="Pieces">
            {q.data.items.map((p) => (
              <li key={p.id}>
                <PieceCard p={p} />
              </li>
            ))}
          </ul>
          <Pager total={q.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
        </>
      ) : (
        <Empty icon="store" title={filtered ? "No pieces match" : "No pieces yet"}>
          <p>{filtered ? "Try another search or filter, or show all pieces." : "Add each piece with its tag, weights and stones, or import the catalogue from Excel."}</p>
          {!filtered && can("catalogue", "edit") && (
            <div className="empty__action">
              <ButtonLink to="/import/piece" icon="upload">
                Import the catalogue
              </ButtonLink>
            </div>
          )}
        </Empty>
      )}
      {can("catalogue", "edit") && (
        <section className="card jw-explain" data-pad aria-label="Import the catalogue">
          <Explained why="Have the catalogue in Excel or a CSV file? Import every piece at once instead of adding them one by one. Weights go in milligrams.">
            {(id) => (
              <ButtonLink to="/import/piece" icon="upload" describedBy={id}>
                Import pieces
              </ButtonLink>
            )}
          </Explained>
        </section>
      )}
    </div>
  );
}

function PieceCard({ p }: { p: PieceRow }) {
  const d = p.data;
  const stone = d.stones?.[0]?.type ?? null;
  return (
    <article className="jw-piece" data-status={d.status}>
      <PieceImage photo={d.photo} category={d.category} purity={d.purity} stone={stone} name={d.name} />
      <div className="jw-piece__body">
        <h3 className="jw-piece__name">
          <Link to={`/catalogue/${p.id}`}>{d.name}</Link>
        </h3>
        <p className="jw-piece__meta">{[pLabel(d.purity), p.net_label, d.category === "silver" ? "" : labelOf(CATEGORIES, d.category)].filter(Boolean).join(" · ")}</p>
        <p className="jw-piece__price num">{d.status === "sold" ? <span className="muted">Sold</span> : p.price.label}</p>
        <div className="jw-piece__foot">
          <Code value={d.tag} what="tag" plain />
          <StoreCode store={p.store} />
          {p.on_the_way && d.status !== "sold" ? <Badge tone="warn">On the way to {p.on_the_way.to?.name ?? "another store"}</Badge> : d.status === "reserved" ? <Badge tone="warn">Reserved{d.reserved_name ? ` for ${d.reserved_name.split(" ")[0]}` : ""}</Badge> : d.status === "sold" ? <Badge>Sold</Badge> : d.location !== "showcase" ? <Badge tone="info">{labelOf(LOCATIONS, d.location)}</Badge> : null}
        </div>
      </div>
    </article>
  );
}

function Stock() {
  const boot = useBoot();
  const can = useCan();
  const stores = useStores();
  const [store, setStore] = useStorePick(stores);
  const q = useApi<StockData>(`/jewellery/stock${qs({ branch: store })}`, { placeholderData: (prev) => prev });
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  const d = q.data;
  const byStore = stores.on && !store && d.by_purity.some((r) => r.by_store);
  const seesCost = d.totals.cost !== undefined;
  const columns: Column<StockRow & { id: string }>[] = [
    { key: "label", label: "Metal", render: (r) => <strong>{r.label}</strong> },
    { key: "pieces", label: "Pieces", align: "end", render: (r) => num(r.pieces) },
    ...(byStore ? [{ key: "store", label: "Store", wide: true, render: (r: StockRow) => <span className="nowrap">{(r.by_store ?? []).map((x) => `${x.code} ${num(x.pieces)}`).join(" · ")}</span> }] : []),
    { key: "net", label: "Net weight", align: "end", render: (r) => <span className="num nowrap">{r.net_label}</span> },
    { key: "fine", label: "Pure metal in it", align: "end", wide: true, render: (r) => <span className="num nowrap">{r.fine_label}</span> },
    { key: "metal", label: "Metal at today's rate", align: "end", render: (r) => <span className="num">{money(r.metal_value)}</span> },
    { key: "price", label: "Selling price", align: "end", wide: true, render: (r) => <span className="num">{money(r.price_value)}</span> },
    ...(seesCost ? [{ key: "cost", label: "At cost", align: "end" as const, render: (r: StockRow) => <span className="num">{money(r.cost ?? 0)}</span> }] : []),
  ];
  const stats = [
    <Stat key="n" label="Pieces for sale" value={num(d.totals.pieces)} detail="In stock and reserved" to="/catalogue" />,
    <Stat key="m" label="Metal value" value={moneyShort(d.totals.metal_value)} detail={`At ${d.rates.today ? "today's" : `${dayLabel(d.rates.date, boot.today)}'s`} rates`} />,
    <Stat key="p" label="At selling price" value={moneyShort(d.totals.price_value)} detail="With making, stones and GST" />,
    seesCost ? <Stat key="c" label="At cost" value={moneyShort(d.totals.cost ?? 0)} detail={d.totals.cost ? "What the stock cost the studio" : "No cost prices set yet"} /> : <Stat key="c" label="Categories" value={num(d.by_category.length)} detail="With pieces for sale" />,
  ];
  return (
    <div className="jw-stack">
      {stores.on && (
        <Toolbar>
          <StoreFilter info={stores} value={store} onChange={setStore} />
          <p className="muted small">{store ? `Stock at ${stores.byId(store)?.name} only. ` : "Stock at every store. "}Pieces on the way count at the store they left.</p>
        </Toolbar>
      )}
      {!d.rates.today && <Note tone="warn">Today's rates aren't set yet, so stock is valued at the rates of {dayLabel(d.rates.date, boot.today)}.</Note>}
      <StatGrid count={4}>{stats}</StatGrid>
      {/* With the cost column the table needs the full width; the categories go below it. */}
      <div className={seesCost ? "jw-stack" : "grid-3"}>
        <Card title="By purity" sub="Pieces in stock or reserved, weighed without their stones." pad={false} className="jw-tablecard">
          <Table
            rows={d.by_purity.map((r) => ({ ...r, id: r.purity }))}
            columns={columns}
            caption="Stock by purity"
            empty={
              <Empty icon="box" title="No stock yet">
                <p>Add pieces to the catalogue and the grams of each purity add up here.</p>
              </Empty>
            }
          />
        </Card>
        <Card title="By category" sub="Pieces for sale in each.">
          <BarList items={d.by_category.map((c) => ({ label: c.label, value: c.pieces }))} format={(v) => plural(v, "piece")} empty="No pieces for sale." />
        </Card>
      </div>
      {!can("costs") && <p className="muted small">Cost prices and margins are seen only by the owner and accounts.</p>}
    </div>
  );
}
