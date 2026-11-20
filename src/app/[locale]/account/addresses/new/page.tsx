import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AddressLimitNotice } from "@/components/account/address-limit-notice";
import { AddressPageShell } from "@/components/account/address-page-shell";
import { SavedAddressForm } from "@/components/account/saved-address-form";
import { resolveLocale } from "@/i18n/resolve-locale";
import { canAddAddress } from "@/lib/account/address-rules";
import { countSavedAddresses } from "@/lib/account/address-store";
import { requireCustomer } from "@/lib/checkout/access";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

// specs/009-user-profile contracts/routes.md "/account/addresses/new". No loading.tsx (R5).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "account" });
  return buildPageMetadata({
    title: t("addressForm.addTitle"),
    description: t("addressForm.description"),
    href: "/account/addresses/new",
    noIndex: true,
  });
}

export default async function NewAddressPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const session = await requireCustomer(locale, "/account/addresses/new", "account");
  const t = await getTranslations({ locale, namespace: "account" });
  const count = await countSavedAddresses(session.user.id);

  return (
    <AddressPageShell title={t("addressForm.addTitle")} description={t("addressForm.description")}>
      {canAddAddress(count) ? <SavedAddressForm defaults={{}} /> : <AddressLimitNotice />}
    </AddressPageShell>
  );
}
