// One store: its figures, the stock at it (each piece links to its page),
// the transfers in and out, and its details. The owner and accounts send
// pieces from here and change the store's details.
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { moneyShort, num, phone, plural } from "../../../../../shared/format.ts";
import { LOCATIONS, PIECE_STATUSES } from "../../../../../shared/products/jewellery/entities.ts";
import { useBoot } from "../../../../app/boot.tsx";
import { useApi } from "../../../../lib/data.ts";
import { RecordDialog } from "../../../../components/RecordDialog.tsx";
import { Badge, Button, Card, Empty, ErrorNote, KeyValues, Loading, More, Note, PageHead, SearchBox, Stat, StatGrid, Status, Table, type Column } from "../../../../components/ui.tsx";
import { dayLabel, labelOf, pLabel } from "../../common.tsx";
import { rupees, type Figures } from "./StoresPage.tsx";
import { TransferColumns, TransferDialog, type TransferRow } from "./Transfers.tsx";
import "../../jewellery.css";
import "./branches.css";

interface StockRow {
  id: string;
  tag: string;
  name: string;
  category: string;
  purity: string;
  net: number;
  net_label: string;
  photo: string;
  status: string;
  location: string;
  reserved_name: string;
  on_the_way: { transfer_id: string; number: string; to: string } | null;
  price?: number;
}

interface StoreData {
  store: { id: string; name: string; code: string; main: boolean; status: string; address: string; phone: string; gstin: string; manager: string; manager_name: string; hours: string; pickup: boolean };
  figures: Figures;
  stock: StockRow[];
  transfers: TransferRow[];
  rates: { date: string; today: boolean };
  rights: { value: boolean; cost: boolean; sales: boolean };
  can_edit: boolean;
  other_stores: number;
}

