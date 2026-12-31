// Every product's entry in the app, and the cores they can run on. The
// router imports this first; shared pages then ask uiOf(product)
// (src/app/registry.ts) for the install's own. Each entry is in its
// product's pages folder (src/pages/<id>/product.tsx); its id must match
// its pack in shared/products/.

import { registerUi } from "./app/registry.ts";
import { clinicUi } from "./pages/clinic/core.tsx";
import { dentalUi } from "./pages/dental/product.tsx";
import { caUi } from "./pages/ca/product.tsx";
import { eventsUi } from "./pages/events/product.tsx";
import { obgynUi } from "./pages/obgyn/product.tsx";
import { danceUi } from "./pages/dance/product.tsx";
import { jewelleryUi } from "./pages/jewellery/product.tsx";
import { studioUi } from "./pages/studio/product.tsx";

registerUi([dentalUi, caUi, eventsUi, obgynUi, danceUi, jewelleryUi, studioUi], [clinicUi]);
