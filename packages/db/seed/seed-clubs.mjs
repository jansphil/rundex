#!/usr/bin/env node
// Seeds the local dev D1 database with the current Edition and the run clubs
// (Paobu seeds clubs directly in the database — there is no admin UI).
//
// Usage:
//   npm run seed:clubs:local -w @rundex/db   # local D1 used by `wrangler dev`
//   npm run seed:clubs -w @rundex/db         # live D1 (apps/worker/wrangler.toml)
//   RUNDEX_EDITION_ID=edition-demo-2026-12 npm run seed:clubs -w @rundex/db
//                                            # attach clubs to an existing edition
//
// WARNING: INSERT OR REPLACE overwrites the edition and club rows — against
// the live DB this resets the seeded clubs' passwords to the -dev values.
//
// The PBKDF2 functions below are a plain-JS copy of packages/domain/src/password.ts
// so this script runs on bare Node; packages/domain/test/password.test.ts
// cross-checks that the two implementations stay compatible.

import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const ALGORITHM = "pbkdf2-sha256";
const ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BITS = 256;

function toBase64(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64(value) {
  const bin = atob(value);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveBits(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    KEY_BITS
  );
  return new Uint8Array(bits);
}

export async function hashClubPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const key = await deriveBits(password, salt, ITERATIONS);
  return `${ALGORITHM}$${ITERATIONS}$${toBase64(salt)}$${toBase64(key)}`;
}

export async function verifyClubPassword(password, stored) {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== ALGORITHM) return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations <= 0) return false;
  let salt, expected;
  try {
    salt = fromBase64(parts[2]);
    expected = fromBase64(parts[3]);
  } catch {
    return false;
  }
  if (expected.length === 0) return false;
  const actual = await deriveBits(password, salt, iterations);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

// Dev-only club accounts. Paobu manages real credentials directly in the DB.
// The edition defaults to the March 2027 Düsseldorf edition; set
// RUNDEX_EDITION_ID to attach the clubs to an existing edition instead (the
// app only shows clubs of the edition active today, so seeding the upcoming
// 2027-03 edition leaves the live app unchanged until March).
const EDITION = {
  id: process.env.RUNDEX_EDITION_ID ?? "edition-2027-03",
  city: "Düsseldorf",
  startDate: "2027-03-01",
  endDate: "2027-03-31",
};

