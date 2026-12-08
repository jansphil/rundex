import { useEffect, useState } from "react";
import { passportApi, type ClubDetail } from "../lib/api";
import { timeWindow } from "../lib/text";

// Club detail page (spec issue #18, user stories 9–10, 15): unstamped clubs
// show logo, name and upcoming runs with meeting points above the fold, the
// club details card below; stamped clubs show the stamp card on top, then the
// details card, then upcoming runs.

export function StampCard({ detail, onShowStamp }: { detail: ClubDetail; onShowStamp?: (clubId: string) => void }) {
  const stamp = detail.stamp;
  if (!stamp) return null;
  const collectedDate = stamp.scannedAt.slice(0, 10);
  return (
    <section aria-label="Your stamp" className="stamp-card" data-club={stamp.clubId} data-stamped="true">
      <h3>Stamp collected</h3>
      <p>
        Collected on <strong>{collectedDate}</strong>
        {stamp.runTitle ? (
          <>
            {" "}
            at <em>{stamp.runTitle}</em>
          </>
        ) : null}
        {stamp.meetingPoint ? <> · {stamp.meetingPoint}</> : null}
      </p>
      {onShowStamp && (
        <button type="button" onClick={() => onShowStamp(stamp.clubId)}>
          View stamp
        </button>
      )}
    </section>
  );
}

export function ClubDetailView({ detail, onShowStamp }: { detail: ClubDetail; onShowStamp?: (clubId: string) => void }) {
  const { club, runs, stamp } = detail;
  const header = (
    <header className="club-header">
      {club.logoUrl ? <img src={club.logoUrl} alt="" className={stamp ? "club-logo vivid" : "club-logo dull"} /> : null}
      <h2>{club.name}</h2>
    </header>
  );
  const runsCard = (
    <section aria-label="Upcoming runs" className="club-runs">
      <h3>Upcoming runs</h3>
      {runs.length === 0 ? (
        <p>No upcoming runs right now.</p>
      ) : (
        <ul>
          {runs.map((run) => (
            <li key={run.id}>
              <a href={`#/runs/${encodeURIComponent(run.id)}`}>
                <strong>{run.title}</strong>
              </a>{" "}
              — {run.date} · {timeWindow(run.startTime, run.endTime)}
              {run.meetingPoint ? ` · Meeting point: ${run.meetingPoint}` : ""}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  const detailsCard = (
    <section aria-label="Club details" className="club-details">
      <h3>About this club</h3>
      <p>{club.description || "No description yet."}</p>
    </section>
  );
  return (
    <section aria-label={`Run club ${club.name}`}>
      {stamp ? (
        // Stamped (story 15): stamp card on top, then club details, then runs.
        <>
          <StampCard detail={detail} onShowStamp={onShowStamp} />
          {header}
          {detailsCard}
          {runsCard}
        </>
      ) : (
        // Unstamped (story 10): logo and name with upcoming runs (meeting
        // points) above the fold, the details card below after scrolling.
        <>
          {header}
          {runsCard}
          {detailsCard}
        </>
      )}
    </section>
  );
}

export default function ClubDetail({ clubId, onShowStamp }: { clubId: string; onShowStamp?: (clubId: string) => void }) {
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDetail(null);
    setError(null);
    passportApi
      .club(clubId)
      .then(setDetail)
      .catch(() => setError("Could not load this run club."));
  }, [clubId]);

  return (
    <main>
      <p>
        <a href="#/">← Back to passport</a>
      </p>
      {error && <p role="alert">{error}</p>}
      {!detail && !error && <p>Loading…</p>}
      {detail && <ClubDetailView detail={detail} onShowStamp={onShowStamp} />}
    </main>
  );
}
