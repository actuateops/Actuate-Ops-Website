// QR codes drawn as SVG (UPI payment links, guest passes). One path, crisp
// at any size, and printable.

import { useMemo } from "react";
import { encode } from "uqr";

export function Qr({ value, size = 180, label, colour = "#0b1220" }: { value: string; size?: number; label: string; colour?: string }) {
  const { path, n } = useMemo(() => {
    const qr = encode(value, { ecc: "M", border: 2 });
    let d = "";
    qr.data.forEach((row, y) => row.forEach((on, x) => (on ? (d += `M${x},${y}h1v1h-1z`) : null)));
    return { path: d, n: qr.size };
  }, [value]);
  return (
    <svg className="qr" viewBox={`0 0 ${n} ${n}`} width={size} height={size} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={path} fill={colour} />
    </svg>
  );
}
