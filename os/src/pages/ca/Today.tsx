// Today: the firm's morning. What falls due this week and what's already
// late, returns waiting for a partner, documents that failed a check,
// notices with reply dates, signatures about to lapse and fees still owed.
// Anything on the signed-in person is marked "Yours".

import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { COMPLIANCE_STATUSES } from "../../../shared/entities.ts";
import { daysBetween, formatDate } from "../../../shared/dates.ts";
import { money, num, plural } from "../../../shared/format.ts";
import { patch } from "../../lib/api.ts";
import { useApi } from "../../lib/data.ts";
import { useBoot, useCan, useIsAdmin } from "../../app/boot.tsx";
import { Icon } from "../../components/Icons.tsx";
import { Badge, Button, Card, Empty, ErrorNote, Loading, PageHead, Segmented, Stat, StatGrid, Status } from "../../components/ui.tsx";
import { DaysLeft, Who, dayLabel, daysWord, groupBy, labelOf, shortDate, useRun, type Comp, type Dsc, type Notice } from "./common.tsx";

interface TodayData {
  today: string;
  dueSoon: Rec<Comp>[];
  overdue: Rec<Comp>[];
  review: Rec<Comp>[];
  mine: Rec<Comp>[];
  docs: { needsReview: number; new: number; byClient: { client_id: string; client_name: string; n: number }[] };
  notices: Rec<Notice>[];
  dsc: Rec<Dsc>[];
  unpaid: { count: number; total: number };
  waiting: number;
  clients: number;
}

const PER_DAY = 6;
const OVERDUE_SHOWN = 8;

export function Today() {
  const boot = useBoot();
  const can = useCan();
  const q = useApi<TodayData>("/ca/today");
  const head = <PageHead title="Today" sub={`${formatDate(boot.today, { weekday: true, long: true })}. What's due this week, what's late and what's waiting for the firm.`} />;
  if (q.isLoading) return (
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
  const waitingSoon = d.dueSoon.filter((x) => x.data.status === "waiting").length;
  return (
    <>
      {head}
      <StatGrid count={4}>
        <Stat label="Due in the next 7 days" value={num(d.dueSoon.length)} detail={waitingSoon ? `${num(waitingSoon)} waiting on the client` : "None waiting on clients"} to={can("compliance") ? "/compliance" : undefined} />
        <Stat label="Overdue" value={num(d.overdue.length)} tone={d.overdue.length ? "bad" : undefined} detail={d.overdue.length ? "Past the due date, not filed" : "Nothing is late"} to={can("compliance") ? "/compliance" : undefined} />
        <Stat label="Documents to check" value={num(d.docs.needsReview)} detail={d.docs.new ? `${num(d.docs.new)} more being read` : "Read and waiting for a person"} to={can("documents") ? "/documents" : undefined} />
        <Stat label="For partner review" value={num(d.review.length)} detail="Waiting for a partner to sign off" to={can("compliance") ? `/compliance?status=review${d.review[0] ? `&month=${d.review[0].data.due.slice(0, 7)}` : ""}` : undefined} />
      </StatGrid>
      <div className="grid-3">
        <div className="ca-stack">
          <DueThisWeek d={d} />
          <Overdue d={d} />
          {d.review.length > 0 && <ForReview d={d} />}
        </div>
        <div className="ca-stack">
          {can("documents") && <DocsByClient d={d} />}
          {can("notices") && <Notices d={d} />}
          {can("dsc") && <Signatures d={d} />}
          {can("billing") && <Fees d={d} />}
        </div>
      </div>
    </>
  );
}

function DueRow({ r, meId, today, late }: { r: Rec<Comp>; meId: string; today: string; late?: boolean }) {
  const x = r.data;
  const mine = !!meId && x.assignee === meId;
  return (
    <li data-mine={mine || undefined}>
      <div className="list__main">
        <Link to={`/clients/${x.client_id}`} className="list__title">
          {x.client_name}
        </Link>
        <span className="list__sub">
          {x.form}, {x.period}
          {late ? `. Was due ${shortDate(x.due, today)}` : ""}
        </span>
      </div>
      <div className="list__end">
        {late && <Badge tone="bad">{daysWord(daysBetween(today, x.due), "late")}</Badge>}
        <Who id={x.assignee} mine={mine} />
        <Status options={COMPLIANCE_STATUSES} value={x.status} />
      </div>
    </li>
  );
}

function DueThisWeek({ d }: { d: TodayData }) {
  const boot = useBoot();
  const can = useCan();
  const meId = boot.me?.id ?? "";
  const [show, setShow] = useState<"all" | "mine">("all");
  const mine = d.dueSoon.filter((x) => x.data.assignee === meId);
  const rows = show === "mine" ? mine : d.dueSoon;
  const days = groupBy(rows, (x) => x.data.due);
  return (
    <Card
      title="Due this week"
      sub="Returns and payments due in the next 7 days, by date."
      actions={
        <Segmented
          label="Whose"
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "Everyone", count: d.dueSoon.length },
            { value: "mine", label: "Yours", count: mine.length },
          ]}
        />
      }
    >
      {days.length ? (
        days.map(([due, items]) => (
          <section key={due} className="ca-daygroup" aria-label={dayLabel(due, d.today)}>
            <h3 className="ca-day">
              <span>{dayLabel(due, d.today)}</span>
              <span className="ca-day__count">{plural(items.length, "item")}</span>
            </h3>
            <ul className="list ca-list">
              {items.slice(0, PER_DAY).map((r) => (
                <DueRow key={r.id} r={r} meId={meId} today={d.today} />
              ))}
            </ul>
            {items.length > PER_DAY && can("compliance") && (
              <Link className="ca-more" to={`/compliance?month=${due.slice(0, 7)}`}>
                {plural(items.length - PER_DAY, "more item")} due that day in the calendar
              </Link>
            )}
          </section>
        ))
      ) : (
        <Empty icon="calendar" title={show === "mine" ? "Nothing of yours is due this week" : "Nothing is due in the next 7 days"}>
          <p>{show === "mine" ? "Switch to Everyone to see the rest of the firm's week." : "The compliance calendar shows the rest of the month."}</p>
        </Empty>
      )}
    </Card>
  );
}

