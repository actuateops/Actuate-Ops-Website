// A Code 128 barcode as an SVG, stretched to the width it's given (in
// millimetres on a printed tag), with its quiet zones. Screen readers hear
// the code it holds.
import { barsPath, code128B, fitsCode128B } from "../../../../../shared/products/jewellery/barcode.ts";

export function Barcode({ value, width, height, className }: { value: string; width: string; height: string; className?: string }) {
  if (!fitsCode128B(value)) return null;
  const c = code128B(value);
  return (
    <svg className={className} role="img" aria-label={`Barcode ${value}`} viewBox={`0 0 ${c.modules} 100`} preserveAspectRatio="none" shapeRendering="crispEdges" style={{ width, height, display: "block" }}>
      <path d={barsPath(c.widths, 100)} fill="#000" />
    </svg>
  );
}
