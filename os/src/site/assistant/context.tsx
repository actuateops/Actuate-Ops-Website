// The conversation: one per page load, kept while the visitor moves between
// screens. Everything else posts into it through useAssistant(): a widget's
// question (ask), something the page already knows (say), or another call
// that answers like the assistant (run). The context the assistant sends
// back goes with the next question. On phones the chat is a full screen,
// open while the address ends in #ask (so Back closes it).

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useLocation, useNavigate } from "react-router";
import type { AskContext, Card, SiteAnswer } from "../../../shared/site.ts";
import { problem } from "../api.ts";
import type { AssistantApi, LocalAnswer } from "../registry.ts";

export type Lang = "en" | "hi";

export interface Msg {
  id: number;
  who: "you" | "ai";
  /** The visitor's words, or the answer's (a paragraph per line). */
  text?: string;
  cards?: Card[];
  body?: ReactNode;
  /** Where the answer came from, beside the time: "From the questions and answers". */
  src?: string;
  /** "11:42", in the install's time zone. */
  at: string;
  lang?: Lang;
  /** Waiting for the answer. */
  pending?: boolean;
  /** It failed: what to say, and how to try again. */
  error?: { text: string; retry: () => void };
}

export interface AssistantState extends AssistantApi {
  messages: Msg[];
  suggestions: string[];
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Phones: the full-screen chat is open. */
  open: boolean;
  close: () => void;
  composer: RefObject<HTMLTextAreaElement | null>;
}

const Ctx = createContext<AssistantState | null>(null);

/** The assistant: ask, say, run and focus, from any widget, card or action. */
export function useAssistant(): AssistantApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAssistant outside the website's shell");
  return v;
}

export function useAssistantState(): AssistantState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAssistantState outside the website's shell");
  return v;
}

/** How the provider gets an answer: the site's assistant, or the own-records one on a customer's page. */
export type Send = (message: string, context: AskContext | undefined) => Promise<SiteAnswer & { context?: AskContext; lang?: Lang }>;

let seq = 0;
/** Devanagari: the line is in Hindi (its lang attribute, for screen readers and fonts). */
export const HINDI = /[\u0900-\u097f]/;

export function AssistantProvider({ send, tz, phone, children }: { send: Send; tz: string; phone: boolean; children: ReactNode }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [lang, setLangState] = useState<Lang>("en");
  const [busy, setBusy] = useState(false);
  const context = useRef<AskContext | undefined>(undefined);
  const composer = useRef<HTMLTextAreaElement | null>(null);
  const pushed = useRef(false);
  const loc = useLocation();
  const nav = useNavigate();
  const open = phone && loc.hash === "#ask";

  const at = useCallback(() => {
    try {
      return new Date().toLocaleTimeString("en-GB", { timeZone: tz || "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
    } catch {
      return new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    }
  }, [tz]);

  const openChat = useCallback(() => {
    if (!phone || loc.hash === "#ask") return;
    pushed.current = true;
    nav({ pathname: loc.pathname, search: loc.search, hash: "ask" });
  }, [phone, loc.hash, loc.pathname, loc.search, nav]);

  const close = useCallback(() => {
    if (loc.hash !== "#ask") return;
    if (pushed.current) {
      pushed.current = false;
      nav(-1);
    } else nav({ pathname: loc.pathname, search: loc.search, hash: "" }, { replace: true });
  }, [loc.hash, loc.pathname, loc.search, nav]);

  const add = useCallback((m: Omit<Msg, "id" | "at">) => {
    const id = ++seq;
    setMessages((xs) => [...xs, { ...m, id, at: at() }]);
    return id;
  }, [at]);

  const replace = useCallback((id: number, m: Omit<Msg, "id" | "at">) => setMessages((xs) => xs.map((x) => (x.id === id ? { ...m, id, at: at() } : x))), [at]);

  const run = useCallback<AssistantApi["run"]>(
    (m, call) => {
      openChat();
      if (m.you) add({ who: "you", text: m.you, lang: HINDI.test(m.you) ? "hi" : undefined });
      const id = add({ who: "ai", pending: true });
      function go(): Promise<void> {
        setBusy(true);
        return call()
          .then(
            (r) => {
              replace(id, { who: "ai", text: r.reply, cards: r.cards, src: m.src, lang: HINDI.test(r.reply) ? "hi" : undefined });
              setSuggestions(r.suggestions ?? []);
            },
            (e: unknown) => replace(id, { who: "ai", error: { text: problem(e), retry } }),
          )
          .finally(() => setBusy(false));
      }
      function retry() {
        replace(id, { who: "ai", pending: true });
        void go();
      }
      void go();
    },
    [add, replace, openChat],
  );

  const ask = useCallback<AssistantApi["ask"]>(
    (message, o) => {
      const text = message.trim();
      if (!text) return;
      run({ you: o?.shown ?? text }, async () => {
        const ctx = context.current ? { ...context.current, ...(lang === "hi" ? { lang } : {}) } : lang === "hi" ? { lang } : undefined;
        const r = await send(text, ctx);
        if (r.context) context.current = r.context;
        return r;
      });
    },
    [run, send, lang],
  );

  const say = useCallback<AssistantApi["say"]>(
    (m: LocalAnswer) => {
      openChat();
      if (m.you) add({ who: "you", text: m.you });
      add({ who: "ai", text: m.reply, cards: m.cards, body: m.body, src: m.src });
      if (m.suggestions) setSuggestions(m.suggestions);
    },
    [add, openChat],
  );

  const focus = useCallback(() => {
    openChat();
    // After the chat has opened (phones), or straight away beside the page.
    setTimeout(() => composer.current?.focus({ preventScroll: true }), phone ? 60 : 0);
  }, [openChat, phone]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    context.current = { ...(context.current ?? {}), lang: l };
  }, []);

  const value = useMemo<AssistantState>(
    () => ({ ask, say, run, focus, busy, messages, suggestions, lang, setLang, open, close, composer }),
    [ask, say, run, focus, busy, messages, suggestions, lang, setLang, open, close],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
