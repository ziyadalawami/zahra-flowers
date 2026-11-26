import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { resolveLocale } from "@/i18n/resolve-locale";
import { googleErrorParamSchema } from "@/lib/auth/google-rules";
import { returnPathSchema } from "@/lib/auth/schemas";
import { redirectIfLoggedIn } from "@/lib/auth/session";
import { GOOGLE_LOGIN_ENABLED } from "@/lib/env";
import { buildPageMetadata } from "@/lib/page-metadata";
import { pendingWishlistProductSchema } from "@/lib/wishlist/schemas";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "auth.signUp" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/signup",
    noIndex: true,
  });
}

/**
 * Sign-up page (US1, contracts/routes.md). Rendered per request: it reads the session. With Google
 * login on, `?google=` is the last Google failure, and `?next=`/`?wishlist=` are kept for the
 * Google button after one (specs/021-google-login contracts/routes.md).
 */
export default async function SignUpPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  await redirectIfLoggedIn(locale);
  const { next, wishlist, google } = await searchParams;
  return (
    <SignUpForm
      google={
        GOOGLE_LOGIN_ENABLED
          ? {
              next: returnPathSchema(locale).parse(next),
              wishlistProduct: pendingWishlistProductSchema.parse(wishlist),
              error: googleErrorParamSchema.parse(google),
            }
          : undefined
      }
    />
  );
}
