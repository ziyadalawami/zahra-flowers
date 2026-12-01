import type { AppLocale } from "@/i18n/routing";

/**
 * The store's link-preview image (SEO round 2026-12-02): the studio photo beside the logo and
 * the store's line, one per language with that language's name first. Drawn by
 * `npm run share:images` into `public/images/og/`; pages without a photo of their own use it.
 */
export const SHARE_IMAGE = { width: 1200, height: 630 } as const;

export function shareImagePath(locale: AppLocale): string {
  return `/images/og/zahra-${locale}.jpg`;
}
