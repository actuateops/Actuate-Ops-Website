// OB/GYN OS's website (registered in src/site/products.ts). For now the
// basic site every product starts with: the shared screens and widgets, the
// clinic core's free times, booking and visits, the clinic's hours with the
// labour room's beside them, and her page opened with her date of birth
// (POST /api/public/me/<token>/obgyn/open; nothing shows before it). Still to
// build here, from the approved mocks (os/mocks/app/obgyn-*.html): the due
// date and the clinic's schedule week by week, scans and tests, doctors,
// packages, and her pregnancy, reports and vaccines on her page. Rules:
// nothing ever records, infers or tells the baby's sex; danger signs get
// "call now"; medical words come only from the API.

import { useEffect, useRef, useState } from "react";
import type { MeObgyn } from "../../../../shared/products/obgyn/site.ts";
import type { MePage, SiteAnswer } from "../../../../shared/site.ts";
import { post } from "../../../lib/api.ts";
import { ApiError, problem } from "../../../site/api.ts";
import { clinicHours, clinicSite, MePrescriptionsWidget, MeVisitsWidget, NextFreeWidget } from "../../../site/clinic/index.tsx";
import { Fine } from "../../../site/cards/forms.tsx";
import { Icon } from "../../../site/icons.tsx";
import { Btn, Field, Widget } from "../../../site/kit.tsx";
import { MeBillsWidget, MeContactWidget, MeGrid, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData, Screen, SiteData, SiteProduct } from "../../../site/registry.ts";
import { GENERIC_SCREENS, HINDI_STARTER, homeScreen } from "../../../site/screens.tsx";
import { AboutWidget, AskWidget, FaqWidget, greeting, HighlightsWidget, shortName, TodayWidget, YourPageWidget } from "../../../site/widgets.tsx";
import "./site.css";

/** The doctor's focus under their name on the board: "Pregnancy care, deliveries". */
const focusOf = (x: SiteData, providerId: string) => x.site.obgyn?.doctors.find((d) => d.id === providerId)?.focus ?? "";

const home: Screen = {
  ...homeScreen,
  widgets: [
    AskWidget({
      title: "How can we help?",
      note: (x) =>
        x.site.obgyn?.labour_room ? (
          <>
            <Icon name="alert" />
            <span>
              <b>{x.site.obgyn.labour_room.text}</b> {x.site.contact.call && <a href={x.site.contact.call}>Call {x.site.contact.phone_label}</a>}
            </span>
          </>
        ) : null,
    }),
    NextFreeWidget({
      slots: (x) => x.site.obgyn?.board ?? [],
      live: "By doctor, live from the diary",
      who: (s, x) => (
        <>
          <b>{s.dentist}</b>
          <span>{focusOf(x, s.provider_id)}</span>
        </>
      ),
      more: { label: "More times", ask: "Book a visit" },
      count: 3,
    }),
    TodayWidget({ span: 4 }),
    FaqWidget(),
    AboutWidget(),
    HighlightsWidget(),
    YourPageWidget({ desc: "Your visits, bills and records, in one private link. It opens only with your date of birth." }),
  ],
};

// ---------- Her page: her date of birth first ----------

type Opened = { ok: true; key: string; key_expires: string; page: MePage };

const meWidgets = [MeVisitsWidget(), MeBillsWidget(), MePrescriptionsWidget(), MeLinkInfoWidget()];
const Contact = MeContactWidget({ span: 5 });

