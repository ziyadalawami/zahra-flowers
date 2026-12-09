import type { AbstractIntlMessages } from "next-intl";

/**
 * The message groups the browser needs (performance round 2026-12-02). Without a `messages`
 * prop, `NextIntlClientProvider` sends the whole message file with every page: about 90 KB of
 * text, admin and email text included, that the browser parsed before the page responded. Server
 * components read their text on the server, so only the groups used by client components (files
 * with "use client" and what they import) are sent. `client-messages.test.ts` fails when a client
 * component uses a group that isn't listed here.
 */
export const CLIENT_NAMESPACES = [
  "account",
  "accountMenu",
  "auth",
  "cart",
  "catalog",
  "checkout",
  "common",
  "connection",
  "delivery",
  "errorPage",
  "filters",
  "flowerInfo",
  "languageSwitch",
  "listing",
  "nav",
  "orders",
  "payments",
  "product",
  "reviews",
  "search",
  "wishlist",
] as const;

/** Admin pages add the panel's own text (`src/app/[locale]/admin/layout.tsx`). */
export const ADMIN_CLIENT_NAMESPACES = [...CLIENT_NAMESPACES, "admin"] as const;

/** The listed top-level groups of a message file. */
export function pickMessages(
  messages: AbstractIntlMessages,
  namespaces: readonly string[],
): AbstractIntlMessages {
  return Object.fromEntries(
    namespaces.filter((namespace) => namespace in messages).map((namespace) => [namespace, messages[namespace]]),
  );
}
