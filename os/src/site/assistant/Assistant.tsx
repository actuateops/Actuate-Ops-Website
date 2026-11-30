// The assistant panel: always on the right beside the page (tablets and
// desktops), a full-screen chat on phones. Its head says what it answers
// from and offers a person; the conversation starts with what it can do and
// how it behaves; suggestions follow each answer; the composer takes
// English or Hindi, typed or spoken.

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Contact, HandoffCard, LeadKind, SiteAction } from "../../../shared/site.ts";
import { waLink } from "../../../shared/format.ts";
import { CardList, Paras } from "../cards/view.tsx";
import { Icon, type IconName } from "../icons.tsx";
import { cx } from "../kit.tsx";
import type { AssistantCopy, Starter } from "../registry.ts";
import { HINDI, useAssistantState, type Msg } from "./context.tsx";
import { useSpeech } from "./speech.ts";

/** What the panel needs besides the conversation. */
export interface PanelProps {
  copy: AssistantCopy;
  contact: Contact;
  /** The business's short name, for "Talk to Smileline". */
  who: string;
  /** The lead kind for "Ask us to call you", if the product has one. */
  callback: LeadKind | null;
  /** The time the page opened, for the greeting. */
  at: string;
  phone: boolean;
}

const PROMISE_ICONS: IconName[] = ["shield", "check", "person", "lock"];

/** The source line over an answer: "✦ Assistant 11:42  Checked the diary". */
function Src({ at, src }: { at: string; src?: string }) {
  return (
    <p className="msg__src mono">
      <span className="ai-tag">
        <Icon name="spark" />
        Assistant
      </span>
      <span>{src ? `${at}, ${src.replace(/^\w/, (c) => c.toLowerCase())}` : at}</span>
    </p>
  );
}

function Message({ m, contact }: { m: Msg; contact: Contact }) {
  if (m.who === "you")
    return (
      <div className="msg msg--you" lang={m.lang ?? (m.text && HINDI.test(m.text) ? "hi" : undefined)}>
        {m.text}
      </div>
    );
  if (m.pending)
    return (
      <div className="msg msg--ai">
        <span className="typing" role="status" aria-label="The assistant is writing an answer">
          <i />
          <i />
          <i />
        </span>
      </div>
    );
  if (m.error)
    return (
      <div className="msg msg--ai msg--err" role="alert">
        <Src at={m.at} />
        <p>{m.error.text}</p>
        <div className="msg__acts">
          <button type="button" className="chip" onClick={m.error.retry}>
            <Icon name="refresh" />
            Try again
          </button>
          {contact.whatsapp && (
            <a className="chip" href={contact.whatsapp} target="_blank" rel="noopener">
              <Icon name="wa" />
              Ask on WhatsApp
            </a>
          )}
        </div>
      </div>
    );
  return (
    <div className="msg msg--ai" lang={m.lang}>
      <Src at={m.at} src={m.src} />
      {m.text && <Paras text={m.text} />}
      {m.body}
      <CardList cards={m.cards} />
    </div>
  );
}

