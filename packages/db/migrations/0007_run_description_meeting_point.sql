-- Run model refinements (grill-with-docs)
-- 1. description: optional short free-text description of a Run (max 200
--    chars, enforced by the API), shown on run detail views
-- 2. meeting point split: the free-text label runners read is renamed to
--    meeting_point_label, and meeting_point_address is the concrete address
--    used for Google/Apple Maps links (the label is the fallback when null)
-- 3. date dropped: the ISO start_time/end_time (Europe/Berlin offset) are the
--    single source of truth, the calendar date is derived from start_time for
--    display and ordering (ORDER BY start_time)
-- Stays ASCII and free of semicolons outside statements: migration files are
-- inlined into the worker bundle as ByteStrings and split on the semicolon

ALTER TABLE runs ADD COLUMN description TEXT;
ALTER TABLE runs ADD COLUMN meeting_point_address TEXT;
ALTER TABLE runs RENAME COLUMN meeting_point TO meeting_point_label;
ALTER TABLE runs DROP COLUMN date;