// Logos are static assets in apps/web/public/logos, served at /logos/<file>.
// Each club also gets two runs (see RUN_SCHEDULE below): one this evening and
// one in three days, so the upcoming-runs lists and the scan flow work right
// after seeding.
//
// Social links use Paobu Running's real URLs (the Challenge organizer), spread
// 3/2/1/0 across the clubs so every rendering state — all links, two, a single
// one, none — is visible in dev.
const PAOBU = {
  websiteUrl: "https://www.paoburun.com/",
  stravaUrl: "https://www.strava.com/clubs/1930413",
  instagramUrl: "https://www.instagram.com/paobu_running/",
};
const CLUBS = [
  {
    id: "club-rheinufer",
    name: "Laufclub Rheinufer",
    description: "Morning runs along the Rhine.",
    descriptionDe: "Morgenläufe entlang des Rheins.",
    logoUrl: "/logos/rheinufer.svg",
    stampUrl: "/stamps/rheinufer.svg",
    ...PAOBU,
    username: "rheinufer",
    password: "rheinufer-dev",
    runs: [
      { title: "Sundowner am Rheinufer", description: "Easy 6k along the Rhine, all paces welcome.", meetingPointLabel: "Rheinufer, Burgplatz", meetingPointAddress: "Burgplatz, 40213 Düsseldorf", distance: "6 km", pace: "6:00–6:45 min/km" },
      { title: "Morgenlauf am Rhein", description: "Morning 5k along the Rhine promenade.", meetingPointLabel: "Rheinufer, Burgplatz", meetingPointAddress: "Burgplatz, 40213 Düsseldorf", distance: "5 km", pace: "6:00–7:00 min/km" },
    ],
  },
  {
    id: "club-altstadt",
    name: "Altstadt Runners",
    description: "Evening runs through the old town.",
    descriptionDe: "Abendläufe durch die Altstadt.",
    logoUrl: "/logos/altstadt.svg",
    websiteUrl: PAOBU.websiteUrl,
    stravaUrl: PAOBU.stravaUrl,
    username: "altstadt",
    password: "altstadt-dev",
    runs: [
      { title: "Altstadt-Runde", description: "7k loop through the old town's backstreets.", meetingPointLabel: "Altstadt, Marktplatz", meetingPointAddress: "Marktplatz, 40213 Düsseldorf", distance: "7 km", pace: "5:45–6:30 min/km" },
      { title: "Lichterlauf durch die Altstadt", description: "Floodlit 10k through the historic core.", meetingPointLabel: "Altstadt, Marktplatz", meetingPointAddress: "Marktplatz, 40213 Düsseldorf", distance: "10 km", pace: "6:15–7:00 min/km" },
    ],
  },
  {
    id: "club-nachtlaeufer",
    name: "Nachtläufer",
    description: "Night runs under the city lights.",
    descriptionDe: "Nachtläufe im Licht der Stadt.",
    logoUrl: "/logos/nachtlaeufer.svg",
    instagramUrl: PAOBU.instagramUrl,
    username: "nachtlaeufer",
    password: "nachtlaeufer-dev",
    runs: [
      { title: "Nachtlauf durch die City", description: "8k under the city lights on the Kö.", meetingPointLabel: "Königsallee, Jan-Wellem-Platz", meetingPointAddress: "Jan-Wellem-Platz, 40212 Düsseldorf", distance: "8 km", pace: "6:00–6:45 min/km" },
      { title: "Mitternachtsrunde", description: "12k night run, headlamps recommended.", meetingPointLabel: "Königsallee, Jan-Wellem-Platz", meetingPointAddress: "Jan-Wellem-Platz, 40212 Düsseldorf", distance: "12 km", pace: "6:30–7:15 min/km" },
    ],
  },
  {
    id: "club-huegelpark",
    name: "Hügelpark Run Club",
    description: "Hilly trail runs in the park.",
    descriptionDe: "Hügelige Trail-Läufe im Park.",
    logoUrl: "/logos/huegelpark.svg",
    username: "huegelpark",
    password: "huegelpark-dev",
    runs: [
      { title: "After-Work-Hügel", description: "Flat 5k around the park lake after work.", meetingPointLabel: "Hügelpark, Nordtor", meetingPointAddress: "Nordtor, Hügelpark, 40479 Düsseldorf", distance: "5 km", pace: "6:15–7:00 min/km" },
      { title: "Hügelpark-Trails", description: "Hilly 9k on the park's trail network.", meetingPointLabel: "Hügelpark, Nordtor", meetingPointAddress: "Nordtor, Hügelpark, 40479 Düsseldorf", distance: "9 km", pace: "6:30–7:30 min/km" },
    ],
  },
];

// Run schedule per club, relative to now (Europe/Berlin): run 1 this evening,
// run 2 in three days — both upcoming (end_time in the future) after seeding.
const RUN_SCHEDULE = [
  { dayOffset: 0, startHour: 18, endHour: 20 },
  { dayOffset: 3, startHour: 7, endHour: 9 },
];

const berlinDateTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
const berlinOffset = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", timeZoneName: "shortOffset" });

/** Berlin wall-clock date and UTC offset for `date`, e.g. { date: "2026-12-09", offset: "+01:00" }. */
function berlinDateAndOffset(date) {
  const parts = Object.fromEntries(berlinDateTime.formatToParts(date).map((p) => [p.type, p.value]));
  const tz = berlinOffset.formatToParts(date).find((p) => p.type === "timeZoneName").value; // "GMT+1"
  let offset = "+00:00";
  const m = tz.match(/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/);
  if (m) offset = `${m[1]}${m[2].padStart(2, "0")}:${m[3] ?? "00"}`;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, offset };
}

/** ISO datetime at a Berlin wall-clock hour on the given day, e.g. "2026-12-09T18:00:00+01:00". */
function berlinRunTime(dayOffset, hour, now) {
  const { date, offset } = berlinDateAndOffset(new Date(now + dayOffset * 86_400_000));
  return `${date}T${String(hour).padStart(2, "0")}:00:00${offset}`;
}

const sqlString = (value) => `'${String(value).replaceAll("'", "''")}'`;

