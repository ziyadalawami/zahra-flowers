import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountNotice } from "@/components/account/account-notice";
import { AccountSection } from "@/components/account/account-section";
import { AddressLimitNotice } from "@/components/account/address-limit-notice";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { addressDisplayName } from "@/components/account/saved-address-card";
import { SavedAddressList } from "@/components/account/saved-address-list";
import { ProfileForm } from "@/components/account/profile-form";
import { SetPasswordLinkForm } from "@/components/account/set-password-link-form";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { canAddAddress } from "@/lib/account/address-rules";
import { listSavedAddresses } from "@/lib/account/address-store";
import { parseAccountNotice } from "@/lib/account/notices";
import { hasPassword, readProfile } from "@/lib/account/profile-store";
import { requireCustomer } from "@/lib/checkout/access";
import { buildPageMetadata } from "@/lib/page-metadata";
import { AccountShell } from "@/components/account/account-shell";
import { AccountSectionNav } from "@/components/account/account-section-nav";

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
  const [profile, addresses, passwordSet] = await Promise.all([
    readProfile(userId),
    listSavedAddresses(userId),
    hasPassword(userId),
  ]);
  const notice = parseAccountNotice((await searchParams).notice);
  // After the default was deleted, the new default is first in the list (US2-6).
  const newDefaultName = addresses[0] ? addressDisplayName(addresses[0]) : undefined;

  return (
    <AccountShell current="account" id="account-title" title={t("title")} body={t("description")}>
      {/* The section list first: beside the forms on wide screens, above them on phones. */}
      <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-3 lg:self-stretch">
          <AccountSectionNav passwordSet={passwordSet} />
        </div>
        <div className="flex max-w-3xl flex-col gap-10 lg:col-span-8 lg:col-start-5">
          <AccountSection id="details" heading={t("details.heading")} description={t("details.description")}>
            <ProfileForm defaults={{ name: profile.name, phone: profile.phone ?? "" }} email={profile.email} />
          </AccountSection>
          <AccountSection id="addresses" heading={t("addresses.heading")} description={t("addresses.description")}>
            {notice ? <AccountNotice notice={notice} newDefaultName={newDefaultName} /> : null}
            <SavedAddressList addresses={addresses} />
            {canAddAddress(addresses.length) ? (
              <Button asChild size="lg" className="relative self-stretch sm:self-start">
                <Link href="/account/addresses/new">
                  {t("addresses.add")}
                  <PendingLinkIndicator />
                </Link>
              </Button>
            ) : (
              <AddressLimitNotice />
            )}
          </AccountSection>
          {/* A Google-only account has no password yet: it gets "Set a password" (specs/021 FR-022). */}
          {passwordSet ? (
            <AccountSection id="password" heading={t("password.heading")} description={t("password.description")}>
              <ChangePasswordForm />
            </AccountSection>
          ) : (
            <AccountSection id="password" heading={t("password.setHeading")}>
              <SetPasswordLinkForm email={profile.email} />
            </AccountSection>
          )}
        </div>
      </div>
    </AccountShell>
  );
}
