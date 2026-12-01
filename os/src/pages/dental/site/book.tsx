// Book a visit, from the approved mock (os/mocks/app/dental-book.html): what
// you need (the treatment and the dentist), the days strip with each day's
// free times, the times by dentist with their day as a free and booked bar,
// and your choice, booked in the assistant with a name and mobile number.
// Times from the clinic core (GET /api/public/booking and /booking/slots);
// the visiting dentists and their days from the dental block.

import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import type { SiteDentist } from "../../../../shared/products/dental/site.ts";
import { formatDate, formatTime, minutesOf } from "../../../../shared/dates.ts";
import { duration, money } from "../../../../shared/format.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { BookingForm, slotsOn, useBookingInfo, type DaySlots } from "../../../site/clinic/index.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Avatar, Btn, Chip, Live } from "../../../site/kit.tsx";
import type { Screen, ScreenProps } from "../../../site/registry.ts";
import { doesOf, toneOf } from "./home.tsx";

const WD = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const WD_NAME: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const lowerFirst = (s: string) => s.replace(/^\w/, (c) => c.toLowerCase());
const dayLong = (date: string) => formatDate(date, { weekday: true, noYear: true, long: true });

/** One session of a dentist's day as a bar: the free times lit, everything else booked. */
function MiniDay({ sessions, free, mins, label }: { sessions: { from: string; to: string }[]; free: string[]; mins: number; label: string }) {
  return (
    <div className="mini-day" role="img" aria-label={label}>
      {sessions.map((s) => {
        const a = minutesOf(s.from);
        const b = minutesOf(s.to);
        return (
          <div key={s.from} className="mini-day__row">
            <p className="mini-day__k">
              <span>{formatTime(s.from)}</span>
              <span>{formatTime(s.to)}</span>
            </p>
            <div className="mini-day__bar">
              {free
                .map((t) => minutesOf(t.slice(11, 16)))
                .filter((m) => m >= a && m < b)
                .map((m) => (
                  <i key={m} className="is-on" style={{ left: `${(((m - a) / (b - a)) * 100).toFixed(2)}%`, width: `${((Math.min(mins, b - m) / (b - a)) * 100).toFixed(2)}%` }} />
                ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function BookBody(x: ScreenProps) {
  const a = useAssistant();
  const info = useBookingInfo();
  const block = x.site.dental;
  const treatments = info.data?.treatments ?? [];
  const [tid, setTid] = useState<string | null>(null);
  const t = treatments.find((i) => i.id === tid) ?? treatments.find((i) => i.id === block?.visit?.treatment_id) ?? treatments[0] ?? null;
  const dentists = (info.data?.dentists ?? []).filter((d) => !t || !t.providers.length || t.providers.includes(d.id));
  const [who, setWho] = useState<string>("any");
  const dentist = dentists.find((d) => d.id === who) ?? null;
  const days = (block?.days ?? []).slice(0, 8);
  const counts = useQueries({
    queries: days.map((d) => ({
      queryKey: ["dental", "slots", t?.id, d.date, dentist?.id ?? ""],
      queryFn: () => slotsOn(t!.id, d.date, dentist?.id),
      enabled: !!t && !d.closed,
      staleTime: 60_000,
    })),
  });
  const [day, setDay] = useState<string | null>(null);
  const firstFree = days.find((d, i) => !d.closed && (counts[i]?.data?.slots.length ?? 0) > 0)?.date ?? null;
  const shown = day && days.some((d) => d.date === day) ? day : firstFree;
  const i = days.findIndex((d) => d.date === shown);
  const slots: DaySlots["slots"] = (i >= 0 ? counts[i]?.data?.slots : undefined) ?? [];
  const [pick, setPick] = useState<{ start: string; provider_id: string } | null>(null);
  const chosen = pick && slots.some((s) => s.start === pick.start && s.provider_id === pick.provider_id) ? pick : slots[0] ? { start: slots[0].start, provider_id: slots[0].provider_id } : null;
  const weekday = shown ? WD[(new Date(`${shown}T00:00:00Z`).getUTCDay() + 6) % 7]! : "";
  const sessions = (block?.hours.find((h) => h.day === weekday)?.sessions ?? []).map((s) => ({ from: s.from, to: s.to }));
  const nameOf = (id: string) => info.data?.dentists.find((d) => d.id === id)?.name ?? block?.dentists.find((d) => d.id === id)?.name ?? "";
  const siteDentist = (id: string) => block?.dentists.find((d) => d.id === id);
  // Visiting dentists who don't do this visit, or aren't in that day, with their days and next free time.
  const visiting = (block?.dentists ?? []).filter((d) => d.kind === "visiting" && !dentists.some((p) => p.id === d.id) && (who === "any" || who === d.id));
  const loading = info.isLoading || (!!t && counts.some((c) => c.isLoading));
  const book = (start: string, providerId: string, treatmentId = t?.id ?? "", treatment = t?.name ?? "") => {
    const name = nameOf(providerId);
    const label = `${formatDate(start.slice(0, 10), { weekday: true, noYear: true })} at ${formatTime(start)}`;
    a.say({ you: `Book ${lowerFirst(treatment || "a visit")}, ${label}${name ? ` with ${name}` : ""}`, body: <BookingForm slot={{ start, treatment_id: treatmentId, provider_id: providerId, dentist: name, treatment, label }} /> });
  };
  if (info.isError || (!info.isLoading && !t))
    return (
      <div className="grid grid--flow">
        <section className="w s-12" id="what" aria-labelledby="what-title">
          <div className="w__head">
            <h2 className="w__title" id="what-title">
              Booking online isn't open
            </h2>
          </div>
          <p className="w__desc">Ask the assistant for a time, or message us on WhatsApp and we'll find you one.</p>
          <div className="w__foot">
            <Btn variant="primary" size="sm" icon="spark" onClick={() => a.ask("Book a visit")}>
              Ask for a time
            </Btn>
          </div>
        </section>
      </div>
    );
  return (
    <div className="grid grid--flow grid--dbook">
      <section className="w s-12 filters" id="what" aria-labelledby="what-title">
        <div className="w__head">
          <span className="w__icon" aria-hidden="true">
            <Icon name="sliders" />
          </span>
          <h2 className="w__title" id="what-title">
            What you need
          </h2>
          <p className="w__meta mono">Times below fit the visit you pick</p>
        </div>
        <div className="filters__row">
          <p className="filters__k" id="f-treat">
            Treatment
          </p>
          <div className="chips" role="group" aria-labelledby="f-treat">
            {treatments.map((i) => (
              <Chip key={i.id} pressed={i.id === t?.id} onClick={() => (setTid(i.id), setPick(null))}>
                {i.name}
              </Chip>
            ))}
          </div>
        </div>
        <div className="filters__row">
          <p className="filters__k" id="f-doc">
            Dentist
          </p>
          <div className="chips" role="group" aria-labelledby="f-doc">
            <Chip pressed={who === "any"} onClick={() => (setWho("any"), setPick(null))}>
              Any dentist
            </Chip>
            {dentists.map((d) => (
              <Chip key={d.id} pressed={who === d.id} onClick={() => (setWho(d.id), setPick(null))}>
                {d.name}
              </Chip>
            ))}
          </div>
        </div>
      </section>

      <section className="w s-12" id="days" aria-labelledby="days-title">
        <div className="w__head">
          <span className="w__icon" aria-hidden="true">
            <Icon name="cal" />
          </span>
          <h2 className="w__title" id="days-title">
            Pick a day
          </h2>
          {t && <p className="w__meta mono">{`${t.name}, ${duration(t.duration)}`}</p>}
        </div>
        <div className="w__body">
          <div className="days" role="group" aria-labelledby="days-title">
            {days.map((d, n) => {
              const free = counts[n]?.data?.slots.length;
              const none = d.closed || free === 0;
              const text = d.closed ? "Closed" : free === undefined ? "…" : free === 0 ? "Full" : `${free} free`;
              return (
                <button
                  key={d.date}
                  type="button"
                  className={`dayt${none ? " is-none" : ""}`}
                  aria-pressed={d.date === shown}
                  disabled={none}
                  aria-label={`${d.date === x.site.today ? "Today, " : ""}${dayLong(d.date)}: ${d.closed ? "closed" : free === undefined ? "checking" : free === 0 ? "fully booked" : `${free} free ${free === 1 ? "time" : "times"}`}`}
                  onClick={() => (setDay(d.date), setPick(null))}
                >
                  <span className="dayt__wd">{d.date === x.site.today ? "Today" : formatDate(d.date, { weekday: true }).split(" ")[0]}</span>
                  <span className="dayt__d">{Number(d.date.slice(8, 10))}</span>
                  <span className="dayt__n">{text}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="w s-12" id="times" aria-labelledby="times-title" aria-busy={loading || undefined}>
        <div className="w__head">
          <span className="w__icon" aria-hidden="true">
            <Icon name="clock" />
          </span>
          <h2 className="w__title" id="times-title">
            {shown ? dayLong(shown) : "Free times"}
          </h2>
          <p className="w__meta mono">
            <Live>{`From the diary, ${x.site.now.slice(11, 16)}`}</Live>
          </p>
        </div>
        <p className="w__desc">{shown ? "Free times by dentist. Tap one to choose it." : loading ? "Checking the diary" : "Nothing free in the next days for this. Ask the assistant, or message us, and we'll find you a time."}</p>
        {shown && (
          <div className="w__body">
            <div className="docs">
              {dentists
                .filter((d) => who === "any" || d.id === who)
                .map((d) => {
                  const mine = slots.filter((s) => s.provider_id === d.id);
                  const sd = siteDentist(d.id);
                  return (
                    <article key={d.id} className="doc inner" aria-labelledby={`doc-${d.id}`}>
                      <div className="doc__who">
                        <Avatar name={d.name} tone={toneOf(x, d.id)} size="lg" />
                        <div>
                          <h3 className="doc__name" id={`doc-${d.id}`}>
                            {d.name}
                          </h3>
                          {sd && <p className="doc__role">{`${sd.specialty_label}: ${lowerFirst(doesOf(sd))}`}</p>}
                        </div>
                      </div>
                      {mine.length ? (
                        <div className="times" role="group" aria-label={`Free times with ${d.name}`}>
                          {mine.map((s) => (
                            <button key={s.start} type="button" className="time" aria-pressed={chosen?.start === s.start && chosen.provider_id === d.id} onClick={() => setPick({ start: s.start, provider_id: d.id })}>
                              {formatTime(s.start)}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="doc__none">
                          <b>Nothing free this day</b>
                          {sd?.next ? `Next free ${lowerFirst(sd.next.label)}.` : "Try another day."}
                        </p>
                      )}
                      {sessions.length > 0 && t && (
                        <>
                          <MiniDay sessions={sessions} free={mine.map((s) => s.start)} mins={t.duration} label={`${d.name} on ${dayLong(shown)}: ${mine.length ? `free at ${mine.map((s) => formatTime(s.start)).join(", ")}` : "nothing free"}; everything else booked`} />
                          <p className="mini-legend" aria-hidden="true">
                            <span>
                              <i />
                              Free
                            </span>
                            <span>
                              <i className="is-booked" />
                              Booked
                            </span>
                          </p>
                        </>
                      )}
                    </article>
                  );
                })}
              {visiting.map((d) => (
                <VisitingColumn key={d.id} d={d} x={x} weekday={weekday} treatment={t?.name ?? ""} onBook={() => d.next && book(d.next.start, d.id, d.next.treatment_id, "")} />
              ))}
            </div>
          </div>
        )}
      </section>

      {chosen && t && shown && (
        <section className="w s-12 summary" id="choice" aria-labelledby="choice-title">
          <div className="summary__what">
            <h2 className="summary__k mono" id="choice-title">
              Your choice
            </h2>
            <p className="summary__main" aria-live="polite">
              {t.name}, {formatDate(shown, { weekday: true, noYear: true })} at {formatTime(chosen.start)}
            </p>
            <p className="summary__facts">
              <span>
                <Icon name="user" />
                {nameOf(chosen.provider_id)}
              </span>
              <span>
                <Icon name="clock" />
                {duration(t.duration)}
              </span>
              <span>
                <Icon name="tag" />
                {money(t.price)}
              </span>
              <span>
                <Icon name="wa" />
                Confirmed on WhatsApp
              </span>
            </p>
          </div>
          <Btn variant="primary" iconEnd="arrow" onClick={() => book(chosen.start, chosen.provider_id)}>
            Book {formatTime(chosen.start)}
          </Btn>
        </section>
      )}
    </div>
  );
}

/** A visiting dentist: the days they come, and their next free time for their own visit. */
function VisitingColumn({ d, x, weekday, treatment, onBook }: { d: SiteDentist; x: ScreenProps; weekday: string; treatment: string; onBook: () => void }) {
  const inToday = d.days.includes(weekday);
  return (
    <article className="doc inner" aria-labelledby={`doc-${d.id}`}>
      <div className="doc__who">
        <Avatar name={d.name} tone={toneOf(x, d.id)} size="lg" />
        <div>
          <h3 className="doc__name" id={`doc-${d.id}`}>
            {d.name}
          </h3>
          <p className="doc__role">{`${d.specialty_label}: ${lowerFirst(doesOf(d))}`}</p>
        </div>
      </div>
      <p className="doc__none">
        <b>{inToday ? "Not for this visit" : `Not in on ${WD_NAME[weekday] ?? "this day"}s`}</b>
        {`${doesOf(d)} only${treatment && !inToday ? `, so not for ${lowerFirst(treatment)}` : ""}.`}
      </p>
      <div className="week" role="img" aria-label={`Visits on ${d.days_label || "some days"}`}>
        {WD.map((w) => (
          <span key={w} className={d.days.includes(w) ? "is-in" : undefined}>
            {w[0]!.toUpperCase()}
          </span>
        ))}
      </div>
      {d.days_label && <p className="doc__k">{d.days_label}</p>}
      {d.next && (
        <Btn size="sm" onClick={onBook}>
          Book {lowerFirst(d.next.label)}
        </Btn>
      )}
    </article>
  );
}

export const bookScreen: Screen = {
  path: "book",
  nav: "book",
  grid: "flow",
  title: () => "Book a visit",
  description: (x) => `Pick a day and a free time at ${x.site.brand.name}. You only need your name and mobile number; we confirm on WhatsApp.`,
  head: () => ({ title: "Book a visit", lede: "Pick a day and a time. You only need your name and mobile number." }),
  body: BookBody,
  assistant: () => ({ placeholder: "Ask about times, prices or dentists" }),
};
