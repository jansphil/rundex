-- rundex initial schema (GLOSSARY.md vocabulary):
-- editions, run_clubs, runs, runners, sessions, stamps.
-- One Stamp per Runner per Run Club per Edition is enforced by a UNIQUE constraint.

CREATE TABLE editions (
  id TEXT PRIMARY KEY,
  city TEXT NOT NULL,
  start_date TEXT NOT NULL, -- ISO date, Europe/Berlin
  end_date TEXT NOT NULL    -- ISO date, Europe/Berlin
);

CREATE TABLE run_clubs (
  id TEXT PRIMARY KEY,
  edition_id TEXT NOT NULL REFERENCES editions (id),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  logo_url TEXT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);

CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  club_id TEXT NOT NULL REFERENCES run_clubs (id),
  title TEXT NOT NULL,
  date TEXT NOT NULL,        -- ISO date of the run
  start_time TEXT NOT NULL,  -- ISO datetime, Europe/Berlin
  end_time TEXT NOT NULL,    -- ISO datetime, Europe/Berlin
  meeting_point TEXT,        -- free text, informational only
  qr_token TEXT NOT NULL UNIQUE
);

CREATE TABLE runners (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,       -- opaque session token (stored hashed)
  runner_id TEXT NOT NULL REFERENCES runners (id),
  created_at TEXT NOT NULL,  -- ISO datetime
  expires_at TEXT NOT NULL   -- ISO datetime
);

CREATE TABLE stamps (
  id TEXT PRIMARY KEY,
  runner_id TEXT NOT NULL REFERENCES runners (id),
  club_id TEXT NOT NULL REFERENCES run_clubs (id),
  edition_id TEXT NOT NULL REFERENCES editions (id),
  run_id TEXT NOT NULL,          -- originating run, no FK on purpose: Stamps are
                                 -- immutable and survive deletion of the run (ticket #5)
  scanned_at TEXT NOT NULL,  -- ISO datetime
  UNIQUE (runner_id, club_id, edition_id)    -- one stamp per runner per club per edition
);

CREATE INDEX idx_runs_club ON runs (club_id);
CREATE INDEX idx_stamps_runner_edition ON stamps (runner_id, edition_id);
CREATE INDEX idx_sessions_runner ON sessions (runner_id);
