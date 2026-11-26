import { BanknoteIcon, CoinsIcon, ReceiptTextIcon, UserRoundPlusIcon, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import { Card } from "@/components/ui/card";
import type { SalesSummary } from "@/lib/admin/dashboard-store";
import { formatCount } from "@/lib/locale-format";

/*
 * Admin dashboard look (specs/022-admin-dashboard task T014; design-taste-frontend and dataviz
 * skills, inside the design system in CLAUDE.md, which wins over them):
 * - One card style for every dashboard piece: the shared `Card` (white petal surface, border,
 *   `shadow-soft`, `rounded-lg`); no new colors, fonts or imagery.
 * - Stat tiles (dataviz "stat tile"): an icon in the same soft circle as the section tiles below,
 *   a `label-caps` label in the muted ink, the figure in `font-display` (Instrument Serif / El
 *   Messiri), exact rather than compacted, since staff reconcile these amounts. Text never wears
 *   the data color.
 * - Grid: one column on small phones so long amounts stay whole, two from `sm`, four from `lg`
 *   (contracts/ui.md said two on phones; at 320 px a two-column money figure would break).
 * - The chart: one series in `--primary` (passes the dataviz validator on the card surface),
 *   bars at most 24 px with a 4 px rounded data end on the baseline, a 2 px gap, hairline solid
 *   gridlines in `--border`, only the busiest day labelled, every value on hover and in the table.
 * - Motion: linked rows and pills answer the pointer in 150–200 ms; nothing fades in on scroll;
 *   everything rests under reduced motion.
 */

type SummaryCardsProps = { summary: SalesSummary; newCustomers: number };

type CardKey = "totalSales" | "paidOrders" | "averageOrder" | "newCustomers";

/** The four figures for the period (FR-008–FR-011, contracts/ui.md "DashboardSummaryCards"). */
export async function DashboardSummaryCards({ summary, newCustomers }: SummaryCardsProps) {
  const t = await getTranslations("admin.dashboard.cards");
  const format = await getFormatter();
  const cards: { key: CardKey; icon: LucideIcon; value: ReactNode; hint?: string }[] = [
    { key: "totalSales", icon: BanknoteIcon, value: <Price amountMinor={summary.salesMinor} /> },
    { key: "paidOrders", icon: ReceiptTextIcon, value: formatCount(format, summary.paidOrders), hint: t("paidOrdersHint") },
    { key: "averageOrder", icon: CoinsIcon, value: <Price amountMinor={summary.averageMinor} /> },
    { key: "newCustomers", icon: UserRoundPlusIcon, value: formatCount(format, newCustomers) },
  ];

  return (
    <section aria-label={t("label")} data-slot="dashboard-summary">
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ key, icon: Icon, value, hint }) => (
          <li key={key} className="min-w-0">
            <Card data-slot="dashboard-card" data-card={key} className="h-full gap-3 p-5 sm:p-6">
              {/* Room for a two-line label, so the four figures line up in a row (T037). */}
              <div className="flex min-h-11 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                  <Icon aria-hidden="true" strokeWidth={1.25} className="size-[1.125rem]" />
                </span>
                <p className="label-caps min-w-0 text-muted-foreground">{t(key)}</p>
              </div>
              <p
                data-slot="dashboard-card-value"
                className="font-display text-3xl leading-tight tabular-nums text-foreground [overflow-wrap:anywhere] sm:text-4xl"
              >
                {value}
              </p>
              {hint ? <p className="text-sm leading-relaxed text-muted-foreground">{hint}</p> : null}
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