/** The check before anything shows: her date of birth (or a call, when it isn't on her records). */
function OpenPage(me: MeData) {
  const page = me.page as MeObgyn & MePage;
  const [dob, setDob] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const check = page.check;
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
          onSubmit={async (e) => {
            e.preventDefault();
            setSending(true);
            setError(null);
            try {
              const r = await post<Opened>(`/public/me/${encodeURIComponent(me.token)}/obgyn/open`, { dob });
              me.setState({ ...me.state, key: r.key });
              me.setPage(r.page);
            } catch (err) {
              setError(problem(err));
            } finally {
              setSending(false);
            }
          }}
        >
          <Field label={check?.label ?? "Your date of birth"} hint={check?.hint} error={error}>
            {(id, d) => <input className="input" id={id} type="date" required value={dob} max={me.site.today} onChange={(e) => setDob(e.target.value)} aria-describedby={d} aria-invalid={!!error || undefined} />}
          </Field>
          <Btn type="submit" variant="primary" block busy={sending} icon="lock">
            {sending ? "Opening" : "Open my page"}
          </Btn>
          <Fine>It's checked against your records and never shown.</Fine>
        </form>
      </Widget>
      <Contact {...me} />
    </div>
  );
}

function ObgynMe(me: MeData) {
  const page = me.page as MeObgyn & MePage;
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
  return <MeGrid x={me} widgets={meWidgets} />;
}

export const obgynSite: SiteProduct = {
  id: "obgyn",
  cores: [clinicSite],
  screens: [home, ...GENERIC_SCREENS.filter((s) => s.path !== "")],
  hours: (s) => {
    const o = s.obgyn;
    if (!o) return null;
    const h = clinicHours(o.hours, o.open, o.hours_text, s.today);
    return { ...h, status: [...h.status, { open: true, now: "Labour room", more: o.labour_room.label }] };
  },
  art: ["clinic"],
  callback: "callback",
  assistant: (x) => ({
    sub: `Answers from ${shortName(x)}'s diary, prices and notes`,
    hello: [`${greeting(x.site.now)}. I can work out your due date and week, tell you what's next in the clinic's schedule, and book a visit or a scan.`, "I'm not a doctor, so I won't diagnose anything. If something sounds urgent, I'll ask you to call: the labour room is open 24 hours."],
    starters: [
      { ask: "When is my baby due?", desc: "Your week and due date, from your last period", icon: "sprout", hue: "a" },
      { ask: "Which doctor do I need?", desc: "Tell me what's going on; I'll suggest who to see", icon: "stethoscope", hue: "e" },
      { ask: "Book a scan", desc: "Real free times from the diary", icon: "scan", hue: "c" },
      { ...HINDI_STARTER, hue: "d" },
    ],
    promises: [
      [`Uses only ${shortName(x)}'s own diary and prices`, "shield"],
      ["Suggests the right doctor, and never diagnoses", "stethoscope"],
      ["Never discusses the baby's sex, by law", "lock"],
      ["Danger signs get one answer: call now", "phone"],
      ["Hands you to a person whenever you ask", "person"],
    ],
  }),
  me: {
    body: ObgynMe,
    about: ["Your next visit, and changing or cancelling it", "Your bills, paid and due", "Your prescriptions", "It opens only with your date of birth"],
    // Her questions and cancellations go with the key her date of birth gave.
    ask: (me, message) =>
      me.state.key
        ? post<SiteAnswer>(`/public/me/${encodeURIComponent(me.token)}/obgyn/ask`, { key: me.state.key, message })
        : Promise.resolve({ reply: "Open your page with your date of birth first. Then I can answer from your own records.", cards: [], suggestions: [] }),
    cancel: async (me, id, reason) => {
      const r = await post<{ ok: true; reply: string }>(`/public/me/${encodeURIComponent(me.token)}/obgyn/appointments/${encodeURIComponent(id)}/cancel`, { key: me.state.key ?? "", reason });
      const p = await post<MePage>(`/public/me/${encodeURIComponent(me.token)}/obgyn/page`, { key: me.state.key ?? "" }).catch(() => null);
      if (p) me.setPage(p);
      return r;
    },
    assistant: (me) => ((me.page as MeObgyn).locked ? { starters: [], hello: [`Hello ${me.page.first_name}. Open your page with your date of birth, and I'll answer from your own records.`] } : {}),
  },
};
