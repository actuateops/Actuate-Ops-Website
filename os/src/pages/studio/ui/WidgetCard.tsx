// A dashboard card: a title saying what it counts, an optional line under
// it and actions, then the widget (a number, a status bar, a list, a chart).
import type { ReactNode } from "react";
export function WidgetCard({ title, sub, actions, children, wide = false }: { title: string; sub?: ReactNode; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <section className="st-widget" data-wide={wide || undefined}>
      <header className="st-widget__head">
        <div>
          <h3 className="st-widget__title">{title}</h3>
          {sub && <p className="st-widget__sub">{sub}</p>}
        </div>
        {actions && <div className="st-widget__actions">{actions}</div>}
      </header>
      <div className="st-widget__body">{children}</div>
    </section>
  );
}
