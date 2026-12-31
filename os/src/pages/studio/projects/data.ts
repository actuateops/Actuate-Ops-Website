// The project board's data in the app: what /api/studio/projects/:id/board
// sends, and the changes the board makes. Every change shows at once
// (optimistic), is saved, and goes back with a toast if the save fails.
// Other views of the board (Kanban, Timeline, Calendar) read the same
// cached query through useBoard(), so they see every change too.
import { useQueryClient } from "@tanstack/react-query";
import { del, patch, post } from "../../../lib/api.ts";
import { useApi } from "../../../lib/data.ts";
import { useToast } from "../../../components/Toast.tsx";
import type { GroupColour, Priority, Service } from "../../../../shared/products/studio/vocab.ts";
export interface Person {
  id: string;
  name: string;
}
export interface Rights {
  /** Change projects, stages and items. */
  edit: boolean;
  /** Change clients and contacts. */
  clients: boolean;
  /** See fees. */
  billing: boolean;
}
export interface ProjectView {
  id: string;
  client_id: string;
  client_name: string;
  name: string;
  service: Service;
  billing: "one_time" | "monthly";
  status: string;
  start: string;
  due: string;
  fee?: number | null;
  lead: string;
  summary: string;
  internal_note: string;
  progress: number;
  updated_at: string;
}
export interface StageView {
  id: string;
  project_id: string;
  name: string;
  colour: GroupColour;
  order: number;
  client_visible: boolean;
}
export interface ItemView {
  id: string;
  project_id: string;
  stage_id: string;
  title: string;
  status: string;
  priority: Priority;
  owner: string;
  start: string;
  due: string;
  show_client: boolean;
  description: string;
  internal_note: string;
  order: number;
  done_at: string;
  updated_at: string;
}
export interface BoardData {
  project: ProjectView;
  client: { id: string; name: string; colour: GroupColour; status: string };
  stages: StageView[];
  items: ItemView[];
  current_stage: string | null;
  next_due: string;
  people: Person[];
  rights: Rights;
  today: string;
}
export const boardPath = (projectId: string) => `/studio/projects/${projectId}/board`;
/** One project's board (shared and cached between the board's views). */
export const useBoard = (projectId: string) => useApi<BoardData>(boardPath(projectId));
type ItemsAnswer = { item?: ItemView; items?: ItemView[]; progress: number };
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
/** The board's changes, each shown at once and put back if it fails. */
export function useBoardActions(projectId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["api", boardPath(projectId)];
  const base = `/studio/projects/${projectId}`;
  const read = () => qc.getQueryData<BoardData>(key);
  const set = (fn: (b: BoardData) => BoardData) => qc.setQueryData<BoardData>(key, (b) => (b ? fn(b) : b));
  // Other pages' numbers (the Clients board, Today, the Projects board) catch up in the background.
  const others = () => void qc.invalidateQueries({ queryKey: ["api"], predicate: (q) => q.queryKey[1] !== boardPath(projectId) });
  const fresh = (r: ItemsAnswer) => {
    const got = r.items ?? (r.item ? [r.item] : []);
    set((b) => ({ ...b, project: { ...b.project, progress: r.progress }, items: b.items.map((i) => got.find((g) => g.id === i.id) ?? i) }));
    others();
  };
  /** Changes items in place: shown now, saved, put back with a toast if the save fails. */
  async function changeItems(ids: string[], change: Partial<ItemView>, what: string): Promise<boolean> {
    const before = new Map((read()?.items ?? []).filter((i) => ids.includes(i.id)).map((i) => [i.id, i]));
    set((b) => ({ ...b, items: b.items.map((i) => (before.has(i.id) ? { ...i, ...change } : i)) }));
    try {
      fresh(ids.length === 1 ? await patch<ItemsAnswer>(`${base}/items/${ids[0]}`, change) : await post<ItemsAnswer>(`${base}/items/bulk`, { ids, patch: change }));
      return true;
    } catch (e) {
      set((b) => ({ ...b, items: b.items.map((i) => before.get(i.id) ?? i) }));
      toast(`Couldn't ${what}: ${message(e)} The change was undone.`, "error");
      return false;
    }
  }
  return {
    changeItems,
    changeItem: (id: string, change: Partial<ItemView>, what = "save that change") => changeItems([id], change, what),
    /** A new item at the end of its stage: shown at once, then swapped for the saved one. */
    async addItem(stageId: string, title: string, extra: Partial<ItemView> = {}): Promise<ItemView | null> {
      const temp: ItemView = { id: `new-${Date.now()}`, project_id: projectId, stage_id: stageId, title, status: "not_started", priority: "medium", owner: "", start: "", due: "", show_client: false, description: "", internal_note: "", order: 100_000, done_at: "", updated_at: "", ...extra };
      set((b) => ({ ...b, items: [...b.items, temp] }));
      try {
        const r = await post<{ item: ItemView; progress: number }>(`${base}/items`, { stage_id: stageId, title, ...extra });
        set((b) => ({ ...b, project: { ...b.project, progress: r.progress }, items: b.items.map((i) => (i.id === temp.id ? r.item : i)) }));
        others();
        return r.item;
      } catch (e) {
        set((b) => ({ ...b, items: b.items.filter((i) => i.id !== temp.id) }));
        toast(`Couldn't add "${title}": ${message(e)}`, "error");
        return null;
      }
    },
    /** Deletes items (after the page has asked): gone at once, back if it fails. */
    async removeItems(ids: string[]): Promise<boolean> {
      const prev = read()?.items ?? [];
      set((b) => ({ ...b, items: b.items.filter((i) => !ids.includes(i.id)) }));
      try {
        const r = ids.length === 1 ? await del<{ progress: number }>(`${base}/items/${ids[0]}`) : await post<{ progress: number }>(`${base}/items/bulk`, { ids, remove: true });
        set((b) => ({ ...b, project: { ...b.project, progress: r.progress } }));
        others();
        return true;
      } catch (e) {
        set((b) => ({ ...b, items: prev }));
        toast(`Couldn't delete ${ids.length === 1 ? "the item" : "the items"}: ${message(e)} Nothing was deleted.`, "error");
        return false;
      }
    },
    /** A stage's name, colour or visibility. */
    async changeStage(stageId: string, change: Partial<StageView>): Promise<boolean> {
      const before = read()?.stages.find((s) => s.id === stageId);
      set((b) => ({ ...b, stages: b.stages.map((s) => (s.id === stageId ? { ...s, ...change } : s)) }));
      try {
        const r = await patch<{ stage: StageView }>(`${base}/stages/${stageId}`, change);
        set((b) => ({ ...b, stages: b.stages.map((s) => (s.id === stageId ? r.stage : s)) }));
        return true;
      } catch (e) {
        if (before) set((b) => ({ ...b, stages: b.stages.map((s) => (s.id === stageId ? before : s)) }));
        toast(`Couldn't change the stage: ${message(e)} The change was undone.`, "error");
        return false;
      }
    },
    /** Stages in a new order. */
    async orderStages(ids: string[]): Promise<void> {
      const prev = read()?.stages ?? [];
      set((b) => ({ ...b, stages: ids.map((id, i) => ({ ...b.stages.find((s) => s.id === id)!, order: i })) }));
      try {
        const r = await post<{ stages: StageView[] }>(`${base}/stages/order`, { ids });
        set((b) => ({ ...b, stages: r.stages }));
      } catch (e) {
        set((b) => ({ ...b, stages: prev }));
        toast(`Couldn't move the stage: ${message(e)} The order was put back.`, "error");
      }
    },
    /** A new stage at the end (the dialog waits for it, so errors show beside the fields). */
    async addStage(name: string, colour: GroupColour): Promise<StageView> {
      const r = await post<{ stage: StageView }>(`${base}/stages`, { name, colour });
      set((b) => ({ ...b, stages: [...b.stages, r.stage] }));
      return r.stage;
    },
    /** Deletes an empty stage (the dialog waits for it: a stage with items is refused). */
    async removeStage(stageId: string): Promise<void> {
      await del(`${base}/stages/${stageId}`);
      set((b) => ({ ...b, stages: b.stages.filter((s) => s.id !== stageId) }));
    },
    /** The project's own fields (its name, status, dates). */
    async changeProject(change: Partial<ProjectView>, what = "save that change"): Promise<boolean> {
      const before = read()?.project;
      set((b) => ({ ...b, project: { ...b.project, ...change } }));
      try {
        const r = await patch<{ project: ProjectView }>(`/studio/projects/${projectId}`, change);
        set((b) => ({ ...b, project: { ...b.project, ...r.project } }));
        others();
        return true;
      } catch (e) {
        if (before) set((b) => ({ ...b, project: before }));
        toast(`Couldn't ${what}: ${message(e)} The change was undone.`, "error");
        return false;
      }
    },
  };
}
export type BoardActions = ReturnType<typeof useBoardActions>;
