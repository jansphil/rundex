import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig({
  test: {
    include: ["test/**/*.test.ts"],
    poolOptions: {
      workers: {
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          d1Databases: ["DB"],
          // Serve .sql files as Text modules so tests can import migrations.
          modulesRules: [{ type: "Text", include: ["**/*.sql"] }],
        },
      },
    },
  },
});
