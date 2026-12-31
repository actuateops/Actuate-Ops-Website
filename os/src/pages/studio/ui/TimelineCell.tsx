// A start-to-end pill, "3 – 17 Jan": the part of the time that's behind us
// is filled with the group's colour, the rest is grey. The words are drawn
// twice (dark on grey, white on the fill, clipped where the fill ends), so
// both parts stay readable.
import type { CSSProperties } from "react";
import { GROUP_SHADES } from "../../../../shared/products/studio/colours.ts";
import type { GroupColour } from "../../../../shared/products/studio/vocab.ts";
import { daysBetween, timelineDays, timelineLabel, timelineShare } from "./logic.ts";
export function TimelineCell({ start, end, today, done = false, colour = "blue" }: { start: string | null | undefined; end: string | null | undefined; today: string; done?: boolean; colour?: GroupColour }) {
  if (!start || !end) return <span className="st-timeline st-timeline--none">No dates</span>;
  const [a, b] = start <= end ? [start, end] : [end, start];
  const share = timelineShare(a, b, today, done);
  const days = timelineDays(a, b);
  const gone = Math.min(days, Math.max(0, daysBetween(a, today) + 1));
  const words = timelineLabel(a, b);
  const said = done ? "done" : today < a ? `starts in ${daysBetween(today, a)} ${daysBetween(today, a) === 1 ? "day" : "days"}` : `${gone} of ${days} days gone`;
  const pct = `${Math.round(share * 1000) / 10}%`;
  return (
    <span className="st-timeline" style={{ "--tl-fill": GROUP_SHADES[colour].title, "--tl-share": pct } as CSSProperties} title={`${words}: ${said}`}>
      <span className="st-timeline__words" aria-hidden="true">
        {words}
      </span>
      <span className="st-timeline__done" aria-hidden="true">
        <span className="st-timeline__words">{words}</span>
      </span>
      <span className="sr-only">
        {words}, {said}
      </span>
    </span>
  );
}
