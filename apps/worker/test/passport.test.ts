import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env, SELF } from "cloudflare:test";
import { berlinDate, hashClubPassword, STAMP_MESSAGES } from "@rundex/domain";
import { insertEdition, insertRunClub, insertRun } from "@rundex/db";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__.map((m) => ({
  name: m.name,
  queries: m.sql
    .split(";")
    .map((q) => q.trim())
    .filter(Boolean),
}));

// Seam 2 (spec issue #18): HTTP-level e2e for the runner-facing Passport API —
// POST /api/scan, GET /api/passport, GET /api/clubs/:id. Runs are seeded
// directly in D1 with explicit ISO windows, the way Paobu seeds data.

const BASE = "http://localhost";
const EDITION = "edition-passport-active";

function berlinDateOffset(days: number): string {
  return berlinDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
}

function windowAroundNow(startOffsetMs: number, endOffsetMs: number) {
  return {
    startTime: new Date(Date.now() + startOffsetMs).toISOString(),
    endTime: new Date(Date.now() + endOffsetMs).toISOString(),
  };
}

async function seedRun(clubId: string, window: { startTime: string; endTime: string }, qrToken: string, meetingPointLabel: string | null = null) {
  await insertRun(env.DB, {
    id: `run-${qrToken}`,
    clubId,
    title: `Run ${qrToken}`,
    startTime: window.startTime,
    endTime: window.endTime,
    meetingPointLabel,
    qrToken,
  });
}

