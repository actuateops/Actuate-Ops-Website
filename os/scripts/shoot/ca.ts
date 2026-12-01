import { ME_TOKEN, sitePages, type ShootProduct } from "./kit.ts";

export const ca: ShootProduct = {
  id: "ca",
  port: 5182,
  role: "partner",
  importEntity: "client",
  pages: [
    ["today", "/"],
    ["clients", "/clients"],
    ["client", "/clients/{client}"],
    ["compliance", "/compliance"],
    ["work", "/work"],
    ["documents", "/documents"],
    ["document", "/documents/{doc}"],
    ["gst", "/gst?client={client}&period={lastMonth}"],
    ["notices", "/notices"],
    ["notice", "/notices/{notice}"],
    ["dsc", "/dsc"],
    ["reports", "/reports"],
    ["queue", "/queue"],
    ["inbox", "/messages/{conversation}"],
    ["billing", "/billing"],
    ["settings", "/settings/firm"],
    ["public-portal", "/p/portal/{portalToken}"],
    ...sitePages("notices"),
    ["site-notice-example", "/site/notices?clean#example"],
    ["site-due-dates", "/site/due-dates?clean"],
    ["site-services", "/site/services?clean"],
    ["site-send", "/site/send?clean"],
  ],
  find: `(async () => {
    ${ME_TOKEN}
    const j = (p, o) => fetch('/api' + p, o).then(r => r.json());
    const boot = await j('/boot');
    const d = new Date(boot.today.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1);
    const client = (await j('/r/client?q=shreeji')).items[0].id;
    const doc = (await j('/r/doc?status=needs_review&parent=' + client)).items[0].id;
    const notice = (await j('/r/notice?q=asmt')).items[0].id;
    const portal = await j('/ca/clients/' + client + '/portal', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const conversation = (await j('/conversations')).items[0].id;
    return { client, doc, notice, lastMonth: d.toISOString().slice(0, 7), portalToken: portal.link.split('/p/portal/')[1], conversation, meToken: await meToken('+919000020001') };
  })()`,
};
