import { BanknoteIcon, CircleAlertIcon, CircleCheckIcon, ClockIcon, type LucideIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { PaymentMethodValue, PaymentStatusValue } from "@/lib/payments/payment-rules";
import { cn } from "@/lib/utils";

/**
 * An order's payment status as an icon and a word, never color alone (specs/015-card-payments
 * contracts/ui.md). An unpaid cash order reads "Pay on delivery", not "Waiting for payment".
 */
type Look = { Icon: LucideIcon; className: string; key: "unpaid" | "cashDue" | "paid" | "failed" };

function look(method: PaymentMethodValue, status: PaymentStatusValue): Look {
  if (status === "PAID") return { Icon: CircleCheckIcon, className: "border-success/40 text-success", key: "paid" };
  if (status === "FAILED") return { Icon: CircleAlertIcon, className: "border-destructive text-destructive", key: "failed" };
  if (method === "CASH_ON_DELIVERY") return { Icon: BanknoteIcon, className: "border-border text-foreground", key: "cashDue" };
  return { Icon: ClockIcon, className: "border-warning/40 text-foreground", key: "unpaid" };
}

export async function PaymentStatusBadge({ method, status }: { method: PaymentMethodValue; status: PaymentStatusValue }) {
  const t = await getTranslations("orders.payment.status");
  const { Icon, className, key } = look(method, status);
  return (
    <span
      data-slot="payment-status"
      data-status={status}
      data-method={method}
      className={cn("inline-flex items-center gap-1.5 rounded-sm border bg-card px-2.5 py-1 text-sm font-medium", className)}
    >
      <Icon strokeWidth={1.25} className="size-4" aria-hidden="true" />
      {t(key)}
    </span>
  );
}
