// The website's side of each product: its menu, screens and their widgets,
// phone tabs, opening hours, what the assistant says first, card renderers,
// action handlers and the body of a customer's own page. Each product's
// entry is in its pages folder (src/pages/<id>/site/index.tsx), listed in
// src/site/products.ts with its Website settings editor
// (src/pages/<id>/site/editor.tsx). The shell (src/site/) never names a
// product: anything an entry leaves out gets the shared default (the
// generic screens in src/site/screens.tsx, the generic card for an unknown
// card, a WhatsApp hand-over for an unknown action). A core (the clinic's,
// src/site/clinic/) adds its cards and actions to every product that lists
// it in `cores`; the product's own come first.

import type { ComponentType, ReactNode } from "react";
import type { Card, CardType, LeadKind, MePage, SiteAction, SiteAnswer, SiteContent, SiteResponse } from "../../shared/site.ts";
import type { ArtName } from "./art.ts";
import type { IconName } from "./icons.tsx";

export type ActionKind = SiteAction["kind"];
/** One card type's shape: CardOf<"slots"> is SlotsCard. */
export type CardOf<T extends CardType> = Extract<Card, { type: T }>;
/** One action kind's shape: ActionOf<"book"> is the clinic's booking action. */
export type ActionOf<K extends ActionKind> = Extract<SiteAction, { kind: K }>;

/** A widget's colour: a soft tint of the brand ("a") or one of its companions ("b" to "e"), or plain white. */
export type Hue = "a" | "b" | "c" | "d" | "e" | "plain";

// ---------- What a screen gets ----------

/** Everything a screen, widget or card can read about the site (also from useSiteData()). */
export interface SiteData {
  /** GET /api/public/site: content, brand, contact, today, and the product's live block under its id. */
  site: SiteResponse;
  /** The install's entry, with its cores merged and the defaults filled in. */
  product: SiteInstalled;
  /** Where the website's screens are on this address: "/site" (previews, demos) or "" (its own address). */
  base: string;
  /** A link to one of the website's screens ("" is home, "prices"), keeping a preview's theme and colour. */
  href: (path: string) => string;
  /** The look shown now: the site's theme, or a preview's ?theme=. */
  theme: "colour" | "mono";
  /** The compact layout (up to 1023 px wide: phones, tablets held upright): top bar, tab bar and full-screen chat. */
  phone: boolean;
  /** A preview or demo (at /site), not the site's own address. */
  preview: boolean;
  /** A demo install (the Demo controls pill shows). */
  demo: boolean;
}
export type ScreenProps = SiteData;

// ---------- The menu and screens ----------

export interface NavItem {
  /** Unique within the entry; screens say which item they belong to. */
  id: string;
  label: string;
  icon: IconName;
  /** The screen it opens: its path under the site ("" is home, "book"). */
  to?: string;
  /** Instead of a screen: moves to the assistant (focuses it beside the page; opens the chat on phones). */
  ask?: boolean;
  /**
   * Shown only while this says so (default: always). Asked each time the
   * menu draws, for the sidebar and the phone tabs, always in the menu's
   * order, so it may read a query with a hook (the same ones every time).
   */
  when?: (x: SiteData) => boolean;
}

export { shownNav } from "./nav.ts";

export interface ScreenHead {
  /** A small mono line above the title: the date, "Your private page". */
  kicker?: ReactNode;
  /** The screen's one H1. */
  title: string;
  /** One line under it. */
  lede?: ReactNode;
  /** The head's right side: a tag or a button. */
  end?: ReactNode;
}

