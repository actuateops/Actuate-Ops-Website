// Studio OS's Today: what's waiting for the team, from GET /api/studio/today
// (worker/products/studio/today.ts). Only counts the data gives, and only
// what the role may see; when nothing is waiting it says so and where to
// go next. The dashboard (task 19) adds the client work.
import type { ReactNode } from "react";
import { formatDate } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { useApi } from "../../lib/data.ts";
import { ButtonLink, Empty, ErrorNote, Loading, PageHead, Stat, StatGrid } from "../../components/ui.tsx";
/** The answer of GET /api/studio/today: null for what the role can't see. */
interface TodayData {
  today: string;
  queue: { open: number; urgent: number } | null;
  unread: number | null;
  billing: { open_invoices: number; outstanding: number; collected: number; week: { payments: number; amount: number } } | null;
}
/** "a, b and c". */
const inWords = (parts: string[]) => (parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);
export function Today() {
  const boot = useBoot();
  const can = useCan();
  const q = useApi<TodayData>("/studio/today", { refetchInterval: 60_000 });
  const today = q.data?.today ?? boot.today;
  const head = <PageHead title="Today" sub={`${formatDate(today, { weekday: true, long: true, noYear: true })}: what's waiting for your team right now.`} />;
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
  const { queue, unread, billing } = q.data;
  const stats: ReactNode[] = [];
  if (queue) stats.push(<Stat key="queue" label="Needs a person" value={num(queue.open)} tone={queue.urgent ? "warn" : undefined} detail={queue.urgent ? `${num(queue.urgent)} urgent` : queue.open ? "Nothing urgent" : "Nothing waiting"} to="/queue" />);
  if (unread !== null) stats.push(<Stat key="unread" label="Unread WhatsApp chats" value={num(unread)} detail={unread ? "Open WhatsApp to reply" : "All read"} to="/messages" />);
  if (billing) {
    stats.push(<Stat key="due" label="Still to collect" value={moneyShort(billing.outstanding)} detail={billing.open_invoices ? `On ${plural(billing.open_invoices, "invoice")}` : "Nothing outstanding"} to="/billing" />);
    stats.push(<Stat key="paid" label="Collected today" value={moneyShort(billing.collected)} detail={billing.week.payments ? `${money(billing.week.amount)} in the last 7 days` : "No payments in the last 7 days"} to="/billing" />);
  }
  const waiting = !!queue?.open || !!unread || !!billing?.open_invoices || !!billing?.collected || !!billing?.week.payments;
  if (!waiting) {
    const kinds = [queue && "Messages that need a person", unread !== null && "unread WhatsApp chats", billing && "invoices still to be paid"].filter((x): x is string => !!x);
    const action = can("messages") ? (
      <ButtonLink to="/messages" icon="chat">
        Open WhatsApp
      </ButtonLink>
    ) : can("billing") ? (
      <ButtonLink to="/billing" icon="receipt">
        Open Billing
      </ButtonLink>
    ) : undefined;
    return (
      <>
        {head}
        <Empty icon="check" title="Nothing is waiting for your team" action={action}>
          {kinds.length > 0 && <p>{inWords(kinds)} show here as soon as there are any.</p>}
          {boot.demo && can("messages") && <p>On this demo, write in as a client with the simulator on the WhatsApp page, and the message waits here for a person.</p>}
        </Empty>
      </>
    );
  }
  return (
    <>
      {head}
      <StatGrid count={stats.length}>{stats}</StatGrid>
    </>
  );
}
