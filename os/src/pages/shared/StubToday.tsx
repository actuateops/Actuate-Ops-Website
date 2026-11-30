// Today for a product whose own pages are still being built (its
// product.tsx routes "" here): what's waiting for a person, unread chats
// and the day's money from GET /api/<id>/today, and where to start in the
// shared back office. A product replaces it with its own Today.

import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatDate } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { ApiError } from "../../lib/api.ts";
import { useApi } from "../../lib/data.ts";
import { useBoot, useCan, useIsAdmin, useProduct } from "../../app/boot.tsx";
import { Card, ErrorNote, Loading, Note, PageHead, Stat, StatGrid } from "../../components/ui.tsx";
import { Icon } from "../../components/Icons.tsx";

interface StubTodayData {
  today: string;
  queue: { open: number; urgent: number };
  unread: number;
  collected: number;
  open_invoices: number;
  outstanding: number;
  week: { payments: number; amount: number };
  /** Clinic products: appointments today. */
  appointments?: number;
}

export function StubToday() {
  const boot = useBoot();
  const p = useProduct();
  const can = useCan();
  const admin = useIsAdmin();
  const q = useApi<StubTodayData>(`/${p.id}/today`, { refetchInterval: 60_000 });
  const today = q.data?.today ?? boot.today;
  const label = (module: string, fallback: string) => p.nav.find((n) => n.module === module)?.label ?? fallback;
  const head = <PageHead title="Today" sub={`${formatDate(today, { weekday: true, long: true, noYear: true })}: what's waiting for a person and the day's money.`} />;

  if (q.isLoading)
    return (
      <>
        {head}
        <Loading />
      </>
    );
  // A product without a Today API yet (or one nobody registered) still gets the way in, without the numbers.
  const missing = q.error instanceof ApiError && q.error.status === 404;
  if ((q.error && !missing) || (!q.data && !missing))
    return (
      <>
        {head}
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );

  const stats: ReactNode[] = [];
  const d = q.data;
  if (d) {
    if (d.appointments !== undefined && can("calendar"))
      stats.push(<Stat key="appts" label="Appointments today" value={num(d.appointments)} detail={d.appointments ? "Open the calendar for the day" : "Nothing booked today"} to="/calendar" />);
    if (can("queue"))
      stats.push(<Stat key="queue" label={label("queue", "Needs a person")} value={num(d.queue.open)} tone={d.queue.urgent ? "warn" : undefined} detail={d.queue.urgent ? `${num(d.queue.urgent)} urgent` : d.queue.open ? "Nothing urgent" : "Nothing waiting"} to="/queue" />);
    if (can("messages")) stats.push(<Stat key="unread" label="Unread WhatsApp messages" value={num(d.unread)} detail={d.unread ? "Open WhatsApp to reply" : "All read"} to="/messages" />);
    if (can("billing")) {
      stats.push(<Stat key="paid" label="Collected today" value={moneyShort(d.collected)} detail={d.week.payments ? `${money(d.week.amount)} in the last 7 days` : "No payments in the last 7 days"} to="/billing" />);
      stats.push(<Stat key="due" label="Still to collect" value={moneyShort(d.outstanding)} detail={d.open_invoices ? `On ${plural(d.open_invoices, "invoice")}` : "Nothing outstanding"} to="/billing" />);
    }
  }

  const places: [string, string, string, boolean][] = [
    ["/queue", label("queue", "Needs a person"), "Replies drafted on WhatsApp and urgent messages, waiting for someone to approve, edit or answer them.", can("queue")],
    ["/messages", label("messages", "WhatsApp"), boot.whatsapp.connected ? `Every chat with your ${p.customer.many} in one place.` : `Every chat with your ${p.customer.many}. WhatsApp isn't connected yet, so the simulator there plays the ${p.customer.one}'s side.`, can("messages")],
    ["/billing", label("billing", "Billing"), "Make an invoice, take payment by UPI, cash or card, and send the receipt link on WhatsApp.", can("billing")],
    ["/settings/team", "Team", `Add the people who'll use ${p.name} and choose each one's role.`, admin],
    ["/settings", "Settings", "Your brand, business details, how much the assistant does on its own, and message wording.", admin],
  ];

  return (
    <>
      {head}
      <Note>
        {p.name}'s own pages are still being built. Until they're ready, Today shows what's waiting and the day's money, and the rest of the back office in the menu works as it will.
      </Note>
      {stats.length > 0 && <StatGrid count={stats.length}>{stats}</StatGrid>}
      <Card title="Where to start" sub="Each part of the back office, and what it's for.">
        <ul className="list">
          {places
            .filter(([, , , show]) => show)
            .map(([to, name, why]) => (
              <li key={to}>
                <div className="list__main">
                  <Link to={to} className="list__title">
                    {name}
                    <Icon name="arrowRight" />
                  </Link>
                  <span className="list__sub">{why}</span>
                </div>
              </li>
            ))}
        </ul>
      </Card>
    </>
  );
}
