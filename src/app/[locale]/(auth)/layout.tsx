import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

/**
 * Shared shell for every auth page (003 FR-009): a centred card on a soft blush and leaf
 * background. Adds no providers and changes no behaviour.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
        <div className="absolute -top-32 -start-24 size-96 rounded-full bg-secondary blur-3xl" />
        <div className="absolute -bottom-24 -end-16 size-80 rounded-full bg-accent blur-3xl" />
      </div>
      <div className="mx-auto w-full max-w-lg px-4 py-10 sm:py-16">
        <Card className="px-6 sm:px-10 sm:py-10">{children}</Card>
      </div>
    </div>
  );
}
