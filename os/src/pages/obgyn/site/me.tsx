// Her own page on OB/GYN OS (/p/me/<token>), from the approved mock
// (os/mocks/app/obgyn-pregnancy.html). Nothing shows until her date of
// birth opens it (POST /api/public/me/<token>/obgyn/open gives a key for
// the day; /obgyn/page reopens with it after a reload). Then: her pregnancy
// week by week (the clinic's schedule as done, next and later, each step
// with Book or Change), her dates, what's next with real free times, the
// discreet WhatsApp reminder, and her next visit, reports, vaccines, bills
// and prescriptions. All from her own records (MeObgyn); cancelling goes
// through /obgyn/appointments/<id>/cancel with the key (index.tsx).

import { useQueries } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { MeObgyn, StepItem } from "../../../../shared/products/obgyn/site.ts";
import { addDays, formatDate, formatTime } from "../../../../shared/dates.ts";
import type { MePage } from "../../../../shared/site.ts";
import { post } from "../../../lib/api.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { ApiError, problem, useDemoQuery } from "../../../site/api.ts";
import { Fine } from "../../../site/cards/forms.tsx";
import { BookingForm, MePrescriptionsWidget, MeVisitsWidget, slotsOn } from "../../../site/clinic/index.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Btn, Field, Widget } from "../../../site/kit.tsx";
import { MeBillsWidget, MeContactWidget, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData } from "../../../site/registry.ts";
import { ReportRows, VaccineRows } from "./cards.tsx";
import { WeekLabel } from "./home.tsx";
import { LawLine, lowerFirst, StepList, Trimesters, whenLabel } from "./parts.tsx";

type Opened = { ok: true; key: string; key_expires: string; page: MePage };
const pageOf = (x: MeData) => x.page as MeObgyn & MePage;
const short = (d: string, today: string) => formatDate(d, { weekday: true, noYear: d.slice(0, 4) === today.slice(0, 4) });

// ---------- Her date of birth first ----------

const Contact = MeContactWidget({ span: 5 });

/** The check before anything shows: her date of birth (or a call, when it isn't on her records). */
function OpenPage(me: MeData) {
  const page = pageOf(me);
  // A demo's screenshots may pass ?dob= to open it (checked by the server like a typed one); a real install ignores it.
  const [given] = useState(() => {
    const v = typeof location === "undefined" ? "" : (new URLSearchParams(location.search).get("dob") ?? "");
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
  });
  const demo = useDemoQuery(!!given).data;
  const [dob, setDob] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const check = page.check;
  const open = async (value: string) => {
    setSending(true);
    setError(null);
    try {
      const r = await post<Opened>(`/public/me/${encodeURIComponent(me.token)}/obgyn/open`, { dob: value });
      me.setState({ ...me.state, key: r.key });
      me.setPage(r.page);
    } catch (err) {
      setError(problem(err));
    } finally {
      setSending(false);
    }
  };
  const auto = useRef(false);
  useEffect(() => {
    if (auto.current || !given || demo === undefined) return;
    auto.current = true;
    // Never keep a date of birth in the address.
    const u = new URL(location.href);
    u.searchParams.delete("dob");
    history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    if (demo) {
      setDob(given);
      void open(given);
    }
  }, [given, demo]);
  if (check?.kind === "call")
    return (
      <div className="grid grid--flow">
        <Widget id="open" hue="a" span={7} icon="lock" title="Call us to open your page" desc={check.hint} foot={me.site.contact.call ? <Btn href={me.site.contact.call} variant="primary" size="sm" icon="phone">Call {me.site.contact.phone_label}</Btn> : undefined} />
        <Contact {...me} />
      </div>
    );
  return (
    <div className="grid grid--flow">
      <Widget id="open" hue="a" span={7} icon="lock" title="Open your page" desc="Your page is private. Your date of birth opens it, so only you can see it.">
        <form
          className="answer-card answer-card--flat"
          onSubmit={(e) => {
            e.preventDefault();
            void open(dob);
          }}
        >
          <Field label={check?.label ?? "Your date of birth"} hint={check?.hint} error={error}>
            {(id, d) => <input className="input" id={id} type="date" required value={dob} max={me.site.today} onChange={(e) => setDob(e.target.value)} aria-describedby={d} aria-invalid={!!error || undefined} />}
          </Field>
          <Btn type="submit" variant="primary" block busy={sending} icon="lock">
            Open my page
          </Btn>
          <Fine>It's checked against your records and never shown.</Fine>
        </form>
      </Widget>
      <Contact {...me} />
    </div>
  );
}

