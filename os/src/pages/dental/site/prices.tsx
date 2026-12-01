// Prices and estimates, from the approved mock (os/mocks/app/dental-estimate.html):
// the full tooth chart (FDI numbers, shown as in a mirror), the usual
// treatments for the tapped tooth, the estimate slip with the crown choice,
// "Explain in Hindi" and "Send a photo to the dentist" (never a diagnosis),
// and the full price list (?view=list). Estimates come from
// POST /api/public/site/estimate; prices from the dental block.

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import type { EstimateCard, SiteDental } from "../../../../shared/products/dental/site.ts";
import type { SiteAnswer } from "../../../../shared/site.ts";
import { useAssistant } from "../../../site/assistant/context.tsx";
import { problem } from "../../../site/api.ts";
import { Icon } from "../../../site/icons.tsx";
import { Btn, Chip, reducedMotion, Widget } from "../../../site/kit.tsx";
import type { Screen, ScreenProps, SiteData } from "../../../site/registry.ts";
import { FullArch, toothName } from "./arch.tsx";
import { estimate, EstimateSlip, PhotoForm } from "./cards.tsx";

/** Where each kind of tooth is, in plain words. */
const WHERE: Record<number, string> = {
  1: "A front tooth, in the middle",
  2: "A front tooth, second from the middle",
  3: "The corner tooth, third from the middle",
  4: "A premolar, fourth from the middle",
  5: "A premolar, fifth from the middle",
  6: "The big chewing tooth, third from the back",
  7: "A big chewing tooth, second from the back",
  8: "The wisdom tooth, right at the back",
};

const cardOf = (r: SiteAnswer | undefined) => r?.cards?.find((c): c is EstimateCard => c.type === "estimate") ?? null;

/** The consultation: the first visit most people book (its price from the list). */
export const consultationOf = (d: SiteDental | undefined) => d?.prices.find((g) => g.category === "consultation")?.items[0] ?? null;

/** "Tap a tooth" or "Full price list", kept in the address (?view=list). */
function ViewSwitch() {
  const [params, setParams] = useSearchParams();
  const list = params.get("view") === "list";
  const set = (v: "tooth" | "list") =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v === "list") n.set("view", "list");
        else n.delete("view");
        return n;
      },
      { replace: true },
    );
  return (
    <div className="seg seg--lg" role="group" aria-label="Show">
      <button type="button" aria-pressed={!list} onClick={() => set("tooth")}>
        Tap a tooth
      </button>
      <button type="button" aria-pressed={list} onClick={() => set("list")}>
        Full price list
      </button>
    </div>
  );
}

/** The clinic's plain-words notes, in Hindi where there's a line, for these categories. */
function hindiFor(x: SiteData, categories: string[]) {
  const labels = new Map((x.site.dental?.prices ?? []).map((g) => [g.category, g.label]));
  return x.site.site.explain.filter((e) => categories.includes(e.category) && e.hi).map((e) => ({ label: labels.get(e.category) ?? e.category, hi: e.hi }));
}

