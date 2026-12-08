import { useState } from "react";
import type { PassportBody } from "../lib/api";
import { editionHeading } from "../lib/text";

// Passport home screen (spec issue #18, user stories 1–6, 21): the header
// shows the Edition (city + dates) and the stamp count ("7/23"); the grid is
// logo-only (no club names, clubs in alphabetical order, tap to identify).
// Unstamped logos are dull, stamped ones vivid. Until the first stamp a
// dismissible hint explains scanning; after the Edition ends the Passport is
// locked read-only.

export function PassportHome({ passport, onSelectClub }: { passport: PassportBody; onSelectClub: (clubId: string) => void }) {
  const [hintDismissed, setHintDismissed] = useState(false);
  const showHint = passport.collected === 0 && !hintDismissed && !passport.locked;

  return (
    <section aria-label="Passport">
      {passport.edition && (
        <header className="passport-header">
          <h2>Passport — {passport.edition.city}</h2>
          <p className="passport-edition">{editionHeading(passport.edition)}</p>
          <p className="passport-count" data-testid="stamp-count">
            <strong>
              {passport.collected}/{passport.total}
            </strong>{" "}
            stamps collected
          </p>
        </header>
      )}

      {passport.locked && (
        <p role="status" className="passport-locked">
          This edition has ended — your passport is locked read-only.
        </p>
      )}

      {showHint && (
        <div role="status" className="passport-hint">
          <p>Scan a run club's QR code at a run to collect your first stamp.</p>
          <button type="button" onClick={() => setHintDismissed(true)}>
            Got it
          </button>
        </div>
      )}

      <ul className="passport-grid" aria-label="Run clubs of the edition">
        {passport.clubs.map((club) => (
          <li key={club.id}>
            <button
              type="button"
              className="passport-cell"
              data-club={club.id}
              data-stamped={club.stamped ? "true" : "false"}
              aria-label={club.stamped ? "Stamped run club" : "Unstamped run club"}
              onClick={() => onSelectClub(club.id)}
            >
              {club.logoUrl ? <img src={club.logoUrl} alt="" /> : <span className="passport-logo-placeholder" aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
