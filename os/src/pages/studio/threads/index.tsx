// Client messages in the app: the team's inbox (/client-messages, behind
// the Client messages module), a Messages tab on each client's page, and
// the portal's Messages tab with its topics, a topic and "Start a new
// topic" (/p/studio/messages...).
import { lazy, Suspense, type ReactNode } from "react";
import { page } from "../../../app/page.tsx";
import { ModuleGuard } from "../../../app/Guard.tsx";
import type { StudioUi } from "../kit.ts";
const TeamPage = lazy(() => import("./TeamMessages.tsx").then((m) => ({ default: m.ClientMessagesPage })));
const TeamTab = lazy(() => import("./TeamMessages.tsx").then((m) => ({ default: m.ClientMessagesTab })));
const PortalList = lazy(() => import("./PortalMessages.tsx").then((m) => ({ default: m.PortalMessages })));
const PortalTopic = lazy(() => import("./PortalMessages.tsx").then((m) => ({ default: m.PortalConversation })));
const PortalNew = lazy(() => import("./PortalMessages.tsx").then((m) => ({ default: m.PortalNewTopic })));
const guarded = (node: ReactNode) => page(<ModuleGuard module="threads">{node}</ModuleGuard>);
const lazily = (node: ReactNode) => <Suspense fallback={null}>{node}</Suspense>;
export const threadsUi: StudioUi = {
  id: "threads",
  routes: [
    { path: "client-messages", element: guarded(<TeamPage />) },
    { path: "client-messages/:id", element: guarded(<TeamPage />) },
  ],
  clientTabs: [{ id: "messages", label: "Messages", order: 15, module: "threads", element: (clientId) => lazily(<TeamTab clientId={clientId} />) }],
  portal: [
    { path: "messages", element: lazily(<PortalList />), tab: { label: "Messages", icon: "chat", order: 20 } },
    { path: "messages/new", element: lazily(<PortalNew />) },
    { path: "messages/:id", element: lazily(<PortalTopic />) },
  ],
  links: { thread: (id) => `/client-messages/${id}` },
  help: [
    ["Client messages", "One place for every conversation with your clients. Each topic is with one client and can be about one project. Clients write from their portal; you reply here, and the people in the conversation are told. Unread topics are at the top, and a client's new message also shows in Needs a person until someone replies or opens it."],
    ["Team-only notes", "In any topic, switch the reply box to Team-only note to talk it over with your team. The client never sees these notes and isn't told about them. A team-only topic is a whole conversation the client never sees."],
    ["Seen by", "Under the last message the client can see, Seen by shows who has read it since, and when."],
  ],
};
