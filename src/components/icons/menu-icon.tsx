import { MenuIcon as LucideMenuIcon } from "lucide-react";

type IconProps = { className?: string };

/** The mobile menu. A thin Lucide line icon, to suit the delicate theme (design review 2026-11-15). */
export function MenuIcon({ className }: IconProps) {
  return <LucideMenuIcon aria-hidden="true" focusable="false" strokeWidth={1.25} className={className} />;
}
