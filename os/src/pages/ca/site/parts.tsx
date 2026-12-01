// CA OS website pieces shared by its widgets, cards and the client's page:
// the visitor's profile (kept for the visit, so the home and the Due dates
// screen agree), due dates as rows, and the card renderers for the CA card
// types (compliance, gstin, notice, bill, services, needed). The cards'
// actions are the shared kinds (lead, ask, call, WhatsApp, link, me).

import { useSyncExternalStore, type ReactNode } from "react";
import type { BillCard, CaProfile, ComplianceCard, DueDate, GstinCard, NeededCard, NoticeCard, ServicesCard } from "../../../../shared/products/ca/site.ts";
import { readCaProfile } from "../../../../shared/ask.ts";
import { money } from "../../../../shared/format.ts";
import { Actions } from "../../../site/cards/view.tsx";
import { Icon } from "../../../site/icons.tsx";
import { KV, Note, Tag } from "../../../site/kit.tsx";
import type { CardProps, CardRenderers } from "../../../site/registry.ts";

// ---------- The visitor's profile ----------

export type Profile = Partial<CaProfile>;

export const ENTITY_OPTIONS: [string, string][] = [
  ["individual", "Individual"],
  ["proprietorship", "Proprietorship"],
  ["partnership", "Partnership"],
  ["llp", "LLP"],
  ["company", "Private limited"],
  ["trust", "Trust"],
  ["huf", "HUF"],
];
export const GST_OPTIONS: [string, string][] = [
  ["monthly", "GST monthly"],
  ["qrmp", "GST quarterly"],
  ["none", "No GST"],
];
export const TDS_OPTIONS: [string, string][] = [
  ["yes", "TDS"],
  ["no", "No TDS"],
];
/** The turnovers the assistant offers, read the same way it reads them. */
export const TURNOVER_OPTIONS: [string, string][] = ["Salary only", "Under ₹1 crore", "₹1 crore to ₹2 crore", "₹2 crore to ₹5 crore", "Over ₹5 crore"]
  .map((t): [string, string] => [String(readCaProfile(t, "turnover").turnover ?? ""), t])
  .filter(([v]) => v !== "");
export const AUDIT_OPTIONS: [string, string][] = [
  ["yes", "Tax audit"],
  ["no", "No tax audit"],
  ["unsure", "Not sure about audit"],
];

/** Where a visitor starts: the business the approved mock shows, which they change in a tap. */
const START: Profile = { entity: "company", gst: "monthly", tds: true };
const KEY = "ca-site-profile";

function load(): Profile {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Profile | null;
    return v && typeof v === "object" ? v : START;
  } catch {
    return START;
  }
}

let current: Profile | null = null;
const subs = new Set<() => void>();
const snapshot = () => (current ??= load());

/** The visitor's profile for this visit, shared by every widget that shows due dates. */
export function useProfile(): [Profile, (p: Profile) => void] {
  const p = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    snapshot,
    () => START,
  );
  const set = (next: Profile) => {
    current = next;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Private browsing: it lasts until the page closes.
    }
    subs.forEach((f) => f());
  };
  return [p, set];
}

/** The standard dates (the site's live block) that apply to a profile. */
export function datesFor(all: DueDate[], p: Profile): DueDate[] {
  return all.filter((d) => {
    switch (d.service) {
      case "tds":
        return p.tds !== false;
      case "gst":
        return p.gst === "monthly" ? /^monthly/i.test(d.who) : p.gst === "qrmp" ? /^quarterly/i.test(d.who) : false;
      case "gstr9":
        return p.gst !== "none" && (p.turnover ?? 0) > 2e9;
      case "roc":
        return p.entity === "company" || p.entity === "llp";
      case "tax_audit":
        return p.audit === "yes";
      default:
        return true;
    }
  });
}

/** The profile's details for a lead, as the assistant sends them. */
export const profileDetails = (p: Profile) => ({ entity: p.entity ?? null, turnover: p.turnover ?? null, gst: p.gst ?? null, tds: p.tds ?? null, audit: p.audit ?? null });

/** A select that looks like a chip: one fact about the visitor's business. */
export function ProfileSelect({ label, value, options, onChange, placeholder, missing }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void; placeholder?: string; missing?: boolean }) {
  return (
    <label className={missing ? "chip chip--select is-missing" : "chip chip--select"}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {(!value || placeholder) && (
          <option value="" disabled={!!value}>
            {placeholder ?? label}
          </option>
        )}
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
      <Icon name="chev" />
    </label>
  );
}

// ---------- Due dates as rows ----------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "In 6 days" as "6 days" (with "In" for screen readers), "Today", "2 days ago". */
function Countdown({ d }: { d: DueDate }) {
  const soon = d.days_left <= 7;
  const short = d.days_label.replace(/^In /, "");
  return (
    <Tag tone={d.days_left < 0 ? "accent" : soon ? "warn" : undefined}>
      {short !== d.days_label && <span className="sr-only">In </span>}
      {short}
    </Tag>
  );
}

