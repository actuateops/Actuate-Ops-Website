// A CA OS client's own page (/p/me/<token>): their link to send documents,
// what's still needed month by month, their due dates with where each has
// got to, and their invoices. All from GET /api/public/me/<token> (MeCa).

import type { MeCa } from "../../../../shared/products/ca/site.ts";
import { Btn, Widget } from "../../../site/kit.tsx";
import { MeBillsWidget, MeGrid, MeLinkInfoWidget } from "../../../site/me/widgets.tsx";
import type { MeData } from "../../../site/registry.ts";
import { DueList, NeededList } from "./parts.tsx";

const pageOf = (x: MeData) => x.page as unknown as MeCa;

function MeSend(x: MeData) {
  const p = pageOf(x);
  const missing = p.needed.reduce((n, m) => n + m.missing.length, 0);
  return (
    <Widget
      id="send"
      hue="a"
      span={6}
      rows={2}
      icon="upload"
      title="Send your documents"
      meta={missing ? `${missing} still needed` : "All in"}
      desc={p.portal ? "Upload bills, registers and bank statements from your phone. We see them straight away." : "Send them to us on WhatsApp, and we'll file them against the right month."}
      foot={
        p.portal ? (
          <Btn variant="primary" size="sm" icon="upload" href={p.portal}>
            Open your upload page
          </Btn>
        ) : x.site.contact.whatsapp ? (
          <Btn variant="primary" size="sm" icon="wa" href={x.site.contact.whatsapp}>
            Send on WhatsApp
          </Btn>
        ) : undefined
      }
    >
      {p.needed.length ? <NeededList months={p.needed} /> : <p className="w__fine">Nothing is waiting on you right now.</p>}
    </Widget>
  );
}

function MeDue(x: MeData) {
  const p = pageOf(x);
  return (
    <Widget id="due" hue="b" span={6} rows={2} icon="cal" title="Your due dates" meta="Next three months">
      {p.due.length ? <DueList items={p.due.slice(0, 6)} status /> : <p className="w__fine">Nothing falls due for you in the next three months.</p>}
    </Widget>
  );
}

const widgets = [MeSend, MeDue, MeBillsWidget(), MeLinkInfoWidget()];

export function CaMe(me: MeData) {
  return <MeGrid x={me} widgets={widgets} />;
}
