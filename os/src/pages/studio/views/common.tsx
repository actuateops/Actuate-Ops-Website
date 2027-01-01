// What the board's Kanban, Timeline and Calendar views share: waiting for
// the board, links that open an item in the side panel (?item=<id> on the
// same page, which the panel reads), status colours and words, the stage
// chip, the "Shown to client" mark, arrow-key movement between items, and
// the footer with the status legend.
import type { CSSProperties, ReactNode } from "react";
import { useSearchParams } from "react-router";
import { ErrorNote } from "../../../components/ui.tsx";
import { Icon } from "../../../components/Icons.tsx";
import { ITEM_STATUSES } from "../../../../shared/products/studio/entities/projects.ts";
import { GROUP_SHADES, STATUS_FILLS } from "../../../../shared/products/studio/colours.ts";
import type { GroupColour } from "../../../../shared/products/studio/vocab.ts";
import { Legend, Skeleton } from "../ui/index.ts";
import type { useBoard, ItemView, StageView } from "../projects/data.ts";
import "./views.css";
export const statusOf = (value: string) => ITEM_STATUSES.find((s) => s.value === value) ?? ITEM_STATUSES[0]!;
export const fillOf = (value: string) => STATUS_FILLS[statusOf(value).colour];
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** The board's own order: stage by stage, then each stage's item order. */
export function boardOrder(stages: readonly StageView[]) {
  const rank = new Map([...stages].sort((a, b) => a.order - b.order).map((s, i) => [s.id, i]));
  return (a: ItemView, b: ItemView) => (rank.get(a.stage_id) ?? 1e6) - (rank.get(b.stage_id) ?? 1e6) || a.order - b.order;
}
/** A link to the same page with ?item=<id>: the item side panel opens on it. Other parameters (the view) stay. */
export function useItemHref() {
  const [params] = useSearchParams();
  return (id: string) => {
    const next = new URLSearchParams(params);
    next.set("item", id);
    return `?${next}`;
  };
}
/** While the board loads, or if it fails. */
export function Waiting({ board }: { board: ReturnType<typeof useBoard> }) {
  return board.error ? <ErrorNote error={board.error} retry={() => void board.refetch()} /> : <Skeleton rows={6} label="Loading the board" />;
}
/** The item's stage: a dot in the stage's colour and its name in the stage's darker shade. */
export function StageChip({ name, colour }: { name: string; colour: GroupColour }) {
  const shade = GROUP_SHADES[colour] ?? GROUP_SHADES.grey;
  return (
    <span className="sv-stage" style={{ "--sv-strip": shade.strip, color: shade.title } as CSSProperties}>
      <span className="sr-only">Stage: </span>
      {name}
    </span>
  );
}
/** The item is in the client's portal. */
export function ShownMark() {
  return (
    <span className="sv-shown" title="Shown to client">
      <Icon name="eye" />
      <span className="sr-only">Shown to client</span>
    </span>
  );
}
/** A status's words on its colour. */
export function StatusTag({ value }: { value: string }) {
  const s = statusOf(value);
  const f = STATUS_FILLS[s.colour];
  return (
    <span className="sv-tag" style={{ background: f.fill, color: f.text }}>
      {s.label}
    </span>
  );
}
/**
 * Arrow keys between a view's items, each marked data-nav with its column
 * (data-x) and place in it (data-y): up and down within a column, left and
 * right to the nearest place in the next column that has any. True when
 * focus moved.
 */
export function arrowMove(root: HTMLElement | null, from: HTMLElement, key: string): boolean {
  if (!root) return false;
  const all = [...root.querySelectorAll<HTMLElement>("[data-nav]")];
  const pos = (el: HTMLElement) => [Number(el.dataset.x), Number(el.dataset.y)] as const;
  const [x, y] = pos(from);
  const column = (cx: number) => all.filter((el) => pos(el)[0] === cx).sort((a, b) => pos(a)[1] - pos(b)[1]);
  let to: HTMLElement | undefined;
  if (key === "ArrowUp" || key === "ArrowDown") {
    const col = column(x);
    to = col[col.indexOf(from) + (key === "ArrowUp" ? -1 : 1)];
  } else if (key === "ArrowLeft" || key === "ArrowRight") {
    const xs = [...new Set(all.map((el) => pos(el)[0]))].sort((a, b) => a - b);
    const nx = key === "ArrowLeft" ? xs.filter((v) => v < x).at(-1) : xs.find((v) => v > x);
    if (nx === undefined) return false;
    const col = column(nx);
    to = col.reduce<HTMLElement | undefined>((best, el) => (!best || Math.abs(pos(el)[1] - y) < Math.abs(pos(best)[1] - y) ? el : best), undefined);
  } else if (key === "Home" || key === "End") {
    const col = column(x);
    to = key === "Home" ? col[0] : col.at(-1);
  }
  if (!to || to === from) return false;
  to.focus();
  return true;
}
/** Under every view: what the status colours mean, and anything else the view adds. */
export function Under({ children }: { children?: ReactNode }) {
  return (
    <div className="sv-under">
      {children}
      <Legend options={ITEM_STATUSES} title="What the status colours mean" />
    </div>
  );
}
