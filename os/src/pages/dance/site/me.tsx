// A student's own page (/p/me/<token>, GET /api/public/me/<token>): their
// classes and the next one, "can't come" for an upcoming class
// (POST .../excuse), make-up credits and booking one (POST .../makeup),
// this month's attendance, fees paid and due (each bill opens its page
// with UPI), the show and practice notes. For a child, the parent sees the
// child's name. Make-up credits are the API's: only those with a class
// left to use them in.

import type { MeDance } from "../../../../shared/products/dance/site.ts";
import type { MePage } from "../../../../shared/site.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { useActionContext } from "../../../site/cards/view.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Btn, Note, Tag, Widget } from "../../../site/kit.tsx";
import { MeBillsWidget, MeContactWidget, MeGrid, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData, MeParts } from "../../../site/registry.ts";
import { AttendanceStats, bookMakeup, excuseClass, markLabel } from "./cards.tsx";

const pageOf = (me: MeData) => me.page as MeDance & MePage;
const whose = (s: MeDance["student"], what: string) => (s.minor ? `${s.first}'s ${what}` : `Your ${what}`);

/** Their batches, the next class, and "can't come" for the coming ones. */
function Classes(me: MeData) {
  const a = useAssistant();
  const x = useActionContext();
  const p = pageOf(me);
  const s = p.student;
  if (!s) return null;
  const upcoming = (p.upcoming ?? []).slice(0, 4);
  return (
    <Widget id="classes" hue="a" span={7} icon="music" title={whose(s, "classes")} meta={s.status_label} desc={p.next ? undefined : "No class coming up. The studio will tell you when the next one is."}>
      {p.next && (
        <div className="match__trial me-next">
          <div>
            <p className="match__trial-k mono">Next class</p>
            <p className="match__trial-v">{p.next.label}</p>
            <p className="w__fine">{[p.next.batch, p.next.instructor, p.next.room].filter(Boolean).join(", ")}</p>
          </div>
        </div>
      )}
      <ul className="dance-sessions">
        {upcoming.map((c) => (
          <li key={`${c.batch_id}-${c.date}-${c.start}`}>
            <span className="dance-sessions__when mono">{c.label}</span>
            <span className="dance-sessions__what">
              <b>{c.batch}</b>
              <small>{c.status === "cancelled" || c.status === "holiday" ? c.note || "No class" : [c.instructor, c.room, c.status === "changed" ? c.note : ""].filter(Boolean).join(", ")}</small>
            </span>
            {c.mark ? (
              <Tag tone="accent">{markLabel(c.mark)}</Tag>
            ) : c.status === "on" || c.status === "changed" ? (
              <Btn size="sm" aria-label={`Can't come to ${c.batch}, ${c.label}`} onClick={() => a.run({ you: `${s.minor ? `${s.first} can't` : "I can't"} come to ${c.batch}, ${c.label}`, src: "From your page" }, () => excuseClass(x, c))}>
                Can't come
              </Btn>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="w__fine">
        {s.batches.map((b) => `${b.name}: ${b.when_label}, with ${b.instructor}`).join(". ")}. "Can't come" tells the teacher and, where there's a class left to make it up in, offers a make-up.
      </p>
    </Widget>
  );
}

/** This month's attendance, then the missed classes that can still be made up (the API's credits: only those with a class left to use them in). */
function Credits(me: MeData) {
  const a = useAssistant();
  const x = useActionContext();
  const p = pageOf(me);
  const credits = p.credits ?? [];
  const booked = (p.makeups ?? []).filter((m) => m.status !== "cancelled");
  const att = p.attendance;
  return (
    <Widget id="credits" hue="b" span={5} icon="repeat" title="Attendance and make-ups" meta={att?.month_label}>
      {att && att.total > 0 ? <AttendanceStats a={att} /> : <p className="w__fine">No classes marked yet this month.</p>}
      <p className="me-k mono">{credits.length ? (credits.length === 1 ? "1 class to make up" : `${credits.length} classes to make up`) : "Make-up classes"}</p>
      {credits.length === 0 && booked.length === 0 && (
        <>
          <p className="w__fine">Nothing to make up. If {p.student?.minor ? `${p.student.first} misses` : "you miss"} a class, tap "Can't come" and a make-up is offered when there's a class left to use it in.</p>
          {me.site.dance?.makeup && <Note>{me.site.dance.makeup}</Note>}
        </>
      )}
      {credits.map((c) => (
        <div key={c.id} className="credit inner">
          <p className="credit__k">
            <b>{c.batch}</b>, missed {c.missed_label}
            <small>Use by {c.until_label}</small>
          </p>
          {c.options.length ? (
            <div className="chips">
              {c.options.slice(0, 3).map((o) => (
                <button key={`${o.batch_id}-${o.date}`} type="button" className="chip" onClick={() => a.run({ you: `Book the make-up: ${o.batch}, ${o.label}`, src: "From your page" }, () => bookMakeup(x, { credit_id: c.id, batch_id: o.batch_id, date: o.date }))}>
                  <Icon name="calplus" />
                  {o.batch}, {o.label}
                </button>
              ))}
            </div>
          ) : (
            <p className="w__fine">Every class it could be made up in is full for now. Ask the studio.</p>
          )}
        </div>
      ))}
      {booked.length > 0 && (
        <ul className="dance-sessions">
          {booked.map((m) => (
            <li key={m.id}>
              <span className="dance-sessions__when mono">{m.label}</span>
              <span className="dance-sessions__what">
                <b>{m.batch}</b>
                <small>Make-up</small>
              </span>
              <Tag>{m.status_label}</Tag>
            </li>
          ))}
        </ul>
      )}
      {p.pack && <p className="w__fine">{`${p.pack.left} classes left on the pack, until ${p.pack.until_label}.`}</p>}
      {att && att.items.length > 0 && (
        <details className="more">
          <summary>More details: this month's classes</summary>
          <ul className="dance-sessions">
            {att.items.slice(0, 8).map((i) => (
              <li key={`${i.date}-${i.batch}`}>
                <span className="dance-sessions__when mono">{i.date_label}</span>
                <span className="dance-sessions__what">
                  <b>{i.batch}</b>
                </span>
                <Tag tone={i.status === "present" ? "ok" : undefined}>{i.status_label}</Tag>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Widget>
  );
}

/** The show: the countdown, their dances and the costume fees, the next rehearsal. */
function Shows(me: MeData) {
  const p = pageOf(me);
  const sh = p.shows?.[0];
  if (!sh) return null;
  return (
    <Widget id="show" hue="d" span={6} icon="ticket" title={sh.name} meta={sh.days_to_go === 1 ? "1 day to go" : `${sh.days_to_go} days to go`} desc={`${sh.date_label}, ${sh.venue}.`}>
      <ul className="dance-sessions">
        {sh.items.map((i) => (
          <li key={i.name}>
            <span className="dance-sessions__what">
              <b>{i.name}</b>
              <small>Costume {i.costume_fee.label}</small>
            </span>
            <Tag tone={i.paid ? "ok" : i.billed ? "warn" : undefined}>{i.paid ? "Paid" : i.billed ? "Billed" : "Not billed yet"}</Tag>
          </li>
        ))}
      </ul>
      {sh.next_rehearsal && (
        <p className="w__fine">
          Next rehearsal: {sh.next_rehearsal.label}, {sh.next_rehearsal.place}.
        </p>
      )}
    </Widget>
  );
}

function Notes(me: MeData) {
  const p = pageOf(me);
  const notes = (p.notes ?? []).slice(0, 3);
  const exams = p.exams ?? [];
  if (!notes.length && !exams.length) return null;
  return (
    <Widget id="notes" hue="e" span={4} icon="doc" title="From the teachers">
      <ul className="dance-notes">
        {notes.map((n, i) => (
          <li key={`${n.date}-${i}`} className="inner">
            <p className="mono">
              {n.date_label}, {n.batch}, {n.by}
            </p>
            <p>{n.text.trim()}</p>
          </li>
        ))}
      </ul>
      {exams.map((e) => (
        <p key={`${e.style}-${e.grade}`} className="w__fine">
          {e.style} exam, {e.grade}: {e.date_label}. {e.status_label}.
        </p>
      ))}
    </Widget>
  );
}

const Bills6 = MeBillsWidget({ span: 6, rows: 1 });
const Bills12 = MeBillsWidget({ span: 12, rows: 1 });
const Info4 = MeLinkInfoWidget({ span: 4 });
const Contact4 = MeContactWidget({ span: 4 });
const Info6 = MeLinkInfoWidget({ span: 6 });
const Contact6 = MeContactWidget({ span: 6 });

/** The page's widgets, paired so that no row is left half empty: the show beside the bills, the notes beside the page's own two. */
function DanceMeBody(me: MeData) {
  const p = pageOf(me);
  const show = (p.shows?.length ?? 0) > 0;
  const notes = (p.notes?.length ?? 0) > 0 || (p.exams?.length ?? 0) > 0;
  const widgets = [Classes, Credits, show ? Bills6 : Bills12, ...(show ? [Shows] : []), ...(notes ? [Notes, Info4, Contact4] : [Info6, Contact6])];
  return <MeGrid x={me} widgets={widgets} />;
}

export const danceMe: MeParts = {
  body: DanceMeBody,
  about: ["Your classes and the next one", "Attendance and make-up classes", "Your fees, paid and due", "The annual show and practice notes"],
};
