// Vendors: the list, and one vendor with their rates and every booking
// across events, with what's still owed to them.

import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { money, moneyShort, num, phone, waLink } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { useApi } from "../../lib/data.ts";
import { EntityList } from "../../components/EntityList.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Button, Card, Empty, ErrorNote, Explained, KeyValues, Loading, PageHead, Stat, StatGrid, Status, Table, type Column } from "../../components/ui.tsx";
import { categoryLabel, dueWords, LinkBtn, shortDate, Stars, statusesOf, type Booking, type Vendor } from "./common.tsx";
import "./events.css";

export function Vendors() {
  const can = useCan();
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const editable = can("vendors", "edit");
  const columns: Column<Rec<Vendor>>[] = [
    { key: "name", label: "Name", render: (v) => v.data.name },
    { key: "category", label: "Category", render: (v) => categoryLabel(v.data.category) },
    { key: "city", label: "City", render: (v) => v.data.city || <span className="muted">Not set</span>, wide: true },
    { key: "phone", label: "Mobile", render: (v) => (v.data.phone ? <span className="num">{phone(v.data.phone)}</span> : <span className="muted">No number</span>), wide: true },
    { key: "rating", label: "Our rating", render: (v) => <Stars value={v.data.rating} /> },
  ];
  return (
    <>
      <PageHead
        title="Vendors"
        sub="Everyone you book: venues, caterers, decorators and the rest, with their rates, your rating and what you owe them."
        actions={
          editable && (
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              Add vendor
            </Button>
          )
        }
      />
      {editable && (
        <section className="card ev-explain-row" data-pad aria-label="Import vendors">
          <p className="ev-explain-row__text">Book vendors for an event from its Vendors tab. Each vendor's page shows their bookings across events and what's still owed.</p>
          <div className="ev-explain-row__actions">
            <Explained why="Have your vendor list in Excel? Import names, categories, numbers and rates in one go.">
              {(id) => (
                <LinkBtn to="/import/vendor" icon="upload" describedBy={id}>
                  Import vendors
                </LinkBtn>
              )}
            </Explained>
          </div>
        </section>
      )}
      <EntityList<Vendor>
        entity="vendor"
        columns={columns}
        to={(v) => `/vendors/${v.id}`}
        empty={
          <Empty icon="store" title="No vendors yet">
            <p>{editable ? "Add the vendors you work with, or import your list from Excel." : "Vendors your team adds show here."}</p>
          </Empty>
        }
      />
      <RecordDialog entity="vendor" open={adding} onClose={() => setAdding(false)} title="Add a vendor" saveLabel="Add the vendor" onSaved={(r) => nav(`/vendors/${r.id}`)} />
    </>
  );
}

interface VendorView {
  vendor: Rec<Vendor>;
  bookings: (Rec<Booking> & { event_name: string; event_start: string })[];
  owed: number;
  total: number;
}

