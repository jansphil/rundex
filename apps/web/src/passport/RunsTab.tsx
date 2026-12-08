import { useEffect, useState } from "react";
import { publicApi, type Edition, type PublicRun } from "../lib/api";
import { timeWindow } from "../lib/text";

// Runs tab (spec issue #18, user stories 8–9): all future runs from today
// across all clubs of the edition; tapping a run reaches its club's detail
// page.

export function RunsList({ edition, runs, onSelectClub }: { edition: Edition | null; runs: PublicRun[]; onSelectClub: (clubId: string) => void }) {
  if (runs.length === 0) {
    return <p role="status">No upcoming runs{edition ? ` in ${edition.city}` : ""} — check back later.</p>;
  }
  return (
    <ul aria-label="Upcoming runs" className="runs-list">
      {runs.map((run) => (
        <li key={run.id}>
          <a href={`#/clubs/${encodeURIComponent(run.clubId)}`} onClick={() => onSelectClub(run.clubId)}>
            <strong>{run.title}</strong> — {run.clubName}
          </a>{" "}
          <span className="run-meta">
            {run.date} · {timeWindow(run.startTime, run.endTime)}
            {run.meetingPoint ? ` · ${run.meetingPoint}` : ""}
          </span>
        </li>
      ))}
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
