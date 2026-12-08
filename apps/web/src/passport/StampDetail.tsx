import { useEffect, useState } from "react";
import { passportApi, type ClubDetail } from "../lib/api";

// Stamp detail view (spec issue #18, user stories 12, 14): the date the
// stamp was collected, the run it was collected at, and its meeting point —
// the memory of the moment. Reached after a successful scan or from a
// stamped club's detail page.

export function StampDetailView({ detail }: { detail: ClubDetail }) {
  const stamp = detail.stamp;
  if (!stamp) {
    return (
      <section aria-label="Stamp">
        <p role="status">No stamp collected from {detail.club.name} yet.</p>
      </section>
    );
  }
  const collectedDate = stamp.scannedAt.slice(0, 10);
  return (
    <section aria-label="Stamp detail" className="stamp-detail" data-club={stamp.clubId}>
      {detail.club.logoUrl ? <img src={detail.club.logoUrl} alt="" className="club-logo vivid stamp-in" /> : null}
      <h2>{detail.club.name} — stamp</h2>
      <p>
        Collected on <strong>{collectedDate}</strong>
      </p>
      {stamp.runTitle && (
        <p>
          Run: <em>{stamp.runTitle}</em>
          {stamp.runDate ? ` (${stamp.runDate})` : ""}
        </p>
      )}
      {stamp.meetingPoint && (
        <p>
          Meeting point: <strong>{stamp.meetingPoint}</strong>
        </p>
      )}
    </section>
  );
}

export default function StampDetail({ clubId }: { clubId: string }) {
  const [detail, setDetail] = useState<ClubDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDetail(null);
    setError(null);
    passportApi
      .club(clubId)
      .then(setDetail)
      .catch(() => setError("Could not load this stamp."));
  }, [clubId]);

  return (
    <main>
      <p>
        <a href="#/">← Back to passport</a>
      </p>
      {error && <p role="alert">{error}</p>}
      {!detail && !error && <p>Loading…</p>}
      {detail && <StampDetailView detail={detail} />}
    </main>
  );
}
