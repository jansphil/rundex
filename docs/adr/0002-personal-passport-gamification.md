# Runner-facing gamification: a personal, exploratory Passport

The runner experience is built around a personal **Passport** — a logo-only grid of all Run Clubs that fills with vivid stamps — with no leaderboard and no club names on the grid, inspired by the Passaporte Natura case study. The Challenge is cooperative city-wide exploration, not competition, and the sticker-album reveal (tap a logo to identify the club) is what drives runners to seek out clubs they haven't visited. A 100% vivid passport is the completion signal; the prize itself is fulfilled by Paobu outside the app.

## Considered Options

- **Leaderboard / public ranking**: rejected — turns a cooperative exploration challenge into a competition, and adds social pressure the brand doesn't want; personal progress is sufficient motivation.
- **Labeled checklist (club names under logos)**: rejected — instantly readable, but kills the exploration mechanic; names live only on club detail pages.
- **In-app completion/prize status**: rejected — the full-vivid passport already communicates completion; prize fulfillment happens manually via runner email (see ADR-0001), keeping the app free of rewards logic. (Amended 2026-12: the how-it-works panel now carries one static line — "Collect all the stamps and you're eligible for prizes." — informational only, still no rewards logic or dynamic prize status.)

## Consequences

- The Passport is the runner's home screen; upcoming runs are listed underneath it, and club/run details open as hash-routed pages (`#/clubs/:id`, `#/runs/:id`) — there is no tab bar or bottom navigation.
- Club identity on the grid relies on recognizable logos — club logos must be distinctive enough to identify by sight.
- Motivational feedback is a fixed, hard-coded message pool cycled in order, one message per collected stamp.
- Post-edition, the Passport locks read-only; no completion banner is ever shown. The only prize reference in the app is the static eligibility line in the how-it-works panel; fulfillment stays outside the app.
