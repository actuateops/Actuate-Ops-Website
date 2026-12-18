// The buyer's own online order page (/p/shop/<token>), opened after
// checkout and from the WhatsApp messages, in the website's look and frame
// (the sidebar, the assistant, the phone tab bar): the order's steps from
// placed to delivered or collected, the pieces and totals, delivery or
// collection with the tracking, the bill once paid, the hold's countdown
// and "Pay now" while it waits for payment, returns and exchanges, and how
// to reach the studio. The route belongs to the back office's public pages,
// so links to the website's screens open as whole pages.

// The website's styles first, then the product's (as the website loads them).
import "../../../../site/site.css";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, type MouseEvent } from "react";
import { useParams, useSearchParams } from "react-router";
import type { ShopOrderStatus } from "../../../../../shared/products/jewellery/shop.ts";
import type { SiteResponse } from "../../../../../shared/site.ts";
import { ApiError, askSite, problem, useDemoQuery, useSiteQuery } from "../../../../site/api.ts";
import { Loading, SiteProblem } from "../../../../site/App.tsx";
import { AssistantProvider, useAssistant, type Send } from "../../../../site/assistant/context.tsx";
import { MeLinkForm } from "../../../../site/cards/forms.tsx";
import { SiteDataProvider } from "../../../../site/data.tsx";
import { installSite } from "../../../../site/install.ts";
import { Btn, KV, Tag, Widget } from "../../../../site/kit.tsx";
import type { ScreenHead, SiteData } from "../../../../site/registry.ts";
import { genericCopy } from "../../../../site/screens.tsx";
import { Root, Shell, useDocumentMeta, usePhone } from "../../../../site/Shell.tsx";
import { keepLook, lookOf } from "../../../../site/theme.ts";
import { sameHost } from "../../../../site/where.ts";
import { ContactRows, shortName } from "../../../../site/widgets.tsx";
import { jewellerySite } from "../../site/index.tsx";
import { CopyCode, Rule } from "../../site/parts.tsx";
import { orderKey, useShopInfo, useShopOrder } from "../../site/shop/api.ts";
import { HoldBox, OrderFacts, OrderLines, OrderSteps, statusTone } from "../../site/shop/order.tsx";

export function ShopOrderView() {
  const { token = "" } = useParams();
  const site = useSiteQuery();
  if (site.isLoading) return <Loading label="Opening your order" />;
  if (site.error || !site.data) return <SiteProblem error={site.error} retry={() => void site.refetch()} />;
  return <OrderScreen site={site.data} token={token} />;
}

