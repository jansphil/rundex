# Runner authentication moves to Firebase Auth

Runner sign-in moves from self-hosted email magic links (ADR-0001) to **Firebase Auth** on the Blaze plan: Google sign-in plus email-link passwordless, with Firebase sending the auth emails itself within daily quotas — expected cost $0 at our scale (auth emails are quota-limited, never metered; 50k MAU free). The SPA exchanges a Firebase ID token once at `POST /api/auth/session` for the existing D1-backed HttpOnly cookie session, because the QR scan flow structurally requires cookies: a phone camera opens `/scan/<token>` directly and cannot carry an `Authorization` header. Runner identity stays keyed by verified email in D1 (see GLOSSARY.md); an email claim only links to an existing Runner when the token's `email_verified` is true.

## Considered Options

- **Keep magic links + pay SMTP2GO Starter (~$10/mo)**: rejected — solves the email quota (free tier is 200/day, 1,000/month against ~100 expected signups/day) but not the first-login friction at runs, and adds no social sign-in.
- **Hand-rolled Google sign-in + paid SMTP2GO**: rejected — we would own security-sensitive OAuth and account-linking code; Firebase provides verified-email linking natively ("one account per email address") and sends auth email at $0.
- **Supabase Auth / Auth0 / Kinde**: rejected — each failed a settled requirement. Supabase and Auth0 still require our own SMTP provider in production (quota unsolved) and leave identity linking to manual configuration; Auth0's free tier forces a branded hosted login page; Kinde has no email-link passwordless (OTP only).
- **Pure bearer-token sessions (drop the D1 cookie)**: rejected — camera-opened `/scan/<token>` URLs cannot carry credentials, so cookie sessions are structurally required by the scan flow.

## Consequences

- New external dependency: a Google Auth outage during the Edition blocks Runner logins. Accepted knowingly — the switch happens pre-launch (production held only test accounts, deleted for a clean-slate cutover), when migration is cheap; after launch it would be a migration project.
- The Firebase console owns email templates (bilingual DE+EN) and sending quotas. Blaze requires a billing account with $1/$5 budget alerts; phone/SMS auth stays disabled; only Authentication is enabled in the Firebase project, so no other Firebase product can meter cost.
- SMTP2GO secrets, the `magic_links` table, and the magic-link domain logic are removed. Rate limiting on auth endpoints is dropped for now (Firebase quotas bound email volume) and can be re-added later if abuse appears.
- Run Club auth is unchanged: separate persona, shared username + password (PBKDF2 via WebCrypto), manual resets by Paobu in the DB.
- ADR-0001's runner-auth and magic-link-email bullets are amended to point here.