// ---------- Her pregnancy ----------

/** The clinic's schedule, week by week: done, next and later, each step with Book (or Change once booked). */
function Schedule(x: MeData) {
  const a = useAssistant();
  const page = pageOf(x);
  const g = page.pregnancy;
  if (!g) return null;
  const pkg = x.site.obgyn?.packages.find((p) => /care/i.test(p.name));
  const pkgNote = (x.site.site.obgyn_explain ?? []).find((n) => n.key === "package")?.text;
  const book = (s: StepItem) => (s.service ? `Book the ${lowerFirst(s.service.name)}` : `Book the ${lowerFirst(s.name)}`);
  return (
    <Widget
      id="schedule"
      hue="plain"
      span={7}
      className="sched-card"
      icon="list"
      title="The clinic's schedule"
      meta={
        <span className="sched-legend" aria-hidden="true">
          <span>
            <i className="is-done" />
            Done
          </span>
          <span>
            <i className="is-next" />
            Next
          </span>
          <span>
            <i />
            Later
          </span>
        </span>
      }
      desc="From your first visit to the check after the birth. Tap Book on any step still to come."
    >
      <StepList
        label="Your pregnancy, step by step"
        steps={g.steps}
        next={g.next}
        on={x.site.today}
        today={`Today: ${g.label}`}
        due={{ weeks: "", label: g.edd_label }}
        sub={(s) => (s.note && !/^0 done$/.test(s.note) ? s.note : [s.window_label, s.service?.price_label].filter(Boolean).join(", "))}
        act={(s) =>
          s.booked ? (
            <Btn size="sm" aria-label={`Change the ${lowerFirst(s.name)} booked for ${s.booked.label}`} onClick={() => a.ask(`Can I change my visit ${whenLabel(s.booked!.label)}?`)}>
              Change
            </Btn>
          ) : ["done", "missed", "skipped"].includes(s.status) || !s.service ? null : (
            <Btn size="sm" variant={g.next?.id === s.id ? "primary" : "secondary"} aria-label={book(s)} onClick={() => a.ask(book(s))}>
              Book
            </Btn>
          )
        }
      />
      <LawLine text={page.law} className="ob-law--fine" />
      {pkg && (
        <div className="sched__pkg inner">
          <Icon name="heart" />
          <p>
            <b>
              {pkg.name}, {pkg.price_label}.
            </b>{" "}
            {pkgNote ?? ""}
          </p>
          <Btn size="sm" onClick={() => a.ask("What does a delivery cost?")}>
            Delivery costs
          </Btn>
        </div>
      )}
    </Widget>
  );
}

/** Her week, due date and trimester, from her records. */
function YourDates(x: MeData) {
  const g = pageOf(x).pregnancy;
  if (!g) return null;
  return (
    <Widget id="your-dates" hue="a" span={5} icon="sprout" title="Your dates" meta={g.doctor ? g.doctor : undefined}>
      <dl className="preg-facts">
        <div>
          <dt>This week</dt>
          <dd>
            <WeekLabel label={g.label} />
          </dd>
        </div>
        <div>
          <dt>Due date</dt>
          <dd>{g.edd_label}</dd>
        </div>
        <div>
          <dt>Trimester</dt>
          <dd>{g.trimester_label}</dd>
        </div>
      </dl>
      <Trimesters progress={g.progress} trimester={g.trimester} />
      <p className="w__fine tri__fine">{g.counted}</p>
      {g.week_note && (
        <p className="ob-visit">
          <Icon name="heart" />
          <span>{g.week_note}</span>
        </p>
      )}
    </Widget>
  );
}

