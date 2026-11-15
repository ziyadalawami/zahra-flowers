/**
 * The design system's tokens as data, for the style guide page and the contrast test
 * (specs/003-design-system data-model.md). The hex values MUST equal the CSS variables in
 * src/app/globals.css; tests/unit/theme-contrast.test.ts fails if they drift.
 */

export type ColorTokenGroup = "surface" | "text" | "brand" | "state";

export type ColorToken = {
  /** CSS variable name without `--`, also the Tailwind color name (`bg-<name>`). */
  name: string;
  /** Label under `styleGuide.colors` in the message files. */
  labelKey: string;
  hex: `#${string}`;
  group: ColorTokenGroup;
};

export const COLOR_TOKENS = [
  { name: "background", labelKey: "background", hex: "#fbf7f2", group: "surface" },
  { name: "card", labelKey: "card", hex: "#ffffff", group: "surface" },
  { name: "muted", labelKey: "muted", hex: "#f3ede6", group: "surface" },
  { name: "secondary", labelKey: "secondary", hex: "#f7e6ea", group: "surface" },
  { name: "accent", labelKey: "accent", hex: "#e4eee3", group: "surface" },
  { name: "border", labelKey: "border", hex: "#e7ddd2", group: "surface" },
  { name: "foreground", labelKey: "foreground", hex: "#24302a", group: "text" },
  { name: "muted-foreground", labelKey: "mutedForeground", hex: "#5f5a55", group: "text" },
  { name: "secondary-foreground", labelKey: "secondaryForeground", hex: "#6b2443", group: "text" },
  { name: "accent-foreground", labelKey: "accentForeground", hex: "#2f4a37", group: "text" },
  { name: "primary", labelKey: "primary", hex: "#9b3b60", group: "brand" },
  { name: "primary-foreground", labelKey: "primaryForeground", hex: "#ffffff", group: "brand" },
  { name: "leaf", labelKey: "leaf", hex: "#4d6b50", group: "brand" },
  { name: "input", labelKey: "input", hex: "#8e8279", group: "brand" },
  { name: "ring", labelKey: "ring", hex: "#9b3b60", group: "brand" },
  { name: "destructive", labelKey: "destructive", hex: "#b42318", group: "state" },
  { name: "success", labelKey: "success", hex: "#2e6b3b", group: "state" },
  { name: "warning", labelKey: "warning", hex: "#8a5300", group: "state" },
] as const satisfies readonly ColorToken[];

export type ColorTokenName = (typeof COLOR_TOKENS)[number]["name"];

export const COLOR_TOKEN_GROUPS: readonly ColorTokenGroup[] = ["surface", "text", "brand", "state"];

/** WCAG 2.2 AA: 4.5:1 for text, 3:1 for field borders, focus rings and decorative icons. */
export const TEXT_CONTRAST = 4.5;
export const NON_TEXT_CONTRAST = 3;

export type ContrastPair = {
  foreground: ColorTokenName;
  background: ColorTokenName;
  minRatio: number;
};

/** Every foreground/background combination the components use (FR-002, SC-002). */
export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  { foreground: "foreground", background: "background", minRatio: TEXT_CONTRAST },
  { foreground: "foreground", background: "card", minRatio: TEXT_CONTRAST },
  { foreground: "foreground", background: "muted", minRatio: TEXT_CONTRAST },
  { foreground: "foreground", background: "secondary", minRatio: TEXT_CONTRAST },
  { foreground: "foreground", background: "accent", minRatio: TEXT_CONTRAST },
  { foreground: "muted-foreground", background: "background", minRatio: TEXT_CONTRAST },
  { foreground: "muted-foreground", background: "card", minRatio: TEXT_CONTRAST },
  { foreground: "muted-foreground", background: "muted", minRatio: TEXT_CONTRAST },
  { foreground: "muted-foreground", background: "secondary", minRatio: TEXT_CONTRAST },
  { foreground: "primary-foreground", background: "primary", minRatio: TEXT_CONTRAST },
  { foreground: "primary", background: "background", minRatio: TEXT_CONTRAST },
  { foreground: "primary", background: "card", minRatio: TEXT_CONTRAST },
  { foreground: "primary", background: "secondary", minRatio: TEXT_CONTRAST },
  { foreground: "secondary-foreground", background: "secondary", minRatio: TEXT_CONTRAST },
  { foreground: "accent-foreground", background: "accent", minRatio: TEXT_CONTRAST },
  { foreground: "destructive", background: "background", minRatio: TEXT_CONTRAST },
  { foreground: "destructive", background: "card", minRatio: TEXT_CONTRAST },
  { foreground: "success", background: "card", minRatio: TEXT_CONTRAST },
  { foreground: "success", background: "accent", minRatio: TEXT_CONTRAST },
  { foreground: "warning", background: "card", minRatio: TEXT_CONTRAST },
  { foreground: "input", background: "background", minRatio: NON_TEXT_CONTRAST },
  { foreground: "input", background: "card", minRatio: NON_TEXT_CONTRAST },
  { foreground: "ring", background: "background", minRatio: NON_TEXT_CONTRAST },
  { foreground: "ring", background: "card", minRatio: NON_TEXT_CONTRAST },
  { foreground: "leaf", background: "background", minRatio: NON_TEXT_CONTRAST },
];

/** Type scale shown on the style guide, largest first. `key` names the label in messages. */
export const TYPE_SCALE = [
  { key: "displayXl", className: "font-display text-5xl sm:text-6xl" },
  { key: "displayLg", className: "font-display text-4xl sm:text-5xl" },
  { key: "heading", className: "font-display text-3xl" },
  { key: "subheading", className: "font-display text-2xl" },
  { key: "bodyLg", className: "text-lg leading-relaxed" },
  { key: "body", className: "text-base leading-relaxed" },
  { key: "small", className: "text-sm" },
  { key: "caption", className: "label-caps" },
] as const;

export const RADIUS_SCALE = [
  { key: "sm", className: "rounded-sm" },
  { key: "md", className: "rounded-md" },
  { key: "lg", className: "rounded-lg" },
  { key: "xl", className: "rounded-xl" },
  { key: "xxl", className: "rounded-2xl" },
  { key: "full", className: "rounded-full" },
] as const;

/** Spacing steps used for layout (Tailwind's 4 px scale). */
export const SPACING_SCALE = [
  { step: 2, px: 8, className: "w-2" },
  { step: 4, px: 16, className: "w-4" },
  { step: 6, px: 24, className: "w-6" },
  { step: 8, px: 32, className: "w-8" },
  { step: 12, px: 48, className: "w-12" },
  { step: 16, px: 64, className: "w-16" },
  { step: 24, px: 96, className: "w-24" },
] as const;
