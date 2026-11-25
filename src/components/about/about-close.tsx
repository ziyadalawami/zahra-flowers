import { ArrowRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { BloomMark } from "@/components/brand/botanical-marks";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * The About page's close (redesign 2026-11-25): one line and the two ways into the shop, by
 * bouquet or by occasion.
 */
export async function AboutClose() {
  const t = await getTranslations("about.close");
  return (
    <section
      data-slot="about-close"
      aria-labelledby="about-close-title"
      className="mx-auto flex w-full max-w-6xl flex-col items-center px-4 py-24 text-center sm:px-6 sm:py-32"
    >
      <BloomMark className="size-9 text-primary" />
      <h2
        id="about-close-title"
        className="mt-6 max-w-2xl text-[2.75rem] leading-[1.02] text-foreground sm:text-6xl [&:lang(ar)]:text-4xl [&:lang(ar)]:leading-[1.4] sm:[&:lang(ar)]:text-5xl [&_em]:text-primary"
      >
        {t.rich("title", { em: (chunks) => <em>{chunks}</em> })}
      </h2>
      <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">{t("body")}</p>
      <div className="mt-10 flex w-full flex-col items-center gap-3 sm:w-auto sm:flex-row">
        <Button asChild size="lg" className="w-full sm:w-auto">
          <Link href="/shop" className="group/shop relative">
            {t("shop")}
            <ArrowRightIcon
              aria-hidden="true"
              strokeWidth={1.25}
              className="transition-transform duration-200 group-hover/shop:translate-x-1 rtl:-scale-x-100 rtl:group-hover/shop:-translate-x-1"
            />
            <PendingLinkIndicator />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
          <Link href="/occasions" className="relative">
            {t("occasions")}
            <PendingLinkIndicator />
          </Link>
        </Button>
      </div>
    </section>
  );
}
