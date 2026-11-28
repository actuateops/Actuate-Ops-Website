// Every event: what's coming up as cards, past events and everything as a
// table. New events usually come from won enquiries; they can be added here
// too.

import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { EVENT_STATUSES } from "../../../shared/entities.ts";
import { addDays } from "../../../shared/dates.ts";
import { num } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { useList } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Button, Empty, ErrorNote, Loading, PageHead, Pager, SearchBox, Segmented, Status, Table, Toolbar, type Column } from "../../components/ui.tsx";
import { countdown, DateTile, dateRange, isOn, typeLabel, type Ev } from "./common.tsx";
import "./events.css";

type Show = "upcoming" | "past" | "all";
const LIMIT = 50;

export function Events() {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const show: Show = params.get("show") === "past" ? "past" : params.get("show") === "all" ? "all" : "upcoming";
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const [adding, setAdding] = useState(false);
  const today = boot.today;
  const query =
    show === "upcoming"
      ? { from: addDays(today, -30), not: "cancelled", sort: "day", limit: 200, q }
      : show === "past"
        ? { to: today, sort: "-day", limit: LIMIT, offset, q }
        : { sort: "-day", limit: LIMIT, offset, q };
  const list = useList<Ev>("event", query);
  const end = (e: Rec<Ev>) => (e.data.end && e.data.end > e.data.start ? e.data.end : e.data.start);
  const items = (list.data?.items ?? []).filter((e) => (show === "upcoming" ? end(e) >= today : show === "past" ? end(e) < today : true));

  const columns: Column<Rec<Ev>>[] = [
    { key: "name", label: "Event", render: (e) => e.data.name },
    { key: "customer", label: "Customer", render: (e) => e.data.customer_name || <span className="muted">Not set</span> },
    { key: "type", label: "Type", render: (e) => typeLabel(e.data.type), wide: true },
    { key: "dates", label: "Dates", render: (e) => dateRange(e.data.start, e.data.end, today) },
    { key: "venue", label: "Venue", render: (e) => e.data.venue || e.data.city || <span className="muted">Not set</span>, wide: true },
    { key: "guests", label: "Guests", align: "end", render: (e) => (e.data.guests ? <span className="num">{num(e.data.guests)}</span> : <span className="muted">Not set</span>), wide: true },
    { key: "status", label: "Status", render: (e) => <Status options={EVENT_STATUSES} value={e.data.status} /> },
  ];

  return (
    <>
      <PageHead
        title="Events"
        sub="Everything you're running, from planning to the last function. Won enquiries become events here on their own."
        actions={
          can("events", "edit") && (
            <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
              New event
            </Button>
          )
        }
      />
      <Toolbar>
        <Segmented<Show>
          label="Show"
          value={show}
          options={[
            { value: "upcoming", label: "Upcoming" },
            { value: "past", label: "Past" },
            { value: "all", label: "All" },
          ]}
          onChange={(v) => {
            setOffset(0);
            setParams(v === "upcoming" ? {} : { show: v }, { replace: true });
          }}
        />
        <SearchBox
          value={q}
          onChange={(v) => {
            setQ(v);
            setOffset(0);
          }}
          placeholder="Find an event, customer or venue"
          label="Find an event"
        />
      </Toolbar>
      {list.isLoading ? (
        <Loading />
      ) : list.error ? (
        <ErrorNote error={list.error} retry={() => void list.refetch()} />
      ) : !items.length ? (
        q ? (
          <Empty icon="search" title="No events match">
            <p>Try another name{show !== "all" ? ", or look in All" : ""}.</p>
          </Empty>
        ) : (
          <Empty icon="calendar" title={show === "past" ? "No past events yet" : show === "upcoming" ? "Nothing coming up" : "No events yet"}>
            <p>{show === "past" ? "Events move here once their last day has gone." : "Mark an enquiry as won and its event appears here, or add one with New event."}</p>
          </Empty>
        )
      ) : show === "upcoming" ? (
        <ul className="ev-events">
          {items.map((e) => (
            <li key={e.id}>
              <EventCard e={e} today={today} />
            </li>
          ))}
        </ul>
      ) : (
        <>
          <Table rows={items} columns={columns} to={(e) => `/events/${e.id}`} caption={show === "past" ? "Past events" : "All events"} />
          <Pager total={list.data?.total ?? 0} limit={LIMIT} offset={offset} onChange={setOffset} />
        </>
      )}
      <RecordDialog entity="event" open={adding} onClose={() => setAdding(false)} exclude={["functions", "customer_id"]} intro="For events that didn't start as an enquiry. Add the functions (mehendi, sangeet, a conference day) on the event's page once it's saved." saveLabel="Add the event" onSaved={(r) => nav(`/events/${r.id}`)} />
    </>
  );
}

function EventCard({ e, today }: { e: Rec<Ev>; today: string }) {
  const d = e.data;
  const live = isOn(d.start, d.end, today);
  const fns = d.functions?.length ?? 0;
  return (
    <Link to={`/events/${e.id}`} className="ev-evcard" data-live={live || undefined}>
      <DateTile date={d.start} tone={live ? "live" : undefined} />
      <span className="ev-evcard__main">
        <span className="ev-evcard__top">
          <span className="ev-evcard__name">{d.name}</span>
          <span className="ev-when" data-live={live || undefined}>
            {countdown(d.start, d.end, today)}
          </span>
        </span>
        <span className="ev-evcard__sub">{[d.customer_name, typeLabel(d.type)].filter(Boolean).join(" · ")}</span>
        <span className="ev-evcard__sub">{[dateRange(d.start, d.end, today, true), d.venue || d.city, d.guests ? `${num(d.guests)} guests` : "", fns ? `${num(fns)} ${fns === 1 ? "function" : "functions"}` : ""].filter(Boolean).join(" · ")}</span>
        <span className="ev-evcard__status">
          <Status options={EVENT_STATUSES} value={d.status} />
        </span>
      </span>
    </Link>
  );
}
