// Widgets for someone's own page that every product shares: their bills,
// what this page is and how long the link works, and getting in touch.
// The product's body adds its own (the clinic core's visits, a pregnancy,
// an order) around these.

import type { ComponentType } from "react";
import { formatDate } from "../../../shared/dates.ts";
import { money } from "../../../shared/format.ts";
import type { InvoiceItem, Money } from "../../../shared/site.ts";
import { useAssistant } from "../assistant/context.tsx";
import { MeLinkForm } from "../cards/forms.tsx";
import { BillRow, billsInOrder } from "../cards/shared.tsx";
import { Btn, Progress, Widget, type WidgetProps } from "../kit.tsx";
import type { MeData } from "../registry.ts";
import { ContactRows } from "../widgets.tsx";

type Box = { span?: WidgetProps["span"]; rows?: WidgetProps["rows"] };

/** Their bills and payments: what's paid, what's due, each bill's page (with UPI). */
export function MeBillsWidget(o: Box = {}) {
  return function MeBills(x: MeData) {
    const a = useAssistant();
    const p = x.page as unknown as { invoices?: InvoiceItem[]; balance?: Money };
    const items = p.invoices ?? [];
    if (!items.length && !p.balance?.amount) return null;
    const total = items.reduce((s, i) => s + i.total.amount, 0);
    const paid = items.reduce((s, i) => s + i.paid.amount, 0);
    const due = p.balance?.amount ?? Math.max(0, total - paid);
    return (
      <Widget
        id="bills"
        hue="d"
        span={o.span ?? 6}
        rows={o.rows ?? 2}
        icon="bill"
        title="Bills"
        meta={total ? `${money(paid)} of ${money(total)} paid` : undefined}
        foot={
          due > 0 ? (
            <Btn variant="primary" size="sm" icon="qr" onClick={() => a.ask("How can I pay my bill?")}>
              Pay {p.balance?.label ?? money(due)}
            </Btn>
          ) : undefined
        }
      >
        <ul className="bills">
          {billsInOrder(items)
            .slice(0, 4)
            .map((i, n) => (
              <BillRow key={`${i.number}-${n}`} item={i} />
            ))}
        </ul>
        {total > 0 && (
          <div className="bills__sum">
            <p className="progress-k">
              <span>{money(paid)} paid</span>
              <span>{due > 0 ? `${p.balance?.label ?? money(due)} to pay` : "All paid"}</span>
            </p>
            <Progress value={total ? paid / total : 0} />
          </div>
        )}
      </Widget>
    );
  };
}

/** What this page is: private, from WhatsApp, and until when the link works. */
export function MeLinkInfoWidget(o: Box = {}) {
  return function MeLinkInfo(x: MeData) {
    const a = useAssistant();
    return (
      <Widget
        id="this-page"
        hue="b"
        span={o.span ?? 6}
        rows={o.rows}
        icon="lock"
        title="This page"
        desc={`Only you have this link. It works until ${formatDate(x.page.expires, { weekday: true, noYear: x.page.expires.slice(0, 4) === x.site.today.slice(0, 4) })}; after that, ask for a new one here.`}
        foot={
          <Btn size="sm" icon="wa" onClick={() => a.say({ you: "Send me a new link", body: <MeLinkForm intro="Enter your mobile number, and we'll send a fresh link to your WhatsApp." /> })}>
            Get a new link
          </Btn>
        }
      />
    );
  };
}

/** How to reach the business from the page. */
export function MeContactWidget(o: Box = {}) {
  return function MeContact(x: MeData) {
    return (
      <Widget id="contact" hue="plain" span={o.span ?? 6} rows={o.rows} icon="phone" title="Talk to us" desc="Call or message us, whatever it's about.">
        <ContactRows x={x} />
      </Widget>
    );
  };
}

/** A page with nothing of the product's own yet: bills, the page itself, and getting in touch. */
export const GENERIC_ME = [MeBillsWidget(), MeLinkInfoWidget(), MeContactWidget()];

/** Draws a list of me widgets in the page's grid. */
export function MeGrid({ x, widgets }: { x: MeData; widgets: ComponentType<MeData>[] }) {
  return (
    <div className="grid grid--flow">
      {widgets.map((W, i) => (
        <W key={i} {...x} />
      ))}
    </div>
  );
}
