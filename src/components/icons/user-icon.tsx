import { UserRoundIcon } from "lucide-react";

type IconProps = { className?: string };

/** The account. A thin Lucide line icon, to suit the delicate theme (design review 2026-11-15). */
export function UserIcon({ className }: IconProps) {
  return <UserRoundIcon aria-hidden="true" focusable="false" strokeWidth={1.25} className={className} />;
}
