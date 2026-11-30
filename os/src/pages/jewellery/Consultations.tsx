// Design consultations: the week's, day by day, in the studio or on a
// video call, and booking one from the free times (the studio's
// consultation hours, less what's booked). Customers book them on WhatsApp
// and the website too. A consultation can become a custom order.

import { useEffect, useId, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { addDays, formatDate, formatTime, weekdayKey, weekStart } from "../../../shared/dates.ts";
import { plural } from "../../../shared/format.ts";
import { CONSULT_STATUSES } from "../../../shared/products/jewellery/entities.ts";
import { useBoot, useCan, useIsAdmin } from "../../app/boot.tsx";
import { post, qs } from "../../lib/api.ts";
import { useAction, useApi, useRec } from "../../lib/data.ts";
import { Dialog } from "../../components/Dialog.tsx";
import { Field, RefPicker } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, CopyButton, ErrorNote, Loading, Note, PageHead, Segmented, Status } from "../../components/ui.tsx";
import { useJwSettings, type Consult } from "./common.tsx";
import "./jewellery.css";

type Item = Rec<Consult> & { label: string; host_name: string; mode_label: string };

export function Consultations() {
  const boot = useBoot();
  const can = useCan();
  const admin = useIsAdmin();
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const openId = params.get("open");
  const [week, setWeek] = useState(0);
  const [booking, setBooking] = useState(false);
  const from = addDays(weekStart(boot.today), week * 7);
  const to = addDays(from, 6);
  const q = useApi<{ items: Item[] }>(`/jewellery/consultations${qs({ from, to })}`);
  const status = useAction((v: { id: string; status: string }) => post(`/jewellery/consultations/${v.id}/status`, { status: v.status }));
  const order = useAction((cid: string) => post<Rec<{ number: string }>>("/jewellery/orders/from", { consultation_id: cid }));
  // Opened from a link: the week it's in, and scrolled to.
  const target = useRec<Consult>("consultation", openId);
  useEffect(() => {
    const start = target.data?.data.start;
    if (!start) return;
    setWeek(Math.round((new Date(`${weekStart(start.slice(0, 10))}T00:00:00Z`).getTime() - new Date(`${weekStart(boot.today)}T00:00:00Z`).getTime()) / (7 * 86_400_000)));
    const t = setTimeout(() => {
      document.getElementById(`consult-${openId}`)?.scrollIntoView({ block: "center" });
    }, 120);
    return () => clearTimeout(t);
  }, [target.data, openId, boot.today]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const items = q.data?.items ?? [];
  const edit = can("consultations", "edit");
  const s = useJwSettings().data?.settings;
  const set = (c: Item, s: string, ok: string) => void status.mutateAsync({ id: c.id, status: s }).then(() => toast(ok), (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't change it.", "error"));
  return (
    <>
      <PageHead
        title="Consultations"
        sub="Design consultations in the studio or on a video call. Customers book them on WhatsApp and the website too, from the same free times, and get a confirmation on WhatsApp."
        actions={
          edit && (
            <Button variant="primary" icon="plus" onClick={() => setBooking(true)}>
              Book a consultation
            </Button>
          )
        }
      />
      <div className="jw-weekbar">
        <Button size="small" icon="chevronLeft" onClick={() => setWeek(week - 1)}>
          Previous week
        </Button>
        <p className="jw-weekbar__label" aria-live="polite">
          <strong>{week === 0 ? "This week" : week === 1 ? "Next week" : week === -1 ? "Last week" : "Week"}</strong> {formatDate(from, { noYear: true })} to {formatDate(to, { noYear: from.slice(0, 4) === boot.today.slice(0, 4) })}
          {q.data ? ` · ${plural(items.filter((x) => x.data.status !== "cancelled").length, "consultation")}` : ""}
        </p>
        <span className="jw-weekbar__back">
          <Button size="small" variant="quiet" disabled={week === 0} onClick={() => setWeek(0)}>
            Back to this week
          </Button>
        </span>
        <span className="jw-weekbar__next">
          <Button size="small" onClick={() => setWeek(week + 1)}>
            Next week
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="m9.5 6 6 6-6 6" />
            </svg>
          </Button>
        </span>
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <div className="jw-week">
          {days.map((d) => {
            const mine = items.filter((x) => x.data.start.slice(0, 10) === d).sort((a, b) => a.data.start.localeCompare(b.data.start));
            return (
              <section key={d} className="jw-day" data-today={d === boot.today || undefined} data-past={d < boot.today || undefined} aria-labelledby={`day-${d}`}>
                <h2 id={`day-${d}`} className="jw-day__title">
                  <span>{formatDate(d, { weekday: true, noYear: true, long: true })}</span>
                  {d === boot.today && <Badge tone="brand">Today</Badge>}
                </h2>
                {mine.length ? (
                  <ul className="jw-consults">
                    {mine.map((c) => (
                      <li key={c.id} id={`consult-${c.id}`} className="jw-consult" data-status={c.data.status} data-open={c.id === openId || undefined}>
                        <span className="jw-consult__time">{formatTime(c.data.start.slice(11, 16))}</span>
                        <div className="jw-consult__main">
                          <p className="jw-consult__who">
                            {c.data.customer_id ? <Link to={`/customers/${c.data.customer_id}`}>{c.data.name}</Link> : c.data.name}
                            <Badge tone={c.data.mode === "video" ? "info" : "neutral"}>{c.data.mode === "video" ? "Video call" : "In the studio"}</Badge>
                            <Status options={CONSULT_STATUSES} value={c.data.status} />
                          </p>
                          <p className="muted small">{[c.data.topic, c.host_name ? `with ${c.host_name}` : ""].filter(Boolean).join(" · ")}</p>
                          {c.data.mode === "video" && c.data.video_link && (
                            <p className="small jw-row">
                              <a href={c.data.video_link} target="_blank" rel="noreferrer">
                                Video call link<span className="sr-only"> (opens in a new tab)</span>
                              </a>
                              <CopyButton value={c.data.video_link} label="Copy the video call link" />
                            </p>
                          )}
                          {c.data.order_id && (
                            <p className="small">
                              <Link to={`/orders/${c.data.order_id}`}>Open the order made from it</Link>
                            </p>
                          )}
                        </div>
                        {edit && c.data.status === "booked" && (
                          <div className="jw-actions jw-consult__acts">
                            <Button size="small" icon="check" onClick={() => set(c, "done", `${c.data.name}'s consultation marked done`)}>
                              Done
                            </Button>
                            <Button size="small" variant="quiet" onClick={() => set(c, "no_show", `${c.data.name} marked as didn't come`)}>
                              Didn't come
                            </Button>
                            <Button size="small" variant="quiet" onClick={() => set(c, "cancelled", `${c.data.name}'s consultation cancelled`)}>
                              Cancel
                            </Button>
                          </div>
                        )}
                        {can("orders", "edit") && !c.data.order_id && ["booked", "done"].includes(c.data.status) && c.data.start.slice(0, 10) <= boot.today && (
                          <div className="jw-consult__order">
                            <Button size="small" icon="sparkles" busy={order.isPending && order.variables === c.id} onClick={() => void order.mutateAsync(c.id).then((r) => (toast(`Order ${r.data.number} started from the consultation`), nav(`/orders/${r.id}`)), (e: unknown) => toast(e instanceof Error ? e.message : "Couldn't start the order.", "error"))}>
                              Start an order
                            </Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="jw-day__empty">
                    {s && !(s.consult.hours[weekdayKey(d) as keyof typeof s.consult.hours] ?? []).length
                      ? `The studio doesn't hold consultations on ${formatDate(d, { weekday: true, long: true }).split(" ")[0]}s.${admin ? " Change the days in Settings, Studio." : ""}`
                      : d < boot.today
                        ? "Nothing was booked."
                        : "Nothing booked yet."}
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
      {!q.isLoading && !items.length && !q.error && <p className="muted small">Nothing is booked {week === 0 ? "this week" : "that week"}. Book one with Book a consultation; customers can also book on WhatsApp and the website, from the same free times.</p>}
      <BookDialog open={booking} onClose={() => setBooking(false)} />
    </>
  );
}

/** Books a consultation from the free times: the customer (or a name and number), in the studio or on a video call. */
export function BookDialog({ open, onClose, preset }: { open: boolean; onClose: () => void; preset?: { enquiry_id?: string; name?: string; phone?: string; topic?: string; customer_id?: string } }) {
  const boot = useBoot();
  const toast = useToast();
  const id = useId();
  const s = useJwSettings().data?.settings;
  const [customer, setCustomer] = useState(preset?.customer_id ?? "");
  const [name, setName] = useState(preset?.name ?? "");
  const [phone, setPhone] = useState(preset?.phone ?? "");
  const [mode, setMode] = useState<"studio" | "video">("studio");
  const [day, setDay] = useState(boot.today);
  const [start, setStart] = useState("");
  const [topic, setTopic] = useState(preset?.topic ?? "");
  const [brief, setBrief] = useState("");
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setCustomer(preset?.customer_id ?? "");
    setName(preset?.name ?? "");
    setPhone(preset?.phone ?? "");
    setTopic(preset?.topic ?? "");
    setBrief("");
    setStart("");
    setError(null);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(boot.today, i)), [boot.today]);
  const openOn = (d: string) => !s || (s.consult.hours[weekdayKey(d) as keyof typeof s.consult.hours] ?? []).length > 0;
  useEffect(() => {
    if (open && !openOn(day)) setDay(days.find(openOn) ?? boot.today);
  }, [open, s]); // eslint-disable-line react-hooks/exhaustive-deps
  const slots = useApi<{ slots: { start: string; end: string; label: string }[] }>(open ? `/jewellery/consultations/slots?day=${day}` : null);
  const book = useAction(() => post("/jewellery/consultations", { customer_id: customer || undefined, name: name.trim() || undefined, phone: phone.trim() || undefined, start, mode, topic, brief, enquiry_id: preset?.enquiry_id, notify }));
  return (
    <Dialog open={open} onClose={onClose} title="Book a consultation" description={`${s?.consult.minutes ?? 45} minutes with the designer, from the free times in the studio's consultation hours.`} size="large">
      <form
        className="dialog__body"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (!customer && name.trim().length < 2) return setError("Choose the customer, or type their name.");
          if (!start) return setError("Choose a time.");
          try {
            await book.mutateAsync(undefined);
            toast(`Booked for ${formatDate(start.slice(0, 10), { weekday: true, noYear: true })} at ${formatTime(start.slice(11, 16))}${notify ? ", and confirmed on WhatsApp" : ""}`);
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't book it.");
          }
        }}
      >
        <div className="form-grid">
          <Field label="Customer" id={`${id}-c`} hint="Or type a name and number for someone new.">
            <RefPicker id={`${id}-c`} entity="customer" value={customer} onChange={(x) => setCustomer(x)} describedBy={`${id}-c-hint`} />
          </Field>
          {!customer && (
            <>
              <Field label="Their name" id={`${id}-n`}>
                <input id={`${id}-n`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoComplete="off" />
              </Field>
              <Field label="Mobile" id={`${id}-p`}>
                <input id={`${id}-p`} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98450 12345" />
              </Field>
            </>
          )}
        </div>
        <Segmented
          label="Where"
          value={mode}
          onChange={setMode}
          options={[{ value: "studio", label: "In the studio" }, ...(s?.consult.video === false ? [] : [{ value: "video" as const, label: "Video call" }])]}
        />
        <div>
          <p className="field__label">Day</p>
          <div className="day-strip" role="group" aria-label="Day">
            {days.map((d) => (
              <button key={d} type="button" className="day-chip" aria-pressed={day === d} disabled={!openOn(d)} onClick={() => (setDay(d), setStart(""))}>
                <span className="small">{formatDate(d, { weekday: true }).slice(0, 3)}</span>
                <strong>{Number(d.slice(8, 10))}</strong>
                <span className="small muted">{openOn(d) ? formatDate(d).split(" ")[1] : "Closed"}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="field__label">Time</p>
          {slots.isLoading ? (
            <Loading label="Finding free times" />
          ) : slots.data?.slots.length ? (
            <div className="slot-grid" role="group" aria-label="Free times">
              {slots.data.slots.map((x) => (
                <button key={x.start} type="button" className="slot" aria-pressed={start === x.start} onClick={() => setStart(x.start)}>
                  {formatTime(x.start.slice(11, 16))}
                </button>
              ))}
            </div>
          ) : (
            <p className="muted small">No free times that day. Try another day.</p>
          )}
        </div>
        <div className="form-grid">
          <Field label="About" id={`${id}-t`}>
            <input id={`${id}-t`} value={topic} maxLength={120} placeholder="Bridal set" onChange={(e) => setTopic(e.target.value)} />
          </Field>
          <Field label="Brief (optional)" id={`${id}-b`} wide>
            <textarea id={`${id}-b`} rows={2} value={brief} maxLength={2000} onChange={(e) => setBrief(e.target.value)} />
          </Field>
        </div>
        <label className="check">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          <span>Send them a WhatsApp confirmation</span>
        </label>
        <p className="jw-chosen" aria-live="polite">
          {start ? (
            <>
              Booking <strong>{formatDate(start.slice(0, 10), { weekday: true, noYear: true })} at {formatTime(start.slice(11, 16))}</strong>, {mode === "video" ? "on a video call" : "in the studio"}.
            </>
          ) : (
            <span className="muted">Choose a day and a free time.</span>
          )}
        </p>
        {mode === "video" && <Note tone="neutral">The video call link goes to them before it starts. Add it to the consultation once you have it.</Note>}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog__actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={book.isPending}>
            Book the consultation
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
