import { defineConfig } from "astro/config";

// Static output: every page is a file in dist/, served by Workers static
// assets. The Worker (worker/index.ts) runs only for /api/*.
export default defineConfig({
  // Until suvriti.com is registered this is the intended address; canonical
  // links and the sitemap use it.
  site: "https://suvriti.com",
  output: "static",
  trailingSlash: "never",
  build: { format: "directory" },
  devToolbar: { enabled: false },
});