export interface Screen {
  /** Its address under the site: "" is home, then "book", "prices"... Unique. */
  path: string;
  /** The nav item shown as selected. */
  nav: string;
  head: (x: SiteData) => ScreenHead;
  /** The browser tab's title, before ", <brand>" (default: the head's title; home: the brand and place). */
  title?: (x: SiteData) => string;
  /** The page's meta description (default: the owner's search description, then the intro). */
  description?: (x: SiteData) => string;
  /** Its widgets in order, each a component rendering one <Widget>. A home screen shows at most 7. */
  widgets?: ComponentType<ScreenProps>[];
  /** On phones, when they differ (default: the same widgets, one under another). */
  phoneWidgets?: ComponentType<ScreenProps>[];
  /** A whole layout instead of widgets. */
  body?: ComponentType<ScreenProps>;
  /** "fill" (home's default): the widgets fill the screen; "flow": rows as tall as their content. */
  grid?: "fill" | "flow";
  /** What the assistant offers while this screen is open, over the product's own. */
  assistant?: (x: SiteData) => Partial<AssistantCopy>;
}

// ---------- The assistant ----------

/** Something the assistant offers on an empty conversation. */
export interface Starter {
  /** What's sent, as if typed. */
  ask: string;
  /** The line shown (default: `ask`). */
  title?: string;
  /** One line under it: what happens. */
  desc?: string;
  icon?: IconName;
  hue?: Exclude<Hue, "plain">;
  /** "hi" for a Hindi starter. */
  lang?: "hi";
  /** Switches the conversation to Hindi instead of asking ("हिंदी में बात करें"). */
  hindi?: boolean;
}

export interface AssistantCopy {
  /** Under "Assistant" in its head: "Answers from the clinic's diary, prices and notes". */
  sub: string;
  /** Its first message, a paragraph each. */
  hello: string[];
  starters: Starter[];
  /** What it uses and never does, one line each (with an icon, or the default ones). */
  promises: (string | [string, IconName])[];
  placeholder: string;
}

// ---------- Opening hours ----------

/** One line of the sidebar's status box (and the phone bar's dot). */
export interface OpenStatus {
  open: boolean;
  /** "Open now", "Closed now", "Labour room". */
  now: string;
  /** "Until 2 pm, back 5 to 8 pm". */
  more?: string;
}

export interface HoursView {
  /** The first line is the business's; more lines for a service that keeps other hours (a labour room open 24 hours). */
  status: OpenStatus[];
  /** Today's sessions ("10:00" to "14:00"); [] when closed today; null when only labels are known. */
  today: { from: string; to: string }[] | null;
  /** The week from Monday. */
  week: { day: string; name: string; label: string; closed: boolean }[];
  /** "Monday to Friday, 10 am to 2 pm; Sunday closed". */
  text: string;
}

// ---------- Cards and actions ----------

export interface CardProps<C extends Card = Card> {
  card: C;
  /** Runs one of the card's actions: forms (a call back, a booking, "get my page") open in the conversation. */
  act: (a: SiteAction) => void;
}
/** Renderers by card type. Card types are unique across products, so they never clash. */
export type CardRenderers = { [T in CardType]?: ComponentType<CardProps<CardOf<T>>> };

/** What an action handler can reach. */
export interface ActionContext {
  assistant: AssistantApi;
  data: SiteData | null;
  /** On a customer's own page. */
  me: MeData | null;
  /** Opens one of the website's screens ("" is home). */
  go: (path: string) => void;
}

export interface ActionHandler<A extends SiteAction = SiteAction> {
  icon?: IconName;
  /** A link instead of a button (call, WhatsApp, a page): where it goes. */
  href?: (a: A) => string;
  /** What a tap does. */
  run?: (a: A, x: ActionContext) => void;
}
export type ActionHandlers = { [K in ActionKind]?: ActionHandler<ActionOf<K>> };

/** What the assistant lets everything else do (useAssistant()). */
export interface AssistantApi {
  /** Sends a question as if typed: it shows in the conversation, the answer comes from the API, and the chat opens on phones. */
  ask: (message: string, o?: { shown?: string }) => void;
  /** Shows something the page already has (an FAQ's answer, a form): what the visitor asked, then the answer. */
  say: (m: LocalAnswer) => void;
  /** Any call that answers like the assistant (an estimate, a due date): "typing" while it runs, then the answer, or the error with Try again. */
  run: (m: { you?: string; src?: string }, call: () => Promise<SiteAnswer>) => void;
  /** Moves to the composer (opens the chat on phones). */
  focus: () => void;
  /** Waiting for an answer. */
  busy: boolean;
}

