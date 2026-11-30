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
    ...sitePages("visit"),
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
