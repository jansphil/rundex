import type { StampImpression } from "@rundex/domain";
import { stampCollectedDate } from "../lib/text";
import { StampShape } from "./StampShape";

export interface StampMementoData {
  clubId: string;
  name: string;
  logoUrl: string | null;
  stampUrl?: string;
  stamped: boolean;
  impression?: StampImpression;
  collectedAt?: string;
  runTitle?: string | null;
}

// Prototype memento panel (delight.js): shown on club and run pages in both
// states — "In your passport" when collected, "A stamp to discover" when not.
export function StampMemento({
  stamped,
  collectedAt,
  runTitle,
  clubId,
  name,
  logoUrl,
  stampUrl,
  impression,
  passportIndex,
}: StampMementoData & { passportIndex?: number }) {
  return (
    <aside
      className={`rundex-memento club-${clubId} ${stamped ? "collected" : "uncollected"}`}
      aria-label={`${name} passport status`}
    >
      <div className="rundex-memento-mark">
        <StampShape
          artwork={stampUrl ?? logoUrl}
          impression={stamped ? impression : undefined}
          passportIndex={passportIndex}
        />
      </div>
      <div className="rundex-memento-copy">
        <strong>{stamped ? "In your passport" : "A stamp to discover"}</strong>
        {stamped ? (
          <>
            <p className="collected-date">{collectedAt ? `Collected ${stampCollectedDate(collectedAt)}.` : "Collected."}</p>
            <p className="collected-run">{runTitle ? `Run: ${runTitle}` : "Run not recorded."}</p>
          </>
        ) : (
          <p>Run with {name} and collect their stamp.</p>
        )}
        <a href="#/">See your passport</a>
      </div>
    </aside>
  );
}
