-- Runner auth moves to Firebase Auth (spec #67, ADR-0004): each Runner maps
-- to a Firebase Auth user via firebase_uid. Nullable, the uid is backfilled
-- on first verified-email sign-in (GLOSSARY.md: one verified email = one
-- Runner). UNIQUE so one Firebase user never resolves to two Runners,
-- multiple NULLs are allowed (SQLite UNIQUE treats NULLs as distinct).

ALTER TABLE runners ADD COLUMN firebase_uid TEXT;

CREATE UNIQUE INDEX idx_runners_firebase_uid ON runners (firebase_uid);
