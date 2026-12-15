import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env, SELF } from "cloudflare:test";
import { berlinDate, hashClubPassword } from "@rundex/domain";
import { insertEdition, insertRun, insertRunClub } from "@rundex/db";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__.map((m) => ({
  name: m.name,
  queries: m.sql
    .split(";")
    .map((q) => q.trim())
    .filter(Boolean),
}));

// HTTP-level e2e seam for ticket #7: the runner's private checklist.
// GET /api/me/progress (session cookie required) returns every Run Club of the
// current Edition with a collected/remaining flag plus the completion state.
// Collecting stamps via /scan/<token> must be reflected immediately, and at
// 100% the edition is recorded as completed for that runner only — no other
// runner's progress is ever visible.

const BASE = "http://localhost";

// The scan gate (ticket #9) only awards stamps while the edition is active, so
// the clubs here belong to a test edition with dates around "now" in
// Europe/Berlin (the migration-seeded Düsseldorf 2027 edition is upcoming).
const EDITION = "edition-progress-active";

function berlinDateOffset(days: number): string {
  return berlinDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, migrations);
  await insertEdition(env.DB, { id: EDITION, city: "Düsseldorf", startDate: berlinDateOffset(-2), endDate: berlinDateOffset(2) });
  await insertRunClub(env.DB, { id: "club-a", editionId: EDITION, name: "Laufclub Rheinufer", description: "Morning runs along the Rhine.", username: "rheinufer", passwordHash: await hashClubPassword("rheinufer-secret") });
  await insertRunClub(env.DB, { id: "club-b", editionId: EDITION, name: "Altstadt Runners", description: "Evening runs through the old town.", username: "altstadt", passwordHash: await hashClubPassword("altstadt-secret") });
  await insertRunClub(env.DB, { id: "club-c", editionId: EDITION, name: "Rheintor Läufer", description: "Long runs by the Rhine gate.", username: "rheintor", passwordHash: await hashClubPassword("rheintor-secret") });
});

// --- helpers (same flow as scan.test.ts) ------------------------------------

async function seedRun(clubId: string, qrToken: string) {
  await insertRun(env.DB, {
    id: `run-${qrToken}`,
    clubId,
    title: `Run ${qrToken}`,
    startTime: new Date(Date.now() - 60_000).toISOString(),
    endTime: new Date(Date.now() + 3_600_000).toISOString(),
    meetingPointLabel: null,
    qrToken,
  });
}

