import { CheckIcon, CircleXIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { formatDateTime } from "@/lib/locale-format";
import type { OrderTimeline as OrderTimelineView, TimelineStepState, TimelineStepStatus } from "@/lib/checkout/order-status";
import { env } from "@/lib/env";
import { cn } from "@/lib/utils";

const STEP_KEY = {
  PENDING: "placed",
  PREPARING: "preparing",
  OUT_FOR_DELIVERY: "outForDelivery",
  DELIVERED: "delivered",
} as const satisfies Record<TimelineStepStatus, string>;

const STATE_KEY = {
  done: "stateDone",
  current: "stateCurrent",
  upcoming: "stateUpcoming",
} as const satisfies Record<TimelineStepState, string>;

function StepMarker({ state, placed }: { state: TimelineStepState; placed: boolean }) {
  const traced = placed && state === "current";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
        state === "done" && "border-primary bg-primary text-primary-foreground",
        state === "current" && "border-primary bg-card",
        state === "current" && !traced && "ring-4 ring-primary/30",
        state === "upcoming" && "border-border bg-card",
      )}
    >
      {/* Right after placing, the same ring draws itself around the step (globals.css, "Order placed"). */}
      {traced ? (
        <svg data-slot="order-step-trace" viewBox="0 0 36 36" className="absolute -inset-1 size-9 fill-none stroke-primary/30">
          <circle cx="18" cy="18" r="16" strokeWidth="4" pathLength={1} transform="rotate(-90 18 18)" />
        </svg>
      ) : null}
      {state === "done" ? <CheckIcon strokeWidth={1.25} className="size-4" /> : null}
      {state === "current" ? <span className="size-2.5 rounded-full bg-primary" /> : null}
    </span>
  );
}

/**
 * Where the order is: Placed, Preparing, Out for delivery and Delivered, then a Cancelled row
 * when it was cancelled (specs/013-order-tracking-cancel FR-006–FR-010, research R10,
 * contracts/ui-order-tracking.md "OrderTimeline"). Vertical on phones, a row from `md` up,
 * running in the reading direction. The state is in text as well as color, and the current step
 * carries `aria-current="step"`. Works without JavaScript.
 */
export async function OrderTimeline({
  timeline,
  placed = false,
}: {
  timeline: OrderTimelineView;
  /** True right after checkout: the current step's ring draws itself in. */
  placed?: boolean;
}) {
  const t = await getTranslations("orders.timeline");
  const format = await getFormatter();
  const time = (at: Date) => (
    <time dateTime={at.toISOString()} className="text-sm text-muted-foreground tabular-nums">
      {formatDateTime(format, at, env.STORE_TIME_ZONE)}
    </time>
  );

  return (
    <section aria-labelledby="order-timeline-heading" className="flex flex-col gap-4">
      <h2 id="order-timeline-heading" className="font-display text-2xl text-foreground">
        {t("heading")}
      </h2>
      <ol data-slot="order-timeline" className="flex flex-col md:flex-row">
        {timeline.steps.map((step, index) => {
          const isLast = index === timeline.steps.length - 1 && !timeline.cancelled;
          return (
            <li
              key={step.status}
              data-state={step.state}
              data-step={step.status}
              aria-current={step.state === "current" ? "step" : undefined}
              className="relative flex gap-3 pb-6 md:flex-1 md:flex-col md:pb-0 md:pe-4"
            >
              {/* The connector to the next step: down the start edge on phones, across on wider screens. */}
              {!isLast ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute start-3.5 top-7 bottom-0 w-px md:start-7 md:end-0 md:top-3.5 md:bottom-auto md:h-px md:w-auto",
                    step.state === "done" ? "bg-primary" : "bg-border",
                  )}
                />
              ) : null}
              <StepMarker state={step.state} placed={placed} />
              <div className="flex flex-col gap-0.5 pt-0.5">
                <span
                  className={cn(
                    "font-medium",
                    step.state === "upcoming" ? "text-muted-foreground" : "text-foreground",
                  )}
                >
                  {t(STEP_KEY[step.status])}
                </span>
                <span className="sr-only">{t(STATE_KEY[step.state])}</span>
                {step.at ? time(step.at) : null}
              </div>
            </li>
          );
        })}
        {timeline.cancelled ? (
          <li data-state="cancelled" className="relative flex gap-3 md:flex-1 md:flex-col">
            <span
              aria-hidden="true"
              className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground"
            >
              <CircleXIcon strokeWidth={1.25} className="size-4" />
            </span>
            <div className="flex flex-col gap-0.5 pt-0.5">
              <span className="font-medium text-foreground">{t("cancelled")}</span>
              {timeline.cancelled.at ? time(timeline.cancelled.at) : null}
              {timeline.cancelled.by ? (
                <span data-slot="order-cancelled-by" className="text-sm text-muted-foreground">
                  {timeline.cancelled.by === "customer"
                    ? t("cancelledByYou")
                    : timeline.cancelled.by === "unpaid"
                      ? t("cancelledUnpaid")
                      : t("cancelledByStore")}
                </span>
              ) : null}
            </div>
          </li>
        ) : null}
      </ol>
    </section>
  );
}
