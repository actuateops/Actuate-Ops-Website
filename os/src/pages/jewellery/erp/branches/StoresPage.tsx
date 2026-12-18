// Stores: each store as a card with its stock (pieces, net weight by
// purity, value at today's rate, at cost for the owner and accounts) and
// what it sold today and this month; and the Transfers tab, where pieces
// are sent to another store and received there.
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { money, moneyShort, num, phone, plural } from "../../../../../shared/format.ts";

/** Whole rupees: stock values in paise read as noise. */
export const rupees = (paise: number) => money(Math.round(paise / 100) * 100);
import { useBoot, useCan } from "../../../../app/boot.tsx";
import { useApi } from "../../../../lib/data.ts";
import { RecordDialog } from "../../../../components/RecordDialog.tsx";
import { Tabs } from "../../../../components/Tabs.tsx";
import { Badge, Button, Empty, ErrorNote, Loading, Note, PageHead, Stat, StatGrid } from "../../../../components/ui.tsx";
import { dayLabel } from "../../common.tsx";
import { TransfersTab, type TransferRow } from "./Transfers.tsx";
import "../../jewellery.css";
import "./branches.css";

export interface Figures {
  pieces: number;
  on_the_way_out: number;
  on_the_way_in: number;
  net: number;
  net_label: string;
  by_purity: { purity: string; label: string; pieces: number; net: number; net_label: string }[];
  value?: { metal: number; price: number; cost?: number };
  sales?: { today: { count: number; value: number }; month: { count: number; value: number } };
}

export interface StoreCard {
  id: string;
  name: string;
  code: string;
  main: boolean;
  status: string;
  address: string;
  phone: string;
  gstin: string;
  manager: string;
  manager_name: string;
  hours: string;
  pickup: boolean;
  figures: Figures;
}

interface StoresData {
  stores: StoreCard[];
  on_the_way: TransferRow[];
  rates: { date: string; today: boolean };
  rights: { value: boolean; cost: boolean; sales: boolean };
  can_edit: boolean;
  can_send: boolean;
}

export function StoresPage() {
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "transfers" ? "transfers" : "stores";
  const openId = params.get("open");
  const sending = params.get("send") !== null;
  const [adding, setAdding] = useState(false);
  const q = useApi<StoresData>("/jewellery/branches");
  const edit = can("branches", "edit");
  const canSend = !!q.data?.can_send;
  const set = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) (v === null ? p.delete(k) : p.set(k, v));
    setParams(p, { replace: true });
  };
  return (
    <>
      <PageHead
        title="Stores and transfers"
        sub="Each store's stock, its value at today's rate and what it sold. To move pieces between stores, send them on a transfer: they stay in the first store's stock until the other store ticks each one in."
        actions={
          edit && (
            <>
              <Button icon="plus" onClick={() => setAdding(true)}>
                Add a store
              </Button>
              {canSend && (
                <Button variant="primary" icon="send" onClick={() => set({ tab: "transfers", send: "1", open: null })}>
                  Send pieces to another store
                </Button>
              )}
            </>
          )
        }
      />
      <Tabs
        label="Stores"
        value={tab}
        onChange={(v) => set({ tab: v === "transfers" ? "transfers" : null, open: null, send: null })}
        tabs={[
          { id: "stores", label: "Stores", panel: <StoresTab q={q} onAdd={() => setAdding(true)} /> },
          { id: "transfers", label: q.data?.on_the_way.length ? `Transfers (${num(q.data.on_the_way.length)} on the way)` : "Transfers", panel: <TransfersTab openId={openId} onOpen={(id) => set({ open: id, send: null, piece: null, from: null })} sending={sending && canSend} onSend={(v) => set({ send: v ? "1" : null, piece: null, from: null })} canSend={canSend} start={{ pieceId: params.get("piece") ?? undefined, from: params.get("from") ?? undefined }} /> },
        ]}
      />
      <RecordDialog entity="branch" open={adding} onClose={() => setAdding(false)} title="Add a store" intro="Give it a short code of two to four letters, used on tags and bills. The first store you add is the main one; you can make another store the main one later." saveLabel="Add the store" exclude={["status"]} />
    </>
  );
}

