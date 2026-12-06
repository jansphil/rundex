import { readFileSync } from "node:fs";
import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

// The worker test needs the D1 migration SQL, but workerd cannot read files
// outside its module root, so the SQL is inlined at bundle time.
const migrationSql = readFileSync(
  new URL("../../packages/db/migrations/0001_initial.sql", import.meta.url),
  "utf8"
);

export default defineWorkersConfig({
  define: {
    __RUNDEX_MIGRATION_SQL__: JSON.stringify(migrationSql),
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
