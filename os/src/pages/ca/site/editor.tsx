// CA OS's own fields in Settings → Website (back office code: it may use
// src/pages/shared/settings-kit.tsx, never the website's src/site/). Shown
// under the shared fields and saved with them (PUT /api/admin/settings/site,
// checked by worker/site.ts caClean): the services and the fees they start
// from. Not built yet: it shows nothing until it is.

import type { SiteEditorProps } from "../../../site/registry.ts";

export function CaSiteEditor(_p: SiteEditorProps) {
  return null;
}
