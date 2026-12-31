// A board group's head: the collapse chevron, the title in the group's
// colour and how many items it holds. The 6 px strip runs down the group
// beside it (BoardTable draws it from the same colour).
import type { CSSProperties, ReactNode } from "react";
import { Icon } from "../../../components/Icons.tsx";
import { GROUP_SHADES } from "../../../../shared/products/studio/colours.ts";
import type { GroupColour } from "../../../../shared/products/studio/vocab.ts";
export function GroupHeader({ title, colour, count, collapsed = false, onToggle, controls, noun = ["item", "items"], level = 2, children }: { title: string; colour: GroupColour; count: number; collapsed?: boolean; onToggle?: () => void; controls?: string; noun?: [string, string]; /** Its heading level: 2 on a board page, deeper when the board sits under other headings. */ level?: 2 | 3 | 4; children?: ReactNode }) {
  const shade = GROUP_SHADES[colour];
  const H = `h${level}` as "h2" | "h3" | "h4";
  return (
    <div className="st-ghead" style={{ "--g-strip": shade.strip, "--g-title": shade.title } as CSSProperties}>
      {onToggle && (
        <button type="button" className="st-ghead__toggle" aria-expanded={!collapsed} aria-controls={controls} aria-label={`${collapsed ? "Show" : "Hide"} ${title}`} onClick={onToggle}>
          <Icon name="chevronDown" />
        </button>
      )}
      <H className="st-ghead__title">{title}</H>
      <span className="st-ghead__count">
        {count} {count === 1 ? noun[0] : noun[1]}
      </span>
      {children}
    </div>
  );
}
