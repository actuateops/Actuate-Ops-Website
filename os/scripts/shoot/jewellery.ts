import { ME_TOKEN, sitePages, type ShootProduct } from "./kit.ts";

// Jewellery OS: Kanak Jewellery Studio. The finder picks Sneha Reddy's
// bridal set (waiting for her to approve its CAD design) and its approval
// link, a ready order, a polki necklace, Divya's ring repair, a craftsman,
// Sneha herself, the largest bill and a chat with a draft. Records a role
// can't see stay unset, so its pages show what that role gets.
export const jewellery: ShootProduct = {
  id: "jewellery",
  port: 5186,
  role: "owner",
  importEntity: "customer",
  pages: [
    ["today", "/"],
    ["rates", "/rates"],
    ["calculator", "/calculator"],
    ["catalogue", "/catalogue"],
    ["stock", "/catalogue?tab=stock"],
    ["piece", "/catalogue/{piece}"],
    ["orders", "/orders"],
    ["orders-list", "/orders?view=list"],
    ["order", "/orders/{order}"],
    ["order-ready", "/orders/{readyOrder}"],
    ["workshop", "/workshop"],
    ["repairs", "/repairs"],
    ["repair", "/repairs?open={repair}"],
    ["craftsmen", "/craftsmen"],
    ["craftsman", "/craftsmen/{craftsman}"],
    ["old-gold", "/old-gold"],
    ["plans", "/plans"],
    ["consultations", "/consultations"],
    ["customers", "/customers"],
    ["enquiries", "/customers?tab=enquiries"],
    ["customer", "/customers/{customer}"],
    ["bill-new", "/bills/new"],
    ["bill", "/bills/{bill}"],
    ["billing", "/billing?tab=jewellery"],
    ["reports", "/reports"],
    ["queue", "/queue"],
    ["inbox", "/messages/{conversation}"],
    ["settings", "/settings/studio"],
    ["public-approval", "/p/approval/{approvalToken}"],
    ...sitePages("about"),
  ],
  find: `(async () => {
    ${ME_TOKEN}
    const j = async (p) => { try { const r = await fetch('/api' + p); return r.ok ? r.json() : null; } catch { return null; } };
    const first = (r) => r && r.items && r.items[0] ? r.items[0].id : undefined;
    const out = {};
    const bridal = await j('/r/order?q=bridal%20set&limit=5');
    out.order = bridal?.items?.find((o) => o.data.customer_name === 'Sneha Reddy')?.id ?? first(bridal);
    out.readyOrder = first(await j('/r/order?status=ready&limit=1'));
    if (out.order) {
      const link = await j('/jewellery/orders/' + out.order + '/approval-link');
      if (link?.link) out.approvalToken = link.link.split('/p/approval/')[1];
    }
    out.piece = first(await j('/jewellery/pieces?q=polki%20choker&limit=1')) ?? first(await j('/jewellery/pieces?limit=1'));
    out.repair = first(await j('/r/repair?q=REP-0042'));
    out.craftsman = first(await j('/r/craftsman?q=stone%20setters'));
    out.customer = first(await j('/r/customer?q=sneha%20reddy'));
    out.bill = first(await j('/r/invoice?status=issued,part_paid,paid&sort=-amount&limit=1'));
    const convs = await j('/conversations');
    out.conversation = convs?.items?.find((c) => c.drafts > 0)?.id ?? convs?.items?.[0]?.id;
    out.meToken = await meToken('+919000070002');
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
  })()`,
};
