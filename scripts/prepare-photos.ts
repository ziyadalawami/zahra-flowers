/**
 * Turns the studio photo set into the files the site uses (design/photo-brief.md).
 *
 * Drop the generated or shot originals into `design/photos-raw/` using the names listed in the
 * brief (any of .png, .jpg, .jpeg, .webp), then run:
 *
 *   npm run photos:prepare            # process every photo that is there
 *   npm run photos:prepare -- --check # only list which photos are still missing
 *
 * Each photo is auto-oriented, cropped to its target ratio around the most interesting area,
 * resized, and saved as a JPEG (quality 82, metadata removed). Missing originals are skipped,
 * so the set can arrive a few photos at a time.
 */
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

type Target = {
  /** Name of the original in design/photos-raw/<group>/, without extension. */
  raw: string;
  group: "hero" | "studio" | "occasions" | "products";
  /** Output file, relative to the repository root. */
  out: string;
  width: number;
  height: number;
};

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "design", "photos-raw");
const EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"];

const WIDE = { width: 2560, height: 1440 }; // 16:9, full-bleed bands
const PORTRAIT = { width: 1200, height: 1500 }; // 4:5, gallery photos
const PRODUCT = { width: 1600, height: 2000 }; // 4:5, matches the admin upload size

const HERO = ["studio-morning", "wrapped-bouquet", "wedding-table", "ready-to-deliver"];
const STUDIO_PORTRAIT = ["story-bench", "step-pick", "step-arrange", "step-wrap", "step-deliver"];
const STUDIO_WIDE = ["note-band"];
const OCCASIONS = [
  "wedding",
  "new-home",
  "graduation",
  "new-baby",
  "get-well-soon",
  "thank-you",
  "sympathy",
  "just-because",
];
const PRODUCTS = [
  "tulip-carnival",
  "coral-garden-rose",
  "keepsake-flower-box",
  "vintage-rose-garden",
  "zebra-haworthia-pot",
  "blush-rose-posy",
  "flame-tulip",
  "ranunculus-harvest-basket",
  "evergreen-desk-plant",
  "sunset-tulips",
  "ranunculus-stems",
  "crimson-bloom-basket",
  "blooming-pincushion-cactus",
];

const TARGETS: Target[] = [
  ...HERO.map((name) => ({ raw: name, group: "hero" as const, out: `src/assets/images/hero/${name}.jpg`, ...WIDE })),
  ...STUDIO_PORTRAIT.map((name) => ({
    raw: name,
    group: "studio" as const,
    out: `src/assets/images/studio/${name}.jpg`,
    ...PORTRAIT,
  })),
  ...STUDIO_WIDE.map((name) => ({ raw: name, group: "studio" as const, out: `src/assets/images/studio/${name}.jpg`, ...WIDE })),
  ...OCCASIONS.map((name) => ({
    raw: name,
    group: "occasions" as const,
    out: `src/assets/images/occasions/${name}.jpg`,
    ...PORTRAIT,
  })),
  // Photo 1: front view on the studio backdrop. Photo 2: the same product from directly above.
  ...PRODUCTS.flatMap((slug) =>
    [1, 2].map((n) => ({
      raw: `${slug}-${n}`,
      group: "products" as const,
      out: `public/images/products/${slug}-${n}.jpg`,
      ...PRODUCT,
    })),
  ),
];

function findRaw(target: Target): string | undefined {
  for (const extension of EXTENSIONS) {
    const candidate = path.join(RAW_DIR, target.group, target.raw + extension);
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

async function prepare(source: string, target: Target): Promise<void> {
  const out = path.join(ROOT, target.out);
  mkdirSync(path.dirname(out), { recursive: true });
  const meta = await sharp(source).metadata();
  if ((meta.width ?? 0) < target.width * 0.5 || (meta.height ?? 0) < target.height * 0.5) {
    console.warn(`  ! ${target.raw}: only ${meta.width} x ${meta.height}; it will look soft`);
  }
  await sharp(source)
    .autoOrient()
    .resize(target.width, target.height, { fit: "cover", position: sharp.strategy.attention })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(out);
}

async function main(): Promise<void> {
  const checkOnly = process.argv.includes("--check");
  const missing: Target[] = [];
  let done = 0;
  for (const target of TARGETS) {
    const source = findRaw(target);
    if (!source) {
      missing.push(target);
      continue;
    }
    if (!checkOnly) {
      await prepare(source, target);
      console.log(`  ✓ ${target.group}/${target.raw} -> ${target.out}`);
    }
    done += 1;
  }
  console.log(`\n${done} of ${TARGETS.length} photos ${checkOnly ? "found" : "prepared"}.`);
  if (missing.length > 0) {
    console.log("Still missing (the site keeps its stand-in photos for these):");
    for (const target of missing) console.log(`  - design/photos-raw/${target.group}/${target.raw}.png`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
