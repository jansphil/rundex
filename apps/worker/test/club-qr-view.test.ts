import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env, SELF } from "cloudflare:test";
import { hashClubPassword } from "@rundex/domain";
import { insertEdition, insertRunClub, type Run } from "@rundex/db";
import { runEnded } from "../src/qrView";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__;

// HTTP-level e2e seam for ticket #8: the club's full-screen QR display view,
// served by the worker at GET /club/runs/:runId/qr (club session required,
// club-scoped). The page carries the scan URL (.../scan/<qrToken>), the run's
// validity window, and a "run ended" state once the end time has passed.

interface RunJson {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  meetingPoint: string | null;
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

async function loginAsClubA(): Promise<string> {
  const res = await SELF.fetch("http://localhost/api/club/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "rheinufer", password: "rheinufer-secret" }),
  });
  expect(res.status).toBe(200);
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  return cookie;
}

async function loginAsClubB(): Promise<string> {
  const res = await SELF.fetch("http://localhost/api/club/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "altstadt", password: "altstadt-secret" }),
  });
  expect(res.status).toBe(200);
  return res.headers.get("set-cookie")!.split(";")[0];
}

async function createRun(cookie: string, overrides: Record<string, unknown> = {}): Promise<RunJson> {
  const res = await SELF.fetch("http://localhost/api/club/runs", {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify({
      title: "Morning run at the Rhine",
      date: "2027-03-06",
      startTime: "07:00",
      endTime: "09:00",
      meetingPoint: "Rheinufer, Burgplatz",
      ...overrides,
    }),
  });
  expect(res.status).toBe(201);
  return (await res.json()) as RunJson;
}

async function getQrView(cookie: string | null, runId: string): Promise<Response> {
  return SELF.fetch(`http://localhost/club/runs/${runId}/qr`, {
    headers: cookie ? { cookie } : {},
  });
}

describe("club QR display view", () => {
  it("requires a club session (401 without a cookie)", async () => {
    const cookie = await loginAsClubA();
    const run = await createRun(cookie);
    const res = await getQrView(null, run.id);
    expect(res.status).toBe(401);
  });

  it("is club-scoped: club B gets 404 for club A's run QR view", async () => {
    const cookieA = await loginAsClubA();
    const cookieB = await loginAsClubB();
    const run = await createRun(cookieA, { title: "Club A QR run" });
    const res = await getQrView(cookieB, run.id);
    expect(res.status).toBe(404);
  });

  it("renders the full-screen QR view for an active run: scan URL with the QR token plus the validity window", async () => {
    const cookie = await loginAsClubA();
    // End time in the future (now is before 2027-03-06): run is still active.
    const run = await createRun(cookie, { title: "Active run", date: "2027-03-06", startTime: "07:00", endTime: "09:00" });

    const res = await getQrView(cookie, run.id);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();

    // The QR encodes the scan URL with the run's unique token.
    expect(html).toContain(`/scan/${run.qrToken}`);
    // The validity window (start–end, Europe/Berlin) is shown next to the QR.
    expect(html).toContain("2027-03-06");
    expect(html).toContain("07:00");
    expect(html).toContain("09:00");
    expect(html).toContain("Europe/Berlin");
    // An active run is not marked as ended.
    expect(html).not.toContain("Run ended");
    // The page renders the QR client-side from the scan URL with the qrcode library.
    expect(html).toContain("qrcode");
    // The qrcode library sets inline width/height (480px) on the canvas, which
    // would overflow a phone viewport; the stylesheet must override the inline
    // styles so the QR always fits within the viewport.
    expect(html).toContain("width: min(80vw, 60vh) !important");
    expect(html).toContain("height: auto !important");
  });

  it("shows the 'run ended' state for a past run (server still rejects scans regardless)", async () => {
    const cookie = await loginAsClubA();
    // End time in the past: the view must show the ended state.
    const run = await createRun(cookie, { title: "Past run", date: "2026-03-06", startTime: "07:00", endTime: "09:00" });

    const res = await getQrView(cookie, run.id);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain(`/scan/${run.qrToken}`);
    expect(html).toContain("Run ended");
  });

  it("boundary: the run is ended at t >= endTime, matching the server scan gate", () => {
    // The scan gate (runWindowStatus) treats t >= endTime as ended; the QR
    // view's informational state must use the same boundary so it never shows
    // a code as valid after the server would reject it.
    const run = { endTime: "2027-03-06T09:00:00+01:00" } as Run;
    expect(runEnded(run, new Date("2027-03-06T08:59:59+01:00"))).toBe(false);
    expect(runEnded(run, new Date("2027-03-06T09:00:00+01:00"))).toBe(true);
    expect(runEnded(run, new Date("2027-03-06T09:00:01+01:00"))).toBe(true);
  });
});
