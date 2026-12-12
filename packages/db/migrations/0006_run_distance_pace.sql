-- Distance and pace of a Run: free-text, informational only (e.g. "5 km",
-- "6:00-7:00 min/km"), shown on run lists and the run detail page.

ALTER TABLE runs ADD COLUMN distance TEXT;
ALTER TABLE runs ADD COLUMN pace TEXT;
