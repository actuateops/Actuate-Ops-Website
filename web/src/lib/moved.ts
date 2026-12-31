// Until December 2026 the site was one long page, so links pointed at its
// sections (/#talk, /#how…). Those sections now live on their own pages; the
// home page sends old links on (pages/index.astro). Anchors that exist on the
// new home page are left alone. Kept tiny: it ships in the home page's JavaScript.
const MOVED: Record<string, string> = {
  talk: "/talk",
  ways: "/how#stages",
  deliverables: "/how#get",
  faq: "/how#questions",
  examples: "/work",
  xray: "/work",
  fits: "/ai-os",
  worth: "/ai-os",
};
/** Where an old home-page anchor lives now, if it moved. */
export const movedAnchor = (hash: string): string | undefined => MOVED[hash];
