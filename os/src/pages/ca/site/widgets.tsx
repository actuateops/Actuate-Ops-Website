// CA OS's website widgets, as in the approved mock (os/mocks/app/ca-home.html):
// the visitor's due dates, explaining a notice, checking a GSTIN, sending a
// bill, services and fees, and the team. Every tax fact comes from the API
// (the site's live block, POST /api/public/site/ask and /site/bill); the
// widgets explain and route to a partner, never advise.

import { useState, type DragEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { BillCard, GstinCard, NoticeCard, SiteCa } from "../../../../shared/products/ca/site.ts";
import type { SiteAction, SiteAnswer } from "../../../../shared/site.ts";
import { waLink } from "../../../../shared/format.ts";
import { post, upload } from "../../../lib/api.ts";
import { askSite, problem } from "../../../site/api.ts";
import { useAct } from "../../../site/cards/view.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Avatar, Btn, MetaLink, Note, Tag, Widget, type WidgetProps } from "../../../site/kit.tsx";
import type { ScreenProps, SiteData } from "../../../site/registry.ts";
import { datesFor, DueList, ENTITY_OPTIONS, FeeText, GST_OPTIONS, GstinResult, noticeTitle, profileDetails, ProfileSelect, Receipt, TDS_OPTIONS, useProfile } from "./parts.tsx";

type Box = { id?: string; span?: WidgetProps["span"]; rows?: WidgetProps["rows"]; hue?: WidgetProps["hue"] };

export const caOf = (x: SiteData): SiteCa => x.site.ca ?? { services: [], team: [], dates: [] };

/** "Hello, I'd like …" on the firm's WhatsApp, or null without a number. */
export const waTo = (x: SiteData, text: string) => (x.site.contact.phone ? waLink(x.site.contact.phone, text) : null);

const lead = (label: string, kind: "become_client" | "notice" | "remind", message: string, details: Record<string, string | number | boolean | null> = {}): SiteAction => ({ kind: "lead", label, lead: kind, message, details });

// ---------- Your due dates ----------

/** The profile as chips the visitor changes in a tap (selects), and Edit for the whole form. */
export function ProfileChips({ x, edit = true }: { x: SiteData; edit?: boolean }) {
  const [p, setP] = useProfile();
  return (
    <div className="profile" role="group" aria-label="Your business, tap to change">
      <ProfileSelect label="Type of business" value={p.entity ?? ""} options={ENTITY_OPTIONS} onChange={(v) => setP({ ...p, entity: v })} />
      <ProfileSelect label="GST" value={p.gst ?? ""} options={GST_OPTIONS} onChange={(v) => setP({ ...p, gst: v as "monthly" | "qrmp" | "none" })} />
      <ProfileSelect label="TDS" value={p.tds === undefined || p.tds === null ? "" : p.tds ? "yes" : "no"} options={TDS_OPTIONS} onChange={(v) => setP({ ...p, tds: v === "yes" })} />
      {edit && (
        <Link className="profile__edit" to={x.href("due-dates")} aria-label="Edit your business and see every date">
          Edit
        </Link>
      )}
    </div>
  );
}

export function DueDatesWidget(o: Box & { count?: number } = {}) {
  return function DueDates(x: ScreenProps) {
    const [p] = useProfile();
    const act = useAct();
    const items = datesFor(caOf(x).dates, p).slice(0, o.count ?? 4);
    return (
      <Widget
        id={o.id ?? "due-dates"}
        hue={o.hue ?? "a"}
        span={o.span ?? 5}
        rows={o.rows ?? 2}
        icon="cal"
        title="Your due dates"
        meta="From the rules"
        foot={
          <Btn variant="primary" size="sm" icon="wa" onClick={() => act(lead("Remind me on WhatsApp", "remind", "Please remind me of my due dates.", profileDetails(p)))}>
            Remind me on WhatsApp
          </Btn>
        }
      >
        <ProfileChips x={x} />
        {items.length ? <DueList items={items} /> : <p className="w__fine dues__none">Nothing falls due in the next few weeks for this. The full calendar has the rest of the year.</p>}
      </Widget>
    );
  };
}

// ---------- Explain a notice ----------

/** A notice on its way from the home screen to the Notices screen. */
export type PendingNotice = { text: string } | { file: { name: string; type: string } };
let pending: PendingNotice | null = null;
/** The notice explained last on this visit, for the home screen's card. */
let lastNotice: NoticeCard | null = null;
export const rememberNotice = (c: NoticeCard | null) => {
  lastNotice = c;
};
export const takePending = () => {
  const p = pending;
  pending = null;
  return p;
};

/** A dropped or chosen file: a text file's words are read here; a photo or PDF can't be. */
export async function readNoticeFile(f: File): Promise<PendingNotice> {
  if (f.type.startsWith("text/") || /\.txt$/i.test(f.name)) return { text: (await f.text()).slice(0, 20_000) };
  return { file: { name: f.name, type: f.type } };
}

/** The drop zone: a photo, PDF or text file, dropped or chosen. */
export function NoticeDrop({ onFile, big }: { onFile: (f: File) => void; big?: boolean }) {
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const f = e.dataTransfer.files[0];
    if (f) onFile(f);
  };
  return (
    <label
      className={["drop", big && "drop--big", over && "is-over"].filter(Boolean).join(" ")}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <input
        type="file"
        className="sr-only"
        accept="image/*,application/pdf,text/plain"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onFile(f);
        }}
      />
      <Icon name="upload" />
      <span>
        <b>Drop the notice here</b>
        or choose a photo or PDF
      </span>
    </label>
  );
}

