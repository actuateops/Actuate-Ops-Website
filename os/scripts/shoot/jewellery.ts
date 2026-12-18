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
    // ERP modules (src/pages/jewellery/erp/).
    ["shop", "/shop"],
    ["shop-returns", "/shop?tab=returns"],
    ["shop-order", "/shop/{shoporder}"],
    ["settings-shop", "/settings/shop"],
    ["stores", "/stores"],
    ["stores-transfers", "/stores?tab=transfers"],
    ["store", "/stores/{branch}"],
    ["purchases", "/purchases"],
    ["purchases-suppliers", "/purchases?tab=suppliers"],
    ["purchase", "/purchases/{purchase}"],
    ["purchase-new", "/purchases/new"],
    ["supplier", "/purchases/suppliers/{supplier}"],
    ["stock-check", "/stock-check"],
    ["stock-check-open", "/stock-check/{stockcheck}"],
    ["tags", "/stock-check/tags"],
    ["accounts", "/accounts"],
    ["accounts-close", "/accounts?tab=close"],
    ["accounts-metal", "/accounts?tab=metal"],
    ["accounts-gst", "/accounts?tab=gst"],
    ["campaigns", "/campaigns"],
    ["campaign", "/campaigns/{campaign}"],
    ["loyalty", "/campaigns?tab=loyalty"],
    ["settings-loyalty", "/settings/loyalty"],
    ["public-approval", "/p/approval/{approvalToken}"],
    ...sitePages("rates"),
    // The website's other screens, and the assistant's answers (?ask= asks on load).
    ["site-home-lower", "/site?clean#your-order"],
    ["site-catalogue", "/site/catalogue?clean"],
    ["site-design", "/site/design?clean"],
    ["site-old-gold", "/site/old-gold?clean"],
    ["site-sizes", "/site/sizes?clean"],
    ["site-ask-price", "/site?clean&ask=Price%20a%2010%20g%2022K%20chain"],
    ["site-ask-pendant", "/site?clean&ask=A%20light%20diamond%20pendant%20under%20%E2%82%B950%2C000"],
    ["site-ask-ring", "/site?clean&ask=Ring%20size%20help"],
    ["site-ask-consult", "/site?clean&ask=Book%20a%20design%20consultation"],
    ["site-ask-oldgold", "/site?clean&ask=Remake%20my%20old%20gold"],
    ["site-ask-hallmark", "/site?clean&ask=Is%20my%20gold%20hallmarked%3F"],
    ["site-ask-rates", "/site?clean&ask=What%20is%20the%20gold%20rate%20today%3F"],
    ["site-ask-pan", "/site?clean&ask=Do%20you%20need%20my%20PAN%3F"],
    // The online shop on the website.
    ["site-shop", "/site/shop?clean"],
    ["site-shop-piece", "/site/shop?clean&piece={shopPiece}"],
    ["site-cart", "/site/cart?clean"],
    ["site-checkout", "/site/checkout?clean"],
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
    // ERP modules: the first record of each, if the module is on.
    out.shoporder = first(await j('/r/shoporder?status=paid&limit=1')) ?? first(await j('/r/shoporder?limit=1'));
    out.branch = first(await j('/r/branch?limit=1'));
    out.purchase = first(await j('/r/purchase?limit=1'));
    out.supplier = first(await j('/r/supplier?limit=1'));
    out.stockcheck = first(await j('/r/stockcheck?status=open&limit=1')) ?? first(await j('/r/stockcheck?limit=1'));
    out.campaign = first(await j('/r/campaign?limit=1'));
    const shopPieces = await j('/r/piece?status=in_stock&limit=200');
    out.shopPiece = shopPieces?.items?.find((p) => p.data.on_shop)?.id;
    const convs = await j('/conversations');
    out.conversation = convs?.items?.find((c) => c.drafts > 0)?.id ?? convs?.items?.[0]?.id;
    // Sneha Reddy: her bridal set's design is waiting for her approval.
    out.meToken = await meToken('+919000070001');
    return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
  })()`,
};
