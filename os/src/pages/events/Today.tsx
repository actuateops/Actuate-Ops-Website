// The planner's day: any event happening today with its run sheet and
// check-in, then what needs a reply, what's coming up and what money is
// due in the next two weeks.

import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { EVENT_STATUSES, ENQUIRY_STATUSES } from "../../../shared/entities.ts";
import { addDays, daysBetween, formatDate, formatTime } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { useApi, useList } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Badge, Button, ButtonLink, Card, Empty, ErrorNote, Loading, PageHead, Progress, Stat, StatGrid, Status } from "../../components/ui.tsx";
import { countdown, DateTile, dateRange, dueWords, followWords, localDay, lower1, RunTimeline, shortDate, sourceLabel, timeRange, typeLabel, useLocalNow, useVendorNames, type Enq, type Ev, type Run } from "./common.tsx";
import "./events.css";

interface TodayData {
  today: string;
  now: string;
  fresh: Rec<Enq>[];
  newCount: number;
  followUps: Rec<Enq>[];
  upcoming: Rec<Ev>[];
  happening: { event: Rec<Ev>; run: Rec<Run>[]; guests: { invited: number; yes: number; checkedIn: number } }[];
  paymentsDue: { id: string; number: string; party_name: string; due_date: string; amount: number; status: string; event_id: string }[];
  vendorDue: { id: string; vendor_name: string; service: string; due_on: string; owed: number; event_id: string }[];
}