export function StorePage() {
  const { id = "" } = useParams();
  const q = useApi<StoreData>(`/jewellery/branches/stores/${id}`);
  const back = { to: "/stores", label: "Stores" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Store" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Store" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <StoreView key={id} d={q.data} />;
}

function StoreView({ d }: { d: StoreData }) {
  const boot = useBoot();
  const nav = useNavigate();
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState("");
  const s = d.store;
  const f = d.figures;
  const stock = useMemo(() => {
    const w = text.trim().toLowerCase();
    return w ? d.stock.filter((p) => `${p.tag} ${p.name}`.toLowerCase().includes(w)) : d.stock;
  }, [d.stock, text]);
  const stats = [
    <Stat key="p" label="Pieces in stock" value={num(f.pieces)} detail={f.on_the_way_out ? `${num(f.on_the_way_out)} more on the way out` : "In stock and reserved"} />,
    <Stat key="n" label="Net weight" value={f.net_label} detail={f.by_purity.map((x) => `${x.label} ${x.net_label}`).slice(0, 2).join(", ") || "No stock"} />,
    ...(f.value ? [<Stat key="v" label="At selling price" value={moneyShort(f.value.price)} detail={f.value.cost !== undefined ? `${moneyShort(f.value.cost)} at cost` : `Metal ${moneyShort(f.value.metal)}`} />] : []),
    ...(f.sales ? [<Stat key="s" label="Sold this month" value={moneyShort(f.sales.month.value)} detail={`${moneyShort(f.sales.today.value)} today, before GST`} />] : []),
  ];
  const cols: Column<StockRow>[] = [
    { key: "name", label: "Piece", render: (p) => p.name },
    { key: "tag", label: "Tag", render: (p) => <span className="nowrap">{p.tag}</span> },
    { key: "metal", label: "Metal", wide: true, render: (p) => pLabel(p.purity) },
    { key: "net", label: "Net", align: "end", render: (p) => <span className="num nowrap">{p.net_label}</span> },
    ...(d.rights.value ? [{ key: "price", label: "Price today", align: "end" as const, wide: true, render: (p: StockRow) => <span className="num">{rupees(p.price ?? 0)}</span> }] : []),
    {
      key: "where",
      label: "Where",
      render: (p) =>
        p.on_the_way ? (
          <Badge tone="warn">On the way to {p.on_the_way.to}</Badge>
        ) : p.status === "reserved" ? (
          <Badge tone="warn">Held{p.reserved_name ? ` for ${p.reserved_name.split(" ")[0]}` : ""}</Badge>
        ) : p.location !== "showcase" ? (
          <Badge tone="info">{labelOf(LOCATIONS, p.location)}</Badge>
        ) : (
          <Status options={PIECE_STATUSES} value={p.status} />
        ),
    },
  ];
  return (
    <>
      <PageHead
        back={{ to: "/stores", label: "Stores" }}
        title={s.name}
        sub={
          <span className="jw-headsub">
            <span className="jw-storecode">{s.code}</span>
            {s.main && <Badge tone="brand">Main store</Badge>}
            {s.status === "closed" && <Badge>Closed</Badge>}
            <span>{s.address}</span>
          </span>
        }
        actions={
          d.can_edit && (
            <>
              {s.status !== "closed" && d.other_stores > 0 && f.pieces > 0 && (
                <Button variant="primary" icon="send" onClick={() => nav(`/stores?tab=transfers&send=1&from=${s.id}`)}>
                  Send pieces from here
                </Button>
              )}
              <Button variant="quiet" icon="edit" onClick={() => setEditing(true)}>
                Change details
              </Button>
            </>
          )
        }
      />
      {d.rights.value && !d.rates.today && <Note tone="warn">Today's rates aren't set yet, so stock is valued at the rates of {dayLabel(d.rates.date, boot.today)}.</Note>}
      {stats.length > 1 && <StatGrid count={stats.length}>{stats}</StatGrid>}
      <div className="grid-3 jw-piecepage">
        <div className="jw-stack">
          <Card title="Stock here" sub="Pieces in stock or reserved at this store, by tag. Open one for its page." pad={false} className="jw-tablecard">
            {d.stock.length > 8 && (
              <div className="jw-pad">
                <SearchBox value={text} onChange={setText} placeholder="Find a name or tag" label="Find a piece at this store" />
              </div>
            )}
            <Table
              rows={stock}
              columns={cols}
              to={(p) => `/catalogue/${p.id}`}
              caption={`Stock at ${s.name}`}
              empty={
                <Empty icon="store" title={text ? "No piece matches" : "No stock here"}>
                  <p>{text ? "Try another name or tag." : "Send pieces here from another store, or set a piece's store in its details."}</p>
                </Empty>
              }
            />
          </Card>
          <Card title="Transfers in and out" sub="The latest first. Open one to see its pieces, or to receive it." pad={false} className="jw-tablecard">
            <Table
              rows={d.transfers}
              columns={TransferColumns({ direction: true })}
              onOpen={(r) => setOpen(r.id)}
              caption={`Transfers to and from ${s.name}`}
              empty={
                <Empty icon="send" title="No transfers yet">
                  <p>Pieces sent to or from this store show here.</p>
                </Empty>
              }
            />
          </Card>
        </div>
        <aside className="jw-stack" aria-label="Details">
          <Card title="Details">
            <KeyValues
              items={[
                ["Short code", s.code],
                ["Address", s.address],
                ["Phone", s.phone ? phone(s.phone) : ""],
                ["Manager", s.manager_name || <span className="muted">Not set</span>],
                ["Hours", s.hours],
              ]}
            />
            <More>
              <KeyValues
                items={[
                  ["GSTIN", s.gstin || <span className="muted">The studio's own</span>],
                  ["Online orders", s.pickup ? "Customers can collect here" : "Not collected here"],
                  ["Main store", s.main ? "Yes: stock and settings start here" : "No"],
                ]}
              />
            </More>
          </Card>
          <Card title="By purity" sub="Net weight of the stock here.">
            {f.by_purity.length ? (
              <ul className="jw-metal" aria-label={`Stock at ${s.name} by purity`}>
                {f.by_purity.map((m) => (
                  <li key={m.purity}>
                    <span className="jw-metal__label">
                      {m.label} <span className="muted small">({plural(m.pieces, "piece")})</span>
                    </span>
                    <span className="jw-metal__weight num">{m.net_label}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No stock here.</p>
            )}
            {f.on_the_way_in > 0 && <p className="muted small jw-gap-top">{plural(f.on_the_way_in, "piece")} on the way here. <Link to="/stores?tab=transfers">See transfers</Link></p>}
          </Card>
        </aside>
      </div>
      {open && <TransferDialog id={open} onClose={() => setOpen(null)} />}
      <RecordDialog entity="branch" id={s.id} open={editing} onClose={() => setEditing(false)} title={`Change ${s.name}`} saveLabel="Save the store" canDelete={!s.main} />
    </>
  );
}
