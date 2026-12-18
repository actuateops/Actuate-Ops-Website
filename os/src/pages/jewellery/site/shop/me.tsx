// The customer's online orders on their own page (/p/me/<token>, GET
// /api/public/me/<token>/jewellery/shop/orders): each order's steps, the
// pieces, the tracking and a link to the order's own page, the returns and
// exchanges they've asked for, and "Return or exchange" while the window
// is open. Nothing shows when the shop module is off or they've no orders.

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ShopMeOrder, ShopMeOrders } from "../../../../../shared/products/jewellery/shop.ts";
import { Icon } from "../../../../site/icons.tsx";
import { Btn, Tag, Widget } from "../../../../site/kit.tsx";
import type { MeData } from "../../../../site/registry.ts";
import { CopyCode } from "../parts.tsx";
import { meOrdersKey, useMeShopOrders } from "./api.ts";
import { OrderSteps, ReturnForm, statusTone } from "./order.tsx";
import { orderPageHref } from "./payment.tsx";

function MeOrder({ x, o, page }: { x: MeData; o: ShopMeOrder; page: ShopMeOrders }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const keep = (() => {
    const h = x.href("");
    const i = h.indexOf("?");
    return i >= 0 ? h.slice(i) : "";
  })();
  const canAsk = o.can.return || o.can.exchange;
  return (
    <li className="sp-me-order inner">
      <div className="sp-me-order__head">
        <p className="sp-me-order__t">
          Order <CopyCode code={o.number} what="order number" />
        </p>
        <Tag tone={statusTone(o.tone)}>{o.status_label}</Tag>
      </div>
      <p className="w__fine">
        {o.lines.map((l) => l.name).join(", ")}. {o.total.label}, placed {o.placed_label}.
      </p>
      <OrderSteps o={o} />
      {o.next && <p className="track__next">{o.next}</p>}
      <div className="sp-acts">
        <Btn size="sm" href={orderPageHref(o.token, keep)} iconEnd="arrow">
          Open the order
        </Btn>
        {o.tracking?.url && (
          <Btn size="sm" icon="route" href={o.tracking.url}>
            Track the parcel
          </Btn>
        )}
        {canAsk && !open && !reply && (
          <Btn size="sm" variant="primary" icon="repeat" onClick={() => setOpen(true)} aria-describedby={`can-${o.id}`}>
            Return or exchange
          </Btn>
        )}
      </div>
      {o.can.text && !reply && (
        <p className="w__fine" id={`can-${o.id}`}>
          {o.can.text}
        </p>
      )}
      {open && (
        <ReturnForm
          token={x.token}
          order={o}
          reasons={page.reasons}
          photos={page.photos}
          onCancel={() => setOpen(false)}
          onDone={(r) => {
            setReply(r);
            setOpen(false);
            void qc.invalidateQueries({ queryKey: meOrdersKey(x.token) });
          }}
        />
      )}
      {reply && (
        <p className="approved" role="status">
          <Icon name="check" />
          <span>{reply}</span>
        </p>
      )}
      {o.returns.length > 0 && (
        <ul className="sp-returns">
          {o.returns.map((r) => (
            <li key={r.id}>
              <span>
                <b>{r.kind_label}</b>, {r.reason_label.toLowerCase()}, asked {r.asked_label}
                {r.team_note && <small>{r.team_note}</small>}
              </span>
              <Tag>{r.status_label}</Tag>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** "Your online orders", on their page, when they have any. */
export function MeShopOrders(x: MeData) {
  const q = useMeShopOrders(x.token);
  const page = q.data;
  if (!page?.on || !page.orders.length) return null;
  return (
    <Widget id="shop-orders" hue="b" icon="tag" span={12} title="Your online orders" meta={<span>{page.orders.length}</span>} desc="Where each order is, its tracking, and returns or exchanges within the window.">
      <ul className="sp-me-orders">
        {page.orders.map((o) => (
          <MeOrder key={o.id} x={x} o={o} page={page} />
        ))}
      </ul>
    </Widget>
  );
}
