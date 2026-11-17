import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";

type CheckoutStepsProps = { current: "details" | "review" };

/** "Details → Review" (specs/007-checkout contracts/ui-checkout.md "CheckoutSteps"). */
export async function CheckoutSteps({ current }: CheckoutStepsProps) {
  const t = await getTranslations("checkout.steps");
  const steps = ["details", "review"] as const;
  return (
    <nav aria-label={t("label")}>
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {steps.map((step, index) => {
          const isCurrent = step === current;
          return (
            <li key={step} className="flex items-center gap-3">
              {index > 0 ? <span aria-hidden="true" className="h-px w-6 bg-border" /> : null}
              <span
                aria-current={isCurrent ? "step" : undefined}
                className={cn("label-caps", isCurrent ? "text-primary" : "text-muted-foreground")}
              >
                <span aria-hidden="true" className="me-2 tabular-nums">
                  {index + 1}
                </span>
                {t(step)}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
