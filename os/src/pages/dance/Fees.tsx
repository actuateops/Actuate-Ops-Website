// Fees: the month's fee run (what it will bill, running it, and what's
// issued, paid and overdue), reminders to families who are late, a
// family's monthly quote with the sibling discount, and the fee plans.
// The tab and month are in the address (?tab=overdue, ?month=2026-12).

import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { addMonths, formatMonth } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { EntityList } from "../../components/EntityList.tsx";
import { IconButton } from "../../components/IconButton.tsx";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Tabs } from "../../components/Tabs.tsx";
import { Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, CopyButton, Empty, ErrorNote, Explained, Loading, More, Note, PageHead, Segmented, Stat, StatGrid, Status, Table, type Column } from "../../components/ui.tsx";
import { Confirm, Count, labelOf, NumberInput, shortDate, statusesOf, useLookups, useTabInView, type Amount, type InvoiceRow } from "./common.tsx";

interface FeeLine {
  enrolment_id: string;
  student_id: string;
  student: string;
  plan: string;
  desc: string;
  qty: number;
  rate: number;
  discount: number;
  amount: number;
  sibling: boolean;
  state: "new" | "billed" | "draft";
}

interface FeesData {
  month: string;
  month_label: string;
  invoice_day: number;
  due_day: number;
  reminders: number[];
  preview: FeeLine[];
  to_bill: number;
  totals: { billed: number; drafts: number; collected: number; outstanding: number; overdue: number };
  invoices: (InvoiceRow & { student_id: string; billed_to: string; phone: string; days_late: number })[];
  overdue: (InvoiceRow & { student_id: string; billed_to: string; phone: string; days_late: number })[];
}

