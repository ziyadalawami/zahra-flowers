-- Constitution Principle VII (amended 2026-11-18): "wedding" replaces "congratulations" among the
-- eight occasions and comes first. The row is renamed in place so it keeps its id; its old
-- product links are removed because congratulations bouquets are not wedding flowers.
-- Deployments do not run the seed, so this is what changes production.
DELETE FROM "product_occasions"
WHERE "occasion_id" IN (SELECT "id" FROM "occasions" WHERE "slug" = 'congratulations');

UPDATE "occasions"
SET "slug" = 'wedding',
    "name_en" = 'Wedding',
    "name_ar" = 'زفاف',
    "description_en" = 'Soft, romantic flowers for the happiest day, and for the couple after it.',
    "description_ar" = 'أزهار رقيقة ورومانسية لأسعد الأيام، وللعروسين من بعده.',
    "updated_at" = CURRENT_TIMESTAMP
WHERE "slug" = 'congratulations';

-- New display order. Positions are unique, so move every row out of the way first.
UPDATE "occasions" SET "position" = "position" + 100;
UPDATE "occasions"
SET "position" = CASE "slug"
    WHEN 'wedding' THEN 1
    WHEN 'new-home' THEN 2
    WHEN 'graduation' THEN 3
    WHEN 'new-baby' THEN 4
    WHEN 'get-well-soon' THEN 5
    WHEN 'thank-you' THEN 6
    WHEN 'sympathy' THEN 7
    WHEN 'just-because' THEN 8
    ELSE "position"
  END;

-- Sample products follow prisma/seed-data/products.ts. Only rows that exist are linked, so a
-- store whose catalog was edited in the admin panel is not disturbed.
INSERT INTO "product_occasions" ("product_id", "occasion_id")
SELECT p."id", o."id"
FROM (VALUES
    ('vintage-rose-garden', 'wedding'),
    ('blush-rose-posy', 'wedding'),
    ('ranunculus-stems', 'wedding'),
    ('flame-tulip', 'thank-you'),
    ('flame-tulip', 'just-because'),
    ('evergreen-desk-plant', 'new-home'),
    ('crimson-bloom-basket', 'thank-you')
  ) AS links ("product_slug", "occasion_slug")
JOIN "products" p ON p."slug" = links."product_slug"
JOIN "occasions" o ON o."slug" = links."occasion_slug"
ON CONFLICT DO NOTHING;
