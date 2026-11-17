-- Constitution Principle VII (amended 2026-11-17): "new home" replaces "anniversary" among the
-- eight occasions. The row is renamed in place so it keeps its id, its display position (1) and
-- every product linked to it; deployments do not run the seed, so this is what changes production.
UPDATE "occasions"
SET "slug" = 'new-home',
    "name_en" = 'New home',
    "name_ar" = 'منزل جديد',
    "description_en" = 'Fresh flowers and easy plants to make a new place feel like home.',
    "description_ar" = 'أزهار نضرة ونباتات سهلة العناية تجعل المكان الجديد بيتًا دافئًا.',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'anniversary';
