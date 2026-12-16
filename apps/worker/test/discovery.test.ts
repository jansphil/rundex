import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env, SELF } from "cloudflare:test";
import { hashClubPassword } from "@rundex/domain";
import { insertEdition, insertRun, insertRunClub } from "@rundex/db";
import { isDev } from "../src/public";
import type { AuthEnv } from "../src/auth";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__;

// HTTP-level e2e seam for ticket #6: public discovery API (no login required).
// GET /api/clubs lists every Run Club of the current Edition, GET /api/runs
// lists upcoming Runs with the club name, GET /api/runs/:id is the detail view.
// Seeded the way Paobu does: directly in D1 (no admin UI).

const BASE = "http://localhost";

interface PublicClubJson {
  id: string;
  name: string;
  description: string;
  logoUrl: string | null;
  stampUrl?: string;
}

interface PublicRunJson {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  meetingPointLabel: string | null;
  meetingPointAddress: string | null;
  clubId: string;
  clubName: string;
}

function isoDaysFromNow(days: number, hour: number, minute = 0): { date: string; iso: string } {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const date = d.toISOString().slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  const iso = `${date}T${pad(hour)}:${pad(minute)}:00+01:00`;
  return { date, iso };
}

beforeAll(async () => {
  await applyD1Migrations(
    env.DB,
    migrations.map((m) => ({
      name: m.name,
      queries: m.sql
        .split(";")
        .map((q) => q.trim())
        .filter(Boolean),
    }))
  );
  await insertEdition(env.DB, {
    id: "edition-2027-03",
    city: "Düsseldorf",
    startDate: "2027-03-01",
    endDate: "2027-03-31",
  });
  await insertRunClub(env.DB, {
    id: "club-a",
    editionId: "edition-2027-03",
    name: "Laufclub Rheinufer",
    description: "Morning runs along the Rhine.",
    stampUrl: "/stamps/rheinufer.svg",
    username: "rheinufer",
    passwordHash: await hashClubPassword("rheinufer-secret"),
  });
  await insertRunClub(env.DB, {
    id: "club-b",
    editionId: "edition-2027-03",
    name: "Altstadt Runners",
    description: "Evening runs through the old town.",
    username: "altstadt",
    passwordHash: await hashClubPassword("altstadt-secret"),
  });

  const upcoming = isoDaysFromNow(10, 7);
  const upcomingEnd = isoDaysFromNow(10, 9);
  const past = isoDaysFromNow(-10, 7);
  const pastEnd = isoDaysFromNow(-10, 9);
  const later = isoDaysFromNow(20, 18);
  const laterEnd = isoDaysFromNow(20, 20);

  await insertRun(env.DB, {
    id: "run-upcoming-a",
    clubId: "club-a",
    title: "Morning run at the Rhine",
    startTime: upcoming.iso,
    endTime: upcomingEnd.iso,
    meetingPointLabel: "Rheinufer, Burgplatz",
    meetingPointAddress: "Burgplatz, 40213 Düsseldorf",
    distance: "5 km",
    pace: "6:00–7:00 min/km",
    qrToken: "a".repeat(64),
  });
  await insertRun(env.DB, {
    id: "run-past-a",
    clubId: "club-a",
    title: "Long gone run",
    startTime: past.iso,
    endTime: pastEnd.iso,
    meetingPointLabel: "Somewhere old",
    distance: null,
    pace: null,
    qrToken: "b".repeat(64),
  });
  await insertRun(env.DB, {
    id: "run-later-b",
    clubId: "club-b",
    title: "Evening run through the old town",
    startTime: later.iso,
    endTime: laterEnd.iso,
    meetingPointLabel: null,
    distance: null,
    pace: null,
    qrToken: "c".repeat(64),
  });
});

