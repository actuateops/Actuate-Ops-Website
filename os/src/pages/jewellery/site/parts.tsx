// Jewellery OS's website parts, shared by its widgets, screens, cards and
// the customer's page: today's rates on the board, the price slip (every
// line from the Worker's one calculator, shared/products/jewellery/
// pricing.ts), the price-it and old gold forms, the catalogue's pieces, the
// brief form (a photo or a few words), consultation times and booking, a
// copy button for codes and the rules on large bills. No sums here: every
// figure on the page comes from the API.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ConsultBookedCard, ConsultSlot, GstView, OldGoldCard, PieceItem, PriceItCard, PriceLineView, RatesCard, SiteJewellery } from "../../../../shared/products/jewellery/site.ts";
import type { SiteAnswer } from "../../../../shared/site.ts";
import { get, post, upload } from "../../../lib/api.ts";
import { problem } from "../../../site/api.ts";
import type { ArtName } from "../../../site/art.ts";
import { Fine, FormProblem, formError, Honeypot, NamePhone, type FormError } from "../../../site/cards/forms.tsx";
import { Paras } from "../../../site/cards/view.tsx";
import { useSiteDataMaybe } from "../../../site/data.tsx";
import { Icon } from "../../../site/icons.tsx";
import { ArtThumb, Btn, cx, Field, Flaps, PhotoSlot } from "../../../site/kit.tsx";
import type { SiteData } from "../../../site/registry.ts";

/** The site's live jewellery block (GET /api/public/site). */
export const jOf = (x: SiteData | null | undefined): SiteJewellery | undefined => x?.site.jewellery;

/** The hallmark in a line: the API's first sentence about the HUID, then how to check it in the BIS CARE app. */
export const hallmarkLine = (j: SiteJewellery) => [j.hallmark.text.split(/(?<=\.)\s/)[0], j.hallmark.check].filter(Boolean).join(" ");

// ---------- Today's rates ----------

/** "24K gold" → ["24K", " gold"]; "Silver" → ["Silver", ""]. */
const splitLabel = (label: string): [string, string] => {
  const m = /^(\d+K)(\s.*)$/.exec(label);
  return m ? [m[1]!, m[2]!] : [label, ""];
};

