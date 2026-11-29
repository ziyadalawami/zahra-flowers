import { ArrowRightIcon, PlusIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getTwinLocale } from "@/i18n/twin-translations";
import { SectionHeading } from "@/components/home/section-heading";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { MAX_DELIVERY_DAYS_AHEAD } from "@/lib/checkout/delivery-date";
import { SAME_DAY_LEAD_MINUTES } from "@/lib/checkout/delivery-slots";
import { PAYMENT_WINDOW_MINUTES } from "@/lib/payments/payment-rules";

type QuestionId = "track" | "cancel" | "delivery" | "payment" | "gift";

const QUESTIONS: readonly QuestionId[] = ["track", "cancel", "delivery", "payment", "gift"];

/**
 * "Before you write" on the Contact page (redesign 2026-11-25): the questions customers ask most,
 * each a native `<details>` that opens in place (no JavaScript needed), answered from the store's
 * own rules so the figures can't drift from checkout. The heading and the way to My orders stay
 * beside the list from `lg` up.
 */
export async function ContactHelp() {
  const t = await getTranslations("contact.help");
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "contact.help" });
  const values = {
    days: MAX_DELIVERY_DAYS_AHEAD,
    hours: SAME_DAY_LEAD_MINUTES / 60,
    minutes: PAYMENT_WINDOW_MINUTES,
  };

  return (
    <section data-slot="contact-help" aria-labelledby="contact-help-title" className="bg-accent">
      <div className="mx-auto grid w-full max-w-6xl gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-12 lg:gap-16">
        <div className="flex flex-col items-start gap-8 lg:sticky lg:top-28 lg:col-span-5 lg:self-start">
          <SectionHeading
            id="contact-help-title"
            twin={{ text: tTwin("twin"), locale: twinLocale }}
            title={t.rich("title", { em: (chunks) => <em>{chunks}</em> })}
            body={t("body")}
          />
          <Link
            href="/orders"
            className="group/orders label-text relative inline-flex min-h-11 items-center gap-2 text-foreground transition-colors duration-150 hover:text-primary after:absolute after:inset-x-0 after:bottom-2 after:h-px after:origin-left after:scale-x-0 after:bg-primary/60 after:transition-transform after:duration-200 hover:after:scale-x-100 rtl:after:origin-right"
          >
            {t("myOrders")}
            <ArrowRightIcon
              aria-hidden="true"
              strokeWidth={1.25}
              className="size-4 transition-transform duration-200 group-hover/orders:translate-x-1 rtl:-scale-x-100 rtl:group-hover/orders:-translate-x-1"
            />
            <PendingLinkIndicator />
          </Link>
        </div>

        <div className="border-t border-foreground/15 lg:col-span-7">
          {QUESTIONS.map((id) => (
            <details key={id} className="soft-details group border-b border-foreground/15">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-6 py-6 text-start outline-none focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                <h3 className="text-2xl leading-tight text-foreground transition-colors duration-200 group-hover:text-primary sm:text-[1.75rem] [&:lang(ar)]:text-2xl">
                  {t(`items.${id}.question`)}
                </h3>
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-full border border-foreground/20 text-foreground [transition:rotate_250ms_var(--ease-in-out),background-color_250ms_ease,border-color_250ms_ease,color_250ms_ease] group-open:rotate-45 group-open:border-primary group-open:bg-primary group-open:text-primary-foreground"
                >
                  <PlusIcon strokeWidth={1.25} className="size-4" />
                </span>
              </summary>
              <p className="soft-details-body max-w-xl pb-7 text-base leading-relaxed text-accent-foreground sm:text-lg">
                {t(`items.${id}.answer`, values)}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
