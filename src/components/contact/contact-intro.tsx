import Image from "next/image";
import { MailIcon, PhoneIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import contactPhoto from "@/assets/images/contact/intro.jpg";
import { Button } from "@/components/ui/button";
import { formatSlotTime } from "@/lib/locale-format";
import { STORE_CONTACT } from "@/lib/store-contact";

/**
 * The Contact page's opening (redesign 2026-11-25): the page's heading, a line of text, the
 * email, phone, studio district and hours, and buttons to email or call, beside a still life in
 * the arched window used on the home page. The words rise in once on load (`hero-enter`). The
 * details are fictional (demo store), from `STORE_CONTACT`.
 */
export async function ContactIntro() {
  const t = await getTranslations("contact");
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
        open: formatSlotTime(format, hours.openMinute),
        close: formatSlotTime(format, hours.closeMinute),
      }),
      wrap: "",
    },
  ];

  return (
    <section
      data-slot="contact-intro"
      aria-labelledby="contact-title"
      className="mx-auto grid w-full max-w-6xl items-center gap-14 px-4 pt-14 pb-20 sm:px-6 sm:pt-20 sm:pb-28 lg:grid-cols-12 lg:gap-16"
    >
      <div className="hero-enter flex flex-col items-start lg:col-span-7">
        <p className="label-caps flex items-center gap-3 text-primary">
          <span aria-hidden="true" className="h-px w-10 bg-primary/50" />
          {t("eyebrow")}
        </p>
        <h1
          id="contact-title"
          className="mt-4 text-[2.75rem] leading-[1.02] text-foreground sm:text-6xl lg:text-7xl [&:lang(ar)]:text-4xl [&:lang(ar)]:leading-[1.4] sm:[&:lang(ar)]:text-5xl lg:[&:lang(ar)]:text-6xl [&_em]:text-primary"
        >
          {t.rich("heading", { em: (chunks) => <em>{chunks}</em> })}
        </h1>
        <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">{t("body")}</p>

        <dl className="mt-10 grid w-full max-w-lg gap-6 border-t border-border pt-8 sm:grid-cols-2">
          {details.map(({ id, label, value, wrap }) => (
            <div key={id} className="flex flex-col gap-1">
              <dt className="label-caps text-muted-foreground">{label}</dt>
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

      <div className="relative mx-auto w-full max-w-sm lg:col-span-5 lg:max-w-none">
        <div className="relative mx-3 aspect-[4/5]">
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 100 125"
            preserveAspectRatio="none"
            className="absolute -inset-3 size-[calc(100%+1.5rem)] overflow-visible text-primary/35"
          >
            <path
              d="M1 124V50A49 49 0 0 1 99 50V124"
              fill="none"
              stroke="currentColor"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div className="group absolute inset-0 overflow-hidden rounded-t-full rounded-b-sm bg-muted">
            <Image
              src={contactPhoto}
              alt={t("photoAlt")}
              fill
              preload
              sizes="(min-width: 1024px) 28rem, 24rem"
              placeholder={"blur"}
              className="hero-photo-enter object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
            />
          </div>
          <span aria-hidden="true" className="absolute inset-x-[-1.25rem] -bottom-4 h-2 rounded-full bg-border" />
        </div>
      </div>
    </section>
  );
}