function ToothView(x: ScreenProps) {
  const a = useAssistant();
  const [params, setParams] = useSearchParams();
  const tooth = /^[1-4][1-8]$/.test(params.get("tooth") ?? "") ? params.get("tooth")! : null;
  const [picked, setPicked] = useState<{ tooth: string | null; ids: string[] }>({ tooth: null, ids: [] });
  const usual = useQuery({ queryKey: ["dental", "tooth", tooth], queryFn: () => estimate({ tooth: tooth! }), enabled: !!tooth, staleTime: 5 * 60_000, placeholderData: keepPreviousData });
  const info = cardOf(usual.data)?.tooth ?? null;
  // Picked treatments belong to the tooth they were picked on; "add" in the address preselects by name.
  const add = (params.get("add") ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const ids = picked.tooth === tooth ? picked.ids : info && info.number === tooth ? info.usual.filter((u) => add.some((w) => u.name.toLowerCase().includes(w))).map((u) => u.treatment_id) : [];
  const est = useQuery({ queryKey: ["dental", "estimate", tooth, ids], queryFn: () => estimate({ tooth: tooth!, treatment_ids: ids }), enabled: !!tooth && ids.length > 0, staleTime: 5 * 60_000, placeholderData: keepPreviousData });
  const slip = ids.length ? cardOf(est.data) : null;
  const consult = consultationOf(x.site.dental);
  const pick = (n: string) => {
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        q.set("tooth", n);
        q.delete("add");
        return q;
      },
      { replace: true },
    );
    // On phones the chart fills the screen: bring the tooth's prices into view.
    if (x.phone) requestAnimationFrame(() => document.getElementById("tooth")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" }));
  };
  const toggle = (id: string) => setPicked({ tooth, ids: ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id] });
  const categories = (() => {
    const all = (x.site.dental?.prices ?? []).flatMap((g) => g.items);
    const chosen = ids.length ? ids : (info?.usual ?? []).map((u) => u.treatment_id);
    return [...new Set(chosen.map((id) => all.find((i) => i.id === id)?.category).filter((c): c is string => !!c))];
  })();
  const explainHindi = () => {
    const lines = hindiFor(x, categories);
    a.say(
      lines.length
        ? {
            you: "Explain in Hindi",
            src: "From the clinic's notes",
            body: (
              <div className="answer-card">
                {lines.map((l) => (
                  <div key={l.label}>
                    <p className="answer-card__title">{l.label}</p>
                    <p className="explain__hi" lang="hi">
                      {l.hi}
                    </p>
                  </div>
                ))}
              </div>
            ),
            reply: "In Hindi, from the clinic's own notes. It's general information, not a diagnosis.",
          }
        : { you: "Explain in Hindi", reply: "There's no Hindi note for this yet. Ask your question in Hindi and I'll answer in Hindi, or message the clinic.", suggestions: ["हिंदी में बात करें"] },
    );
  };
  const n = tooth ? Number(tooth) : 0;
  return (
    <div className="grid grid--estimate">
      <section className="w w--c arch-card s-7 r-2" id="teeth" aria-labelledby="teeth-title">
        <div className="w__head">
          <span className="w__icon" aria-hidden="true">
            <Icon name="tooth" />
          </span>
          <h2 className="w__title" id="teeth-title">
            Your teeth
          </h2>
          <p className="w__meta mono">Shown as in a mirror</p>
        </div>
        <div className="w__body">
          <FullArch selected={tooth} onPick={pick} />
        </div>
        <p className="arch-legend mono" aria-hidden="true">
          {tooth ? (
            <>
              <span>
                <i className="is-on" />
                Tooth {tooth}
              </span>
              <span>
                <i className="is-area" />
                Same area
              </span>
            </>
          ) : null}
          <span>
            <i />
            Tap any tooth
          </span>
        </p>
      </section>
      <div className="est-side s-5 r-2">
        <section className="w" id="tooth" aria-labelledby="tooth-title" aria-live="polite">
          {tooth ? (
            <>
              <div className="tooth-head">
                <p className="tooth-head__n">{tooth}</p>
                <div>
                  <h2 className="tooth-head__name" id="tooth-title">
                    {info?.number === tooth ? info.name : toothName(n)}
                  </h2>
                  <p className="tooth-head__k">{WHERE[n % 10]}</p>
                </div>
              </div>
              <p className="prices-k mono">
                <span>Usual treatments here</span>
                <span className="used">In the estimate</span>
              </p>
              {usual.isError ? (
                <p className="w__fine">{problem(usual.error)}</p>
              ) : (
                <ul className="prices">
                  {(info?.number === tooth ? info.usual : []).map((u) => (
                    <li key={u.treatment_id} className={ids.includes(u.treatment_id) ? "is-used" : undefined}>
                      <button type="button" className="p-pick" aria-pressed={ids.includes(u.treatment_id)} onClick={() => toggle(u.treatment_id)}>
                        <span className="p-name">{u.name}</span>
                        <span className="p-amt">{u.price_label}</span>
                      </button>
                    </li>
                  ))}
                  {usual.isLoading && <li className="w__fine">Looking up the price list</li>}
                </ul>
              )}
              <p className="w__fine tooth-tip">Tap a treatment to add it to the estimate, or tap it again to take it off.</p>
            </>
          ) : (
            <>
              <div className="tooth-head">
                <p className="tooth-head__n" aria-hidden="true">
                  ?
                </p>
                <div>
                  <h2 className="tooth-head__name" id="tooth-title">
                    Which tooth is it?
                  </h2>
                  <p className="tooth-head__k">Tap it on the chart. You'll see what's usually done there, and the prices.</p>
                </div>
              </div>
            </>
          )}
        </section>
        {slip ? (
          <EstimateSlip
            key={`${tooth}-${ids.join(",")}`}
            card={slip}
            ranged
            foot={
              <Btn to={x.href("book")} variant="primary" block iconEnd="arrow">
                {consult ? `Book a consultation, ${consult.price_label}` : "Book a consultation"}
              </Btn>
            }
          />
        ) : (
          <section className="slip" aria-labelledby="slip-title">
            <p className="slip__k mono">
              <span className="ai-tag">
                <Icon name="spark" />
                Estimate from the price list
              </span>
              {tooth && <span>Tooth {tooth}</span>}
            </p>
            <h2 className="slip__title" id="slip-title">
              {tooth ? "Add a treatment to see what it costs" : "Your estimate shows here"}
            </h2>
            <p className="slip__fine">You pay visit by visit. The exact plan comes after the consultation, once the dentist has seen the tooth.</p>
            <Btn to={x.href("book")} variant="primary" block iconEnd="arrow">
              {consult ? `Book a consultation, ${consult.price_label}` : "Book a consultation"}
            </Btn>
          </section>
        )}
        <div className="est-more">
          <div className="msg__acts">
            <Chip icon="globe" onClick={explainHindi}>
              Explain in Hindi
            </Chip>
            <Chip icon="camera" onClick={() => a.say({ you: "Send a photo to the dentist", body: <PhotoForm /> })}>
              Send a photo to the dentist
            </Chip>
          </div>
          <p className="w__fine">With a photo, a dentist looks and replies on WhatsApp. It isn't a diagnosis.</p>
        </div>
      </div>
    </div>
  );
}

