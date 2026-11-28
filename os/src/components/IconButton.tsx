import { useEffect, useId, useRef, useState } from "react";
import { Icon, type IconName } from "./Icons.tsx";

/** A square icon button that never changes size, with its label in a
    tooltip that appears after the pointer rests on it (or it's focused
    with the keyboard) for `delay` ms. The label is also its accessible
    name, so screen readers hear it straight away. */
export function IconButton({
  icon,
  label,
  onClick,
  disabled,
  busy,
  variant,
  delay = 2000,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** spins the icon (working) */
  busy?: boolean;
  variant?: "primary";
  delay?: number;
}) {
  const [shown, setShown] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const id = useId();
  const show = (ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShown(true), ms);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    setShown(false);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Escape hides it, as tooltips should
  useEffect(() => {
    if (!shown) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && hide();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [shown]);

  return (
    <span className="icon-tip" onPointerEnter={() => show(delay)} onPointerLeave={hide}>
      <button
        type="button"
        className="button icon-tip__button"
        data-variant={variant}
        aria-label={label}
        aria-describedby={shown ? id : undefined}
        aria-busy={busy || undefined}
        disabled={disabled}
        onClick={() => {
          hide();
          onClick();
        }}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && show(600)}
        onBlur={hide}
      >
        <Icon name={icon} className={busy ? "icon icon--spin" : "icon"} />
      </button>
      {shown && (
        <span className="icon-tip__tip" role="tooltip" id={id}>
          {label}
        </span>
      )}
    </span>
  );
}
