import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env } from "cloudflare:test";
import migrationSql from "../migrations/0001_initial.sql";
import { insertEdition, insertRunClub, insertRunner, insertRun, insertStamp, getStampsForRunner } from "../src/index";

beforeAll(async () => {
  const migrations = [
    {
      name: "0001_initial.sql",
      queries: migrationSql
        .split(";")
        .map((q) => q.trim())
        .filter(Boolean),
    },
  ];
  await applyD1Migrations(env.DB, migrations);
});

async function seed() {
  await insertEdition(env.DB, { id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" });
  await insertRunClub(env.DB, { id: "club-1", editionId: "edition-2027-03", name: "Laufclub Rheinufer", description: "", username: "rheinufer", passwordHash: "hash" });
  await insertRunner(env.DB, { id: "runner-1", email: "lena@example.com", displayName: "Lena" });
  await insertRun(env.DB, { id: "run-1", clubId: "club-1", title: "Morning run", date: "2027-03-06", startTime: "2027-03-06T07:00:00+01:00", endTime: "2027-03-06T09:00:00+01:00", meetingPoint: "Rheinufer, Burgplatz", qrToken: "qr-token-1" });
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
    await insertRun(env.DB, { id: "run-2", clubId: "club-1", title: "Evening run", date: "2027-03-07", startTime: "2027-03-07T18:00:00+01:00", endTime: "2027-03-07T20:00:00+01:00", meetingPoint: null, qrToken: "qr-token-2" });
    await expect(
      insertStamp(env.DB, { id: "stamp-2", runnerId: "runner-1", clubId: "club-1", editionId: "edition-2027-03", runId: "run-2", scannedAt: "2027-03-07T19:00:00+01:00" })
    ).rejects.toThrow();
  });
});
