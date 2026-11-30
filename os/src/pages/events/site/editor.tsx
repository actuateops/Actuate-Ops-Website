// Event OS's own fields in Settings → Website (back office code: it may use
// src/pages/shared/settings-kit.tsx, never the website's src/site/). Shown
// under the shared fields and saved with them (PUT /api/admin/settings/site,
// checked by worker/site.ts eventsClean): past events with their photos,
// idea themes and the cities served. Not built yet: it shows nothing until
// it is.

import type { SiteEditorProps } from "../../../site/registry.ts";

export function EventsSiteEditor(_p: SiteEditorProps) {
  return null;
}
