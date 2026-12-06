import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env, SELF } from "cloudflare:test";
import { hashClubPassword } from "@rundex/domain";
import { insertEdition, insertRun, insertRunClub } from "@rundex/db";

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
}

interface PublicRunJson {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  meetingPoint: string | null;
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
    date: upcoming.date,
    startTime: upcoming.iso,
    endTime: upcomingEnd.iso,
    meetingPoint: "Rheinufer, Burgplatz",
    qrToken: "a".repeat(64),
  });
  await insertRun(env.DB, {
    id: "run-past-a",
    clubId: "club-a",
    title: "Long gone run",
    date: past.date,
    startTime: past.iso,
    endTime: pastEnd.iso,
    meetingPoint: "Somewhere old",
    qrToken: "b".repeat(64),
  });
  await insertRun(env.DB, {
    id: "run-later-b",
    clubId: "club-b",
    title: "Evening run through the old town",
    date: later.date,
    startTime: later.iso,
    endTime: laterEnd.iso,
    meetingPoint: null,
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
    // No login secrets or runner data may leak.
    for (const club of body.clubs) {
      expect(Object.keys(club).sort()).toEqual(["description", "id", "logoUrl", "name"]);
    }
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
    expect(morning.meetingPoint).toBe("Rheinufer, Burgplatz");
    expect(morning.startTime).toContain(morning.date);
    expect(Date.parse(morning.endTime)).toBeGreaterThan(Date.parse(morning.startTime));

    const evening = body.runs.find((r) => r.id === "run-later-b")!;
    expect(evening.clubName).toBe("Altstadt Runners");
    expect(evening.meetingPoint).toBeNull();

    // Runs are ordered by date/start time, and the QR token is never public.
    const ids = body.runs.map((r) => r.id);
    expect(ids).toEqual(["run-upcoming-a", "run-later-b"]);
    for (const run of body.runs) {
      expect(Object.keys(run).sort()).toEqual(
        ["clubId", "clubName", "date", "endTime", "id", "meetingPoint", "startTime", "title"]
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
      meetingPoint: "Rheinufer, Burgplatz",
    });
    expect(run).not.toHaveProperty("qrToken");
  });

  it("GET /api/runs/:id returns 404 for an unknown run", async () => {
    const res = await SELF.fetch(`${BASE}/api/runs/no-such-run`);
    expect(res.status).toBe(404);
  });
});
