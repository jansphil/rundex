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
const CLUBS = [
  {
    id: "club-rheinufer",
    name: "Laufclub Rheinufer",
    description: "Morning runs along the Rhine.",
    logoUrl: "/logos/rheinufer.svg",
    username: "rheinufer",
    password: "rheinufer-dev",
  },
  {
    id: "club-altstadt",
    name: "Altstadt Runners",
    description: "Evening runs through the old town.",
    logoUrl: "/logos/altstadt.svg",
    username: "altstadt",
    password: "altstadt-dev",
  },
  {
    id: "club-nachtlaeufer",
    name: "Nachtläufer",
    description: "Night runs under the city lights.",
    logoUrl: "/logos/nachtlaeufer.svg",
    username: "nachtlaeufer",
    password: "nachtlaeufer-dev",
  },
  {
    id: "club-huegelpark",
    name: "Hügelpark Run Club",
    description: "Hilly trail runs in the park.",
    logoUrl: "/logos/huegelpark.svg",
    username: "huegelpark",
    password: "huegelpark-dev",
  },
];

const sqlString = (value) => `'${String(value).replaceAll("'", "''")}'`;

async function seedSql() {
  const statements = [];
  // With RUNDEX_EDITION_ID the edition already exists — don't overwrite its dates.
  if (!process.env.RUNDEX_EDITION_ID) {
    statements.push(
      `INSERT OR REPLACE INTO editions (id, city, start_date, end_date) VALUES (${sqlString(EDITION.id)}, ${sqlString(EDITION.city)}, ${sqlString(EDITION.startDate)}, ${sqlString(EDITION.endDate)})`
    );
  }
  for (const club of CLUBS) {
    const passwordHash = await hashClubPassword(club.password);
    statements.push(
      `INSERT OR REPLACE INTO run_clubs (id, edition_id, name, description, logo_url, username, password_hash) VALUES (${sqlString(club.id)}, ${sqlString(EDITION.id)}, ${sqlString(club.name)}, ${sqlString(club.description)}, ${club.logoUrl ? sqlString(club.logoUrl) : "NULL"}, ${sqlString(club.username)}, ${sqlString(passwordHash)})`
    );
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
  console.log(`Seeded edition ${EDITION.id} and ${CLUBS.length} run clubs into ${remote ? "live" : "local"} D1:`);
  for (const club of CLUBS) console.log(`  ${club.username} / ${club.password} (${club.name})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
