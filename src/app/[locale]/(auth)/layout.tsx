import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { PageEyebrow } from "@/components/page-intro";
import { Card } from "@/components/ui/card";

/**
 * Shared shell for every auth page (003 FR-009): a centred card on a soft blush and leaf
 * background. Inside, the page opens like the rest of the site (redesign 2026-11-25): the small
 * tracked "Your account" eyebrow after a short rule, then the page's heading in the display face
 * (`AUTH_HEADING_CLASSES`). Adds no providers and changes no behaviour.
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations("auth");
  return (
    <div className="relative isolate overflow-hidden">
      <div aria-hidden="true" className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
        <div className="absolute -top-32 -start-24 size-96 rounded-full bg-secondary blur-3xl" />
        <div className="absolute -bottom-24 -end-16 size-80 rounded-full bg-accent blur-3xl" />
      </div>
      <div className="mx-auto w-full max-w-lg px-4 py-14 sm:py-20">
        <Card className="hero-enter gap-0 px-6 sm:px-10 sm:py-10">
          <PageEyebrow className="mb-4">{t("eyebrow")}</PageEyebrow>
          <div>{children}</div>
        </Card>
      </div>
    </div>
  );
}