/** Due dates as rows: the date, the form and its period, and how long is left (or where it's got to, on a client's page). */
export function DueList({ items, status, who }: { items: DueDate[]; status?: boolean; who?: boolean }) {
  return (
    <ul className="dues">
      {items.map((d, i) => (
        <li key={`${d.form}-${d.due}-${i}`} className="due">
          <span className="due__date" aria-hidden="true">
            <b>{Number(d.due.slice(8, 10))}</b>
            <span>{MONTHS[Number(d.due.slice(5, 7)) - 1]}</span>
          </span>
          <div className="due__what">
            <p className="due__name">
              {d.form}
              <span className="sr-only">, due {d.due_label}</span>
            </p>
            <p className="due__sub">{[`For ${d.period}`, who && d.who, status && d.status_label && d.days_label.toLowerCase()].filter(Boolean).join(", ")}</p>
          </div>
          {status && d.status_label ? <Tag tone={/filed|done|paid/i.test(d.status_label) ? "ok" : /waiting|you/i.test(d.status_label) ? "warn" : undefined}>{d.status_label}</Tag> : <Countdown d={d} />}
        </li>
      ))}
    </ul>
  );
}

// ---------- Cards ----------

const Card = ({ k, end, title, children }: { k?: ReactNode; end?: ReactNode; title?: ReactNode; children?: ReactNode }) => (
  <div className="answer-card">
    {(k || end) && (
      <p className="answer-card__k mono">
        <span>{k}</span>
        {end}
      </p>
    )}
    {title && <p className="answer-card__title">{title}</p>}
    {children}
  </div>
);

function Compliance({ card }: CardProps<ComplianceCard>) {
  const p = card.profile;
  const facts = p ? [p.entity_label, p.gst_label, p.tds_label, p.turnover_label].filter(Boolean).join(", ") : "";
  return (
    <Card k={p ? "Your due dates" : "Due dates"} end={<span>From the rules</span>} title={card.title}>
      {facts && <p className="answer-card__sub">{facts}</p>}
      {card.items.length ? <DueList items={card.items.slice(0, 8)} who={!p} /> : <p className="answer-card__sub">Nothing falls due in the next three months for this.</p>}
      {card.items.length > 8 && <p className="answer-card__sub">And {card.items.length - 8} more after that.</p>}
      {card.notes.slice(0, 2).map((n) => (
        <Note key={n}>{n}</Note>
      ))}
      <Actions actions={card.actions} />
    </Card>
  );
}

export function GstinResult({ card }: { card: GstinCard }) {
  return (
    <div className={card.valid ? "gst-result inner" : "gst-result inner is-bad"}>
      <p className="gst-result__head">
        <span className="badge" aria-hidden="true">
          <Icon name={card.valid ? "check" : "alert"} />
        </span>
        {card.valid ? "Valid GSTIN" : "Not a valid GSTIN"}
      </p>
      {card.valid ? (
        <KV
          items={[
            ["State", card.state],
            ["PAN", <span className="mono">{card.pan}</span>],
            ["Held by", card.holder],
          ]}
        />
      ) : (
        <p className="w__fine">{card.problem}</p>
      )}
      {card.note && <p className="w__fine">{card.note}</p>}
    </div>
  );
}

function Gstin({ card }: CardProps<GstinCard>) {
  return (
    <Card k={<span className="mono">{card.gstin}</span>}>
      <GstinResult card={card} />
    </Card>
  );
}

export function NoticeFacts({ card }: { card: NoticeCard }) {
  return (
    <KV
      items={[
        ...(card.period ? ([["For", card.period]] as [ReactNode, ReactNode][]) : []),
        ...(card.demand ? ([["Amount", card.demand.label]] as [ReactNode, ReactNode][]) : []),
        ["Reply by", card.reply_by_label || "The date on the notice"],
      ]}
    />
  );
}

/** "GST ASMT-10, a scrutiny notice"; "GST notice" when no form is named. */
export const noticeTitle = (card: NoticeCard) => (/notice$/i.test(card.form) ? card.form : `${card.authority === "GST" && !/^gst/i.test(card.form) ? "GST " : ""}${card.form}, ${card.about.split(":")[0]}`);

/** What the notice is for, in a sentence: the part of `about` after its name. */
export function noticeMore(card: NoticeCard): string {
  const i = card.about.indexOf(":");
  const s = i > 0 ? card.about.slice(i + 1).trim() : "";
  return s ? `${s[0]!.toUpperCase()}${s.slice(1)}.` : "";
}