/** What's next: the step her dates say comes next, with real free times for it (or its booking). */
function NextStep(x: MeData) {
  const a = useAssistant();
  const page = pageOf(x);
  const nx = page.pregnancy?.next ?? page.postnatal;
  const today = x.site.today;
  const svc = nx && !nx.booked ? nx.service : null;
  const from = nx && nx.from > today ? nx.from : today;
  const days = svc ? Array.from({ length: 10 }, (_, i) => addDays(from, i)).filter((d) => !nx || d <= addDays(nx.to, 14)) : [];
  const qs = useQueries({ queries: days.map((d) => ({ queryKey: ["obgyn", "me-slots", svc?.id, d], queryFn: () => slotsOn(svc!.id, d), enabled: !!svc, staleTime: 60_000, retry: 1 })) });
  // The first free time on each of the next three days that have one.
  const firsts = qs.flatMap((q) => (q.data?.slots[0] ? [q.data.slots[0]] : [])).slice(0, 3);
  const [pick, setPick] = useState<string | null>(null);
  const chosen = firsts.find((s) => `${s.start}|${s.provider_id}` === pick) ?? firsts[0] ?? null;
  const loading = qs.some((q) => q.isLoading);
  if (!nx) return null;
  const who = (id: string) => x.site.obgyn?.doctors.find((d) => d.id === id);
  const label = (start: string) => `${short(start.slice(0, 10), today)}, ${formatTime(start)}`;
  const upcoming = page.upcoming.find((v) => v.status !== "cancelled" && !/scan|test/i.test(v.treatment));
  return (
    <Widget
      id="next-step"
      hue="c"
      span={5}
      icon="scan"
      title={`Next: the ${lowerFirst(nx.name)}`}
      desc={nx.booked ? `Booked: ${nx.booked.label}${nx.booked.dentist ? `, ${nx.booked.dentist}` : ""}.` : [nx.window_label, nx.service?.price_label].filter(Boolean).join(". ") + "."}
      foot={
        nx.booked ? (
          <Btn size="sm" icon="spark" onClick={() => a.ask(`Can I change my visit ${whenLabel(nx.booked!.label)}?`)}>
            Change the time
          </Btn>
        ) : chosen && svc ? (
          <Btn
            variant="primary"
            size="sm"
            iconEnd="arrow"
            onClick={() => a.say({ you: `Book the ${lowerFirst(svc.name)}, ${label(chosen.start)}`, body: <BookingForm slot={{ start: chosen.start, treatment_id: svc.id, provider_id: chosen.provider_id, dentist: who(chosen.provider_id)?.name, treatment: svc.name, label: label(chosen.start) }} /> })}
          >
            Book {label(chosen.start)}
          </Btn>
        ) : svc ? (
          <Btn size="sm" icon="spark" onClick={() => a.ask(`Book the ${lowerFirst(svc.name)}`)}>
            Ask for a time
          </Btn>
        ) : undefined
      }
    >
      {!nx.booked && svc && (
        <>
          {firsts.length ? (
            <div className="slots" role="group" aria-label={`Free times for the ${lowerFirst(nx.name)}`}>
              {firsts.map((s) => (
                <button key={`${s.start}|${s.provider_id}`} type="button" className="slot" aria-pressed={chosen === s} onClick={() => setPick(`${s.start}|${s.provider_id}`)}>
                  <span className="slot__d">{short(s.start.slice(0, 10), today)}</span>
                  <span className="slot__t">{formatTime(s.start)}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="w__fine">{loading ? "Checking the diary" : "Nothing free in the next days. Ask for a time and the desk will find you one."}</p>
          )}
          {chosen && (
            <p className="slots__k">
              <Icon name="user" />
              <span>{[who(chosen.provider_id)?.name, who(chosen.provider_id)?.kind === "visiting" ? who(chosen.provider_id)?.days_label : "", svc.price_label].filter(Boolean).join(". ")}.</span>
            </p>
          )}
          {upcoming && nx.kind === "scan" && <p className="w__fine">{`Your next visit is ${whenLabel(upcoming.label)}${upcoming.dentist ? ` with ${upcoming.dentist}` : ""}.`}</p>}
        </>
      )}
      {nx.kind === "scan" && <LawLine text={page.law} className="ob-law--fine" />}
    </Widget>
  );
}

/** What the WhatsApp reminder says (when and where only), and the line that it never names a test or condition. */
function Reminders(x: MeData) {
  const page = pageOf(x);
  const r = page.reminder;
  return (
    <Widget id="reminders" hue="plain" span={5} icon="bell" title="Reminders" meta="On WhatsApp" desc={r ? undefined : "When your next visit is booked, a reminder comes on WhatsApp the day before."}>
      {r && (
        <div className="wa-bubble">
          <p className="wa-bubble__from">{x.site.brand.name}</p>
          <p>{r.text}</p>
          <p className="wa-bubble__t mono">{r.when_label}</p>
        </div>
      )}
      {page.reminder_rule && (
        <p className="private">
          <Icon name="lock" />
          <span>{page.reminder_rule}</span>
        </p>
      )}
    </Widget>
  );
}

/** Her reports: ready, not back yet, or the doctor goes through it with her. Never the results themselves. */
function Reports(x: MeData) {
  const a = useAssistant();
  const items = pageOf(x).reports;
  return (
    <Widget id="reports" hue="e" span={6} icon="doc" title="Reports" desc={items.length ? "Whether each one is ready. Your doctor explains the results." : "No reports on your page yet."} foot={items.length ? <Btn size="sm" icon="spark" onClick={() => a.ask("Is my report ready?")}>Ask about a report</Btn> : undefined}>
      {items.length > 0 && <ReportRows items={items.slice(0, 5)} />}
    </Widget>
  );
}

function Vaccines(x: MeData) {
  const a = useAssistant();
  const items = pageOf(x).vaccines;
  if (!items.length) return null;
  return (
    <Widget id="vaccines" hue="b" span={6} icon="shield" title="Vaccines" desc="From the clinic's schedule and your records." foot={<Btn size="sm" icon="spark" onClick={() => a.ask("Which vaccines are due?")}>Ask about vaccines</Btn>}>
      <VaccineRows items={items.slice(0, 5)} />
    </Widget>
  );
}

/** After a birth, or without a pregnancy on her records: what's next for her. */
function NoPregnancy(x: MeData) {
  const page = pageOf(x);
  if (page.pregnancy) return null;
  const p = page.postnatal;
  return (
    <Widget id="your-care" hue="a" span={7} icon="heart" title={p ? `Next: the ${lowerFirst(p.name)}` : "Your care"} desc={p ? [p.window_label, p.service?.price_label].filter(Boolean).join(", ") : "Your visits, reports and bills with the clinic are below."} />
  );
}

const lower = [MeVisitsWidget({ span: 6, rows: 1 }), Reports, Vaccines, MeBillsWidget({ span: 6, rows: 1 }), MePrescriptionsWidget({ span: 6 }), MeLinkInfoWidget({ span: 6 })];

function OpenBody(x: MeData) {
  const page = pageOf(x);
  return (
    <>
      {page.pregnancy ? (
        <div className="grid grid--preg">
          <Schedule {...x} />
          <YourDates {...x} />
          <NextStep {...x} />
          <Reminders {...x} />
        </div>
      ) : (
        <div className="grid grid--flow">
          <NoPregnancy {...x} />
          {page.postnatal && <NextStep {...x} />}
          <Reminders {...x} />
        </div>
      )}
      <div className="grid grid--flow ob-me-more">
        {lower.map((W, i) => (
          <W key={i} {...x} />
        ))}
      </div>
    </>
  );
}

/** Her page: locked until her date of birth; reopened with today's key after a reload. */
export function ObgynMe(me: MeData) {
  const page = pageOf(me);
  const key = me.state.key;
  const [restoring, setRestoring] = useState(page.locked && !!key);
  const latest = useRef(me);
  latest.current = me;
  // After a reload: the key from today opens the page again without asking.
  useEffect(() => {
    if (!page.locked || !key) return;
    let live = true;
    post<MePage>(`/public/me/${encodeURIComponent(latest.current.token)}/obgyn/page`, { key })
      .then((p) => {
        if (live) latest.current.setPage(p);
      })
      .catch((e: unknown) => {
        if (live && e instanceof ApiError && e.status === 401) latest.current.setState({});
      })
      .finally(() => {
        if (live) setRestoring(false);
      });
    return () => {
      live = false;
    };
  }, [page.locked, key]);
  if (page.locked && restoring) return <p className="loading w__fine">Opening your page</p>;
  if (page.locked) return <OpenPage {...me} />;
  return <OpenBody {...me} />;
}
