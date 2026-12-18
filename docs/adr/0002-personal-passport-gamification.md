# Runner-facing gamification: a personal, exploratory Passport

The runner experience is built around a personal **Passport** — a logo-only grid of all Run Clubs that fills with ink stamps — with no leaderboard and no club names on the grid, inspired by the Passaporte Natura case study. The Challenge is cooperative city-wide exploration, not competition, and the stamp reveal (tap a guide or an impression to identify the club) is what drives runners to seek out clubs they haven't visited. A full Passport is the completion signal; the prize itself is fulfilled by Paobu outside the app.

## Considered Options

- **Leaderboard / public ranking**: rejected — turns a cooperative exploration challenge into a competition, and adds social pressure the brand doesn't want; personal progress is sufficient motivation.
- **Labeled checklist (club names under logos)**: rejected — instantly readable, but kills the exploration mechanic; names live only on club detail pages.
- **In-app completion/prize status**: rejected — a full Passport already communicates completion; prize fulfillment happens manually via runner email (see ADR-0001), keeping the app free of rewards logic. (Amended 2026-12: the how-it-works panel now carries one static line — "Collect all the stamps and you're eligible for prizes." — informational only, still no rewards logic or dynamic prize status.)

## Consequences

- The Passport is the runner's home screen. The **Upcoming runs** section sits below it and shows an empty message when the schedule is empty. Club and run details open as hash-routed pages (`#/clubs/:id`, `#/runs/:id`) without a tab bar or bottom navigation.
- Each club has a fixed gray guide on white paper. A collected stamp overlays it with a slightly shifted and tilted ink impression in red, green, blue, or black.
- Collecting a stamp opens or stays on the Passport. The ink lands on its guide and confetti marks the award. Reduced-motion mode shows the final stamp and confirmation immediately.
- The club name determines the ink color. The club name and runner ID determine the horizontal and vertical offsets and tilt. The worker computes these values on demand for the runner's passport.
- Each club keeps its original `logo_url`. Clubs can provide a separate transparent `stamp_url` for artwork that needs details cut out of the ink. The original logo's silhouette supplies the default.
- Run Club and Run pages show the same collection panel. The stamp uses its Passport orientation, and the original full-color logo sits upright in the page header.
- The Passport shows a short confirmation after a successful QR scan or simulated collection. The JSON scan API also returns a motivational message selected by the collected stamp count.
- Post-edition, the Passport locks read-only; no completion banner is ever shown. The only prize reference in the app is the static eligibility line in the how-it-works panel; fulfillment stays outside the app.
