-- Seed the current Edition (ticket #9): Duesseldorf, 1-31 March 2027.
-- Dates are calendar dates interpreted in Europe/Berlin (GLOSSARY.md).
-- OR IGNORE keeps the seed idempotent: re-running migrations or the dev
-- seed script never conflicts with the row.
--
-- NOTE: migration files are inlined into the worker bundle as ByteStrings, so
-- they must stay ASCII. "Düsseldorf" is written as 'D' || char(252) ||
-- 'sseldorf' (char(252) is U+00FC "ü", UTF-8 encoded by SQLite).

INSERT OR IGNORE INTO editions (id, city, start_date, end_date)
VALUES ('edition-2027-03', 'D' || char(252) || 'sseldorf', '2027-03-01', '2027-03-31');
