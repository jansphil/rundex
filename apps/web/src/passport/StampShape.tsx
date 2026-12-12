import { useId, useMemo } from "react";

// A passport stamp cell: the club SVG logo inside a playful geometric stamp
// shape — a scalloped (perforated-edge) circle, like a postage stamp — slightly
// rotated per position. Unstamped stamps render dull (grayscale) via CSS.

/** SVG path of a circle with N outward semicircular scallops (stamp edge). */
function scallopedCircle(cx: number, cy: number, r: number, scallops: number): string {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < scallops; i++) {
    const a = (i / scallops) * Math.PI * 2 - Math.PI / 2;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  const chord = 2 * r * Math.sin(Math.PI / scallops);
  const bump = chord / 2; // exact semicircle bulge
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 1; i <= scallops; i++) {
    const [x, y] = pts[i % scallops];
    d += ` A ${bump.toFixed(2)} ${bump.toFixed(2)} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return d + " Z";
}

export function StampShape({ logoUrl, stamped }: { logoUrl: string | null; stamped: boolean }) {
  // r=44 with semicircle bumps stays inside the 120 viewBox (max extent ~51.6).
  const edge = useMemo(() => scallopedCircle(60, 60, 44, 18), []);
  const clipId = useId();
  return (
    <svg viewBox="0 0 120 120" className="stamp-shape" aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <circle cx="60" cy="56" r="17" />
        </clipPath>
      </defs>
      <path d={edge} className="stamp-edge" />
      <circle cx="60" cy="56" r="30" className="stamp-face" />
      {logoUrl ? <image href={logoUrl} x="43" y="39" width="34" height="34" clipPath={`url(#${clipId})`} className="stamp-logo" /> : null}
      <text x="60" y="98" textAnchor="middle" className="stamp-word">
        {stamped ? "✳ COLLECTED ✳" : "RUNDEX"}
      </text>
    </svg>
  );
}
