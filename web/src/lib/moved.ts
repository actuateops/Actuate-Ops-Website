// Until December 2026 the site was one long page, so links pointed at its
// sections (/#talk, /#how…). Each section now lives on a chapter page; the
// home page sends old links on (pages/index.astro). Kept tiny: it ships in
// the home page's JavaScript.

const MOVED: Record<string, string> = {
  talk: "/talk",
  how: "/how",
  ways: "/how#ways",
  deliverables: "/how#deliverables",
  faq: "/how#how-faq",
  examples: "/examples",
  xray: "/examples#xray",
  about: "/about",
  fits: "/for#fits",
  worth: "/for#worth",
};

/** Where an old home-page anchor lives now, if it moved. */
export const movedAnchor = (hash: string): string | undefined => MOVED[hash];
