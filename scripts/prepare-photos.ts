/**
 * Turns the studio photo set into the files the site uses (design/photo-brief.md).
 *
 * Drop the generated or shot originals into `design/photos-raw/` using the names listed in the
 * brief (any of .png, .jpg, .jpeg, .webp), then run:
 *
 *   npm run photos:prepare            # process every photo that is there
 *   npm run photos:prepare -- --check # only list which photos are still missing
 *   npm run photos:prepare -- --only=occasions  # one group: hero, gallery, occasions, about, contact or products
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
  /** Other accepted names for the same original (tried after `raw`). */
  aliases?: string[];
  group: "hero" | "gallery" | "occasions" | "about" | "contact" | "products";
  /** Output file, relative to the repository root. */
  out: string;
  width: number;
  height: number;
  /** `inside` keeps the whole photo (the page crops it with CSS); `cover` crops to the size. */
  fit?: "cover" | "inside";
  /** A region to cut first, in pixels of the original, when the automatic crop would include
   * something it must not (a brand name, a person). */
  extract?: { left: number; top: number; width: number; height: number };
};

/** Hand-placed crops (CREDITS.md notes why). */
const EXTRACTS: Record<string, Target["extract"]> = {};

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "design", "photos-raw");
const EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"];

const WIDE = { width: 2560, height: 1440 }; // 16:9, full-bleed bands
const PORTRAIT = { width: 1200, height: 1500 }; // 4:5, gallery photos
const PRODUCT = { width: 1600, height: 2000 }; // 4:5, matches the admin upload size
const PORTRAIT_HERO = { width: 1152, height: 1440 }; // 4:5, the phone hero from its own original

/** The home hero (2026-12-02): a Gemini studio photo, saved by the owner as `hero.jpg`. */
const HERO = ["florist-studio"];
const HERO_ALIASES = ["hero"];
/** The photo gallery under the hero (Gemini, 2026-12-02, redone 2026-12-04; the owner saves them as `1`–`5`);
 * each tile crops its photo with CSS. */
const GALLERY = ["bicycle", "garden-bench", "kitchen", "window-seat", "picnic"];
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
/** The About page: the studio table (a wide band) and the four steps from market to door. */
const ABOUT_JOURNEY = ["journey-source", "journey-arrange", "journey-fresh", "journey-deliver"];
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
  ...HERO.map((name) => ({
    raw: name,
    aliases: HERO_ALIASES,
    group: "hero" as const,
    out: `src/assets/images/hero/${name}.jpg`,
    ...WIDE,
  })),
  ...GALLERY.map((name, index) => ({
    raw: name,
    aliases: [String(index + 1)],
    group: "gallery" as const,
    out: `src/assets/images/gallery/${name}.jpg`,
    width: 1600,
    height: 1600,
    fit: "inside" as const,
  })),
  ...OCCASIONS.map((name) => ({
    raw: name,
    group: "occasions" as const,
    out: `src/assets/images/occasions/${name}.jpg`,
    ...PORTRAIT,
  })),
  {
    raw: "intro",
    group: "about" as const,
    out: "src/assets/images/about/intro.jpg",
    ...WIDE,
  },
  ...ABOUT_JOURNEY.map((name) => ({
    raw: name,
    group: "about" as const,
    out: `src/assets/images/about/${name}.jpg`,
    ...PORTRAIT,
  })),
  // The Contact page's still life, in the arched window (4:5).
  { raw: "intro", group: "contact" as const, out: "src/assets/images/contact/intro.jpg", ...PORTRAIT },
  // Photo 1: front view on the studio backdrop (`<slug>-1` or `<slug>`). Photo 2: the same
  // product from directly above (`<slug>-2` or `<slug>-above`).
  ...PRODUCTS.flatMap((slug) =>
    [1, 2].map((n) => ({
      raw: `${slug}-${n}`,
      aliases: [n === 1 ? slug : `${slug}-above`],
      group: "products" as const,
      out: `public/images/products/${slug}-${n}.jpg`,
      ...PRODUCT,
    })),
  ),
];

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

