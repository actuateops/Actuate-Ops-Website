// A media query's answer that follows the window: the board turns into
// cards on phones (under 700 px) without rendering both.
import { useSyncExternalStore } from "react";
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (on) => {
      const m = matchMedia(query);
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}
/** Phones: the width under which boards become stacked cards. */
export const PHONE = "(max-width: 699.98px)";
