import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AddressPageShell } from "@/components/account/address-page-shell";
import { SavedAddressForm } from "@/components/account/saved-address-form";
import { resolveLocale } from "@/i18n/resolve-locale";
import { addressIdSchema } from "@/lib/account/address-schema";
import { readSavedAddress } from "@/lib/account/address-store";
import { requireCustomer } from "@/lib/checkout/access";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string; addressId: string }> };

// specs/009-user-profile contracts/routes.md "/account/addresses/{id}". An unknown, malformed or
// another customer's id is a 404, all alike (SC-004). No loading.tsx (R5).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { addressId } = await params;
  const t = await getTranslations({ locale, namespace: "account" });
  return buildPageMetadata({
    title: t("addressForm.editTitle"),
    description: t("addressForm.description"),
    href: `/account/addresses/${encodeURIComponent(addressId)}`,
    noIndex: true,
  });
}

export default async function EditAddressPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const { addressId } = await params;
  const id = addressIdSchema.safeParse(addressId);
  const session = await requireCustomer(locale, id.success ? `/account/addresses/${id.data}` : "/account", "account");
  if (!id.success) notFound();
  const address = await readSavedAddress(session.user.id, id.data);
  if (!address) notFound();
  const t = await getTranslations({ locale, namespace: "account" });

  return (
    <AddressPageShell title={t("addressForm.editTitle")} description={t("addressForm.description")}>
      <SavedAddressForm
        addressId={address.id}
        defaults={{
          label: address.label ?? "",
          recipientName: address.recipientName,
          recipientPhone: address.recipientPhone,
          addressStreet: address.addressStreet,
          addressArea: address.addressArea,
          addressCity: address.addressCity,
          addressNotes: address.addressNotes ?? "",
        }}
      />
    </AddressPageShell>
  );
}
