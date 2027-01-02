# rundex

The domain language for the Paobu running challenge web app: runners collect digital stamps from run clubs in Düsseldorf during Spring 2027.

## Language

**Challenge**:
The city-wide running challenge organized by Paobu running, made of one or more **Editions**.
_Avoid_: Event series, competition, campaign
**Deutsch**: Challenge (or "Lauf-Challenge")

**Edition**:
One bounded run of the **Challenge** in a city and season with explicit start and end dates (currently: Düsseldorf, 1–31 March 2027). **Stamps** are collected per edition and lock when it ends.
_Avoid_: Season, year, tournament
**Deutsch**: Edition

**Run Club** (or **Club**):
A local running club in Düsseldorf that participates in the **Challenge** and awards **Stamps** to **Runners** at its runs.
_Avoid_: Organizer, team, group
**Deutsch**: Laufclub (or "Club")

**Social Links** (of a Run Club):
A **Run Club**'s optional external presences — website, Strava, Instagram — each a full URL, shown as icon links on the club's detail page only when set.
_Avoid_: Socials, social media accounts, link list
**Deutsch**: Social Links

**Runner**:
A person registered in the app who participates in the **Challenge** and collects **Stamps** from **Run Clubs**. Each Runner is identified by one verified email address: however they sign in, the same verified email always resolves to the same Runner, so a person's **Stamps** never split across two accounts.
_Avoid_: User, participant, athlete, member
**Deutsch**: Läufer (or "Runner")

**Run**:
A single running event organized by a **Run Club**, defined by its start and end instants (ISO datetimes in Europe/Berlin; the calendar date is derived from the start, never stored separately) during which its **QR Code** is valid. A Run's calendar date must fall within its **Edition** (judged by the start date). Optionally carries a short **Description** (≤ 200 characters), a distance and pace note, and a **Meeting Point**.
_Avoid_: Session, meetup, race
**Deutsch**: Lauf

**Description** (of a Run):
An optional short free-text summary of a **Run** (at most 200 characters, e.g. "Easy 5k along the Rhine, all paces welcome"), shown on run detail views. Distinct from the Run's title (its name) and its distance/pace notes (logistics).
_Avoid_: Notes, body text, long description
**Deutsch**: Beschreibung

**Meeting Point**:
Where a **Run** gathers, in two parts: a human-readable **label** (e.g., "Rheinufer, Burgplatz") shown to **Runners**, and an optional concrete **address** (e.g., "Burgplatz, 40213 Düsseldorf") used to open the location in Google Maps or Apple Maps (the label is the fallback when no address is set). Informational only — never enforced.
_Avoid_: Venue, store location
**Deutsch**: Treffpunkt

**Stamp**:
A digital record that a **Runner** collected from a **Run Club**. Each Runner can collect one Stamp from each Club per **Edition**.
_Avoid_: Badge, point, check-in
**Deutsch**: Stempel

**QR Code**:
The rotating code a **Run Club** displays during a **Run**; scanning it within the run's time window awards the **Stamp**.
_Avoid_: Passcode, link
**Deutsch**: QR-Code

**Passport**:
The **Runner**'s home screen and **Stamp** collection for an **Edition**. Each **Run Club** has a gray stamp guide, ordered alphabetically. A collected Stamp appears as an ink impression over its guide. Tapping either opens the Run Club page. The Passport becomes read-only when the Edition ends.
_Avoid_: Dashboard, profile, collection page
**Deutsch**: Pass