/** A box for a notice's text and Explain. */
export function PasteNotice({ onText, rows = 4, label = "The notice's text" }: { onText: (t: string) => void; rows?: number; label?: string }) {
  const [t, setT] = useState("");
  return (
    <form
      className="paste"
      onSubmit={(e) => {
        e.preventDefault();
        if (t.trim().length > 0) onText(t.trim());
      }}
    >
      <label className="sr-only" htmlFor="notice-text">
        {label}
      </label>
      <textarea id="notice-text" className="input paste__text" rows={rows} maxLength={20_000} placeholder="Paste the notice's text" value={t} onChange={(e) => setT(e.target.value)} />
      <Btn variant="primary" size="sm" type="submit" icon="spark" disabled={!t.trim()}>
        Explain it
      </Btn>
    </form>
  );
}

export function NoticeWidget(o: Box = {}) {
  return function Notice(x: ScreenProps) {
    const nav = useNavigate();
    const act = useAct();
    const [paste, setPaste] = useState(false);
    const go = (p: PendingNotice) => {
      pending = p;
      nav(x.href("notices"));
    };
    const last = lastNotice;
    const handle = last?.actions.find((a) => a.kind === "lead") ?? lead("We can reply for you", "notice", "I've got a tax notice and would like you to reply for me.");
    return (
      <Widget
        id={o.id ?? "notice"}
        hue={o.hue ?? "c"}
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="notice"
        title="Explain a notice"
        desc="In plain words, from the notice itself."
        foot={
          <Btn size="sm" iconEnd="arrow" onClick={() => act({ ...handle, label: "We can reply for you" })}>
            We can reply for you
          </Btn>
        }
      >
        <NoticeDrop onFile={async (f) => go(await readNoticeFile(f))} />
        {paste ? (
          <PasteNotice rows={3} onText={(text) => go({ text })} />
        ) : (
          <>
            <button type="button" className="link-btn paste__open" onClick={() => setPaste(true)}>
              <Icon name="doc" />
              Or paste its text
            </button>
            {last ? (
              <Link className="found inner found--link" to={x.href("notices")}>
                <span className="found__k mono">
                  <span className="ai-tag">
                    <Icon name="spark" />
                    Your notice
                  </span>
                  {last.reply_by_label && <Tag tone={(last.days_left ?? 99) <= 7 ? "warn" : undefined}>Reply by {last.reply_by_label.replace(/^\w+ /, "").replace(/ \d{4}$/, "")}</Tag>}
                </span>
                <span className="found__title">{noticeTitle(last)}</span>
                {last.demand && (
                  <span className="found__line">
                    It mentions <b>{last.demand.label}</b>.
                  </span>
                )}
              </Link>
            ) : (
              <div className="found inner">
                <p className="found__k mono">
                  <span className="ai-tag">
                    <Icon name="spark" />
                    For example
                  </span>
                </p>
                <p className="found__title">GST ASMT-10</p>
                <p className="found__line">A scrutiny notice: the GST office wants a difference in your returns explained. It isn't a bill.</p>
              </div>
            )}
          </>
        )}
      </Widget>
    );
  };
}

// ---------- Check a GSTIN ----------

