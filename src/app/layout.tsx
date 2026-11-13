import type { ReactNode } from "react";

/**
 * Pass-through root layout. The `<html>` element is rendered by
 * `src/app/[locale]/layout.tsx` so that `lang` and `dir` match the active locale.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
