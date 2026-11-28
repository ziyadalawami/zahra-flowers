import { getFormatter, getTranslations } from "next-intl/server";
import { BloomMark, SprigMark } from "@/components/brand/botanical-marks";
import { getDirection } from "@/i18n/locale-config";
import { getTwinLocale } from "@/i18n/twin-translations";
import { env } from "@/lib/env";
import { formatSlotTime, formatYear } from "@/lib/locale-format";
import { NAV_ITEMS } from "@/lib/nav-items";
import { STORE_CONTACT } from "@/lib/store-contact";
import { NavLink } from "./nav-link";

/**
 * Shared footer (001 FR-004; redesign 2026-11-25): soft, light and uncrowded, with no block of
 * colour. The page's cream warms into the faintest blush toward the foot, with one faint sprig
 * by the name. The petal mark and a one-line tagline, with the studio's email, district and
 * hours in one quiet line under it, face the main links across one row; under a
 * fine hairline sits the copyright line, and the name, set large in a rose that fades into the
 * blush, sinks a little past the foot of the page. Brand round 2026-11-27: the links match the
 * header (heading font, slashes, current page rose), and the name is the twin pair like the logo,
 * the page's own word first and the other script lighter after it.
 */
export async function SiteFooter() {
  const t = await getTranslations();
  const format = await getFormatter();
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "common" });
  // Locale-aware year in store time, Western digits (specs/019-admin-customers-formatting R8).
  const year = formatYear(format, new Date(), env.STORE_TIME_ZONE);
  const hours = t("contact.hoursValue", {
    open: formatSlotTime(format, STORE_CONTACT.hours.openMinute),
    close: formatSlotTime(format, STORE_CONTACT.hours.closeMinute),
  });

  return (
    <footer className="relative isolate mt-auto overflow-hidden bg-gradient-to-b from-background from-30% to-secondary/70">
      <SprigMark className="absolute -end-14 bottom-24 -z-10 w-56 rotate-[200deg] text-primary/10 sm:w-80" />

      <div className="mx-auto w-full max-w-6xl px-4 pt-20 sm:px-6 sm:pt-24">
        <div className="flex flex-col items-center gap-8 text-center lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:text-start">
          <div className="flex flex-col items-center gap-3 lg:items-start">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-4">
              <BloomMark className="size-8 shrink-0 text-primary" />
              <p className="font-display text-3xl leading-snug text-foreground sm:text-[2.25rem] lg:text-[1.75rem] xl:whitespace-nowrap">
                {t("footer.tagline")}
              </p>
            </div>
            {/* The studio in one quiet line (fictional details, shared with Contact). */}
            <address className="flex flex-col items-center gap-x-3 text-sm sm:flex-row sm:flex-wrap sm:justify-center sm:gap-y-1 text-muted-foreground not-italic sm:ps-12 lg:justify-start">
              <a
                href={`mailto:${STORE_CONTACT.email}`}
                className="inline-flex min-h-11 items-center underline-offset-4 transition-colors duration-150 hover:text-primary hover:underline sm:min-h-0"
              >
                {STORE_CONTACT.email}
              </a>
              <span aria-hidden="true" className="hidden size-1 rounded-full bg-primary/40 sm:block" />
              <span>{t("contact.districtValue")}</span>
              <span aria-hidden="true" className="hidden size-1 rounded-full bg-primary/40 sm:block" />
              <span className="whitespace-nowrap">{hours}</span>
            </address>
          </div>
          <nav aria-label={t("footer.footerNavigation")}>
            <ul className="slash-list slash-list-wide flex flex-wrap justify-center gap-x-3 lg:-me-2 lg:flex-nowrap lg:gap-x-0">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <NavLink href={item.href} tone="display" className="px-2">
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

      {/* The twin name set large: the last thing on every page, fading into the blush as it sinks
          past the foot. Decorative; the logo and the copyright line name the store. */}
      <p
        aria-hidden="true"
        className="-mb-[0.2em] mt-6 px-[0.12em] text-center font-display text-[18.5vw] leading-[1.25] tracking-[-0.03em] whitespace-nowrap select-none lg:text-[13.5rem] [&:lang(ar)]:tracking-normal"
      >
        <span className="bg-gradient-to-b from-primary/35 via-primary/15 to-primary/0 bg-clip-text text-transparent">
          {t("common.logoWord")}
        </span>{" "}
        <span
          lang={twinLocale}
          dir={getDirection(twinLocale)}
          className="bg-gradient-to-b from-primary/20 via-primary/8 to-primary/0 bg-clip-text font-light text-transparent"
        >
          {tTwin("logoWord")}
        </span>
      </p>
    </footer>
  );
}
