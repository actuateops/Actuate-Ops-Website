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
  ],
};
