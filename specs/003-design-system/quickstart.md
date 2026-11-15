# Quickstart: Validate the Garden Design System

## Prerequisites

```bash
docker compose up -d db
npm ci
npm run db:migrate
```

## Automated checks

```bash
npm run typecheck
npm run lint                    # includes no-literal-text rules on the new components
npm run test                    # adds theme-contrast.test.ts; RTL-class and parity tests cover new files
npm run test:e2e                # adds home-hero.spec.ts and style-guide.spec.ts; existing auth suites must pass unchanged
```

## Manual walkthrough

1. `npm run dev`, open `http://localhost:3000/en`.
   - Hero fills most of the first screen with a flower photo, heading, line, and "Shop" button.
   - Next/previous arrows, dots, mouse drag, and ←/→ keys change slides; it wraps at both ends.
   - Hover the hero: autoplay stops. Pause button stops and resumes it.
2. Open `/ar`. Arrows are mirrored (next arrow on the left), → goes back, ← goes forward,
   dragging to the right moves forward in reading order. Text uses Amiri/Noto Sans Arabic.
3. DevTools → Rendering → `prefers-reduced-motion: reduce`, reload: no autoplay, no slide animation.
4. DevTools device mode at 360 px: no sideways scroll on home, shop, about, contact, cart,
   `/login`, `/signup`, `/forgot-password`; swipe works on the hero.
5. Open `/en/style-guide` and `/ar/style-guide`: colors with names and hex, type scale in both
   scripts, radius and spacing, buttons in every variant/size/state, fields (normal, focus, error,
   disabled), alerts, cards, footer illustration. View source: `<meta name="robots" content="noindex, nofollow">`.
6. Sign up, log in, and reset a password as in `specs/002-user-auth/quickstart.md`: forms are in
   cards on a blush background; every message and behaviour is as before.
7. Disable JavaScript and load `/en`: slide 1, its text, and the Shop link are visible.
