// Book a visit or a scan on OB/GYN OS, on the clinic core (as Dental's
// Book screen): what you need (the visit or scan, and the doctor), the
// next days with each day's free times, the times by doctor, and your
// choice, booked in the assistant with a name and mobile number. Times
// from GET /api/public/booking and /booking/slots; the doctors' focus and
// visiting days from the obgyn block.

import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { addDays, formatDate, formatTime } from "../../../../shared/dates.ts";
import { duration, money } from "../../../../shared/format.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { BookingForm, slotsOn, useBookingInfo, type DaySlots } from "../../../site/clinic/index.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Avatar, Btn, Chip, Live } from "../../../site/kit.tsx";
import type { Screen, ScreenProps } from "../../../site/registry.ts";
import { doctorRole, doctorTone, LawLine, lowerFirst } from "./parts.tsx";

const WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const dayLong = (date: string) => formatDate(date, { weekday: true, noYear: true, long: true });

function BookBody(x: ScreenProps) {
  const a = useAssistant();
  const info = useBookingInfo();
  const block = x.site.obgyn;
  const treatments = info.data?.treatments ?? [];
  const [tid, setTid] = useState<string | null>(null);
  const t = treatments.find((i) => i.id === tid) ?? treatments.find((i) => i.id === block?.doctors[0]?.visit?.treatment_id) ?? treatments[0] ?? null;
  const doctors = (info.data?.dentists ?? []).filter((d) => !t || !t.providers.length || t.providers.includes(d.id));
  const [who, setWho] = useState("any");
  const doctor = doctors.find((d) => d.id === who) ?? null;
  const closedOn = (date: string) => block?.hours.find((h) => h.day === WD[new Date(`${date}T00:00:00Z`).getUTCDay()])?.closed ?? false;
  const days = Array.from({ length: 8 }, (_, i) => addDays(x.site.today, i)).map((date) => ({ date, closed: closedOn(date) }));
  const counts = useQueries({
    queries: days.map((d) => ({ queryKey: ["obgyn", "slots", t?.id, d.date, doctor?.id ?? ""], queryFn: () => slotsOn(t!.id, d.date, doctor?.id), enabled: !!t && !d.closed, staleTime: 60_000, retry: 1 })),
  });
  const [day, setDay] = useState<string | null>(null);
  const firstFree = days.find((d, i) => !d.closed && (counts[i]?.data?.slots.length ?? 0) > 0)?.date ?? null;
  const shown = day && days.some((d) => d.date === day) ? day : firstFree;
  const i = days.findIndex((d) => d.date === shown);
  const daySlots: DaySlots["slots"] = (i >= 0 ? counts[i]?.data?.slots : undefined) ?? [];
  // The day's times asked doctor by doctor, so each column shows everyone's own (the day's count is for any doctor).
  const listed = doctors.filter((d) => who === "any" || d.id === who);
  const perDoc = useQueries({
    queries: (shown && t ? listed : []).map((d) => ({ queryKey: ["obgyn", "slots", t!.id, shown, d.id], queryFn: () => slotsOn(t!.id, shown!, d.id), staleTime: 60_000, retry: 1 })),
  });
  const mineOf = (id: string) => {
    const k = listed.findIndex((d) => d.id === id);
    return (perDoc[k]?.data?.slots ?? daySlots).filter((s) => s.provider_id === id);
  };
  const slots = shown && t ? listed.flatMap((d) => mineOf(d.id)).sort((a, b) => a.start.localeCompare(b.start)) : daySlots;
  const [pick, setPick] = useState<{ start: string; provider_id: string } | null>(null);
  const chosen = pick && slots.some((s) => s.start === pick.start && s.provider_id === pick.provider_id) ? pick : slots[0] ? { start: slots[0].start, provider_id: slots[0].provider_id } : null;
  const nameOf = (id: string) => info.data?.dentists.find((d) => d.id === id)?.name ?? "";
  const siteDoctor = (id: string) => block?.doctors.find((d) => d.id === id);
  const loading = info.isLoading || (!!t && counts.some((c) => c.isLoading));
  const scan = !!t && /scan|ultrasound|doppler/i.test(t.name);
  const book = (start: string, providerId: string) => {
    if (!t) return;
    const name = nameOf(providerId);
    const label = `${formatDate(start.slice(0, 10), { weekday: true, noYear: true })} at ${formatTime(start)}`;
    a.say({ you: `Book the ${lowerFirst(t.name)}, ${label}${name ? ` with ${name}` : ""}`, body: <BookingForm slot={{ start, treatment_id: t.id, provider_id: providerId, dentist: name, treatment: t.name, label }} /> });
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
    <div className="grid grid--flow">
      <section className="w s-12 filters" id="what" aria-labelledby="what-title">
        <div className="w__head">
          <span className="w__icon" aria-hidden="true">
            <Icon name="sliders" />
          </span>
          <h2 className="w__title" id="what-title">
            What you need
          </h2>
          <p className="w__meta mono">Times below fit what you pick</p>
        </div>
        <div className="filters__row">
          <p className="filters__k" id="f-treat">
            Visit or scan
          </p>
          <div className="chips" role="group" aria-labelledby="f-treat">
            {treatments.map((s) => (
              <Chip key={s.id} pressed={s.id === t?.id} onClick={() => (setTid(s.id), setPick(null), setWho("any"))}>
                {s.name}
              </Chip>
            ))}
          </div>
        </div>
        <div className="filters__row">
          <p className="filters__k" id="f-doc">
            Doctor
          </p>
          <div className="chips" role="group" aria-labelledby="f-doc">
            <Chip pressed={who === "any"} onClick={() => (setWho("any"), setPick(null))}>
              Any doctor
            </Chip>
            {doctors.map((d) => (
              <Chip key={d.id} pressed={who === d.id} onClick={() => (setWho(d.id), setPick(null))}>
                {d.name}
              </Chip>
            ))}
          </div>
        </div>
        {scan && <LawLine text={block?.law ?? ""} className="ob-law--fine" />}
      </section>

      <section className="w s-12" id="days" aria-labelledby="days-title">
        <div className="w__head">
          <span className="w__icon" aria-hidden="true">
            <Icon name="cal" />
          </span>
          <h2 className="w__title" id="days-title">
            Pick a day
          </h2>
          {t && <p className="w__meta mono">{`${t.name}, ${duration(t.duration)}, ${money(t.price)}`}</p>}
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
        <p className="w__desc">{shown ? "Free times by doctor. Tap one to choose it." : loading ? "Checking the diary" : "Nothing free in the next days for this. Ask the assistant, or message us, and we'll find you a time."}</p>
        {shown && (
          <div className="w__body">
            <div className="docs">
              {listed.map((d) => {
                  const mine = mineOf(d.id);
                  const sd = siteDoctor(d.id);
                  return (
                    <article key={d.id} className="doc inner" aria-labelledby={`doc-${d.id}`}>
                      <div className="doc__who">
                        <Avatar name={d.name} tone={doctorTone(x, d.id)} size="lg" />
                        <div>
                          <h3 className="doc__name" id={`doc-${d.id}`}>
                            {d.name}
                          </h3>
                          {sd && <p className="doc__role">{doctorRole(sd)}</p>}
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
                          {sd?.kind === "visiting" && sd.days_label ? `${sd.days_label}.` : sd?.next ? `Next free ${sd.next.label.replace(/^(Today|Tomorrow)/, (w) => w.toLowerCase())}.` : "Try another day."}
                        </p>
                      )}
                    </article>
                  );
                })}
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

export const bookScreen: Screen = {
  path: "book",
  nav: "book",
  grid: "flow",
  title: () => "Book a visit or a scan",
  description: (x) => `Pick a day and a free time at ${x.site.brand.name}. You only need your name and mobile number; we confirm on WhatsApp.`,
  head: () => ({ title: "Book a visit or a scan", lede: "Pick a day and a time. You only need your name and mobile number." }),
  body: BookBody,
  assistant: () => ({ placeholder: "Ask about times, scans or doctors" }),
};
