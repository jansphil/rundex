import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env, SELF } from "cloudflare:test";
import { berlinDate, hashClubPassword } from "@rundex/domain";
import { insertEdition, insertRun, insertRunClub, insertStamp } from "@rundex/db";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__.map((m) => ({
  name: m.name,
  queries: m.sql
    .split(";")
    .map((q) => q.trim())
    .filter(Boolean),
}));

// HTTP-level e2e seam for ticket #9: the Edition lifecycle. The Düsseldorf
// edition (1–31 March 2027) is seeded by migration 0004; the upcoming / active
// / locked states are exercised with test editions whose dates are controlled
// around "now" in Europe/Berlin (inserted directly in D1, the way Paobu seeds).
//
// States per GLOSSARY.md: an Edition is upcoming before its start date, active
// from start to end date, and ended (stamps lock) after its end date.

const BASE = "http://localhost";

beforeAll(async () => {
  await applyD1Migrations(env.DB, migrations);
});

// --- helpers ---------------------------------------------------------------

/** Calendar date in Europe/Berlin, `days` from now, as YYYY-MM-DD. */
function berlinDateOffset(days: number): string {
  return berlinDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
}

/** Wipes all seeded rows so each lifecycle test controls the editions table. */
async function resetDb() {
  for (const table of ["stamps", "runs", "run_clubs", "sessions", "magic_links", "runners", "editions"]) {
    await env.DB.prepare(`DELETE FROM ${table}`).run();
  }
}

async function seedEdition(id: string, startDays: number, endDays: number, city = "Düsseldorf") {
  await insertEdition(env.DB, { id, city, startDate: berlinDateOffset(startDays), endDate: berlinDateOffset(endDays) });
}

async function seedClub(id: string, editionId: string, name: string, username: string) {
  await insertRunClub(env.DB, {
    id,
    editionId,
    name,
    username,
    passwordHash: await hashClubPassword(`${username}-secret`),
  });
}

/** Seeds a run directly in D1 whose window is active right now. */
async function seedActiveRun(clubId: string, qrToken: string, id?: string) {
  const startTime = new Date(Date.now() - 60_000).toISOString();
  const endTime = new Date(Date.now() + 3_600_000).toISOString();
  await insertRun(env.DB, {
    id: id ?? `run-${qrToken}`,
    clubId,
    title: `Run ${qrToken}`,
    startTime,
    endTime,
    meetingPointLabel: null,
    qrToken,
  });
}

async function scan(qrToken: string, cookie?: string | null): Promise<Response> {
  return SELF.fetch(`${BASE}/scan/${encodeURIComponent(qrToken)}`, {
    redirect: "manual",
    headers: cookie ? { cookie: `rundex_session=${cookie}` } : {},
  });
}

async function resultOf(res: Response): Promise<string | null> {
  if (res.status === 302 && res.headers.get("location")?.startsWith("/?collected=")) return "success";
  const html = await res.text();
  return html.match(/data-result="([a-z_]+)"/)?.[1] ?? null;
}

