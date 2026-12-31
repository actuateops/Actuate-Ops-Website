// The client portal app (/p/studio/*), outside the back office's frame:
//   /p/studio/link/<token>          opens the link, then the address becomes /p/studio
//   /p/studio/signed-out            where Sign out lands
//   /p/studio/preview/<contactId>/  View as client, read-only, for the team
//   /p/studio/...                   the portal's pages: its own (Home, Projects, a project)
//                                   and each feature's (STUDIO_UI's `portal` pages)
// Signed out (a 401 from the API) shows the signed-out page in place.
import { useEffect, type ReactNode } from "react";
import { Route, Routes, useParams } from "react-router";
import { themeVars } from "../../../app/boot.tsx";
import { Loading } from "../../../components/ui.tsx";
import { STUDIO_UI } from "../features.ts";
import type { PortalPage } from "../kit.ts";
import { isSignedOut, PortalContext, usePortalQuery, type PortalMe } from "./api.ts";
import { LinkPage } from "./LinkPage.tsx";
import { PortalShell } from "./Shell.tsx";
import { SignedOut } from "./SignedOut.tsx";
import { Home } from "./Home.tsx";
import { Projects } from "./Projects.tsx";
import { ProjectPage } from "./Project.tsx";
import "../ui/index.ts";
import "./portal.css";
/** The portal's own pages, then the features'. Tabs show in `order`. */
export function portalPages(): PortalPage[] {
  return [
    { path: "", element: <Home />, tab: { label: "Home", icon: "home", order: 0 } },
    { path: "projects", element: <Projects />, tab: { label: "Projects", icon: "briefcase", order: 10 } },
    { path: "projects/:id", element: <ProjectPage /> },
    ...STUDIO_UI.flatMap((f) => f.portal ?? []),
  ];
}
/** Pages a portal shouldn't leak: no referrer from its links, and never in search engines. */
function usePrivatePage() {
  useEffect(() => {
    const added: HTMLMetaElement[] = [];
    for (const [name, content] of [
      ["referrer", "no-referrer"],
      ["robots", "noindex, nofollow"],
    ] as const) {
      const m = document.createElement("meta");
      m.name = name;
      m.content = content;
      document.head.appendChild(m);
      added.push(m);
    }
    return () => added.forEach((m) => m.remove());
  }, []);
}
export function PortalApp() {
  usePrivatePage();
  return (
    <Routes>
      <Route path="link/:token" element={<LinkPage />} />
      <Route path="signed-out" element={<SignedOut why="left" />} />
      <Route path="preview/:contactId/*" element={<Preview />} />
      <Route path="*" element={<Signed base="/p/studio" preview={null} />} />
    </Routes>
  );
}
function Preview() {
  const { contactId = "" } = useParams();
  return <Signed base={`/p/studio/preview/${contactId}`} preview={contactId} />;
}
/** The signed-in portal: GET /me first, then the shell and its pages. */
function Signed({ base, preview }: { base: string; preview: string | null }) {
  const me = usePortalQuery<PortalMe>("/me", preview);
  useEffect(() => {
    if (!me.data) return;
    for (const [k, v] of Object.entries(themeVars(me.data.brand.colour))) document.documentElement.style.setProperty(k, v);
  }, [me.data]);
  if (me.isLoading) return <Frame><Loading label="Opening your portal" /></Frame>;
  if (!me.data) {
    if (preview) return <SignedOut why="preview" message={me.error?.message} />;
    return isSignedOut(me.error) ? <SignedOut why="signed_out" /> : <SignedOut why="error" message={me.error?.message} />;
  }
  const pages = portalPages();
  return (
    <PortalContext.Provider value={{ base, preview, me: me.data }}>
      <PortalShell pages={pages}>
        <Routes>
          {pages.map((p) => (
            <Route key={p.path} path={p.path || undefined} index={p.path === ""} element={p.element} />
          ))}
          <Route path="*" element={<NotHere />} />
        </Routes>
      </PortalShell>
    </PortalContext.Provider>
  );
}
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="portal pt-bare">
      <main className="pt-bare__main">{children}</main>
    </div>
  );
}
function NotHere() {
  return (
    <section className="pt-page">
      <h1 tabIndex={-1}>This page isn't in your portal</h1>
      <p className="pt-lead">The address may be out of date. Use the tabs to find your way.</p>
    </section>
  );
}
