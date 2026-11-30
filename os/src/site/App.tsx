// The website's routes: its screens (under /site on previews, at / on its
// own address) and someone's own page at /p/me/<token>. The install's
// product entry loads after the site's content says which product it is.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useSearchParams } from "react-router";
import type { MePage, SiteResponse } from "../../shared/site.ts";
import { ApiError, askOwn, askSite, meKey, problem, useDemoQuery, useMeQuery, useSiteQuery } from "./api.ts";
import type { PanelProps } from "./assistant/Assistant.tsx";
import { AssistantProvider, useAssistant, type Send } from "./assistant/context.tsx";
import { MeDataProvider, SiteDataProvider } from "./data.tsx";
import { Icon } from "./icons.tsx";
import { installSite } from "./install.ts";
import { cx, Widget } from "./kit.tsx";
import { MePage as MeView, meHead, meProblemScreen } from "./me/MePage.tsx";
import { loadSite } from "./products.ts";
import type { AssistantCopy, MeData, MeState, Screen, SiteData, SiteInstalled } from "./registry.ts";
import { genericCopy, homeTitle, meCopy, notFoundScreen } from "./screens.tsx";
import { Root, Shell, useDocumentMeta, usePhone } from "./Shell.tsx";
import { keepLook, lookOf, type Look } from "./theme.ts";
import { sameHost, type SiteBase } from "./where.ts";
import { shortName } from "./widgets.tsx";

/** While the content or the product's code arrives: nothing of the brand is known yet, so a plain page. */
export function Loading({ label = "Opening the website" }: { label?: string }) {
  return (
    <Root look={{ theme: "mono", brand: "#3f3f46", clean: true }} product="" phone={false} demo={false}>
      <div className="site-state">
        <p className="loading" role="status">
          <span className="typing" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="sr-only">{label}</span>
        </p>
      </div>
    </Root>
  );
}

/** The website can't open: switched off, or the server can't be reached. */
export function SiteProblem({ error, retry }: { error: unknown; retry?: () => void }) {
  const off = error instanceof ApiError && error.status === 404;
  useEffect(() => {
    document.title = off ? "Not open yet" : "Can't open the website";
  }, [off]);
  return (
    <Root look={{ theme: "mono", brand: "#3f3f46", clean: true }} product="" phone={false} demo={false}>
      <main className="site-state" id="main">
        <div className="site-state__card">
          <h1>{off ? "This website isn't open yet" : "Can't open the website right now"}</h1>
          <p>{off ? "Its owner hasn't switched it on. Please call or message the business directly for now." : problem(error)}</p>
          {!off && retry && (
            <button type="button" className="btn btn--primary" onClick={retry}>
              <Icon name="refresh" />
              Try again
            </button>
          )}
        </div>
      </main>
    </Root>
  );
}

/** The install's product entry (its own chunk), merged with the defaults. */
function useEntry(product: string): { loading: boolean; product: SiteInstalled } {
  const q = useQuery({ queryKey: ["site", "entry", product], queryFn: () => loadSite(product), staleTime: Infinity, retry: 2 });
  return { loading: q.isLoading, product: installSite(q.data ?? null, product) };
}

/** Starts a conversation from the address: ?ask=… (links from elsewhere, phone quick actions). */
function AskFromAddress() {
  const [q] = useSearchParams();
  const a = useAssistant();
  const done = useRef(false);
  const text = q.get("ask");
  useEffect(() => {
    if (done.current || !text) return;
    done.current = true;
    a.ask(text);
  }, [text, a]);
  return null;
}

/** Everything a screen can read, from the content, the entry and the address; and the look to show. */
function useSiteData(site: SiteResponse, product: SiteInstalled, base: string): { x: SiteData; look: Look } {
  const [search] = useSearchParams();
  const phone = usePhone();
  const preview = !sameHost(site.site.host, location.hostname);
  const demo = useDemoQuery(preview).data === true;
  const look = lookOf({ theme: site.site.theme, brand: site.brand.colour }, search, preview);
  const keep = preview ? keepLook(search) : "";
  const x = useMemo(
    () => ({
      site,
      product,
      base,
      href: (path: string) => `${base}${path ? `/${path}` : base ? "" : "/"}${keep}`,
      theme: look.theme,
      phone,
      preview,
      demo,
    }),
    [site, product, base, keep, look.theme, phone, preview, demo],
  );
  return { x, look };
}

function panelFor(x: SiteData, copy: AssistantCopy): PanelProps {
  return { copy, contact: x.site.contact, who: shortName(x), callback: x.product.callback, at: x.site.now.slice(11, 16), phone: x.phone };
}

/** A screen's widgets in its grid; a home screen shows at most 7. */
function ScreenBody({ screen, x }: { screen: Screen; x: SiteData }) {
  if (screen.body) {
    const B = screen.body;
    return <B {...x} />;
  }
  const all = (x.phone && screen.phoneWidgets) || screen.widgets || [];
  const home = screen.path === "";
  const list = home ? all.slice(0, 7) : all;
  const fill = (screen.grid ?? (home ? "fill" : "flow")) === "fill" && !x.phone;
  return (
    <div className={cx("grid", fill ? "grid--home" : "grid--flow")}>
      {list.map((W, i) => (
        <W key={i} {...x} />
      ))}
      {import.meta.env.DEV && home && all.length > 7 && (
        <Widget id="too-many" title="Too many widgets" span={12} desc={`This home screen lists ${all.length} widgets. Only the first 7 show: a home screen keeps to 7.`} />
      )}
    </div>
  );
}

