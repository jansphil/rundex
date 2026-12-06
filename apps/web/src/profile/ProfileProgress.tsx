import { useEffect, useState } from "react";
import { runnerApi, type RunnerProgress } from "../lib/api";

// The runner's private progress checklist (ticket #7), shown on the profile
// page. It loads GET /api/me/progress on mount, so coming back from a scan
// (which redirects to /) immediately shows the freshly collected stamp. Only
// the caller's own stamps are ever returned by the API.

export default function ProfileProgress() {
  const [progress, setProgress] = useState<RunnerProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    runnerApi
      .progress()
      .then(setProgress)
      .catch(() => setError("Could not load your checklist."));
  }, []);

  if (error) return <p role="alert">{error}</p>;
  if (!progress) return <p>Loading…</p>;
  return <ProgressChecklist progress={progress} />;
}

/** Presentational checklist — exported for tests. */
export function ProgressChecklist({ progress }: { progress: RunnerProgress }) {
  const { edition, clubs, collected, total, completed } = progress;
  return (
    <section aria-label="Your checklist">
      <h2>Your checklist</h2>
      {edition && (
        <p>
          {edition.city} · {edition.startDate} – {edition.endDate}
        </p>
      )}
      {completed && (
        <p role="status" data-completed="true">
          Edition complete — you collected every club. Gotta run 'em all! (Prizes are handled by Paobu outside the app.)
        </p>
      )}
      <p data-progress>
        {collected} of {total} stamps collected
      </p>
      {clubs.length === 0 ? (
        <p>No run clubs in this edition yet.</p>
      ) : (
        <ul aria-label="Clubs of the edition">
          {clubs.map((club) => (
            <li key={club.id} data-club={club.id} data-collected={club.collected ? "true" : "false"}>
              <strong>{club.name}</strong>{" "}
              <span>{club.collected ? "collected" : "remaining"}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