async function seedSql() {
  const statements = [];
  // With RUNDEX_EDITION_ID the edition already exists — don't overwrite its dates.
  if (!process.env.RUNDEX_EDITION_ID) {
    statements.push(
      `INSERT OR REPLACE INTO editions (id, city, start_date, end_date) VALUES (${sqlString(EDITION.id)}, ${sqlString(EDITION.city)}, ${sqlString(EDITION.startDate)}, ${sqlString(EDITION.endDate)})`
    );
  }
  const now = Date.now();
  for (const club of CLUBS) {
    const passwordHash = await hashClubPassword(club.password);
    statements.push(
      `INSERT INTO run_clubs (id, edition_id, name, description, description_de, logo_url, stamp_url, website_url, strava_url, instagram_url, username, password_hash)
       VALUES (${sqlString(club.id)}, ${sqlString(EDITION.id)}, ${sqlString(club.name)}, ${sqlString(club.description)}, ${sqlString(club.descriptionDe ?? "")}, ${club.logoUrl ? sqlString(club.logoUrl) : "NULL"}, ${club.stampUrl ? sqlString(club.stampUrl) : "NULL"}, ${club.websiteUrl ? sqlString(club.websiteUrl) : "NULL"}, ${club.stravaUrl ? sqlString(club.stravaUrl) : "NULL"}, ${club.instagramUrl ? sqlString(club.instagramUrl) : "NULL"}, ${sqlString(club.username)}, ${sqlString(passwordHash)})
       ON CONFLICT(id) DO UPDATE SET edition_id = excluded.edition_id, name = excluded.name,
         description = excluded.description, description_de = excluded.description_de, logo_url = excluded.logo_url, stamp_url = excluded.stamp_url,
         website_url = excluded.website_url, strava_url = excluded.strava_url, instagram_url = excluded.instagram_url,
         username = excluded.username, password_hash = excluded.password_hash`
    );
    club.runs.forEach((run, i) => {
      const startIso = berlinRunTime(RUN_SCHEDULE[i].dayOffset, RUN_SCHEDULE[i].startHour, now);
      const endIso = berlinRunTime(RUN_SCHEDULE[i].dayOffset, RUN_SCHEDULE[i].endHour, now);
      const runId = `run-${club.id}-${i + 1}`;
      // No separate date column: the calendar date is derived from start_time.
      statements.push(
        `INSERT OR REPLACE INTO runs (id, club_id, title, description, start_time, end_time, meeting_point_label, meeting_point_address, distance, pace, qr_token) VALUES (${sqlString(runId)}, ${sqlString(club.id)}, ${sqlString(run.title)}, ${sqlString(run.description)}, ${sqlString(startIso)}, ${sqlString(endIso)}, ${sqlString(run.meetingPointLabel)}, ${sqlString(run.meetingPointAddress)}, ${run.distance ? sqlString(run.distance) : "NULL"}, ${run.pace ? sqlString(run.pace) : "NULL"}, ${sqlString(`seed-${runId}`)})`
      );
    });
  }
  return statements.join(";\n") + ";\n";
}

async function main() {
  const sql = await seedSql();
  const dir = mkdtempSync(join(tmpdir(), "rundex-seed-"));
  const file = join(dir, "seed-clubs.sql");
  writeFileSync(file, sql);
  // Local D1 state is keyed by database_id: packages/db/wrangler.toml uses a
  // placeholder id, apps/worker/wrangler.toml the real one that `wrangler dev`
  // and the deployed worker use. --remote seeds the live database (no --local,
  // worker config by default); locally it seeds the database the dev worker
  // reads when RUNDEX_WRANGLER_CONFIG=../../apps/worker/wrangler.toml is set.
  const remote = process.argv.includes("--remote");
  const config = process.env.RUNDEX_WRANGLER_CONFIG ?? (remote ? "../../apps/worker/wrangler.toml" : undefined);
  // wrangler 4.x defaults d1 execute to LOCAL — remote mode must say --remote
  // explicitly, otherwise the seed silently lands in the local dev database.
  execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "rundex-db", ...(remote ? ["--remote"] : ["--local"]), ...(config ? ["--config", config] : []), "--file", file],
    {
      cwd: new URL("..", import.meta.url),
      stdio: "inherit",
    }
  );
  console.log(`Seeded edition ${EDITION.id}, ${CLUBS.length} run clubs and ${CLUBS.length * RUN_SCHEDULE.length} runs into ${remote ? "live" : "local"} D1:`);
  for (const club of CLUBS) console.log(`  ${club.username} / ${club.password} (${club.name}, ${club.runs.length} runs)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