function StoresTab({ q, onAdd }: { q: ReturnType<typeof useApi<StoresData>>; onAdd: () => void }) {
  const boot = useBoot();
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <ErrorNote error={q.error} retry={() => void q.refetch()} />;
  const d = q.data;
  const open = d.stores.filter((s) => s.status !== "closed");
  const sum = (f: (x: Figures) => number) => d.stores.reduce((t, s) => t + f(s.figures), 0);
  const stats = [
    <Stat key="p" label="Pieces in stock" value={num(sum((f) => f.pieces))} detail={`Across ${plural(open.length, "open store")}`} />,
    <Stat key="w" label="On the way" value={num(sum((f) => f.on_the_way_out))} tone={d.on_the_way.length ? "warn" : undefined} detail={d.on_the_way.length ? `On ${plural(d.on_the_way.length, "transfer")}` : "Nothing between stores"} />,
    ...(d.rights.value ? [<Stat key="v" label="Stock at selling price" value={moneyShort(sum((f) => f.value?.price ?? 0))} detail={d.rates.today ? "At today's rates" : `At ${dayLabel(d.rates.date, boot.today)}'s rates`} />] : []),
    ...(d.rights.sales ? [<Stat key="s" label="Sold this month" value={moneyShort(sum((f) => f.sales?.month.value ?? 0))} detail={`Before GST, ${moneyShort(sum((f) => f.sales?.today.value ?? 0))} today`} />] : []),
  ];
  return (
    <div className="jw-stack">
      {d.rights.value && !d.rates.today && <Note tone="warn">Today's rates aren't set yet, so stock is valued at the rates of {dayLabel(d.rates.date, boot.today)}.</Note>}
      {stats.length > 1 && <StatGrid count={stats.length}>{stats}</StatGrid>}
      {d.on_the_way.length > 0 && (
        <section className="card" data-pad aria-label="On the way">
          <h2 className="card__title">On the way between stores</h2>
          <ul className="list jw-list">
            {d.on_the_way.map((t) => (
              <li key={t.id}>
                <div className="list__main">
                  <Link className="list__title" to={`/stores?tab=transfers&open=${t.id}`}>
                    {t.number}: {t.from?.name} to {t.to?.name}
                  </Link>
                  <span className="list__sub">
                    {plural(t.count, "piece")}, {t.net_label} · sent {t.date_label}
                    {t.carried_by ? ` · carried by ${t.carried_by}` : ""}
                  </span>
                </div>
                <Badge tone="warn">To receive at {t.to?.name}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}
      {d.stores.length ? (
        <ul className="jw-cards" aria-label="Stores" data-count={d.stores.length}>
          {d.stores.map((s) => (
            <li key={s.id}>
              <StoreCardView s={s} rights={d.rights} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="map" title="No stores yet" action={d.can_edit ? <Button icon="plus" onClick={onAdd}>Add a store</Button> : undefined}>
          <p>Add each of your stores with a short code. Pieces, bills and reports can then be kept by store, and stock moved between them.</p>
        </Empty>
      )}
      {d.stores.length === 1 && d.can_edit && <p className="muted small">With one store, the catalogue, bills and reports look as they always have. Add a second store to keep stock by store and move pieces between them.</p>}
    </div>
  );
}

function StoreCardView({ s, rights }: { s: StoreCard; rights: StoresData["rights"] }) {
  const f = s.figures;
  return (
    <article className="jw-crafts" data-inactive={s.status === "closed" || undefined}>
      <header className="jw-crafts__head">
        <h2 className="jw-crafts__name">
          <Link to={`/stores/${s.id}`}>{s.name}</Link>
        </h2>
        <span className="jw-storecode">{s.code}</span>
        {s.main && <Badge tone="brand">Main store</Badge>}
        {s.status === "closed" && <Badge>Closed</Badge>}
      </header>
      <p className="muted small">{[s.address, s.manager_name ? `Manager: ${s.manager_name}` : "", s.phone ? phone(s.phone) : ""].filter(Boolean).join(" · ")}</p>
      <dl className="jw-facts">
        <div>
          <dt>Pieces in stock</dt>
          <dd>{num(f.pieces)}</dd>
        </div>
        <div>
          <dt>Net weight</dt>
          <dd className="num">{f.net_label}</dd>
        </div>
        {f.value && (
          <div>
            <dt>At selling price</dt>
            <dd className="num">{rupees(f.value.price)}</dd>
          </div>
        )}
        {f.value?.cost !== undefined && (
          <div>
            <dt>At cost</dt>
            <dd className="num">{rupees(f.value.cost)}</dd>
          </div>
        )}
        {f.sales && (
          <>
            <div>
              <dt>Sold today</dt>
              <dd className="num">{f.sales.today.count ? rupees(f.sales.today.value) : "Nothing yet"}</dd>
            </div>
            <div>
              <dt>Sold this month</dt>
              <dd className="num">{rupees(f.sales.month.value)}</dd>
            </div>
          </>
        )}
      </dl>
      {f.by_purity.length > 0 ? (
        <ul className="jw-store__purities" aria-label={`Stock at ${s.name} by purity`}>
          {f.by_purity.map((p) => (
            <li key={p.purity}>
              {p.label} <strong className="num">{p.net_label}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">No stock here yet.</p>
      )}
      {(f.on_the_way_in > 0 || f.on_the_way_out > 0) && (
        <div className="jw-store__foot">
          {f.on_the_way_in > 0 && <Badge tone="warn">{plural(f.on_the_way_in, "piece")} coming in</Badge>}
          {f.on_the_way_out > 0 && <Badge tone="info">{plural(f.on_the_way_out, "piece")} on the way out</Badge>}
        </div>
      )}
      {!rights.value && <p className="muted small">Values are seen by roles that bill or see costs.</p>}
    </article>
  );
}