function Overdue({ d }: { d: TodayData }) {
  const boot = useBoot();
  const can = useCan();
  const meId = boot.me?.id ?? "";
  return (
    <Card title="Overdue" sub="Past the due date and not yet filed, oldest first.">
      {d.overdue.length ? (
        <>
          <ul className="list ca-list">
            {d.overdue.slice(0, OVERDUE_SHOWN).map((r) => (
              <DueRow key={r.id} r={r} meId={meId} today={d.today} late />
            ))}
          </ul>
          {d.overdue.length > OVERDUE_SHOWN && can("compliance") && (
            <Link className="ca-more" to="/compliance">
              {plural(d.overdue.length - OVERDUE_SHOWN, "more overdue item")} in the calendar
            </Link>
          )}
        </>
      ) : (
        <Empty icon="check" title="Nothing is overdue">
          <p>Every return due so far has been filed or marked not needed.</p>
        </Empty>
      )}
    </Card>
  );
}

function ForReview({ d }: { d: TodayData }) {
  const admin = useIsAdmin();
  const { run, busy } = useRun();
  return (
    <Card title={admin ? "Waiting for your sign-off" : "Waiting for a partner"} sub={admin ? "Prepared by the team. Sign off, then anyone can mark them as filed." : "Prepared and sent for partner review."}>
      <ul className="list ca-list">
        {d.review.map((r) => (
          <li key={r.id}>
            <div className="list__main">
              <Link to={`/clients/${r.data.client_id}`} className="list__title">
                {r.data.client_name}
              </Link>
              <span className="list__sub">
                {r.data.form}, {r.data.period}. Due {shortDate(r.data.due, d.today)}
              </span>
            </div>
            <div className="list__end">
              <Who id={r.data.assignee} />
              {admin ? (
                <Button size="small" icon="check" busy={busy(r.id)} onClick={() => void run(r.id, () => patch(`/r/compliance/${r.id}`, { status: "approved" }), `Signed off: ${r.data.form} for ${r.data.client_name}`)}>
                  Sign off
                </Button>
              ) : (
                <Status options={COMPLIANCE_STATUSES} value={r.data.status} />
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DocsByClient({ d }: { d: TodayData }) {
  return (
    <Card title="Documents to check" sub="Read, checked and waiting for a person, by client.">
      {d.docs.byClient.length ? (
        <>
          <ul className="list ca-list ca-list--tight">
            {d.docs.byClient.map((c) => (
              <li key={c.client_id}>
                <div className="list__main">
                  <Link to={`/documents?client=${c.client_id}`} className="list__title">
                    {c.client_name}
                  </Link>
                </div>
                <div className="list__end">
                  <Badge tone="warn">{plural(c.n, "document")}</Badge>
                </div>
              </li>
            ))}
          </ul>
          <CardLink to="/documents">Open all documents to check</CardLink>
        </>
      ) : (
        <Empty icon="file" title="Nothing to check">
          <p>{d.docs.new ? `${plural(d.docs.new, "document")} just came in and ${d.docs.new === 1 ? "is" : "are"} being read.` : "Bills clients send land here once they're read and checked."}</p>
        </Empty>
      )}
    </Card>
  );
}

function Notices({ d }: { d: TodayData }) {
  return (
    <Card title="Notices to answer" sub="Open notices by reply date.">
      {d.notices.length ? (
        <ul className="list ca-list">
          {d.notices.map((n) => (
            <li key={n.id}>
              <div className="list__main">
                <Link to={`/notices/${n.id}`} className="list__title">
                  {n.data.form || "Notice"}
                </Link>
                <span className="list__sub">
                  {n.data.client_name}
                  {n.data.due_on ? `. Reply by ${shortDate(n.data.due_on, d.today)}` : ""}
                  {n.data.demand ? `. Demand ${money(n.data.demand)}` : ""}
                </span>
              </div>
              <div className="list__end">{n.data.due_on ? <DaysLeft date={n.data.due_on} today={d.today} within={7} /> : <Badge>No reply date</Badge>}</div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="alert" title="No notices to answer">
          <p>Add a notice when one arrives, and paste its text to get a summary.</p>
        </Empty>
      )}
      <CardLink to="/notices">All notices</CardLink>
    </Card>
  );
}

/** A quiet link at the foot of a card, to the page with the rest. */
function CardLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="ca-card-link">
      {children}
      <Icon name="arrowRight" />
    </Link>
  );
}

function Signatures({ d }: { d: TodayData }) {
  return (
    <Card title="DSCs expiring soon" sub="Digital signatures that lapse in the next 30 days, or already have.">
      {d.dsc.length ? (
        <ul className="list ca-list">
          {d.dsc.map((s) => (
            <li key={s.id}>
              <div className="list__main">
                <span className="list__title">{s.data.holder}</span>
                <span className="list__sub">
                  {s.data.client_name}. {daysBetween(d.today, s.data.expires_on) < 0 ? "Expired" : "Expires"} {shortDate(s.data.expires_on, d.today)}
                  {s.data.location ? `. ${labelOf("dsc", "location", s.data.location)}` : ""}
                </span>
              </div>
              <div className="list__end">
                <DaysLeft date={s.data.expires_on} today={d.today} within={30} past="expired" />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="key" title="No signatures expiring">
          <p>Nothing lapses in the next 30 days.</p>
        </Empty>
      )}
      <CardLink to="/dsc">The DSC register</CardLink>
    </Card>
  );
}

function Fees({ d }: { d: TodayData }) {
  return (
    <Card title="Fees outstanding" sub="Issued fee invoices not yet paid in full.">
      <p className="ca-big">{money(d.unpaid.total)}</p>
      <p className="muted">{d.unpaid.count ? `Across ${plural(d.unpaid.count, "invoice")}.` : "Every issued invoice is paid."}</p>
      <CardLink to="/billing">Open billing</CardLink>
    </Card>
  );
}
