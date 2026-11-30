// One choreography booking (a sangeet, a couple's first dance): the main
// actions at the top (send the quote on WhatsApp, bill the advance or the
// balance), then the estimate from the packages, the session schedule,
// its invoices and the customer's details.

import { useState } from "react";
import { Link, useParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { CHOREO_STATUSES } from "../../../shared/products/dance/entities.ts";
import { formatDate } from "../../../shared/dates.ts";
import { money, moneyShort, num, phone, plural, waLink } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { patch, post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Card, CopyButton, Empty, ErrorNote, Explained, KeyValues, Loading, PageHead, Stat, StatGrid, Status } from "../../components/ui.tsx";
import { Confirm, countdown, dayWord, labelOf, lowerFirst, shortDate, statusesOf, timeRange, type Choreo, type Estimate, type InvoiceRow } from "./common.tsx";
import { EstimateView } from "./Private.tsx";

interface ChoreoView {
  booking: Rec<Choreo>;
  estimate: Estimate;
  invoices: InvoiceRow[];
  billed: number;
}

export function ChoreoPage() {
  const { id = "" } = useParams();
  const q = useApi<ChoreoView>(`/dance/choreo/${id}`);
  const back = { to: "/private", label: "Private and wedding" };
  if (q.isLoading)
    return (
      <>
        <PageHead title="Choreography" back={back} />
        <Loading />
      </>
    );
  if (q.error || !q.data)
    return (
      <>
        <PageHead title="Choreography" back={back} />
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      </>
    );
  return <ChoreoBody key={id} v={q.data} />;
}

function ChoreoBody({ v }: { v: ChoreoView }) {
  const { today } = useBoot();
  const can = useCan();
  const toast = useToast();
  const [dialog, setDialog] = useState<"edit" | "schedule" | "quote" | "advance" | "balance" | null>(null);
  const b = v.booking;
  const d = b.data;
  const edit = can("private", "edit");
  const price = d.price ?? v.estimate.total.amount;
  const advance = d.advance ?? Math.round(price / 2);
  const left = Math.max(0, price - v.billed);
  const paid = v.invoices.filter((i) => i.status !== "cancelled").reduce((t, i) => t + i.paid, 0);
  const schedule = [...(d.schedule ?? [])].sort((x, y) => `${x.date}${x.start}`.localeCompare(`${y.date}${y.start}`));
  const done = schedule.filter((s) => s.done || s.date < today).length;
  const quote = useAction(() => post<{ ok: boolean; conversation_id: string }>(`/dance/choreo/${b.id}/quote`));
  const bill = useAction((what: "advance" | "balance") => post<{ data: { number: string }; amount: number | null }>(`/dance/choreo/${b.id}/bill`, { what }));
  const tick = useAction((schedule: unknown[]) => patch(`/r/choreo/${b.id}`, { schedule }));
  const open = ["enquiry", "quoted"].includes(d.status);
  const canQuote = edit && open && !!d.phone;
  const canAdvance = edit && v.billed === 0 && price > 0 && d.status !== "lost";
  const canBalance = edit && v.billed > 0 && left > 0 && d.status !== "lost";
  const kind = labelOf("choreo", "kind", d.kind);
  const sameYear = (d.event_date || today).slice(0, 4) === today.slice(0, 4);

  return (
    <>
      <PageHead
        back={{ to: "/private", label: "Private and wedding" }}
        title={d.customer}
        sub={
          <span className="dn-headsub">
            <Status options={CHOREO_STATUSES} value={d.status} />
            <span>{[kind, d.event_date ? formatDate(d.event_date, { weekday: true, noYear: sameYear }) : "No date yet", d.venue, d.dancers ? plural(d.dancers, "dancer") : ""].filter(Boolean).join(" · ")}</span>
            {d.event_date && d.event_date >= today && <span className="dn-soon">{countdown(d.event_date, today)}</span>}
          </span>
        }
        actions={
          <>
            {canQuote && (
              <Button variant="primary" icon="send" onClick={() => setDialog("quote")}>
                {d.status === "quoted" ? "Send the quote again" : "Send the quote on WhatsApp"}
              </Button>
            )}
            {canAdvance && (
              <Button variant={canQuote ? "secondary" : "primary"} icon="receipt" onClick={() => setDialog("advance")}>
                Bill the advance
              </Button>
            )}
            {canBalance && (
              <Button variant="primary" icon="receipt" onClick={() => setDialog("balance")}>
                Bill the balance
              </Button>
            )}
            {edit && (
              <Button variant="quiet" icon="edit" onClick={() => setDialog("edit")}>
                Edit the booking
              </Button>
            )}
          </>
        }
      />
      <StatGrid count={4}>
        <Stat label="Price" value={moneyShort(price)} detail={d.price && d.price !== v.estimate.total.amount ? `The packages say ${v.estimate.total.label}` : "From your packages"} />
        <Stat label="Advance" value={moneyShort(advance)} detail={v.billed ? "Billed" : "Billed when they confirm"} />
        <Stat label="Paid" value={moneyShort(paid)} tone={paid >= price && price > 0 ? "good" : undefined} detail={v.billed ? `Of ${money(v.billed)} billed; ${money(left)} still to bill` : "Nothing billed yet"} />
        <Stat label="Sessions" value={`${num(done)} of ${num(schedule.length || d.sessions || 0)}`} detail={schedule.length ? "Done so far" : "No dates set yet"} />
      </StatGrid>
      <div className="dn-daygrid">
        <div className="dn-col">
          <Card title="The estimate" sub={`${v.estimate.package.name}: ${lowerFirst(v.estimate.package.about)}.`}>
            <EstimateView est={v.estimate} />
            {d.price && d.price !== v.estimate.total.amount && <p className="small">The agreed price is {money(d.price)}, and that's what the quote and bills use.</p>}
          </Card>
          <Card
            title="Sessions"
            sub={d.location === "home" ? `At their home${d.address ? ` in ${d.address}` : ""}. A reminder goes at 5 pm the day before each one.` : "A reminder goes at 5 pm the day before each one."}
            actions={
              edit && (
                <Button size="small" icon="edit" onClick={() => setDialog("schedule")}>
                  {schedule.length ? "Change the sessions" : "Add the sessions"}
                </Button>
              )
            }
          >
            {schedule.length ? (
              <ul className="dn-sessions">
                {schedule.map((s, i) => {
                  const isDone = s.done || s.date < today;
                  return (
                    <li key={s.id} className="dn-session" data-done={isDone || undefined}>
                      <span className="dn-session__n">{i + 1}</span>
                      <div className="dn-session__main">
                        <p className="dn-session__when">
                          {dayWord(s.date, today)}
                          {s.start ? `, ${timeRange(s.start, s.end)}` : ""}
                        </p>
                        <p className="muted small">{[s.place, s.note].filter(Boolean).join(" · ") || "Place not set"}</p>
                      </div>
                      {edit ? (
                        <label className="dn-tick">
                          <input
                            type="checkbox"
                            checked={!!s.done}
                            onChange={async (e) => {
                              try {
                                await tick.mutateAsync(schedule.map((x) => (x.id === s.id ? { ...x, done: e.target.checked } : x)));
                              } catch (err) {
                                toast(err instanceof Error ? err.message : "Couldn't save that.", "error");
                              }
                            }}
                          />
                          <span>Done</span>
                        </label>
                      ) : (
                        isDone && <Badge tone="good">Done</Badge>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty icon="calendar" title="No sessions yet">
                <p>Add each session's date, time and place once the dates are agreed. {v.estimate.pace}</p>
              </Empty>
            )}
          </Card>
        </div>
        <div className="dn-col">
          <Card title="Customer">
            <p className="dn-contact__name">{d.customer}</p>
            {d.phone && (
              <div className="dn-contact__phone">
                <a href={`tel:${d.phone}`} className="dn-tel">
                  <Icon name="phone" />
                  {phone(d.phone)}
                </a>
                <CopyButton value={d.phone} label="Copy the mobile number" />
                <a href={waLink(d.phone)} target="_blank" rel="noreferrer" className="dn-walink">
                  WhatsApp
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </div>
            )}
            <KeyValues
              items={[
                ["Email", d.email],
                ["For", kind],
                ["Event date", d.event_date ? formatDate(d.event_date, { weekday: true, long: true }) : ""],
                ["Venue", d.venue],
                ["Sessions at", labelOf("choreo", "location", d.location)],
                ["Address", d.address],
                ["Choreographer", d.instructor_name],
                ["Came from", labelOf("choreo", "source", d.source)],
                ["Why we lost it", d.lost_reason],
              ]}
            />
            {d.message && (
              <blockquote className="dn-said">
                <p className="dn-label">They wrote</p>
                <p className="dn-pre">{d.message}</p>
              </blockquote>
            )}
            {d.notes && <p className="dn-pre dn-notesline">{d.notes}</p>}
          </Card>
          <Card title="Invoices" sub={v.invoices.length ? `${money(v.billed)} billed of ${money(price)}.` : "The advance and the balance are billed from here."}>
            {v.invoices.length ? (
              <ul className="list">
                {v.invoices.map((i) => (
                  <li key={i.id}>
                    <div className="list__main">
                      <span className="dn-numcode">
                        <Link to={`/billing/${i.id}`} className="list__title">
                          {i.number || "Draft"}
                        </Link>
                        {i.number && <CopyButton value={i.number} label={`Copy ${i.number}`} />}
                      </span>
                      <span className="list__sub">{[i.label, shortDate(i.date, today)].join(" · ")}</span>
                    </div>
                    <span className="list__end">
                      <span className="num">{money(i.total)}</span>
                      <Status options={statusesOf("invoice")} value={i.status} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted dn-emptyline">Nothing billed yet. Billing the advance confirms a quoted booking.</p>
            )}
            {(canAdvance || canBalance) && (
              <Explained why={canAdvance ? `Makes an invoice for the advance of ${money(advance)}, due in 3 days. Open it to send it on WhatsApp with a UPI link.` : `Makes an invoice for the ${money(left)} left, due 3 days before the event.`}>
                {(db) => (
                  <Button icon="receipt" aria-describedby={db} onClick={() => setDialog(canAdvance ? "advance" : "balance")}>
                    {canAdvance ? "Bill the advance" : "Bill the balance"}
                  </Button>
                )}
              </Explained>
            )}
          </Card>
        </div>
      </div>

      <RecordDialog entity="choreo" id={b.id} open={dialog === "edit"} onClose={() => setDialog(null)} exclude={["schedule"]} title="Edit the booking" intro="Change the songs or sessions and the price is worked out again, unless you set it yourself." canDelete={false} />
      <RecordDialog entity="choreo" id={b.id} open={dialog === "schedule"} onClose={() => setDialog(null)} only={["schedule"]} title="Sessions" intro="One row for each session. Tick Done as each one happens." canDelete={false} />
      <Confirm
        open={dialog === "quote"}
        onClose={() => setDialog(null)}
        title="Send the quote on WhatsApp?"
        confirmLabel="Send the quote"
        busy={quote.isPending}
        onConfirm={async () => {
          try {
            const r = await quote.mutateAsync(undefined);
            toast(r.ok ? `Quote sent to ${d.customer}` : "The quote couldn't be sent. Check the chat in WhatsApp.");
            setDialog(null);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't send the quote.", "error");
          }
        }}
      >
        <p>
          {d.customer.split(/\s+/)[0]} gets the {kind.toLowerCase()} quote on WhatsApp{d.status === "quoted" ? " again" : ""}: {money(price)} in all, with an advance of {money(advance)} to confirm.{d.status === "quoted" ? "" : " The booking moves to Quoted."}
        </p>
        {/* The lines only add up when the price wasn't set by hand. */}
        {d.price === null || d.price === undefined || d.price === v.estimate.total.amount ? (
          <ul className="dn-quote dn-quote--small" aria-label="What the quote lists">
            {v.estimate.lines.map((l, i) => (
              <li key={i}>
                <span>{l.label}</span>
                <span className="num">{l.amount.label}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Confirm>
      <Confirm
        open={dialog === "advance" || dialog === "balance"}
        onClose={() => setDialog(null)}
        title={dialog === "advance" ? "Bill the advance?" : "Bill the balance?"}
        confirmLabel={dialog === "advance" ? `Bill ${money(advance)}` : `Bill ${money(left)}`}
        busy={bill.isPending}
        onConfirm={async () => {
          try {
            const r = await bill.mutateAsync(dialog === "advance" ? "advance" : "balance");
            toast(`Invoice ${r.data.number} made for ${money(r.amount)}. Open it to send it.`);
            setDialog(null);
          } catch (err) {
            toast(err instanceof Error ? err.message : "Couldn't make the invoice.", "error");
          }
        }}
      >
        <p>
          {dialog === "advance"
            ? `An invoice to ${d.customer} for the advance of ${money(advance)}, due in 3 days.${d.status === "quoted" ? " The booking moves to Confirmed." : ""}`
            : `An invoice to ${d.customer} for the ${money(left)} left, due ${d.event_date ? "3 days before the event" : "in 3 days"}.`}
        </p>
      </Confirm>
    </>
  );
}
