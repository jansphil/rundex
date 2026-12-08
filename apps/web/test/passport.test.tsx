import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PassportHome } from "../src/passport/PassportHome";
import { RunsList } from "../src/passport/RunsTab";
import { ClubDetailView } from "../src/passport/ClubDetail";
import { StampDetailView } from "../src/passport/StampDetail";
import { ScanResultView } from "../src/passport/CameraTab";
import { RunDetailView } from "../src/passport/RunDetail";
import { parsePassportRoute } from "../src/passport/PassportApp";
import type { ClubDetail, PassportBody, PublicRun, ScanResultBody } from "../src/lib/api";

// Runner-facing Passport UI (spec issue #18): presentational components render
// as static markup, like the discovery pages — semantic HTML for a
// phone-sized viewport.

const edition = { id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31", status: "active" as const };

const emptyPassport: PassportBody = {
  edition,
  clubs: [
    { id: "club-b", logoUrl: null, stamped: false },
    { id: "club-a", logoUrl: "/logos/rheinufer.svg", stamped: false },
  ],
  collected: 0,
  total: 2,
  locked: false,
};

const oneStamp: PassportBody = {
  ...emptyPassport,
  clubs: [
    { id: "club-b", logoUrl: null, stamped: false },
    { id: "club-a", logoUrl: "/logos/rheinufer.svg", stamped: true },
  ],
  collected: 1,
  total: 2,
};

const lockedPassport: PassportBody = {
  ...oneStamp,
  edition: { ...edition, status: "ended" as const },
  locked: true,
};

describe("passport home (stories 1–6, 21)", () => {
  it("shows the edition header and the stamp count", () => {
    const html = renderToStaticMarkup(<PassportHome passport={oneStamp} onSelectClub={() => {}} />);
    expect(html).toContain("Düsseldorf");
    expect(html).toContain("2027-03-01 – 2027-03-31");
    expect(html).toContain("1/2");
  });

  it("renders the logo-only grid with dull vs vivid cells and no club names", () => {
    const html = renderToStaticMarkup(<PassportHome passport={oneStamp} onSelectClub={() => {}} />);
    expect(html).toContain('data-club="club-a" data-stamped="true"');
    expect(html).toContain('data-club="club-b" data-stamped="false"');
    expect(html).toContain("/logos/rheinufer.svg");
    // Logo-only: the grid never renders club names.
    expect(html).not.toContain("Laufclub");
    expect(html).not.toContain("Altstadt");
  });

  it("shows the dismissible empty-state hint only before the first stamp", () => {
    const empty = renderToStaticMarkup(<PassportHome passport={emptyPassport} onSelectClub={() => {}} />);
    expect(empty).toContain("QR code");
    expect(empty).toContain("Got it");
    const started = renderToStaticMarkup(<PassportHome passport={oneStamp} onSelectClub={() => {}} />);
    expect(started).not.toContain("Got it");
  });

  it("locks read-only when the edition has ended", () => {
    const html = renderToStaticMarkup(<PassportHome passport={lockedPassport} onSelectClub={() => {}} />);
    expect(html).toContain("locked read-only");
  });
});

const runs: PublicRun[] = [
  {
    id: "run-1",
    title: "Morning run",
    date: "2027-03-06",
    startTime: "2027-03-06T07:00:00+01:00",
    endTime: "2027-03-06T09:00:00+01:00",
    meetingPoint: "Rheinufer, Burgplatz",
    clubId: "club-a",
    clubName: "Laufclub Rheinufer",
  },
];

describe("runs tab (stories 8–9)", () => {
  it("lists future runs with club, time window and meeting point, linking to the club", () => {
    const html = renderToStaticMarkup(<RunsList edition={edition} runs={runs} onSelectClub={() => {}} />);
    expect(html).toContain("Morning run");
    expect(html).toContain("Laufclub Rheinufer");
    expect(html).toContain("07:00–09:00");
    expect(html).toContain("Rheinufer, Burgplatz");
    expect(html).toContain("#/clubs/club-a");
  });
});

describe("run detail (dev collect link)", () => {
  it("shows the collect QR code link when the API returned a dev qrToken", () => {
    const html = renderToStaticMarkup(<RunDetailView run={{ ...runs[0], qrToken: "abc123" }} />);
    expect(html).toContain("Morning run");
    expect(html).toContain("Laufclub Rheinufer");
    expect(html).toContain('href="/scan/abc123"');
    expect(html).toContain("Collect QR code (dev)");
  });

  it("hides the collect link when there is no dev qrToken (production / logged out)", () => {
    const html = renderToStaticMarkup(<RunDetailView run={runs[0]} />);
    expect(html).toContain("Morning run");
    expect(html).not.toContain("/scan/");
    expect(html).not.toContain("Collect QR code");
  });
});

const detail: ClubDetail = {
  club: { id: "club-a", name: "Laufclub Rheinufer", description: "Morning runs along the Rhine.", logoUrl: "/logos/rheinufer.svg" },
  edition,
  runs,
  stamp: {
    clubId: "club-a",
    scannedAt: "2027-03-06T08:12:00+01:00",
    runId: "run-1",
    runTitle: "Morning run",
    runDate: "2027-03-06",
    meetingPoint: "Rheinufer, Burgplatz",
  },
};

describe("club detail (stories 10, 15)", () => {
  it("stamped club: stamp card on top, then details, then upcoming runs", () => {
    const html = renderToStaticMarkup(<ClubDetailView detail={detail} />);
    const stampIdx = html.indexOf("Stamp collected");
    const detailsIdx = html.indexOf("About this club");
    const runsIdx = html.indexOf("Upcoming runs");
    expect(stampIdx).toBeGreaterThanOrEqual(0);
    expect(stampIdx).toBeLessThan(detailsIdx);
    expect(detailsIdx).toBeLessThan(runsIdx);
    expect(html).toContain("2027-03-06");
    expect(html).toContain("Morning run");
    expect(html).toContain("Rheinufer, Burgplatz");
    // Run titles link to the run detail page (#/runs/:id).
    expect(html).toContain('href="#/runs/run-1"');
  });

  it("unstamped club: logo and name, upcoming runs above the fold, details card below, no stamp card", () => {
    const html = renderToStaticMarkup(<ClubDetailView detail={{ ...detail, stamp: null }} />);
    expect(html).not.toContain("Stamp collected");
    expect(html).toContain("Laufclub Rheinufer");
    expect(html.indexOf("Upcoming runs")).toBeLessThan(html.indexOf("About this club"));
    expect(html).toContain("Meeting point: Rheinufer, Burgplatz");
    expect(html).toContain("Morning runs along the Rhine.");
  });
});

describe("stamp detail (stories 12, 14)", () => {
  it("shows the date collected, the run and its meeting point", () => {
    const html = renderToStaticMarkup(<StampDetailView detail={detail} />);
    expect(html).toContain("2027-03-06");
    expect(html).toContain("Morning run");
    expect(html).toContain("Rheinufer, Burgplatz");
    expect(html).toContain("stamp-in");
  });

  it("handles a club without a stamp", () => {
    const html = renderToStaticMarkup(<StampDetailView detail={{ ...detail, stamp: null }} />);
    expect(html).toContain("No stamp collected");
  });
});

describe("scan result (stories 12–13, 16–17)", () => {
  const stamped: ScanResultBody = {
    result: "stamped",
    stamp: { id: "s1", clubId: "club-a", runId: "run-1", scannedAt: "2027-03-06T08:12:00+01:00" },
    club: { id: "club-a", name: "Laufclub Rheinufer", logoUrl: "/logos/rheinufer.svg" },
    run: { id: "run-1", title: "Morning run", date: "2027-03-06", startTime: "2027-03-06T07:00:00+01:00", endTime: "2027-03-06T09:00:00+01:00", meetingPoint: "Rheinufer, Burgplatz" },
    message: "First stamp — gotta run 'em all!",
    collected: 1,
    total: 2,
  };

  it("stamped: stamp-in animation with the motivational message and a link to the stamp detail", () => {
    const html = renderToStaticMarkup(<ScanResultView result={stamped} onShowStamp={() => {}} />);
    expect(html).toContain('data-result="stamped"');
    expect(html).toContain("stamp-in");
    expect(html).toContain("First stamp");
    expect(html).toContain("em all!");
    expect(html).toContain("View stamp");
  });

  it("already-collected: friendly duplicate message, not an error", () => {
    const html = renderToStaticMarkup(
      <ScanResultView result={{ result: "already-collected", club: stamped.club }} onShowStamp={() => {}} />
    );
    expect(html).toContain('data-result="already-collected"');
    expect(html).toContain("Already collected");
    expect(html).toContain("Laufclub Rheinufer");
  });

  it("not-live and invalid: point to the runs tab", () => {
    for (const result of ["not-live", "invalid"] as const) {
      const html = renderToStaticMarkup(<ScanResultView result={{ result }} onShowStamp={() => {}} />);
      expect(html).toContain(`data-result="${result}"`);
      expect(html).toContain("Runs tab");
    }
  });
});

describe("passport routing", () => {
  it("parses tab and detail routes", () => {
    expect(parsePassportRoute("")).toEqual({ name: "tabs", tab: "passport" });
    expect(parsePassportRoute("#/runs")).toEqual({ name: "tabs", tab: "runs" });
    expect(parsePassportRoute("#/camera")).toEqual({ name: "tabs", tab: "camera" });
    expect(parsePassportRoute("#/profile")).toEqual({ name: "tabs", tab: "profile" });
    expect(parsePassportRoute("#/clubs/club-a")).toEqual({ name: "club", id: "club-a" });
    expect(parsePassportRoute("#/stamps/club-a")).toEqual({ name: "stamp", clubId: "club-a" });
    expect(parsePassportRoute("#/runs/run-1")).toEqual({ name: "run", id: "run-1" });
  });
});
