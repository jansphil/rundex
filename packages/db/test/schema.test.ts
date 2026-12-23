import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env } from "cloudflare:test";
import migrationSql from "../migrations/0001_initial.sql";
import magicLinksSql from "../migrations/0002_magic_links.sql";
import distancePaceSql from "../migrations/0006_run_distance_pace.sql";
import runRefinementsSql from "../migrations/0007_run_description_meeting_point.sql";
import stampArtworkSql from "../migrations/0008_run_club_stamp_artwork.sql";
import socialLinksSql from "../migrations/0010_run_club_social_links.sql";
import descriptionDeSql from "../migrations/0011_club_description_de.sql";
import {
  insertEdition,
  insertRunClub,
  insertRunner,
  insertRun,
  insertStamp,
  getRunClubById,
  getStampsForRunner,
  getRunnerByEmail,
  updateRunnerDisplayName,
  createMagicLink,
  getMagicLinkByTokenHash,
  markMagicLinkUsed,
  createSession,
  getValidSessionByTokenHash,
  deleteSession,
} from "../src/index";

beforeAll(async () => {
  const migrations = [
    {
      name: "0001_initial.sql",
      queries: migrationSql
        .split(";")
        .map((q) => q.trim())
        .filter(Boolean),
    },
    {
      name: "0002_magic_links.sql",
      queries: magicLinksSql
        .split(";")
        .map((q) => q.trim())
        .filter(Boolean),
    },
    {
      name: "0006_run_distance_pace.sql",
      queries: distancePaceSql
        .split(";")
        .map((q) => q.trim())
        .filter(Boolean),
    },
    {
      name: "0007_run_description_meeting_point.sql",
      queries: runRefinementsSql
        .split(";")
        .map((q) => q.trim())
        .filter(Boolean),
    },
    { name: "0008_run_club_stamp_artwork.sql", queries: stampArtworkSql.split(";").map((q) => q.trim()).filter(Boolean) },
    { name: "0010_run_club_social_links.sql", queries: socialLinksSql.split(";").map((q) => q.trim()).filter(Boolean) },
    { name: "0011_club_description_de.sql", queries: descriptionDeSql.split(";").map((q) => q.trim()).filter(Boolean) },
  ];
  await applyD1Migrations(env.DB, migrations);
});

