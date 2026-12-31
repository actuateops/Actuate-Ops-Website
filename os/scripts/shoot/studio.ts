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
    // The new-client wizard: step 1 empty, then steps 2 to 4 with a made-up client (?sample=1 works on demo installs only).
    ["onboard-1", "/clients/new"],
    ["onboard-2", "/clients/new?sample=1&step=2"],
    ["onboard-3", "/clients/new?sample=1&step=3"],
    ["onboard-4", "/clients/new?sample=1&step=4"],
    ["playbooks", "/settings/playbooks"],
    ["playbooks-seo", "/settings/playbooks?service=seo"],
    ["playbooks-edit", "/settings/playbooks?service=seo&edit=1"],
  ],
};