/** The studio's own rates, a gram, on split-flap tiles (the words beside them for screen readers). */
export function RatesBoard({ card, max, change }: { card: RatesCard; max?: number; change?: boolean }) {
  const items = max ? card.items.slice(0, max) : card.items;
  return (
    <ul className="board rates">
      {items.map((r) => {
        const [k, rest] = splitLabel(r.label);
        return (
          <li key={r.purity} className="board__row rate">
            <p className="rate__k">
              <b>{k}</b>
              {rest}
              <small>{r.about}</small>
            </p>
            {change && r.change_label && <span className="rate__chg mono">{r.change_label}</span>}
            <span className="board__flaps">
              <Flaps text={r.per_gram.label} />
              <span className="sr-only">{`${r.label}: ${r.per_gram.label} a gram${change && r.change_label ? `, ${r.change_label}` : ""}`}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** When the rates are from: "Set by the studio this morning, a gram", with the time they were entered. */
export function RatesWhen({ card }: { card: RatesCard }) {
  return (
    <>
      <span className={card.today ? "live" : undefined}>{card.note}</span>
      {card.set_label && <span className="rates__at mono">{card.set_label}</span>}
    </>
  );
}

// ---------- The price slip ----------

/** A price, line by line, as the API worked it out: metal, making, wastage, stones, hallmarking, GST, then the total. */
export function Slip({ lines, gst, total, totalLabel = "About", basis, stale }: { lines: PriceLineView[]; gst: GstView[]; total: string; totalLabel?: string; basis?: boolean; stale?: boolean }) {
  return (
    <div className={cx("calc", stale && "is-stale")}>
      {lines.map((l) => (
        <p key={l.key} className="calc__line">
          <span>
            {l.label}
            {basis && l.basis && <small className="calc__basis">{l.basis}</small>}
          </span>
          <b>{l.amount.label}</b>
        </p>
      ))}
      {gst.map((g) => (
        <p key={g.label} className="calc__line">
          <span>{g.label}</span>
          <b>{g.amount.label}</b>
        </p>
      ))}
      <p className="calc__total">
        <span>{totalLabel}</span>
        <b>{total}</b>
      </p>
    </div>
  );
}

/** A call made as its inputs change: the last good answer stays on screen while the next one comes. */
function useLive<T>(key: string, call: () => Promise<T>, delay = 350) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const seq = useRef(0);
  const first = useRef(true);
  useEffect(() => {
    const n = ++seq.current;
    setBusy(true);
    const t = window.setTimeout(
      async () => {
        try {
          const out = await call();
          if (n !== seq.current) return;
          setData(out);
          setError(null);
        } catch (e) {
          if (n === seq.current) setError(problem(e));
        } finally {
          if (n === seq.current) setBusy(false);
        }
      },
      first.current ? 0 : delay,
    );
    first.current = false;
    return () => window.clearTimeout(t);
    // The key stands for the inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { data, error, busy };
}

const cardOf = <T extends { type: string }>(res: SiteAnswer, type: T["type"]): T | null => (res.cards.find((c) => c.type === type) as unknown as T | undefined) ?? null;

/** The purities the studio has set rates for: gold first, as on the board. */
const purityOptions = (j: SiteJewellery | undefined, goldOnly = false) => (j?.rates.items ?? []).filter((r) => !goldOnly || /^k\d+$/.test(r.purity)).map((r) => ({ value: r.purity, label: splitLabel(r.label)[0] === r.label ? r.label : splitLabel(r.label)[0] }));

/**
 * Price it: purity, weight and making to a worked price at today's rate
 * (POST /api/public/site/jewellery/price). It starts on a 10 g 22K chain
 * at 10% making.
 */
export function PriceIt({ x, full }: { x: SiteData; full?: boolean }) {
  const j = jOf(x);
  const options = purityOptions(j);
  const [purity, setPurity] = useState(() => (options.some((o) => o.value === "k22") ? "k22" : (options[0]?.value ?? "k22")));
  const [grams, setGrams] = useState("10");
  const [making, setMaking] = useState("10");
  const live = useLive(`${purity}|${grams}|${making}`, () =>
    post<SiteAnswer>("/public/site/jewellery/price", { purity, grams: grams.trim(), ...(making.trim() ? { making_pct: making.trim() } : {}) }).then((r) => cardOf<PriceItCard>(r, "gold_price")),
  );
  const card = live.data;
  if (!options.length) return <p className="calc__fine">{j?.rates.note ?? "Today's rates aren't set yet."}</p>;
  return (
    <div className="price-it" aria-busy={live.busy || undefined}>
      <div className="trio">
        <Field label="Purity">
          {(id) => (
            <select className="input select" id={id} value={purity} onChange={(e) => setPurity(e.target.value)}>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Weight">
          {(id) => (
            <div className="unit">
              <input className="input" id={id} inputMode="decimal" autoComplete="off" value={grams} onChange={(e) => setGrams(e.target.value)} aria-describedby="price-fine" />
              <span aria-hidden="true">g</span>
            </div>
          )}
        </Field>
        <Field label="Making">
          {(id) => (
            <div className="unit">
              <input className="input" id={id} inputMode="decimal" autoComplete="off" value={making} onChange={(e) => setMaking(e.target.value)} aria-describedby="price-fine" />
              <span aria-hidden="true">%</span>
            </div>
          )}
        </Field>
      </div>
      <div aria-live="polite">
        {card ? <Slip lines={card.lines} gst={card.gst} total={card.about.label} basis={full} stale={Boolean(live.error) || live.busy} /> : !live.error && <div className="calc calc--wait" aria-hidden="true" />}
        {live.error && (
          <p className="calc__fine is-rule" role="alert">
            {live.error}
          </p>
        )}
      </div>
      <p className="calc__fine" id="price-fine">
        {card ? [card.making_note, card.note].filter(Boolean).join(" ") : "Making is a percentage of the gold's value."}
      </p>
      {card?.rule_note && <p className="calc__fine is-rule">{card.rule_note}</p>}
      {full && card && <p className="calc__fine">{card.rate_label}. Hallmarking and stones are added when a piece has them.</p>}
    </div>
  );
}

/** Old gold: weight and the purity it might test at, to an estimate towards a new piece (POST /api/public/site/jewellery/oldgold). */
export function OldGold({ x, full }: { x: SiteData; full?: boolean }) {
  const options = purityOptions(jOf(x), true);
  const [grams, setGrams] = useState("20");
  const [purity, setPurity] = useState(() => (options.some((o) => o.value === "k22") ? "k22" : (options[0]?.value ?? "k22")));
  const live = useLive(`${grams}|${purity}`, () => post<SiteAnswer>("/public/site/jewellery/oldgold", { grams: grams.trim(), purity }).then((r) => cardOf<OldGoldCard>(r, "old_gold")));
  if (!options.length) return null;
  return (
    <div className="old-gold" aria-busy={live.busy || undefined}>
      <div className="pair">
        <Field label="Weight">
          {(id) => (
            <div className="unit">
              <input className="input" id={id} inputMode="decimal" autoComplete="off" value={grams} onChange={(e) => setGrams(e.target.value)} />
              <span aria-hidden="true">g</span>
            </div>
          )}
        </Field>
        <Field label="If it tests at">
          {(id) => (
            <select className="input select" id={id} value={purity} onChange={(e) => setPurity(e.target.value)}>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div aria-live="polite">
        {live.data ? <OldGoldSlip card={live.data} stale={Boolean(live.error) || live.busy} /> : !live.error && <div className="calc calc--wait calc--short" aria-hidden="true" />}
        {live.error && (
          <p className="calc__fine is-rule" role="alert">
            {live.error}
          </p>
        )}
      </div>
      {full && live.data?.note && <p className="calc__fine">{live.data.note}</p>}
    </div>
  );
}

/** What old gold is worth: its value at today's rate, less the melting deduction. */
export function OldGoldSlip({ card, stale }: { card: OldGoldCard; stale?: boolean }) {
  if (!card.value || !card.estimate) return null;
  return (
    <div className={cx("calc", stale && "is-stale")}>
      <p className="calc__line">
        <span>
          {card.weight_label} at {card.rate.label}
        </span>
        <b>{card.value.label}</b>
      </p>
      {card.deduction && (
        <p className="calc__line">
          <span>Less {card.deduction_pct}% for melting</span>
          <b>−{card.deduction.label}</b>
        </p>
      )}
      <p className="calc__total">
        <span>About</span>
        <b>{card.estimate.label}</b>
      </p>
    </div>
  );
}

// ---------- The catalogue's pieces ----------

const ART_BY_CATEGORY: Record<string, ArtName> = { pendant: "solitaire", earrings: "jhumka", ring: "pear", necklace: "cluster", bangle: "bar", bracelet: "bar", chain: "bar", mangalsutra: "cluster", nose_pin: "pear", silver: "cluster" };
const TONES = ["a", "c", "b", "d"] as const;
export const artOf = (p: PieceItem, i = 0) => ({ art: ART_BY_CATEGORY[p.category] ?? (["solitaire", "jhumka", "pear", "cluster", "bar"] as const)[i % 5], tone: TONES[i % TONES.length]! });

/** A piece as a tile: its photo (or designed art until there is one), name and price at today's rate. */
export function PieceTile({ p, i, phone, detail }: { p: PieceItem; i: number; phone?: boolean; detail?: boolean }) {
  const a = artOf(p, i);
  return (
    <li className={phone ? "p-piece" : "piece"}>
      <PhotoSlot src={p.photo_url} alt={p.name} art={a.art} tone={a.tone} />
      <p className="piece__name">{p.name}</p>
      <p className="piece__meta">{detail ? `${p.detail}, ${p.price_label}` : p.price_label}</p>
    </li>
  );
}

/** A piece as a row in an answer: a small picture, its details and price. */
export function PieceRow({ p, i }: { p: PieceItem; i: number }) {
  const a = artOf(p, i);
  return (
    <li className="pick-row">
      {p.photo_url ? <img className="thumb" src={p.photo_url} alt="" loading="lazy" /> : <ArtThumb art={a.art} tone={a.tone} />}
      <div>
        <p className="pick-row__name">{p.name}</p>
        <p className="pick-row__meta">
          {p.detail}
          {p.status === "reserved" ? ", reserved" : ""}
        </p>
      </div>
      <b>{p.price_label}</b>
    </li>
  );
}

// ---------- Codes ----------

/** A code with a copy button beside it (an order number, a repair number). */
export function CopyCode({ code, what = "number" }: { code: string; what?: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(false), 1800);
    return () => window.clearTimeout(t);
  }, [done]);
  return (
    <span className="code">
      <span className="code__v">{code}</span>
      <button
        type="button"
        className="code__copy"
        aria-label={`Copy the ${what} ${code}`}
        title={`Copy ${code}`}
        onClick={() => {
          void navigator.clipboard?.writeText(code).then(() => setDone(true), () => setDone(false));
        }}
      >
        {done ? (
          <Icon name="check" />
        ) : (
          <svg className="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <rect x="8.4" y="8.4" width="11.2" height="11.2" rx="2.2" />
            <path d="M15.6 8.4V6a1.6 1.6 0 0 0-1.6-1.6H6A1.6 1.6 0 0 0 4.4 6v8A1.6 1.6 0 0 0 6 15.6h2.4" />
          </svg>
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {done ? `${code} copied` : ""}
      </span>
    </span>
  );
}

/** A quiet rule line with an icon (the PAN and cash rules, the rate rule, the HUID). */
export function Rule({ icon = "info", children }: { icon?: "info" | "shield" | "scale" | "lock" | "bill"; children: ReactNode }) {
  return (
    <p className="rule">
      <Icon name={icon} />
      <span>{children}</span>
    </p>
  );
}

// ---------- Design with us: the brief ----------

const PHOTO_TYPES = "image/jpeg,image/png,image/webp";

/**
 * The brief: a photo of a piece they like and/or a few words, then their
 * name and mobile (POST /api/public/site/jewellery/brief). A designer
 * replies on WhatsApp. It replaces itself with what happened.
 */
export function BriefForm({ brief = "", file: first = null, bare, onDone }: { brief?: string; file?: File | null; bare?: boolean; onDone?: (a: SiteAnswer) => void }) {
  const data = useSiteDataMaybe();
  const [text, setText] = useState(brief);
  const [file, setFile] = useState<File | null>(first);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [hp, setHp] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<SiteAnswer | null>(null);
  if (done) return <BriefSent answer={done} />;
  const designer = data?.site.jewellery?.consult.next[0]?.host;
  return (
    <form
      className={cx("answer-card brief-form", bare && "brief-form--bare")}
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError(null);
        const fd = new FormData();
        fd.set("text", text.trim());
        fd.set("name", name.trim());
        fd.set("phone", phone.trim());
        fd.set("website", hp);
        if (file) fd.set("file", file);
        try {
          const res = await upload<SiteAnswer>("/public/site/jewellery/brief", fd);
          setDone(res);
          onDone?.(res);
        } catch (err) {
          setError(formError(err));
        } finally {
          setSending(false);
        }
      }}
    >
      {!bare && (
        <>
          <p className="answer-card__title">Send a design brief</p>
          <p className="answer-card__sub">A photo of something you like, a few words, or both. {designer ? `${designer} reads every brief` : "A designer reads every brief"} and replies on WhatsApp.</p>
        </>
      )}
      <label className="drop">
        <input type="file" className="sr-only" accept={PHOTO_TYPES} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <Icon name={file ? "image" : "upload"} />
        <span>
          <b>{file ? file.name : "Choose a photo"}</b>
          {file ? "Tap to choose another" : "A JPEG, PNG or WebP picture, up to 8 MB"}
        </span>
      </label>
      <Field label="In your own words" error={error?.field === "text" || error?.field === "file" ? error.text : null}>
        {(id, d) => <textarea className="input" id={id} rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="A lighter temple-style choker in 22K, with small rubies" aria-describedby={d} />}
      </Field>
      <NamePhone name={name} phone={phone} setName={setName} setPhone={setPhone} error={error} />
      <Honeypot value={hp} onChange={setHp} />
      <FormProblem error={error?.field === "text" || error?.field === "file" ? null : error} />
      <Btn type="submit" variant="primary" block busy={sending} icon="doc">
        Send my brief
      </Btn>
      <Fine icon="wa">Only the studio sees your photo and number, to reply about your design.</Fine>
    </form>
  );
}

function BriefSent({ answer }: { answer: SiteAnswer }) {
  const a = answer.cards.find((c) => c.type === "design_brief") as { text?: string } | undefined;
  return (
    <div className="answer-card">
      <p className="answer-card__title">
        <Icon name="check" /> Your brief is with the studio
      </p>
      <Paras text={answer.reply} />
      {a?.text && <p className="answer-card__sub">{a.text}</p>}
    </div>
  );
}

// ---------- Consultations ----------

/** Name and mobile for a chosen time, then the booking (POST /api/public/site/jewellery/consultation). */
export function ConsultForm({ start, label, mode, topic = "Design consultation", brief = "" }: { start: string; label: string; mode: "studio" | "video"; topic?: string; brief?: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [hp, setHp] = useState("");
  const [error, setError] = useState<FormError | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<ConsultBookedCard | null>(null);
  const [reply, setReply] = useState("");
  if (done) return <ConsultBooked card={done} />;
  if (reply) return <Paras text={reply} />;
  return (
    <form
      className="answer-card"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError(null);
        try {
          const res = await post<SiteAnswer>("/public/site/jewellery/consultation", { name: name.trim(), phone: phone.trim(), start, mode, topic, brief, website: hp });
          const card = cardOf<ConsultBookedCard>(res, "consult_booked");
          if (card) setDone(card);
          else setReply(res.reply);
        } catch (err) {
          setError(formError(err));
        } finally {
          setSending(false);
        }
      }}
    >
      <p className="answer-card__title">{label}</p>
      <p className="answer-card__sub">{mode === "video" ? "A video call: we send the link on WhatsApp before it starts." : "In the studio: we confirm on WhatsApp."}</p>
      <NamePhone name={name} phone={phone} setName={setName} setPhone={setPhone} error={error} />
      <Honeypot value={hp} onChange={setHp} />
      <FormProblem error={error} />
      <Btn type="submit" variant="primary" block busy={sending} icon="cal">
        Book this time
      </Btn>
      <Fine icon="wa">We confirm on WhatsApp. Only the studio sees your number.</Fine>
    </form>
  );
}

/** An .ics file for the visitor's calendar, from the booking's own details. */
function icsOf(c: ConsultBookedCard["calendar"]): string {
  const t = (s: string) => `${s.replace(/[-:]/g, "").slice(0, 13)}00`;
  const esc = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//website//consultation//EN", "BEGIN:VEVENT", `UID:${t(c.start)}-consultation`, `DTSTART:${t(c.start)}`, `DTEND:${t(c.end)}`, `SUMMARY:${esc(c.title)}`, `LOCATION:${esc(c.location)}`, "END:VEVENT", "END:VCALENDAR"];
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(lines.join("\r\n"))}`;
}

/** A booked consultation: when, where, and buttons for the calendar and directions. */
export function ConsultBooked({ card }: { card: ConsultBookedCard }) {
  return (
    <div className="answer-card">
      <p className="answer-card__k mono">
        <span>
          <Icon name="check" /> Booked
        </span>
        <span>{card.mode_label}</span>
      </p>
      <p className="answer-card__title">{card.when}</p>
      <p className="answer-card__sub">{card.text}</p>
      {card.mode === "studio" && card.address && <p className="answer-card__sub">{card.address}</p>}
      <div className="msg__acts">
        <Btn size="sm" icon="calplus" href={icsOf(card.calendar)} download="consultation.ics">
          Add to my calendar
        </Btn>
        {card.mode === "studio" && card.maps && (
          <Btn size="sm" icon="route" href={card.maps}>
            Directions
          </Btn>
        )}
      </div>
    </div>
  );
}

/** Free consultation times (GET /api/public/site/jewellery/slots): in the studio or on a video call, then a day and a time. */
export function ConsultPicker({ x, topic }: { x: SiteData; topic?: string }) {
  const j = jOf(x);
  const modes = j?.consult.modes ?? [{ value: "studio" as const, label: "In the studio" }];
  const [mode, setMode] = useState<"studio" | "video">(modes[0]?.value ?? "studio");
  const live = useLive(mode, () => get<{ mode: string; minutes: number; slots: ConsultSlot[] }>(`/public/site/jewellery/slots?mode=${mode}`), 0);
  const slots = live.data?.slots ?? [];
  const days = [...new Map(slots.map((s) => [s.date, s.day_label])).entries()];
  const [day, setDay] = useState<string | null>(null);
  const shownDay = day && days.some(([d]) => d === day) ? day : (days[0]?.[0] ?? null);
  const [chosen, setChosen] = useState<ConsultSlot | null>(null);
  if (chosen) {
    return (
      <div className="consult-chosen">
        <ConsultForm start={chosen.start} label={`${chosen.label}, ${chosen.mode === "video" ? "video call" : "in the studio"}`} mode={chosen.mode} topic={topic} />
        <button type="button" className="meta-link" onClick={() => setChosen(null)}>
          <Icon name="back" />
          Choose another time
        </button>
      </div>
    );
  }
  return (
    <div className="consult" aria-busy={live.busy || undefined}>
      {modes.length > 1 && (
        <div className="seg" role="group" aria-label="How you'd like to meet">
          {modes.map((m) => (
            <button key={m.value} type="button" aria-pressed={mode === m.value} onClick={() => setMode(m.value)}>
              <Icon name={m.value === "video" ? "video" : "pin"} />
              {m.label}
            </button>
          ))}
        </div>
      )}
      {live.error ? (
        <p className="calc__fine is-rule" role="alert">
          {live.error}
        </p>
      ) : live.data && !slots.length ? (
        <p className="calc__fine">No free times in the next week. Message us and we'll find one.</p>
      ) : (
        <>
          <div className="chips consult__days" role="group" aria-label="Day">
            {days.map(([d, label]) => (
              <button key={d} type="button" className="chip" aria-pressed={shownDay === d} onClick={() => setDay(d)}>
                {label}
              </button>
            ))}
          </div>
          <ul className="consult__times" aria-label="Free times">
            {slots
              .filter((s) => s.date === shownDay)
              .slice(0, 8)
              .map((s) => (
                <li key={s.start}>
                  <button type="button" className="slot-btn" onClick={() => setChosen(s)} aria-label={`Book ${s.label}, ${s.mode_label.toLowerCase()}, with ${s.host}`}>
                    {s.time_label}
                  </button>
                </li>
              ))}
          </ul>
        </>
      )}
    </div>
  );
}
