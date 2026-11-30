// Which app this page is. The client's public website (src/site/) opens at
// /site/... on any address, customers' own pages at /p/me/..., and the
// whole website at / on its own address (Settings → Website, "Its own
// address"). Every other page is the back office (src/app/), with its
// public links (invoices, passes, portals). Each loads only its own code
// and styles, so visitors never download the back office and the back
// office never downloads the website.

import { couldBeSiteHost, isBackOfficePath, isPreviewPath, ME_PATH, sameHost, type SiteBase } from "./site/where.ts";

const root = document.getElementById("root")!;
const path = location.pathname;

/** The website's content: fetched straight away, so it arrives with the website's code rather than after it. */
const fetchSite = (): Promise<unknown> =>
  fetch("/api/public/site", { headers: { accept: "application/json" }, credentials: "same-origin" })
    .then((r) => (r.ok ? (r.json() as Promise<unknown>) : null))
    .catch(() => null);

const failed = () => {
  root.textContent = "This page couldn't load. Check the connection, then reload the page.";
};
// A customer's page links to the website wherever it is on this address ("auto": worked out from the site's host).
const website = (base: SiteBase | "auto", site: Promise<unknown>) =>
  void import("./site/start.tsx").then((m) => m.startSite(root, { base, site }), failed);
const backOffice = () => void import("./app/start.tsx").then((m) => m.startBackOffice(root), failed);

if (isPreviewPath(path)) website("/site", fetchSite());
else if (ME_PATH.test(path)) website("auto", fetchSite());
else if (isBackOfficePath(path) || !couldBeSiteHost(location.hostname)) backOffice();
else {
  // An address that could be the website's own: it is when the site says so.
  const site = fetchSite();
  void site.then((s) => {
    const host = (s as { site?: { host?: unknown } } | null)?.site?.host;
    if (typeof host === "string" && sameHost(host, location.hostname)) website("", site);
    else backOffice();
  });
}