export function VendorPage() {
  const { id = "" } = useParams();
  const boot = useBoot();
  const can = useCan();
  const [editing, setEditing] = useState(false);
  const q = useApi<VendorView>(`/events/vendors/${id}`);
  const back = { to: "/vendors", label: "Vendors" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Vendor" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Vendor" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  const { vendor, bookings, owed, total } = q.data;
  const v = vendor.data;
  const today = boot.today;
  const live = bookings.filter((b) => b.data.status !== "cancelled");
  const events = new Set(live.map((b) => b.data.event_id)).size;
  const balanceOf = (b: Rec<Booking>) => Math.max(0, b.data.amount - (b.data.paid ?? 0));

  const columns: Column<VendorView["bookings"][number]>[] = [
    {
      key: "event",
      label: "Event",
      render: (b) => (
        <Link className="table__link" to={`/events/${b.data.event_id}?tab=vendors`}>
          {b.event_name || "An event"}
        </Link>
      ),
    },
    { key: "date", label: "Date", render: (b) => (b.event_start ? shortDate(b.event_start, today) : <span className="muted">Not set</span>) },
    { key: "for", label: "For", render: (b) => b.data.service, wide: true },
    { key: "agreed", label: "Agreed", align: "end", render: (b) => <span className="num">{money(b.data.amount)}</span> },
    { key: "paid", label: "Paid", align: "end", render: (b) => <span className="num">{money(b.data.paid ?? 0)}</span>, wide: true },
    {
      key: "balance",
      label: "Balance",
      align: "end",
      render: (b) =>
        b.data.status === "cancelled" ? (
          <span className="muted">Cancelled</span>
        ) : balanceOf(b) ? (
          <span className="ev-due num" data-late={(b.data.due_on && b.data.due_on < today) || undefined} title={b.data.due_on ? dueWords(b.data.due_on, today) : undefined}>
            {money(balanceOf(b))}
          </span>
        ) : (
          <span className="muted">Paid</span>
        ),
    },
    { key: "status", label: "Status", render: (b) => <Status options={statusesOf("booking")} value={b.data.status} /> },
  ];

  return (
    <>
      <PageHead
        back={back}
        title={v.name}
        sub={[categoryLabel(v.category), v.city, v.contact ? `Contact: ${v.contact}` : ""].filter(Boolean).join(" · ")}
        actions={
          <>
            {v.phone && (
              <LinkBtn to={`tel:${v.phone}`} icon="phone">
                Call {phone(v.phone)}
              </LinkBtn>
            )}
            {v.phone && (
              <LinkBtn to={waLink(v.phone)} external icon="chat">
                WhatsApp
              </LinkBtn>
            )}
            {can("vendors", "edit") && (
              <Button icon="edit" onClick={() => setEditing(true)}>
                Edit vendor
              </Button>
            )}
          </>
        }
      />
      <StatGrid count={3}>
        <Stat label="Booked in all" value={moneyShort(total)} detail={`${num(live.length)} ${live.length === 1 ? "booking" : "bookings"} across ${num(events)} ${events === 1 ? "event" : "events"}`} />
        <Stat label="Still owed to them" value={moneyShort(owed)} tone={live.some((b) => balanceOf(b) > 0 && b.data.due_on && b.data.due_on < today) ? "warn" : undefined} detail={owed ? "Across every booking" : "Nothing owed"} />
        <Stat label="Our rating" value={<Stars value={v.rating} />} detail={v.rating ? "From your team" : "Rate them with Edit vendor"} />
      </StatGrid>
      <div className="grid-3">
        <Card title="Bookings" sub="Every event they're booked for. Payments are recorded on each event's Vendors tab." pad={false} className="ev-tablecard">
          <Table
            rows={bookings}
            columns={columns}
            caption={`Bookings with ${v.name}`}
            empty={
              <Empty icon="calendar" title="Not booked yet">
                <p>Book them for an event from the event's Vendors tab.</p>
              </Empty>
            }
          />
        </Card>
        <div className="ev-stack">
          <Card title="Contact">
            <KeyValues
              items={[
                ["Contact person", v.contact],
                ["Mobile", v.phone ? <a href={`tel:${v.phone}`}>{phone(v.phone)}</a> : ""],
                ["Email", v.email ? <a href={`mailto:${v.email}`}>{v.email}</a> : ""],
                ["City", v.city],
                ["UPI ID", v.upi],
                ["GSTIN", v.gstin],
              ]}
            />
            {!v.contact && !v.phone && !v.email && <p className="muted">No contact details yet.</p>}
          </Card>
          <Card title="Rates">{v.rates ? <p className="ev-pre">{v.rates}</p> : <p className="muted">No rates noted. Add what they charge with Edit vendor.</p>}</Card>
          {v.notes && (
            <Card title="Notes">
              <p className="ev-pre">{v.notes}</p>
            </Card>
          )}
        </div>
      </div>
      <RecordDialog entity="vendor" id={vendor.id} open={editing} onClose={() => setEditing(false)} title="Edit vendor" />
    </>
  );
}
