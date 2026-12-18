import { useCallback } from "react";
import type { PassportBody } from "../lib/api";
import { useRallySteps } from "../lib/rallySteps";
import { editionHeading } from "../lib/text";
import { useI18n } from "../i18n";
import { StampShape } from "./StampShape";

// Passport home screen (spec issue #18, user stories 1–6, 21), styled after
// the rundex prototype: a maroon hero ("Gotta run 'em all.") holding the
// white passport card with the stamp count, progress bar, the logo-only
// stamp grid and the simulate call-to-action. Each collected impression sits
// over its charcoal guide. The Passport locks read-only after the Edition.

/** Progress line under the stamp count (prototype progress-message). */
function progressMessage(collected: number, total: number, t: (key: string, params?: Record<string, string | number>) => string): string {
  const remaining = total - collected;
  if (remaining === 0) return t("passport.progressAllCollected");
  if (collected === 0) return t("passport.progressFirstWaiting", { remaining });
  const remainingText = remaining === 1
    ? t("passport.progressOneMore")
    : t("passport.progressMore", { count: remaining });
  return t("passport.progressPartial", { collected, remainingText });
}

export function PassportHome({
  passport,
  onSelectClub,
  onSimulate,
  justCollected,
}: {
  passport: PassportBody;
  onSelectClub: (clubId: string) => void;
  onSimulate?: () => void;
  justCollected?: string | null;
}) {
  const { t, locale } = useI18n();
  const rallySteps = useRallySteps();

  const focusCollectedStamp = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return;
    button.scrollIntoView({ block: "nearest", behavior: "instant" });
    button.focus({ preventScroll: true });
  }, []);

  const progress = passport.total > 0 ? Math.round((passport.collected / passport.total) * 100) : 0;

  return (
    <section aria-label={t("passport.label")}>
      <div className="passport-area bleed">
        <div className="intro">
          <h1>
            {t("welcome.heroTitle")} <em>{t("welcome.heroTitleEm")}</em>
          </h1>
        </div>

        <div className="layout">
        <div className="passport">
          {passport.edition && (
            <div className="passport-top">
              <h2 className="passport-count" data-testid="stamp-count">
                {progressMessage(passport.collected, passport.total, t)}
              </h2>
              <p className="rally-dates">{editionHeading(passport.edition, locale)}</p>
            </div>
          )}

          <div className="progress-row">
            <div className="progress" aria-hidden="true">
              <i style={{ width: `${progress}%` }} />
            </div>
            <span className="progress-count">
              <strong>
                {passport.collected}/{passport.total}
              </strong>
            </span>
          </div>

          {passport.locked && (
            <p role="status" className="passport-locked">
              {t("passport.locked")}
            </p>
          )}

          <ul className="stamps" aria-label={t("passport.stampsLabel")}>
            {passport.clubs.map((club, index) => (
              <li key={club.id} className={`stamp${justCollected === club.id ? " just-collected" : ""}`}>
                <button
                  type="button"
                  ref={justCollected === club.id ? focusCollectedStamp : undefined}
                  className="stamp-link"
                  data-club={club.id}
                  data-stamped={club.stamped ? "true" : "false"}
                  aria-label={club.stamped ? t("passport.stampedLabel") : t("passport.unstampedLabel")}
                  onClick={() => onSelectClub(club.id)}
                >
                  <StampShape
                    artwork={club.stampUrl ?? club.logoUrl}
                    impression={club.stamped ? club.impression : undefined}
                    passportIndex={index}
                    celebrating={justCollected === club.id}
                  />
                </button>
              </li>
            ))}
          </ul>

          {onSimulate && !passport.locked && (
            <button type="button" className="scan" onClick={onSimulate}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M7 12h10" />
              </svg>
              {t("passport.simulateButton")}
            </button>
          )}
        </div>

        <aside className="side">
          <h2>{t("passport.sideTitle")}</h2>
          <p>{t("passport.sideText")}</p>
          <div className="steps">
            {rallySteps.map(({ title, description }, index) => (
              <div className="step" key={title}>
                <b>{index + 1}</b>
                <div>
                  <strong>{title}</strong>
                  <span>{description}</span>
                </div>
              </div>
            ))}
          </div>
          <p className="steps-note">{t("passport.stepsNote")}</p>
        </aside>
        </div>
      </div>
    </section>
  );
}