/** The website's screens are another app: a link to one opens it as a whole page. */
function wholePages(e: MouseEvent) {
  const a = (e.target as HTMLElement).closest?.("a[href]");
  if (!(a instanceof HTMLAnchorElement) || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  const href = a.getAttribute("href") ?? "";
  if (!href.startsWith("/") || href.startsWith("/p/shop/")) return;
  e.preventDefault();
  location.assign(href);
}

function OrderScreen({ site, token }: { site: SiteResponse; token: string }) {
  const [search] = useSearchParams();
  const phone = usePhone();
  const preview = !sameHost(site.site.host, location.hostname);
  const demo = useDemoQuery(preview).data === true;
  const look = lookOf({ theme: site.site.theme, brand: site.brand.colour }, search, preview);
  const keep = preview ? keepLook(search) : "";
  const base = preview ? "/site" : "";
  const product = installSite(jewellerySite, "jewellery");
  const x: SiteData = useMemo(() => ({ site, product, base, href: (path: string) => `${base}${path ? `/${path}` : base ? "" : "/"}${keep}`, theme: look.theme, phone, preview, demo }), [site, product, base, keep, look.theme, phone, preview, demo]);
  const order = useShopOrder(token);
  const o = order.data;
  const head: ScreenHead = o
    ? { kicker: `Online order ${o.number}`, title: "Your order", end: <Tag tone={statusTone(o.tone)}>{o.status_label}</Tag> }
    : { kicker: "Your online order", title: order.isLoading ? "Opening your order" : "This link doesn't work" };
  useDocumentMeta({ title: `${o ? `Order ${o.number}` : "Your order"}, ${site.brand.name}`, description: "", index: false, canonical: null });
  const send = useMemo<Send>(() => (m, ctx) => askSite(m, ctx), []);
  const copy = { ...genericCopy(x), ...product.assistant(x) };
  const panel = { copy, contact: site.contact, who: shortName(x), callback: product.callback, at: site.now.slice(11, 16), phone };
  return (
    <Root look={look} product="jewellery" phone={phone} demo={demo}>
      <div className="sp-ov" onClickCapture={wholePages}>
        <SiteDataProvider value={x}>
          <AssistantProvider send={send} tz={site.tz} phone={phone}>
            <Shell x={x} current="shop" head={head} panel={panel}>
              {o ? <OrderBody x={x} o={o} token={token} at={order.dataUpdatedAt} /> : order.isLoading ? <p className="loading" role="status" /> : <Broken x={x} error={order.error} />}
            </Shell>
          </AssistantProvider>
        </SiteDataProvider>
      </div>
    </Root>
  );
}

function Broken({ x, error }: { x: SiteData; error: unknown }) {
  const gone = error instanceof ApiError && [400, 401, 404, 410].includes(error.status);
  return (
    <div className="grid grid--flow">
      <Widget id="order-broken" hue="a" icon="info" span={8} title={gone ? "We can't find this order" : "The order didn't open"} desc={gone ? "The link may be old or cut short. Open the newest one we sent on WhatsApp, or ask us for a new one." : problem(error)}>
        <ContactRows x={x} />
      </Widget>
    </div>
  );
}

function OrderBody({ x, o, token, at }: { x: SiteData; o: ShopOrderStatus; token: string; at: number }) {
  const qc = useQueryClient();
  const a = useAssistant();
  const info = useShopInfo().data;
  const paid = (next: ShopOrderStatus) => {
    qc.setQueryData(orderKey(token), next);
    void qc.invalidateQueries({ queryKey: orderKey(token) });
  };
  const ended = o.status === "delivered" || o.status === "collected";
  return (
    <div className="grid grid--flow sp-grid">
      <Widget id="order-status" span={12} hue="a" icon="list" title="Where it is" meta={<CopyCode code={o.number} what="order number" />} desc={o.next}>
        <OrderSteps o={o} />
        {o.status === "pending_payment" && <HoldBox o={o} token={token} brand={x.site.brand.colour} at={at} onDone={paid} />}
      </Widget>
      <Widget id="order-pieces" span={7} icon="gem" title={o.lines.length === 1 ? "Your piece" : "Your pieces"} meta={<span>Placed {o.placed_label}</span>}>
        <OrderLines o={o} />
      </Widget>
      <Widget id="order-delivery" span={5} hue="d" icon={o.delivery === "pickup" ? "pin" : "route"} title={o.delivery === "pickup" ? "Collecting it" : "Delivery"}>
        <OrderFacts o={o} />
      </Widget>
      <Widget
        id="order-returns"
        span={6}
        hue="c"
        icon="repeat"
        title="Returns and exchanges"
        desc={info?.on ? info.returns.text : undefined}
        foot={
          <Btn size="sm" icon="wa" onClick={() => a.say({ you: "Send me the link to my page", body: <MeLinkForm /> })}>
            Get my page's link on WhatsApp
          </Btn>
        }
      >
        <p className="w__fine">{ended ? "Ask for a return or an exchange from your own page: it opens from the link we send on WhatsApp, with this order on it." : "Once it's delivered or collected, you can ask for a return or exchange from your own page, from the link we send on WhatsApp."}</p>
      </Widget>
      <Widget id="order-help" span={6} icon="phone" title="Questions about this order" desc="Call or message us with the order number.">
        <ContactRows x={x} />
        <details className="more">
          <summary>The seller and the grievance officer</summary>
          <KV items={([["Seller", o.seller.name], ["Address", o.seller.address], ["GSTIN", o.seller.gstin]] as [string, string][]).filter(([, v]) => v)} />
          <Rule icon="info">{o.grievance.text}</Rule>
        </details>
      </Widget>
    </div>
  );
}
