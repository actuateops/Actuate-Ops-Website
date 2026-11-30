// Jewellery OS's own fields in Settings → Website (back office code: it may
// use src/pages/shared/settings-kit.tsx, never the website's src/site/).
// Shown under the shared fields and saved with them (PUT
// /api/admin/settings/site): the care tips (jewellery_care) and the line
// under the ring size guide (ring_note). Not built yet: it shows nothing
// until it is.

import type { SiteEditorProps } from "../../../site/registry.ts";

export function JewellerySiteEditor(_p: SiteEditorProps) {
  return null;
}
