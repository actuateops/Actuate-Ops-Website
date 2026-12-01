import { ME_TOKEN, sitePages, type ShootProduct } from "./kit.ts";

export const dental: ShootProduct = {
  id: "dental",
  port: 5181,
  role: "owner",
  importEntity: "patient",
  pages: [
    ["today", "/"],
    ["calendar", "/calendar?day={nextDay}"],
    ["patients", "/patients"],
    ["patient", "/patients/{patient}"],
    ["chart", "/patients/{patient}?tab=chart"],
    ["plans", "/patients/{patient}?tab=plans"],
    ["lab", "/lab"],
    ["stock", "/stock"],
    ["reports", "/reports"],
    ["queue", "/queue"],
    ["inbox", "/messages/{conversation}"],
    ["billing", "/billing"],
    ["invoice", "/billing/{invoice}"],
    ["settings", "/settings/clinic"],
    ["assistant", "/settings/assistant"],
    ["import", "/import/patient"],
    ["public-invoice", "/p/invoice/{invoiceToken}"],
    ["public-rx", "/p/rx/{rxToken}"],
    ["book", "/book"],
    ...sitePages("book"),
    ["site-prices", "/site/prices?tooth=46&add=root,crown&clean"],
    ["site-prices-list", "/site/prices?view=list&clean"],
    ["site-prices-mono", "/site/prices?tooth=46&add=root,crown&theme=mono&clean"],
    ["site-ask-pain", "/site?ask=My%20tooth%20hurts%20when%20I%20drink%20something%20cold&clean"],
    ["site-ask-estimate", "/site/prices?ask=Estimate%20for%20a%20root%20canal%20and%20crown%20on%20tooth%2036&clean"],
    ["site-ask-explain", "/site/prices?ask=What%20is%20a%20root%20canal%3F&clean"],
    ["site-ask-urgent", "/site?ask=My%20face%20is%20swollen%20and%20the%20pain%20is%20severe&clean"],
    ["site-ask-aftercare", "/site?ask=What%20should%20I%20do%20after%20an%20extraction%3F&clean"],
    ["site-ask-price", "/site/prices?ask=How%20much%20is%20a%20crown%3F&theme=mono&clean"],
  ],
  find: `(async () => {
    const j = (p) => fetch('/api' + p).then(r => r.json());
    ${ME_TOKEN}
    const boot = await j('/boot');
    const d = new Date(boot.today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + (d.getUTCDay() === 6 ? 2 : 1));
    const priya = (await j('/r/patient?q=priya')).items[0];
    const patient = priya.id;
    const invoice = (await j('/r/invoice?status=part_paid&limit=1')).items[0]?.id ?? (await j('/r/invoice?limit=1')).items[0].id;
    const view = await j('/billing/invoices/' + invoice);
    const rx = (await j('/r/prescription?limit=1')).items[0].id;
    const rxLink = await j('/dental/prescriptions/' + rx + '/link');
    const conversation = (await j('/conversations')).items.find(c => c.drafts > 0)?.id ?? (await j('/conversations')).items[0].id;
    return { patient, invoice, invoiceToken: view.link.split('/p/invoice/')[1], rxToken: rxLink.link.split('/p/rx/')[1], conversation, nextDay: d.toISOString().slice(0, 10), meToken: await meToken(priya.data.phone) };
  })()`,
};
