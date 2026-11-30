// Private and wedding work: sangeet and first dance choreography from
// enquiry to done (with an estimate from the studio's packages), private
// lessons, and studio hire with the free times in each room. Everything
// here can be billed. The tab is in the address (?tab=lessons, ?tab=hire).

import { useId, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { Rec } from "../../../shared/schema.ts";
import { CHOREO_KINDS, HIRE_STATUSES, LESSON_STATUSES } from "../../../shared/products/dance/entities.ts";
import { addDays, formatTime, hhmm, minutesOf } from "../../../shared/dates.ts";
import { money, moneyShort, num, plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { patch, post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { RecordDialog } from "../../components/RecordDialog.tsx";
import { Tabs } from "../../components/Tabs.tsx";
import { Field, Select } from "../../components/fields.tsx";
import { Icon } from "../../components/Icons.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Button, Card, Empty, ErrorNote, Loading, PageHead, Status, Table, type Column } from "../../components/ui.tsx";
import { Count, countdown, dayWord, lower1, NumberInput, roomName, shortDate, timeRange, useLookups, useTabInView, type Choreo, type ChoreoSession, type Estimate, type Hire, type Lesson } from "./common.tsx";

type Booking = Rec<Choreo> & { kind_label: string; sessions_done: number; next_session: ChoreoSession | null };

interface PrivateData {
  bookings: Booking[];
  pipeline: Record<string, { count: number; value: number }>;
  sessions: (ChoreoSession & { booking_id: string; customer: string; kind: string; instructor: string })[];
  lessons: Rec<Lesson>[];
  hires: (Rec<Hire> & { room_name: string })[];
}

const STAGES: [string, string, "info" | "warn" | "brand" | "good" | "neutral"][] = [
  ["enquiry", "Enquiry", "info"],
  ["quoted", "Quoted", "warn"],
  ["confirmed", "Confirmed", "brand"],
  ["done", "Done", "good"],
  ["lost", "Lost", "neutral"],
];

export function Private() {
  const [params, setParams] = useSearchParams();
  const q = useApi<PrivateData>("/dance/choreo", { refetchInterval: 120_000 });
  const tab = ["lessons", "hire"].includes(params.get("tab") ?? "") ? params.get("tab")! : "choreo";
  const head = <PageHead title="Private and wedding" sub="Sangeet and wedding choreography from enquiry to the big day, private lessons, and studio hire. Everything here can be billed." />;
  const tabs = useTabInView(q.data ? tab : "");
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
  const open = (d.pipeline.enquiry?.count ?? 0) + (d.pipeline.quoted?.count ?? 0);
  return (
    <>
      {head}
      <div ref={tabs}>
        <Tabs
          label="Private and wedding"
          value={tab}
          onChange={(t) => setParams(t === "choreo" ? {} : { tab: t }, { replace: true })}
          tabs={[
            { id: "choreo", label: <>Choreography <Count n={open} /></>, panel: <ChoreoTab d={d} /> },
            { id: "lessons", label: "Private lessons", panel: <LessonsTab d={d} /> },
            { id: "hire", label: "Studio hire", panel: <HireTab d={d} /> },
          ]}
        />
      </div>
    </>
  );
}

// ---------- Choreography ----------

function ChoreoTab({ d }: { d: PrivateData }) {
  const { today } = useBoot();
  const can = useCan();
  const nav = useNavigate();
  const [adding, setAdding] = useState<Record<string, unknown> | null>(null);
  const edit = can("private", "edit");
  return (
    <div className="dn-stackgap">
      <div className="dn-cardbar dn-cardbar--plain">
        <p className="muted">Enquiries from WhatsApp and the website land here with the dancers, songs and date picked out, priced from your packages.</p>
        {edit && (
          <Button variant="primary" icon="plus" onClick={() => setAdding({})}>
            New choreography booking
          </Button>
        )}
      </div>
      <p className="muted small dn-swipe">Swipe sideways for every stage: enquiry, quoted, confirmed, done and lost.</p>
      <div className="dn-board" role="list" aria-label="Choreography bookings by stage">
        {STAGES.map(([id, label, tone]) => {
          const list = d.bookings.filter((b) => b.data.status === id).sort((a, b) => (a.data.event_date || "9").localeCompare(b.data.event_date || "9"));
          const p = d.pipeline[id] ?? { count: 0, value: 0 };
          return (
            <section key={id} className="dn-stage" data-tone={tone} role="listitem" aria-labelledby={`dn-stage-${id}`}>
              <header className="dn-stage__head">
                <h3 id={`dn-stage-${id}`} className="dn-stage__title">
                  <span className="dn-stage__dot" aria-hidden="true" />
                  {label}
                  <span className="dn-stage__count">{num(p.count)}</span>
                </h3>
                <p className="dn-stage__sum">{p.value ? moneyShort(p.value) : "Nothing yet"}</p>
              </header>
              {list.length ? (
                <ul className="dn-stage__list">
                  {list.map((b) => (
                    <li key={b.id} className="dn-gig">
                      <p className="dn-gig__name">
                        <Link to={`/private/choreo/${b.id}`}>{b.data.customer}</Link>
                      </p>
                      <p className="dn-gig__what">
                        {b.kind_label}
                        {b.data.event_date ? `, ${shortDate(b.data.event_date, today, true)}` : ""}
                      </p>
                      <p className="muted small">{[b.data.dancers ? plural(b.data.dancers, "dancer") : "", b.data.songs ? plural(b.data.songs, "song") : "", b.data.sessions ? plural(b.data.sessions, "session") : ""].filter(Boolean).join(" · ")}</p>
                      <p className="dn-gig__foot">
                        <span className="num dn-gig__price">{b.data.price ? money(b.data.price) : "Not priced"}</span>
                        {b.data.event_date && b.data.event_date >= today && ["enquiry", "quoted", "confirmed"].includes(id) && <span className="dn-soon">{countdown(b.data.event_date, today)}</span>}
                      </p>
                      {b.next_session && id === "confirmed" && <p className="muted small">Next session {lower1(dayWord(b.next_session.date, today))}{b.next_session.start ? `, ${formatTime(b.next_session.start)}` : ""}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="dn-stage__empty">{id === "enquiry" ? "New enquiries show here." : id === "lost" ? "None lost." : "None."}</p>
              )}
            </section>
          );
        })}
      </div>
      <div className="dn-daygrid dn-daygrid--even">
        <EstimateCard onBook={edit ? (init) => setAdding(init) : undefined} />
        <Card title="Sessions in the next two weeks" sub="Confirmed bookings' choreography sessions. Each gets a WhatsApp reminder at 5 pm the day before.">
          {d.sessions.length ? (
            <ul className="list">
              {d.sessions.map((x) => (
                <li key={`${x.booking_id}-${x.id}`}>
                  <span className="dn-at">{dayWord(x.date, today)}</span>
                  <div className="list__main">
                    <Link to={`/private/choreo/${x.booking_id}`} className="list__title">
                      {x.customer}
                    </Link>
                    <span className="list__sub">{[timeRange(x.start, x.end), x.place, x.instructor].filter(Boolean).join(" · ")}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted dn-emptyline">No sessions in the next two weeks. Add them to a confirmed booking's schedule.</p>
          )}
        </Card>
      </div>
      <RecordDialog entity="choreo" open={!!adding} onClose={() => setAdding(null)} initial={adding ?? undefined} exclude={["schedule", "lost_reason"]} title="New choreography booking" intro="Leave the price empty to work it out from your packages. Add the session dates on the booking's page." saveLabel="Add the booking" onSaved={(r) => nav(`/private/choreo/${r.id}`)} />
    </div>
  );
}

/** The estimate from the packages, for a call or a walk-in. */
function EstimateCard({ onBook }: { onBook?: (init: Record<string, unknown>) => void }) {
  const { today } = useBoot();
  const lookups = useLookups();
  const base = useId();
  const [v, setV] = useState({ kind: "sangeet", dancers: null as number | null, songs: null as number | null, sessions: null as number | null, date: "", location: "studio" });
  const [est, setEst] = useState<Estimate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useAction((b: Record<string, unknown>) => post<Estimate>("/dance/choreo/estimate", b));
  const f = (k: string) => `${base}-${k}`;
  const pk = lookups.data?.choreo?.packages ?? [];
  return (
    <Card title="Estimate" sub={pk.length ? `From your packages: ${pk.map((p) => `${p.name.toLowerCase()} ${money(p.price)} for ${p.songs === 1 ? "one song" : `up to ${p.songs} songs`} and ${p.sessions} sessions`).join("; ")}.` : "Add choreography packages in Settings, Studio to price enquiries."}>
      <form
        className="form-grid"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          try {
            setEst(await run.mutateAsync({ kind: v.kind, dancers: v.dancers ?? undefined, songs: v.songs ?? undefined, sessions: v.sessions ?? undefined, date: v.date || undefined, location: v.location }));
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't work it out.");
          }
        }}
      >
        <div className="field">
          <label htmlFor={f("kind")} className="field__label">
            For
          </label>
          <Select id={f("kind")} required value={v.kind} options={CHOREO_KINDS} onChange={(k) => setV({ ...v, kind: k })} />
        </div>
        <Field label="Event date" id={f("date")}>
          <input id={f("date")} type="date" min={today} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
        </Field>
        <Field label="Dancers" id={f("dancers")}>
          <NumberInput id={f("dancers")} value={v.dancers} min={1} max={500} onChange={(n) => setV({ ...v, dancers: n })} />
        </Field>
        <Field label="Songs" id={f("songs")} hint="Empty: the package's.">
          <NumberInput id={f("songs")} value={v.songs} min={1} max={50} onChange={(n) => setV({ ...v, songs: n })} />
        </Field>
        <Field label="Sessions" id={f("sessions")} hint="Empty: the package's.">
          <NumberInput id={f("sessions")} value={v.sessions} min={1} max={100} onChange={(n) => setV({ ...v, sessions: n })} />
        </Field>
        <div className="field">
          <label htmlFor={f("loc")} className="field__label">
            Sessions at
          </label>
          <Select
            id={f("loc")}
            required
            value={v.location}
            options={[
              { value: "studio", label: "The studio" },
              { value: "home", label: "Their home" },
              { value: "venue", label: "The venue" },
            ]}
            onChange={(l) => setV({ ...v, location: l })}
          />
        </div>
        <div className="field" data-wide>
          <Button type="submit" icon="rupee" busy={run.isPending}>
            Work out the estimate
          </Button>
        </div>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {est && <EstimateView est={est} />}
      {est && onBook && (
        <Button
          variant="primary"
          icon="plus"
          onClick={() => onBook({ kind: est.kind, dancers: est.dancers, songs: est.songs, sessions: est.sessions, event_date: est.date ?? "", location: v.location, package: est.package.id, price: est.total.amount, source: "walk_in" })}
        >
          Make a booking from this
        </Button>
      )}
    </Card>
  );
}

export function EstimateView({ est }: { est: Estimate }) {
  return (
    <div className="dn-estimate">
      <ul className="dn-quote">
        {est.lines.map((l) => (
          <li key={l.label}>
            <span className="dn-quote__label">{l.label}</span>
            <span className="num dn-quote__amt">{l.amount.label}</span>
          </li>
        ))}
        <li className="dn-quote__total">
          <span>{est.kind_label}, in all</span>
          <span className="num">{est.total.label}</span>
        </li>
      </ul>
      {(est.pace || est.notes.length > 0) && (
        <ul className="dn-estnotes">
          {est.pace && <li>{est.pace}</li>}
          {est.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------- Private lessons ----------

function LessonsTab({ d }: { d: PrivateData }) {
  const { today } = useBoot();
  const can = useCan();
  const toast = useToast();
  const lookups = useLookups();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const billIt = useAction((id: string) => post<{ data: { number: string }; amount: number | null }>(`/dance/bill/private_lesson/${id}`));
  const done = useAction((id: string) => patch(`/r/private_lesson/${id}`, { status: "done" }));
  const edit = can("private", "edit");
  const bill = edit && can("billing", "edit");
  const rate = lookups.data?.private_rate;
  const rows = [...d.lessons].sort((a, b) => `${b.data.date}${b.data.start}`.localeCompare(`${a.data.date}${a.data.start}`));
  const act = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(id);
    try {
      await fn();
      toast(ok);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't do that.", "error");
    } finally {
      setBusy(null);
    }
  };
  const cols: Column<Rec<Lesson>>[] = [
    { key: "when", label: "When", render: (l) => `${dayWord(l.data.date, today)}, ${timeRange(l.data.start, l.data.end)}` },
    { key: "who", label: "For", render: (l) => (l.data.student_id ? <Link to={`/students/${l.data.student_id}`} className="table__link">{l.data.name}</Link> : l.data.name) },
    { key: "ins", label: "Instructor", render: (l) => l.data.instructor_name, wide: true },
    { key: "room", label: "Room", render: (l) => (l.data.room ? roomName(lookups.data, l.data.room) : <span className="muted">Not set</span>), wide: true },
    { key: "price", label: "Price", align: "end", render: (l) => <span className="num">{money(l.data.price)}</span> },
    { key: "status", label: "Status", render: (l) => <Status options={LESSON_STATUSES} value={l.data.status} /> },
    {
      key: "act",
      label: "",
      align: "end",
      render: (l) => (
        <span className="dn-rowacts" onClick={(e) => e.stopPropagation()}>
          {l.data.invoice_id ? (
            <Link to={`/billing/${l.data.invoice_id}`} className="dn-billed">
              <Icon name="receipt" />
              Billed
            </Link>
          ) : bill && l.data.status !== "cancelled" && l.data.price ? (
            <Button size="small" busy={busy === l.id && billIt.isPending} onClick={() => void act(l.id, () => billIt.mutateAsync(l.id), `Private lesson billed to ${l.data.name}`)}>
              Bill the lesson
            </Button>
          ) : null}
          {edit && l.data.status === "booked" && l.data.date <= today && (
            <Button size="small" variant="quiet" busy={busy === l.id && done.isPending} onClick={() => void act(l.id, () => done.mutateAsync(l.id), "Marked done")}>
              Mark done
            </Button>
          )}
        </span>
      ),
    },
  ];
  return (
    <div className="dn-stackgap">
      <div className="dn-cardbar dn-cardbar--plain">
        <p className="muted">{rate ? `${money(rate)} an hour unless you set another price. Private lessons take a room, so they can't clash with a class.` : "Private lessons take a room, so they can't clash with a class."}</p>
        {edit && (
          <Button variant="primary" icon="plus" onClick={() => setOpen("new")}>
            Book a private lesson
          </Button>
        )}
      </div>
      <Card pad={false} className="dn-tablecard">
        <Table
          rows={rows}
          columns={cols}
          onOpen={edit ? (l) => setOpen(l.id) : undefined}
          caption="Private lessons"
          empty={
            <Empty icon="user" title="No private lessons in the last month">
              <p>Book one for a student preparing for an exam or a solo, or for someone outside the studio.</p>
            </Empty>
          }
        />
      </Card>
      <RecordDialog entity="private_lesson" id={open && open !== "new" ? open : null} open={!!open} onClose={() => setOpen(null)} initial={open === "new" ? { date: addDays(today, 1), start: "11:00", end: "12:00" } : undefined} title={open === "new" ? "Book a private lesson" : "Change the private lesson"} saveLabel={open === "new" ? "Book the lesson" : undefined} intro={open === "new" ? "Leave the price empty to charge the hourly rate. Use a room's name, like Studio A." : undefined} canDelete={false} />
    </div>
  );
}

// ---------- Studio hire ----------

interface Free {
  date: string;
  rooms: { room: { id: string; name: string; rate: number }; free: { start: string; end: string; label: string }[] }[];
}

function HireTab({ d }: { d: PrivateData }) {
  const { today } = useBoot();
  const can = useCan();
  const toast = useToast();
  const [date, setDate] = useState(addDays(today, 1));
  const free = useApi<Free>(`/dance/hire/free?date=${date}`, { placeholderData: (p) => p });
  const [book, setBook] = useState<Record<string, unknown> | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const billIt = useAction((id: string) => post(`/dance/bill/hire/${id}`));
  const setStatus = useAction((x: { id: string; status: string }) => patch(`/r/hire/${x.id}`, { status: x.status }));
  const edit = can("private", "edit");
  const bill = edit && can("billing", "edit");
  const act = async (id: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(id);
    try {
      await fn();
      toast(ok);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Couldn't do that.", "error");
    } finally {
      setBusy(null);
    }
  };
  const rows = [...d.hires].sort((a, b) => `${b.data.date}${b.data.start}`.localeCompare(`${a.data.date}${a.data.start}`));
  const cols: Column<PrivateData["hires"][number]>[] = [
    { key: "when", label: "When", render: (h) => `${dayWord(h.data.date, today)}, ${timeRange(h.data.start, h.data.end)}` },
    { key: "who", label: "Hired by", render: (h) => h.data.name },
    { key: "room", label: "Room", render: (h) => h.room_name },
    { key: "for", label: "For", render: (h) => h.data.purpose || <span className="muted">Not given</span>, wide: true },
    { key: "price", label: "Price", align: "end", render: (h) => <span className="num">{money(h.data.price)}</span> },
    { key: "status", label: "Status", render: (h) => <Status options={HIRE_STATUSES} value={h.data.status} /> },
    {
      key: "act",
      label: "",
      align: "end",
      render: (h) => (
        <span className="dn-rowacts" onClick={(e) => e.stopPropagation()}>
          {edit && h.data.status === "enquiry" && (
            <Button size="small" busy={busy === h.id && setStatus.isPending} onClick={() => void act(h.id, () => setStatus.mutateAsync({ id: h.id, status: "booked" }), `Booked: ${h.data.name}`)}>
              Confirm the booking
            </Button>
          )}
          {h.data.invoice_id ? (
            <Link to={`/billing/${h.data.invoice_id}`} className="dn-billed">
              <Icon name="receipt" />
              Billed
            </Link>
          ) : bill && ["booked", "done"].includes(h.data.status) && h.data.price ? (
            <Button size="small" busy={busy === h.id && billIt.isPending} onClick={() => void act(h.id, () => billIt.mutateAsync(h.id), `Studio hire billed to ${h.data.name}`)}>
              Bill the hire
            </Button>
          ) : null}
        </span>
      ),
    },
  ];
  return (
    <div className="dn-stackgap">
      <Card title="Free times" sub="Stretches of an hour or more in each room, inside opening hours, around classes, private lessons, rehearsals and other bookings.">
        <div className="dn-freebar">
          <label htmlFor="dn-free-date" className="field__label">
            On
          </label>
          <input id="dn-free-date" type="date" value={date} min={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <span className="muted">{dayWord(date, today)}</span>
        </div>
        {free.isLoading ? (
          <Loading />
        ) : free.error || !free.data ? (
          <ErrorNote error={free.error} retry={() => void free.refetch()} />
        ) : (
          <div className="dn-freegrid" aria-busy={free.isFetching || undefined}>
            {free.data.rooms.map((r) => (
              <section key={r.room.id} className="dn-freeroom" aria-labelledby={`dn-fr-${r.room.id}`}>
                <h3 id={`dn-fr-${r.room.id}`} className="dn-freeroom__name">
                  {r.room.name}
                  <span className="muted small">{r.room.rate ? `${money(r.room.rate)} an hour` : "No hire rate set"}</span>
                </h3>
                {r.free.length ? (
                  <ul className="dn-freelist">
                    {r.free.map((f) => (
                      <li key={f.start}>
                        {/* "9:30 pm" never splits, so a narrow row wraps after "to", not before "pm". */}
                        <span>{f.label.replace(/ (am|pm)\b/g, "\u00a0$1")}</span>
                        {edit && (
                          <Button size="small" onClick={() => setBook({ room: r.room.name, date, start: f.start, end: hhmm(Math.min(minutesOf(f.end), minutesOf(f.start) + 120)), status: "booked" })} aria-label={`Book ${r.room.name} from ${formatTime(f.start)}`}>
                            Book from {formatTime(f.start)}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted small">Nothing free for an hour or more {lower1(dayWord(date, today))}.</p>
                )}
              </section>
            ))}
          </div>
        )}
        {edit && <p className="muted small">Booking opens a form with two hours chosen; change the times there. The price is the room's hourly rate unless you set another.</p>}
      </Card>
      <Card title="Hire bookings" sub="The last month and everything ahead." pad={false} className="dn-tablecard">
        <Table rows={rows} columns={cols} onOpen={edit ? (h) => setOpen(h.id) : undefined} caption="Studio hire" empty={<Empty icon="store" title="No studio hire yet"><p>Choose a free time above to book the room for a workshop, a shoot or rehearsals.</p></Empty>} />
      </Card>
      <RecordDialog entity="hire" open={!!book} onClose={() => setBook(null)} initial={book ?? undefined} title="Book the studio" saveLabel="Book it" intro="The price is worked out from the room's hourly rate if you leave it empty." />
      <RecordDialog entity="hire" id={open} open={!!open} onClose={() => setOpen(null)} title="Change the hire" canDelete={false} />
    </div>
  );
}