interface Quote {
  /** batch: the batch each is priced on; likely: no style was chosen, so it's the batch with the most dancers their age. */
  lines: { label: string; age: number | null; plan: string; batch: string; likely: boolean; price: Amount; discount: Amount | null; amount: Amount }[];
  monthly: Amount;
  registration: Amount;
  registration_note: string;
  first_free: boolean;
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;
const andList = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function Fees() {
  const boot = useBoot();
  const [params, setParams] = useSearchParams();
  const thisMonth = boot.today.slice(0, 7);
  const askedMonth = params.get("month");
  const month = askedMonth && MONTH.test(askedMonth) ? askedMonth : thisMonth;
  const q = useApi<FeesData>(`/dance/fees?month=${month}`, { placeholderData: (p) => p });
  const tabId = ["overdue", "quote", "plans"].includes(params.get("tab") ?? "") ? params.get("tab")! : "month";
  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  const head = <PageHead title="Fees" sub="The month's fee invoices: what the fee run will bill, what's issued, paid and overdue, reminders, and what a family would pay." />;
  const tabs = useTabInView(q.data ? tabId : "");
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
  return (
    <>
      {head}
      <div ref={tabs}>
        <Tabs
          label="Fees"
          value={tabId}
          onChange={(t) => set({ tab: t === "month" ? null : t })}
          tabs={[
            { id: "month", label: "The month", panel: <MonthTab d={d} month={month} thisMonth={thisMonth} onMonth={(m) => set({ month: m === thisMonth ? null : m })} /> },
            { id: "overdue", label: <>Overdue <Count n={d.overdue.length} /></>, panel: <OverdueTab d={d} /> },
            { id: "quote", label: "Family quote", panel: <QuoteTab /> },
            { id: "plans", label: "Fee plans", panel: <PlansTab /> },
          ]}
        />
      </div>
    </>
  );
}

// ---------- The month ----------

function MonthTab({ d, month, thisMonth, onMonth }: { d: FeesData; month: string; thisMonth: string; onMonth: (m: string) => void }) {
  const { today } = useBoot();
  const [show, setShow] = useState<"all" | "due" | "paid">("all");
  const monthName = formatMonth(month).split(" ")[0]!;
  const t = d.totals;
  const invoices = d.invoices.filter((i) => (show === "due" ? i.due > 0 : show === "paid" ? i.status === "paid" : true));
  const cols: Column<FeesData["invoices"][number]>[] = [
    { key: "to", label: "Billed to", render: (i) => i.billed_to },
    { key: "number", label: "Invoice", render: (i) => (i.number ? <InvoiceNo id={i.id} number={i.number} /> : <span className="muted">Draft</span>) },
    { key: "for", label: "For", render: (i) => i.label, wide: true },
    { key: "due_date", label: "Due", render: (i) => shortDate(i.due_date ?? "", today), wide: true },
    { key: "total", label: "Amount", align: "end", render: (i) => <span className="num">{money(i.total)}</span> },
    { key: "left", label: "Still to pay", align: "end", render: (i) => (i.due ? <span className="num dn-due-amt">{money(i.due)}</span> : <span className="muted">Nothing</span>) },
    { key: "status", label: "Status", render: (i) => <Status options={statusesOf("invoice")} value={i.status} /> },
  ];
  return (
    <div className="dn-stackgap">
      <div className="dn-monthbar">
        <IconButton icon="chevronLeft" label="The month before" delay={800} onClick={() => onMonth(addMonths(`${month}-01`, -1).slice(0, 7))} />
        <Button onClick={() => onMonth(thisMonth)} disabled={month === thisMonth}>
          This month
        </Button>
        <IconButton icon="chevronRight" label="The month after" delay={800} onClick={() => onMonth(addMonths(`${month}-01`, 1).slice(0, 7))} />
        <h2 className="dn-weekbar__title" aria-live="polite">
          {d.month_label}
          {month === thisMonth && <Badge tone="brand">This month</Badge>}
        </h2>
      </div>
      <StatGrid count={4}>
        <Stat label={`Billed for ${monthName}`} value={moneyShort(t.billed)} detail={t.drafts ? `${plural(t.drafts, "draft")} to issue on the ${ordinal(d.invoice_day)}` : `${plural(d.invoices.filter((i) => i.status !== "draft").length, "invoice")}`} />
        <Stat label="Collected" value={moneyShort(t.collected)} tone={t.collected ? "good" : undefined} detail={t.billed ? `${Math.round((t.collected / Math.max(1, t.billed)) * 100)}% of what's billed` : "Nothing billed yet"} />
        <Stat label="Still to pay" value={moneyShort(t.outstanding)} detail={`On ${plural(d.invoices.filter((i) => i.due > 0).length, "invoice")} for ${monthName}`} />
        <Stat label="Overdue, any month" value={moneyShort(t.overdue)} tone={t.overdue ? "warn" : undefined} detail={d.overdue.length ? `${plural(d.overdue.length, "family invoice")} past the due date` : "Nothing overdue"} to="/fees?tab=overdue" />
      </StatGrid>
      <RunCard d={d} month={month} thisMonth={thisMonth} onMonth={onMonth} />
      <Card
        title={`Invoices for ${monthName}`}
        sub="Fees, costumes and exam fees billed to families this month. Open one to record a payment or send it."
        pad={false}
        className="dn-tablecard"
        actions={
          d.invoices.length > 0 && (
            <Segmented<"all" | "due" | "paid">
              label="Show"
              value={show}
              onChange={setShow}
              options={[
                { value: "all", label: "All", count: d.invoices.length },
                { value: "due", label: "To pay", count: d.invoices.filter((i) => i.due > 0).length },
                { value: "paid", label: "Paid", count: d.invoices.filter((i) => i.status === "paid").length },
              ]}
            />
          )
        }
      >
        <Table
          rows={invoices}
          columns={cols}
          to={(i) => `/billing/${i.id}`}
          caption={`Invoices for ${monthName}`}
          empty={
            <Empty icon="receipt" title={d.invoices.length ? "None to show" : `No invoices for ${monthName} yet`}>
              <p>{d.invoices.length ? "Choose All to see every invoice this month." : `The fee run makes one for each enrolment on the ${ordinal(d.invoice_day)}; run it now from the card above.`}</p>
            </Empty>
          }
        />
      </Card>
    </div>
  );
}

function InvoiceNo({ id, number }: { id: string; number: string }) {
  return (
    <span className="dn-numcode" onClick={(e) => e.stopPropagation()}>
      <Link to={`/billing/${id}`} className="dn-numcode__link">
        {number}
      </Link>
      <CopyButton value={number} label={`Copy ${number}`} />
    </span>
  );
}

/** The fee run: what it will bill for the month, and running it now. */
function RunCard({ d, month, thisMonth, onMonth }: { d: FeesData; month: string; thisMonth: string; onMonth: (m: string) => void }) {
  const can = useCan();
  const toast = useToast();
  const [send, setSend] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const run = useAction((b: { month: string; send: boolean }) => post<{ created: number; issued: number; skipped: number; total: number; sent: number }>("/dance/fees/run", b));
  const monthName = formatMonth(month).split(" ")[0]!;
  const nextMonth = addMonths(`${thisMonth}-01`, 1).slice(0, 7);
  const fresh = d.preview.filter((l) => l.state === "new");
  const done = d.preview.filter((l) => l.state !== "new");
  const total = fresh.reduce((t, l) => t + l.amount, 0);
  const later = month > thisMonth;
  const allowed = month <= addMonths(`${thisMonth}-01`, 1).slice(0, 7) && month >= addMonths(`${thisMonth}-01`, -2).slice(0, 7);
  const edit = can("fees", "edit");
  const why = later
    ? `Makes ${monthName}'s invoices now as drafts, so you can check them. They're numbered and sent on the ${ordinal(d.invoice_day)}.`
    : `Makes one invoice for each enrolment not billed for ${monthName} yet${send ? " and sends each family theirs on WhatsApp with a UPI link" : ""}. It also runs on its own at 8 am on the ${ordinal(d.invoice_day)}. Anything already billed is skipped, so it's safe to run twice.`;
  const cols: Column<FeeLine & { id: string }>[] = [
    { key: "student", label: "Student", render: (l) => <Link to={`/students/${l.student_id}`} className="table__link">{l.student}</Link> },
    { key: "desc", label: "What", render: (l) => l.desc, wide: true },
    { key: "discount", label: "Discount", align: "end", render: (l) => (l.discount ? <span className="num">{money(l.discount)}{l.sibling ? " sibling" : ""}</span> : <span className="muted">None</span>), wide: true },
    { key: "amount", label: "Amount", align: "end", render: (l) => <span className="num">{money(l.amount)}</span> },
    { key: "state", label: "", render: (l) => <Badge tone={l.state === "new" ? "warn" : l.state === "draft" ? "neutral" : "good"}>{l.state === "new" ? "To bill" : l.state === "draft" ? "Draft" : "Billed"}</Badge> },
  ];
  const rows = (ls: FeeLine[]) => ls.map((l) => ({ ...l, id: `${l.enrolment_id}|${l.desc}` }));
  return (
    <Card title={`The fee run for ${monthName}`} sub={`Monthly fees are billed on the ${ordinal(d.invoice_day)} and due by the ${ordinal(d.due_day)}. Reminders go ${andList(d.reminders.map((n) => (n === 1 ? "1 day" : `${n} days`)))} after the due date.`}>
      {fresh.length ? (
        <p className="dn-runline">
          <span className="dn-big num">{num(fresh.length)}</span> {fresh.length === 1 ? "enrolment" : "enrolments"} to bill for {monthName}, <span className="num">{money(total)}</span> in all.
          {done.length ? ` ${num(done.length)} already billed.` : ""}
        </p>
      ) : (
        <Note tone={d.preview.length ? "good" : "neutral"} icon={d.preview.length ? "check" : undefined}>
          {d.preview.length ? `Everything for ${monthName} is billed: ${plural(done.length, "enrolment")}.` : `No enrolments to bill for ${monthName}. Enrol students on a fee plan from their page.`}
        </Note>
      )}
      {!fresh.length && month === thisMonth && edit && (
        <div className="dn-nextrun">
          <p className="muted small">
            {formatMonth(nextMonth).split(" ")[0]}'s fees are billed on the {ordinal(d.invoice_day)} at 8 am and sent on WhatsApp. To check them first, make the drafts now.
          </p>
          <Button size="small" icon="arrowRight" onClick={() => onMonth(nextMonth)}>
            Open {formatMonth(nextMonth).split(" ")[0]}
          </Button>
        </div>
      )}
      {edit && fresh.length > 0 && allowed && (
        <div className="dn-runbox">
          {!later && (
            <label className="check">
              <input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} />
              <span>Send each family their invoice on WhatsApp</span>
            </label>
          )}
          <Explained why={why}>
            {(db) => (
              <Button variant="primary" icon="receipt" aria-describedby={db} onClick={() => setConfirm(true)}>
                {later ? `Make ${monthName}'s drafts` : `Bill ${plural(fresh.length, "enrolment")} for ${monthName}`}
              </Button>
            )}
          </Explained>
        </div>
      )}
      {edit && fresh.length > 0 && !allowed && <p className="muted small">Fee runs are for this month, next month or the two months before.</p>}
      {fresh.length > 0 && (
        <div className="dn-tablebox">
          <Table rows={rows(fresh)} columns={cols} caption={`To bill for ${monthName}`} />
        </div>
      )}
      {done.length > 0 && (
        <More label={`Already billed for ${monthName} (${num(done.length)})`}>
          <div className="dn-tablebox">
            <Table rows={rows(done)} columns={cols} caption={`Already billed for ${monthName}`} />
          </div>
        </More>
      )}
      <Confirm
        open={confirm}
        onClose={() => setConfirm(false)}
        title={later ? `Make ${monthName}'s drafts?` : `Bill ${monthName}'s fees?`}
        confirmLabel={later ? "Make the drafts" : send ? "Bill and send" : "Bill them"}
        busy={run.isPending}
        onConfirm={async () => {
          try {
            const r = await run.mutateAsync({ month, send: later ? false : send });
            toast(later ? `${plural(r.created, "draft")} made for ${monthName}, ${money(r.total)}.` : `${plural(r.created + r.issued, "invoice")} made, ${money(r.total)}.${r.sent ? ` ${plural(r.sent, "family", "families")} sent theirs on WhatsApp.` : ""}`);
            setConfirm(false);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't run the fees.", "error");
          }
        }}
      >
        <p>
          {later
            ? `${plural(fresh.length, "draft invoice")} for ${monthName}, ${money(total)} in all. Nothing is sent until the ${ordinal(d.invoice_day)}.`
            : `${plural(fresh.length, "invoice")} for ${monthName}, ${money(total)} in all, issued today${send ? " and sent to each family on WhatsApp" : ". Nothing is sent: send them from Billing"}.`}
        </p>
      </Confirm>
    </Card>
  );
}

