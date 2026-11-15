import { XIcon } from "lucide-react";

type IconProps = { className?: string };

/** Close. A thin Lucide line icon, to suit the delicate theme (design review 2026-11-15). */
export function CloseIcon({ className }: IconProps) {
  return <XIcon aria-hidden="true" focusable="false" strokeWidth={1.25} className={className} />;
}
