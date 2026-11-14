import type { ReactNode } from "react";

/** Narrow, centred column shared by every auth page. Adds no providers. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">{children}</div>;
}
