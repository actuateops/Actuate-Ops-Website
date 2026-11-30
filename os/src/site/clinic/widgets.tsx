// The clinic core's widgets: the next free times on the split-flap board
// (book one in the assistant), and a patient's own visits and
// prescriptions on their page. Products feed them from their own block
// (site.dental.board, site.obgyn.board) and page.

import type { ReactNode } from "react";
import type { PrescriptionsCard, SlotOption, VisitItem } from "../../../shared/site.ts";
import { formatDate, formatTime } from "../../../shared/dates.ts";
import { useAssistant } from "../assistant/context.tsx";
import { Icon } from "../icons.tsx";
import { Board, Btn, Live, MetaLink, Widget, type WidgetProps } from "../kit.tsx";
import type { MeData, ScreenProps, SiteData } from "../registry.ts";
import { BookingForm } from "./booking.tsx";
import { CancelVisit, PrescriptionRows, VisitRow } from "./visits.tsx";

/** "10:30 am" with the minutes always shown, so the board's tiles line up. */
export const boardTime = (start: string) => {
  const t = formatTime(start);
  return /:/.test(t) ? t : t.replace(/^(\d+)/, "$1:00");
};

/** "Today", "Tue 1": the day on the board, short enough for its tiles (the words beside them say "Tomorrow"). */
export const boardDay = (s: SlotOption) => (s.day_label === "Today" ? "Today" : formatDate(s.date, { weekday: true, noYear: true }).replace(/ \w+$/, ""));

export interface NextFreeOptions {
  /** The free times, soonest first (the product's block: board). */
  slots: (x: SiteData) => SlotOption[];
  /** Under each time: who, and what they see (default: the name). */
  who?: (s: SlotOption, x: SiteData) => ReactNode;
  title?: string;
  /** "Live from the diary". */
  live?: string;
  /** The corner link: a screen with every time, or a question for the assistant. */
  more?: { label: string; to?: string; ask?: string };
  count?: number;
  span?: WidgetProps["span"];
  rows?: WidgetProps["rows"];
}

/** "Next free": the soonest free times on the split-flap board, each with Book (the form opens in the assistant). */
export function NextFreeWidget(o: NextFreeOptions) {
  return function NextFree(x: ScreenProps) {
    const a = useAssistant();
    const slots = o.slots(x).slice(0, o.count ?? (x.phone ? 3 : 4));
    const time = x.site.now.slice(11, 16);
    const more = o.more;
    return (
      <Widget
        id="next-free"
        look="board"
        span={o.span ?? 5}
        rows={o.rows ?? 2}
        icon="clock"
        title={o.title ?? "Next free"}
        meta={more ? more.to !== undefined ? <MetaLink to={x.href(more.to)}>{more.label}</MetaLink> : <MetaLink onClick={() => a.ask(more.ask ?? "Book a visit")}>{more.label}</MetaLink> : undefined}
        desc={<Live>{`${o.live ?? "Live from the diary"}, ${time}`}</Live>}
      >
        {slots.length ? (
          <Board
            who={!!o.who}
            rows={slots.map((s) => ({
              key: `${s.start}-${s.provider_id}`,
              flaps: [boardDay(s), boardTime(s.start)],
              label: `${s.label}, ${s.dentist}`,
              who: o.who ? o.who(s, x) : s.dentist,
              action: (
                <button type="button" className="btn btn--light board__book" aria-label={`Book ${s.label} with ${s.dentist}`} onClick={() => a.say({ you: `Book ${s.label.replace(/^\w/, (c) => c.toLowerCase())} with ${s.dentist}`, body: <BookingForm slot={s} /> })}>
                  Book
                </button>
              ),
            }))}
          />
        ) : (
          <p className="board__none">Nothing free in the next two weeks. Message us and we'll find you a time.</p>
        )}
      </Widget>
    );
  };
}

// ---------- On a patient's own page ----------

/** Their next visit, large, then the others, with Cancel where they may. */
export function MeVisitsWidget(o: { span?: WidgetProps["span"]; rows?: WidgetProps["rows"] } = {}) {
  return function MeVisits(x: MeData) {
    const a = useAssistant();
    const page = x.page as unknown as { upcoming?: VisitItem[]; recent?: VisitItem[] };
    const upcoming = page.upcoming ?? [];
    const next = upcoming.find((v) => v.status !== "cancelled");
    return (
      <Widget
        id="next-visit"
        hue="a"
        span={o.span ?? 6}
        rows={o.rows ?? 2}
        icon="cal"
        title={next ? "Next visit" : "Your visits"}
        foot={
          next ? (
            <>
              <Btn variant="primary" size="sm" icon="spark" onClick={() => a.ask("Can I change my appointment?")}>
                Change the time
              </Btn>
              {next.can_cancel && (
                <Btn variant="quiet" size="sm" onClick={() => a.say({ you: `Cancel ${next.label}`, body: <CancelVisit visit={next} /> })}>
                  Cancel it
                </Btn>
              )}
            </>
          ) : (
            <Btn variant="primary" size="sm" icon="cal" onClick={() => a.ask("Book a visit")}>
              Book a visit
            </Btn>
          )
        }
      >
        {next ? (
          <>
            <div className="visit-when">
              <p className="visit-when__d">{formatDate(next.start.slice(0, 10), { weekday: true, noYear: true })}</p>
              <p className="visit-when__t">{formatTime(next.start)}</p>
            </div>
            <div className="visit-what">
              {next.treatment && (
                <p className="visit-row">
                  <Icon name="list" />
                  {next.treatment}
                </p>
              )}
              {next.dentist && (
                <p className="visit-row">
                  <Icon name="user" />
                  {next.dentist}
                </p>
              )}
              {x.site.contact.address && (
                <p className="visit-row">
                  <Icon name="pin" />
                  {x.site.contact.address}
                </p>
              )}
            </div>
            {upcoming.length > 1 && (
              <ul className="bills visits-more" aria-label="Later visits">
                {upcoming
                  .filter((v) => v !== next)
                  .slice(0, 3)
                  .map((v) => (
                    <VisitRow key={v.id} visit={v} />
                  ))}
              </ul>
            )}
          </>
        ) : (
          <p className="w__fine">Nothing booked at the moment. Book a visit here, or message us on WhatsApp.</p>
        )}
      </Widget>
    );
  };
}

/** Their prescriptions, each with its page. */
export function MePrescriptionsWidget(o: { span?: WidgetProps["span"] } = {}) {
  return function MePrescriptions(x: MeData) {
    const items = (x.page as unknown as { prescriptions?: PrescriptionsCard["items"] }).prescriptions ?? [];
    if (!items.length) return null;
    return (
      <Widget id="prescriptions" hue="c" span={o.span ?? 6} icon="pill" title="Prescriptions">
        <PrescriptionRows items={items.slice(0, 3)} />
      </Widget>
    );
  };
}
