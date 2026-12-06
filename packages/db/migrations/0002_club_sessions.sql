-- Club sessions: opaque HttpOnly-cookie sessions for Run Club accounts,
-- distinct from runner sessions (the sessions table stays runner-only).
-- The id is the SHA-256 hex of the opaque token carried by the cookie,
-- the raw token is never stored.

CREATE TABLE club_sessions (
  id TEXT PRIMARY KEY,       -- SHA-256 hex of the opaque session token
  club_id TEXT NOT NULL REFERENCES run_clubs (id),
  created_at TEXT NOT NULL,  -- ISO datetime
  expires_at TEXT NOT NULL   -- ISO datetime
);

CREATE INDEX idx_club_sessions_club ON club_sessions (club_id);