function PriceList(x: ScreenProps) {
  const [, setParams] = useSearchParams();
  const groups = x.site.dental?.prices ?? [];
  const consult = consultationOf(x.site.dental);
  return (
    <div className="grid grid--flow">
      <Widget id="price-list" span={12} icon="tag" title="The price list" meta="In rupees. The same prices the assistant quotes">
        <div className="menu">
          {groups.map((g) => (
            <div key={g.category} className="menu__group">
              <h3 className="menu__h">{g.label}</h3>
              {g.items.map((i) => (
                <p key={i.id} className="menu__item">
                  <span>
                    {i.name}
                    <small>{[i.duration_label, i.tax ? i.tax_label : ""].filter(Boolean).join(", ")}</small>
                  </span>
                  <span className="lead" aria-hidden="true" />
                  <span className="menu__amt">{i.price_label}</span>
                </p>
              ))}
            </div>
          ))}
          <p className="w__fine">Pay by UPI, card or cash. Your dentist confirms the price before any treatment starts.</p>
        </div>
        <div className="menu-cta inner">
          <span className="menu-cta__icon" aria-hidden="true">
            <Icon name="stethoscope" />
          </span>
          <p>
            <b>Not sure what you need?</b> Start with a consultation{consult ? `: ${consult.duration_label}, ${consult.price_label}` : ""}. Or tap a tooth for an estimate.
          </p>
          <Btn
            size="sm"
            icon="tooth"
            onClick={() =>
              setParams(
                (p) => {
                  const n = new URLSearchParams(p);
                  n.delete("view");
                  return n;
                },
                { replace: true },
              )
            }
          >
            Tap a tooth
          </Btn>
          <Btn to={x.href("book")} variant="primary" size="sm" iconEnd="arrow">
            Book a consultation
          </Btn>
        </div>
      </Widget>
    </div>
  );
}

function PricesBody(x: ScreenProps) {
  const [params] = useSearchParams();
  return params.get("view") === "list" ? <PriceList {...x} /> : <ToothView {...x} />;
}

export const pricesScreen: Screen = {
  path: "prices",
  nav: "prices",
  title: () => "Prices and estimates",
  description: (x) => `Tap the tooth that's bothering you to see the usual treatments and prices at ${x.site.brand.name}, or read the full price list.`,
  head: () => ({ title: "Prices and estimates", lede: "Tap the tooth that's bothering you. See what's usually done there, and what it costs.", end: <ViewSwitch /> }),
  body: PricesBody,
  assistant: () => ({ placeholder: "Ask about a treatment" }),
};
