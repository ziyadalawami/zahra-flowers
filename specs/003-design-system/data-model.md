# Data Model: Garden Design System and Home Hero

No database changes. The "data" in this feature is static configuration in source code.

## DesignToken (src/lib/design-tokens.ts)

| Field | Type | Rules |
|-------|------|-------|
| `name` | string | Matches a CSS variable in `globals.css` without `--` (e.g. `primary`) |
| `hex` | `#RRGGBB` | MUST equal the value in `globals.css` (unit test) |
| `labelKey` | translation key | Under `styleGuide.colors.*`, in both message files |
| `group` | `"surface" \| "text" \| "brand" \| "state"` | Groups swatches on the style guide |

**Contrast pairs** (`CONTRAST_PAIRS`): `{ foreground, background, minRatio }` where `minRatio` is
4.5 for text and 3 for field borders and the focus ring. Every pair MUST pass (unit test).

## Typography scale (TYPE_SCALE)

Ordered list of `{ className, labelKey }` shown on the style guide (display XL → caption).

## RADIUS_SCALE and SPACING_SCALE

Ordered lists of `{ token, labelKey }` / `{ step, px }` shown on the style guide.

## HeroSlide (src/lib/hero-slides.ts), retired 2026-11-27

*The hero is one photo now: `HOME_HERO` in `src/lib/home-hero.ts` (`image`, `href`), its words
in `home.hero.{heading,body,cta,alt}`.*


| Field | Type | Rules |
|-------|------|-------|
| `id` | string | Unique, kebab-case; used for React keys and message keys |
| `image` | `StaticImageData` | Static import from `src/assets/images/hero/`; flowers only (FR-018) |
| `messageKey` | string | `home.hero.slides.<id>` with `title`, `body`, `alt` in both locales |

- `HERO_SLIDES` is an ordered, read-only array; order = display order.
- At least 3 slides (FR-011); with one slide, controls are hidden (edge case).

## PlaceholderPhoto record (src/assets/images/CREDITS.md)

One row per file: file path, subject, source URL, author, license, date downloaded. Required for
every image added under `src/assets/images/` (FR-019).