async function requestMagicLink(email: string): Promise<string> {
  const res = await SELF.fetch(`${BASE}/api/auth/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { devMagicLink?: string };
  expect(body.devMagicLink).toBeDefined();
  return body.devMagicLink as string;
}

async function loginRunner(email: string): Promise<string> {
  const magicLink = await requestMagicLink(email);
  const res = await SELF.fetch(magicLink, { redirect: "manual" });
  expect(res.status).toBe(302);
  const match = (res.headers.get("set-cookie") ?? "").match(/rundex_session=([^;]+)/);
  expect(match).not.toBeNull();
  return match![1];
}

async function scan(qrToken: string, cookie: string): Promise<string | null> {
  const res = await SELF.fetch(`${BASE}/scan/${encodeURIComponent(qrToken)}`, {
    redirect: "manual",
    headers: { cookie: `rundex_session=${cookie}` },
  });
  if (res.status === 302 && res.headers.get("location")?.startsWith("/?collected=")) return "success";
  const html = await res.text();
  return html.match(/data-result="([a-z_]+)"/)?.[1] ?? null;
}

async function progress(cookie: string | null): Promise<Response> {
  return SELF.fetch(`${BASE}/api/me/progress`, {
    headers: cookie ? { cookie: `rundex_session=${cookie}` } : {},
  });
}

interface ProgressClub {
  id: string;
  name: string;
  description: string;
  logoUrl: string | null;
  collected: boolean;
  scannedAt: string | null;
}

interface ProgressBody {
  edition: { id: string; city: string; startDate: string; endDate: string } | null;
  clubs: ProgressClub[];
  collected: number;
  total: number;
  completed: boolean;
  completedAt: string | null;
}

async function progressJson(cookie: string): Promise<ProgressBody> {
  const res = await progress(cookie);
  expect(res.status).toBe(200);
  return (await res.json()) as ProgressBody;
}

// --- tests -----------------------------------------------------------------

describe("runner progress checklist (ticket #7)", () => {
  it("requires authentication: 401 without a session cookie", async () => {
    const res = await progress(null);
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("not_authenticated");
  });

  it("shows every club of the edition as remaining for a fresh runner, not completed", async () => {
    const cookie = await loginRunner("fresh@example.com");
    const body = await progressJson(cookie);
    expect(body.edition?.id).toBe(EDITION);
    expect(body.total).toBe(3);
    expect(body.collected).toBe(0);
    expect(body.completed).toBe(false);
    expect(body.completedAt).toBeNull();
    expect(body.clubs.map((c) => c.id).sort()).toEqual(["club-a", "club-b", "club-c"]);
    for (const club of body.clubs) {
      expect(club.collected).toBe(false);
      expect(club.scannedAt).toBeNull();
      // Private view must not leak club login credentials.
      expect(Object.keys(club).sort()).toEqual(["collected", "description", "id", "logoUrl", "name", "scannedAt"]);
    }
  });

  it("reflects a collected stamp immediately: scan → checklist shows collected", async () => {
    await seedRun("club-a", "prog-scan-a");
    const cookie = await loginRunner("scanner@example.com");

    expect(await scan("prog-scan-a", cookie)).toBe("success");

    const body = await progressJson(cookie);
    expect(body.collected).toBe(1);
    expect(body.total).toBe(3);
    expect(body.completed).toBe(false);
    const a = body.clubs.find((c) => c.id === "club-a")!;
    const b = body.clubs.find((c) => c.id === "club-b")!;
    expect(a.collected).toBe(true);
    expect(a.scannedAt).not.toBeNull();
    expect(b.collected).toBe(false);
    expect(b.scannedAt).toBeNull();
  });

  it("records completion at 100%: scanning all clubs marks the edition completed for this runner", async () => {
    await seedRun("club-a", "prog-full-a");
    await seedRun("club-b", "prog-full-b");
    await seedRun("club-c", "prog-full-c");
    const cookie = await loginRunner("champion@example.com");

    expect(await scan("prog-full-a", cookie)).toBe("success");
    expect(await scan("prog-full-b", cookie)).toBe("success");
    // Not yet complete with one club remaining.
    let body = await progressJson(cookie);
    expect(body.collected).toBe(2);
    expect(body.completed).toBe(false);
    expect(body.completedAt).toBeNull();

    expect(await scan("prog-full-c", cookie)).toBe("success");
    body = await progressJson(cookie);
    expect(body.collected).toBe(3);
    expect(body.total).toBe(3);
    expect(body.completed).toBe(true);
    expect(body.completedAt).not.toBeNull();
    for (const club of body.clubs) expect(club.collected).toBe(true);

    // The completion is recorded per edition in D1 (Paobu reads it for prizes).
    const runner = await env.DB.prepare("SELECT id FROM runners WHERE email = 'champion@example.com'").first<{ id: string }>();
    const row = await env.DB
      .prepare("SELECT completed_at FROM completed_editions WHERE runner_id = ? AND edition_id = ?")
      .bind(runner!.id, EDITION)
      .first<{ completed_at: string }>();
    expect(row).not.toBeNull();
    expect(row!.completed_at).toBe(body.completedAt);

    // Re-scanning an already-collected club stays idempotent and keeps completion.
    expect(await scan("prog-full-a", cookie)).toBe("already_collected");
    body = await progressJson(cookie);
    expect(body.collected).toBe(3);
    expect(body.completed).toBe(true);
  });

  it("never exposes another runner's progress: each runner sees only their own stamps", async () => {
    await seedRun("club-a", "prog-iso-a");
    const alice = await loginRunner("alice@example.com");
    const bob = await loginRunner("bob@example.com");

    // Alice collects club-a; Bob collects nothing.
    expect(await scan("prog-iso-a", alice)).toBe("success");

    const aliceBody = await progressJson(alice);
    const bobBody = await progressJson(bob);
    expect(aliceBody.collected).toBe(1);
    expect(aliceBody.clubs.find((c) => c.id === "club-a")!.collected).toBe(true);
    // Bob's checklist is untouched by Alice's stamp.
    expect(bobBody.collected).toBe(0);
    expect(bobBody.clubs.every((c) => c.collected === false)).toBe(true);
    expect(bobBody.completed).toBe(false);

    // The public discovery API carries no runner progress at all.
    const clubsRes = await SELF.fetch(`${BASE}/api/clubs`);
    const clubsBody = (await clubsRes.json()) as { clubs: Record<string, unknown>[] };
    for (const club of clubsBody.clubs) {
      expect(club).not.toHaveProperty("collected");
      expect(club).not.toHaveProperty("scannedAt");
      expect(club).not.toHaveProperty("completed");
    }
  });
});
