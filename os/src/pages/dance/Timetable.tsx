// The week's timetable: a grid of days and rooms (a list on phones), each
// class with its style, level, ages, instructor, places left, trials and
// make-ups. Choose a class to take its roll call, cancel it or mark a
// cover. Holidays in the week can be told to the families from here. The
// week is in the address (?from=), so links can open it.

import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { addDays, formatDate, minutesOf, weekStart } from "../../../shared/dates.ts";
import { plural } from "../../../shared/format.ts";
import { useBoot, useCan } from "../../app/boot.tsx";
import { post } from "../../lib/api.ts";
import { useAction, useApi } from "../../lib/data.ts";
import { IconButton } from "../../components/IconButton.tsx";
import { Select } from "../../components/fields.tsx";
import { useToast } from "../../components/Toast.tsx";
import { Badge, Button, Empty, ErrorNote, Loading, PageHead, Segmented } from "../../components/ui.tsx";
import { BatchDialog } from "./BatchDialog.tsx";
import { ClassDialog } from "./ClassDialog.tsx";
import { classState, dayWord, orWords, placesWords, runs, shortDate, StateBadge, StyleDot, styleColour, timeRange, useLocalNow, useLookups, type BatchLite, type Holiday, type Lookups, type Session } from "./common.tsx";

