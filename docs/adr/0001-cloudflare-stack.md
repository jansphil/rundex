# Cloudflare stack for the rundex web app

The web app runs entirely on Cloudflare's free tier: a single Worker serves the API and the built frontend's static assets, with D1 (SQLite) as the only database. This was chosen because the domain model is small and relational (uniqueness of stamps is enforced by a DB constraint), a one-city one-month challenge is far below the free-tier limits (100k Worker requests/day, 5 GB D1), and a single deployable keeps operations at zero. Paobu operates on the database directly, so a real SQL database was required over KV/Durable Objects.

## Considered Options

- **Separate Pages frontend + Worker API**: rejected — two deploys, CORS and cross-site cookie handling for no benefit at this scale.
- **KV / Durable Objects instead of D1**: rejected — no relational constraints, and Paobu needs direct SQL access for club seeding and prize fulfillment.
- **Postmark / Mailgun / SendGrid / AWS SES for magic-link email**: rejected — free tiers too small (Postmark 100/mo), reduced (Mailgun 500/mo), removed (SendGrid), or operationally heavy (SES).
- **Resend for email**: kept as fallback — best developer experience, but its 100 emails/day hard cap is a risk on big run days when many runners request magic links at once.
- **Framework frontend (SvelteKit / Next.js on Workers)**: rejected — more moving parts on Workers than the app needs.

## Consequences

- Magic links go out via **SMTP2GO** (free 300 emails/day, EU hosting, strong deliverability), with a console-log fallback in local dev when no API key is configured. *(Amended 2027-01: superseded — Firebase Auth sends Runner auth email itself; see [ADR-0004](0004-firebase-runner-auth.md). The provider comparisons above are kept as historical record.)*
- Repo layout is npm workspaces: `apps/web` (Vite + React SPA), `apps/worker` (API + static assets, `wrangler.toml`), `packages/domain` (pure TS domain logic, unit-tested without infrastructure), `packages/db` (D1 migrations + queries).
- Auth splits by persona: runners use single-use ~15-minute magic links with opaque HttpOnly-cookie sessions stored in D1; run clubs use a shared username + password hashed with WebCrypto (PBKDF2) in the Worker, resets done manually by Paobu in the DB. *(Amended 2027-01: Runner auth moved to Firebase Auth, keeping the same D1 cookie sessions — see [ADR-0004](0004-firebase-runner-auth.md). Run Club auth unchanged.)*
- Tests: `@cloudflare/vitest-pool-workers` for HTTP-level e2e tests against local in-memory D1, plain vitest for `packages/domain`.
- Deploy: GitHub Actions on push to `main` via `wrangler deploy`; secrets only in GitHub Actions secrets. Production URL starts on `*.workers.dev`, moving to a subdomain of `paoburunning.com` (e.g. `rundex.paoburunning.com`) as a one-line `wrangler.toml` change.
- First scaling step when 100k requests/day is not enough: Workers paid plan ($5/mo).