describe("public discovery API (no login)", () => {
  it("GET /api/clubs lists every club of the current edition, without credentials", async () => {
    const res = await SELF.fetch(`${BASE}/api/clubs`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { edition: { id: string; city: string }; clubs: PublicClubJson[] };
    expect(body.edition.id).toBe("edition-2027-03");
    expect(body.edition.city).toBe("Düsseldorf");
    expect(body.clubs.map((c) => c.name).sort()).toEqual(["Altstadt Runners", "Laufclub Rheinufer"]);
    const rheinufer = body.clubs.find((c) => c.id === "club-a")!;
    expect(rheinufer.description).toBe("Morning runs along the Rhine.");
    expect(rheinufer.stampUrl).toBe("/stamps/rheinufer.svg");
    const altstadt = body.clubs.find((c) => c.id === "club-b")!;
    expect(altstadt).not.toHaveProperty("stampUrl");
    // No login secrets or runner data may leak.
    expect(Object.keys(rheinufer).sort()).toEqual(["description", "id", "logoUrl", "name", "stampUrl"]);
    expect(Object.keys(altstadt).sort()).toEqual(["description", "id", "logoUrl", "name"]);
  });

  it("GET /api/runs lists upcoming runs with title, club, time window and meeting point", async () => {
    const res = await SELF.fetch(`${BASE}/api/runs`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { runs: PublicRunJson[] };
    const titles = body.runs.map((r) => r.title);
    expect(titles).toContain("Morning run at the Rhine");
    expect(titles).toContain("Evening run through the old town");
    // A run whose window has already ended is not upcoming.
    expect(titles).not.toContain("Long gone run");

    const morning = body.runs.find((r) => r.id === "run-upcoming-a")!;
    expect(morning.clubName).toBe("Laufclub Rheinufer");
    expect(morning.clubId).toBe("club-a");
    expect(morning.meetingPointLabel).toBe("Rheinufer, Burgplatz");
    expect(morning.meetingPointAddress).toBe("Burgplatz, 40213 Düsseldorf");
    expect(morning.startTime).toContain(morning.date);
    expect(Date.parse(morning.endTime)).toBeGreaterThan(Date.parse(morning.startTime));

    const evening = body.runs.find((r) => r.id === "run-later-b")!;
    expect(evening.clubName).toBe("Altstadt Runners");
    expect(evening.meetingPointLabel).toBeNull();

    // Runs are ordered by date/start time, and the QR token is never public.
    const ids = body.runs.map((r) => r.id);
    expect(ids).toEqual(["run-upcoming-a", "run-later-b"]);
    for (const run of body.runs) {
      expect(Object.keys(run).sort()).toEqual(
        ["clubId", "clubName", "date", "description", "distance", "endTime", "id", "meetingPointAddress", "meetingPointLabel", "pace", "startTime", "title"]
      );
    }
  });

  it("GET /api/runs/:id returns the run detail with the same information", async () => {
    const res = await SELF.fetch(`${BASE}/api/runs/run-upcoming-a`);
    expect(res.status).toBe(200);
    const run = (await res.json()) as PublicRunJson;
    expect(run).toMatchObject({
      id: "run-upcoming-a",
      title: "Morning run at the Rhine",
      clubName: "Laufclub Rheinufer",
      meetingPointLabel: "Rheinufer, Burgplatz",
    distance: "5 km",
    pace: "6:00–7:00 min/km",
    });
    expect(run).not.toHaveProperty("qrToken");
  });

  it("GET /api/runs/:id returns 404 for an unknown run", async () => {
    const res = await SELF.fetch(`${BASE}/api/runs/no-such-run`);
    expect(res.status).toBe(404);
  });
});

// Collect-link testing aid: on non-production deployments the run detail
// also carries the QR scan token for a logged-in runner, so the collect flow
// can be tested from the run page. Logged-out visitors and production
// (ENVIRONMENT=production) never get the token.

/** Logs a runner in through the dev magic-link fallback and returns the session cookie. */
async function loginRunner(email: string): Promise<string> {
  const res = await SELF.fetch(`${BASE}/api/auth/magic-link`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { devMagicLink?: string };
  expect(body.devMagicLink).toBeDefined();
  const verify = await SELF.fetch(body.devMagicLink as string, { redirect: "manual" });
  expect(verify.status).toBe(302);
  const match = (verify.headers.get("set-cookie") ?? "").match(/rundex_session=([^;]+)/);
  expect(match).not.toBeNull();
  return match![1];
}

describe("dev collect-link token on GET /api/runs/:id", () => {
  it("omits the QR token for a logged-out visitor, even on localhost", async () => {
    const res = await SELF.fetch(`${BASE}/api/runs/run-upcoming-a`);
    expect(res.status).toBe(200);
    const run = (await res.json()) as PublicRunJson & { qrToken?: string };
    expect(run.qrToken).toBeUndefined();
  });

  it("includes the QR token for a logged-in runner on a loopback host (dev)", async () => {
    const cookie = await loginRunner("dev-runner@example.com");
    const res = await SELF.fetch(`${BASE}/api/runs/run-upcoming-a`, {
      headers: { cookie: `rundex_session=${cookie}` },
    });
    expect(res.status).toBe(200);
    const run = (await res.json()) as PublicRunJson & { qrToken?: string };
    expect(run.qrToken).toBe("a".repeat(64));
    expect(run.title).toBe("Morning run at the Rhine");
  });

  it("includes the QR token for a logged-in runner on any host when not production (e.g. deployed dev)", async () => {
    const cookie = await loginRunner("deployed-runner@example.com");
    const res = await SELF.fetch(`http://rundex.example.com/api/runs/run-upcoming-a`, {
      headers: { cookie: `rundex_session=${cookie}` },
    });
    expect(res.status).toBe(200);
    const run = (await res.json()) as PublicRunJson & { qrToken?: string };
    expect(run.qrToken).toBe("a".repeat(64));
  });

  it("isDev gates on ENVIRONMENT only: false for production, true otherwise", () => {
    expect(isDev({ ENVIRONMENT: "production" } as AuthEnv)).toBe(false);
    expect(isDev({ ENVIRONMENT: "development" } as AuthEnv)).toBe(true);
  });
});
