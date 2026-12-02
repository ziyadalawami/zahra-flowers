import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { ADMIN_CLIENT_NAMESPACES, pickMessages } from "@/i18n/client-messages";
import { resolveLocale } from "@/i18n/resolve-locale";

type LayoutProps = { children: ReactNode; params: Promise<{ locale: string }> };

/**
 * The style guide shows admin pieces (the dashboard), so its client components get the admin
 * text too, as in the admin panel (client-messages.ts).
 */
export default async function StyleGuideLayout({ children, params }: LayoutProps) {
  const locale = await resolveLocale(params);
  const messages = pickMessages(await getMessages({ locale }), ADMIN_CLIENT_NAMESPACES);
  return <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>;
}
