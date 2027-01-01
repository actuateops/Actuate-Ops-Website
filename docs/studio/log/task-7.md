## Task 7: the board's other views (slot c, studio/task-7)
Started 02:47, finished 03:12 (1 January). Status: done.

Task 8b's log was written first, from its code (`docs/studio/log/task-8b.md`).

- Built: a new app feature `os/src/pages/studio/views/` (`viewsUi`, one entry in `src/pages/studio/features.ts`), adding three `projectViews` beside Table on the project page, at `?view=kanban|timeline|calendar`. Each view is lazy-loaded with its own skeleton. Each reads the board through `useBoard()` and changes items through `useBoardActions()` from `projects/data.ts`: imported, not edited. Changes use the table's API (`PATCH /api/studio/projects/:id/items/:item`, `POST /:id/items`). Clicking an item links to the same page with `?item=<id>`, keeping `view`, for the side panel to read.
  - **Kanban** (`KanbanView.tsx`):
    - a column per item status, with a header in the status colour, its words and a count;
    - cards with stage chip, title, owner avatar (or "No owner yet"), due date (red with a flag when overdue, from the kit's DateCell) and an eye for "Shown to client";
    - native drag and drop between columns changes the status. The change shows at once; if the save fails it goes back with a toast ("Couldn't move "…" to Stuck: … The change was undone.");
    - "Move to…" on each card opens the kit's Popover with the statuses (arrow keys, Escape). Focus follows the moved card to its new column, and a status line announces the move;
    - "Add item" per column (title and stage, defaulting to the stage the project is in now) creates the item with that column's status;
    - arrow keys move between cards; Enter opens one;
    - on phones the columns scroll inside the board with snap (84% wide, the next one peeking), with a "Swipe sideways" hint. The page itself never scrolls sideways.
  - **Timeline** (`TimelineView.tsx`):
    - rows grouped by stage (strip and title colour) on a sticky left column, with each item's status words and dates;
    - a day grid that scrolls both ways, with sticky month, week and (in Week zoom) day headers, and weekends shaded;
    - bars from start to due in the status colour, labelled inside, or after the bar when it's too short. Labels stay in view while scrolling;
    - a red Today line; Week and Month zoom (aria-pressed); "Today" scrolls back to it (smooth only without reduced motion);
    - up and down arrows move between items, left and right scroll a week;
    - "Unscheduled" lists items with no dates.
  - **Calendar** (`CalendarView.tsx`):
    - a month table from Monday, with chips on due dates in status colours (an overdue chip has a red edge) and "+N more" past 3 a day (a Popover with all of them);
    - Previous, Today and Next;
    - arrow keys move between days (roving tabindex), Home and End go to the week's ends, Page Up and Page Down change the month, Enter goes to the day's first item;
    - on phones the days show dots, with a "Due in <month>" list under the grid.
  - **Every view:** the status Legend underneath; an empty state that says what to do next with a button ("Add an item", or "Open the Table view"); "Nothing is due in <month>" offers "Go to <nearest month with items>". Visible focus rings; motion only under `prefers-reduced-motion: no-preference`.
  - **Pure layout** (`layout.ts`): `timelineLayout(items, stages, today, zoom)` gives the range, the month and week heads, day ticks, the bars by stage, `todayX` and the unscheduled items. `monthGrid(month, today)`, `placeOnDays(grid, items, room)`, plus date helpers (`addDays`, `weekdayOf`, `mondayOf`, `sundayOf`, `isLeap`, `shiftMonth`).
  - Help entries for the three views; styles in `views.css`, Studio scope only.
- Tests: `test/studio/views.test.ts`, 18 unit tests (spans, one-date items, swapped dates, grouping, unscheduled, the Today line at both zooms, zoom ranges, month and week heads, the range stretching to today; month grids from Monday, month edges, four- and six-week months, leap years 2000, 2028 and 2100, items per day with "+N more"). Full run 34 files / 557 tests: 556 passed. The one failure is the known `jewellery-marketing` "honours STOP at once…" (it fails between 00:00 and 05:30 IST). `npm run check` passed.
- Also checked in a real browser with a throwaway CDP script (not committed), 34 checks, all passing: Move to… by keyboard; focus follows the card; drag and drop saves; a failed PATCH rolls back with a toast; Add item gets the column's status (then deleted again); Escape closes the add form; arrow keys in all three views; Enter and bar clicks open `?item=`; Month zoom; Today in view; month changes; no console errors. The demo data was left as it was.
- Screens: `project-kanban`, `project-timeline` and `project-calendar` (in `scripts/shoot/studio.ts`), desktop and phone (`--full`). Fixed after looking:
  - the Kanban made the page scroll sideways (screen-reader text escaped the scroller);
  - calendar chips spilled into the next day;
  - month and bar labels hid under the sticky column;
  - stage counts and agenda rows wrapped on phones.
  The last shoot found no problems.
- Shared changes: none. `src/pages/studio/projects/` and the kit weren't touched.
- Decisions to review:
  - Calendar chips and timeline bars show the title on the status colour. The status words are in the screen-reader text, the hover title, the timeline's left column and the Legend, not printed on each chip.
  - Week zoom is the default (36 px a day; Month is 12 px). The range always includes today.
  - Kanban columns are the six item statuses in their set order, and cards are sorted by stage, then board order. Dropping doesn't reorder within a column.
  - "Add item" in a column defaults to the stage the project is in now.
- Questions for the morning: none.
- Not done:
  - the views have no filters (person, status, search), which the Table has;
  - the timeline's bars can't be dragged to change dates (open the item instead);
  - the calendar's "+N more" and the empty states aren't in the screenshots, because the demo project fills them (they're covered by the unit tests and the code).
