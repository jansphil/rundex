-- rundex runner auth (ticket #3): email magic links.
-- The raw token only ever appears in the emailed link, the DB stores its
-- SHA-256 hash. Single-use is enforced via used_at, ~15 minute validity
-- via expires_at (see packages/domain MAGIC_LINK_TTL_MS).

CREATE TABLE magic_links (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  created_at TEXT NOT NULL, -- ISO datetime
  expires_at TEXT NOT NULL, -- ISO datetime
  used_at TEXT              -- ISO datetime, set when the link is redeemed (single-use)
);

CREATE INDEX idx_magic_links_email ON magic_links (email);
