// Cards in the conversation: each answer's cards are drawn by the renderer
// registered for their type (the shared ones in shared.tsx, the clinic
// core's, then the product's own), or by the generic card (its title, text,
// note and actions) when nothing is registered. Their actions are buttons
// or links, run by the handler registered for their kind.

import type { ComponentType } from "react";
import { useNavigate } from "react-router";
import type { Card, SiteAction } from "../../../shared/site.ts";
import { waLink } from "../../../shared/format.ts";
import { useAssistant } from "../assistant/context.tsx";
import { useMeData, useSiteDataMaybe } from "../data.tsx";
import { Icon, type IconName } from "../icons.tsx";
import { cx, external, Note } from "../kit.tsx";
import type { ActionContext, ActionHandler, CardProps } from "../registry.ts";

/** Icons for the shared and core action kinds; products give theirs with their handlers. */
const ICONS: Record<string, IconName> = { call: "phone", whatsapp: "wa", ask: "spark", lead: "phone", link: "ext", me: "user", book: "cal", cancel: "close", photo: "camera", estimate: "tag", enquiry: "doc" };

/** Text a person reads, a paragraph per line (the API sends plain text, never HTML). */
export function Paras({ text, lang }: { text: string; lang?: string }) {
  return (
    <>
      {text
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} lang={lang}>
            {p}
          </p>
        ))}
    </>
  );
}

/** What an action handler gets: the assistant, the site, the customer's page, and a way to open a screen. */
export function useActionContext(): ActionContext {
  const assistant = useAssistant();
  const data = useSiteDataMaybe();
  const me = useMeData();
  const nav = useNavigate();
  return { assistant, data, me, go: (path) => nav(data ? data.href(path) : `/site/${path}`) };
}

/** The handler for an action, or null when nothing handles its kind. */
function handlerOf(a: SiteAction, ctx: ActionContext): ActionHandler | null {
  const all = ctx.data?.product.actions as Record<string, ActionHandler | undefined> | undefined;
  return all?.[a.kind] ?? null;
}

/**
 * Without a handler, a person takes it: WhatsApp with the action's words
 * filled in (or a call), the platform's safe default.
 */
function fallbackHref(a: SiteAction, ctx: ActionContext): string | null {
  const c = ctx.data?.site.contact;
  if (!c) return null;
  if (c.phone) return waLink(c.phone, `Hello, ${a.label.replace(/^\w/, (x) => x.toLowerCase())}, please.`);
  return c.call || null;
}

/** Runs an action as a tap on its button would (for renderers that draw their own controls). */
export function useAct(): (a: SiteAction) => void {
  const ctx = useActionContext();
  return (a) => {
    const h = handlerOf(a, ctx);
    if (h?.run) return h.run(a, ctx);
    const href = h?.href?.(a) ?? fallbackHref(a, ctx);
    if (href) window.open(href, /^https?:/.test(href) ? "_blank" : "_self", "noopener");
  };
}

/** An action as a chip (in answers) or a button (in widgets). */
export function ActionButton({ action, look = "chip", variant = "secondary", block }: { action: SiteAction; look?: "chip" | "btn"; variant?: "primary" | "secondary" | "light"; block?: boolean }) {
  const ctx = useActionContext();
  const h = handlerOf(action, ctx);
  const icon = h?.icon ?? ICONS[action.kind] ?? "arrow";
  const cls = look === "chip" ? "chip" : cx("btn", `btn--${variant}`, "btn--sm", block && "btn--block");
  const inner = (
    <>
      <Icon name={icon} />
      {action.label}
    </>
  );
  const href = h ? h.href?.(action) : fallbackHref(action, ctx);
  if (href)
    return (
      <a className={cls} href={href} {...external(href)}>
        {inner}
      </a>
    );
  if (!h?.run) return null;
  return (
    <button type="button" className={cls} onClick={() => h.run!(action, ctx)}>
      {inner}
    </button>
  );
}

/** A card's actions in a row. */
export function Actions({ actions, look = "chip" }: { actions: SiteAction[] | undefined; look?: "chip" | "btn" }) {
  if (!actions?.length) return null;
  return (
    <div className="msg__acts">
      {actions.map((a, i) => (
        <ActionButton key={`${a.kind}-${i}`} action={a} look={look} />
      ))}
    </div>
  );
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
const isAction = (v: unknown): v is SiteAction => !!v && typeof v === "object" && typeof (v as { kind?: unknown }).kind === "string" && typeof (v as { label?: unknown }).label === "string";

/** Any card nothing renders yet: its title, text, note and actions, never its raw data. */
export function GenericCard({ card }: { card: Card }) {
  const c = card as unknown as Record<string, unknown>;
  const title = str(c.title) ?? str(c.name) ?? str(c.label);
  const text = str(c.text) ?? str(c.summary) ?? str(c.about);
  const note = str(c.note);
  const actions = Array.isArray(c.actions) ? c.actions.filter(isAction) : [];
  if (!title && !text && !note && !actions.length) return null;
  return (
    <div className="answer-card">
      {title && <p className="answer-card__title">{title}</p>}
      {text && <p className="answer-card__sub">{text}</p>}
      {note && <Note>{note}</Note>}
      <Actions actions={actions} />
    </div>
  );
}

/** One card, by the renderer registered for its type. */
export function CardView({ card }: { card: Card }) {
  const data = useSiteDataMaybe();
  const act = useAct();
  const R = (data?.product.cards as Record<string, ComponentType<CardProps> | undefined> | undefined)?.[card.type];
  if (R) return <R card={card} act={act} />;
  return <GenericCard card={card} />;
}

export function CardList({ cards }: { cards: Card[] | undefined }) {
  if (!cards?.length) return null;
  return (
    <>
      {cards.map((c, i) => (
        <CardView key={`${c.type}-${i}`} card={c} />
      ))}
    </>
  );
}
