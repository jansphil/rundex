import { useEffect, useState } from "react";
import { passportApi, type ClubDetail } from "../lib/api";
import { runDateParts, timeWindow } from "../lib/text";

// Club detail page (spec issue #18, user stories 9–10, 15), styled after the
// prototype club page: hero with the tilted club logo and name, upcoming runs
// as date-block rows, the club details card below; stamped clubs show the
// stamp card on top.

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
    <div className="club-hero">
      {club.logoUrl ? <img src={club.logoUrl} alt="" className={stamp ? "club-logo vivid" : "club-logo dull"} /> : null}
      <div>
        <h2>{club.name}</h2>
        <p className="sub">Run club</p>
      </div>
    </div>
  );
  const runsCard = (
    <section aria-label="Upcoming runs" className="club-runs">
      <h3>Upcoming runs</h3>
      <p className="intro">Find your next run with {club.name}.</p>
      {runs.length === 0 ? (
        <p>No upcoming runs right now.</p>
      ) : (
        <ul className="runs">
          {runs.map((run) => {
            const { month, day } = runDateParts(run.date);
            return (
              <li key={run.id}>
                <a className="run-link" href={`#/runs/${encodeURIComponent(run.id)}`}>
                  <span className="run-date">
                    <span>{month}</span>
                    <strong>{day}</strong>
                  </span>
                  <div className="run-body">
                    <h3>{run.title}</h3>
                    <p className="run-details">
                      {run.date} · {timeWindow(run.startTime, run.endTime)}
                      {run.meetingPoint ? ` · Meeting point: ${run.meetingPoint}` : ""}
                    </p>
                  </div>
                  <svg className="row-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    <path d="m9 5 7 7-7 7" />
                  </svg>
                </a>
              </li>
            );
          })}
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
        <a className="back" href="#/">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M19 12H5m7-7-7 7 7 7" />
          </svg>
          Back to passport
        </a>
      </p>
      {error && <p role="alert">{error}</p>}
      {!detail && !error && <p>Loading…</p>}
      {detail && <ClubDetailView detail={detail} onShowStamp={onShowStamp} />}
    </main>
  );
}