export function GstinWidget(o: Box = {}) {
  return function Gstin(x: ScreenProps) {
    const [g, setG] = useState("");
    const [busy, setBusy] = useState(false);
    const [card, setCard] = useState<GstinCard | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const check = async () => {
      const v = g.replace(/\s+/g, "").toUpperCase();
      if (!v) return setErr("Type or paste the 15-character GSTIN.");
      setBusy(true);
      setErr(null);
      try {
        const r = await askSite(`Check GSTIN ${v}`, undefined);
        const c = r.cards.find((k): k is GstinCard => k.type === "gstin") ?? null;
        setCard(c);
        if (!c) setErr(r.reply);
      } catch (e) {
        setErr(problem(e));
      } finally {
        setBusy(false);
      }
    };
    return (
      <Widget
        id={o.id ?? "gstin"}
        hue={o.hue ?? "b"}
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="search"
        title="Check a GSTIN"
        desc="Paste a supplier's number to check it."
        foot={
          <Btn variant="quiet" size="sm" icon="ext" href="https://services.gst.gov.in/services/searchtp">
            Look it up on the GST portal
          </Btn>
        }
      >
        <form
          className="gst-check"
          onSubmit={(e) => {
            e.preventDefault();
            void check();
          }}
        >
          <label className="sr-only" htmlFor="gstin-q">
            GSTIN
          </label>
          <input className="input input--mono" id="gstin-q" value={g} onChange={(e) => setG(e.target.value.toUpperCase())} maxLength={20} autoComplete="off" spellCheck={false} placeholder="15-character GSTIN" aria-describedby={err ? "gstin-err" : undefined} />
          <Btn variant="primary" size="sm" type="submit" busy={busy}>
            Check
          </Btn>
        </form>
        <div aria-live="polite">
          {err ? (
            <p className="form__err" id="gstin-err">
              {err}
            </p>
          ) : card ? (
            <GstinResult card={card} />
          ) : (
            <div className="gst-result inner gst-result--hint">
              <p className="gst-result__head">What the check shows</p>
              <p className="w__fine">Whether the format and check digit are right, the state it's registered in, and the PAN inside it. The GST portal shows whether it's active.</p>
            </div>
          )}
        </div>
      </Widget>
    );
  };
}

// ---------- Send bills ----------

export function BillsWidget(o: Box = {}) {
  return function Bills(x: ScreenProps) {
    const act = useAct();
    const [busy, setBusy] = useState(false);
    const [answer, setAnswer] = useState<SiteAnswer | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [paste, setPaste] = useState(false);
    const run = async (call: () => Promise<SiteAnswer>) => {
      setBusy(true);
      setErr(null);
      try {
        setAnswer(await call());
        setPaste(false);
      } catch (e) {
        setErr(problem(e));
      } finally {
        setBusy(false);
      }
    };
    const send = (f: File) => {
      const form = new FormData();
      form.set("file", f);
      void run(() => upload<SiteAnswer>("/public/site/bill", form));
    };
    const card = answer?.cards.find((c): c is BillCard => c.type === "bill") ?? null;
    const wa = waTo(x, "Hello, I'd like to send you a bill to check.");
    return (
      <Widget
        id={o.id ?? "send-bills"}
        hue={o.hue ?? "d"}
        span={o.span ?? 4}
        rows={o.rows ?? 2}
        icon="camera"
        title="Send bills"
        desc="The assistant reads it for you."
        foot={
          <>
            <label className={busy ? "btn btn--primary btn--sm is-busy" : "btn btn--primary btn--sm"} aria-busy={busy || undefined}>
              <Icon name="camera" />
              {card ? "Snap another" : "Snap a bill"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) send(f);
                }}
              />
            </label>
            {!paste && (
              <Btn size="sm" variant="quiet" onClick={() => setPaste(true)}>
                Paste its text
              </Btn>
            )}
          </>
        }
      >
        <div aria-live="polite" className="bill-out">
          {err && <p className="form__err">{err}</p>}
          {paste ? (
            <form
              className="paste"
              onSubmit={(e) => {
                e.preventDefault();
                const t = new FormData(e.currentTarget).get("bill");
                if (typeof t === "string" && t.trim()) void run(() => post<SiteAnswer>("/public/site/bill", { text: t.trim() }));
              }}
            >
              <label className="sr-only" htmlFor="bill-text">
                The bill's text
              </label>
              <textarea id="bill-text" name="bill" className="input paste__text" rows={4} maxLength={20_000} placeholder="Paste the bill's text" />
              <Btn variant="primary" size="sm" type="submit" busy={busy}>
                Read it
              </Btn>
            </form>
          ) : card && card.read ? (
            <>
              <Receipt card={card} />
              <p className="sent">
                <Icon name="check" />
                <span>
                  <b>{card.adds_up === false ? "The tax doesn't add up to the total" : card.adds_up ? "The tax adds up to the total" : "Read just now"}</b>
                  <br />
                  We don't keep it. Clients send every bill to the firm.
                </span>
              </p>
            </>
          ) : answer ? (
            <div className="found inner">
              <p className="found__title">We couldn't read this photo</p>
              <p className="found__line">{answer.reply}</p>
              <div className="msg__acts">
                {wa && (
                  <Btn size="sm" href={wa} icon="wa">
                    Send it on WhatsApp
                  </Btn>
                )}
                {card?.actions[0] && (
                  <Btn size="sm" variant="quiet" onClick={() => act(card.actions[0]!)}>
                    {card.actions[0].label}
                  </Btn>
                )}
              </div>
            </div>
          ) : (
            <div className="receipt receipt--blank" aria-label="What the assistant reads from a bill">
              <p className="receipt__from">The supplier and GSTIN</p>
              <p className="receipt__row">
                <span>Taxable value</span>
                <i aria-hidden="true" />
              </p>
              <p className="receipt__row">
                <span>CGST, SGST or IGST</span>
                <i aria-hidden="true" />
              </p>
              <p className="receipt__row is-total">
                <span>Total, and whether it adds up</span>
                <i aria-hidden="true" />
              </p>
            </div>
          )}
        </div>
      </Widget>
    );
  };
}

