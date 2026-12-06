import { beforeAll, describe, expect, it } from "vitest";
import { applyD1Migrations, env, SELF } from "cloudflare:test";

// Injected by vitest.config.ts (workerd cannot import files outside its root).
const migrations = __RUNDEX_MIGRATIONS__.map((m) => ({
  name: m.name,
  queries: m.sql
    .split(";")
    .map((q) => q.trim())
    .filter(Boolean),
}));

// HTTP-level e2e seam: drive the worker like a browser against local D1.
// Migrations are applied to the local D1 before the tests run.

beforeAll(async () => {
  await applyD1Migrations(env.DB, migrations);
});

describe("SPA shell", () => {
  it("GET / serves the web app's index.html (mobile-first viewport) as HTML", async () => {
    const res = await SELF.fetch("http://localhost/");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const body = await res.text();
    expect(body).toContain("rundex");
    expect(body).toContain('name="viewport" content="width=device-width, initial-scale=1.0"');
    expect(body).toContain('id="root"');
  });
});

describe("API", () => {
  it("GET /api/health reports ok and reaches local D1", async () => {
    await env.DB.prepare(
      "INSERT INTO editions (id, city, start_date, end_date) VALUES (?, ?, ?, ?)"
    )
      .bind("edition-2027-03", "Düsseldorf", "2027-03-01", "2027-03-31")
      .run();

    const res = await SELF.fetch("http://localhost/api/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; editions: number };
    expect(body.status).toBe("ok");
    expect(body.editions).toBe(1);
  });
});