export interface LocalAnswer {
  /** The visitor's side. */
  you?: string;
  /** The answer's words, a paragraph per line. */
  reply?: string;
  cards?: Card[];
  /** Anything else: a form, a card the page made. */
  body?: ReactNode;
  /** "From the clinic's questions and answers". */
  src?: string;
  suggestions?: string[];
}

// ---------- A customer's own page (/p/me/<token>) ----------

/** What a product keeps between requests on someone's page (OB/GYN's key after her date of birth), per link. */
export type MeState = Record<string, string>;

export interface MeData extends SiteData {
  /** GET /api/public/me/<token>. */
  page: MePage;
  token: string;
  /** Replaces the page (after opening a locked page, or cancelling a visit). */
  setPage: (p: MePage) => void;
  state: MeState;
  setState: (s: MeState) => void;
}

export interface MeParts {
  /** The page's body: its widgets, from their own records. */
  body?: ComponentType<MeData>;
  /** Answers about their own records (default: POST /api/public/me/<token>/ask). */
  ask?: (x: MeData, message: string) => Promise<SiteAnswer>;
  /** Cancels one of their visits (default: the clinic core's POST /api/public/me/<token>/appointments/<id>/cancel). */
  cancel?: (x: MeData, appointmentId: string, reason: string) => Promise<{ reply: string }>;
  /** What the assistant offers on the page, over the default. */
  assistant?: (x: MeData) => Partial<AssistantCopy>;
  /** What the page holds, one line each, for the "Your page" screen. */
  about?: string[];
}

// ---------- A product's entry ----------

/** A shared core's parts (src/site/clinic/), for the products that list it. */
export interface SiteCore {
  id: string;
  cards?: CardRenderers;
  actions?: ActionHandlers;
}

export interface SiteProduct {
  /** As in shared/products/<id>/. */
  id: string;
  /** The cores it runs on: their cards and actions come after its own. */
  cores?: SiteCore[];
  /** The sidebar, in order: the first is home. Default: the generic menu. */
  nav?: NavItem[];
  /** The phone tab bar: nav ids, at most 4 ("ask" opens the chat). Default: home, Ask, two more. */
  tabs?: string[];
  /** Its screens. Default: the generic ones (home, about, visit, questions, your page). */
  screens?: Screen[];
  /** Under the name in the sidebar: "Jayanagar, Bengaluru" (default: the end of the address). */
  place?: (site: SiteResponse) => string;
  /** Opening hours from the product's live block, or null without any. */
  hours?: (site: SiteResponse) => HoursView | null;
  /** What the assistant says first and offers (over the generic copy). */
  assistant?: (x: SiteData) => Partial<AssistantCopy>;
  cards?: CardRenderers;
  actions?: ActionHandlers;
  me?: MeParts;
  /** What empty photo slots show until the client uploads photos. */
  art?: ArtName[];
  /** The lead kind for "Ask us to call you", when the product has one (its pack's leads). */
  callback?: LeadKind;
}

/** An entry as the shell uses it: the defaults filled in and its cores merged. */
export interface SiteInstalled extends Required<Omit<SiteProduct, "cores" | "place" | "hours" | "assistant" | "me" | "callback">> {
  place: (site: SiteResponse) => string;
  hours: (site: SiteResponse) => HoursView | null;
  assistant: (x: SiteData) => Partial<AssistantCopy>;
  me: MeParts;
  callback: LeadKind | null;
  /** Its cores' and its own renderers together. */
  cards: CardRenderers;
  actions: ActionHandlers;
}

// ---------- The product's own fields in Settings → Website ----------

/** Props for a product's editor (src/pages/<id>/site/editor.tsx), shown in the back office's Website tab and saved with the rest. */
export interface SiteEditorProps {
  /** The website content being edited, the product's own fields included. */
  value: SiteContent;
  /** Changes some fields. */
  set: (patch: Partial<SiteContent>) => void;
  /** What a new install starts with. */
  defaults: SiteContent;
}
