import { ShoppingBagIcon } from "lucide-react";

type IconProps = { className?: string };

/** The cart, drawn as a shopping bag. A thin Lucide line icon, to suit the delicate theme (design review 2026-11-15). */
export function CartIcon({ className }: IconProps) {
  return <ShoppingBagIcon aria-hidden="true" focusable="false" strokeWidth={1.25} className={className} />;
}
