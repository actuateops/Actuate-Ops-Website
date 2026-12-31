// A small floating picker beside the control that opened it. It sits in a
// fixed layer, so a board's scrolling never clips it, and follows its
// anchor when the page scrolls. Focus moves in (to the chosen option);
// Escape, Tab or a click outside closes it, and Escape and Tab put focus
// back on the anchor. Up and down arrows move between its options.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
export function Popover({ anchor, onClose, label, children, width = 240 }: { anchor: RefObject<HTMLElement | null>; onClose: (refocus: boolean) => void; label: string; children: ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      const h = ref.current?.offsetHeight ?? 0;
      if (!a) return;
      const w = Math.min(width, innerWidth - 16);
      const up = innerHeight - a.bottom < h + 12 && a.top > innerHeight - a.bottom;
      setPos({ left: Math.round(Math.min(Math.max(8, a.left + a.width / 2 - w / 2), innerWidth - w - 8)), top: Math.round(up ? Math.max(8, a.top - h - 6) : a.bottom + 6) });
    };
    place();
    addEventListener("resize", place);
    addEventListener("scroll", place, true);
    return () => {
      removeEventListener("resize", place);
      removeEventListener("scroll", place, true);
    };
  }, [anchor, width]);
  useEffect(() => {
    // The chosen option first, else the first option or field.
    const first = ref.current?.querySelector<HTMLElement>('[data-opt][aria-pressed="true"]') ?? ref.current?.querySelector<HTMLElement>("[data-opt], input, button");
    first?.focus({ preventScroll: true });
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !anchor.current?.contains(t)) close.current(false);
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [anchor]);
  // A small form inside (a dates form) instead of a picker's options.
  const hasFields = () => !!ref.current?.querySelector("input, select, textarea");
  const onKey = (e: KeyboardEvent) => {
    // In a form, Tab moves between the fields (and a date's parts) and arrows stay with the field;
    // focus leaving the form closes it (onBlur below).
    if ((e.key === "Tab" && hasFields()) || ((e.key === "ArrowDown" || e.key === "ArrowUp") && (e.target as HTMLElement).matches("input, select, textarea"))) {
      e.stopPropagation();
      return;
    }
    if (e.key === "Escape" || e.key === "Tab") {
      e.preventDefault();
      e.stopPropagation();
      close.current(true);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const opts = [...(ref.current?.querySelectorAll<HTMLElement>("[data-opt]") ?? [])];
      const i = opts.indexOf(document.activeElement as HTMLElement);
      const next = opts[e.key === "ArrowDown" ? Math.min(opts.length - 1, i + 1) : Math.max(0, i - 1)];
      e.preventDefault();
      e.stopPropagation();
      next?.focus();
    }
    // Keys used here never reach the board's arrow-key movement.
    e.stopPropagation();
  };
  return (
    <div
      ref={ref}
      className="st-pop"
      role="dialog"
      aria-label={label}
      style={{ inlineSize: Math.min(width, innerWidth - 16), top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
      onKeyDown={onKey}
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null;
        if (to && hasFields() && !ref.current?.contains(to) && !anchor.current?.contains(to)) close.current(true);
      }}
    >
      {children}
    </div>
  );
}
