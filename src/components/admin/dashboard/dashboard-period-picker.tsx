import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { DashboardPeriod, DashboardRange, PeriodErrorKey } from "@/lib/admin/dashboard-period";
import { cn } from "@/lib/utils";
import { DashboardCustomRangeForm } from "./dashboard-custom-range-form";

/** The message key (`admin.dashboard.period.*`) that names each period. */
export const RANGE_LABEL_KEYS = {
  today: "today",
  "7d": "last7",
  "30d": "last30",
  custom: "custom",
} as const satisfies Record<DashboardRange, string>;

const RANGES = ["today", "7d", "30d", "custom"] as const satisfies readonly DashboardRange[];

/** The same pills as the customer list's sort links (specs/019 contracts/ui-customers.md). */
const PILL_CLASSES =
  "label-caps relative inline-flex min-h-11 items-center rounded-full border px-4 transition-[color,border-color,translate] duration-150 hover:-translate-y-px motion-reduce:hover:translate-y-0";

type PeriodPickerProps = {
  period: DashboardPeriod;
  error?: PeriodErrorKey;
  typed?: { from: string; to: string };
  today: string;
};

/**
 * Today, Last 7 days, Last 30 days and Custom (specs/022-admin-dashboard FR-003–FR-005, research
 * R8, contracts/ui.md "DashboardPeriodPicker"). The presets are links and the custom range a GET
 * form, so the period lives in the address and works without JavaScript.
 */
export async function DashboardPeriodPicker({ period, error, typed, today }: PeriodPickerProps) {
  const t = await getTranslations("admin.dashboard.period");
  const fields = typed ?? { from: period.from, to: period.to };

  return (
    <div
      data-slot="dashboard-period-picker"
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-6 xl:flex-row xl:items-end xl:justify-between"
    >
      <nav aria-label={t("groupLabel")}>
        <ul className="flex flex-wrap gap-2">
          {RANGES.map((range) => {
            const current = range === period.kind;
            const query = range === "custom" ? { range, from: period.from, to: period.to } : { range };
            return (
              <li key={range}>
                <Link
                  href={{ pathname: "/admin", query }}
                  aria-current={current ? "page" : undefined}
                  data-slot="dashboard-range"
                  data-range={range}
                  className={cn(
                    PILL_CLASSES,
                    current
                      ? "border-primary bg-secondary text-foreground"
                      : "border-border bg-card text-foreground hover:border-primary hover:text-primary",
                  )}
                >
                  {t(RANGE_LABEL_KEYS[range])}
                  <PendingLinkIndicator />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {/* Keyed by the shown dates, so the fields follow a preset chosen after a soft navigation. */}
      <DashboardCustomRangeForm
        key={`${fields.from}/${fields.to}/${error ?? ""}`}
        from={fields.from}
        to={fields.to}
        today={today}
        error={error}
      />
    </div>
  );
}
