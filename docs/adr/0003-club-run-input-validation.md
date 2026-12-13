# Club run input: one shared validator in the domain package

Run creation and editing (club workspace, `POST/PUT /api/club/runs`) are validated by a single function, `validateRunPayload` in `@rundex/domain`, used authoritatively by the worker and by the web form for inline feedback. The rules and the field-specific error messages therefore cannot drift between client and server.

## Considered Options

- **Strict structured distance/pace** (e.g. a parsed `5 km` number, a `min/km` range): rejected — real runs legitimately carry intervals and multiple lengths ("5 or 10 km", "6:00–7:00 min/km"), so a rigid grammar would reject valid input. Distance and pace stay free text, capped at 50 characters, with format guidance via form placeholders only.
- **Validation only in the worker**: rejected — the web form would mirror the rules by hand (maxLength hints, duplicated messages) and drift.
- **Validation only in the web form**: rejected — the API is the authoritative boundary; a hand-rolled client could bypass it.

## Rules (enforced by `validateRunPayload`)

- Length caps: title 80, description 200 (UTF-16 code units, matching GLOSSARY.md), meeting point label 200, meeting point address 200, distance 50, pace 50.
- `date`/`startTime`/`endTime` must form a valid Europe/Berlin window (`berlinRunWindow`); the run's calendar date must fall within the club's **Edition**, judged by the start date only — a run starting on the edition's last day is valid even late at night.
- All free-text fields are trimmed; empty strings normalize to `null`.
- Errors are field-specific, user-facing messages returned as the 400 body `{ error }` and shown verbatim in the form.

## Consequences

- The web form mirrors the caps via `maxLength`, shows a live counter on the description, and validates inline before submit; the worker re-checks authoritatively on every create and update.
- Seed scripts insert runs directly into D1 and bypass the API, so seeding is unaffected by these rules.
