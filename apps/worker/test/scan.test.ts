import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env } from "cloudflare:test";
import { berlinDate, hashClubPassword } from "@rundex/domain";
import { insertEdition, insertRunClub, insertRun } from "@rundex/db";
import { createTestWorker, loginRunner, type TestContext } from "./helpers";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__.map((m) => ({
  name: m.name,
  queries: m.sql
    .split(";")
    .map((q) => q.trim())
    .filter(Boolean),
}));

// HTTP-level e2e seam for ticket #5: the scan-to-stamp core flow. A phone
// camera opens GET /scan/<qr-token>; the worker enforces the run window
// server-side (Europe/Berlin), redirects logged-out runners to the app with
// the token preserved (/?scan=<token>, spec #67), and awards at most one
// Stamp per runner per club per edition. Runs for the window-boundary tests
// are seeded directly in D1 (second resolution), the way Paobu seeds data;
// club-facing flows go through the HTTP API. Runner login goes through the
// session exchange (POST /api/auth/session) with a stub verifier — see
// test/helpers.ts.

// The scan gate (ticket #9) only awards stamps while the edition is active, so
// the clubs here belong to a test edition with dates around "now" in
// Europe/Berlin (the migration-seeded Düsseldorf 2027 edition is upcoming).
const SCAN_EDITION = "edition-scan-active";

function berlinDateOffset(days: number): string {
  return berlinDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, migrations);
  await insertEdition(env.DB, {
    id: SCAN_EDITION,
    city: "Düsseldorf",
    startDate: berlinDateOffset(-2),
    endDate: berlinDateOffset(2),
  });
  await insertRunClub(env.DB, {
    id: "club-a",
    editionId: SCAN_EDITION,
    name: "Laufclub Rheinufer",
    username: "rheinufer",
    passwordHash: await hashClubPassword("rheinufer-secret"),
  });
  await insertRunClub(env.DB, {
    id: "club-b",
    editionId: SCAN_EDITION,
    name: "Altstadt Runners",
    username: "altstadt",
    passwordHash: await hashClubPassword("altstadt-secret"),
  });
});

// One shared test worker for this file; the stub verifier auto-maps
// `token-<email>` to verified claims (see test/helpers.ts).
const ctx: TestContext = createTestWorker();

// --- helpers ---------------------------------------------------------------

/** Seeds a run directly in D1 with an explicit ISO window (second resolution). */
async function seedRun(clubId: string, window: { startTime: string; endTime: string }, qrToken: string, id?: string) {
  const runId = id ?? `run-${qrToken}`;
  await insertRun(env.DB, {
    id: runId,
    clubId,
    title: `Run ${qrToken}`,
    startTime: window.startTime,
    endTime: window.endTime,
    meetingPointLabel: null,
    distance: null,
    pace: null,
    qrToken,
  });
  return runId;
}

/** An ISO window around now: active from `startOffsetMs` to `endOffsetMs`. */
function windowAroundNow(startOffsetMs: number, endOffsetMs: number) {
  return {
    startTime: new Date(Date.now() + startOffsetMs).toISOString(),
    endTime: new Date(Date.now() + endOffsetMs).toISOString(),
  };
}

async function scan(qrToken: string, cookie?: string | null): Promise<Response> {
  return ctx.fetch(`/scan/${encodeURIComponent(qrToken)}`, {
    redirect: "manual",
    headers: cookie ? { cookie: `rundex_session=${cookie}` } : {},
  });
}

/** Extracts the machine-readable result of a scan result screen. */
async function resultOf(res: Response): Promise<string | null> {
  if (res.status === 302 && res.headers.get("location")?.startsWith("/?collected=")) return "success";
  const html = await res.text();
  return html.match(/data-result="([a-z_]+)"/)?.[1] ?? null;
}

