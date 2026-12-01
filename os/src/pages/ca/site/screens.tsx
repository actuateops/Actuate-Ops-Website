// CA OS's own screens: Notices (the explainer, as in
// os/mocks/app/ca-notice.html), Due dates (the filing calendar for the
// visitor's business, asking for what's missing), Send documents and
// Services. Answers come from POST /api/public/site/ask.

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CaProfile, ComplianceCard, NoticeCard } from "../../../../shared/products/ca/site.ts";
import type { AskResponse } from "../../../../shared/site.ts";
import { askSite, problem } from "../../../site/api.ts";
import { useAct } from "../../../site/cards/view.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Btn, Note, Widget } from "../../../site/kit.tsx";
import type { Screen, ScreenProps } from "../../../site/registry.ts";
import { YourPageWidget } from "../../../site/widgets.tsx";
import { AUDIT_OPTIONS, datesFor, DueList, ENTITY_OPTIONS, FeeText, GST_OPTIONS, noticeMore, noticeTitle, profileDetails, ProfileSelect, TDS_OPTIONS, TURNOVER_OPTIONS, useProfile, type Profile } from "./parts.tsx";
import { BecomeClientWidget, BillsWidget, caOf, GstinWidget, NoticeDrop, PasteNotice, readNoticeFile, rememberNotice, ServicesWidget, takePending, TeamWidget, waTo, type PendingNotice } from "./widgets.tsx";

// ---------- Notices ----------

/** The notice's words with its four facts marked 1 to 4, as "What it says" numbers them. */
function marked(text: string, marks: [number, string[]][]): ReactNode[] {
  const low = text.toLowerCase();
  const found: { n: number; at: number; len: number }[] = [];
  for (const [n, needles] of marks)
    for (const s of needles) {
      const at = s ? low.indexOf(s.toLowerCase()) : -1;
      if (at >= 0) {
        found.push({ n, at, len: s.length });
        break;
      }
    }
  found.sort((a, b) => a.at - b.at);
  const out: ReactNode[] = [];
  let i = 0;
  for (const f of found) {
    if (f.at < i) continue;
    out.push(text.slice(i, f.at));
    out.push(
      <span key={f.n} className="hl">
        <span className="hl__n" aria-label={`Note ${f.n}`}>
          {f.n}
        </span>
        {text.slice(f.at, f.at + f.len)}
      </span>,
    );
    i = f.at + f.len;
  }
  out.push(text.slice(i));
  return out;
}

interface Explained {
  name: string;
  text: string;
  card: NoticeCard | null;
  reply: string;
}

/** A made-up ASMT-10 (the approved mock's), dated around today, to show how the explainer works. */
function exampleNotice(today: string): string {
  const at = (days: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    const s = d.toISOString().slice(0, 10);
    return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
  };
  const y = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 4 ? 1 : 0);
  const fy = `${y - 1}-${String(y).slice(2)}`;
  return [
    "FORM GST ASMT-10",
    "[See rule 99(1)]",
    "",
    `Reference No.: ZD2411260014723\nDate: ${at(-11)}`,
    "To: Patel Agro Industries Pvt Ltd\nGSTIN: 24AAHCP4821K1ZC",
    `Tax period: April ${y - 1} to March ${y} (FY ${fy})`,
    "Notice for intimating discrepancies in the return after scrutiny",
    `During scrutiny of the returns for FY ${fy}, the following discrepancy was noticed:`,
    "1. Excess input tax credit claimed in GSTR-3B compared with the credit available in GSTR-2B: Rs. 1,84,320",
    `You are directed to explain the reasons for this discrepancy by ${at(7)}. If no explanation is received by then, it will be presumed that you have nothing to say and proceedings may be started under section 73 without further notice.`,
    "Proper Officer\nState Tax, Ahmedabad",
  ].join("\n");
}

const datesIn = (iso: string) => {
  const [y, m, d] = iso.split("-");
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  return [`${d}/${m}/${y}`, `${d}-${m}-${y}`, `${d}.${m}.${y}`, `${Number(d)} ${months[Number(m) - 1]} ${y}`, `${Number(d)} ${months[Number(m) - 1]!.slice(0, 3)}`];
};

