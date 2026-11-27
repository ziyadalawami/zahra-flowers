# Feature Specification: Garden Design System and Home Hero

**Feature Branch**: `003-design-system`

**Created**: 2026-11-15

**Status**: Draft

**Input**: User description: "Design system for the flower store, applied to the existing pages,
following the constitution (Principle VII). References: screenshots in design/references/ and
notes in design/references/notes.md; take inspiration, don't copy any site exactly. Mood: soft,
elegant, fresh, delicate; the site should feel like entering a garden. Build now: theme (color
palette, fonts that support English and Arabic, spacing, border radius); shadcn/ui components
styled to match the theme; a /style-guide page showing all colors, fonts, buttons, inputs, and
cards in one place; apply the style to the layout, header, footer, and auth pages; a home page
hero image slider with arrows, dot indicators, and swipe/drag support, using placeholder flower
images. Rules: large, professional, real-life flower photos are the main visual element; no
people, hands, or faces in any image; equally good in English and Arabic (RTL), on mobile and
desktop. Later (own features): product hover image switch, galleries, reviews, 360° view,
unboxing videos, journey section."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Arrive on the home page and feel like entering a garden (Priority: P1)

A visitor opens the store's home page. The first thing they see is a large, full-width photo of
real flowers with the store's welcome line and a button to start shopping. The photos change
slowly on their own; the visitor can also move between them with previous/next arrows, by
choosing a dot, or by swiping (on a phone) or dragging (with a mouse). The experience feels calm
and lush, like walking into a flower garden.

*Amended by the brand round 2026-11-27: the home hero is one large photo, no longer a slider. The store's name in the other script (the twin word) runs huge and faint across the top of the photo; the heading, line and shop button sit at the foot on the reading-start side. There are no arrows, dots, swipe, drag, autoplay or slide announcements, so the slider requirements below (FR-012 to FR-015, SC-003, scenarios 2 to 8 and the slider edge cases) no longer apply.*

**Why this priority**: The home hero is the store's first impression and the most visible
expression of the garden mood; it is the part of this feature a customer notices first.

**Independent Test**: Open the home page in English and in Arabic, on a phone-sized and a
desktop-sized screen. Confirm a large flower photo fills the hero, the welcome text and shop
button are readable, and every way of changing slides (arrows, dots, swipe, drag, keyboard)
works and goes the expected direction in each language.

**Acceptance Scenarios**:

1. **Given** a visitor opens the home page, **When** it loads, **Then** a hero at least as tall
   as most of the first screen shows a real-life flower photo, a translated heading and short
   line, a translated button that goes to the shop, and one dot per slide with the current one
   marked.
2. **Given** the hero is showing, **When** the visitor selects the "next" arrow, **Then** the
   following slide appears; after the last slide it wraps to the first. "Previous" works the same
   way in reverse.
3. **Given** the hero is showing, **When** the visitor selects a dot, **Then** that slide appears
   and that dot is marked as current.
4. **Given** a touch screen, **When** the visitor swipes, **Then** the slide moves with the finger
   and settles on the neighbouring slide; with a mouse, click-and-drag does the same.
5. **Given** the page is in Arabic (RTL), **When** the visitor uses the arrows or swipes,
   **Then** directions are mirrored: the arrow on the reading-start side goes back, the arrow
   on the reading-end side goes forward, and swiping toward the reading start moves forward.
6. **Given** the slides advance on their own, **When** the visitor hovers over, focuses inside,
   or interacts with the hero, **Then** automatic advancing stops so they can look at the
   current photo; a visible control lets them pause and resume it.
7. **Given** the visitor's device asks for reduced motion, **When** the hero shows, **Then**
   slides do not advance on their own and changes happen without sliding animation.
8. **Given** a keyboard user, **When** they tab to the hero, **Then** they can reach the arrows,
   the dots, the pause control, and the shop button in a sensible order, each with a translated
   label, and screen readers announce which slide (for example "2 of 4") is showing.