async function loginRunner(email: string): Promise<string> {
  const res = await SELF.fetch(`${BASE}/api/auth/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  expect(res.status).toBe(200);
  const magicLink = (await res.json()) as { devMagicLink: string };
  const verify = await SELF.fetch(magicLink.devMagicLink, { redirect: "manual" });
  expect(verify.status).toBe(302);
  const cookie = verify.headers.get("set-cookie")?.match(/rundex_session=([^;]+)/)?.[1];
  expect(cookie).toBeTruthy();
  return cookie!;
}

async function apiScan(code: string, cookie?: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await SELF.fetch(`${BASE}/api/scan`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code }),
    ...(cookie ? { headers: { "content-type": "application/json", cookie: `rundex_session=${cookie}` } } : {}),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

async function apiGet(path: string, cookie?: string): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = await SELF.fetch(`${BASE}${path}`, {
    headers: cookie ? { cookie: `rundex_session=${cookie}` } : {},
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, migrations);
  await insertEdition(env.DB, {
    id: EDITION,
    city: "Düsseldorf",
    startDate: berlinDateOffset(-2),
    endDate: berlinDateOffset(2),
  });
  await insertRunClub(env.DB, {
    id: "club-a",
    editionId: EDITION,
    name: "Laufclub Rheinufer",
    description: "Morning runs along the Rhine.",
    logoUrl: "/logos/rheinufer.svg",
    stampUrl: "/stamps/rheinufer.svg",
    websiteUrl: "https://www.paoburun.com/",
    stravaUrl: "https://www.strava.com/clubs/1930413",
    instagramUrl: "https://www.instagram.com/paobu_running/",
    username: "rheinufer",
    passwordHash: await hashClubPassword("rheinufer-secret"),
  });
  await insertRunClub(env.DB, {
    id: "club-b",
    editionId: EDITION,
    name: "Altstadt Runners",
    description: "Evening runs through the old town.",
    logoUrl: null,
    username: "altstadt",
    passwordHash: await hashClubPassword("altstadt-secret"),
  });
  await seedRun("club-a", windowAroundNow(-60_000, 3_600_000), "token-live-a", "Rheinufer, Burgplatz");
  await seedRun("club-a", windowAroundNow(60_000, 3_600_000), "token-future-a");
  await seedRun("club-b", windowAroundNow(-60_000, 3_600_000), "token-live-b", "Altstadt, Marktplatz");
});

describe("POST /api/scan (spec issue #18)", () => {
  it("requires a session", async () => {
    const { status, body } = await apiScan("token-live-a");
    expect(status).toBe(401);
    expect(body.error).toBe("not_authenticated");
  });

  it("stamped: an active run's code awards the stamp with the next pool message", async () => {
    const cookie = await loginRunner("stamped@example.com");
    const { status, body } = await apiScan("token-live-a", cookie);
    expect(status).toBe(200);
    expect(body.result).toBe("stamped");
    expect(body.message).toBe(STAMP_MESSAGES[0]);
    expect(body.collected).toBe(1);
    expect(body.total).toBe(2);
    const stamp = body.stamp as Record<string, unknown>;
    expect(stamp.clubId).toBe("club-a");
    expect(stamp.runId).toBe("run-token-live-a");
    expect(typeof stamp.scannedAt).toBe("string");
    const club = body.club as Record<string, unknown>;
    expect(club.name).toBe("Laufclub Rheinufer");
    const run = body.run as Record<string, unknown>;
    expect(run.meetingPointLabel).toBe("Rheinufer, Burgplatz");
  });

  it("already-collected: rescanning the same club in the same edition is friendly, not an error", async () => {
    const cookie = await loginRunner("dupe@example.com");
    const first = await apiScan("token-live-a", cookie);
    expect(first.body.result).toBe("stamped");
    const { status, body } = await apiScan("token-live-a", cookie);
    expect(status).toBe(200);
    expect(body.result).toBe("already-collected");
    expect((body.club as Record<string, unknown>).name).toBe("Laufclub Rheinufer");
  });

  it("shows the next message in the fixed pool in order for each collected stamp", async () => {
    const cookie = await loginRunner("sequence@example.com");
    const first = await apiScan("token-live-a", cookie);
    expect(first.body.message).toBe(STAMP_MESSAGES[0]);
    const second = await apiScan("token-live-b", cookie);
    expect(second.body.result).toBe("stamped");
    expect(second.body.message).toBe(STAMP_MESSAGES[1]);
    expect(second.body.collected).toBe(2);
  });

  it("not-live: a code outside its run's time window", async () => {
    const cookie = await loginRunner("early@example.com");
    const { status, body } = await apiScan("token-future-a", cookie);
    expect(status).toBe(200);
    expect(body.result).toBe("not-live");
  });

  it("invalid: an unrecognized code", async () => {
    const cookie = await loginRunner("invalid@example.com");
    const { status, body } = await apiScan("no-such-code", cookie);
    expect(status).toBe(200);
    expect(body.result).toBe("invalid");
    const malformed = await apiScan("!!!not-a-code!!!", cookie);
    expect(malformed.body.result).toBe("invalid");
  });
});

describe("GET /api/passport (spec issue #18)", () => {
  it("requires a session", async () => {
    const { status } = await apiGet("/api/passport");
    expect(status).toBe(401);
  });

  it("returns the edition, the stamp count and the logo-only club grid state", async () => {
    const cookie = await loginRunner("passport@example.com");
    await apiScan("token-live-a", cookie);
    const { status, body } = await apiGet("/api/passport", cookie);
    expect(status).toBe(200);
    const edition = body.edition as Record<string, unknown>;
    expect(edition.id).toBe(EDITION);
    expect(edition.city).toBe("Düsseldorf");
    expect(edition.status).toBe("active");
    expect(body.collected).toBe(1);
    expect(body.total).toBe(2);
    expect(body.locked).toBe(false);
    const clubs = body.clubs as Record<string, unknown>[];
    expect(clubs).toHaveLength(2);
    // Alphabetical by club name: Altstadt Runners first, no club names in the payload.
    expect(clubs[0].id).toBe("club-b");
    expect(clubs[0].stamped).toBe(false);
    expect(clubs[0]).not.toHaveProperty("name");
    expect(clubs[0].impression).toMatchObject({ color: expect.any(String), tilt: expect.any(Number) });
    expect(clubs[1].id).toBe("club-a");
    expect(clubs[1].stamped).toBe(true);
    expect(clubs[1].logoUrl).toBe("/logos/rheinufer.svg");
    expect(clubs[1].stampUrl).toBe("/stamps/rheinufer.svg");
  });

  it("keeps the club ink color and personal placement consistent across views", async () => {
    const runner = await loginRunner("first-impression@example.com");
    const otherRunner = await loginRunner("second-impression@example.com");
    const scan = await apiScan("token-live-a", runner);
    const otherScan = await apiScan("token-live-a", otherRunner);
    const passport = await apiGet("/api/passport", runner);
    const detail = await apiGet("/api/clubs/club-a", runner);
    const impression = scan.body.impression as Record<string, unknown>;
    const otherImpression = otherScan.body.impression as Record<string, unknown>;
    const clubs = passport.body.clubs as Record<string, unknown>[];
    expect(impression.color).toBe(otherImpression.color);
    expect(impression).not.toEqual(otherImpression);
    expect(clubs[1].impression).toEqual(impression);
    expect(detail.body.stamp).toMatchObject({ impression });
    expect(detail.body.club).toMatchObject({ logoUrl: "/logos/rheinufer.svg", stampUrl: "/stamps/rheinufer.svg" });
    expect(passport.body).not.toHaveProperty("runnerId");
  });
});

describe("GET /api/runs (story 8: future runs from today only)", () => {
  it("returns only runs whose window has not ended yet", async () => {
    // A run earlier today whose window already ended must not be listed.
    await seedRun("club-b", windowAroundNow(-3_600_000, -60_000), "token-past-b");
    const { status, body } = await apiGet("/api/runs");
    expect(status).toBe(200);
    const runs = body.runs as { id: string; title: string }[];
    const ids = runs.map((r) => r.id);
    expect(ids).toContain("run-token-live-a");
    expect(ids).toContain("run-token-live-b");
    expect(ids).not.toContain("run-token-past-b");
    // A future run is listed; an ended one is not.
    expect(ids).toContain("run-token-future-a");
  });
});

describe("GET /api/clubs/:id (spec issue #18)", () => {
  it("unstamped club: detail with upcoming runs, no stamp record", async () => {
    const cookie = await loginRunner("detail@example.com");
    const { status, body } = await apiGet("/api/clubs/club-b", cookie);
    expect(status).toBe(200);
    const club = body.club as Record<string, unknown>;
    expect(club.name).toBe("Altstadt Runners");
    expect(club.logoUrl).toBeNull();
    expect(body.stamp).toBeNull();
    const runs = body.runs as Record<string, unknown>[];
    expect(runs).toHaveLength(1);
    expect(runs[0].meetingPointLabel).toBe("Altstadt, Marktplatz");
    expect(runs[0].clubName).toBe("Altstadt Runners");
  });

  it("stamped club: includes the stamp record with date, run and meeting point", async () => {
    const cookie = await loginRunner("stamped-detail@example.com");
    await apiScan("token-live-a", cookie);
    const { status, body } = await apiGet("/api/clubs/club-a", cookie);
    expect(status).toBe(200);
    const stamp = body.stamp as Record<string, unknown>;
    expect(stamp).not.toBeNull();
    expect(stamp.clubId).toBe("club-a");
    expect(stamp.runId).toBe("run-token-live-a");
    expect(stamp.runTitle).toBe("Run token-live-a");
    expect(stamp.meetingPointLabel).toBe("Rheinufer, Burgplatz");
    expect(typeof stamp.scannedAt).toBe("string");
    // Upcoming runs of the club are listed too (planning info).
    expect(Array.isArray(body.runs)).toBe(true);
  });

  it("unknown club: 404", async () => {
    const { status } = await apiGet("/api/clubs/no-such-club");
    expect(status).toBe(404);
  });

  it("includes the club's social links when set, omits them when not", async () => {
    const withLinks = await apiGet("/api/clubs/club-a");
    expect(withLinks.status).toBe(200);
    const clubA = withLinks.body.club as Record<string, unknown>;
    expect(clubA.websiteUrl).toBe("https://www.paoburun.com/");
    expect(clubA.stravaUrl).toBe("https://www.strava.com/clubs/1930413");
    expect(clubA.instagramUrl).toBe("https://www.instagram.com/paobu_running/");

    const withoutLinks = await apiGet("/api/clubs/club-b");
    expect(withoutLinks.status).toBe(200);
    const clubB = withoutLinks.body.club as Record<string, unknown>;
    expect("websiteUrl" in clubB).toBe(false);
    expect("stravaUrl" in clubB).toBe(false);
    expect("instagramUrl" in clubB).toBe(false);
  });
});
