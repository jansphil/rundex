import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ClubList, parseDiscoveryRoute } from "../src/discovery/DiscoveryApp";
import { ClubDetailView } from "../src/ClubDetailView";
import { RunDetailView } from "../src/RunDetailView";
import type { ClubDetail, PublicClub, PublicRun } from "../src/lib/api";
import { timeWindow } from "../src/lib/text";
import { I18nProvider } from "../src/i18n";

// Discovery UI tests (ticket #6): the presentational lists/detail render the
// seeded clubs and runs (title, club, time window, meeting point), and the
// hash routes parse. Rendering is checked as static markup — the pages are
// plain semantic HTML that renders on a phone-sized viewport.
//
// Club and run detail pages share the same components as the logged-in
// passport app (src/ClubDetailView.tsx, src/RunDetailView.tsx), configured
// without the stamp memento. Hash routes carry ?from= context for
// bidirectional back navigation, same pattern as the passport app.

function render(element: React.ReactElement): string {
  return renderToStaticMarkup(<I18nProvider initialLocale="en">{element}</I18nProvider>);
}

const clubs: PublicClub[] = [
  { id: "club-a", name: "Laufclub Rheinufer", description: "Morning runs along the Rhine.", logoUrl: null },
  { id: "club-b", name: "Altstadt Runners", description: "Evening runs through the old town.", logoUrl: null },
];

const runs: PublicRun[] = [
  {
    id: "run-1",
    title: "Morning run at the Rhine",
    date: "2027-03-06",
    description: "Easy 5k along the Rhine.",
    startTime: "2027-03-06T07:00:00+01:00",
    endTime: "2027-03-06T09:00:00+01:00",
    meetingPointLabel: "Rheinufer, Burgplatz",
    meetingPointAddress: "Burgplatz, 40213 Düsseldorf",
    distance: "5 km",
    pace: "6:00–7:00 min/km",
    clubId: "club-a",
    clubName: "Laufclub Rheinufer",
  },
  {
    id: "run-2",
    title: "Evening run through the old town",
    date: "2027-03-13",
    startTime: "2027-03-13T18:00:00+01:00",
    endTime: "2027-03-13T20:00:00+01:00",
    meetingPointLabel: null,
    meetingPointAddress: null,
    description: null,
    distance: null,
    pace: null,
    clubId: "club-b",
    clubName: "Altstadt Runners",
  },
];

describe("hash routes", () => {
  it("parses the discovery routes", () => {
    expect(parseDiscoveryRoute("")).toEqual({ name: "home" });
    expect(parseDiscoveryRoute("#/")).toEqual({ name: "home" });
    expect(parseDiscoveryRoute("#/clubs")).toEqual({ name: "home" });
    expect(parseDiscoveryRoute("#/clubs/club-a")).toEqual({ name: "club", id: "club-a", fromRun: undefined });
    expect(parseDiscoveryRoute("#/runs")).toEqual({ name: "home" });
    expect(parseDiscoveryRoute("#/runs/run-1")).toEqual({ name: "run", id: "run-1", fromClub: undefined });
  });

  it("parses ?from= context for bidirectional back navigation", () => {
    expect(parseDiscoveryRoute("#/runs/run-1?from=clubs/club-a")).toEqual(
      { name: "run", id: "run-1", fromClub: "club-a" }
    );
    expect(parseDiscoveryRoute("#/clubs/club-a?from=runs/run-1")).toEqual(
      { name: "club", id: "club-a", fromRun: "run-1" }
    );
  });
});

describe("time window", () => {
  it("formats the Europe/Berlin HH:MM–HH:MM window from ISO datetimes", () => {
    expect(timeWindow("2027-03-06T07:00:00+01:00", "2027-03-06T09:00:00+01:00")).toBe("07:00–09:00");
  });
});

describe("club list", () => {
  it("shows every club of the current edition, each linking to its detail page", () => {
    const html = render(<ClubList clubs={clubs} />);
    expect(html).toContain("Laufclub Rheinufer");
    expect(html).toContain("Altstadt Runners");
    expect(html).toContain("Morning runs along the Rhine.");
    expect(html).toContain('href="#/clubs/club-a"');
    expect(html).toContain('href="#/clubs/club-b"');
  });
});

