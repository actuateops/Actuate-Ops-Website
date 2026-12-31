// The project board's other views (task 7), as tabs beside Table at
// /projects/:id?view=kanban|timeline|calendar: Kanban (a column per status,
// drag or "Move to…" to change it), Timeline (bars from start to due by
// stage, week or month zoom) and Calendar (items on their due dates by
// month). Each reads the board's cached query (projects/data.ts), changes
// items through the same API as the table, and opens an item in the side
// panel with ?item=<id>.
import { lazy, Suspense, type ReactNode } from "react";
import { Skeleton } from "../ui/Skeleton.tsx";
import type { StudioUi } from "../kit.ts";
const KanbanView = lazy(() => import("./KanbanView.tsx").then((m) => ({ default: m.KanbanView })));
const TimelineView = lazy(() => import("./TimelineView.tsx").then((m) => ({ default: m.TimelineView })));
const CalendarView = lazy(() => import("./CalendarView.tsx").then((m) => ({ default: m.CalendarView })));
const loading = (node: ReactNode) => <Suspense fallback={<Skeleton rows={6} label="Loading the view" />}>{node}</Suspense>;
export const viewsUi: StudioUi = {
  id: "views",
  projectViews: [
    { id: "kanban", label: "Kanban", icon: "layers", order: 10, element: (id) => loading(<KanbanView projectId={id} />) },
    { id: "timeline", label: "Timeline", icon: "calendar", order: 20, element: (id) => loading(<TimelineView projectId={id} />) },
    { id: "calendar", label: "Calendar", icon: "calendar", order: 30, element: (id) => loading(<CalendarView projectId={id} />) },
  ],
  help: [
    ["Kanban view", "A project's items in a column for each status. Drag a card to another column to change its status, or use the card's Move to… menu (it works with a keyboard and on phones). Add item in a column adds one with that status. Click a card to open the item."],
    ["Timeline view", "A project's items as bars from their start date to their due date, grouped by stage and coloured by status. The red line is today. Week and Month change the zoom; Today scrolls back to it. Items without dates are listed under the timeline as Unscheduled."],
    ["Calendar view", "A project's items on their due dates, a month at a time, coloured by status. When a day is full, \"+2 more\" lists the rest. Previous, Today and Next change the month; arrow keys move between days."],
  ],
};
