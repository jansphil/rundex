-- Localized club descriptions (critique F16): optional German translation of
-- the club description, shown in the German UI when present. The default
-- description stays the club's own (seed data: English).
ALTER TABLE run_clubs ADD COLUMN description_de TEXT NOT NULL DEFAULT '';
