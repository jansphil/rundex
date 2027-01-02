-- Runner auth moves to Firebase Auth (spec #67, ADR-0004): the self-hosted
-- email magic-link flow is removed entirely, so its table is dropped.
-- IF EXISTS keeps the migration safe on databases that never applied 0002.

DROP TABLE IF EXISTS magic_links;
