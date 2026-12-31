// The few line icons the kit needs that the platform's set (Icons.tsx)
// doesn't have, drawn the same way: a 24-unit grid in the text colour,
// always decorative.
const PATHS = {
  table: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10" />
    </>
  ),
  kanban: (
    <>
      <rect x="3.5" y="4.5" width="4.5" height="15" rx="1.5" />
      <rect x="9.75" y="4.5" width="4.5" height="10" rx="1.5" />
      <rect x="16" y="4.5" width="4.5" height="12.5" rx="1.5" />
    </>
  ),
  timeline: (
    <>
      <path d="M3.5 5v14.5h17" />
      <rect x="6.5" y="6.5" width="8" height="3" rx="1.5" />
      <rect x="10" y="11.5" width="9" height="3" rx="1.5" />
    </>
  ),
  flag: (
    <>
      <path d="M5.5 21V4.5" />
      <path d="M5.5 4.5h11l-2.2 4 2.2 4h-11" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="8.5" r="3.8" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </>
  ),
  warning: (
    <>
      <path d="M12 3.8 21.2 19.5H2.8z" />
      <path d="M12 10v4.2M12 17.2v.1" />
    </>
  ),
} as const;
export type GlyphName = keyof typeof PATHS;
export function Glyph({ name, size }: { name: GlyphName; size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  );
}