/** Logs a runner in through the magic link and returns the session cookie. */
async function loginRunner(email: string): Promise<string> {
  const linkRes = await SELF.fetch(`${BASE}/api/auth/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  expect(linkRes.status).toBe(200);
  const magicLink = ((await linkRes.json()) as { devMagicLink: string }).devMagicLink;
  const res = await SELF.fetch(magicLink, { redirect: "manual" });
  expect(res.status).toBe(302);
  const cookie = res.headers.get("set-cookie")?.match(/rundex_session=([^;]+)/)?.[1];
  expect(cookie).toBeTruthy();
  return cookie!;
}

async function me(cookie: string): Promise<{
  email: string;
  edition: { id: string; city: string; startDate: string; endDate: string; status: string } | null;
  checklist: { clubId: string; name: string; collected: boolean }[];
  completed: boolean;
}> {
  const res = await SELF.fetch(`${BASE}/api/me`, { headers: { cookie: `rundex_session=${cookie}` } });
  expect(res.status).toBe(200);
  return (await res.json()) as never;
}

async function clubs(): Promise<{
  edition: { id: string; city: string; startDate: string; endDate: string; status: string } | null;
  clubs: { id: string; name: string }[];
}> {
  const res = await SELF.fetch(`${BASE}/api/clubs`);
  expect(res.status).toBe(200);
  return (await res.json()) as never;
}

async function stampCount(runnerEmail: string, editionId: string): Promise<number> {
  const runner = await env.DB.prepare("SELECT id FROM runners WHERE email = ?").bind(runnerEmail).first<{ id: string }>();
  if (!runner) return 0;
  const row = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM stamps WHERE runner_id = ? AND edition_id = ?")
    .bind(runner.id, editionId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

// --- tests -----------------------------------------------------------------

describe("edition lifecycle (ticket #9)", () => {
  it("migration 0004 seeds the Düsseldorf edition, 1–31 March 2027", async () => {
    // Runs first, before any test resets the tables: only the seeded row exists.
    const body = await clubs();
    expect(body.edition).toMatchObject({
      id: "edition-2027-03",
      city: "Düsseldorf",
      startDate: "2027-03-01",
      endDate: "2027-03-31",
    });
    expect(["upcoming", "active", "ended"]).toContain(body.edition!.status);
  });

  it("upcoming edition: shown as upcoming, club list visible, no runs active (scans rejected)", async () => {
    await resetDb();
    await seedEdition("edition-upcoming", 2, 10);
    await seedClub("club-u", "edition-upcoming", "Upcoming Club", "upcomingclub");
    await seedActiveRun("club-u", "token-upcoming");

    const body = await clubs();
    expect(body.edition!.id).toBe("edition-upcoming");
    expect(body.edition!.status).toBe("upcoming");
    // The club list is visible early (spec user story 24).
    expect(body.clubs.map((c) => c.name)).toEqual(["Upcoming Club"]);

    const cookie = await loginRunner("early-bird@example.com");
    const profile = await me(cookie);
    expect(profile.edition!.status).toBe("upcoming");
    expect(profile.checklist).toEqual([{ clubId: "club-u", name: "Upcoming Club", collected: false }]);
    expect(profile.completed).toBe(false);

    // No runs are active before the edition starts: even a run inside its own
    // time window is rejected, and no stamp is recorded.
    const res = await scan("token-upcoming", cookie);
    expect(await resultOf(res)).toBe("not_started");
    expect(await stampCount("early-bird@example.com", "edition-upcoming")).toBe(0);
  });

  it("active edition: shown as active, scanning collects stamps, checklist and completion update", async () => {
    await resetDb();
    await seedEdition("edition-active", -2, 2);
    await seedClub("club-1", "edition-active", "Club One", "clubone");
    await seedClub("club-2", "edition-active", "Club Two", "clubtwo");
    await seedActiveRun("club-1", "token-active-1");
    await seedActiveRun("club-2", "token-active-2");

    expect((await clubs()).edition!.status).toBe("active");

    const cookie = await loginRunner("collector@example.com");
    expect(await resultOf(await scan("token-active-1", cookie))).toBe("success");

    let profile = await me(cookie);
    expect(profile.edition!.id).toBe("edition-active");
    expect(profile.edition!.status).toBe("active");
    expect(profile.checklist).toEqual([
      { clubId: "club-1", name: "Club One", collected: true },
      { clubId: "club-2", name: "Club Two", collected: false },
    ]);
    expect(profile.completed).toBe(false);

    expect(await resultOf(await scan("token-active-2", cookie))).toBe("success");
    profile = await me(cookie);
    expect(profile.checklist.every((c) => c.collected)).toBe(true);
    expect(profile.completed).toBe(true);
  });

  it("locked edition (after end date): scanning is rejected and checklist/completion are frozen", async () => {
    await resetDb();
    await seedEdition("edition-locked", -10, -2);
    await seedClub("club-l1", "edition-locked", "Locked Club One", "lockedone");
    await seedClub("club-l2", "edition-locked", "Locked Club Two", "lockedtwo");
    // Both runs are inside their own time window right now — the edition lock,
    // not the run window, must reject the scan.
    await seedActiveRun("club-l1", "token-locked-1");
    await seedActiveRun("club-l2", "token-locked-2");

    expect((await clubs()).edition!.status).toBe("ended");

    const cookie = await loginRunner("frozen@example.com");
    // A stamp collected while the edition was active (seeded directly in D1).
    const runner = await env.DB
      .prepare("SELECT id FROM runners WHERE email = 'frozen@example.com'")
      .first<{ id: string }>();
    await insertStamp(env.DB, {
      id: "stamp-frozen",
      runnerId: runner!.id,
      clubId: "club-l1",
      editionId: "edition-locked",
      runId: "run-token-locked-1",
      scannedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    });

    // The frozen checklist/completion state is visible and unchanged by scans.
    let profile = await me(cookie);
    expect(profile.edition!.status).toBe("ended");
    expect(profile.checklist).toEqual([
      { clubId: "club-l1", name: "Locked Club One", collected: true },
      { clubId: "club-l2", name: "Locked Club Two", collected: false },
    ]);
    expect(profile.completed).toBe(false);

    // Scanning after the end date is rejected; no new stamps appear.
    expect(await resultOf(await scan("token-locked-2", cookie))).toBe("ended");
    expect(await stampCount("frozen@example.com", "edition-locked")).toBe(1);

    profile = await me(cookie);
    expect(profile.checklist.find((c) => c.clubId === "club-l2")!.collected).toBe(false);
    expect(profile.completed).toBe(false);
  });

  it("a new edition starts with an empty checklist for an existing account (stamps are per edition)", async () => {
    await resetDb();
    // Old, ended edition in which the runner already collected a stamp.
    await seedEdition("edition-old", -10, -2);
    await seedClub("club-old", "edition-old", "Old Club", "oldclub");
    // New, currently active edition.
    await seedEdition("edition-new", -2, 2, "Düsseldorf");
    await seedClub("club-new", "edition-new", "New Club", "newclub");
    await seedActiveRun("club-new", "token-new");

    const cookie = await loginRunner("veteran@example.com");
    const runner = await env.DB
      .prepare("SELECT id FROM runners WHERE email = 'veteran@example.com'")
      .first<{ id: string }>();
    await insertStamp(env.DB, {
      id: "stamp-old",
      runnerId: runner!.id,
      clubId: "club-old",
      editionId: "edition-old",
      runId: "run-old",
      scannedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    });

    // The current edition is the new one; the account persisted but the
    // checklist starts empty.
    const profile = await me(cookie);
    expect(profile.edition!.id).toBe("edition-new");
    expect(profile.edition!.status).toBe("active");
    expect(profile.checklist).toEqual([{ clubId: "club-new", name: "New Club", collected: false }]);
    expect(profile.completed).toBe(false);

    // Collecting in the new edition does not touch the old edition's stamps.
    expect(await resultOf(await scan("token-new", cookie))).toBe("success");
    expect(await stampCount("veteran@example.com", "edition-new")).toBe(1);
    expect(await stampCount("veteran@example.com", "edition-old")).toBe(1);
  });
});
