// Proposals, and the price list they're built from.

import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Tabs } from "../../components/Tabs.tsx";
import { Button, Empty, Explained, PageHead, Status, type Column } from "../../components/ui.tsx";
import { LinkBtn, pct, sectionLabel, shortDate, statusesOf, type Pkg, type Prop } from "./common.tsx";
import "./events.css";

export function Proposals() {
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "prices" ? "prices" : "proposals";
  return (
    <>
      <PageHead title="Proposals" sub="Proposals in your brand, priced from your price list. You see the margin on each; customers see prices only and accept online." />
      <Tabs
        label="Proposals and prices"
        value={tab}
        onChange={(v) => setParams(v === "prices" ? { tab: "prices" } : {}, { replace: true })}
        tabs={[
          { id: "proposals", label: "Proposals", panel: <ProposalList editable={can("proposals", "edit")} /> },
          { id: "prices", label: "Price list", panel: <PriceList editable={can("proposals", "edit")} /> },
        ]}
      />
    </>
  );
}

function ProposalList({ editable }: { editable: boolean }) {
  const boot = useBoot();
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const columns: Column<Rec<Prop>>[] = [
    { key: "number", label: "Number", render: (r) => r.data.number || "Draft" },
    { key: "for", label: "For", render: (r) => r.data.customer_name },
    { key: "title", label: "Title", render: (r) => r.data.title, wide: true },
    { key: "date", label: "Event date", render: (r) => (r.data.date ? shortDate(r.data.date, boot.today) : <span className="muted">Not set</span>) },
    { key: "status", label: "Status", render: (r) => <Status options={statusesOf("proposal")} value={r.data.status} /> },
    { key: "total", label: "Total", align: "end", render: (r) => <span className="num">{money(r.amount ?? 0)}</span> },
  ];
  return (
    <div className="ev-stack">
      <EntityList<Prop>
        entity="proposal"
        columns={columns}
        to={(r) => `/proposals/${r.id}`}
        toolbar={
          editable && (
            <span className="ev-toolbar-end">
              <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
                New proposal
              </Button>
            </span>
          )
        }
        empty={
          <Empty icon="file" title="No proposals yet">
            <p>Open an enquiry and choose Make a proposal, or start one here with New proposal.</p>
          </Empty>
        }
      />
      <RecordDialog
        entity="proposal"
        open={adding}
        onClose={() => setAdding(false)}
        only={["enquiry_id", "customer_name", "title", "event_type", "date", "guests"]}
        title="New proposal"
        intro="Pick the enquiry it's for and the name, title, date and guests fill in from it. Or type them in for someone who hasn't enquired."
        saveLabel="Start the proposal"
        onSaved={(r) => nav(`/proposals/${r.id}`)}
      />
    </div>
  );
}

function PriceList({ editable }: { editable: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const columns: Column<Rec<Pkg>>[] = [
    { key: "name", label: "Item", render: (r) => r.data.name },
    { key: "section", label: "Section", render: (r) => sectionLabel(r.data.section) },
    { key: "unit", label: "Unit", render: (r) => r.data.unit || <span className="muted">Not set</span>, wide: true },
    { key: "cost", label: "Our cost", align: "end", wide: true, render: (r) => (r.data.cost === null || r.data.cost === undefined ? <span className="muted">Not set</span> : <span className="num">{money(r.data.cost)}</span>) },
    { key: "price", label: "Price", align: "end", render: (r) => <span className="num">{money(r.data.price)}</span> },
    {
      key: "margin",
      label: "Margin",
      align: "end",
      render: (r) => (r.data.cost === null || r.data.cost === undefined || !r.data.price ? <span className="muted">Not set</span> : <span className="num">{pct((r.data.price - r.data.cost) / r.data.price)}</span>),
    },
  ];
  return (
    <div className="ev-stack">
      <section className="card ev-explain-row" data-pad aria-label="About the price list">
        <p className="ev-explain-row__text">Everything you sell, with your cost and your price. Proposals pick items from here, and the margin on each is worked out from your cost.</p>
        {editable && (
          <div className="ev-explain-row__actions">
            <Explained why="Have your rates in Excel? Import them all at once instead of adding them one by one.">
              {(id) => (
                <LinkBtn to="/import/package" icon="upload" describedBy={id}>
                  Import the price list
                </LinkBtn>
              )}
            </Explained>
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              Add an item
            </Button>
          </div>
        )}
      </section>
      <EntityList<Pkg>
        entity="package"
        columns={columns}
        onOpen={editable ? (r) => setOpen(r.id) : undefined}
        limit={100}
        empty={
          <Empty icon="receipt" title="No prices yet">
            <p>{editable ? "Add your items one by one, or import them from Excel." : "Items your team adds to the price list show here."}</p>
          </Empty>
        }
      />
      <RecordDialog entity="package" open={adding} onClose={() => setAdding(false)} title="Add to the price list" saveLabel="Add the item" />
      <RecordDialog entity="package" id={open} open={!!open} onClose={() => setOpen(null)} title="Change this item" />
    </div>
  );
}
