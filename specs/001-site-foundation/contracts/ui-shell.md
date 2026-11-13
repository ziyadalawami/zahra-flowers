# Contract: Shared UI Shell (Header, Footer, Menu)

**Feature**: [../spec.md](../spec.md) | **Date**: 2026-11-13

Observable structure and accessibility of the shared layout. Tests select elements by role and
accessible name, never by CSS class. Names below are shown as `en` / `ar` message keys.

## Landmarks (every page)

| Element | Role / name | Notes |
|---------|-------------|-------|
| Skip link | link `common.skipToContent` | First focusable element; targets `#main-content`. |
| Header | `banner` | |
| Main navigation | `navigation` named `nav.mainNavigation` | |
| Main content | `main#main-content` | Contains one `h1` with the page title. |
| Footer | `contentinfo` | Contains `navigation` named `footer.footerNavigation`. |

## Header contents (FR-002)

In visual order for LTR; the whole order is mirrored in RTL.

| Control | Role / accessible name | Target |
|---------|------------------------|--------|
| Logo | link named `common.storeName` | `/{locale}` |
| Nav links ×4 | links `nav.home`, `nav.shop`, `nav.about`, `nav.contact` | `/{locale}`, `/{locale}/shop`, … |
| Language switch | link with visible text "العربية" / "English", accessible name `languageSwitch.switchTo` | Equivalent page in the other locale |
| Login | link `nav.login` | `/{locale}/login` |
| Cart | link `nav.cart` (icon only; name from `aria-label`) | `/{locale}/cart` |
| Menu button (< 1024px only) | button `nav.openMenu` / `nav.closeMenu`, `aria-expanded`, `aria-controls` | Toggles the mobile navigation panel |

- **Active page**: the current nav link has `aria-current="page"` and a visible style (FR-003).
- **≥ 1024px**: nav links are shown inline; the menu button is hidden (FR-018).
- **< 1024px**: logo, cart, and menu button are visible. Nav links, language switch, and login are
  inside the panel the menu button opens (US4 #1–2).

## Mobile menu behaviour

| Trigger | Result |
|---------|--------|
| Activate menu button | Panel opens, `aria-expanded="true"`, focus moves to the first link |
| Activate a link inside the panel | Navigates and the panel closes |
| `Escape` | Panel closes, focus returns to the menu button |
| Viewport becomes ≥ 1024px while open | Panel closes; no overlay is left on screen |
| Route change | Panel closes |

## Footer contents (FR-004)

- Store name (`common.storeName`)
- Links to Home, Shop, About, Contact (same `NAV_ITEMS`)
- `footer.copyright` with `{year}` = the current year

## Direction rules (FR-014)

- In `ar`, the header order, text alignment, spacing, and the open side of the panel are mirrored.
- Directional icons are mirrored. The cart, user, and menu icons are not directional and are not
  mirrored.
- Mixed-direction text (a Latin store name or digits inside Arabic) is wrapped with `<bdi>` where
  user-visible values are interpolated.
