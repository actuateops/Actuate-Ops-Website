import { defineConfig } from "astro/config";

// Static output: every page is a file in dist/, served by Workers static
// assets. The Worker (worker/index.ts) runs only for /api/*.
export default defineConfig({
  // Until actuateops.com is registered this is the intended address; canonical
  // links and the sitemap use it.
  site: "https://actuateops.com",
  output: "static",
  trailingSlash: "never",
  build: { format: "directory" },
  devToolbar: { enabled: false },
  // Content-Security-Policy, written into each page as a <meta> tag with
  // hashes for Astro's own inline scripts and styles. Only this site and
  // Cloudflare Turnstile (the forms' bot check) may run scripts or frames.
  // Inline style attributes (CSS custom properties like --i) are allowed;
  // they can't run code. frame-ancestors is set in public/_headers, since a
  // <meta> policy can't carry it.
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "frame-src https://challenges.cloudflare.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
      scriptDirective: { resources: ["'self'", "https://challenges.cloudflare.com"] },
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: "attribute" }] },
    },
  },
});
