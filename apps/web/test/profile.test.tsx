import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ProgressChecklist } from "../src/profile/ProfileProgress";
import type { RunnerProgress } from "../src/lib/api";

// Profile checklist UI (ticket #7): the presentational checklist renders every
// club of the edition marked collected or remaining, the collected/total count,
// and the completion state at 100%. Rendered as static markup, like the
// discovery pages — plain semantic HTML for a phone-sized viewport.

const edition = { id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31", status: "active" as const };

const inProgress: RunnerProgress = {
  edition,
  clubs: [
    { id: "club-a", name: "Laufclub Rheinufer", description: "Morning runs along the Rhine.", logoUrl: null, collected: true, scannedAt: "2027-03-06T08:00:00+01:00" },
    { id: "club-b", name: "Altstadt Runners", description: "Evening runs through the old town.", logoUrl: null, collected: false, scannedAt: null },
    { id: "club-c", name: "Rheintor Läufer", description: "Long runs by the Rhine gate.", logoUrl: null, collected: false, scannedAt: null },
  ],
  collected: 1,
  total: 3,
  completed: false,
  completedAt: null,
};

const completed: RunnerProgress = {
  edition,
  clubs: inProgress.clubs.map((c) => ({ ...c, collected: true, scannedAt: "2027-03-20T10:00:00+01:00" })),
  collected: 3,
  total: 3,
  completed: true,
  completedAt: "2027-03-20T10:00:00+01:00",
};

describe("profile checklist (ticket #7)", () => {
  it("lists every club of the edition marked collected or remaining", () => {
    const html = renderToStaticMarkup(<ProgressChecklist progress={inProgress} />);
    expect(html).toContain("Laufclub Rheinufer");
    expect(html).toContain("Altstadt Runners");
    expect(html).toContain("Rheintor Läufer");
    expect(html).toContain('data-club="club-a" data-collected="true"');
    expect(html).toContain('data-club="club-b" data-collected="false"');
    expect(html).toContain('data-club="club-c" data-collected="false"');
    expect(html).toContain("collected");
    expect(html).toContain("remaining");
  });

  it("shows the collected/total count", () => {
    const html = renderToStaticMarkup(<ProgressChecklist progress={inProgress} />);
    expect(html).toContain("1 of 3 stamps collected");
    expect(html).not.toContain('data-completed="true"');
  });

  it("shows the completion state when every club is collected", () => {
    const html = renderToStaticMarkup(<ProgressChecklist progress={completed} />);
    expect(html).toContain('data-completed="true"');
    expect(html).toContain("Edition complete");
    expect(html).toContain("3 of 3 stamps collected");
    // Every club is collected.
    expect(html).not.toContain('data-collected="false"');
  });

  it("handles an edition with no clubs yet", () => {
    const html = renderToStaticMarkup(
      <ProgressChecklist progress={{ edition, clubs: [], collected: 0, total: 0, completed: false, completedAt: null }} />
    );
    expect(html).toContain("No run clubs in this edition yet.");
    expect(html).toContain("0 of 0 stamps collected");
  });
});
