// Build-time counter for ids that must be unique on a page (SVG gradients and
// clip paths in HowChart). Module state lives for the whole build, so every
// chart gets its own number; pass a `uid` prop when you want a stable id.
let n = 0;
export const nextUid = (prefix: string) => `${prefix}-${++n}`;