export function Today() {
  const boot = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const q = useApi<TodayData>("/events/today", { refetchInterval: 60_000 });
  const today = q.data?.today ?? boot.today;
  const soon = useList("event", { from: addDays(today, 1), to: addDays(today, 45), not: "cancelled", limit: 1 }, can("events"));
  const live = (q.data?.happening.length ?? 0) > 0;
  const vendorName = useVendorNames(live && can("vendors"));
  const now = useLocalNow();
  const showMoney = can("billing");

  const head = (
    <PageHead
      title="Today"
      sub={`${formatDate(today, { weekday: true, long: true, noYear: true })}: what's on today, enquiries to answer${can("billing") ? " and money due in the next two weeks" : " and what's coming up"}.`}
      actions={
        can("enquiries", "edit") && (
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            New enquiry
          </Button>
        )
      }
    />
  );
  const dialog = <RecordDialog entity="enquiry" open={adding} onClose={() => setAdding(false)} exclude={["status", "lost_reason"]} onSaved={(r) => nav(`/enquiries/${r.id}`)} />;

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

  const d = q.data;
  const overdue = d.followUps.filter((e) => e.data.follow_up < today).length;
  const next = d.upcoming[0];
  const dueTotal = d.paymentsDue.reduce((s, p) => s + p.amount, 0);
  const drafts = d.paymentsDue.filter((p) => p.status === "draft").length;
  const late = d.paymentsDue.filter((p) => p.status !== "draft" && p.due_date && p.due_date < today).length;
  const latest = d.fresh[0];

  const stats: ReactNode[] = [
    <Stat key="new" label="New enquiries" value={num(d.newCount)} detail={latest ? `Latest: ${latest.data.name}` : "None waiting"} to="/enquiries" />,
    <Stat key="follow" label="Follow-ups due" value={num(d.followUps.length)} tone={overdue ? "warn" : undefined} detail={overdue ? `${num(overdue)} overdue` : d.followUps.length ? "All for today" : "Nothing to chase today"} />,
    <Stat key="soon" label="Events in the next 45 days" value={soon.data ? num(soon.data.total) : "…"} detail={next ? `Next: ${next.data.name}, ${lower1(countdown(next.data.start, next.data.end, today))}` : "Nothing booked yet"} to="/events" />,
  ];
  if (showMoney)
    stats.push(
      <Stat
        key="due"
        label="Due from customers"
        value={moneyShort(dueTotal)}
        tone={late ? "warn" : undefined}
        detail={d.paymentsDue.length ? `${plural(d.paymentsDue.length, "invoice")} in 14 days${late ? `, ${num(late)} overdue` : drafts ? `, ${num(drafts)} to issue` : ""}` : "Nothing due in 14 days"}
        to="/billing"
      />,
    );

  return (
    <>
      {head}
      {d.happening.map((h) => (
        <LiveEvent key={h.event.id} h={h} today={today} nowAt={now.date === today ? now.at : null} canTick={can("events", "edit")} canCheckin={can("guests")} vendorName={vendorName} />
      ))}
      <StatGrid count={stats.length}>{stats}</StatGrid>
      <div className="grid-2">
        <Card title="New enquiries" sub="The latest leads. Open one to reply, set a follow-up or make a proposal." actions={d.newCount > d.fresh.length && <ButtonLink to="/enquiries" size="small">See all {num(d.newCount)}</ButtonLink>}>
          {d.fresh.length ? (
            <ul className="list ev-list ev-list--stack">
              {d.fresh.map((e) => (
                <li key={e.id}>
                  <div className="list__main">
                    <Link className="list__title" to={`/enquiries/${e.id}`}>
                      {e.data.name}
                    </Link>
                    <span className="list__sub">{enquiryLine(e, today)}</span>
                  </div>
                  <span className="list__end">
                    <span className="muted small">{sinceWords(e, boot.tz, today)}</span>
                    {e.data.source && <Badge>{sourceLabel(e.data.source)}</Badge>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="spark" title="No new enquiries">
              <p>New ones from WhatsApp and your enquiry form land here, with the date, guests and budget picked out.</p>
            </Empty>
          )}
        </Card>
        <Card title="Follow-ups due" sub="Enquiries you planned to chase by today.">
          {d.followUps.length ? (
            <ul className="list ev-list ev-list--stack">
              {[...d.followUps]
                .sort((a, b) => a.data.follow_up.localeCompare(b.data.follow_up))
                .map((e) => (
                  <li key={e.id}>
                    <div className="list__main">
                      <Link className="list__title" to={`/enquiries/${e.id}`}>
                        {e.data.name}
                      </Link>
                      <span className="list__sub">{enquiryLine(e, today)}</span>
                    </div>
                    <span className="list__end">
                      <span className="ev-follow" data-due={e.data.follow_up < today ? "late" : "today"}>
                        {followWords(e.data.follow_up, today)}
                      </span>
                      <Status options={ENQUIRY_STATUSES} value={e.data.status} />
                    </span>
                  </li>
                ))}
            </ul>
          ) : (
            <Empty icon="clock" title="No follow-ups due">
              <p>Set a follow-up date on an enquiry and it shows here on the day.</p>
            </Empty>
          )}
        </Card>
        <Card title="Coming up" sub="Events in the next 45 days." actions={<ButtonLink to="/events" size="small">All events</ButtonLink>}>
          {d.upcoming.length ? (
            <ul className="list ev-list">
              {d.upcoming.map((e) => (
                <li key={e.id}>
                  <DateTile date={e.data.start} />
                  <div className="list__main">
                    <Link className="list__title" to={`/events/${e.id}`}>
                      {e.data.name}
                    </Link>
                    <span className="list__sub">{[dateRange(e.data.start, e.data.end, today), e.data.venue || e.data.city, e.data.guests ? `${num(e.data.guests)} guests` : ""].filter(Boolean).join(" · ")}</span>
                  </div>
                  <span className="list__end ev-stack-end">
                    <span className="ev-when">{countdown(e.data.start, e.data.end, today)}</span>
                    <Status options={EVENT_STATUSES} value={e.data.status} />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="calendar" title="Nothing in the next 45 days">
              <p>Mark an enquiry as won and its event appears here.</p>
            </Empty>
          )}
        </Card>
        {showMoney && <MoneyDue d={d} today={today} />}
      </div>
      {dialog}
    </>
  );
}

function enquiryLine(e: Rec<Enq>, today: string): string {
  const x = e.data;
  return [typeLabel(x.event_type), x.date ? shortDate(x.date, today) : "", x.guests ? `${num(x.guests)} guests` : "", x.budget ? `${moneyShort(x.budget)} budget` : ""].filter(Boolean).join(" · ");
}

function sinceWords(e: Rec<Enq>, tz: string, today: string): string {
  const day = localDay(e.created_at, tz);
  if (!day) return "";
  const n = daysBetween(day, today);
  return n <= 0 ? "Today" : n === 1 ? "Yesterday" : `${n} days ago`;
}

/**
 * Where today's functions stand by the clock: still to start, on now or
 * over. A function with no end time, or one that ends after midnight,
 * counts as running to the end of the day.
 */
function liveFlag(fns: { start?: string; end?: string }[], nowAt: string | null): { state: "later" | "on" | "over"; text: string } {
  const timed = fns.filter((f) => f.start);
  if (!nowAt || !timed.length) return { state: "on", text: "Happening today" };
  const time = nowAt.includes("T") ? nowAt.slice(11, 16) : nowAt;
  const first = timed.map((f) => f.start!).sort()[0]!;
  const last = timed.map((f) => (!f.end || f.end < f.start! ? "24:00" : f.end)).sort().at(-1)!;
  if (time < first) return { state: "later", text: `Starts at ${formatTime(first)}` };
  if (time >= last) return { state: "over", text: "Done for today" };
  return { state: "on", text: "Happening now" };
}

/** Today's event, big: the run sheet as it happens and guests at the door. */
function LiveEvent({ h, today, nowAt, canTick, canCheckin, vendorName }: { h: TodayData["happening"][number]; today: string; nowAt: string | null; canTick: boolean; canCheckin: boolean; vendorName: (id: string) => string }) {
  const e = h.event;
  const fns = (e.data.functions ?? []).filter((f) => f.date === today);
  const multi = !!e.data.end && e.data.end > e.data.start;
  const where = [e.data.venue || e.data.city, ...fns.map((f) => [f.name, timeRange(f.start, f.end)].filter(Boolean).join(" "))].filter(Boolean).join(" · ");
  const { yes, checkedIn, invited } = h.guests;
  const toCome = Math.max(0, yes - checkedIn);
  const flag = liveFlag(fns, nowAt);
  return (
    <section className="card ev-live" data-pad aria-labelledby={`live-${e.id}`}>
      <header className="ev-live__head">
        <div className="ev-live__titles">
          <p className="ev-live__flag" data-state={flag.state}>
            {flag.state === "on" && <span className="ev-pulse" aria-hidden="true" />}
            {flag.text}
            {multi ? `, ${lower1(countdown(e.data.start, e.data.end, today))}` : ""}
          </p>
          <h2 id={`live-${e.id}`} className="ev-live__title">
            Today: {e.data.name}
          </h2>
          {where && <p className="muted">{where}</p>}
        </div>
        <div className="ev-live__actions">
          {canCheckin && (
            <ButtonLink to={`/checkin/${e.id}`} variant="primary" icon="qr">
              Open check-in
            </ButtonLink>
          )}
          <ButtonLink to={`/events/${e.id}`} icon="arrowRight">
            Open the event
          </ButtonLink>
        </div>
      </header>
      <div className="ev-live__grid">
        <div className="ev-live__run">
          <h3 className="ev-label">Run sheet</h3>
          <RunTimeline
            items={h.run}
            nowAt={nowAt}
            editable={canTick}
            vendorName={vendorName}
            empty={
              <p className="muted">
                No run sheet for today yet. <Link to={`/events/${e.id}?tab=run`}>Add the timings</Link> so everyone knows what happens when.
              </p>
            }
          />
        </div>
        <aside className="ev-live__side" aria-label="Guests at the door">
          <h3 className="ev-label">Guests</h3>
          <p className="ev-bignum">
            <span className="ev-bignum__n">{num(checkedIn)}</span>
            <span className="ev-bignum__of">{yes ? `checked in, of ${plural(yes, "person", "people")} coming` : "checked in"}</span>
          </p>
          {yes > 0 && <Progress value={checkedIn} max={yes} label="Guests checked in" />}
          <p className="muted small">
            {yes ? (toCome ? `${plural(toCome, "person", "people")} still to arrive. ` : "Everyone who said yes is here. ") : ""}
            {plural(invited, "invitation")} on the list.
          </p>
          {canCheckin && <p className="muted small">At the door, open check-in on a phone to scan passes or find names.</p>}
        </aside>
      </div>
    </section>
  );
}

function MoneyDue({ d, today }: { d: TodayData; today: string }) {
  const customers = [...d.paymentsDue].sort((a, b) => (a.due_date || "").localeCompare(b.due_date || ""));
  const vendors = [...d.vendorDue].sort((a, b) => (a.due_on || "").localeCompare(b.due_on || ""));
  return (
    <Card title="Money due in the next 14 days" sub="From customers and to vendors, including anything overdue." actions={<ButtonLink to="/billing" size="small">Open Money</ButtonLink>}>
      <div className="ev-split">
        <section aria-labelledby="due-in">
          <h3 id="due-in" className="ev-label">
            From customers
          </h3>
          {customers.length ? (
            <ul className="list ev-list ev-list--stack">
              {customers.map((p) => {
                const draft = p.status === "draft";
                const lateNow = !draft && p.due_date && p.due_date < today;
                return (
                  <li key={p.id}>
                    <div className="list__main">
                      <Link className="list__title" to={`/billing/${p.id}`}>
                        {p.party_name}
                      </Link>
                      <span className="list__sub">{[draft ? "Draft" : p.number, p.due_date ? lower1(dueWords(p.due_date, today)) : ""].filter(Boolean).join(", ")}</span>
                    </div>
                    <span className="list__end">
                      {draft ? <Badge tone="neutral">To issue</Badge> : lateNow ? <Badge tone="bad">Overdue</Badge> : null}
                      <span className="num ev-amt">{money(p.amount)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted ev-emptyline">Nothing due from customers in the next 14 days.</p>
          )}
        </section>
        <section aria-labelledby="due-out">
          <h3 id="due-out" className="ev-label">
            To vendors
          </h3>
          {vendors.length ? (
            <ul className="list ev-list ev-list--stack">
              {vendors.map((b) => (
                <li key={b.id}>
                  <div className="list__main">
                    <Link className="list__title" to={`/events/${b.event_id}?tab=vendors`}>
                      {b.vendor_name}
                    </Link>
                    <span className="list__sub">{[b.service, b.due_on ? lower1(dueWords(b.due_on, today)) : ""].filter(Boolean).join(", ")}</span>
                  </div>
                  <span className="list__end">
                    {b.due_on && b.due_on < today && <Badge tone="bad">Overdue</Badge>}
                    <span className="num ev-amt">{money(b.owed)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted ev-emptyline">No vendor balances due in the next 14 days.</p>
          )}
        </section>
      </div>
    </Card>
  );
}
