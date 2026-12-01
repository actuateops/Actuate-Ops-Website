import { ME_TOKEN, sitePages, type ShootProduct } from "./kit.ts";

export const events: ShootProduct = {
  id: "events",
  port: 5183,
  role: "owner",
  importEntity: "vendor",
  pages: [
    ["today", "/"],
    ["enquiries", "/enquiries"],
    ["enquiry", "/enquiries/{enquiry}"],
    ["proposals", "/proposals"],
    ["proposal", "/proposals/{proposal}"],
    ["events", "/events"],
    ["event", "/events/{wedding}"],
    ["guests", "/events/{wedding}?tab=guests"],
    ["money", "/events/{wedding}?tab=money"],
    ["vendors", "/vendors"],
    ["checkin", "/checkin/{engagement}"],
    ["reports", "/reports"],
    ["queue", "/queue"],
    ["inbox", "/messages/{conversation}"],
    ["billing", "/billing"],
    ["public-proposal", "/p/proposal/{proposalToken}"],
    ["public-pass", "/p/pass/{passToken}"],
    ["enquire", "/enquire"],
    ...sitePages("questions"),
    // The website's own screens.
    ["site-plan", "/site/plan?clean"],
    ["site-dates", "/site/dates?clean"],
    ["site-budget", "/site/budget?clean"],
    ["site-ideas", "/site/ideas?clean"],
    ["site-portfolio", "/site/portfolio?clean"],
  ],
  find: `(async () => {
    ${ME_TOKEN}
    const j = (p) => fetch('/api' + p).then(r => r.json());
    const enquiry = (await j('/r/enquiry?status=proposal&limit=1')).items[0].id;
    const proposal = (await j('/r/proposal?status=accepted&q=ishita')).items[0].id;
    const sent = (await j('/r/proposal?status=sent&limit=1')).items[0].id;
    const pv = await j('/events/proposals/' + sent);
    const wedding = (await j('/r/event?q=ishita')).items[0].id;
    const engagement = (await j('/r/event?q=engagement')).items[0].id;
    const guest = (await j('/r/guest?parent=' + wedding + '&status=yes&limit=1')).items[0].id;
    const pass = await j('/events/guests/' + guest + '/pass');
    const conversation = (await j('/conversations')).items[0].id;
    return { enquiry, proposal, proposalToken: pv.link.split('/p/proposal/')[1], wedding, engagement, passToken: pass.link.split('/p/pass/')[1], conversation, meToken: await meToken('+919000030001') };
  })()`,
};