function findRaw(target: Target): string | undefined {
  for (const name of [target.raw, ...(target.aliases ?? [])]) {
    for (const extension of EXTENSIONS) {
      const candidate = path.join(RAW_DIR, target.group, name + extension);
      if (existsSync(candidate)) return candidate;
    }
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
  const extract = EXTRACTS[`${target.group}/${target.raw}`];
  let image = sharp(source).autoOrient();
  if (extract) image = sharp(await image.extract(extract).toBuffer());
  // Cropped photos are never enlarged (it only adds bytes): a smaller original keeps its size,
  // cropped to the same ratio. The width stays a whole number of ratio units (4 for 4:5, 16 for
  // 16:9) so the ratio is exact.
  let { width, height } = target;
  if (target.fit !== "inside") {
    const sourceWidth = extract?.width ?? meta.width ?? width;
    const sourceHeight = extract?.height ?? meta.height ?? height;
    const scale = Math.min(1, sourceWidth / width, sourceHeight / height);
    const unit = target.width / greatestCommonDivisor(target.width, target.height);
    width = Math.floor((width * scale) / unit) * unit;
    height = Math.round((width * target.height) / target.width);
  }
  await image
    .resize(width, height, {
      fit: target.fit ?? "cover",
      // A whole photo (`inside`) is never enlarged either.
      withoutEnlargement: target.fit === "inside",
      // Product photos show the whole bouquet centred on the backdrop (photo brief), so they are
      // trimmed evenly; an "interesting area" crop could cut off its paper or stems.
      position: target.group === "products" ? "centre" : sharp.strategy.attention,
    })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(out);
}

/**
 * The phone hero (mobile-perf 2026-11-30): the centre 1280 x 1440 of the prepared 2560 x 1440 hero,
 * the part a portrait phone screen shows anyway (home-hero.tsx crops it with object-cover). Cut from
 * the prepared file, not the original, so both always frame the same moment; half the pixels of
 * the full photo, so phones fetch about half the bytes.
 */
async function preparePhoneHero(name: string): Promise<void> {
  const wide = path.join(ROOT, `src/assets/images/hero/${name}.jpg`);
  const meta = await sharp(wide).metadata();
  const width = Math.round(((meta.height ?? 1440) * 8) / 9);
  const left = Math.round(((meta.width ?? 2560) - width) / 2);
  await sharp(wide)
    .extract({ left, top: 0, width, height: meta.height ?? 1440 })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(path.join(ROOT, `src/assets/images/hero/${name}-phone.jpg`));
}

async function main(): Promise<void> {
  const checkOnly = process.argv.includes("--check");
  // `--only=<group>` leaves the other groups alone, so an original that sits in the folder but
  // is not wanted on the site is not picked up.
  const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice("--only=".length);
  const targets = TARGETS.filter((target) => !only || target.group === only);
  const missing: Target[] = [];
  let done = 0;
  for (const target of targets) {
    const source = findRaw(target);
    if (!source) {
      missing.push(target);
      continue;
    }
    if (!checkOnly) {
      await prepare(source, target);
      console.log(`  ✓ ${target.group}/${target.raw} -> ${target.out}`);
      if (target.group === "hero") {
        // A separate portrait original (`<name>-phone`, or `hero-phone`) is framed for phones
        // already; without one, the phone version is the centre of the wide photo.
        const phone: Target = {
          raw: `${target.raw}-phone`,
          aliases: (target.aliases ?? []).map((alias) => `${alias}-phone`),
          group: "hero",
          out: `src/assets/images/hero/${target.raw}-phone.jpg`,
          ...PORTRAIT_HERO,
        };
        const phoneSource = findRaw(phone);
        if (phoneSource) await prepare(phoneSource, phone);
        else await preparePhoneHero(target.raw);
        console.log(`  ✓ ${target.group}/${target.raw} -> its phone version`);
      }
    }
    done += 1;
  }
  console.log(`\n${done} of ${targets.length} photos ${checkOnly ? "found" : "prepared"}.`);
  if (missing.length > 0) {
    console.log("Still missing (the site keeps its stand-in photos for these):");
    for (const target of missing) {
      const names = [target.raw, ...(target.aliases ?? [])].join(" or ");
      console.log(`  - design/photos-raw/${target.group}/: ${names}`);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
