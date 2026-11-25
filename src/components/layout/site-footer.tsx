import { getFormatter, getTranslations } from "next-intl/server";
import { BloomMark, SprigMark } from "@/components/brand/botanical-marks";
import { env } from "@/lib/env";
import { formatYear } from "@/lib/locale-format";
import { NAV_ITEMS } from "@/lib/nav-items";
import { NavLink } from "./nav-link";

/**
 * Shared footer (001 FR-004; redesign 2026-11-25): soft, light and uncrowded, with no block of
 * colour. The page's cream warms into the faintest blush toward the foot, with two faint sprigs
 * in its corners. The petal mark and a one-line tagline face the main links across one row,
 * centred on the same line; under a
 * fine hairline sits the copyright line, and the name, set large in a rose that fades into the
 * blush, sinks a little past the foot of the page.
 */
export async function SiteFooter() {
  const t = await getTranslations();
  const format = await getFormatter();
  // Locale-aware year in store time, Western digits (specs/019-admin-customers-formatting R8).
  const year = formatYear(format, new Date(), env.STORE_TIME_ZONE);

  return (
    <footer className="relative isolate mt-auto overflow-hidden bg-gradient-to-b from-background from-30% to-secondary/70">
      <SprigMark className="absolute -start-16 top-12 -z-10 w-56 -rotate-12 text-primary/10 sm:w-80" />
      <SprigMark className="absolute -end-14 bottom-24 -z-10 w-56 rotate-[200deg] text-primary/10 sm:w-80" />

      <div className="mx-auto w-full max-w-6xl px-4 pt-20 sm:px-6 sm:pt-24">
        <div className="flex flex-col items-center gap-8 text-center lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:text-start">
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-4">
            <BloomMark className="size-8 shrink-0 text-primary" />
            <p className="font-display text-3xl leading-snug text-foreground italic sm:text-[2.25rem] [&:lang(ar)]:not-italic">
              {t("footer.tagline")}
            </p>
          </div>
          <nav aria-label={t("footer.footerNavigation")}>
            <ul className="flex flex-wrap justify-center gap-x-1 sm:gap-x-3 lg:-me-3">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <NavLink href={item.href} className="text-foreground/75">
                    {t(`nav.${item.labelKey}`)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="mt-12 flex flex-col items-center gap-1 border-t border-primary/15 pt-6 text-sm text-muted-foreground sm:flex-row sm:justify-between">
          <p className="break-words">{t("footer.copyright", { year })}</p>
          <p>{t("footer.madeWith")}</p>
        </div>
      </div>

      {/* The name set large: the last thing on every page, fading into the blush as it sinks
          past the foot. */}
      <p
        aria-hidden="true"
        className="-mb-[0.22em] mt-6 bg-gradient-to-b from-primary/35 via-primary/15 to-primary/0 bg-clip-text px-[0.12em] text-center font-display text-[42vw] leading-[1] tracking-[-0.03em] text-transparent italic select-none lg:text-[25rem] [&:lang(ar)]:-mb-[0.3em] [&:lang(ar)]:text-[34vw] [&:lang(ar)]:leading-[1.3] [&:lang(ar)]:tracking-normal [&:lang(ar)]:not-italic lg:[&:lang(ar)]:text-[19rem]"
      >
        {t("common.logoWord")}
      </p>
    </footer>
  );
}