function Starters({ items, onPick }: { items: Starter[]; onPick: (s: Starter) => void }) {
  if (!items.length) return null;
  return (
    <ul className="starters" aria-label="Things the assistant can do">
      {items.map((s, i) => (
        <li key={i}>
          <button type="button" className={`starter starter--${s.hue ?? (["b", "a", "c", "d", "e"] as const)[i % 5]}`} onClick={() => onPick(s)} lang={s.lang}>
            <span className="starter__icon" aria-hidden="true">
              <Icon name={s.icon ?? "spark"} />
            </span>
            <span className="starter__text">
              <span className="starter__t">{s.title ?? s.ask}</span>
              {s.desc && (
                <span className="starter__d" lang={s.lang ? "en" : undefined}>
                  {s.desc}
                </span>
              )}
            </span>
            <Icon name="chev" className="starter__go" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Promises({ items }: { items: AssistantCopy["promises"] }) {
  if (!items.length) return null;
  return (
    <ul className="promises" aria-label="How the assistant works">
      {items.map((p, i) => {
        const [text, icon] = Array.isArray(p) ? p : [p, PROMISE_ICONS[i] ?? "check"];
        return (
          <li key={i}>
            <Icon name={icon} />
            <span>{text}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The conversation: the greeting, what it can do and how it works, then the messages. Scrolls to each new answer. */
function Log({ copy, contact, at, className, labelId }: { copy: AssistantCopy; contact: Contact; at: string; className: string; labelId: string }) {
  const s = useAssistantState();
  const ref = useRef<HTMLDivElement>(null);
  const n = s.messages.length;
  const last = s.messages[n - 1];
  useLayoutEffect(() => {
    const log = ref.current;
    if (!log || !n) return;
    const max = log.scrollHeight - log.clientHeight;
    // An answer taller than the space: start at the question, so its first lines show.
    const you = [...log.querySelectorAll<HTMLElement>(".msg--you")].pop();
    const top = last && last.who === "ai" && !last.pending && you ? Math.min(max, you.offsetTop - 8) : max;
    log.scrollTo({ top, behavior: "auto" });
  }, [n, last?.pending, last]);
  const pick = (st: Starter) => {
    if (st.hindi) {
      s.setLang("hi");
      s.say({ you: st.ask, reply: "ज़रूर। अपना सवाल हिंदी में लिखें या बोलें।" });
      s.focus();
      return;
    }
    s.ask(st.ask, { shown: st.title ?? st.ask });
  };
  return (
    <div className={className} ref={ref} role="log" aria-live="polite" aria-labelledby={labelId}>
      <div className="msg msg--ai">
        <Src at={at} />
        {copy.hello.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      <Starters items={copy.starters} onPick={pick} />
      <Promises items={copy.promises} />
      {s.messages.map((m) => (
        <Message key={m.id} m={m} contact={contact} />
      ))}
    </div>
  );
}

/** The input: English or Hindi, typed or spoken; Enter sends, Shift and Enter adds a line. */
function Composer({ placeholder, id }: { placeholder: string; id: string }) {
  const s = useAssistantState();
  const [text, setText] = useState("");
  const speech = useSpeech(s.lang, (t) => setText(t));
  const grow = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };
  useEffect(() => grow(s.composer.current), [text, s.composer]);
  const send = () => {
    const t = text.trim();
    if (!t || s.busy) return;
    if (speech.listening) speech.stop();
    s.ask(t);
    setText("");
  };
  const hi = s.lang === "hi";
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label className="sr-only" htmlFor={id}>
        Ask the assistant
      </label>
      <textarea
        id={id}
        ref={s.composer}
        rows={1}
        lang={hi ? "hi" : "en"}
        placeholder={hi ? "अपना सवाल लिखें या बोलें" : placeholder}
        value={text}
        maxLength={4000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
      />
      <div className="composer__bar">
        <div className="seg" role="group" aria-label="Language">
          <button type="button" aria-pressed={!hi} onClick={() => s.setLang("en")}>
            English
          </button>
          <button type="button" aria-pressed={hi} lang="hi" onClick={() => s.setLang("hi")}>
            हिंदी
          </button>
        </div>
        {speech.supported && (
          <button
            type="button"
            className={cx("icon-btn", "mic", speech.listening && "is-listening")}
            aria-pressed={speech.listening}
            aria-label={speech.listening ? "Listening. Tap to stop" : hi ? "Speak in Hindi instead of typing" : "Speak instead of typing"}
            onClick={() => (speech.listening ? speech.stop() : speech.start())}
          >
            <Icon name="mic" />
          </button>
        )}
        <button type="submit" className="send" aria-label="Send" disabled={s.busy || !text.trim()}>
          <Icon name="up" />
        </button>
      </div>
      {speech.problem && (
        <p className="composer__note" role="status">
          {speech.problem}
        </p>
      )}
    </form>
  );
}

function Suggestions() {
  const s = useAssistantState();
  if (!s.suggestions.length) return null;
  return (
    <div className="suggest" role="group" aria-label="Ask next">
      {s.suggestions.slice(0, 4).map((x) => (
        <button key={x} type="button" className="chip" onClick={() => s.ask(x)} lang={HINDI.test(x) ? "hi" : undefined}>
          {x}
        </button>
      ))}
    </div>
  );
}

/** "Rather talk to someone? Call or WhatsApp +91 ...". */
function Fine({ contact }: { contact: Contact }) {
  if (!contact.call && !contact.whatsapp) return null;
  return (
    <p className="assist__fine">
      Rather talk to someone?{" "}
      <span className="nowrap">
        {contact.call && <a href={contact.call}>Call</a>}
        {contact.call && contact.whatsapp && " or "}
        {contact.whatsapp && (
          <a href={contact.whatsapp} target="_blank" rel="noopener">
            WhatsApp
          </a>
        )}{" "}
        {contact.phone_label}
      </span>
    </p>
  );
}

/** "A person": a hand-over card in the conversation, to call, message or be called back. */
function PersonButton({ contact, who, callback, className }: { contact: Contact; who: string; callback: LeadKind | null; className?: string }) {
  const s = useAssistantState();
  const offer = () => {
    const actions: SiteAction[] = [];
    if (contact.call) actions.push({ kind: "call", label: `Call ${contact.phone_label}`, href: contact.call });
    if (contact.phone) actions.push({ kind: "whatsapp", label: "Message us on WhatsApp", href: waLink(contact.phone, "Hello, I have a question.") });
    if (callback) actions.push({ kind: "lead", label: "Ask us to call you", lead: callback, message: "Asked for a person on the website.", details: {} });
    const card: HandoffCard = { type: "handoff", title: `Talk to ${who}`, text: "Call or message us on WhatsApp, and a person will help.", contact, actions };
    s.say({ you: "I'd like to talk to a person", cards: [card] });
  };
  return (
    <button type="button" className={cx("btn btn--secondary btn--sm", className)} onClick={offer}>
      <Icon name="person" />A person
    </button>
  );
}

function Head({ copy, children, titleId, title = "Assistant" }: { copy: AssistantCopy; children: ReactNode; titleId: string; title?: string }) {
  return (
    <>
      <span className="orb" aria-hidden="true">
        <Icon name="spark" />
      </span>
      <div className="assist__id">
        <h2 className="assist__title" id={titleId}>
          {title}
        </h2>
        <p className="assist__sub">{copy.sub}</p>
      </div>
      {children}
    </>
  );
}

/** Beside the page: tablets and desktops. */
export function AssistantPanel(p: PanelProps) {
  const id = useId();
  return (
    <aside className="assist" id="assistant" aria-labelledby={`${id}-t`}>
      <div className="assist__panel">
        <header className="assist__head">
          <Head copy={p.copy} titleId={`${id}-t`}>
            <PersonButton contact={p.contact} who={p.who} callback={p.callback} className="assist__person" />
          </Head>
        </header>
        <Log copy={p.copy} contact={p.contact} at={p.at} className="assist__log" labelId={`${id}-t`} />
        <div className="assist__foot">
          <Suggestions />
          <Composer placeholder={p.copy.placeholder} id={`${id}-q`} />
          <Fine contact={p.contact} />
        </div>
      </div>
    </aside>
  );
}

/** Phones: the chat over the whole screen, above the tab bar. Back returns to the screen. */
export function PhoneChat(p: PanelProps) {
  const s = useAssistantState();
  const id = useId();
  if (!s.open) return null;
  return (
    <section className="p-chatview" id="assistant" aria-labelledby={`${id}-t`}>
      <header className="p-chat-top">
        <button type="button" className="icon-btn" aria-label="Back to the page" onClick={s.close}>
          <Icon name="back" />
        </button>
        <Head copy={p.copy} titleId={`${id}-t`}>
          <PersonButton contact={p.contact} who={p.who} callback={p.callback} />
        </Head>
      </header>
      <Log copy={p.copy} contact={p.contact} at={p.at} className="p-chat" labelId={`${id}-t`} />
      <div className="p-compose">
        <Suggestions />
        <Composer placeholder={p.copy.placeholder} id={`${id}-q`} />
        <Fine contact={p.contact} />
      </div>
    </section>
  );
}
