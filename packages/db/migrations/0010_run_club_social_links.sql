-- Optional Social Links of a Run Club (GLOSSARY.md): full external URLs
-- (website, Strava, Instagram), shown as icon links on the club detail page
-- only when set. Written directly in the database by Paobu (no admin UI).
ALTER TABLE run_clubs ADD COLUMN website_url TEXT;
ALTER TABLE run_clubs ADD COLUMN strava_url TEXT;
ALTER TABLE run_clubs ADD COLUMN instagram_url TEXT;