// ---------- Services, the team ----------

export const quoteAction = lead("Ask for a quote", "become_client", "I'd like a quote.");

export function ServicesWidget(o: Box & { count?: number; about?: boolean } = {}) {
  return function Services(x: ScreenProps) {
    const act = useAct();
    const items = caOf(x).services.slice(0, o.count ?? 6);
    if (!items.length) return null;
    return (
      <Widget id={o.id ?? "services"} hue={o.hue ?? "plain"} span={o.span ?? 8} rows={o.rows} icon="briefcase" title="Services and fees" meta={<MetaLink onClick={() => act(quoteAction)}>Ask for a quote</MetaLink>}>
        <ul className={o.about ? "services services--about" : "services services--3"}>
          {items.map((s) => (
            <li key={s.name}>
              <span className="s-name">{s.name}</span>
              {o.about && <span className="s-about">{s.about}</span>}
              <span className="s-fee">
                <FeeText s={s} />
              </span>
            </li>
          ))}
        </ul>
        <p className="services__note mono">The firm's own fees. The final fee comes after a short call.</p>
      </Widget>
    );
  };
}

export function TeamWidget(o: Box = {}) {
  return function Team(x: ScreenProps) {
    const team = caOf(x).team;
    if (!team.length) return null;
    return (
      <Widget id={o.id ?? "team"} look="vivid" span={o.span ?? 4} rows={o.rows} icon="users" title="Your team">
        <ul className="team">
          {team.slice(0, 4).map((t, i) => (
            <li key={t.name}>
              <Avatar name={t.name} size="sm" tone={(["b", "c", "d", "e"] as const)[i % 4]} />
              <div className="person__text">
                <p className="person__name">{t.name}</p>
                {t.role && <p className="person__role">{t.role}</p>}
              </div>
            </li>
          ))}
        </ul>
      </Widget>
    );
  };
}

/** A way in for a new client: the call-back form, in the conversation. */
export function BecomeClientWidget(o: Box = {}) {
  return function BecomeClient(_x: ScreenProps) {
    const act = useAct();
    return (
      <Widget
        id={o.id ?? "become-client"}
        hue={o.hue ?? "a"}
        span={o.span ?? 4}
        rows={o.rows}
        icon="person"
        title="Become a client"
        desc="Tell us a little about your business. A partner calls you back to understand the work and quote a fee."
        foot={
          <Btn variant="primary" size="sm" icon="phone" onClick={() => act(lead("Become a client", "become_client", "I'd like to become a client."))}>
            Call me back
          </Btn>
        }
      >
        <Note>We confirm the fee in writing before starting.</Note>
      </Widget>
    );
  };
}
