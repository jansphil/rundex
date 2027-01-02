import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env } from "cloudflare:test";
import migrationSql from "../migrations/0001_initial.sql";
import distancePaceSql from "../migrations/0006_run_distance_pace.sql";
import runRefinementsSql from "../migrations/0007_run_description_meeting_point.sql";
import stampArtworkSql from "../migrations/0008_run_club_stamp_artwork.sql";
import socialLinksSql from "../migrations/0010_run_club_social_links.sql";
import descriptionDeSql from "../migrations/0011_club_description_de.sql";
import firebaseUidSql from "../migrations/0012_runner_firebase_uid.sql";
import dropMagicLinksSql from "../migrations/0013_drop_magic_links.sql";
import {
  insertEdition,
  insertRunClub,
  insertRunner,
  insertRun,
  insertStamp,
  getRunClubById,
  getStampsForRunner,
  getRunnerByEmail,
  getRunnerByFirebaseUid,
  getRunnerById,
  updateRunnerDisplayName,
  updateRunnerFirebaseUid,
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
    { name: "0012_runner_firebase_uid.sql", queries: firebaseUidSql.split(";").map((q) => q.trim()).filter(Boolean) },
    { name: "0013_drop_magic_links.sql", queries: dropMagicLinksSql.split(";").map((q) => q.trim()).filter(Boolean) },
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

  it("runners table has the firebase_uid column (Firebase Auth mapping, spec #67)", async () => {
    const { results } = await env.DB.prepare("PRAGMA table_info(runners)").all<{ name: string }>();
    const columns = results.map((r) => r.name);
    expect(columns).toContain("firebase_uid");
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

describe("runner auth (spec #67)", () => {
  it("finds a runner by email and updates the display name", async () => {
    await insertRunner(env.DB, { id: "runner-2", email: "max@example.com" });
    const runner = await getRunnerByEmail(env.DB, "max@example.com");
    expect(runner?.displayName).toBeNull();

    await updateRunnerDisplayName(env.DB, "runner-2", "Max");
    const updated = await getRunnerByEmail(env.DB, "max@example.com");
    expect(updated?.displayName).toBe("Max");
  });

  it("stores and returns a runner's firebase uid, null when unset", async () => {
    await insertRunner(env.DB, { id: "runner-fb-1", email: "fb1@example.com", firebaseUid: "firebase-uid-1" });
    const byEmail = await getRunnerByEmail(env.DB, "fb1@example.com");
    expect(byEmail?.firebaseUid).toBe("firebase-uid-1");
    const byId = await getRunnerById(env.DB, "runner-fb-1");
    expect(byId?.firebaseUid).toBe("firebase-uid-1");

    await insertRunner(env.DB, { id: "runner-fb-2", email: "fb2@example.com" });
    const plain = await getRunnerByEmail(env.DB, "fb2@example.com");
    expect(plain?.firebaseUid).toBeNull();
  });

  it("finds a runner by firebase uid, null when unknown", async () => {
    await insertRunner(env.DB, { id: "runner-fb-3", email: "fb3@example.com", firebaseUid: "firebase-uid-3" });
    const runner = await getRunnerByFirebaseUid(env.DB, "firebase-uid-3");
    expect(runner).not.toBeNull();
    expect(runner?.id).toBe("runner-fb-3");
    expect(runner?.email).toBe("fb3@example.com");
    expect(runner?.firebaseUid).toBe("firebase-uid-3");

    expect(await getRunnerByFirebaseUid(env.DB, "no-such-uid")).toBeNull();
  });

  it("backfills a runner's firebase uid on verified-email link", async () => {
    await insertRunner(env.DB, { id: "runner-fb-4", email: "fb4@example.com" });
    expect((await getRunnerByEmail(env.DB, "fb4@example.com"))?.firebaseUid).toBeNull();
    expect(await getRunnerByFirebaseUid(env.DB, "firebase-uid-4")).toBeNull();

    await updateRunnerFirebaseUid(env.DB, "runner-fb-4", "firebase-uid-4");
    expect((await getRunnerByEmail(env.DB, "fb4@example.com"))?.firebaseUid).toBe("firebase-uid-4");
    expect((await getRunnerByFirebaseUid(env.DB, "firebase-uid-4"))?.id).toBe("runner-fb-4");
  });

  it("backfill never overwrites an existing firebase uid (set-when-absent, spec #67 review)", async () => {
    await insertRunner(env.DB, { id: "runner-fb-7", email: "fb7@example.com", firebaseUid: "firebase-uid-7" });

    // A verified-email link arriving with a different uid must not replace the
    // uid the Runner already has — the update is a no-op.
    await updateRunnerFirebaseUid(env.DB, "runner-fb-7", "firebase-uid-7-other");
    expect((await getRunnerById(env.DB, "runner-fb-7"))?.firebaseUid).toBe("firebase-uid-7");
    expect(await getRunnerByFirebaseUid(env.DB, "firebase-uid-7-other")).toBeNull();
  });

  it("enforces one firebase uid per runner (unique index)", async () => {
    await insertRunner(env.DB, { id: "runner-fb-5", email: "fb5@example.com", firebaseUid: "firebase-uid-5" });
    await insertRunner(env.DB, { id: "runner-fb-6", email: "fb6@example.com" });
    await expect(updateRunnerFirebaseUid(env.DB, "runner-fb-6", "firebase-uid-5")).rejects.toThrow();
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
