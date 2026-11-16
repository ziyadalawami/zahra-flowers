export const NAV_ITEMS = [
  { href: "/", labelKey: "home" },
  // Product pages live at /products/{slug} but belong to the shop (004 contracts/routes.md).
  { href: "/shop", labelKey: "shop", alsoActiveUnder: ["/products"] },
  // Occasion pages live under /occasions (specs/005-shop-discovery FR-007).
  { href: "/occasions", labelKey: "occasions" },
  { href: "/about", labelKey: "about" },
  { href: "/contact", labelKey: "contact" },
] as const;

export type NavItem = (typeof NAV_ITEMS)[number];
export type NavHref = NavItem["href"];

function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Whether the navigation item for `href` is the current section for a locale-less pathname. */
export function isNavItemActive(href: NavHref, pathname: string): boolean {
  if (href === "/") {
    return pathname === "/";
  }
  if (isUnder(pathname, href)) {
    return true;
  }
  const item = NAV_ITEMS.find((candidate) => candidate.href === href);
  const extra: readonly string[] = item && "alsoActiveUnder" in item ? item.alsoActiveUnder : [];
  return extra.some((prefix) => isUnder(pathname, prefix));
}
