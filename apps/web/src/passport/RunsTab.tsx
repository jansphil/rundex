import { useEffect, useState } from "react";
import { publicApi, type Edition, type PublicRun } from "../lib/api";
import { runDateParts, timeWindow } from "../lib/text";

// Runs tab (spec issue #18, user stories 8–9): all future runs from today
// across all clubs of the edition, as prototype-styled rows with a date
// block; tapping a run reaches its club's detail page.

function Chevron() {
  return (
    <svg className="row-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}

export function RunsList({ edition, runs, onSelectClub }: { edition: Edition | null; runs: PublicRun[]; onSelectClub: (clubId: string) => void }) {
  if (runs.length === 0) {
    return <p role="status">No upcoming runs{edition ? ` in ${edition.city}` : ""} — check back later.</p>;
  }
  return (
    <ul aria-label="Upcoming runs" className="runs-list">
      {runs.map((run) => {
        const { month, day } = runDateParts(run.date);
        return (
          <li key={run.id}>
            <a className="run-link" href={`#/clubs/${encodeURIComponent(run.clubId)}`} onClick={() => onSelectClub(run.clubId)}>
              <span className="run-date">
                <span>{month}</span>
                <strong>{day}</strong>
              </span>
              <div className="run-body">
                <h3>{run.title}</h3>
                <span className="run-host">{run.clubName}</span>
                <p className="run-details">
                  {run.date} · {timeWindow(run.startTime, run.endTime)}
                  {run.distance ? ` · ${run.distance}` : ""}
                  {run.pace ? ` · ${run.pace}` : ""}
                  {run.meetingPoint ? ` · ${run.meetingPoint}` : ""}
                </p>
              </div>
              <Chevron />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export default function RunsTab({ onSelectClub }: { onSelectClub: (clubId: string) => void }) {
  const [state, setState] = useState<{ edition: Edition | null; runs: PublicRun[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicApi
      .runs()
      .then(setState)
      .catch(() => setError("Could not load runs."));
  }, []);

  return (
    <section aria-label="Runs">
      <h2>Runs</h2>
      {error && <p role="alert">{error}</p>}
      {!state && !error && <p>Loading…</p>}
      {state && <RunsList edition={state.edition} runs={state.runs} onSelectClub={onSelectClub} />}
    </section>
  );
}
