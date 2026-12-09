"use client";

import { WifiOffIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Toast, ToastClose, ToastDescription, ToastTitle } from "@/components/ui/toast";
import { OFFLINE_SUBMIT_EVENT } from "./offline-submit-guard";

/**
 * Says why a form didn't send while the device is offline (specs/023-offline-forms FR-004, FR-007,
 * contracts/ui.md §2). One toast for every form, in the cart's toast corner (it must sit inside
 * `CartProvider`'s `ToastProvider`), in the amber `warning` look so it never reads as the cart's
 * confirmation or the rose error. It stays while the device is offline and closes the moment the
 * connection returns, so it never lingers. Pressing again while it shows doesn't stack a second
 * toast: its icon glows once instead. Radix announces it and handles swipe, close and F8.
 * `preview` shows it open on the style guide.
 */
export function OfflineSubmitToast({ preview = false }: { preview?: boolean }) {
  const t = useTranslations("connection");
  const [open, setOpen] = useState(preview);
  const [nudges, setNudges] = useState(0);

  useEffect(() => {
    if (preview) return;
    function held() {
      setOpen((wasOpen) => {
        if (wasOpen) setNudges((count) => count + 1);
        return true;
      });
    }
    const close = () => setOpen(false);
    document.addEventListener(OFFLINE_SUBMIT_EVENT, held);
    window.addEventListener("online", close);
    return () => {
      document.removeEventListener(OFFLINE_SUBMIT_EVENT, held);
      window.removeEventListener("online", close);
    };
  }, [preview]);

  return (
    <Toast
      open={open}
      onOpenChange={setOpen}
      duration={Number.POSITIVE_INFINITY}
      variant="warning"
      data-slot="offline-toast"
    >
      <span
        key={nudges}
        aria-hidden="true"
        data-nudge={nudges > 0 ? "" : undefined}
        className="offline-toast-chip inline-flex size-9 shrink-0 items-center justify-center rounded-full text-warning"
      >
        <WifiOffIcon strokeWidth={1.25} className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <ToastTitle>{t("toastTitle")}</ToastTitle>
        <ToastDescription className="text-muted-foreground">{t("toastBody")}</ToastDescription>
      </div>
      <ToastClose closeLabel={t("toastClose")} />
    </Toast>
  );
}
