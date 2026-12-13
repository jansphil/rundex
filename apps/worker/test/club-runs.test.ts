import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env, SELF } from "cloudflare:test";
import { hashClubPassword } from "@rundex/domain";
import { insertEdition, insertRunClub } from "@rundex/db";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__;

// HTTP-level e2e seam for ticket #4: club login (shared username + password),
// club-scoped run CRUD, QR scan token uniqueness, and cross-club isolation.
// Clubs are seeded directly in D1 the way Paobu does (no admin UI).

interface RunJson {
  id: string;
  title: string;
  date: string;
  description: string | null;
  startTime: string;
  endTime: string;
  meetingPointLabel: string | null;
  meetingPointAddress: string | null;
  distance: string | null;
  pace: string | null;
  qrToken: string;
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
    username: "rheinufer",
    passwordHash: await hashClubPassword("rheinufer-secret"),
  });
  await insertRunClub(env.DB, {
    id: "club-b",
    editionId: "edition-2027-03",
    name: "Altstadt Runners",
    username: "altstadt",
    passwordHash: await hashClubPassword("altstadt-secret"),
  });
});

async function login(username: string, password: string): Promise<{ status: number; cookie: string | null; body: unknown }> {
  const res = await SELF.fetch("http://localhost/api/club/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const setCookie = res.headers.get("set-cookie");
  const cookie = setCookie ? setCookie.split(";")[0] : null;
  return { status: res.status, cookie, body: await res.json().catch(() => null) };
}

async function loginAsClubA(): Promise<string> {
  const { status, cookie } = await login("rheinufer", "rheinufer-secret");
  expect(status).toBe(200);
  expect(cookie).toBeTruthy();
  return cookie!;
}

async function loginAsClubB(): Promise<string> {
  const { status, cookie } = await login("altstadt", "altstadt-secret");
  expect(status).toBe(200);
  return cookie!;
}

const validRun = {
  title: "Morning run at the Rhine",
  date: "2027-03-06",
  startTime: "07:00",
  endTime: "09:00",
  description: "Easy 5k along the Rhine.",
  meetingPointLabel: "Rheinufer, Burgplatz",
  meetingPointAddress: "Burgplatz, 40213 Düsseldorf",
  distance: "5 km",
  pace: "6:00–7:00 min/km",
};

async function createRun(cookie: string, overrides: Record<string, unknown> = {}): Promise<{ status: number; body: (RunJson & { error?: string }) | null }> {
  const res = await SELF.fetch("http://localhost/api/club/runs", {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({ ...validRun, ...overrides }),
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as (RunJson & { error?: string }) | null };
}

describe("club login", () => {
  it("rejects an unknown username with 401", async () => {
    const { status, body } = await login("no-such-club", "whatever");
    expect(status).toBe(401);
    expect(body).toEqual({ error: "invalid username or password" });
  });

  it("rejects a wrong password with the same 401 (no user enumeration)", async () => {
    const { status, body } = await login("rheinufer", "wrong-password");
    expect(status).toBe(401);
    expect(body).toEqual({ error: "invalid username or password" });
  });

  it("logs in with the shared username + password and sets an HttpOnly session cookie", async () => {
    const res = await SELF.fetch("http://localhost/api/club/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "rheinufer", password: "rheinufer-secret" }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { club: { id: string; name: string; username: string } };
    expect(body.club).toEqual({ id: "club-a", name: "Laufclub Rheinufer", username: "rheinufer" });
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("rundex_club_session=");
    expect(setCookie).toContain("HttpOnly");
  });

  it("GET /api/club/me returns the logged-in club with the cookie, 401 without", async () => {
    const cookie = await loginAsClubA();
    const me = await SELF.fetch("http://localhost/api/club/me", { headers: { cookie } });
    expect(me.status).toBe(200);
    expect(((await me.json()) as { club: { id: string } }).club.id).toBe("club-a");

    const anon = await SELF.fetch("http://localhost/api/club/me");
    expect(anon.status).toBe(401);
  });

  it("logout invalidates the session", async () => {
    const cookie = await loginAsClubA();
    const logout = await SELF.fetch("http://localhost/api/club/logout", { method: "POST", headers: { cookie } });
    expect(logout.status).toBe(204);
    const me = await SELF.fetch("http://localhost/api/club/me", { headers: { cookie } });
    expect(me.status).toBe(401);
  });
});

describe("club run CRUD", () => {
  it("rejects run creation without a session", async () => {
    const res = await SELF.fetch("http://localhost/api/club/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(validRun),
    });
    expect(res.status).toBe(401);
  });

  it("creates a run with all fields, times interpreted in Europe/Berlin, and a QR scan token", async () => {
    const cookie = await loginAsClubA();
    const { status, body } = await createRun(cookie);
    expect(status).toBe(201);
    expect(body).toMatchObject({
      title: validRun.title,
      date: "2027-03-06",
      description: "Easy 5k along the Rhine.",
      startTime: "2027-03-06T07:00:00+01:00",
      endTime: "2027-03-06T09:00:00+01:00",
      meetingPointLabel: "Rheinufer, Burgplatz",
      meetingPointAddress: "Burgplatz, 40213 Düsseldorf",
      distance: "5 km",
      pace: "6:00–7:00 min/km",
    });
    expect(body!.id).toBeTruthy();
    expect(body!.qrToken).toMatch(/^[0-9a-f]{64}$/);
  });

  it("creates a run without a meeting point (optional field)", async () => {
    const cookie = await loginAsClubA();
    const { status, body } = await createRun(cookie, { meetingPointLabel: undefined, meetingPointAddress: undefined, title: "No meeting point run" });
    expect(status).toBe(201);
    expect(body!.meetingPointLabel).toBeNull();
    expect(body!.meetingPointAddress).toBeNull();
  });

  it("rejects invalid runs with 400 and a field-specific error message", async () => {
    const cookie = await loginAsClubA();
    const bad = async (overrides: Record<string, unknown>) => {
      const { status, body } = await createRun(cookie, overrides);
      expect(status).toBe(400);
      return body!.error!;
    };
    expect(await bad({ title: "" })).toBe("title is required");
    expect(await bad({ endTime: "06:00" })).toBe("endTime must be after startTime"); // end before start
    expect(await bad({ date: "06.03.2027" })).toBe("date must be a valid YYYY-MM-DD calendar date");
    expect(await bad({ startTime: "25:00" })).toBe("startTime and endTime must be valid HH:MM times");
    expect(await bad({ description: "x".repeat(201) })).toBe("description must be at most 200 characters");
  });

  it("enforces the length caps on title, meeting point, distance and pace", async () => {
    const cookie = await loginAsClubA();
    const bad = async (overrides: Record<string, unknown>) => {
      const { status, body } = await createRun(cookie, overrides);
      expect(status).toBe(400);
      return body!.error!;
    };
    expect(await bad({ title: "x".repeat(81) })).toBe("title must be at most 80 characters");
    expect(await bad({ meetingPointLabel: "x".repeat(201) })).toBe("meeting point label must be at most 200 characters");
    expect(await bad({ meetingPointAddress: "x".repeat(201) })).toBe("meeting point address must be at most 200 characters");
    expect(await bad({ distance: "x".repeat(51) })).toBe("distance must be at most 50 characters");
    expect(await bad({ pace: "x".repeat(51) })).toBe("pace must be at most 50 characters");
    // Caps accept their exact length, and free text like intervals passes.
    expect((await createRun(cookie, { title: "x".repeat(80), distance: "5 or 10 km", pace: "6:00–7:00 min/km" })).status).toBe(201);
  });

  it("rejects runs outside the club's edition, judged by the start date", async () => {
    const cookie = await loginAsClubA();
    const outside = await createRun(cookie, { date: "2027-04-01" });
    expect(outside.status).toBe(400);
    expect(outside.body!.error!).toBe("run date must be within the edition (2027-03-01 – 2027-03-31)");
    // Boundary days of the edition are allowed.
    expect((await createRun(cookie, { date: "2027-03-01", title: "First day run" })).status).toBe(201);
    expect((await createRun(cookie, { date: "2027-03-31", startTime: "23:00", endTime: "23:59", title: "Last day run" })).status).toBe(201);
  });

  it("lists only the club's own runs", async () => {
    const cookieA = await loginAsClubA();
    const cookieB = await loginAsClubB();
    await createRun(cookieA, { title: "Run of club A" });
    await createRun(cookieB, { title: "Run of club B" });

    const resA = await SELF.fetch("http://localhost/api/club/runs", { headers: { cookie: cookieA } });
    const runsA = (await resA.json()) as { runs: RunJson[] };
    expect(runsA.runs.every((r) => r.title !== "Run of club B")).toBe(true);
    expect(runsA.runs.some((r) => r.title === "Run of club A")).toBe(true);

    const resB = await SELF.fetch("http://localhost/api/club/runs", { headers: { cookie: cookieB } });
    const runsB = (await resB.json()) as { runs: RunJson[] };
    expect(runsB.runs.some((r) => r.title === "Run of club B")).toBe(true);
    expect(runsB.runs.some((r) => r.title === "Run of club A")).toBe(false);
  });

  it("reads, edits and deletes its own run", async () => {
    const cookie = await loginAsClubA();
    const created = (await createRun(cookie, { title: "Editable run" })).body!;

    const got = await SELF.fetch(`http://localhost/api/club/runs/${created.id}`, { headers: { cookie } });
    expect(got.status).toBe(200);
    expect(((await got.json()) as RunJson).qrToken).toBe(created.qrToken);

    const edit = await SELF.fetch(`http://localhost/api/club/runs/${created.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ ...validRun, title: "Edited run", startTime: "18:00", endTime: "20:00" }),
    });
    expect(edit.status).toBe(200);
    const edited = (await edit.json()) as RunJson;
    expect(edited.title).toBe("Edited run");
    expect(edited.startTime).toBe("2027-03-06T18:00:00+01:00");
    expect(edited.distance).toBe("5 km");
    expect(edited.pace).toBe("6:00–7:00 min/km");
    expect(edited.qrToken).toBe(created.qrToken); // QR token is stable across edits

    const del = await SELF.fetch(`http://localhost/api/club/runs/${created.id}`, {
      method: "DELETE",
      headers: { cookie },
    });
    expect(del.status).toBe(204);
    const after = await SELF.fetch(`http://localhost/api/club/runs/${created.id}`, { headers: { cookie } });
    expect(after.status).toBe(404);
  });
});

describe("QR scan token uniqueness", () => {
  it("assigns a unique token to every run, across clubs", async () => {
    const cookieA = await loginAsClubA();
    const cookieB = await loginAsClubB();
    const a1 = (await createRun(cookieA, { title: "QR run A1" })).body!;
    const a2 = (await createRun(cookieA, { title: "QR run A2" })).body!;
    const b1 = (await createRun(cookieB, { title: "QR run B1" })).body!;
    const tokens = [a1.qrToken, a2.qrToken, b1.qrToken];
    expect(new Set(tokens).size).toBe(tokens.length);
  });
});

describe("cross-club isolation", () => {
  it("club B cannot read, modify or delete club A's run (404, indistinguishable from nonexistent)", async () => {
    const cookieA = await loginAsClubA();
    const cookieB = await loginAsClubB();
    const runA = (await createRun(cookieA, { title: "Club A private run" })).body!;

    const got = await SELF.fetch(`http://localhost/api/club/runs/${runA.id}`, { headers: { cookie: cookieB } });
    expect(got.status).toBe(404);

    const put = await SELF.fetch(`http://localhost/api/club/runs/${runA.id}`, {
      method: "PUT",
      headers: { "content-type": "application/json", cookie: cookieB },
      body: JSON.stringify({ ...validRun, title: "Hijacked" }),
    });
    expect(put.status).toBe(404);

    const del = await SELF.fetch(`http://localhost/api/club/runs/${runA.id}`, {
      method: "DELETE",
      headers: { cookie: cookieB },
    });
    expect(del.status).toBe(404);

    // Club A's run is untouched.
    const stillThere = await SELF.fetch(`http://localhost/api/club/runs/${runA.id}`, { headers: { cookie: cookieA } });
    expect(stillThere.status).toBe(200);
    expect(((await stillThere.json()) as RunJson).title).toBe("Club A private run");
  });
});
