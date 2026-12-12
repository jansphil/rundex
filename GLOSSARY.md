# rundex

The domain language for the Paobu running challenge web app: runners collect digital stamps from run clubs in Düsseldorf during Spring 2027.

## Language

**Challenge**:
The city-wide running challenge organized by Paobu running, made of one or more **Editions**.
_Avoid_: Event series, competition, campaign

**Edition**:
One bounded run of the **Challenge** in a city and season with explicit start and end dates (currently: Düsseldorf, 1–31 March 2027). **Stamps** are collected per edition and lock when it ends.
_Avoid_: Season, year, tournament

**Run Club** (or **Club**):
A local running club in Düsseldorf that participates in the **Challenge** and awards **Stamps** to **Runners** at its runs.
_Avoid_: Organizer, team, group

**Runner**:
A person registered in the app who participates in the **Challenge** and collects **Stamps** from **Run Clubs**.
_Avoid_: User, participant, athlete, member

**Run**:
A single running event organized by a **Run Club**, with a defined start and end time during which its **QR Code** is valid, plus an optional distance and pace description shown to runners.
_Avoid_: Session, meetup, race

**Meeting Point**:
Free-text location of a **Run** (e.g., "Rheinufer, Burgplatz") shown to **Runners** for information only — never enforced.
_Avoid_: Venue, address, store location

**Stamp**:
A digital record that a **Runner** has collected from a **Run Club** — at most one per club per runner per **Challenge**.
_Avoid_: Badge, point, check-in

**QR Code**:
The rotating code a **Run Club** displays during a **Run**; scanning it within the run's time window awards the **Stamp**.
_Avoid_: Passcode, link

**Passport**:
The **Runner**'s collection view of all **Run Clubs** in an **Edition**, shown as a logo-only grid (clubs in alphabetical order, runner identifies each by tapping). A club's logo is dull until its **Stamp** is collected, then vivid. The Passport is the runner's home screen and locks read-only when the **Edition** ends.
_Avoid_: Dashboard, profile, collection page