---

### User Story 2 - Use a consistent, garden-styled site in both languages (Priority: P1)

A visitor moves around the site: home, shop, about, contact, cart, and the account pages (sign up,
log in, forgot and reset password, email verification). Every page shares the same soft, elegant
look: the same colors, typefaces, spacing, rounded corners, and button and field styles. The
header and footer look like part of the same brand. Arabic pages look as polished as English
ones, with a typeface designed for Arabic and correct right-to-left layout.

**Why this priority**: A consistent look is what makes the store feel trustworthy and
professional; it applies to every page the store already has.

**Independent Test**: Visit every existing page in both languages at phone and desktop widths.
Confirm they use the shared colors, typefaces, buttons, and fields; nothing overflows or is
cut off; and Arabic text uses the Arabic typeface and reads right-to-left.

**Acceptance Scenarios**:

1. **Given** any existing page, **When** it is shown, **Then** the header, footer, headings, body
   text, links, buttons, and form fields all use the shared design system styles.
2. **Given** the auth pages (sign up, log in, forgot password, reset password, verify email),
   **When** they are shown, **Then** each form sits in a styled card on a soft background, with
   styled fields, labels, error messages, and buttons, and all existing behaviour (validation
   messages, loading states, cooldowns, password show/hide) is unchanged.
3. **Given** an Arabic page, **When** it is shown, **Then** headings and body text use typefaces
   that support Arabic well, at sizes and line heights that keep Arabic text easy to read.
4. **Given** a phone-sized screen, **When** any page is shown, **Then** nothing scrolls
   sideways, tap targets are comfortably large, and the mobile menu uses the same styles.
5. **Given** any interactive element, **When** it receives keyboard focus, **Then** a clearly
   visible focus ring in the theme colors appears.

---

### User Story 3 - Review the whole design system on one page (Priority: P2)

The store owner, a designer, or a developer opens the style guide page. In one place they see
every theme color (with its name and value), the typefaces and text sizes in both English and
Arabic, the spacing and corner-radius scales, every button style and size and state, every form
field and its states (normal, focused, error, disabled), and the card styles. They can switch the
page to Arabic to check everything right-to-left.

**Why this priority**: The style guide is the reference that keeps future features consistent,
but customers never need it, so it ranks below the pages they use.

**Independent Test**: Open the style guide in English and in Arabic; confirm every color, font,
button, input, and card in the design system appears there, with translated labels.

**Acceptance Scenarios**:

1. **Given** someone opens the style guide, **When** it loads, **Then** it shows sections for
   colors, typography, spacing and radius, buttons, form fields, and cards.
2. **Given** the style guide, **When** it is opened in Arabic, **Then** all its labels and sample
   text are in Arabic and the layout is right-to-left.
3. **Given** the style guide, **When** search engines visit it, **Then** it asks not to be
   indexed, and it does not appear in the site's navigation.

---

### Edge Cases

- A hero photo fails to load: the slide still shows a soft theme-colored background, and the
  heading and button stay readable.
- A very slow connection: the first hero photo is prioritised, later photos load without blocking
  the page, and the layout does not jump while photos load.
- Long translated headings or very narrow screens: hero text wraps and stays inside the photo
  area without covering the controls.
- Only one slide configured: arrows, dots, and auto-advance are hidden.
- A drag that is mostly vertical on a phone: the page scrolls normally instead of changing slides.
- A short drag or swipe (below a small threshold): the slide snaps back instead of changing.
- JavaScript not yet loaded: the first slide, its text, and the shop button are already visible
  and usable.
- The visitor switches language while on the home page: the hero restarts on the first slide in
  the new language and direction.

## Requirements *(mandatory)*

### Functional Requirements

**Theme**

