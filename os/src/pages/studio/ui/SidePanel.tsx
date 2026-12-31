// An item's side panel: it slides in from the right (600 px; the whole
// screen on phones) over a dimmed page. It's a modal dialog: focus moves
// in and stays inside, Tab wraps around, Escape or a click on the dimmed
// page closes it, and focus goes back where it was. Tabs (Updates, Files,
// Activity) sit under the title. `head` goes between the title and the
// tabs: usually a <dl className="st-panel__fields"> of the item's fields.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "../../../components/Icons.tsx";
import { Tabs, type TabDef } from "../../../components/Tabs.tsx";
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
export function SidePanel({ open, onClose, title, sub, head, tabs, children }: { open: boolean; onClose: () => void; title: ReactNode; sub?: ReactNode; head?: ReactNode; tabs?: TabDef[]; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const was = useRef<HTMLElement | null>(null);
  const id = useId();
  const [tab, setTab] = useState(tabs?.[0]?.id ?? "");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      was.current = document.activeElement as HTMLElement | null;
      d.showModal();
      d.querySelector<HTMLElement>("[autofocus]")?.focus();
    } else if (!open && d.open) {
      d.close();
      was.current?.focus();
    }
  }, [open]);
  useEffect(
    () => () => {
      if (ref.current?.open) was.current?.focus();
    },
    [],
  );
  return (
    <dialog
      ref={ref}
      className="st-panel"
      aria-labelledby={`${id}-t`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const all = [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((el) => el.offsetParent !== null);
        if (!all.length) return;
        const first = all[0]!;
        const last = all[all.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }}
    >
      {open && (
        <div className="st-panel__inner">
          <header className="st-panel__head">
            <div className="st-panel__titles">
              <h2 id={`${id}-t`} className="st-panel__title">
                {title}
              </h2>
              {sub && <p className="st-panel__sub">{sub}</p>}
            </div>
            <button type="button" className="icon-btn st-panel__close" aria-label="Close the panel" title="Close (Esc)" onClick={onClose}>
              <Icon name="close" />
            </button>
          </header>
          {head}
          {tabs && tabs.length > 0 && (
            <div className="st-panel__tabs">
              <Tabs tabs={tabs} value={tab} onChange={setTab} label="Item details" />
            </div>
          )}
          {children}
        </div>
      )}
    </dialog>
  );
}
