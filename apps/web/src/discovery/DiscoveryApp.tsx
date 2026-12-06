import { useEffect, useState } from "react";
import { publicApi, type Edition, type PublicClub, type PublicRun } from "../lib/api";
import { editionStatusLabel, editionStatusText, timeWindow } from "../lib/text";

// Public discovery pages (ticket #6), no login required: the list of all Run
// Clubs of the current Edition, the list of upcoming Runs, and a run detail
// view. Hash-routed (#/clubs, #/runs, #/runs/:id) so the static SPA works
// without server-side fallback. Functional and mobile-first.

export type DiscoveryRoute =
  | { name: "clubs" }
  | { name: "runs" }
  | { name: "run"; id: string }
  | { name: "home" };

export function parseDiscoveryRoute(hash: string): DiscoveryRoute {
  const h = hash.replace(/^#\/?/, "");
  if (h === "clubs") return { name: "clubs" };
  if (h === "runs") return { name: "runs" };
  const runMatch = h.match(/^runs\/([A-Za-z0-9-]+)$/);
  if (runMatch) return { name: "run", id: runMatch[1] };
  return { name: "home" };
}

export default function DiscoveryApp({ route }: { route: DiscoveryRoute }) {
  return (
    <main>
      <nav aria-label="Discovery">
        <a href="#/">rundex</a> · <a href="#/clubs">Clubs</a> · <a href="#/runs">Upcoming runs</a>
      </nav>
      {route.name === "clubs" && <ClubsPage />}
      {route.name === "runs" && <RunsPage />}
      {route.name === "run" && <RunDetailPage id={route.id} />}
    </main>
  );
}

function ClubsPage() {
  const [state, setState] = useState<{ edition: Edition | null; clubs: PublicClub[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicApi
      .clubs()
      .then(setState)
      .catch(() => setError("Could not load the clubs."));
  }, []);

  return (
    <section aria-label="Run clubs">
      <h1>Run clubs</h1>
      {state?.edition && (
        <p data-edition-status={state.edition.status}>
          Participating in {state.edition.city} · {state.edition.startDate} – {state.edition.endDate} ·{" "}
          <strong>{editionStatusLabel(state.edition.status)}</strong>
        </p>
      )}
      {state?.edition && <p role="status">{editionStatusText(state.edition.status)}</p>}
      {error && <p role="alert">{error}</p>}
      {!state && !error && <p>Loading…</p>}
      {state && <ClubList clubs={state.clubs} />}
    </section>
  );
}

/** Presentational club list — exported for tests. */
export function ClubList({ clubs }: { clubs: PublicClub[] }) {
  if (clubs.length === 0) return <p>No run clubs yet.</p>;
  return (
    <ul aria-label="Run clubs of the current edition">
      {clubs.map((club) => (
        <li key={club.id}>
          <strong>{club.name}</strong>
          {club.description ? <p>{club.description}</p> : null}
        </li>
      ))}
    </ul>
  );
}

function RunsPage() {
  const [runs, setRuns] = useState<PublicRun[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicApi
      .runs()
      .then((body) => setRuns(body.runs))
      .catch(() => setError("Could not load the runs."));
  }, []);

  return (
    <section aria-label="Upcoming runs">
      <h1>Upcoming runs</h1>
      {error && <p role="alert">{error}</p>}
      {!runs && !error && <p>Loading…</p>}
      {runs && <RunList runs={runs} />}
    </section>
  );
}

/** Presentational run list — exported for tests. */
export function RunList({ runs }: { runs: PublicRun[] }) {
  if (runs.length === 0) return <p>No upcoming runs.</p>;
  return (
    <ul aria-label="Upcoming runs">
      {runs.map((run) => (
        <li key={run.id}>
          <a href={`#/runs/${run.id}`}>
            <strong>{run.title}</strong>
          </a>
          <RunFacts run={run} />
        </li>
      ))}
    </ul>
  );
}

function RunDetailPage({ id }: { id: string }) {
  const [run, setRun] = useState<PublicRun | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    publicApi
      .run(id)
      .then(setRun)
      .catch(() => setError("Run not found."));
  }, [id]);

  return (
    <section aria-label="Run detail">
      {error && <p role="alert">{error}</p>}
      {!run && !error && <p>Loading…</p>}
      {run && <RunDetail run={run} />}
    </section>
  );
}

/** Presentational run detail — exported for tests. */
export function RunDetail({ run }: { run: PublicRun }) {
  return (
    <article aria-label={`Run ${run.title}`}>
      <h1>{run.title}</h1>
      <RunFacts run={run} />
      <p>
        <a href="#/runs">← All upcoming runs</a>
      </p>
    </article>
  );
}

function RunFacts({ run }: { run: PublicRun }) {
  return (
    <p>
      {run.date} · {timeWindow(run.startTime, run.endTime)} (Europe/Berlin)
      <br />
      by <strong>{run.clubName}</strong>
      {run.meetingPoint ? (
        <>
          <br />
          Meeting point: {run.meetingPoint}
        </>
      ) : null}
    </p>
  );
}