interface Week {
  from: string;
  to: string;
  today: string;
  now: string;
  rooms: { id: string; name: string }[];
  holidays: Holiday[];
  batches: BatchLite[];
  sessions: Session[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function Timetable() {
  const boot = useBoot();
  const can = useCan();
  const [params, setParams] = useSearchParams();
  const asked = params.get("from");
  const from = weekStart(asked && DATE.test(asked) ? asked : boot.today);
  const q = useApi<Week>(`/dance/timetable?from=${from}&days=7`, { placeholderData: (p) => p, refetchInterval: 120_000 });
  const lookups = useLookups();
  const own = !can("students");
  const [who, setWho] = useState<string>(own ? "mine" : "");
  const [style, setStyle] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [open, setOpen] = useState<Session | null>(null);
  const [adding, setAdding] = useState(false);
  const to = addDays(from, 6);
  const sameYear = to.slice(0, 4) === boot.today.slice(0, 4);
  const title = `${from.slice(0, 7) === to.slice(0, 7) ? Number(from.slice(8)) : formatDate(from, { noYear: true })} to ${formatDate(to, { noYear: sameYear })}`;
  const thisWeek = from === weekStart(boot.today);
  const go = (d: string | null) => setParams(d ? { from: d } : {}, { replace: true });

  const head = (
    <PageHead
      title="Timetable"
      sub={own ? "Every class this week. Yours are marked; choose one to take its roll call or see who's expected." : "Every class this week by day and room, with places left, free trials and make-ups. Choose a class to take its roll call, cancel it or mark a cover."}
      actions={
        can("timetable", "edit") && (
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Add a batch
          </Button>
        )
      }
    />
  );

  const shown = useMemo(() => {
    const all = q.data?.sessions ?? [];
    return all.filter((x) => (who === "mine" ? x.mine : who ? x.instructor_id === who || x.batch_instructor_id === who : true) && (!style || x.style === style));
  }, [q.data, who, style]);

  return (
    <>
      {head}
      <div className="dn-weekbar">
        <div className="dn-weekbar__nav">
          <IconButton icon="chevronLeft" label="Previous week" delay={800} onClick={() => go(addDays(from, -7))} />
          <Button onClick={() => go(null)} disabled={thisWeek}>
            This week
          </Button>
          <IconButton icon="chevronRight" label="Next week" delay={800} onClick={() => go(addDays(from, 7))} />
          <h2 className="dn-weekbar__title" aria-live="polite">
            {title}
            {thisWeek && <Badge tone="brand">This week</Badge>}
          </h2>
        </div>
        <div className="dn-weekbar__tools">
          <label className="sr-only" htmlFor="dn-week-date">
            Go to the week of a date
          </label>
          <input id="dn-week-date" className="dn-weekbar__date" type="date" value={from} onChange={(e) => e.target.value && go(weekStart(e.target.value))} />
          {own ? (
            <Segmented
              label="Whose classes"
              value={who}
              onChange={setWho}
              options={[
                { value: "mine", label: "Your classes" },
                { value: "", label: "Everyone's" },
              ]}
            />
          ) : (
            <>
              <label className="sr-only" htmlFor="dn-week-who">
                Instructor
              </label>
              <Select id="dn-week-who" value={who} placeholder="Every instructor" options={(lookups.data?.instructors ?? []).filter((i) => i.status !== "left").map((i) => ({ value: i.id, label: i.name }))} onChange={setWho} />
            </>
          )}
          <label className="sr-only" htmlFor="dn-week-style">
            Style
          </label>
          <Select id="dn-week-style" value={style} placeholder="Every style" options={(lookups.data?.styles ?? []).map((s) => ({ value: s.id, label: s.label }))} onChange={setStyle} />
          <span className="dn-weekbar__view">
            <Segmented
              label="Show the week as"
              value={view}
              onChange={setView}
              options={[
                { value: "grid", label: "Grid" },
                { value: "list", label: "List" },
              ]}
            />
          </span>
        </div>
      </div>

      {q.isLoading ? (
        <Loading />
      ) : q.error || !q.data ? (
        <ErrorNote error={q.error} retry={() => void q.refetch()} />
      ) : (
        <>
          <Holidays week={q.data} />
          {!q.data.sessions.length ? (
            <Empty icon="calendar" title="No classes this week" action={can("timetable", "edit") ? <Button icon="plus" onClick={() => setAdding(true)}>Add a batch</Button> : undefined}>
              <p>Classes come from each batch's days and times. Add a batch and its classes appear here every week.</p>
            </Empty>
          ) : (
            <>
              {view === "grid" && <WeekGrid week={q.data} sessions={shown} lookups={lookups.data} onOpen={setOpen} own={own} />}
              <WeekList week={q.data} sessions={shown} lookups={lookups.data} onOpen={setOpen} phoneOnly={view === "grid"} own={own} />
              {!shown.length && (
                <Empty icon="filter" title="No classes match">
                  <p>Choose every instructor and every style to see the whole week.</p>
                </Empty>
              )}
              <Legend lookups={lookups.data} sessions={shown} />
            </>
          )}
        </>
      )}
      <ClassDialog x={open} onClose={() => setOpen(null)} />
      <BatchDialog open={adding} onClose={() => setAdding(false)} />
    </>
  );
}

/** Holidays this week, with a way to tell the families sooner. */
function Holidays({ week }: { week: Week }) {
  const can = useCan();
  const toast = useToast();
  const now = useLocalNow();
  const tell = useAction(async (h: Holiday) => {
    let n = 0;
    for (let d = h.date < week.today ? week.today : h.date; d <= (h.end || h.date) && d <= addDays(week.today, 60); d = addDays(d, 1)) n += (await post<{ notified: number }>("/dance/holidays/notify", { date: d })).notified;
    return n;
  });
  const [busy, setBusy] = useState<string | null>(null);
  if (!week.holidays.length) return null;
  return (
    <ul className="dn-hols">
      {week.holidays.map((h) => {
        const range = h.end && h.end !== h.date ? `${shortDate(h.date, week.today, true)} to ${shortDate(h.end, week.today, true)}` : shortDate(h.date, week.today, true);
        const ahead = (h.end || h.date) >= week.today;
        const whyId = `dn-hol-${h.date}`;
        // The 9 am job tells families about a closed day one or two days ahead, never on the day.
        const first = h.date < week.today ? week.today : h.date;
        const tooSoon = first <= week.today || (first === addDays(week.today, 1) && minutesOf(now.time) >= 9 * 60);
        return (
          <li key={h.date} className="dn-hol">
            <div className="dn-hol__text">
              <p className="dn-hol__title">
                Studio closed {range}: {h.name}
              </p>
              {ahead && can("timetable", "edit") && (
                <p className="explained__why" id={whyId}>
                  {tooSoon
                    ? "It's too soon for the usual 9 am message two days before. Telling them now sends families with a class then the notice, with how to make it up; nobody is told twice."
                    : "Families with a class that day are told on WhatsApp at 9 am two days before, with how to make it up. Tell them now to give more notice; nobody is told twice."}
                </p>
              )}
            </div>
            {ahead && can("timetable", "edit") && (
              <Button
                icon="send"
                busy={busy === h.date}
                aria-describedby={whyId}
                onClick={async () => {
                  setBusy(h.date);
                  try {
                    const n = await tell.mutateAsync(h);
                    toast(n ? `Told ${plural(n, "family", "families")} the studio is closed` : "Every family with a class then has already been told");
                  } catch (err) {
                    toast(err instanceof Error ? err.message : "Couldn't send the messages.", "error");
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                Tell the families now
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const days = (from: string) => Array.from({ length: 7 }, (_, i) => addDays(from, i));

/** One class as a block: time, batch, ages and level, instructor, places, visitors. */
function Block({ x, lookups, onOpen, today, showRoom, own }: { x: Session; lookups: Lookups | undefined; onOpen: (x: Session) => void; today: string; showRoom?: boolean; own?: boolean }) {
  const now = useLocalNow();
  const state = classState(x, now);
  const batch = lookups?.batches.find((b) => b.id === x.batch_id);
  const covered = x.instructor_id !== x.batch_instructor_id;
  const label = `${x.batch}, ${dayWord(x.date, today)} ${timeRange(x.start, x.end)} in ${x.room_name}. ${state === "cancelled" ? "Cancelled. " : state === "holiday" ? "Studio closed. " : ""}${placesWords(x.free)}.`;
  return (
    <button type="button" className="dn-cls" data-state={state} data-mine={(own && x.mine) || undefined} style={{ ["--dn-style" as string]: styleColour(lookups, x.style) }} onClick={() => onOpen(x)} aria-label={label}>
      <span className="dn-cls__time">{timeRange(x.start, x.end)}</span>
      <span className="dn-cls__name">{x.batch}</span>
      <span className="dn-cls__sub">{[batch?.ages_label, batch?.level_label].filter(Boolean).join(" · ")}</span>
      <span className="dn-cls__sub">{[showRoom ? x.room_name : "", covered ? `Cover: ${x.instructor}` : x.instructor].filter(Boolean).join(" · ")}</span>
      {runs(x) ? (
        <span className="dn-cls__chips">
          <span className="dn-places" data-full={x.free <= 0 || undefined}>
            {placesWords(x.free)}
          </span>
          {x.trials > 0 && <span className="dn-chip dn-chip--info">{plural(x.trials, "trial")}</span>}
          {x.makeups > 0 && <span className="dn-chip">{plural(x.makeups, "make-up")}</span>}
          {own && x.mine && <span className="dn-chip dn-chip--brand">Yours</span>}
        </span>
      ) : (
        <span className="dn-cls__chips">
          <StateBadge state={state} />
        </span>
      )}
      {x.status === "changed" && !covered && x.note && <span className="dn-cls__note">{x.note}</span>}
    </button>
  );
}

function WeekGrid({ week, sessions, lookups, onOpen, own }: { week: Week; sessions: Session[]; lookups: Lookups | undefined; onOpen: (x: Session) => void; own: boolean }) {
  const ds = days(week.from);
  const closed = (d: string) => week.holidays.find((h) => h.date <= d && d <= (h.end || h.date));
  const rooms = week.rooms.length ? week.rooms : [{ id: "", name: "Studio" }];
  return (
    <div className="dn-tt" role="table" aria-label={`Timetable for the week of ${formatDate(week.from, { noYear: true })}`}>
      <div className="dn-tt__row dn-tt__row--head" role="row">
        <span className="dn-tt__corner" role="columnheader">
          <span className="sr-only">Room</span>
        </span>
        {ds.map((d) => (
          <span key={d} className="dn-tt__day" role="columnheader" data-today={d === week.today || undefined}>
            <span className="dn-tt__dname">{formatDate(d, { weekday: true }).split(" ")[0]}</span>
            <span className="dn-tt__dnum">{Number(d.slice(8))}</span>
          </span>
        ))}
      </div>
      {rooms.map((r) => (
        <div key={r.id} className="dn-tt__row" role="row">
          <span className="dn-tt__room" role="rowheader">
            {r.name}
          </span>
          {ds.map((d) => {
            const here = sessions.filter((x) => x.date === d && (x.room === r.id || (!r.id && true)));
            const h = closed(d);
            return (
              <div key={d} className="dn-tt__cell" role="cell" data-today={d === week.today || undefined} data-closed={h ? true : undefined}>
                {h && <span className="dn-tt__closed">Closed: {h.name}</span>}
                {here.map((x) => (
                  <Block key={`${x.batch_id}-${x.start}`} x={x} lookups={lookups} onOpen={onOpen} today={week.today} own={own} />
                ))}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function WeekList({ week, sessions, lookups, onOpen, phoneOnly, own }: { week: Week; sessions: Session[]; lookups: Lookups | undefined; onOpen: (x: Session) => void; phoneOnly: boolean; own: boolean }) {
  const ds = days(week.from);
  return (
    <div className="dn-weeklist" data-phone-only={phoneOnly || undefined}>
      {ds.map((d) => {
        const here = sessions.filter((x) => x.date === d);
        const h = week.holidays.find((x) => x.date <= d && d <= (x.end || x.date));
        return (
          <section key={d} className="dn-weeklist__day" aria-labelledby={`dn-wl-${d}`} data-today={d === week.today || undefined}>
            <h3 id={`dn-wl-${d}`} className="dn-weeklist__title">
              {formatDate(d, { weekday: true, noYear: true })}
              {d === week.today && <Badge tone="brand">Today</Badge>}
              {h && <Badge tone="neutral">Closed: {h.name}</Badge>}
            </h3>
            {here.length ? (
              <div className="dn-weeklist__blocks">
                {here.map((x) => (
                  <Block key={`${x.batch_id}-${x.start}`} x={x} lookups={lookups} onOpen={onOpen} today={week.today} own={own} showRoom />
                ))}
              </div>
            ) : (
              <p className="muted small">{h ? "No classes: the studio is closed." : "No classes."}</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Which colour is which style, for the classes shown, and what choosing one does for this role. */
function Legend({ lookups, sessions }: { lookups: Lookups | undefined; sessions: Session[] }) {
  const can = useCan();
  const styles = (lookups?.styles ?? []).filter((s) => sessions.some((x) => x.style === s.id));
  if (!styles.length) return null;
  // An instructor opens any class but takes only their own roll calls (ClassDialog).
  const own = !can("students");
  const roll = can("attendance", "edit") ? "take its roll call" : can("attendance") ? "open its roll call" : "";
  const hint = own
    ? `Choose a class to see its places, trials and make-ups${roll ? `, or one of yours to ${roll}` : ""}.`
    : `Choose a class to see who's coming${orWords([roll, can("timetable", "edit") ? "change it" : ""])}.`;
  return (
    <ul className="dn-keyline" aria-label="Styles">
      {styles.map((s) => (
        <li key={s.id}>
          <StyleDot colour={styleColour(lookups, s.id)} />
          {s.label}
        </li>
      ))}
      <li className="muted">{hint}</li>
    </ul>
  );
}
