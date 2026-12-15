import type { StampImpression } from "@rundex/domain";
import type { CSSProperties } from "react";

const CONFETTI = [
  [-64, -42, -46], [-24, -64, 60], [22, -61, -58], [61, -38, 68],
  [70, 13, 98], [38, 47, 133], [-19, 51, -116], [-58, 31, -82],
];

/** A fixed charcoal guide with a separate, textured impression above it. */
export function StampShape({
  artwork,
  impression,
  passportIndex,
  celebrating = false,
}: {
  artwork: string | null;
  impression?: StampImpression;
  passportIndex?: number;
  celebrating?: boolean;
}) {
  const style = {
    "--stamp-art": `url(${JSON.stringify(artwork ?? "/stamps/placeholder.svg")})`,
    "--stamp-color": impression?.color,
    "--stamp-x": `${impression?.offsetX ?? 0}%`,
    "--stamp-y": `${impression?.offsetY ?? 0}%`,
    "--stamp-angle": `${impression?.tilt ?? 0}deg`,
  } as CSSProperties;

  const slot = passportIndex !== undefined && passportIndex >= 0 ? passportIndex % 4 : undefined;

  return (
    <span className="stamp-shape" data-stamp-slot={slot} style={style} aria-hidden="true">
      <span className="stamp-guide" />
      {impression && <span className="stamp-ink" />}
      {impression && celebrating && (
        <span className="stamp-confetti">
          {CONFETTI.map(([x, y, angle]) => (
            <span key={x} style={{ "--piece-x": `${x}px`, "--piece-y": `${y}px`, "--piece-turn": `${angle}deg` } as CSSProperties} />
          ))}
        </span>
      )}
    </span>
  );
}
