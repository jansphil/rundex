import type { StampImpression } from "@rundex/domain";
import { stampCollectedDate } from "../lib/text";
import { useI18n } from "../i18n";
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
  const { t, locale } = useI18n();
  return (
    <aside
      className={`rundex-memento club-${clubId} ${stamped ? "collected" : "uncollected"}`}
      aria-label={t("memento.statusLabel", { name })}
    >
      <div className="rundex-memento-mark">
        <StampShape
          artwork={stampUrl ?? logoUrl}
          impression={stamped ? impression : undefined}
          passportIndex={passportIndex}
        />
      </div>
      <div className="rundex-memento-copy">
        <strong>{stamped ? t("memento.inPassport") : t("memento.toDiscover")}</strong>
        {stamped ? (
          <>
            <p className="collected-date">
              {collectedAt ? t("memento.collectedOn", { date: stampCollectedDate(collectedAt, locale) }) : t("memento.collected")}
            </p>
            <p className="collected-run">{runTitle ? t("memento.runLabel", { title: runTitle }) : t("memento.runNotRecorded")}</p>
          </>
        ) : (
          <p>{t("memento.runWithClub", { name })}</p>
        )}
        <a href="#/">{t("memento.seePassport")}</a>
      </div>
    </aside>
  );
}
