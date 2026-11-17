import { CheckCircle2, CircleAlert } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";

type AdminNoticeProps = {
  /** `success` and `info` are announced politely (`role="status"`), `error` at once (`role="alert"`). */
  tone: "success" | "info" | "error";
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
  className?: string;
};

/**
 * Result message for admin pages and forms (specs/008-admin-panel contracts/ui-admin.md,
 * FR-025). Focusable, so a form can move focus to it after a submit.
 */
export function AdminNotice({ tone, children, ref, className }: AdminNoticeProps) {
  const Icon = tone === "error" ? CircleAlert : CheckCircle2;
  return (
    <Alert
      ref={ref}
      tabIndex={-1}
      role={tone === "error" ? "alert" : "status"}
      variant={tone === "error" ? "destructive" : tone === "success" ? "success" : "default"}
      className={className}
    >
      <Icon aria-hidden="true" strokeWidth={1.25} />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