describe("club detail (shared component, discovery context)", () => {
  const detail: ClubDetail = {
    club: { ...clubs[0], websiteUrl: undefined, stravaUrl: undefined, instagramUrl: undefined },
    edition: null,
    runs: [runs[0]],
    stamp: null,
  };

  it("shows the club with its upcoming runs linking to the run detail with club context", () => {
    const html = render(
      <ClubDetailView
        detail={detail}
        showMemento={false}
        runHref={(run) => `#/runs/${encodeURIComponent(run.id)}?from=clubs/${encodeURIComponent(detail.club.id)}`}
      />
    );
    expect(html).toContain("Laufclub Rheinufer");
    expect(html).toContain("Morning runs along the Rhine.");
    expect(html).toContain("Morning run at the Rhine");
    expect(html).toContain("07:00–09:00");
    expect(html).toContain("Rheinufer, Burgplatz");
    // Run links carry ?from=clubs/:id so the run page can navigate back.
    expect(html).toContain('href="#/runs/run-1?from=clubs/club-a"');
    // No stamp memento in the logged-out context.
    expect(html).not.toContain("rundex-memento");
    expect(html).not.toContain("In your passport");
    expect(html).not.toContain("A stamp to discover");
  });

  it("shows the club's social links as an icon row when set, nothing when not", () => {
    const withLinks: ClubDetail = {
      ...detail,
      club: { ...detail.club, websiteUrl: "https://www.paoburun.com/", instagramUrl: "https://www.instagram.com/paobu_running/" },
    };
    const html = render(
      <ClubDetailView
        detail={withLinks}
        showMemento={false}
        runHref={(run) => `#/runs/${encodeURIComponent(run.id)}?from=clubs/${encodeURIComponent(detail.club.id)}`}
      />
    );
    expect(html).toContain('data-network="website"');
    expect(html).toContain('data-network="instagram"');
    expect(html).not.toContain('data-network="strava"');
    const noLinks = render(
      <ClubDetailView
        detail={detail}
        showMemento={false}
        runHref={(run) => `#/runs/${encodeURIComponent(run.id)}?from=clubs/${encodeURIComponent(detail.club.id)}`}
      />
    );
    expect(noLinks).not.toContain("social-links");
  });
});

describe("run detail (shared component, discovery context)", () => {
  it("shows the run time, date, and meeting point", () => {
    const html = render(
      <RunDetailView
        run={runs[0]}
        clubHref={`#/clubs/${encodeURIComponent(runs[0].clubId)}?from=runs/${encodeURIComponent(runs[0].id)}`}
      />
    );
    expect(html).toContain("Morning run at the Rhine");
    expect(html).toContain("Laufclub Rheinufer");
    expect(html).toContain("Saturday, March 6, 2027");
    expect(html).toContain("07:00–09:00");
    expect(html).toContain("Rheinufer, Burgplatz");
    // Club link carries ?from=runs/:id so the club page can navigate back.
    expect(html).toContain('href="#/clubs/club-a?from=runs/run-1"');
    // No stamp memento in the logged-out context.
    expect(html).not.toContain("rundex-memento");
  });
});

describe("localized club descriptions (critique F16)", () => {
  it("renders the German description in the German UI", () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="de">
        <ClubList
          clubs={[
            {
              id: "club-a",
              name: "Laufclub Rheinufer",
              description: "Morning runs along the Rhine.",
              descriptionDe: "Morgenläufe entlang des Rheins.",
              logoUrl: null,
            },
          ]}
        />
      </I18nProvider>
    );
    expect(html).toContain("Morgenläufe entlang des Rheins.");
    expect(html).not.toContain("Morning runs along the Rhine.");
  });

  it("tags the fallback description with its language in the German UI", () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="de">
        <ClubList
          clubs={[{ id: "club-a", name: "Laufclub Rheinufer", description: "Morning runs along the Rhine.", logoUrl: null }]}
        />
      </I18nProvider>
    );
    expect(html).toContain('lang="en"');
    expect(html).toContain("Morning runs along the Rhine.");
  });
});
