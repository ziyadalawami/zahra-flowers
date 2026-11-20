import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { CheckoutCartList } from "@/components/checkout/checkout-cart-list";
import { CheckoutDetailsForm } from "@/components/checkout/checkout-details-form";
import { CheckoutEmpty } from "@/components/checkout/checkout-empty";
import { CheckoutSteps } from "@/components/checkout/checkout-steps";
import { OrderLimitNotice } from "@/components/checkout/order-limit-notice";
import { SavedAddressPicker, type PickerAddress } from "@/components/checkout/saved-address-picker";
import { redirect } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { addressFormValues } from "@/lib/account/address-rules";
import { listSavedAddresses } from "@/lib/account/address-store";
import { readProfile } from "@/lib/account/profile-store";
import { readCartRows } from "@/lib/cart/cart-store";
import { localizeCart } from "@/lib/cart/localize-cart";
import { requireCustomer } from "@/lib/checkout/access";
import { parseCheckoutAddressParam, type CheckoutField } from "@/lib/checkout/checkout-schema";
import { deliveryWindow } from "@/lib/checkout/delivery-date";
import { formatCalendarDate, formatCutoffTime } from "@/lib/checkout/format";
import { orderLimitError } from "@/lib/checkout/order-rules";
import { chooseCheckoutAddress } from "@/lib/checkout/saved-address-choice";
import { readDraft, readOrderLimits } from "@/lib/checkout/order-store";
import { env } from "@/lib/env";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// One customer's checkout: read on every request, never cached or indexed
// (specs/007-checkout contracts/routes.md "/checkout"). No loading.tsx (research R11).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "checkout" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/checkout", noIndex: true });
}

export default async function CheckoutPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const session = await requireCustomer(locale, "/checkout", "checkout");
  const userId = session.user.id;
  const t = await getTranslations({ locale, namespace: "checkout" });
  const format = await getFormatter({ locale });

  const cart = localizeCart(await readCartRows({ kind: "user", userId }), locale);
  // A short or sold-out line is fixed on the cart page first (specs/011-product-inventory FR-012).
  if (cart.needsAttention) {
    return redirect({ href: "/cart", locale });
  }
  const window = deliveryWindow(new Date(), env.STORE_TIME_ZONE);

  let content: React.ReactNode;
  if (cart.lines.length === 0) {
    content = <CheckoutEmpty />;
  } else {
    const limit = orderLimitError(await readOrderLimits(userId, window.today));
    if (limit) {
      content = <OrderLimitNotice kind={limit} />;
    } else {
      const [draft, addresses, profile] = await Promise.all([
        readDraft(userId),
        listSavedAddresses(userId),
        readProfile(userId),
      ]);
      const draftValues: Partial<Record<CheckoutField, string>> | null = draft
        ? {
            recipientName: draft.recipientName,
            recipientPhone: draft.recipientPhone,
            recipientIsBuyer: draft.recipientIsBuyer ? "on" : "",
            addressStreet: draft.addressStreet,
            addressArea: draft.addressArea,
            addressCity: draft.addressCity,
            addressNotes: draft.addressNotes ?? "",
            deliveryDate: draft.deliveryDate,
            giftMessage: draft.giftMessage ?? "",
          }
        : null;
      // Saved addresses (specs/009-user-profile US3, research R6).
      const choice = chooseCheckoutAddress({
        param: parseCheckoutAddressParam((await searchParams).address),
        draft: draftValues,
        addresses,
      });
      const pickerAddresses: PickerAddress[] = addresses.map((address) => ({
        id: address.id,
        name: address.label ?? address.recipientName,
        summary: t("savedAddresses.summary", {
          recipient: address.recipientName,
          street: address.addressStreet,
          area: address.addressArea,
          city: address.addressCity,
        }),
        isDefault: address.isDefault,
        values: addressFormValues(address),
      }));
      content = (
        <div className="flex flex-col gap-10 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1">
            {pickerAddresses.length > 0 ? (
              <div className="mb-10">
                <SavedAddressPicker addresses={pickerAddresses} selected={choice.selected} />
              </div>
            ) : null}
            <CheckoutDetailsForm
              defaults={choice.defaults}
              accountName={session.user.name}
              accountPhone={profile.phone}
              addressSource={choice.addressSource}
              dateRange={{
                earliest: formatCalendarDate(format, window.earliest, "long"),
                latest: formatCalendarDate(format, window.latest, "long"),
              }}
              date={{
                min: window.earliest,
                max: window.latest,
                sameDayOpen: window.sameDayOpen,
                cutoffTime: formatCutoffTime(format),
              }}
            />
          </div>
          <div className="w-full rounded-md border border-border bg-card p-6 lg:sticky lg:top-24 lg:w-96">
            <CheckoutCartList cart={cart} heading={t("cart.heading")} headingId="checkout-cart-heading" />
          </div>
        </div>
      );
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-4xl leading-tight text-foreground sm:text-5xl">{t("title")}</h1>
      {cart.lines.length > 0 ? <CheckoutSteps current="details" /> : null}
      {content}
    </div>
  );
}
