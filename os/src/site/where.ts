// Where the client's public website opens, before any of its code loads
// (src/main.tsx asks these to choose between the website and the back
// office). The website opens at /site/... on any host, for previews and
// demos; at / on its own address (the "host" in Settings → Website, a
// custom domain on the same Worker); and a customer's own page at
// /p/me/<token> on any host. Every other /p/... page is the back office's.

/** The customer's own page: /p/me/<token>. */
export const ME_PATH = /^\/p\/me\/([^/]+)\/?$/;

/** "/site" for the preview address, "" on the website's own address. */
export type SiteBase = "/site" | "";

/** The preview address: /site, /site/prices... */
export const isPreviewPath = (path: string) => path === "/site" || path.startsWith("/site/");

/** Pages that are always the back office's, whatever the host: its public links (invoices, passes, portals) and the API. */
export const isBackOfficePath = (path: string) => (path.startsWith("/p/") && !ME_PATH.test(path)) || path.startsWith("/api/");

/** The address as the owner typed it in Settings ("smileline.in"), and the browser's hostname, compared without "www.". */
export function sameHost(siteHost: string, hostname: string): boolean {
  const norm = (h: string) => h.trim().toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  return !!siteHost && norm(siteHost) === norm(hostname);
}

/**
 * Whether this hostname could be a website's own address at all. A site's
 * host is a domain with a dot and a name ending (the Worker checks it), so
 * localhost and bare IP addresses never are: those skip the check.
 */
export function couldBeSiteHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (!h.includes(".") || h === "localhost" || h.endsWith(".localhost")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.startsWith("[")) return false;
  return true;
}
