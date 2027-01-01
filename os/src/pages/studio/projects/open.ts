// Opening an item's side panel. The panel lives on the project page and
// follows the address: /projects/:id?item=<itemId>[&tab=files|activity],
// so an open item can be linked and survives a reload. Any board view
// (Table, Kanban, Timeline, Calendar) opens it with useOpenItem()(id).
import { useCallback } from "react";
import { useSearchParams } from "react-router";
export const ITEM_PARAM = "item";
export const TAB_PARAM = "tab";
export type PanelTab = "updates" | "files" | "activity";
/** The address of an item's panel on its project page. */
export const itemHref = (projectId: string, itemId: string, tab?: PanelTab) => `/projects/${projectId}?${ITEM_PARAM}=${encodeURIComponent(itemId)}${tab && tab !== "updates" ? `&${TAB_PARAM}=${tab}` : ""}`;
/** Opens an item's panel (a new history entry, so Back closes it); null closes it. */
export function useOpenItem(): (id: string | null) => void {
  const [, setParams] = useSearchParams();
  return useCallback(
    (id: string | null) =>
      setParams(
        (cur) => {
          const n = new URLSearchParams(cur);
          n.delete(TAB_PARAM);
          if (id) n.set(ITEM_PARAM, id);
          else n.delete(ITEM_PARAM);
          return n;
        },
        { replace: !id },
      ),
    [setParams],
  );
}
