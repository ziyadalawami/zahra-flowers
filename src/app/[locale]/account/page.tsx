import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountNotice } from "@/components/account/account-notice";
import { AccountSection } from "@/components/account/account-section";
import { AddressLimitNotice } from "@/components/account/address-limit-notice";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { addressDisplayName } from "@/components/account/saved-address-card";
import { SavedAddressList } from "@/components/account/saved-address-list";
import { ProfileForm } from "@/components/account/profile-form";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { canAddAddress } from "@/lib/account/address-rules";
import { listSavedAddresses } from "@/lib/account/address-store";
import { parseAccountNotice } from "@/lib/account/notices";
import { readProfile } from "@/lib/account/profile-store";
import { requireCustomer } from "@/lib/checkout/access";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// One customer's account: read on every request, never cached or indexed
// (specs/009-user-profile contracts/routes.md "/account"). No loading.tsx (research R5).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "account" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/account", noIndex: true });
}

export default async function AccountPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const session = await requireCustomer(locale, "/account", "account", { readActionCookies: true });
  const userId = session.user.id;
  const t = await getTranslations({ locale, namespace: "account" });
  const [profile, addresses] = await Promise.all([readProfile(userId), listSavedAddresses(userId)]);
  const notice = parseAccountNotice((await searchParams).notice);
  // After the default was deleted, the new default is first in the list (US2-6).
  const newDefaultName = addresses[0] ? addressDisplayName(addresses[0]) : undefined;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-4xl leading-tight text-foreground sm:text-5xl">{t("title")}</h1>
      <AccountSection id="details" heading={t("details.heading")} description={t("details.description")}>
        <ProfileForm defaults={{ name: profile.name, phone: profile.phone ?? "" }} email={profile.email} />
      </AccountSection>
      <AccountSection id="addresses" heading={t("addresses.heading")} description={t("addresses.description")}>
        {notice ? <AccountNotice notice={notice} newDefaultName={newDefaultName} /> : null}
        <SavedAddressList addresses={addresses} />
        {canAddAddress(addresses.length) ? (
          <Link
            href="/account/addresses/new"
            className="label-caps relative inline-flex min-h-12 items-center justify-center self-stretch rounded-sm bg-primary px-9 py-3 text-primary-foreground transition-colors duration-150 hover:bg-secondary-foreground sm:self-start"
          >
            {t("addresses.add")}
            <PendingLinkIndicator />
          </Link>
        ) : (
          <AddressLimitNotice />
        )}
      </AccountSection>
      <AccountSection id="password" heading={t("password.heading")} description={t("password.description")}>
        <ChangePasswordForm />
      </AccountSection>
    </div>
  );
}
