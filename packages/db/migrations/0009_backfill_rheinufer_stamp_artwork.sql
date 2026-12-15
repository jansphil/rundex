-- Use the dedicated cutout wherever the built-in Rheinufer logo is already assigned.
UPDATE run_clubs
SET stamp_url = '/stamps/rheinufer.svg'
WHERE logo_url = '/logos/rheinufer.svg'
  AND stamp_url IS NULL;