async function stampCount(runnerEmail: string, clubId: string): Promise<number> {
  const runner = await env.DB
    .prepare("SELECT id FROM runners WHERE email = ?")
    .bind(runnerEmail)
    .first<{ id: string }>();
  if (!runner) return 0;
  const row = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM stamps WHERE runner_id = ? AND club_id = ? AND edition_id = ?")
    .bind(runner.id, clubId, SCAN_EDITION)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

async function loginClub(username: string, password: string): Promise<string> {
  const res = await ctx.fetch("/api/club/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  expect(res.status).toBe(200);
  const setCookie = res.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0];
}

// --- tests -----------------------------------------------------------------

describe("scan-to-stamp (ticket #5)", () => {
  it("success: scanning an active run's QR while logged in collects the stamp", async () => {
    await seedRun("club-a", windowAroundNow(-60_000, 3_600_000), "token-success");
    const cookie = await loginRunner(ctx, "success@example.com");

    const res = await scan("token-success", cookie);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/?collected=club-a");
    expect(await stampCount("success@example.com", "club-a")).toBe(1);
  });

  it("logged out: the scan token survives sign-in and stamps right after (spec #67 carry-through)", async () => {
    await seedRun("club-a", windowAroundNow(-60_000, 3_600_000), "token-login");

    // 1. Phone camera opens the scan URL without a session → redirect to the
    //    app with the token preserved.
    const first = await scan("token-login");
    expect(first.status).toBe(302);
    const location = first.headers.get("location") ?? "";
    expect(location.startsWith("/?scan=")).toBe(true);
    expect(location).toContain("token-login");

    // 2. The SPA holds the token through Firebase sign-in, then POSTs the ID
    //    token to /api/auth/session (stub verifier) and gets the cookie.
    const cookie = await loginRunner(ctx, "flow@example.com");

    // 3. The SPA navigates back to /scan/<token> with the cookie — the stamp
    //    is applied immediately and the passport opens.
    const res = await scan("token-login", cookie);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/?collected=club-a");
    expect(await stampCount("flow@example.com", "club-a")).toBe(1);
  });

  it("unknown token: clear error screen, no stamp", async () => {
    const cookie = await loginRunner(ctx, "unknown@example.com");
    const res = await scan("no-such-token", cookie);
    expect(res.status).toBe(404);
    expect(await resultOf(res)).toBe("unknown");
    expect(await stampCount("unknown@example.com", "club-a")).toBe(0);
  });

  it("run not started: rejected server-side even with a valid token and login", async () => {
    await seedRun("club-a", windowAroundNow(60_000, 3_600_000), "token-future");
    const cookie = await loginRunner(ctx, "early@example.com");
    const res = await scan("token-future", cookie);
    expect(await resultOf(res)).toBe("not_started");
    expect(await stampCount("early@example.com", "club-a")).toBe(0);
  });

  it("run ended: rejected server-side even with a valid token and login", async () => {
    await seedRun("club-a", windowAroundNow(-3_600_000, -60_000), "token-past");
    const cookie = await loginRunner(ctx, "late@example.com");
    const res = await scan("token-past", cookie);
    expect(await resultOf(res)).toBe("ended");
    expect(await stampCount("late@example.com", "club-a")).toBe(0);
  });

  it("already collected: second scan of the same club returns already_collected and does not duplicate", async () => {
    await seedRun("club-a", windowAroundNow(-60_000, 3_600_000), "token-twice");
    // A second run of the same club, also active.
    await seedRun("club-a", windowAroundNow(-60_000, 3_600_000), "token-twice-2");
    const cookie = await loginRunner(ctx, "twice@example.com");

    expect(await resultOf(await scan("token-twice", cookie))).toBe("success");
    expect(await resultOf(await scan("token-twice", cookie))).toBe("already_collected");
    // Even via the club's other run there is still exactly one stamp.
    expect(await resultOf(await scan("token-twice-2", cookie))).toBe("already_collected");
    expect(await stampCount("twice@example.com", "club-a")).toBe(1);
  });

  it("window boundaries: 1s before start rejected, at start accepted, after end rejected", async () => {
    await seedRun("club-b", windowAroundNow(1_000, 3_600_000), "token-before-start"); // starts in 1s
    const startNow = new Date();
    await seedRun("club-b", { startTime: startNow.toISOString(), endTime: new Date(startNow.getTime() + 3_600_000).toISOString() }, "token-at-start");
    await seedRun("club-b", windowAroundNow(-3_600_000, -1_000), "token-after-end"); // ended 1s ago

    const cookie = await loginRunner(ctx, "bounds@example.com");
    expect(await resultOf(await scan("token-before-start", cookie))).toBe("not_started");
    expect(await resultOf(await scan("token-at-start", cookie))).toBe("success");
    expect(await resultOf(await scan("token-after-end", cookie))).toBe("ended");
    expect(await stampCount("bounds@example.com", "club-b")).toBe(1);
  });

  it("stamps are immutable: deleting or editing the run afterwards never removes the stamp", async () => {
    const clubACookie = await loginClub("rheinufer", "rheinufer-secret");
    const clubBCookie = await loginClub("altstadt", "altstadt-secret");
    const runId = await seedRun("club-a", windowAroundNow(-60_000, 3_600_000), "token-immutable", "run-immutable");
    const editId = await seedRun("club-b", windowAroundNow(-60_000, 3_600_000), "token-immutable-edit", "run-immutable-edit");
    const cookie = await loginRunner(ctx, "keeper@example.com");

    expect(await resultOf(await scan("token-immutable", cookie))).toBe("success");
    expect(await resultOf(await scan("token-immutable-edit", cookie))).toBe("success");

    // Club A deletes its run, club B edits its run — both after the scans.
    const edit = await ctx.fetch(`/api/club/runs/${editId}`, {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: clubBCookie },
      body: JSON.stringify({
        title: "Edited after the scan",
        date: berlinDateOffset(0), // within this test's around-now edition
        startTime: "07:00",
        endTime: "09:00",
        meetingPointLabel: "Altstadt, Marktplatz",
        distance: null,
        pace: null,
      }),
    });
    expect(edit.status).toBe(200);
    const del = await ctx.fetch(`/api/club/runs/${runId}`, { method: "DELETE", headers: { cookie: clubACookie } });
    expect(del.status).toBe(204);

    // Both stamps survive; the deleted run's QR is now unknown.
    expect(await stampCount("keeper@example.com", "club-a")).toBe(1);
    expect(await stampCount("keeper@example.com", "club-b")).toBe(1);
    const rescan = await scan("token-immutable", cookie);
    expect(rescan.status).toBe(404);
    expect(await resultOf(rescan)).toBe("unknown");
  });
});
