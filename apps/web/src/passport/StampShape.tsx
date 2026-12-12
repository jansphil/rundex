import { useId, useMemo } from "react";

// A passport stamp cell: the club SVG logo on a postage-stamp form — a
// rectangle with perforated (scalloped) edges, an inner dashed frame and a
// caption — slightly rotated per position. Unstamped stamps render dull
// (grayscale) via CSS.

interface Edge {
  from: [number, number];
  to: [number, number];
  bumps: number;
}

/** SVG path of a rectangle whose four edges carry outward semicircle perforations. */
function perforatedRect(x: number, y: number, w: number, h: number, bumpsX: number, bumpsY: number): string {
  // Traversed clockwise in screen coordinates; sweep=1 bulges each arc outward.
  const edges: Edge[] = [
    { from: [x, y], to: [x + w, y], bumps: bumpsX }, // top
    { from: [x + w, y], to: [x + w, y + h], bumps: bumpsY }, // right
    { from: [x + w, y + h], to: [x, y + h], bumps: bumpsX }, // bottom
    { from: [x, y + h], to: [x, y], bumps: bumpsY }, // left
  ];
  let d = "";
  for (const edge of edges) {
    const [fx, fy] = edge.from;
    const [tx, ty] = edge.to;
    d += (d === "" ? `M ${fx} ${fy}` : "");
    const chord = Math.hypot(tx - fx, ty - fy) / edge.bumps;
    const r = chord / 2;
    for (let i = 1; i <= edge.bumps; i++) {
      const px = fx + ((tx - fx) * i) / edge.bumps;
      const py = fy + ((ty - fy) * i) / edge.bumps;
      d += ` A ${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${px.toFixed(2)} ${py.toFixed(2)}`;
    }
  }
  return d + " Z";
}

export function StampShape({ logoUrl, stamped }: { logoUrl: string | null; stamped: boolean }) {
  // viewBox 120x140; perforations stay inside (bump radius 6, margins >= 6).
  const edge = useMemo(() => perforatedRect(12, 8, 96, 124, 8, 10), []);
  const clipId = useId();
  return (
    <svg viewBox="0 0 120 140" className="stamp-shape" aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <circle cx="60" cy="62" r="28" />
        </clipPath>
      </defs>
      <path d={edge} className="stamp-edge" />
      <rect x="20" y="16" width="80" height="108" rx="4" className="stamp-face" />
      {logoUrl ? <image href={logoUrl} x="32" y="34" width="56" height="56" clipPath={`url(#${clipId})`} className="stamp-logo" /> : null}
      <text x="60" y="114" textAnchor="middle" className="stamp-word">
        {stamped ? "✳ COLLECTED ✳" : "RUNDEX"}
      </text>
    </svg>
  );
}
