// Dance OS's cards in the conversation (shared/products/dance/site.ts):
// classes that fit, the free trial (its form, then the booking), fees and
// a family's quote, the choreography estimate, the week, one batch with
// its teacher, the annual show, the hours, notes, and on a student's page
// their classes, attendance and make-up credits. The actions open the
// trial and choreography forms, and on a student's page say "can't come"
// (POST /api/public/me/<token>/excuse) or book a make-up
// (POST /api/public/me/<token>/makeup).

import type { DanceAttendanceCard, DanceBatchCard, DanceBatchSummary, DanceChoreoCard, DanceClassesCard, DanceCreditsCard, DanceFeesCard, DanceHoursCard, DanceNotesCard, DanceSessionItem, DanceSessionsCard, DanceShowCard, DanceTrialCard, DanceWeekCard, MeDance } from "../../../../shared/products/dance/site.ts";
import type { MePage, SiteAction, SiteAnswer } from "../../../../shared/site.ts";
import { get, post } from "../../../lib/api.ts";
import { Actions } from "../../../site/cards/view.tsx";
import { useSiteDataMaybe } from "../../../site/data.tsx";
import { Icon } from "../../../site/icons.tsx";
import { KV, Note, Progress, Stats, Steps, Tag } from "../../../site/kit.tsx";
import type { ActionContext, ActionHandlers, CardProps, CardRenderers } from "../../../site/registry.ts";
import { ChoreoForm, danceOf, FreeTag, pickOf, styleHue, TrialForm } from "./parts.tsx";

/** One batch: its name and ages, when and with whom, places left and the fee. */
export function BatchLine({ b, why }: { b: DanceBatchSummary; why?: string }) {
  const data = useSiteDataMaybe();
  return (
    <li className="batch">
      <span className="batch__dot" style={{ ["--dot" as string]: styleHue(data ? danceOf(data) : null, b.style) }} aria-hidden="true" />
      <div className="batch__what">
        <p className="batch__name">
          {b.name}
          <span>{b.ages_label}</span>
        </p>
        <p className="batch__when">
          {b.when_label}, {b.instructor.name}
          {b.fee ? `. ${b.fee.label}` : ""}
        </p>
        <p className="batch__spots">{why ? <Tag>{why}</Tag> : <FreeTag b={b} />}</p>
      </div>
    </li>
  );
}

function Classes({ card }: CardProps<DanceClassesCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.query.label || card.title}</span>
      </p>
      {card.items.length > 0 ? (
        <ul className="batches">
          {card.items.map((b) => (
            <BatchLine key={b.id} b={b} />
          ))}
        </ul>
      ) : (
        <p className="answer-card__sub">No batch fits that exactly.</p>
      )}
      {card.also.length > 0 && (
        <>
          <p className="answer-card__k mono">
            <span>Also close</span>
          </p>
          <ul className="batches">
            {card.also.map((x) => (
              <BatchLine key={x.batch.id} b={x.batch} why={x.why} />
            ))}
          </ul>
        </>
      )}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

