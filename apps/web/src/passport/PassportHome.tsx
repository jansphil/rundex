import { useCallback } from "react";
import type { PassportBody } from "../lib/api";
import { editionHeading } from "../lib/text";
import { StampShape } from "./StampShape";

// Passport home screen (spec issue #18, user stories 1–6, 21), styled after
// the rundex prototype: a maroon hero ("Gotta run 'em all.") holding the
// white passport card with the stamp count, progress bar, the logo-only
// stamp grid and the simulate call-to-action. Each collected impression sits
// over its charcoal guide. The Passport locks read-only after the Edition.

/** Progress line under the stamp count (prototype progress-message). */
function progressMessage(collected: number, total: number): string {
  const remaining = total - collected;
  if (remaining === 0) return "All stamps collected. You ran them all!";
  if (collected === 0) return `Your first stamp is waiting. ${remaining} clubs to discover.`;
  return `${collected} collected, only ${remaining === 1 ? "one more" : `${remaining} more`} to go!`;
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
  const focusCollectedStamp = useCallback((button: HTMLButtonElement | null) => {
    if (!button) return;
    button.scrollIntoView({ block: "nearest", behavior: "instant" });
    button.focus({ preventScroll: true });
  }, []);

  const progress = passport.total > 0 ? Math.round((passport.collected / passport.total) * 100) : 0;

  return (
    <section aria-label="Passport">
      <div className="passport-area bleed">
        <div className="intro">
          <h1>
            Gotta run <em>’em all.</em>
          </h1>
        </div>

        <div className="layout">
        <div className="passport">
          {passport.edition && (
            <div className="passport-top">
              <h2 className="passport-count" data-testid="stamp-count">
                {progressMessage(passport.collected, passport.total)}
              </h2>
              <p className="rally-dates">{editionHeading(passport.edition)}</p>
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
              This edition has ended — your passport is locked read-only.
            </p>
          )}

          <ul className="stamps" aria-label="Run clubs of the edition">
            {passport.clubs.map((club, index) => (
              <li key={club.id} className={`stamp${justCollected === club.id ? " just-collected" : ""}`}>
                <button
                  type="button"
                  ref={justCollected === club.id ? focusCollectedStamp : undefined}
                  className="stamp-link"
                  data-club={club.id}
                  data-stamped={club.stamped ? "true" : "false"}
                  aria-label={club.stamped ? "Stamped run club" : "Unstamped run club"}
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
              Simulate stamp collection
            </button>
          )}
        </div>

        <aside className="side">
          <h2>Good runs. Great company.</h2>
          <p>Your next favorite running buddy might be waiting at a new club.</p>
          <div className="steps">
            <div className="step">
              <b>1</b>
              <div>
                <strong>Find a club</strong>
                <span>Choose an upcoming run.</span>
              </div>
            </div>
            <div className="step">
              <b>2</b>
              <div>
                <strong>Show up &amp; run</strong>
                <span>All paces are welcome in this rally.</span>
              </div>
            </div>
            <div className="step">
              <b>3</b>
              <div>
                <strong>Scan &amp; collect</strong>
                <span>Scan the club's QR code to add their stamp.</span>
              </div>
            </div>
          </div>
          <p className="steps-note">Collect all the stamps and you're eligible for prizes.</p>
        </aside>
        </div>
      </div>
    </section>
  );
}