function Notice({ card }: CardProps<NoticeCard>) {
  return (
    <Card k="What it says" end={card.days_label ? <Tag tone={(card.days_left ?? 99) <= 7 ? "warn" : undefined}>{card.days_label}</Tag> : undefined} title={noticeTitle(card)}>
      <NoticeFacts card={card} />
      {noticeMore(card) && <p className="answer-card__sub">{noticeMore(card)}</p>}
      <Note>{card.note}</Note>
      <Actions actions={card.actions} />
    </Card>
  );
}

/** A bill as the assistant read it: the supplier, the taxable value, the taxes and the total. */
export function Receipt({ card }: { card: BillCard }) {
  const rows: [string, string | undefined][] = [
    ["Taxable value", card.taxable?.label],
    ["CGST", card.cgst?.label],
    ["SGST", card.sgst?.label],
    ["IGST", card.igst?.label],
  ];
  return (
    <div className="receipt" aria-label="The bill as we read it">
      <p className="receipt__from">{card.party || card.kind_label || "The bill"}</p>
      {card.gstin && (
        <p className="receipt__row">
          <span>GSTIN</span>
          <b className="mono">{card.gstin}</b>
        </p>
      )}
      {(card.number || card.date_label) && (
        <p className="receipt__row">
          <span>{card.number ? `No. ${card.number}` : "Date"}</span>
          <b>{card.date_label}</b>
        </p>
      )}
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <p key={k} className="receipt__row">
            <span>{k}</span>
            <b className="mark-read">{v}</b>
          </p>
        ))}
      {card.total && (
        <p className="receipt__row is-total">
          <span>Total</span>
          <b className="mark-read">{card.total.label}</b>
        </p>
      )}
    </div>
  );
}

function Bill({ card }: CardProps<BillCard>) {
  if (!card.read)
    return (
      <Card title="We couldn't read this photo">
        <p className="answer-card__sub">Send it to us on WhatsApp and a person will look, or paste the bill's text here.</p>
        <Actions actions={card.actions} />
      </Card>
    );
  return (
    <Card k={card.kind_label || "Bill"} end={<span>{card.read_by === "model" ? "Read by the assistant" : "Read from the text"}</span>}>
      <Receipt card={card} />
      {card.adds_up !== null && <Note icon={card.adds_up ? "check" : "alert"}>{card.adds_up ? "The taxable value and the tax add up to the total." : "The taxable value and the tax don't add up to the total."}</Note>}
      {card.gstin_valid === false && <Note icon="alert">The GSTIN on it doesn't pass the check, so it may have a typo.</Note>}
      {card.notes.slice(0, 2).map((n) => (
        <Note key={n}>{n}</Note>
      ))}
      <Actions actions={card.actions} />
    </Card>
  );
}

/** "from ₹2,500 a month", or how the fee is set when there's no starting fee. */
export function FeeText({ s }: { s: { from_fee: number | null; unit: string; from_label: string } }) {
  if (s.from_fee === null) return <>{s.from_label || "Quoted after a short call"}</>;
  return (
    <>
      from <b>{money(s.from_fee)}</b>
      {s.unit ? ` ${s.unit}` : ""}
    </>
  );
}

function Services({ card }: CardProps<ServicesCard>) {
  return (
    <Card k="Services and fees">
      <ul className="services services--list">
        {card.items.map((s) => (
          <li key={s.name}>
            <span className="s-name">{s.name}</span>
            <span className="s-fee">
              <FeeText s={s} />
            </span>
          </li>
        ))}
      </ul>
      {card.note && <Note>{card.note}</Note>}
      <Actions actions={card.actions} />
    </Card>
  );
}

/** What's still needed, month by month. */
export function NeededList({ months }: { months: NeededCard["months"] }) {
  return (
    <ul className="needed">
      {months.map((m) => (
        <li key={m.period} className="needed__m inner">
          <p className="needed__head">
            <b>{m.label}</b>
            {m.missing.length ? <Tag tone="warn">{m.missing.length} to send</Tag> : <Tag tone="ok" icon="check">All in</Tag>}
          </p>
          {m.missing.length > 0 ? (
            <ul className="needed__list">
              {m.missing.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          ) : (
            <p className="needed__ok">{m.received ? `${m.received} ${m.received === 1 ? "document" : "documents"} received` : "Nothing needed"}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

function Needed({ card }: CardProps<NeededCard>) {
  return (
    <Card k="Still needed from you">
      <NeededList months={card.months} />
      <Actions actions={[...(card.portal ? [{ kind: "link" as const, label: "Upload documents", href: card.portal }] : []), ...card.actions]} />
    </Card>
  );
}

export const CA_CARDS: CardRenderers = {
  compliance: Compliance,
  gstin: Gstin,
  notice: Notice,
  bill: Bill,
  services: Services,
  needed: Needed,
};
