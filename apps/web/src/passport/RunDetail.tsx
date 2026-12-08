import { useEffect, useState } from "react";
import { publicApi, type PublicRun } from "../lib/api";
import { timeWindow } from "../lib/text";

// Runner-facing run detail page (#/runs/:id while logged in): the same facts
// as the public discovery run page. Dev aid: in dev mode the API also returns
// the run's QR scan token to logged-in runners, shown here as a "collect" link
// so the collect flow can be tested without a camera.

export function RunDetailView({ run }: { run: PublicRun }) {
  return (
    <article aria-label={`Run ${run.title}`}>
      <h1>{run.title}</h1>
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
      {run.qrToken && (
        <p className="dev-collect-link">
          <a href={`/scan/${encodeURIComponent(run.qrToken)}`}>Collect QR code (dev)</a>
        </p>
      )}
      <p>
        <a href="#/runs">← All upcoming runs</a>
      </p>
    </article>
  );
}

export default function RunDetail({ runId }: { runId: string }) {
  const [run, setRun] = useState<PublicRun | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRun(null);
    setError(null);
    publicApi
      .run(runId)
      .then(setRun)
      .catch(() => setError("Run not found."));
  }, [runId]);

  return (
    <main>
      <p>
        <a href="#/">← Back to passport</a>
      </p>
      {error && <p role="alert">{error}</p>}
      {!run && !error && <p>Loading…</p>}
      {run && <RunDetailView run={run} />}
    </main>
  );
}
