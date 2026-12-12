// Two prototype shells for the site's structure, built side by side so they
// can be compared on real content before one is chosen:
//
//   /c  "Chapters": a short home page and one page per chapter, a header that
//       never hides, a section bar that fills in as you scroll, and smooth
//       page-to-page transitions.
//   /d  "App": a fixed sidebar (a tab bar on phones), and each chapter's
//       sections shown one at a time, like screens in an app.
//
// The section components still link to the single home page ("/#talk").
// rewriteHref maps those links onto the prototype's own pages at build time
// (src/middleware.ts), so the components don't need to know which shell
// they're in.

export const SHELLS = ["c", "d"] as const;
export type ShellId = (typeof SHELLS)[number];
export type Shell = "classic" | "chapters" | "app";

export const SHELL_OF: Record<ShellId, Shell> = { c: "chapters", d: "app" };

/** The shell's address prefix, e.g. "/c". */
export const prefixOf = (id: ShellId) => `/${id}`;

/** Where a home-page anchor lives once the content is split into chapters. */
const ANCHORS: Record<string, string> = {
  talk: "/talk",
  how: "/how",
  ways: "/how#ways",
  deliverables: "/how#deliverables",
  faq: "/how#how-faq",
  examples: "/examples",
  xray: "/examples#xray",
  about: "/about",
  fits: "/for",
  worth: "/for#worth",
};

/** getStaticPaths for a page that exists in every prototype. */
export const shellPaths = () => SHELLS.map((shell) => ({ params: { shell } }));

export interface SectionLink {
  id: string;
  label: string;
}

/**
 * Props for the i-th Room on a page with these sections. In the app shell,
 * where sections show one at a time, each room also offers the next one.
 */
export const roomProps = (sections: SectionLink[], i: number, shell: ShellId) => {
  const next = sections[i + 1];
  return {
    id: sections[i]!.id,
    n: i + 1,
    of: sections.length,
    next: shell === "d" && next ? next : undefined,
    tone: (i % 2 === 0 ? "paper" : "grid") as "paper" | "grid",
  };
};

/** Map a root-relative link from the one-page site onto a prototype's pages. */
export function rewriteHref(href: string, prefix: string): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const hashAt = href.indexOf("#");
  const beforeHash = hashAt === -1 ? href : href.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : href.slice(hashAt + 1);
  const queryAt = beforeHash.indexOf("?");
  const path = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt);
  const query = queryAt === -1 ? "" : beforeHash.slice(queryAt);

  if (path === "/") {
    const moved = hash ? ANCHORS[hash] : undefined;
    if (moved) {
      const [p, h] = moved.split("#") as [string, string | undefined];
      return `${prefix}${p}${query}${h ? `#${h}` : ""}`;
    }
    return `${prefix}${query}${hash ? `#${hash}` : ""}`;
  }
  if (/^\/(for|examples)(\/|$)/.test(path)) return `${prefix}${href}`;
  return href;
}
