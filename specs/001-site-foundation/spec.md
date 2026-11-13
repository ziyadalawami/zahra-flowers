# Feature Specification: Site Foundation (Shared Layout, Language Switching, RTL)

**Feature Branch**: `001-site-foundation`

**Created**: 2026-11-13

**Status**: Draft

**Input**: User description: "Site foundation: shared layout, language switching, and RTL support.
Shared header (logo, navigation, cart icon, login link, language switch) and footer on every page;
switch between English and Arabic, the choice is remembered, English is the default; full
right-to-left layout in Arabic; placeholder pages for Home, Shop, About, and Contact, plus a 404
page; works on mobile, tablet, and desktop. Out of scope: real products, login, cart, and
checkout — the cart icon and login link only need to appear."

## Clarifications

### Session 2026-11-13

- Q: What should happen when a visitor clicks the cart icon or the login link? → A: Each opens its
  own translated "coming soon" page (Cart, Login) with the shared header and footer.
- Q: Should English page addresses also include a language code, or only Arabic ones? → A: Both
  languages are prefixed (e.g. `/en/shop`, `/ar/shop`); the main address `/` sends visitors to
  their remembered language, or English if none.
- Q: What should happen for an address with no language code (`/shop`) or an unsupported one
  (`/fr/shop`)? → A: No code → sent to that page in the remembered language (English if none);
  unsupported code → not-found page in the remembered language.
- Q: How should the language switch look in the header? → A: A single link showing the other
  language's own name ("العربية" on English pages, "English" on Arabic pages); one click switches.
- Q: On a tablet, should the header show the full navigation or collapse it behind the menu
  button? → A: Collapsed on phones and portrait tablets (under ~1024px wide); inline on landscape
  tablets and desktops (1024px and wider).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Navigate the site through a consistent layout (Priority: P1)

A visitor arrives at the flower store and sees the same header and footer on every page. The
header shows the store logo, navigation links (Home, Shop, About, Contact), a cart icon, a login
link, and a language switch. The visitor uses the navigation to move between the Home, Shop,
About, and Contact pages, each of which shows a simple placeholder message in the page body.

**Why this priority**: The shared layout and page structure are the skeleton every later feature
(catalog, ordering, accounts) is built into. Without it nothing else can be shown.

**Independent Test**: Open the site in English, visit each of the four pages via the header
navigation, and confirm the header and footer are identical on all of them and each page shows
its own title and placeholder content.

**Acceptance Scenarios**:

1. **Given** a visitor on any page, **When** the page loads, **Then** the header (logo,
   navigation to Home/Shop/About/Contact, cart icon, login link, language switch) and the footer
   are displayed.
2. **Given** a visitor on the About page, **When** they select "Shop" in the navigation, **Then**
   the Shop placeholder page is shown and "Shop" is visually marked as the current page.
3. **Given** a visitor on any page, **When** they select the logo, **Then** they are taken to the
   Home page.
4. **Given** a visitor, **When** they look at the cart icon and the login link, **Then** both are
   visible in the header (the cart shows no item-count badge).

---

### User Story 2 - Read the site in Arabic with a right-to-left layout (Priority: P1)

An Arabic-speaking visitor uses the language switch in the header to choose Arabic. All interface
text (navigation, header, footer, page titles, placeholder content, 404 page) changes to Arabic and
the whole layout mirrors to right-to-left: the logo, navigation, and icons swap sides, text aligns
to the right, and directional icons (such as arrows) point the correct way.

**Why this priority**: Arabic is a first-class market for the store; bilingual support is a
non-negotiable principle and must be in the foundation rather than retrofitted.

**Independent Test**: From any page, switch to Arabic and confirm every visible piece of interface
text is in Arabic and the layout is mirrored; switch back and confirm English and left-to-right
are restored.

**Acceptance Scenarios**:

1. **Given** a visitor viewing the Contact page in English, **When** they choose Arabic in the
   language switch, **Then** the Contact page is shown again (same page, not the Home page) with
   all interface text in Arabic and a right-to-left layout.
2. **Given** a visitor viewing any page in Arabic, **When** they choose English, **Then** the
   same page is shown in English with a left-to-right layout.
3. **Given** a visitor viewing the site in Arabic, **When** they inspect the header, footer, and
   page body, **Then** no English interface text remains (brand name/logo excepted if it is
   intentionally a single mark).
4. **Given** a visitor viewing the site in Arabic, **When** the page loads, **Then** it renders
   in right-to-left from the first paint, without a visible flash of left-to-right layout.

---

### User Story 3 - Language choice is remembered (Priority: P2)