async function seed() {
  await insertEdition(env.DB, { id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" });
  await insertRunClub(env.DB, { id: "club-1", editionId: "edition-2027-03", name: "Laufclub Rheinufer", description: "", username: "rheinufer", passwordHash: "hash" });
  await insertRunner(env.DB, { id: "runner-1", email: "lena@example.com", displayName: "Lena" });
  await insertRun(env.DB, { id: "run-1", clubId: "club-1", title: "Morning run", description: "Easy 5k along the Rhine.", startTime: "2027-03-06T07:00:00+01:00", endTime: "2027-03-06T09:00:00+01:00", meetingPointLabel: "Rheinufer, Burgplatz", meetingPointAddress: "Burgplatz, 40213 Düsseldorf", qrToken: "qr-token-1" });
}

describe("D1 schema", () => {
  it("creates all glossary tables", async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
    ).all<{ name: string }>();
    const names = results.map((r) => r.name);
    for (const table of ["editions", "run_clubs", "runs", "runners", "sessions", "stamps"]) {
      expect(names).toContain(table);
    }
  });

  it("runs table has description + meeting point label/address and no separate date column", async () => {
    const { results } = await env.DB.prepare("PRAGMA table_info(runs)").all<{ name: string }>();
    const columns = results.map((r) => r.name);
    expect(columns).toContain("description");
    expect(columns).toContain("meeting_point_label");
    expect(columns).toContain("meeting_point_address");
    expect(columns).not.toContain("date");
    expect(columns).not.toContain("meeting_point");
  });

  it("run_clubs table has the optional social link columns", async () => {
    const { results } = await env.DB.prepare("PRAGMA table_info(run_clubs)").all<{ name: string }>();
    const columns = results.map((r) => r.name);
    expect(columns).toContain("website_url");
    expect(columns).toContain("strava_url");
    expect(columns).toContain("instagram_url");
  });

  it("stores and returns a run club's social links, null when not set", async () => {
    await insertEdition(env.DB, { id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" });
    await insertRunClub(env.DB, {
      id: "club-social",
      editionId: "edition-2027-03",
      name: "Social Club",
      username: "social",
      passwordHash: "hash",
      websiteUrl: "https://www.paoburun.com/",
      stravaUrl: "https://www.strava.com/clubs/1930413",
      instagramUrl: "https://www.instagram.com/paobu_running/",
    });
    const club = await getRunClubById(env.DB, "club-social");
    expect(club?.websiteUrl).toBe("https://www.paoburun.com/");
    expect(club?.stravaUrl).toBe("https://www.strava.com/clubs/1930413");
    expect(club?.instagramUrl).toBe("https://www.instagram.com/paobu_running/");

    await insertRunClub(env.DB, { id: "club-plain", editionId: "edition-2027-03", name: "Plain Club", username: "plain", passwordHash: "hash" });
    const plain = await getRunClubById(env.DB, "club-plain");
    expect(plain?.websiteUrl).toBeNull();
    expect(plain?.stravaUrl).toBeNull();
    expect(plain?.instagramUrl).toBeNull();
  });

  it("stores and returns a run club's German description, empty when unset (critique F16)", async () => {
    await insertEdition(env.DB, { id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" });
    await insertRunClub(env.DB, {
      id: "club-de",
      editionId: "edition-2027-03",
      name: "Deutscher Club",
      username: "deutsch",
      passwordHash: "hash",
      description: "Morning runs along the Rhine.",
      descriptionDe: "Morgenläufe entlang des Rheins.",
    });
    const club = await getRunClubById(env.DB, "club-de");
    expect(club?.description).toBe("Morning runs along the Rhine.");
    expect(club?.descriptionDe).toBe("Morgenläufe entlang des Rheins.");

    await insertRunClub(env.DB, { id: "club-node", editionId: "edition-2027-03", name: "Plain Club", username: "plain-de", passwordHash: "hash" });
    const plain = await getRunClubById(env.DB, "club-node");
    expect(plain?.descriptionDe).toBe("");
  });

  it("records a stamp for a runner", async () => {
    await seed();
    await insertStamp(env.DB, { id: "stamp-1", runnerId: "runner-1", clubId: "club-1", editionId: "edition-2027-03", runId: "run-1", scannedAt: "2027-03-06T08:00:00+01:00" });
    const stamps = await getStampsForRunner(env.DB, "runner-1", "edition-2027-03");
    expect(stamps).toHaveLength(1);
    expect(stamps[0].clubId).toBe("club-1");
  });

  it("enforces one stamp per runner per club per edition", async () => {
    await seed();
    await insertStamp(env.DB, { id: "stamp-1", runnerId: "runner-1", clubId: "club-1", editionId: "edition-2027-03", runId: "run-1", scannedAt: "2027-03-06T08:00:00+01:00" });
    await insertRun(env.DB, { id: "run-2", clubId: "club-1", title: "Evening run", startTime: "2027-03-07T18:00:00+01:00", endTime: "2027-03-07T20:00:00+01:00", meetingPointLabel: null, qrToken: "qr-token-2" });
    await expect(
      insertStamp(env.DB, { id: "stamp-2", runnerId: "runner-1", clubId: "club-1", editionId: "edition-2027-03", runId: "run-2", scannedAt: "2027-03-07T19:00:00+01:00" })
    ).rejects.toThrow();
  });
});

describe("runner auth (ticket #3)", () => {
  it("creates the magic_links table", async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'magic_links'"
    ).all<{ name: string }>();
    expect(results.map((r) => r.name)).toContain("magic_links");
  });

  it("stores a magic link by token hash and marks it used (single-use)", async () => {
    await createMagicLink(env.DB, {
      id: "ml-1",
      tokenHash: "hash-1",
      email: "lena@example.com",
      createdAt: "2027-03-06T08:00:00.000Z",
      expiresAt: "2027-03-06T08:15:00.000Z",
    });
    const link = await getMagicLinkByTokenHash(env.DB, "hash-1");
    expect(link).not.toBeNull();
    expect(link?.email).toBe("lena@example.com");
    expect(link?.usedAt).toBeNull();

    await markMagicLinkUsed(env.DB, "ml-1", "2027-03-06T08:05:00.000Z");
    const used = await getMagicLinkByTokenHash(env.DB, "hash-1");
    expect(used?.usedAt).toBe("2027-03-06T08:05:00.000Z");
    expect(await getMagicLinkByTokenHash(env.DB, "nope")).toBeNull();
  });

  it("finds a runner by email and updates the display name", async () => {
    await insertRunner(env.DB, { id: "runner-2", email: "max@example.com" });
    const runner = await getRunnerByEmail(env.DB, "max@example.com");
    expect(runner?.displayName).toBeNull();

    await updateRunnerDisplayName(env.DB, "runner-2", "Max");
    const updated = await getRunnerByEmail(env.DB, "max@example.com");
    expect(updated?.displayName).toBe("Max");
  });

  it("returns only unexpired sessions and deletes them on logout", async () => {
    await insertRunner(env.DB, { id: "runner-2", email: "max@example.com" });
    await createSession(env.DB, {
      id: "session-hash-1",
      runnerId: "runner-2",
      createdAt: "2027-03-06T08:00:00.000Z",
      expiresAt: "2027-04-05T08:00:00.000Z",
    });
    expect(await getValidSessionByTokenHash(env.DB, "session-hash-1", "2027-03-06T09:00:00.000Z")).not.toBeNull();
    // expired session is not returned
    expect(await getValidSessionByTokenHash(env.DB, "session-hash-1", "2027-04-06T09:00:00.000Z")).toBeNull();

    await deleteSession(env.DB, "session-hash-1");
    expect(await getValidSessionByTokenHash(env.DB, "session-hash-1", "2027-03-06T09:00:00.000Z")).toBeNull();
  });
});
