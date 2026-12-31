// Where you are: Clients › Saffron Table › Website. The last step is this page.
import { Link } from "react-router";
export function Breadcrumbs({ items }: { items: readonly { label: string; to?: string }[] }) {
  return (
    <nav className="st-crumbs" aria-label="Where you are">
      <ol>
        {items.map((it, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${i}-${it.label}`}>
              {last || !it.to ? (
                <span aria-current={last ? "page" : undefined}>{it.label}</span>
              ) : (
                <Link to={it.to}>{it.label}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
