// Dance OS's own fields in Settings → Website (back office code: it may use
// src/pages/shared/settings-kit.tsx, never the website's src/site/). Shown
// under the shared fields and saved with them (PUT /api/admin/settings/site):
// what to wear and bring, and the studio's rules (site.dance). Not built
// yet: it shows nothing until it is.

import type { SiteEditorProps } from "../../../site/registry.ts";

export function DanceSiteEditor(_p: SiteEditorProps) {
  return null;
}