/** What happens after a free trial is booked. */
function TrialNext() {
  const data = useSiteDataMaybe();
  const wear = (data ? danceOf(data)?.wear : null) ?? [];
  return (
    <>
      <Steps
        label="What happens next"
        items={[
          { icon: "wa", when: "Now", what: "The confirmation on WhatsApp, with what to bring" },
          { icon: "music", when: "On the day", what: "Your free class with the teacher" },
          { icon: "chat", when: "After", what: "Ask us anything, or join the batch" },
        ]}
      />
      {wear.length > 0 && (
        <>
          <p className="answer-card__k mono">
            <span>What to wear and bring</span>
          </p>
          <ul className="dance-list">
            {wear.map((w) => (
              <li key={w}>
                <Icon name="check" />
                {w}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Trial({ card }: CardProps<DanceTrialCard>) {
  if (card.state === "ask") {
    const act = card.actions.find((a): a is SiteAction & { kind: "dance_trial" } => a.kind === "dance_trial");
    const sessions = act?.sessions ?? card.sessions.map(pickOf);
    const names = sessions.map((p) => card.sessions.find((s) => s.batch_id === p.batch_id && s.date === p.date)?.batch ?? "");
    return <TrialForm sessions={sessions} forChild={act?.for_child ?? card.for_child} ages={act?.ages ?? card.ages} title={card.title} names={names} />;
  }
  return (
    <div className="answer-card" role="status">
      <p className="answer-card__title">
        <Icon name="check" />
        {card.title}
      </p>
      {card.sessions.length > 0 && (
        <KV items={card.sessions.map((s) => [s.label, [s.batch, s.instructor, s.room].filter(Boolean).join(", ")])} />
      )}
      {card.text && <p className="answer-card__sub">{card.text}</p>}
      <TrialNext />
    </div>
  );
}

function Fees({ card }: CardProps<DanceFeesCard>) {
  const q = card.quote;
  return (
    <div className="answer-card">
      {q ? (
        <>
          <p className="answer-card__k mono">
            <span>{card.title}</span>
          </p>
          <KV
            items={q.lines.map((l) => [
              <span key="k">
                {l.label}
                <small className="dance-sub">{[l.plan, l.batch ? `${l.likely ? "likely " : ""}${l.batch}` : "", l.discount ? `${l.discount.label} off` : ""].filter(Boolean).join(", ")}</small>
              </span>,
              l.amount.label,
            ])}
          />
          <p className="dance-total">
            <span>Each month</span>
            <b>{q.monthly.label}</b>
          </p>
          <p className="answer-card__sub">
            Registration {q.registration.label} once{q.registration_note ? `, ${q.registration_note}` : ""}.{q.first_free ? " The first class is free." : ""}
          </p>
        </>
      ) : (
        <KV items={card.plans.map((p) => [<span key="k">{p.name}<small className="dance-sub">{p.about}</small></span>, p.label])} />
      )}
      {(card.due_label || card.note) && <Note icon="info">{[card.note, card.due_label].filter(Boolean).join(" ")}</Note>}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

function Choreo({ card }: CardProps<DanceChoreoCard>) {
  const e = card.estimate;
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{e.kind_label}</span>
        <span>{[e.dancers ? `${e.dancers} dancers` : "", e.date_label].filter(Boolean).join(", ")}</span>
      </p>
      <p className="answer-card__title">{e.package.name}</p>
      <KV items={e.lines.map((l) => [l.label, l.amount.label])} />
      <p className="dance-total">
        <span>About</span>
        <b>{e.total.label}</b>
      </p>
      {e.pace && <p className="answer-card__sub">{e.pace}</p>}
      {e.notes.map((n) => (
        <Note key={n}>{n}</Note>
      ))}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

/** What's noted against an upcoming class: "excused" is "Can't come". */
export const markLabel = (m: string) => (m === "excused" ? "Can't come" : m === "makeup" ? "Make-up" : m.charAt(0).toUpperCase() + m.slice(1).replace(/_/g, " "));

export function SessionRows({ items }: { items: (DanceSessionItem & { mark?: string | null })[] }) {
  return (
    <ul className="dance-sessions">
      {items.map((s) => (
        <li key={`${s.batch_id}-${s.date}-${s.start}`} className={s.status === "cancelled" || s.status === "holiday" ? "is-off" : undefined}>
          <span className="dance-sessions__when mono">{s.label}</span>
          <span className="dance-sessions__what">
            <b>{s.batch}</b>
            <small>{s.status === "cancelled" || s.status === "holiday" ? s.note || "No class" : [s.instructor, s.room, s.status === "changed" ? s.note : ""].filter(Boolean).join(", ")}</small>
          </span>
          {s.mark && <Tag tone="accent">{markLabel(s.mark)}</Tag>}
        </li>
      ))}
    </ul>
  );
}

function Week({ card }: CardProps<DanceWeekCard>) {
  const days = card.days.filter((d) => d.sessions.length || d.holiday);
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
      </p>
      {days.length === 0 && <p className="answer-card__sub">No classes that week.</p>}
      {days.map((d) => (
        <div key={d.date} className="dance-day">
          <p className="dance-day__k">
            <b>{d.label}</b>
            {d.date === card.today && <Tag tone="accent">Today</Tag>}
            {d.holiday && <Tag>Closed: {d.holiday}</Tag>}
          </p>
          {d.sessions.length > 0 && (
            <KV
              items={d.sessions.map((s) => [
                <span key="k">
                  {s.batch}
                  <small className="dance-sub">{s.status === "cancelled" ? s.note || "Cancelled" : `${s.ages_label}, ${s.instructor}`}</small>
                </span>,
                s.status === "cancelled" ? "Cancelled" : `${s.time_label}, ${s.free > 0 ? `${s.free} free` : "full"}`,
              ])}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function Batch({ card }: CardProps<DanceBatchCard>) {
  const b = card.batch;
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>
          {b.style_label}, {b.level_label}
        </span>
        <FreeTag b={b} />
      </p>
      <p className="answer-card__title">
        {b.name}, {b.ages_label}
      </p>
      <KV
        items={[
          ["When", b.when_label],
          ["Teacher", `${card.instructor.name}, ${card.instructor.styles_label}`],
          ["Room", [b.room.name, b.room.about].filter(Boolean).join(", ")],
          ...(b.fee ? ([["Fees", b.fee.label]] as [string, string][]) : []),
        ]}
      />
      {b.about && <p className="answer-card__sub">{b.about}</p>}
      {card.instructor.bio && <p className="answer-card__sub">{card.instructor.bio}</p>}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

function Show({ card }: CardProps<DanceShowCard>) {
  const s = card.show;
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{s.kind_label}</span>
        <span>{s.days_to_go === 1 ? "1 day to go" : `${s.days_to_go} days to go`}</span>
      </p>
      <p className="answer-card__title">{s.name}</p>
      <KV
        items={[
          ["When", [s.date_label, s.time_label].filter(Boolean).join(", ")],
          ["Where", s.venue],
          ...(s.rehearsals_label ? ([["Rehearsals", s.rehearsals_label]] as [string, string][]) : []),
          ...(s.next_rehearsal ? ([["Next rehearsal", `${s.next_rehearsal.label}, ${s.next_rehearsal.place}`]] as [string, string][]) : []),
          ...(s.costume_fee ? ([["Costume", `${s.costume_fee.label} a dance`]] as [string, string][]) : []),
        ]}
      />
      {s.about && <p className="answer-card__sub">{s.about}</p>}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

function Hours({ card }: CardProps<DanceHoursCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.open.label}</span>
      </p>
      <KV items={card.hours.map((h) => [h.name, h.closed ? "Closed" : h.label])} />
      {card.holidays.length > 0 && (
        <>
          <p className="answer-card__k mono">
            <span>Closed on</span>
          </p>
          <KV items={card.holidays.map((h) => [h.label, h.name])} />
        </>
      )}
      {card.text && <p className="answer-card__sub">{card.text}</p>}
    </div>
  );
}

function Notes({ card }: CardProps<DanceNotesCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
      </p>
      <ul className="dance-list">
        {card.items.map((i) => (
          <li key={i}>
            <Icon name="check" />
            {i}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Sessions({ card }: CardProps<DanceSessionsCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
      </p>
      {card.items.length ? <SessionRows items={card.items} /> : <p className="answer-card__sub">No classes coming up.</p>}
      <Actions actions={card.actions} look="btn" />
    </div>
  );
}

/** Present, missed, excused and made up this month: from the roll call. */
export function AttendanceStats({ a }: { a: MeDance["attendance"] }) {
  return (
    <>
      <Stats
        items={[
          { value: String(a.present), label: "Present" },
          { value: String(a.missed), label: "Missed" },
          { value: String(a.excused), label: "Told us" },
          { value: String(a.makeups), label: "Made up" },
        ]}
      />
      {a.rate !== null && (
        <>
          <p className="progress-k">
            <span>{Math.round(a.rate * 100)}% of the classes marked</span>
            <span>{a.total} marked</span>
          </p>
          <Progress value={a.rate} />
        </>
      )}
    </>
  );
}

function Attendance({ card }: CardProps<DanceAttendanceCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
        <span>{card.attendance.month_label}</span>
      </p>
      {card.attendance.total > 0 ? <AttendanceStats a={card.attendance} /> : <p className="answer-card__sub">No classes marked yet this month.</p>}
    </div>
  );
}

function Credits({ card }: CardProps<DanceCreditsCard>) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>{card.title}</span>
      </p>
      {card.credits.length > 0 && (
        <KV items={card.credits.map((c) => [`${c.batch}, missed ${c.missed_label}`, `Use by ${c.until_label}`])} />
      )}
      {card.text && <p className="answer-card__sub">{card.text}</p>}
    </div>
  );
}

export const DANCE_CARDS: CardRenderers = {
  dance_classes: Classes,
  dance_trial: Trial,
  dance_fees: Fees,
  dance_choreo: Choreo,
  dance_week: Week,
  dance_batch: Batch,
  dance_show: Show,
  dance_hours: Hours,
  dance_notes: Notes,
  dance_sessions: Sessions,
  dance_attendance: Attendance,
  dance_credits: Credits,
};

// ---------- Actions ----------

/** After a change on a student's page, the page again from the API. */
async function refresh(x: ActionContext) {
  if (!x.me) return;
  try {
    x.me.setPage(await get<MePage>(`/public/me/${x.me.token}`));
  } catch {
    // The answer already says what happened; the page catches up on the next visit.
  }
}

type ExcuseReply = { reply: string; credit_id: string; options: DanceSessionItem[] };

/** "Can't come": marks the class as missed with notice, and offers the make-ups the API says there's a class for. */
export async function excuseClass(x: ActionContext, a: { batch_id: string; date: string; label: string }): Promise<SiteAnswer> {
  if (!x.me) return { reply: "Open your own page to tell us you can't come.", cards: [], suggestions: [] };
  const r = await post<ExcuseReply>(`/public/me/${x.me.token}/excuse`, { batch_id: a.batch_id, date: a.date });
  void refresh(x);
  const cards: SiteAnswer["cards"] = r.options.length
    ? [
        {
          type: "dance_sessions",
          title: "Make it up in one of these",
          items: r.options.map((o) => ({ ...o, mark: null })),
          actions: r.options.map((o) => ({ kind: "dance_makeup", label: `Book ${o.batch}, ${o.label}`, credit_id: r.credit_id, batch_id: o.batch_id, date: o.date })),
        },
      ]
    : [];
  return { reply: r.reply, cards, suggestions: [] };
}

/** Books a make-up class for a missed one. */
export async function bookMakeup(x: ActionContext, a: { credit_id: string; batch_id: string; date: string }): Promise<SiteAnswer> {
  if (!x.me) return { reply: "Open your own page to book a make-up class.", cards: [], suggestions: [] };
  const r = await post<{ reply: string }>(`/public/me/${x.me.token}/makeup`, { credit_id: a.credit_id, batch_id: a.batch_id, date: a.date });
  void refresh(x);
  return { reply: r.reply, cards: [], suggestions: [] };
}

export const DANCE_ACTIONS: ActionHandlers = {
  dance_trial: { icon: "calplus", run: (a, x) => x.assistant.say({ you: a.label, body: <TrialForm sessions={a.sessions} forChild={a.for_child} ages={a.ages} /> }) },
  dance_choreo: { icon: "phone", run: (a, x) => x.assistant.say({ you: a.label, body: <ChoreoForm facts={a.facts} /> }) },
  dance_excuse: { icon: "close", run: (a, x) => x.assistant.run({ you: a.label, src: "From your page" }, () => excuseClass(x, a)) },
  dance_makeup: { icon: "repeat", run: (a, x) => x.assistant.run({ you: a.label, src: "From your page" }, () => bookMakeup(x, a)) },
};
