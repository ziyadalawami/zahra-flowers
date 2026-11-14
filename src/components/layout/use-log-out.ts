"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { signOut } from "@/lib/auth/auth-client";

export type LogOutStatus = "idle" | "pending" | "error";

/**
 * Logs out on this browser only and goes Home in the current language (FR-019). On failure the
 * user stays logged in and the caller shows the translated "unexpected" error.
 */
export function useLogOut() {
  const router = useRouter();
  const [status, setStatus] = useState<LogOutStatus>("idle");

  async function logOut() {
    setStatus("pending");
    try {
      const { error } = await signOut();
      if (error) {
        setStatus("error");
        return;
      }
    } catch {
      setStatus("error");
      return;
    }
    router.replace("/");
    setStatus("idle");
  }

  return { status, logOut };
}