- **FR-001**: The store MUST define one shared theme: a named color palette (backgrounds,
  surfaces, text, muted text, borders, a primary brand color, a secondary/accent color, focus,
  and success/error/warning states), typefaces, a type scale, a spacing scale, and a corner-radius
  scale, all inspired by a garden (soft blush and petal tones, fresh leaf greens, warm cream
  backgrounds).
- **FR-002**: Text and interactive colors MUST meet WCAG 2.2 AA contrast: at least 4.5:1 for
  body text and 3:1 for large text, icons, borders of form fields, and focus indicators.
- **FR-003**: The theme MUST use a pair of typefaces for English (an elegant display face for
  headings and a clean face for body text) and typefaces designed for Arabic for the same two
  roles; Arabic pages MUST use the Arabic faces automatically.
- **FR-004**: All existing pages MUST use the theme; no page may keep the previous unrelated
  colors or ad-hoc styles.

**Components**

- **FR-005**: The store MUST provide shared, themed components for at least: button (primary,
  secondary, outline, ghost, link; small, default, large, icon sizes; disabled and loading
  states), text input, password input, label, field error message, alert (error, success, info),
  and card; the existing account menu and mobile menu drawer MUST be restyled with the theme
  while keeping their current behaviour.
- **FR-006**: Every shared component MUST work correctly in both left-to-right and right-to-left
  layouts, be keyboard-accessible, and show a visible focus indicator.

**Layout, header, footer, auth pages**

- **FR-007**: The header MUST show the store name in the display typeface, the main navigation,
  the language switch (a two-way "EN | عربي" switch whose thumb sits on the current language
  and slides across when clicked; revised 2026-11-15), the account link or menu, and the cart, styled with the theme, staying
  at the top while scrolling; on the home page it MAY sit over the hero photo as long as its
  text stays readable.
- **FR-008**: The footer MUST use the theme and include a delicate decorative flower
  illustration made of simple shapes, colorful, with no people or faces (Principle VII).
- **FR-009**: Auth pages MUST present their forms and status panels inside themed cards on a
  soft background, with no change to their fields, messages, validation, or behaviour.
- **FR-010**: The placeholder pages (shop, about, contact, cart) and the 404 and error pages MUST
  use the theme's typography, spacing, and colors.

**Home hero slider**

*Amended by the brand round 2026-11-27: the home hero is one large photo, no longer a slider. The store's name in the other script (the twin word) runs huge and faint across the top of the photo; the heading, line and shop button sit at the foot on the reading-start side. There are no arrows, dots, swipe, drag, autoplay or slide announcements, so the slider requirements (FR-012 to FR-015, SC-003, scenarios 2 to 8 and the slider edge cases) no longer apply.*

- **FR-011**: The home page MUST open with a hero slider of at least 3 large, real-life flower
  photos (placeholders for now: rich, darker garden and bouquet photography that fills the frame),
  each with its own translated eyebrow, heading, short line, and button linking to an existing
  page. The text is centered on its photo and travels with it (no entrance animation); the
  first slide's heading is the page's main heading. Arrows are bare chevrons without a circle
  and are not shown on phones, which swipe or use the dots. Slide changes are brisk.
  *(Revised 2026-11-15 after design review.)* *Amended 2026-11-27: one photo, its words at the foot on
  the reading-start side, the twin word across the top; see the note above.*
- **FR-012**: The slider MUST support previous/next arrows, one dot per slide, touch swipe, mouse
  drag, and keyboard (arrow keys when the slider has focus), and wrap around at both ends.
- **FR-013**: In RTL, arrow placement, arrow icons, keyboard arrow keys, and swipe direction MUST
  be mirrored so "forward" always follows the reading direction.
- **FR-014**: Slides MAY advance automatically (no faster than one change every 6 seconds), but
  MUST stop on hover, focus, or interaction, MUST offer a visible pause/play control, and MUST
  NOT advance automatically when the visitor prefers reduced motion.
  *Amended by design polish 2026-11-18/19: no pause/play button and no visible timer; slides keep
  advancing under the pointer, pause while keyboard focus is inside, and stop for good once the
  visitor uses a control.*
