import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env } from "cloudflare:test";
import migrationSql from "../migrations/0001_initial.sql";
import completionSql from "../migrations/0004_completed_editions.sql";
import stampArtworkSql from "../migrations/0008_run_club_stamp_artwork.sql";
import socialLinksSql from "../migrations/0010_run_club_social_links.sql";
import descriptionDeSql from "../migrations/0011_club_description_de.sql";
import firebaseUidSql from "../migrations/0012_runner_firebase_uid.sql";
import {
  getEditionCompletion,
  insertEdition,
  insertRunClub,
  insertRunner,
  recordEditionCompletion,
} from "../src/index";

// DB-level test for the per-edition completion record (ticket #7): a
// completed_editions row is written once per runner per edition and is
// idempotent (UNIQUE backstop), and readable back for Paobu's prize read.
// Note: the workers pool restores the post-beforeAll storage snapshot before
// each test, so every test seeds the rows it needs itself.

const toQueries = (sql: string) =>
  sql
    .split(";")
    .map((q) => q.trim())
    .filter(Boolean);

beforeAll(async () => {
  await applyD1Migrations(env.DB, [
    { name: "0001_initial.sql", queries: toQueries(migrationSql) },
    { name: "0004_completed_editions.sql", queries: toQueries(completionSql) },
    { name: "0008_run_club_stamp_artwork.sql", queries: toQueries(stampArtworkSql) },
    { name: "0010_run_club_social_links.sql", queries: toQueries(socialLinksSql) },
    { name: "0011_club_description_de.sql", queries: toQueries(descriptionDeSql) },
    { name: "0012_runner_firebase_uid.sql", queries: toQueries(firebaseUidSql) },
  ]);
});

async function seed() {
  await insertEdition(env.DB, { id: "edition-2027-03", city: "Düsseldorf", startDate: "2027-03-01", endDate: "2027-03-31" });
  await insertRunClub(env.DB, { id: "club-1", editionId: "edition-2027-03", name: "Laufclub Rheinufer", description: "", username: "rheinufer", passwordHash: "hash" });
  await insertRunner(env.DB, { id: "runner-1", email: "lena@example.com" });
}

describe("completed_editions (ticket #7)", () => {
  it("creates the completed_editions table", async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'completed_editions'"
    ).all<{ name: string }>();
    expect(results.map((r) => r.name)).toContain("completed_editions");
  });

  it("records completion once and reads it back per runner+edition", async () => {
    await seed();
    expect(await getEditionCompletion(env.DB, "runner-1", "edition-2027-03")).toBeNull();

    const inserted = await recordEditionCompletion(env.DB, {
      id: "completion-1",
      runnerId: "runner-1",
      editionId: "edition-2027-03",
      completedAt: "2027-03-20T10:00:00+01:00",
    });
    expect(inserted).toBe(true);

    const completion = await getEditionCompletion(env.DB, "runner-1", "edition-2027-03");
    expect(completion).toMatchObject({ runnerId: "runner-1", editionId: "edition-2027-03", completedAt: "2027-03-20T10:00:00+01:00" });
  });

  it("is idempotent: a second record for the same runner+edition is a no-op and freezes the first moment", async () => {
    await seed();
    const first = await recordEditionCompletion(env.DB, {
      id: "completion-1",
      runnerId: "runner-1",
      editionId: "edition-2027-03",
      completedAt: "2027-03-20T10:00:00+01:00",
    });
    expect(first).toBe(true);

    const again = await recordEditionCompletion(env.DB, {
      id: "completion-2",
      runnerId: "runner-1",
      editionId: "edition-2027-03",
      completedAt: "2027-03-21T10:00:00+01:00",
    });
    expect(again).toBe(false);

    // The original completion moment is preserved (frozen), one row only.
    const completion = await getEditionCompletion(env.DB, "runner-1", "edition-2027-03");
    expect(completion?.id).toBe("completion-1");
    expect(completion?.completedAt).toBe("2027-03-20T10:00:00+01:00");
    const { results } = await env.DB.prepare("SELECT id FROM completed_editions WHERE runner_id = 'runner-1'").all<{ id: string }>();
    expect(results).toHaveLength(1);
  });

  it("scopes completion per runner: another runner has no completion yet", async () => {
    await seed();
    await insertRunner(env.DB, { id: "runner-2", email: "max@example.com" });
    await recordEditionCompletion(env.DB, {
      id: "completion-1",
      runnerId: "runner-1",
      editionId: "edition-2027-03",
      completedAt: "2027-03-20T10:00:00+01:00",
    });
    expect(await getEditionCompletion(env.DB, "runner-2", "edition-2027-03")).toBeNull();
    expect(await getEditionCompletion(env.DB, "runner-1", "edition-2027-03")).not.toBeNull();
  });
});