A visitor who chose Arabic closes the browser and returns to the store later. The site opens in
Arabic without them having to choose again. A first-time visitor who has never chosen a language
sees the site in English.

**Why this priority**: Remembering the choice removes friction for returning Arabic-speaking
visitors, but the site is still usable without it.

**Independent Test**: As a first-time visitor confirm English is shown; choose Arabic, close and
reopen the browser, return to the site's main address, and confirm it opens in Arabic.

**Acceptance Scenarios**:

1. **Given** a first-time visitor with no saved choice, **When** they open the site's main
   address, **Then** the site is displayed in English.
2. **Given** a visitor who previously chose Arabic on this device and browser, **When** they
   return to the site's main address, **Then** the site is displayed in Arabic.
3. **Given** a visitor who previously chose Arabic, **When** they switch to English and later
   return, **Then** the site is displayed in English.
4. **Given** a visitor opens a link to a specific page in a specific language (e.g. shared by a
   friend), **When** the page loads, **Then** it is shown in the language of that link.

---

### User Story 4 - Use the site comfortably on any device (Priority: P2)

A visitor browses on a phone, a tablet, or a desktop computer. On narrow screens the navigation
collapses into a menu button that opens and closes the navigation (phones and portrait tablets);
on landscape tablets and desktops the navigation is shown inline. Content is readable without zooming or horizontal scrolling on every device, in
both languages.

**Why this priority**: Most flower orders are placed on phones, so the foundation must work on
small screens from day one.

**Independent Test**: View every page at phone, tablet, and desktop widths in both English and
Arabic and confirm the layout adapts, nothing overflows horizontally, and all header controls
remain reachable.

**Acceptance Scenarios**:

1. **Given** a visitor on a phone or portrait-tablet screen (under ~1024px wide), **When** a page loads, **Then** the navigation is
   collapsed behind a menu button, and the logo, cart icon, and menu button are visible.
2. **Given** the collapsed menu, **When** the visitor opens it, **Then** the navigation links,
   login link, and language switch are reachable; **When** they select a link or close the menu,
   **Then** it closes.
3. **Given** a visitor on a landscape-tablet or desktop screen (1024px and wider), **When** a page loads, **Then** the navigation
   links are displayed inline in the header.
4. **Given** any screen width from 320px upward, in either language, **When** any page loads,
   **Then** no content requires horizontal scrolling.

---

### User Story 5 - Recover from a page that does not exist (Priority: P3)

A visitor follows a broken or mistyped link. Instead of a blank or technical error page, they see
a friendly "page not found" page in their current language, with the usual header and footer and
a clear way back to the Home page or the Shop.

**Why this priority**: Important for polish and trust, but it only affects visitors who hit bad
links.

**Independent Test**: Visit a non-existent address in each language and confirm the friendly
not-found page appears in that language with header, footer, and a link back home.

**Acceptance Scenarios**:

1. **Given** a visitor, **When** they open an address that does not match any page, **Then** a
   not-found page is shown with the shared header and footer, a short explanation, and a link to
   the Home page.
2. **Given** a visitor browsing in Arabic, **When** they open a non-existent address, **Then** the
   not-found page is shown in Arabic with a right-to-left layout.
3. **Given** a missing page, **When** it is requested, **Then** the response signals "not found"
   to browsers and search engines (not a success response).

---

### Edge Cases

- A visitor's browser is set to Arabic but they have never chosen a language: the site still
  opens in English (English is the default); they can switch with one action.
- A visitor's saved language preference is missing, cleared, or holds an unsupported value: the
  site falls back to English without error.
- A visitor opens an address with no language code (e.g. `/shop`): they are sent to that page in
  their remembered language (English if none).
- A visitor opens an address with an unsupported language code (e.g. `/fr/shop`): they see the
  not-found page in their remembered language (English if none).
- Mixed-direction content (e.g. numbers, Latin brand name, phone numbers inside Arabic text) is
  displayed in the correct order and not visually scrambled.
- Long translated text (Arabic and English differ in length) does not break the header on narrow
  screens.
- The mobile menu is open when the visitor rotates the device or widens the window to desktop
  size: the layout switches cleanly with no stuck overlay.
- A visitor selects the cart icon or login link: they are not shown an error; they reach a simple
  "coming soon" placeholder in their current language.
- Keyboard-only users can reach and operate every header control, including the menu button and
  language switch, in both languages.

## Requirements *(mandatory)*

### Functional Requirements

**Shared layout**

- **FR-001**: Every page, including the not-found page, MUST display the same shared header and
  footer.
- **FR-002**: The header MUST contain: the store logo (linking to Home), navigation links to Home,
  Shop, About, and Contact, a cart icon, a login link, and a language switch.