- **FR-015**: Screen readers MUST be told the slider's name, the current slide position (for
  example "Slide 2 of 4"), and each control's purpose, all translated.
- **FR-016**: The first slide MUST be visible and usable before any interactivity loads, and
  photos MUST NOT cause the layout to shift while loading. *(Since 2026-11-27 the one-photo hero
  needs no JavaScript at all.)*
- **FR-017**: Every photo MUST have a translated text alternative describing the flowers.

**Images and content**

- **FR-018**: Every image and illustration added by this feature MUST show only flowers, plants,
  or still life, with no people, hands, or faces, and no religious-occasion themes (Principle
  VII).
- **FR-019**: Placeholder photos MUST be freely licensed for commercial use, stored with the
  site (not loaded from a third-party site at runtime), and recorded with their source and
  license so they can be replaced later.
- **FR-020**: Photos MUST be served at sizes suited to the visitor's screen so phones do not
  download desktop-sized files.

**Style guide**

- **FR-021**: The store MUST have a style guide page in both languages showing every theme
  color (name and value), the typefaces and type scale in English and Arabic, the spacing and
  radius scales, all button variants, sizes, and states, all form field states, alerts, and
  cards.
- **FR-022**: The style guide MUST NOT appear in the site navigation and MUST ask search engines
  not to index it.

**Scope**

- **FR-023**: This feature MUST NOT build product hover image switching, galleries, reviews,
  360° views, unboxing videos, the journey section, or any placeholder UI for them (Principle V).
- **FR-024**: All user-facing text added by this feature, including alt text and control labels,
  MUST exist in both English and Arabic.

### Key Entities

- **Theme tokens**: the named colors, typefaces, type sizes, spacing steps, and radius steps that
  every page and component uses.
- **Hero slide**: a photo (with its text alternative), a heading, and a short line, shown in a
  fixed order. Slides are defined in the site's code for now, not managed by the store owner.
- **Placeholder photo record**: where each placeholder photo came from and under what license.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of existing pages (home, shop, about, contact, cart, the five auth pages,
  404) render with the shared theme in both languages at phone (360 px wide) and desktop
  (1280 px wide) sizes with no sideways scrolling.
- **SC-002**: All text and control color pairs listed in the style guide meet the contrast
  levels in FR-002.
- **SC-003**: Visitors can change hero slides with each of the five methods (arrows, dots,
  swipe, drag, keyboard) in both languages, and the direction is correct in 100% of checks.
  *(Retired 2026-11-27: the hero is one photo.)*
- **SC-004**: The home page's main content (hero photo and heading) appears within 2.5 seconds
  on a typical mobile connection, and the page layout does not visibly jump while photos load.
- **SC-005**: Every color, typeface, button, input, and card used on the site appears on the
  style guide page.
- **SC-006**: All existing account behaviours (sign up, log in, log out, password reset, email
  verification, throttling) work exactly as before, as shown by the existing automated checks
  passing unchanged except for appearance-only updates.
- **SC-007**: A review of every image and illustration added finds zero people, hands, or faces.

## Assumptions

- The site has a light theme only; a dark theme is out of scope.
- "Placeholder flower images" means a small set (3 to 5) of freely licensed real photos bundled
  with the site, to be replaced by the store's own photography later.
- Hero text is a general welcome (for example "Step into our garden") and does not mention any
  occasion or promotion.
- The style guide is reachable by direct link in every environment (it shows no private data);
  it is simply hidden from navigation and search engines.
- Auto-advance is on by default at a slow pace (about 7 seconds per slide), within FR-014's
  limits.
- The design references inform the mood only; no layout, text, or brand element is copied from
  any referenced site.
- Shared components come from the component library the constitution names (shadcn/ui), restyled
  to the theme.