/** The website: its screens under the base. */
export function SiteRoute({ base }: { base: SiteBase }) {
  const q = useSiteQuery();
  if (q.isLoading) return <Loading />;
  if (q.error || !q.data) return <SiteProblem error={q.error} retry={() => void q.refetch()} />;
  return <SiteScreens site={q.data} base={base} />;
}

function SiteScreens({ site, base }: { site: SiteResponse; base: SiteBase }) {
  const entry = useEntry(site.product);
  const params = useParams();
  const { x, look } = useSiteData(site, entry.product, base);
  const path = (params["*"] ?? "").replace(/\/+$/, "");
  const screen = x.product.screens.find((s) => s.path === path) ?? notFoundScreen;
  const head = screen.head(x);
  const home = screen.path === "";
  const brandName = site.brand.name;
  useDocumentMeta({
    title: home ? (screen.title?.(x) ?? homeTitle(x)) : `${screen.title?.(x) ?? head.title}, ${brandName}`,
    description: screen.description?.(x) ?? (site.site.seo_description || site.site.intro),
    index: !x.preview && screen !== notFoundScreen,
    canonical: site.site.host && screen !== notFoundScreen ? `https://${site.site.host}${screen.path ? `/${screen.path}` : "/"}` : null,
  });
  const send = useMemo<Send>(() => (m, ctx) => askSite(m, ctx), []);
  if (entry.loading) return <Loading />;
  const copy = { ...genericCopy(x), ...x.product.assistant(x), ...screen.assistant?.(x) };
  return (
    <Root look={look} product={site.product} phone={x.phone} demo={x.demo}>
      <SiteDataProvider value={x}>
        <AssistantProvider send={send} tz={site.tz} phone={x.phone}>
          <AskFromAddress />
          <Shell x={x} current={screen.nav} head={head} panel={panelFor(x, copy)}>
            <ScreenBody screen={screen} x={x} />
          </Shell>
        </AssistantProvider>
      </SiteDataProvider>
    </Root>
  );
}

// ---------- Someone's own page ----------

const stateKey = (token: string) => `me-state:${token}`;
function readState(token: string): MeState {
  try {
    const v = JSON.parse(sessionStorage.getItem(stateKey(token)) ?? "{}") as unknown;
    return v && typeof v === "object" ? (v as MeState) : {};
  } catch {
    return {};
  }
}

/** /p/me/<token>: their page, in the site's frame. */
export function MeRoute() {
  const { token = "" } = useParams();
  const site = useSiteQuery();
  const me = useMeQuery(token);
  if (site.isLoading || me.isLoading) return <Loading label="Opening your page" />;
  if (site.error || !site.data) return <SiteProblem error={site.error} retry={() => void site.refetch()} />;
  const base: SiteBase = sameHost(site.data.site.host, location.hostname) ? "" : "/site";
  return <MeScreen site={site.data} base={base} token={token} page={me.data ?? null} error={me.error} />;
}

function MeScreen({ site, base, token, page, error }: { site: SiteResponse; base: SiteBase; token: string; page: MePage | null; error: unknown }) {
  const entry = useEntry(page?.product ?? site.product);
  const { x, look } = useSiteData(site, entry.product, base);
  const qc = useQueryClient();
  const [state, setStateRaw] = useState<MeState>(() => readState(token));
  const me: MeData | null = useMemo(
    () =>
      page
        ? {
            ...x,
            page,
            token,
            setPage: (p: MePage) => qc.setQueryData(meKey(token), p),
            state,
            setState: (s: MeState) => {
              setStateRaw(s);
              try {
                sessionStorage.setItem(stateKey(token), JSON.stringify(s));
              } catch {
                // private browsing: kept for this page only
              }
            },
          }
        : null,
    [x, page, token, qc, state],
  );
  const screen = me ? null : meProblemScreen(error);
  const head = me ? meHead(me) : screen!.head(x);
  useDocumentMeta({ title: `${me ? "Your page" : head.title}, ${site.brand.name}`, description: "", index: false, canonical: null });
  const send = useMemo<Send>(() => {
    if (!me) return (m, ctx) => askSite(m, ctx);
    const own = entry.product.me.ask;
    return (m) => (own ? own(me, m) : askOwn(token, m));
  }, [me, entry.product, token]);
  if (entry.loading) return <Loading label="Opening your page" />;
  const copy: AssistantCopy = me ? { ...meCopy(x, me.page.first_name, me.page.suggestions), ...entry.product.me.assistant?.(me) } : genericCopy(x);
  const body: ReactNode = me ? <MeView me={me} /> : <ScreenBody screen={screen!} x={x} />;
  return (
    <Root look={look} product={site.product} phone={x.phone} demo={x.demo}>
      <SiteDataProvider value={x}>
        <MeDataProvider value={me}>
          <AssistantProvider send={send} tz={site.tz} phone={x.phone}>
            <Shell x={x} current="me" head={head} panel={panelFor(x, copy)}>
              {body}
            </Shell>
          </AssistantProvider>
        </MeDataProvider>
      </SiteDataProvider>
    </Root>
  );
}
