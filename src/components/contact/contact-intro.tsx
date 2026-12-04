import Image from "next/image";
import { MailIcon, PhoneIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { TWIN_HEADING_SIZE_CLASSES, TWIN_OVERLAP_CLASSES, TwinWord } from "@/components/brand/twin-word";
import { getTwinLocale } from "@/i18n/twin-translations";
import contactPhoto from "@/assets/images/contact/intro.jpg";
import { PAGE_TITLE_CLASSES } from "@/components/page-intro";
import { ArchWindow } from "@/components/arch-window";
import { Button } from "@/components/ui/button";
import { formatSlotTime } from "@/lib/locale-format";
import { STORE_CONTACT } from "@/lib/store-contact";

/**
 * The Contact page's opening (redesign 2026-11-25): the page's heading, a line of text, the
 * email, phone, studio district and hours, and buttons to email or call, beside a still life in
 * the arched window used on the home page. The words rise in once on load (`hero-enter`). The
 * details are fictional (demo store), from `STORE_CONTACT`.
 */
const NO_BREAK_SPACE = String.fromCharCode(0xa0);

/** Joins a time's parts ("7:00 PM") with no-break spaces, so it never wraps inside. */
function keepTogether(time: string): string {
  return time.replace(/\s/g, NO_BREAK_SPACE);
}

export async function ContactIntro() {
  const t = await getTranslations("contact");
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "contact" });
  const format = await getFormatter();
  const { email, phone, hours } = STORE_CONTACT;
  const details = [
    { id: "email", label: t("emailLabel"), value: email, wrap: "break-all" },
    { id: "phone", label: t("phoneLabel"), value: phone, wrap: "" },
    { id: "district", label: t("districtLabel"), value: t("districtValue"), wrap: "" },
    {
      id: "hours",
      label: t("hoursLabel"),
      value: t("hoursValue", {
        open: keepTogether(formatSlotTime(format, hours.openMinute)),
        close: keepTogether(formatSlotTime(format, hours.closeMinute)),
      }),
      // Each time stays whole and the line is balanced, so a narrow column breaks before "to".
      wrap: "text-balance",
    },
  ];

  return (
    <section
      data-slot="contact-intro"
      aria-labelledby="contact-title"
      className="mx-auto grid w-full max-w-6xl items-center gap-14 px-4 pt-14 pb-20 sm:px-6 sm:pt-20 sm:pb-28 lg:grid-cols-12 lg:gap-16"
    >
      <div className="hero-enter flex flex-col items-start lg:col-span-7">
        <TwinWord text={tTwin("twin")} locale={twinLocale} className={TWIN_HEADING_SIZE_CLASSES} />
        <h1
          id="contact-title"
          className={`${TWIN_OVERLAP_CLASSES} ${PAGE_TITLE_CLASSES}`}
        >
          {t.rich("heading", { em: (chunks) => <em>{chunks}</em> })}
        </h1>
        <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">{t("body")}</p>

        <dl className="mt-10 grid w-full max-w-lg gap-6 border-t border-border pt-8 sm:grid-cols-2">
          {details.map(({ id, label, value, wrap }) => (
            <div key={id} className="flex flex-col gap-1">
              <dt className="label-text text-muted-foreground">{label}</dt>
              <dd className={`text-lg text-foreground ${wrap}`}>
                {id === "phone" ? <bdi dir="ltr">{value}</bdi> : value}
              </dd>
            </div>
          ))}
        </dl>

        <div className="mt-10 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Button asChild size="lg" className="w-full sm:w-auto">
            <a href={`mailto:${email}`}>
              <MailIcon aria-hidden="true" strokeWidth={1.25} />
              {t("emailButton")}
            </a>
          </Button>
          <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
            <a href={`tel:${phone.replaceAll(" ", "")}`}>
              <PhoneIcon aria-hidden="true" strokeWidth={1.25} />
              {t("phoneButton")}
            </a>
          </Button>
        </div>
      </div>

      <ArchWindow className="mx-auto w-full max-w-sm lg:col-span-5 lg:max-w-none">
        <Image
          src={contactPhoto}
          alt={t("photoAlt")}
          fill
          preload
          sizes="(min-width: 1024px) 28rem, 24rem"
          placeholder={"blur"}
          className="hero-photo-enter object-cover"
        />
      </ArchWindow>
    </section>
  );
}