- **FR-003**: The navigation MUST visually indicate which page the visitor is currently on.
- **FR-004**: The footer MUST contain at least: the store name, links to the four main pages, and
  a copyright notice with the current year.
- **FR-005**: The cart icon MUST lead to a Cart "coming soon" page and the login link MUST lead
  to a Login "coming soon" page; each is a separate translated page with the shared header and
  footer. No cart, login, or account functionality is provided.

**Pages**

- **FR-006**: The site MUST provide Home, Shop, About, and Contact pages, each with a distinct
  translated page title and translated placeholder content.
- **FR-007**: Each page MUST have a translated browser tab title that identifies the page and the
  store.
- **FR-008**: Any address that does not match a page MUST show a translated not-found page with a
  link back to Home and MUST be reported as "not found" to browsers and search engines.

**Language & direction**

- **FR-009**: The site MUST support exactly two languages: English and Arabic.
- **FR-010**: Visitors MUST be able to switch language from the header on any page, and switching
  MUST keep them on the equivalent page. The language switch MUST be a single control labelled with
  the other language's own name ("العربية" on English pages, "English" on Arabic pages), and one
  click or tap MUST switch the language.
- **FR-011**: A visitor with no saved choice MUST see English, regardless of browser language
  settings.
- **FR-012**: The visitor's language choice MUST be remembered on that device and browser and
  applied on return visits to the site's main address.
- **FR-013**: Every page address MUST begin with its language code (`/en/...` for English,
  `/ar/...` for Arabic, e.g. `/en/shop`, `/ar/shop`), so that a shared link opens in the language
  it was shared in. The main address `/` MUST send the visitor to the Home page in their remembered
  language, or in English if no choice is saved. An address without a language code (e.g.
  `/shop`) MUST send the visitor to the same page in their remembered language (English if
  none); an address with an unsupported language code (e.g. `/fr/shop`) MUST show the not-found
  page (FR-008) in the remembered language.
- **FR-014**: When Arabic is active, the entire layout MUST be right-to-left (text alignment,
  element order, spacing, and directional icons mirrored); when English is active, it MUST be
  left-to-right.
- **FR-015**: All interface text MUST be shown in the active language; no interface text may be
  hardcoded in a single language. Every text item MUST exist in both languages.
- **FR-016**: The page MUST declare its language and text direction so that assistive technology
  and search engines identify it correctly.

**Responsiveness & accessibility**

- **FR-017**: All pages MUST be usable at widths from 320px (small phones) through tablet to large
  desktop screens, with no horizontal scrolling.
- **FR-018**: On screens narrower than about 1024px (phones and portrait tablets), navigation MUST
  collapse into a menu button that opens and closes the navigation; at 1024px and wider (landscape
  tablets and desktops) it MUST be shown inline.
- **FR-019**: All header controls MUST be operable by keyboard and MUST have accessible names in
  the active language (e.g. the cart icon is announced as "Cart" / "السلة").

### Key Entities

- **Language**: A supported display language (English, Arabic), each with a text direction
  (left-to-right, right-to-left). English is the default.
- **Language Preference**: The visitor's remembered language choice, stored on their device and
  browser; absent for first-time visitors.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of pages (Home, Shop, About, Contact, not-found, and the coming-soon
  placeholders) show the shared header and footer in both languages.
- **SC-002**: A visitor can switch language from any page in a single action, and the switched
  page appears in under 1 second on a typical connection.
- **SC-003**: 0 untranslated interface strings appear when browsing all pages in Arabic, and 0 in
  English.
- **SC-004**: In Arabic, a reviewer finds 0 layout elements that are not mirrored to right-to-left
  across all pages.
- **SC-005**: Returning visitors who previously chose Arabic see Arabic on 100% of return visits to
  the main address from the same browser (unless they cleared site data).
- **SC-006**: All pages display without horizontal scrolling at 320px, 768px, and 1280px widths in
  both languages.
- **SC-007**: A first-time visitor can find and reach any of the four main pages within 2 clicks
  or taps from any page, on any device size.
- **SC-008**: All header controls can be reached and activated using only the keyboard in both
  languages.

## Assumptions

- Placeholder page content is short descriptive text (e.g. "Our collection is coming soon"); real
  copy and imagery will be provided by later features.
- The language preference is remembered per device and browser (not per account, since accounts
  are out of scope).
- Browser language is intentionally not used to choose the initial language; English is always
  the default for first-time visitors, as requested.
- The logo can be a text-based wordmark until brand assets are provided; the store name may be
  shown in each language.
- Footer contact details (address, phone, social links) are out of scope until the Contact feature
  defines them; the footer shows only the items in FR-004.
- No light/dark theme toggle is required for this feature.