function NoticesBody(x: ScreenProps) {
  const act = useAct();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [file, setFile] = useState<{ name: string; type: string } | null>(null);
  const [done, setDone] = useState<Explained | null>(null);
  const started = useRef(false);

  const explain = async (text: string, name = "The notice you pasted") => {
    setBusy(true);
    setErr(null);
    setFile(null);
    try {
      const r: AskResponse = await askSite(`Explain this notice:\n${text}`.slice(0, 3900), undefined);
      const c = r.cards.find((k): k is NoticeCard => k.type === "notice") ?? null;
      if (c && name !== "An example notice") rememberNotice(c);
      setDone({ name, text, card: c, reply: r.reply });
    } catch (e) {
      setErr(problem(e));
    } finally {
      setBusy(false);
    }
  };
  const take = (p: PendingNotice, name?: string) => {
    if ("text" in p) void explain(p.text, name);
    else {
      setDone(null);
      setFile(p.file);
    }
  };
  const example = () => void explain(exampleNotice(x.site.today), "An example notice");
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const p = takePending();
    if (p) take(p);
    else if (location.hash === "#example") example();
  });

  const card = done?.card ?? null;
  const fee = caOf(x).services.find((s) => /notice/i.test(s.name));
  const partner = caOf(x).team.find((t) => /partner/i.test(t.role))?.name;
  const handle = card?.actions.find((a) => a.kind === "lead") ?? { kind: "lead" as const, label: "Ask us to handle a notice", lead: "notice" as const, message: "I've got a tax notice and would like you to handle the reply.", details: {} };
  const wa = waTo(x, "Hello, I've got a tax notice. I'll send you a photo of it.");
  const replyBy = card?.reply_by ? card.reply_by_label.replace(/^\w+ /, "").replace(/ \d{4}$/, "") : "";

  const items = card
    ? [
        { k: "What it is", v: noticeTitle(card), p: noticeMore(card) || "Read the notice's own words for what it asks.", marks: [card.form.replace(/^(gst|income tax)\s+/i, ""), card.form] },
        ...(card.period ? [{ k: "For", v: card.period, p: "The period the notice is about.", marks: [card.period, card.period.replace(/^FY\s*/i, "")] }] : []),
        ...(card.demand ? [{ k: "The amount it mentions", v: card.demand.label, p: "What it means for you depends on your books, so a CA checks it.", marks: [card.demand.label.replace("₹", ""), String(card.demand.amount / 100)] }] : []),
        { k: "Reply by", v: card.reply_by_label || "The date on the notice", p: card.days_label ? (card.days_left !== null && card.days_left < 0 ? `${card.days_label}: it needs attention now.` : `${card.days_label} from today.`.replace("In ", "").replace(/^Today from today\.$/, "Today.").replace(/^Tomorrow from today\.$/, "Tomorrow.")) : "We read the date from the notice when we see it.", marks: card.reply_by ? datesIn(card.reply_by) : [] },
      ]
    : [];

  const head = (
    <div className="w__head">
      <span className="w__icon" aria-hidden="true">
        <Icon name="doc" />
      </span>
      <h2 className="w__title" id="paper-title">
        {done ? done.name : file ? file.name : "Your notice"}
      </h2>
      {done && (
        <p className="w__meta mono">
          <span className="ai-tag">
            <Icon name="spark" />
            Read by the assistant
          </span>
        </p>
      )}
    </div>
  );

  return (
    <div className="grid grid--notice">
      <section className="w w--plain s-7 r-2 notice-card" id="the-notice" aria-labelledby="paper-title">
        {head}
        <div className="w__body">
          {done ? (
            <div className="paper paper--text" lang="en-IN" tabIndex={0} role="region" aria-label="The notice's text, with its four facts marked">
              {marked(done.text, items.map((it, i) => [i + 1, it.marks]))}
            </div>
          ) : (
            <div className="notice-in">
              <NoticeDrop big onFile={async (f) => take(await readNoticeFile(f), f.name)} />
              {file && (
                <div className="found inner" role="status">
                  <p className="found__title">We can't read a photo or PDF of a notice here</p>
                  <p className="found__line">Paste its text below and we'll explain it, or send the {file.type === "application/pdf" ? "PDF" : "photo"} to us on WhatsApp and a CA will read it.</p>
                  {wa && (
                    <div className="msg__acts">
                      <Btn size="sm" href={wa} icon="wa">
                        Send it on WhatsApp
                      </Btn>
                    </div>
                  )}
                </div>
              )}
              <PasteNotice rows={9} onText={(t) => void explain(t)} />
              <button type="button" className="link-btn" onClick={example} disabled={busy}>
                <Icon name="spark" />
                Try it with an example notice
              </button>
              {busy && (
                <p className="w__fine" role="status">
                  Reading the notice…
                </p>
              )}
              {err && (
                <p className="form__err" role="alert">
                  {err}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      <Widget
        id="what-it-says"
        hue="a"
        span={5}
        icon="spark"
        title="What it says"
        meta="In plain words"
        foot={
          done ? (
            <Btn size="sm" icon="upload" onClick={() => setDone(null)}>
              Explain another notice
            </Btn>
          ) : undefined
        }
      >
        {card ? (
          <ol className="explain">
            {items.map((it, i) => (
              <li key={it.k} className="explain__item">
                <span className="explain__n" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <p className="explain__k">{it.k}</p>
                  <p className="explain__v">{it.v}</p>
                  {it.p && <p className="explain__p">{it.p}</p>}
                </div>
              </li>
            ))}
          </ol>
        ) : done ? (
          <p className="explain__p">{done.reply}</p>
        ) : (
          <ol className="explain explain--empty">
            {["What it is", "The period it's for", "What they found", "The date to reply by"].map((k, i) => (
              <li key={k} className="explain__item">
                <span className="explain__n" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <p className="explain__v">{k}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
        <Note>We explain notices and dates. We don't give tax advice: a partner reads every notice we handle.</Note>
      </Widget>

      <Widget
        id="next-steps"
        hue="b"
        span={5}
        icon="person"
        title="We can reply for you"
        foot={
          <>
            <Btn variant="primary" size="sm" icon="person" onClick={() => act(handle)}>
              {partner ? `Hand it to ${partner}` : "Ask us to reply"}
            </Btn>
            {x.site.contact.call && (
              <Btn size="sm" icon="phone" href={x.site.contact.call}>
                Call
              </Btn>
            )}
          </>
        }
      >
        <ol className="nexts">
          <li>{partner ? `${partner} reads it with your books` : "A partner reads it with your books"}</li>
          <li>We draft the reply</li>
          <li>You read it and say yes</li>
          <li>{replyBy ? `We file it before ${replyBy}` : "We file it before the reply date"}</li>
        </ol>
        {fee &&
          (fee.from_fee !== null ? (
            <p className="fee-line">
              {fee.name} <FeeText s={fee} />, the firm's own fee.
            </p>
          ) : (
            <p className="fee-line">{fee.name}: the firm quotes after a short call.</p>
          ))}
      </Widget>
    </div>
  );
}

export const noticesScreen: Screen = {
  path: "notices",
  nav: "notices",
  title: () => "Explain a notice",
  description: (x) => `Paste a tax notice and the assistant explains it in plain words. A CA at ${x.site.brand.name} replies for you.`,
  head: () => ({
    title: "Explain a notice",
    lede: "Paste a tax notice's text and we explain it in plain words. A CA at the firm replies for you.",
  }),
  body: NoticesBody,
  assistant: () => ({ placeholder: "Ask about this notice", starters: [{ ask: "I got an ASMT-10 notice", icon: "notice", hue: "a" }, { ask: "Can you reply to my notice?", icon: "person", hue: "b" }, { ask: "What are your fees?", icon: "tag", hue: "c" }] }),
};

// ---------- Due dates ----------

const ORDER = ["entity", "gst", "turnover", "audit", "tds"];

function CalendarBody(x: ScreenProps) {
  const [p, setP] = useProfile();
  const act = useAct();
  const [r, setR] = useState<AskResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify(p);
  useEffect(() => {
    let live = true;
    setBusy(true);
    setErr(null);
    askSite("What do I need to file?", { topic: "compliance", profile: p })
      .then((a) => live && setR(a))
      .catch((e: unknown) => live && setErr(problem(e)))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const card = r?.cards.find((c): c is ComplianceCard => c.type === "compliance") ?? null;
  const asked = !card && r?.context.asked ? r.context.asked : null;
  const set = (patch: Partial<CaProfile>) => setP({ ...p, ...patch });
  const audit = asked === "audit" || p.audit != null;
  const sel = (k: string, node: ReactNode) => (
    <div className={asked === k ? "cal-q is-asked" : "cal-q"} key={k}>
      {node}
    </div>
  );
  const fields: Record<string, ReactNode> = {
    entity: sel("entity", <ProfileSelect label="Type of business" value={p.entity ?? ""} options={ENTITY_OPTIONS} onChange={(v) => set({ entity: v })} placeholder="Type of business" missing={asked === "entity"} />),
    gst: sel("gst", <ProfileSelect label="GST" value={p.gst && p.gst !== "yes" ? p.gst : ""} options={GST_OPTIONS} onChange={(v) => set({ gst: v as Profile["gst"] })} placeholder="GST filing" missing={asked === "gst"} />),
    turnover: sel("turnover", <ProfileSelect label="Turnover in a year" value={p.turnover === undefined || p.turnover === null ? "" : String(TURNOVER_OPTIONS.find(([v]) => Number(v) === p.turnover)?.[0] ?? "")} options={TURNOVER_OPTIONS} onChange={(v) => set({ turnover: Number(v) })} placeholder="Turnover in a year" missing={asked === "turnover"} />),
    audit: audit ? sel("audit", <ProfileSelect label="Tax audit" value={p.audit ?? ""} options={AUDIT_OPTIONS} onChange={(v) => set({ audit: v as Profile["audit"] })} placeholder="Tax audit" missing={asked === "audit"} />) : null,
    tds: sel("tds", <ProfileSelect label="TDS" value={p.tds === undefined || p.tds === null ? "" : p.tds ? "yes" : "no"} options={TDS_OPTIONS} onChange={(v) => set({ tds: v === "yes" })} placeholder="TDS" missing={asked === "tds"} />),
  };
  return (
    <div className="grid grid--flow grid--dates">
      <Widget id="your-business" hue="a" span={5} icon="briefcase" title="Your business" desc="Change any of these and the dates follow.">
        <div className="profile profile--form" role="group" aria-label="Your business">
          {ORDER.map((k) => fields[k])}
        </div>
        {asked && r && (
          <p className="cal-ask" role="status">
            <Icon name="spark" />
            <span>{r.reply}</span>
          </p>
        )}
        <Note>These are the standard dates. The government sometimes extends them, and we tell our clients when it does.</Note>
      </Widget>
      <Widget
        id="calendar"
        hue="plain"
        span={7}
        icon="cal"
        title={card ? card.title : "Your filing calendar"}
        meta={busy ? "Working it out" : "From the rules"}
        foot={
          card ? (
            <>
              {card.actions.map((a) => (
                <Btn key={a.label} size="sm" variant={a.kind === "lead" && a.lead === "remind" ? "primary" : "secondary"} icon={a.kind === "lead" && a.lead === "remind" ? "wa" : "person"} onClick={() => act(a.kind === "lead" && a.lead === "remind" ? { ...a, label: "Remind me on WhatsApp", details: profileDetails(p) } : a)}>
                  {a.kind === "lead" && a.lead === "remind" ? "Remind me on WhatsApp" : a.label}
                </Btn>
              ))}
            </>
          ) : undefined
        }
      >
        <div aria-live="polite">
          {err ? (
            <p className="form__err">{err}</p>
          ) : card ? (
            <>
              {card.items.length ? <DueList items={card.items} /> : <p className="w__fine">Nothing falls due in the next three months for this.</p>}
              {card.notes.slice(1).map((n) => (
                <Note key={n}>{n}</Note>
              ))}
            </>
          ) : asked ? (
            <>
              <p className="w__fine">Answer the question {x.phone ? "above" : "on the left"} for your full list. Until then, the standard dates that apply so far:</p>
              <DueList items={datesFor(caOf(x).dates, p)} />
            </>
          ) : (
            <p className="w__fine">Working out your dates…</p>
          )}
        </div>
      </Widget>
      <Widget id="everyone" hue="b" span={12} icon="list" title="Everyone's standard dates" desc="This month and next, and who each one is for.">
        <DueList items={caOf(x).dates} who />
      </Widget>
    </div>
  );
}

export const dueDatesScreen: Screen = {
  path: "due-dates",
  nav: "dates",
  grid: "flow",
  title: () => "Due dates",
  head: () => ({ title: "Your due dates", lede: "The filing dates for a business like yours, for the next three months. Tell us a little about it." }),
  body: CalendarBody,
  assistant: () => ({ placeholder: "Ask about a due date", starters: [{ ask: "When is GSTR-3B due?", icon: "cal", hue: "a" }, { ask: "When is advance tax due?", icon: "wallet", hue: "b" }, { ask: "Remind me of my dates", icon: "bell", hue: "c" }] }),
};

// ---------- Send documents, services ----------

export const sendScreen: Screen = {
  path: "send",
  nav: "send",
  grid: "flow",
  title: () => "Send documents",
  head: () => ({ title: "Send documents", lede: "Snap a bill to have it read, check a supplier's GSTIN, or send your month's papers from your own page." }),
  widgets: [BillsWidget({ span: 4, rows: 2 }), GstinWidget({ span: 4, rows: 2 }), YourPageWidget({ span: 4, rows: 2, desc: "Clients send bills, registers and bank statements from their own page, and see what's still needed." })],
};

export const servicesScreen: Screen = {
  path: "services",
  nav: "services",
  grid: "flow",
  title: () => "Services and fees",
  head: (x) => ({ title: "Services and fees", lede: `What ${x.site.brand.name} does, and the fees it starts from. The final fee comes after a short call.` }),
  widgets: [ServicesWidget({ span: 8, rows: 2, count: 16, about: true, id: "all-services" }), BecomeClientWidget({ span: 4 }), TeamWidget({ span: 4, id: "services-team" })],
};

