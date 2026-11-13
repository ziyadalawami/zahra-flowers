export const NAV_ITEMS = [
  { href: "/", labelKey: "home" },
  { href: "/shop", labelKey: "shop" },
  { href: "/about", labelKey: "about" },
  { href: "/contact", labelKey: "contact" },
] as const;

export type NavItem = (typeof NAV_ITEMS)[number];
export type NavHref = NavItem["href"];
