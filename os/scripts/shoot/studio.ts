import type { ShootProduct } from "./kit.ts";
// Studio OS: one line per page. Each feature adds its pages (and, when it
// needs records to open, what the finder returns for them).
export const studio: ShootProduct = {
  id: "studio",
  port: 5187,
  role: "owner",
  importEntity: "client",
  pages: [
    ["today", "/"],
    ["queue", "/queue"],
    ["inbox", "/messages"],
    ["billing", "/billing"],
    ["settings", "/settings"],
    ["kit", "/kit"],
    ["kit-panel", "/kit?open=i5"],
    ["kit-bulk", "/kit?select=i2,i6"],
    // Clients and projects (task 5): the demo's ids stay the same across resets.
    ["clients", "/clients"],
    ["client", "/clients/cli_demo_saffron"],
    ["client-contacts", "/clients/cli_demo_saffron/contacts"],
    ["client-details", "/clients/cli_demo_saffron/details"],
    ["projects", "/projects"],
    ["project", "/projects/pro_demo_saffron_web"],
    // The item side panel (task 6), open on each tab.
    ["panel-updates", "/projects/pro_demo_saffron_web?item=ite_demo_saffron_web_2_1"],
    ["panel-files", "/projects/pro_demo_saffron_web?item=ite_demo_saffron_web_2_1&tab=files"],
    ["panel-activity", "/projects/pro_demo_saffron_web?item=ite_demo_saffron_web_2_1&tab=activity"],
    // The board's other views (task 7).
    ["project-kanban", "/projects/pro_demo_saffron_web?view=kanban"],
    ["project-timeline", "/projects/pro_demo_saffron_web?view=timeline"],
    ["project-calendar", "/projects/pro_demo_saffron_web?view=calendar"],
    // The client portal (task 9): its link first (it signs the browser in as the contact, then shows home), then its pages.
    ["portal-link", "/p/studio/link/{portalToken}"],
    ["portal-home", "/p/studio"],
    ["portal-projects", "/p/studio/projects"],
    ["portal-project", "/p/studio/projects/{portalProject}"],
    ["portal-timeline", "/p/studio/projects/{portalProject}?view=timeline"],
    ["portal-step", "/p/studio/projects/{portalProject}#{portalItem}"],
    ["portal-preview", "/p/studio/preview/{portalContact}"],
    ["portal-signed-out", "/p/studio/signed-out"],
    // The new-client wizard: step 1 empty, then steps 2 to 4 with a made-up client (?sample=1 works on demo installs only).
    ["onboard-1", "/clients/new"],
    ["onboard-2", "/clients/new?sample=1&step=2"],
    ["onboard-3", "/clients/new?sample=1&step=3"],
    ["onboard-4", "/clients/new?sample=1&step=4"],
    ["playbooks", "/settings/playbooks"],
    ["playbooks-seo", "/settings/playbooks?service=seo"],
    ["playbooks-edit", "/settings/playbooks?service=seo&edit=1"],
    // Client messages (task 10): the team inbox, a topic with a team-only note and "Seen by", the client page's tab, then the portal's (signed in as Aditi by portal-link above).
    ["threads", "/client-messages"],
    ["threads-topic", "/client-messages/thr_demo_saffron_1"],
    ["threads-client", "/clients/cli_demo_saffron/messages?topic=thr_demo_saffron_1"],
    ["portal-messages", "/p/studio/messages"],
    ["portal-topic", "/p/studio/messages/thr_demo_saffron_1"],
    ["portal-new-topic", "/p/studio/messages/new"],
  ],
  // Records to open: the portal's are Saffron Table's founder, her link from the team's "Copy portal link", the website project and a step waiting on her.
  find: `(async () => {
    const j = (p, o) => fetch('/api' + p, o).then(r => r.json());
    const contact = (await j('/r/contact?q=aditi')).items[0];
    const link = await j('/studio/portal/contacts/' + contact.id + '/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const project = (await j('/r/project?q=website&parent=' + contact.data.client_id)).items[0];
    const item = (await j('/r/item?q=menus&parent=' + project.id)).items[0];
    return { portalContact: contact.id, portalToken: link.link.split('/p/studio/link/')[1], portalProject: project.id, portalItem: item.id };
  })()`,
};
