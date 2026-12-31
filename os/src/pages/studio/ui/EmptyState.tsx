// Nothing here yet: what will show here, the next step, and the button for it.
import type { ReactNode } from "react";
import { Icon, type IconName } from "../../../components/Icons.tsx";
export function EmptyState({ icon = "layers", title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="st-empty">
      <span className="st-empty__icon" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <h3 className="st-empty__title">{title}</h3>
      {children && <div className="st-empty__text">{children}</div>}
      {action && <div className="st-empty__action">{action}</div>}
    </div>
  );
}
