import { readFileSync, readdirSync } from "node:fs";
import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

// The worker tests need the D1 migration SQL, but workerd cannot read files
// outside its module root, so all migrations are inlined at bundle time.
const migrationsDir = new URL("../../packages/db/migrations/", import.meta.url);
const migrations = readdirSync(migrationsDir)
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .map((name) => ({ name, sql: readFileSync(new URL(name, migrationsDir), "utf8") }));

export default defineWorkersConfig({
  define: {
    __RUNDEX_MIGRATIONS__: JSON.stringify(migrations),
  },
  test: {
    include: ["test/**/*.test.ts"],
    poolOptions: {
      workers: {
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          d1Databases: ["DB"],
          // Tests use a fixture assets dir so they don't depend on apps/web being built.
          assets: { directory: "./test/assets", binding: "ASSETS", runWorkerFirst: true },
        },
      },
    },
  },
});