// ---------- Overdue ----------

function OverdueTab({ d }: { d: FeesData }) {
  const { today } = useBoot();
  const can = useCan();
  const toast = useToast();
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [asking, setAsking] = useState(false);
  const remind = useAction((ids: string[]) => post<{ sent: number }>("/dance/fees/remind", { invoice_ids: ids }));
  const all = d.overdue;
  const edit = can("fees", "edit");
  const total = all.reduce((t, i) => t + i.due, 0);
  const picked = all.filter((i) => chosen.has(i.id));
  const target = picked.length ? picked : all;
  const families = new Set(target.map((i) => i.phone || i.billed_to)).size;
  const toggle = (id: string) =>
    setChosen((c) => {
      const n = new Set(c);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const cols: Column<FeesData["overdue"][number]>[] = [
    ...(edit
      ? [
          {
            key: "pick",
            label: "Remind",
            width: "64px",
            render: (i: FeesData["overdue"][number]) => (
              <label className="dn-pick">
                <input type="checkbox" checked={chosen.has(i.id)} onChange={() => toggle(i.id)} />
                <span className="sr-only">Remind {i.billed_to} about {i.number}</span>
                {/* On a phone the rows are cards and the tick box leads each one, so it says what it's for. */}
                <span className="dn-pick__text" aria-hidden="true">
                  Remind
                </span>
              </label>
            ),
          },
        ]
      : []),
    { key: "to", label: "Billed to", render: (i) => <Link to={`/students/${i.student_id}`} className="table__link">{i.billed_to}</Link> },
    { key: "number", label: "Invoice", render: (i) => <InvoiceNo id={i.id} number={i.number} /> },
    { key: "for", label: "For", render: (i) => i.label, wide: true },
    { key: "due_date", label: "Was due", render: (i) => shortDate(i.due_date ?? "", today) },
    { key: "late", label: "Late by", align: "end", render: (i) => <span className="num">{plural(i.days_late, "day")}</span>, wide: true },
    { key: "left", label: "Still to pay", align: "end", render: (i) => <span className="num dn-due-amt">{money(i.due)}</span> },
  ];
  if (!all.length)
    return (
      <Empty icon="check" title="Nothing overdue">
        <p>Invoices still unpaid after their due date show here, with a way to remind the family.</p>
      </Empty>
    );
  return (
    <div className="dn-stackgap">
      <Card
        title="Overdue fees"
        sub={`${plural(all.length, "family invoice")} past the due date, ${money(total)} in all, oldest first. Reminders also go on their own ${andList(d.reminders.map((n) => (n === 1 ? "1 day" : `${n} days`)))} after the due date, at 10 am.`}
        pad={false}
        className="dn-tablecard"
      >
        {edit && (
          <div className="dn-cardbar">
            {/* Bordered, so its fixed width (the label changes to "Choose none") reads as a button, not an indent. */}
            <Button size="small" className="dn-fixbtn dn-fixbtn--small" onClick={() => setChosen(chosen.size === all.length ? new Set() : new Set(all.map((i) => i.id)))}>
              {chosen.size === all.length ? "Choose none" : "Choose all"}
            </Button>
            <Explained why="Sends each family one WhatsApp message with what's due and their UPI link. Tick families in the list to remind only them. Nobody gets the same reminder twice in a day.">
              {(db) => (
                <Button variant="primary" icon="send" size="small" className="dn-fixbtn" aria-describedby={db} onClick={() => setAsking(true)}>
                  {picked.length ? `Remind the ${plural(families, "family", "families")} chosen` : `Remind all ${plural(families, "family", "families")}`}
                </Button>
              )}
            </Explained>
          </div>
        )}
        {/* No row link: the tick box leads each row, the invoice number opens the invoice and the name opens the student. */}
        <Table rows={all} columns={cols} to={edit ? undefined : (i) => `/billing/${i.id}`} caption="Overdue fees" />
      </Card>
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        title={`Remind ${plural(families, "family", "families")} on WhatsApp?`}
        confirmLabel="Send the reminders"
        busy={remind.isPending}
        onConfirm={async () => {
          try {
            const r = await remind.mutateAsync(target.map((i) => i.id));
            toast(r.sent ? `Reminders sent to ${plural(r.sent, "family", "families")}` : "They've all been reminded today already");
            setChosen(new Set());
            setAsking(false);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't send the reminders.", "error");
          }
        }}
      >
        <p>
          {plural(target.length, "overdue invoice")}, {money(target.reduce((t, i) => t + i.due, 0))} in all. Each family gets one message with what's due and a UPI link to pay.
        </p>
      </Confirm>
    </div>
  );
}

// ---------- A family's quote ----------

function QuoteTab() {
  const lookups = useLookups();
  const [kids, setKids] = useState<{ age: number | null; style: string }[]>([
    { age: null, style: "" },
    { age: null, style: "" },
  ]);
  const [result, setResult] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const quote = useAction((k: { age: number | null; style: string }[]) => post<Quote>("/dance/fees/quote", { kids: k.map((x) => ({ age: x.age ?? undefined, style: x.style || undefined })) }));
  const pctOff = lookups.data?.fees?.sibling_pct;
  const styles = useMemo(() => (lookups.data?.styles ?? []).map((s) => ({ value: s.id, label: s.label })), [lookups.data]);
  return (
    <div className="dn-quotegrid">
      <Card title="What a family pays a month" sub={`For a parent asking about fees for more than one child. Add each dancer's age, and their style if they've chosen one. The second child on gets the ${pctOff ?? 10}% brother or sister discount where their plan allows it.`}>
        <ul className="dn-kids">
          {kids.map((k, i) => (
            <li key={i} className="dn-kid">
              <span className="dn-kid__n" aria-hidden="true">
                {i + 1}
              </span>
              <div className="field">
                <label htmlFor={`dn-q-age-${i}`} className="field__label">
                  Age
                </label>
                <NumberInput id={`dn-q-age-${i}`} value={k.age} min={2} max={90} onChange={(n) => setKids(kids.map((x, j) => (j === i ? { ...x, age: n } : x)))} />
              </div>
              <div className="field">
                <label htmlFor={`dn-q-style-${i}`} className="field__label">
                  Style
                </label>
                <Select id={`dn-q-style-${i}`} value={k.style} placeholder="Any style" options={styles} onChange={(s) => setKids(kids.map((x, j) => (j === i ? { ...x, style: s } : x)))} />
              </div>
              {kids.length > 1 && (
                <button type="button" className="icon-btn" aria-label={`Remove dancer ${i + 1}`} onClick={() => setKids(kids.filter((_, j) => j !== i))}>
                  <Icon name="close" />
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="dn-actions">
          {kids.length < 6 && (
            <Button size="small" variant="quiet" icon="plus" onClick={() => setKids([...kids, { age: null, style: "" }])}>
              Add a dancer
            </Button>
          )}
          <Button
            variant="primary"
            icon="rupee"
            busy={quote.isPending}
            onClick={async () => {
              setError(null);
              try {
                setResult(await quote.mutateAsync(kids));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Couldn't work it out.");
              }
            }}
          >
            Work out the fees
          </Button>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </Card>
      <Card title="The quote" sub="From the fee plans of the batches that fit each dancer.">
        {result ? (
          result.lines.length ? (
            <>
              <ul className="dn-quote">
                {result.lines.map((l, i) => (
                  <li key={i}>
                    <span className="dn-quote__who">
                      <span className="dn-quote__label">{l.label}</span>
                      <span className="muted small">
                        {l.batch ? `${l.batch}, on the ${l.plan} plan` : `The ${l.plan} plan`}
                        {l.discount ? `: ${l.price.label} less ${l.discount.label}` : ""}
                      </span>
                    </span>
                    <span className="num dn-quote__amt">{l.amount.label}</span>
                  </li>
                ))}
                <li className="dn-quote__total">
                  <span>A month</span>
                  <span className="num">{result.monthly.label}</span>
                </li>
              </ul>
              <div className="dn-quotenotes">
                {(result.registration.amount > 0 || result.first_free) && <p className="muted small">{[registrationWords(result), result.first_free ? "The first class is a free trial." : ""].filter(Boolean).join(" ")}</p>}
                {result.lines.some((l) => l.likely) && <p className="muted small">With no style chosen, a dancer is priced on the batch with the most dancers their age here. Choose a style to price that style instead.</p>}
              </div>
              <p className="dn-copyline">
                <span>Copy it to paste into WhatsApp</span>
                <CopyButton value={quoteText(result)} label="Copy the quote" />
              </p>
            </>
          ) : (
            <p className="muted">No fee plan fits those dancers. Check the ages, or add a plan in Fee plans.</p>
          )
        ) : (
          <Empty icon="rupee" title="Add the dancers, then work it out">
            <p>Each line shows the plan that fits, the discount and the monthly total, ready to read out or paste into WhatsApp.</p>
          </Empty>
        )}
      </Card>
    </div>
  );
}

/** "Plus a one-off registration of ₹1,000 each, ₹3,000 in all, with a studio T-shirt." (nothing when there's no registration fee). */
function registrationWords(q: Quote): string {
  if (q.registration.amount <= 0) return "";
  const n = Math.max(1, q.lines.length);
  return `Plus a one-off registration of ${money(Math.round(q.registration.amount / n))}${n > 1 ? ` each, ${q.registration.label} in all` : ""}${q.registration_note ? `, ${q.registration_note}` : ""}.`;
}

/** The quote as a message: one line a dancer, the total and registration. */
function quoteText(q: Quote): string {
  const lines = q.lines.map((l) => `${l.label}: ${l.amount.label} a month${l.batch ? ` for ${l.batch}` : ""}, on the ${l.plan} plan${l.discount ? ` (${l.discount.label} off)` : ""}`);
  return [...lines, `In all: ${q.monthly.label} a month.`, registrationWords(q), q.first_free ? "The first class is a free trial." : ""].filter(Boolean).join("\n");
}

// ---------- Fee plans ----------

interface PlanData {
  name: string;
  kind: string;
  price: number;
  months: number | null;
  classes: number | null;
  valid_days: number | null;
  audience?: string;
  sibling?: boolean;
  status: string;
}

/** "₹3,000 a month", "₹4,000 for 10 classes, valid 3 months", "Free". */
function planWords(p: PlanData): string {
  if (p.kind === "trial" || !p.price) return "Free";
  if (p.kind === "monthly") return `${money(p.price)} a month`;
  if (p.kind === "quarterly") return `${money(p.price)} for ${p.months ?? 3} months`;
  if (p.kind === "pack") {
    const m = p.valid_days ? Math.round(p.valid_days / 30) : null;
    return `${money(p.price)} for ${p.classes ?? 10} classes${m ? `, valid ${m === 1 ? "a month" : `${m} months`}` : ""}`;
  }
  return `${money(p.price)} a class`;
}

function PlansTab() {
  const can = useCan();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card
      title="Fee plans"
      sub="Monthly and quarterly plans, class packs, drop-in classes and the free trial. Each batch has a plan that's offered first when someone joins it."
      actions={
        can("fees", "edit") && (
          <Button icon="plus" onClick={() => setOpen("new")}>
            Add a fee plan
          </Button>
        )
      }
    >
      <EntityList<PlanData>
        entity="fee_plan"
        statusFilter={false}
        onOpen={can("fees", "edit") ? (r) => setOpen(r.id) : undefined}
        columns={[
          { key: "name", label: "Plan", render: (r) => r.data.name },
          { key: "kind", label: "Kind", render: (r) => labelOf("fee_plan", "kind", r.data.kind), wide: true },
          { key: "price", label: "Costs", render: (r) => planWords(r.data) },
          { key: "for", label: "For", render: (r) => [labelOf("fee_plan", "audience", r.data.audience ?? "any"), r.data.sibling ? "sibling discount" : ""].filter(Boolean).join(", "), wide: true },
          { key: "status", label: "Status", render: (r) => <Status options={statusesOf("fee_plan")} value={r.data.status} /> },
        ]}
        empty={
          <Empty icon="rupee" title="No fee plans yet">
            <p>Add a monthly plan first, like two classes a week, then packs and drop-ins if you offer them.</p>
          </Empty>
        }
      />
      <RecordDialog entity="fee_plan" id={open && open !== "new" ? open : null} open={!!open} onClose={() => setOpen(null)} canDelete={false} saveLabel={open === "new" ? "Add the plan" : undefined} />
    </Card>
  );
}
