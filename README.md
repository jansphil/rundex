# rundex

Gotta run 'em all.

City-wide running challenge web app for Düsseldorf (Edition: 1–31 March 2027).
Runners collect one digital **Stamp** per **Run Club** per **Edition** by scanning a
**QR Code** at a **Run**. Domain vocabulary: see [GLOSSARY.md](GLOSSARY.md); stack
decisions: see [docs/adr/0001-cloudflare-stack.md](docs/adr/0001-cloudflare-stack.md).

## Repository layout (npm workspaces)

- `apps/web` — `@rundex/web`, Vite + React SPA (built static assets, served by the worker)
- `apps/worker` — `@rundex/worker`, single Cloudflare Worker: API + static assets, `wrangler.toml`
- `packages/domain` — `@rundex/domain`, pure TypeScript domain logic (plain vitest)
- `packages/db` — `@rundex/db`, D1 migrations (`migrations/`) + queries

## Prerequisites

- Node.js 20+ (developed on v20.10)
- npm

## Local setup

```sh
npm install
npm run build -w @rundex/web          # build the SPA into apps/web/dist
npm run dev -w @rundex/worker         # wrangler dev on http://127.0.0.1:8787
```

Apply the D1 migrations to the local database:

```sh
cd apps/worker
npx wrangler d1 migrations apply rundex-db --local
```

`wrangler dev` then serves a placeholder page at `http://127.0.0.1:8787/` and the
health endpoint at `/api/health` (reports `ok` and the edition count from local D1).

## Test

```sh
npm test -ws
```

- `apps/worker`: HTTP-level e2e tests via `@cloudflare/vitest-pool-workers` against local D1
- `packages/db`: schema tests (tables, stamp uniqueness) against local D1 via the workers pool
- `packages/domain`, `apps/web`: plain vitest

## Deploy

Push to `main` triggers [.github/workflows/deploy.yml](.github/workflows/deploy.yml):
it installs dependencies, builds the SPA, applies D1 migrations remotely, and runs
`wrangler deploy` from `apps/worker`. Secrets live only in GitHub Actions secrets:

- `CLOUDFLARE_API_TOKEN` — Cloudflare API token with Workers Scripts Write + D1 Write
- `CLOUDFLARE_ACCOUNT_ID` — your Cloudflare account ID (dashboard → account → right sidebar,
  or `npx wrangler whoami`). Required: without it wrangler calls `/memberships` to discover
  the account, which fails for API tokens with error 9106.

Before the first deploy, set the real D1 `database_id` in `apps/worker/wrangler.toml`
(currently a placeholder; local dev works with it as-is). The worker starts on
`*.workers.dev`; switching to a subdomain of `paoburunning.com` is a one-line change
to the `name`/routes in `wrangler.toml`.
