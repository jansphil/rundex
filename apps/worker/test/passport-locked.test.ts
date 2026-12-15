import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env, SELF } from "cloudflare:test";
import { berlinDate, hashClubPassword } from "@rundex/domain";
import { insertEdition, insertRunClub, insertRun, insertRunner, insertStamp } from "@rundex/db";

// Seam 2 (spec issue #18): the edition-lock. With only an ended Edition in
// the database, the Passport reports locked: true and scans are not-live —
// the final collection is preserved read-only as a completed book.

const migrations = __RUNDEX_MIGRATIONS__.map((m) => ({
  name: m.name,
  queries: m.sql
    .split(";")
    .map((q) => q.trim())
    .filter(Boolean),
}));

const BASE = "http://localhost";
const ENDED = "edition-passport-ended";

function berlinDateOffset(days: number): string {
  return berlinDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
}

async function loginRunner(email: string): Promise<string> {
  const res = await SELF.fetch(`${BASE}/api/auth/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const magicLink = (await res.json()) as { devMagicLink: string };
  const verify = await SELF.fetch(magicLink.devMagicLink, { redirect: "manual" });
  const cookie = verify.headers.get("set-cookie")?.match(/rundex_session=([^;]+)/)?.[1];
  expect(cookie).toBeTruthy();
  return cookie!;
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, migrations);
  // Remove the migration-seeded upcoming 2027 edition so the ended edition
  // below is the "current" one (getCurrentEdition prefers active/upcoming).
  await env.DB.prepare("DELETE FROM editions WHERE id = 'edition-2027-03'").run();
  await insertEdition(env.DB, {
    id: ENDED,
    city: "Düsseldorf",
    startDate: berlinDateOffset(-10),
    endDate: berlinDateOffset(-3),
  });
  await insertRunClub(env.DB, {
    id: "club-ended",
    editionId: ENDED,
    name: "Laufclub Rheinufer",
    username: "rheinufer-ended",
    passwordHash: await hashClubPassword("secret"),
  });
  // A run whose own time window is open "now" (seeded in UTC terms, but the
  // edition gate must reject it anyway).
  await insertRun(env.DB, {
    id: "run-ended",
    clubId: "club-ended",
    title: "Run token-ended",
    startTime: new Date(Date.now() - 60_000).toISOString(),
    endTime: new Date(Date.now() + 3_600_000).toISOString(),
    meetingPointLabel: null,
    qrToken: "token-ended",
  });
  await insertRunner(env.DB, { id: "runner-locked", email: "locked@example.com" });
  await insertStamp(env.DB, {
    id: "stamp-locked",
    runnerId: "runner-locked",
    clubId: "club-ended",
    editionId: ENDED,
    runId: "run-ended",
    scannedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
  });
});

describe("read-only passport after the edition ends (spec issue #18)", () => {
  it("GET /api/passport reports the ended edition locked with the final collection preserved", async () => {
    const cookie = await loginRunner("locked@example.com");
    const res = await SELF.fetch(`${BASE}/api/passport`, {
      headers: { cookie: `rundex_session=${cookie}` },
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      edition: { id: string; status: string };
      clubs: { id: string; stamped: boolean }[];
      collected: number;
      total: number;
      locked: boolean;
    };
    expect(body.edition.id).toBe(ENDED);
    expect(body.edition.status).toBe("ended");
    expect(body.locked).toBe(true);
    expect(body.collected).toBe(1);
    expect(body.total).toBe(1);
    expect(body.clubs).toEqual([{
      id: "club-ended",
      logoUrl: null,
      stamped: true,
      impression: { color: expect.any(String), offsetX: expect.any(Number), offsetY: expect.any(Number), tilt: expect.any(Number) },
    }]);
  });

  it("POST /api/scan is not-live once the edition has ended, even inside the run window", async () => {
    const cookie = await loginRunner("locked@example.com");
    const res = await SELF.fetch(`${BASE}/api/scan`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: `rundex_session=${cookie}` },
      body: JSON.stringify({ code: "token-ended" }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { result: string };
    expect(body.result).toBe("not-live");
  });
});
