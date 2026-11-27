import type { AppLocale } from "@/i18n/routing";
import { COLOR_TOKENS, type ColorTokenName } from "@/lib/design-tokens";

/**
 * The email design's colors and type (specs/014-order-emails research R5). Colors are picked by
 * name from the site's design tokens, so a theme change reaches the emails too and
 * `theme-contrast.test.ts` already covers every pair used here. No hex value is typed in this file.
 */

const EMAIL_COLOR_NAMES = [
  "background",
  "card",
  "secondary",
  "foreground",
  "muted-foreground",
  "primary",
  "primary-foreground",
  "leaf",
  "border",
  "accent",
  "accent-foreground",
] as const satisfies readonly ColorTokenName[];

type EmailColorName = (typeof EMAIL_COLOR_NAMES)[number];

function pickColors(): Record<EmailColorName, string> {
  const colors = {} as Record<EmailColorName, string>;
  for (const name of EMAIL_COLOR_NAMES) {
    const token = COLOR_TOKENS.find((candidate) => candidate.name === name);
    if (!token) throw new Error(`Missing design token for emails: ${name}`);
    colors[name] = token.hex;
  }
  return colors;
}

export const EMAIL_COLORS = pickColors();

type FontStacks = { heading: string; body: string };

/**
 * The site's fonts first, then close system fallbacks: most email apps can't load web fonts, so
 * the named fonts show only where they're installed (spec Assumptions).
 */
const FONT_STACKS: Record<AppLocale, FontStacks> = {
  en: {
    heading: "'Alexandria', 'Segoe UI', Helvetica, Arial, sans-serif",
    body: "'IBM Plex Sans', 'Segoe UI', Helvetica, Arial, sans-serif",
  },
  ar: {
    heading: "'Alexandria', Tahoma, 'Geeza Pro', 'Noto Sans Arabic', Arial, sans-serif",
    body: "'IBM Plex Sans Arabic', Tahoma, 'Geeza Pro', 'Noto Sans Arabic', Arial, sans-serif",
  },
};

export function emailFonts(locale: AppLocale): FontStacks {
  return FONT_STACKS[locale];
}

/** The flower mark shown above the wordmark (research R6), served from `public/email/`. */
export const EMAIL_LOGO_PATH = "/email/logo-mark.png";

/** Display size of the mark (the sprig is 2.4:1); the PNG is drawn at twice this for sharp screens. */
export const EMAIL_LOGO_SIZE = { width: 144, height: 60 } as const;

export function emailLogoUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${EMAIL_LOGO_PATH}`;
}
