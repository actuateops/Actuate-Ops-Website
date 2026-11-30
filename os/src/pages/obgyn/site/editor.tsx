// OB/GYN OS's own fields in Settings → Website (back office code: it may use
// src/pages/shared/settings-kit.tsx, never the website's src/site/). Shown
// under the shared fields and saved with them (PUT /api/admin/settings/site):
// the scans, tests and visits in plain words (obgyn_explain). Not built
// yet: it shows nothing until it is.

import type { SiteEditorProps } from "../../../site/registry.ts";

export function ObgynSiteEditor(_p: SiteEditorProps) {
  return null;
}
