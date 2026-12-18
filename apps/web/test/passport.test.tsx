import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PassportHome } from "../src/passport/PassportHome";
import { RunsList } from "../src/passport/RunsList";
import { ClubDetailView } from "../src/passport/ClubDetail";
import { RunDetailView } from "../src/passport/RunDetail";
import { parsePassportRoute } from "../src/passport/PassportApp";
import type { ClubDetail, PassportBody, PublicRun } from "../src/lib/api";

// Runner-facing Passport UI (spec issue #18): presentational components render
// as static markup, like the discovery pages — semantic HTML for a
// phone-sized viewport.

const edition = { id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31", status: "active" as const };

const impression = { color: "#9e302d", offsetX: 2, offsetY: -3, tilt: 5 };

const emptyPassport: PassportBody = {
  edition,
  clubs: [
    { id: "club-b", logoUrl: null, stamped: false, impression },
    { id: "club-a", logoUrl: "/logos/rheinufer.svg", stamped: false, impression },
  ],
  collected: 0,
  total: 2,
  locked: false,
};

const oneStamp: PassportBody = {
  ...emptyPassport,
  clubs: [
    { id: "club-b", logoUrl: null, stamped: false, impression },
    { id: "club-a", logoUrl: "/logos/rheinufer.svg", stampUrl: "/stamps/rheinufer.svg", stamped: true, impression },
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
  it("shows the edition header with local dates and the stamp count at the progress bar", () => {
    const html = renderToStaticMarkup(<PassportHome passport={oneStamp} onSelectClub={() => {}} />);
    expect(html).toContain("Düsseldorf");
    expect(html).toContain("March 1 – March 31");
    expect(html).toContain("1/2");
    expect(html).toContain('class="progress-count"');
  });

  it("heads the passport card with the motivational line, not a label", () => {
    const html = renderToStaticMarkup(<PassportHome passport={oneStamp} onSelectClub={() => {}} />);
    expect(html).toContain("1 collected, only one more to go!");
    expect(html).not.toContain("Stamps collected");
    expect(renderToStaticMarkup(<PassportHome passport={emptyPassport} onSelectClub={() => {}} />)).toContain(
      "Your first stamp is waiting. 2 clubs to discover."
    );
  });

  it("drops the intro subtitle and the tap-a-stamp invitation", () => {
    const html = renderToStaticMarkup(<PassportHome passport={oneStamp} onSelectClub={() => {}} />);
    expect(html).not.toContain("Run together. Collect the memories.");
    expect(html).not.toContain("Tap a stamp to meet its club.");
  });

  it("mentions the prize eligibility after the steps", () => {
    const html = renderToStaticMarkup(<PassportHome passport={oneStamp} onSelectClub={() => {}} />);
    expect(html).toContain("eligible for prizes");
  });

  it("shows two gray guides and one impression using the separate stamp artwork", () => {
    const html = renderToStaticMarkup(<PassportHome passport={oneStamp} onSelectClub={() => {}} />);
    expect(html).toContain('data-club="club-a" data-stamped="true"');
    expect(html).toContain('data-club="club-b" data-stamped="false"');
    expect(html).toContain("/stamps/rheinufer.svg");
    expect(html).not.toContain("/logos/rheinufer.svg");
    expect(html.match(/class="stamp-guide"/g)).toHaveLength(2);
    expect(html.match(/class="stamp-ink"/g)).toHaveLength(1);
    expect(html).toContain("--stamp-color:#9e302d");
    expect(html).toContain("--stamp-x:2%;--stamp-y:-3%;--stamp-angle:5deg");
    expect(html).toContain('class="stamp-shape" data-stamp-slot="1"');
    // Logo-only: the grid never renders club names.
    expect(html).not.toContain("Laufclub");
    expect(html).not.toContain("Altstadt");
  });

  it("only adds the landing celebration to the newly collected stamp", () => {
    const html = renderToStaticMarkup(
      <PassportHome passport={oneStamp} onSelectClub={() => {}} justCollected="club-a" />
    );
    expect(html.match(/class="stamp just-collected"/g)).toHaveLength(1);
    expect(html.match(/class="stamp-confetti"/g)).toHaveLength(1);
    expect(renderToStaticMarkup(<PassportHome passport={oneStamp} onSelectClub={() => {}} />))
      .not.toContain("stamp-confetti");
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
    description: null,
    startTime: "2027-03-06T07:00:00+01:00",
    endTime: "2027-03-06T09:00:00+01:00",
    meetingPointLabel: "Rheinufer, Burgplatz",
    meetingPointAddress: "Burgplatz, 40213 Düsseldorf",
    distance: "5 km",
    pace: "6:00–7:00 min/km",
    clubId: "club-a",
    clubName: "Laufclub Rheinufer",
  },
];

describe("upcoming runs list (prototype run rows)", () => {
  it("lists runs in the prototype format, linking to the run detail page", () => {
    const html = renderToStaticMarkup(<RunsList runs={runs} />);
    expect(html).toContain("Morning run");
    expect(html).toContain("Laufclub Rheinufer · Rheinufer, Burgplatz");
    // 2027-03-06 is a Saturday; details line: weekday, time window, distance, pace.
    expect(html).toContain("Sat, 07:00–09:00 · 5 km · 6:00–7:00 min/km");
    expect(html).toContain('href="#/runs/run-1"');
    expect(html).not.toContain("#/clubs/club-a");
  });
});

describe("run detail (prototype run page)", () => {
  it("shows the hero, date line, distance/pace facts and the meeting point", () => {
    const html = renderToStaticMarkup(<RunDetailView run={runs[0]} />);
    expect(html).toContain("Morning run");
    // The hosting-club link carries the run context so the club page can go back here.
    expect(html).toContain('href="#/clubs/club-a?from=runs/run-1"');
    expect(html).toContain("Saturday, March 6, 2027");
    expect(html).toContain("07:00–09:00");
    expect(html).toContain("Distance");
    expect(html).toContain("5 km");
    expect(html).toContain("Pace");
    expect(html).toContain("6:00–7:00 min/km");
    expect(html).toContain("Meeting point");
    expect(html).toContain("Rheinufer, Burgplatz");
    expect(html).toContain("Open in Google Maps");
    expect(html).toContain("Open in Apple Maps");
    expect(html).toContain("maps.apple.com");
    // No dev collect link, no date/time facts duplicating the date line.
    expect(html).not.toContain("/scan/");
    expect(html).not.toContain("Collect QR code");
  });

  it("shows the collected/uncollected memento after the run information", () => {
    const collected = renderToStaticMarkup(
      <RunDetailView
        run={runs[0]}
        passportIndex={1}
        memento={{ clubId: "club-a", name: "Laufclub Rheinufer", logoUrl: null, stamped: true, impression, collectedAt: "2027-03-06T08:12:00+01:00", runTitle: "Morning run" }}
      />
    );
    expect(collected).toContain("In your passport");
    expect(collected).toContain('class="stamp-shape" data-stamp-slot="1"');
    expect(collected).toContain("--stamp-angle:5deg");
    expect(collected.indexOf('class="run-hero"')).toBeLessThan(collected.indexOf("In your passport"));
    expect(collected.indexOf("Open in Apple Maps")).toBeLessThan(collected.indexOf("In your passport"));
    expect(collected).toContain("Collected March 6, 2027.");
    expect(collected).toContain("Run: Morning run");
    const uncollected = renderToStaticMarkup(
      <RunDetailView run={runs[0]} memento={{ clubId: "club-a", name: "Laufclub Rheinufer", logoUrl: null, stamped: false }} />
    );
    expect(uncollected).toContain("A stamp to discover");
    expect(uncollected.indexOf("Open in Apple Maps")).toBeLessThan(uncollected.indexOf("A stamp to discover"));
    expect(uncollected).toContain("Run with Laufclub Rheinufer and collect their stamp.");
  });
});

const detail: ClubDetail = {
  club: { id: "club-a", name: "Laufclub Rheinufer", description: "Morning runs along the Rhine.", logoUrl: "/logos/rheinufer.svg", stampUrl: "/stamps/rheinufer.svg" },
  edition,
  runs,
  stamp: {
    clubId: "club-a",
    scannedAt: "2027-03-06T08:12:00+01:00",
    runId: "run-1",
    runTitle: "Morning run",
    runDate: "2027-03-06",
    impression,
    meetingPointLabel: "Rheinufer, Burgplatz",
    meetingPointAddress: "Burgplatz, 40213 Düsseldorf",
  },
};

describe("club detail (stories 10, 15)", () => {
  it("stamped club: hero, about, upcoming runs, then the memento", () => {
    const html = renderToStaticMarkup(<ClubDetailView detail={detail} passportIndex={1} />);
    const nameIdx = html.indexOf("Laufclub Rheinufer");
    const detailsIdx = html.indexOf("About the club");
    const stampIdx = html.indexOf("In your passport");
    const runsIdx = html.indexOf("Upcoming runs");
    expect(nameIdx).toBeGreaterThanOrEqual(0);
    expect(nameIdx).toBeLessThan(detailsIdx);
    expect(detailsIdx).toBeLessThan(runsIdx);
    expect(runsIdx).toBeLessThan(stampIdx);
    expect(html).toContain("Collected March 6, 2027.");
    expect(html).toContain("Run: Morning run");
    expect(html).toContain("Morning runs along the Rhine.");
    expect(html).toContain('src="/logos/rheinufer.svg"');
    expect(html).toContain("/stamps/rheinufer.svg");
    expect(html).toContain('class="stamp-ink"');
    expect(html).toContain('class="stamp-shape" data-stamp-slot="1"');
    expect(html).toContain("--stamp-angle:5deg");
    // Run titles link to the run detail page with club context (#/runs/:id?from=clubs/:id).
    expect(html).toContain('href="#/runs/run-1?from=clubs/club-a"');
  });

  it("unstamped club: same order, with the uncollected memento panel", () => {
    const html = renderToStaticMarkup(<ClubDetailView detail={{ ...detail, stamp: null }} />);
    expect(html).toContain("A stamp to discover");
    expect(html).toContain("Run with Laufclub Rheinufer and collect their stamp.");
    expect(html).not.toContain("In your passport");
    const detailsIdx = html.indexOf("About the club");
    const stampIdx = html.indexOf("A stamp to discover");
    const runsIdx = html.indexOf("Upcoming runs");
    expect(detailsIdx).toBeLessThan(runsIdx);
    expect(runsIdx).toBeLessThan(stampIdx);
    expect(html).toContain("Morning runs along the Rhine.");
  });

  it("treats a demo-collected stamp as collected", () => {
    const html = renderToStaticMarkup(
      <ClubDetailView detail={{ ...detail, stamp: null }} demoStamp={{ collectedAt: "2027-03-07T09:00:00+01:00", runTitle: "Morning run", runDate: "2027-03-06" }} demoImpression={impression} />
    );
    expect(html).toContain("In your passport");
    expect(html).toContain("Collected March 7, 2027.");
    expect(html).toContain('class="stamp-ink"');
    expect(html).toContain("Run: Morning run");
  });

  it("shows the club's social links as an icon row under About, only when set", () => {
    const withLinks: ClubDetail = {
      ...detail,
      club: {
        ...detail.club,
        websiteUrl: "https://www.paoburun.com/",
        stravaUrl: "https://www.strava.com/clubs/1930413",
        instagramUrl: "https://www.instagram.com/paobu_running/",
      },
    };
    const html = renderToStaticMarkup(<ClubDetailView detail={withLinks} passportIndex={1} />);
    const aboutIdx = html.indexOf("About the club");
    const linksIdx = html.indexOf('class="social-links"');
    const runsIdx = html.indexOf("Upcoming runs");
    expect(linksIdx).toBeGreaterThan(aboutIdx);
    expect(linksIdx).toBeLessThan(runsIdx);
    expect(html).toContain('data-network="website"');
    expect(html).toContain('data-network="strava"');
    expect(html).toContain('data-network="instagram"');
    // No links set: the row renders nothing at all.
    expect(renderToStaticMarkup(<ClubDetailView detail={detail} passportIndex={1} />)).not.toContain("social-links");
  });
});

describe("passport routing", () => {
  it("parses home, club and run routes", () => {
    expect(parsePassportRoute("")).toEqual({ name: "home" });
    expect(parsePassportRoute("#/")).toEqual({ name: "home" });
    expect(parsePassportRoute("#/runs")).toEqual({ name: "home" });
    expect(parsePassportRoute("#/camera")).toEqual({ name: "home" });
    expect(parsePassportRoute("#/profile")).toEqual({ name: "home" });
    expect(parsePassportRoute("#/clubs/club-a")).toEqual({ name: "club", id: "club-a", fromRun: undefined });
    expect(parsePassportRoute("#/clubs/club-a?from=runs/run-1")).toEqual({ name: "club", id: "club-a", fromRun: "run-1" });
    expect(parsePassportRoute("#/runs/run-1")).toEqual({ name: "run", id: "run-1", fromClub: undefined });
    expect(parsePassportRoute("#/runs/run-1?from=clubs/club-a")).toEqual({ name: "run", id: "run-1", fromClub: "club-a" });
  });
});
