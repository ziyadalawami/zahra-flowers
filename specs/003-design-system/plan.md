# Implementation Plan: Garden Design System and Home Hero

**Branch**: `003-design-system` | **Date**: 2026-11-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/003-design-system/spec.md`

## Summary

Give the store one garden-inspired visual system: a cream, blush, and leaf-green palette, an
elegant serif display face paired with a clean body face in both English (Cormorant Garamond +
Inter) and Arabic (Amiri + Noto Sans Arabic), a soft rounded radius scale, and shadcn/ui
components (Radix base, RTL mode) restyled to those tokens. Apply it to the layout, header,
footer (with a delicate inline-SVG flower border), placeholder pages, and auth pages, without
changing auth behaviour. Add a full-bleed home hero slider (shadcn Carousel on Embla, with
autoplay that respects reduced motion, RTL-aware arrows, keys, and swipe) using four bundled CC0
flower photos, and a noindex `/style-guide` page that shows every token and component.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Next.js 16.4.6, React 19.3.0, next-intl ^4.15.1, Tailwind CSS 4.3.3;
new: shadcn/ui components (copied source) and their runtime packages, see below

**Storage**: N/A (no schema changes)

**Testing**: Vitest (unit), Playwright Chromium (e2e)

**Target Platform**: Modern evergreen browsers, mobile first; deployed on Vercel

**Project Type**: Web application (Next.js App Router, single project)

**Performance Goals**: Hero LCP < 2.5 s on a typical mobile connection; CLS ≈ 0 for the hero;
JS added to the home page ≲ 15 kB gzip (Embla + autoplay + small client component)

**Constraints**: All text translated (lint-enforced); logical direction utilities only
(test-enforced); WCAG 2.2 AA contrast (test-enforced); 44 px touch targets; no images of people

**Scale/Scope**: ~12 existing pages restyled, 1 new page, 6 shadcn components, 1 slider

### New runtime dependencies (justification required by the constitution)

| Package | Version | Why |
|---------|---------|-----|
| `radix-ui` | 1.8.1 | shadcn base: `Slot` (Button `asChild` for links) and `Label` |
| `class-variance-authority` | 0.7.1 | shadcn variant definitions for Button/Alert |
| `clsx` + `tailwind-merge` | 2.1.1 / 3.7.0 | `cn()` helper that merges caller classes over defaults |
| `lucide-react` | 1.73.0 | shadcn icon set (chevrons, pause/play, alert icons); tree-shaken |
| `embla-carousel-react` | 8.6.0 | Swipe/drag/loop/RTL carousel engine behind shadcn Carousel |
| `embla-carousel-autoplay` | 8.6.0 | Autoplay with stop-on-hover/focus/interaction (FR-014) |

Dev-only: none. The shadcn CLI is run with `npx` and not installed.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | All new text (hero, alt text, control labels, style guide) in both message files; carousel direction, keys, and arrows mirror in RTL; Arabic fonts for display and body | ✅ |
| II. Type safety & validation | Strict TS, no `any`; no new user input | ✅ |
| III. Mobile-first UX | Mobile-first hero and layouts; 44 px targets; focus rings; translated labels; no-JS first slide | ✅ |
| IV. Tested commerce logic | No commerce logic; adds a contrast unit test and hero/style-guide e2e tests | ✅ |
| V. Built only when needed | No galleries, hover switch, reviews, 360°, video, or journey UI; hero data and media folder leave room for them | ✅ |
| VI. Secure by default | No secrets; images are bundled (no third-party requests at runtime) | ✅ |
| VII. Garden design & content | Garden palette and mood; large real flower photos; CC0 photos checked for no people/hands/faces; simple-shape illustration; shadcn/ui themed; reviewed in both locales | ✅ |
| Tech stack | Uses the stack; each new runtime dependency justified above | ✅ |

**Post-design re-check (after Phase 1)**: ✅ No violations. The decision to keep the custom
account and mobile menus (research R2) keeps shadcn/ui usage for new components while protecting
tested behaviour, and is consistent with Principle VII ("use shadcn/ui components styled to match
the theme") because those two menus are existing, accessible components that get the same theme.

## Project Structure

### Documentation (this feature)

```text
specs/003-design-system/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/ui-design-system.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
components.json                         # shadcn config (radix-nova, rtl, lucide)
src/
├── app/
│   ├── globals.css                     # tokens (hex), @theme inline, fonts per :lang, base layer
│   └── [locale]/
│       ├── layout.tsx                  # display fonts added
│       ├── page.tsx                    # home: HeroSlider
│       ├── style-guide/page.tsx        # NEW
│       ├── (auth)/layout.tsx           # blush background + card container
│       └── not-found.tsx, error.tsx, [...rest]/page.tsx   # restyled
├── assets/images/
│   ├── hero/*.jpg                      # NEW CC0 photos
│   └── CREDITS.md                      # NEW
├── components/
│   ├── ui/                             # NEW shadcn: button, input, label, card, alert, carousel
│   ├── home/hero-slider.tsx            # NEW client component
│   ├── decor/garden-border.tsx         # NEW inline SVG illustration
│   ├── style-guide/*.tsx               # NEW swatch/specimen pieces
│   ├── layout/*                        # restyled header, footer, nav, menus, language switch
│   ├── auth/*                          # forms use ui/Button, ui/Input, ui/Label, ui/Alert, ui/Card
│   └── placeholder-page.tsx            # restyled
└── lib/
    ├── utils.ts                        # NEW cn()
    ├── design-tokens.ts                # NEW token list + contrast pairs (style guide + test)
    └── hero-slides.ts                  # NEW
messages/en.json, messages/ar.json      # home.hero.*, styleGuide.*, footer.tagline
tests/
├── unit/theme-contrast.test.ts         # NEW
└── e2e/home-hero.spec.ts, style-guide.spec.ts   # NEW
CLAUDE.md                               # theme token names, shadcn notes
```

**Structure Decision**: Single Next.js project as before; shadcn components live in
`src/components/ui/`, feature components beside the existing `layout/` and `auth/` folders.

## Complexity Tracking

No constitution violations to justify.
