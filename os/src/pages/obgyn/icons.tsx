// OB/GYN OS's own line icons, drawn like the shared set (src/components/
// Icons.tsx: a 24-unit grid in the current text colour, always decorative).
// For the timeline's kinds of step, the bed board and blood pressure.

import type { StepKind } from "../../../shared/products/obgyn/pregnancy.ts";

const PATHS = {
  /** A visit: a stethoscope. */
  visit: (
    <>
      <path d="M6 3.5v5a4 4 0 0 0 8 0v-5" />
      <path d="M10 12.5v1.8a5 5 0 0 0 10 0v-1.8" />
      <circle cx="20" cy="10.5" r="2" />
    </>
  ),
  /** A scan: the ultrasound probe's waves. */
  scan: (
    <>
      <path d="M4.5 19.5a10.6 10.6 0 0 1 15 0" />
      <path d="M7.6 16.4a6.2 6.2 0 0 1 8.8 0" />
      <path d="M10.6 13.4a2 2 0 0 1 2.8 0" />
      <path d="M12 3.5v5.5" />
    </>
  ),
  /** A test: a drop of blood. */
  test: <path d="M12 3.5s6 6.4 6 10.6a6 6 0 0 1-12 0C6 9.9 12 3.5 12 3.5z" />,
  /** A vaccine: a syringe. */
  vaccine: (
    <>
      <path d="m15 3.5 5.5 5.5M17.7 6.3 9 15l-3 .9.9-3L15.6 4.2" />
      <path d="m10.5 8.5 2 2M8.5 10.5l2 2M3.5 20.5l3.3-3.3" />
    </>
  ),
  bed: (
    <>
      <path d="M3.5 18.5V6.5M3.5 14.5h17v4" />
      <path d="M20.5 14.5V12a3 3 0 0 0-3-3H11v5.5" />
      <circle cx="7.2" cy="11.3" r="1.8" />
    </>
  ),
  pulse: <path d="M3 12.5h4l2.2-5 4 10 2.2-5H21" />,
  form: (
    <>
      <rect x="5" y="4.5" width="14" height="16" rx="2" />
      <path d="M9 4.5V3h6v1.5M8.5 10h7M8.5 13.5h7M8.5 17h4" />
    </>
  ),
} as const;

export type OgIconName = keyof typeof PATHS;

export function OgIcon({ name, size }: { name: OgIconName; size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  );
}

export const kindIcon = (k: StepKind): OgIconName => k;
