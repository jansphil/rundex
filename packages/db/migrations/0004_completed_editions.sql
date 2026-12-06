-- Runner checklist completion (ticket #7): when a Runner's Stamps cover every
-- Run Club of an Edition, the Edition is recorded as completed for that Runner.
-- One completion record per runner per edition. Paobu reads completion states
-- for prizes directly from this table (fulfillment stays out of band).
-- The raw completion is also derivable from stamps vs. run_clubs, but the
-- record freezes the moment of completion (e.g. before the edition locks).

CREATE TABLE completed_editions (
  id TEXT PRIMARY KEY,
  runner_id TEXT NOT NULL REFERENCES runners (id),
  edition_id TEXT NOT NULL REFERENCES editions (id),
  completed_at TEXT NOT NULL, -- ISO datetime the last stamp was collected
  UNIQUE (runner_id, edition_id)
);

CREATE INDEX idx_completed_editions_edition ON completed_editions (edition_id);
