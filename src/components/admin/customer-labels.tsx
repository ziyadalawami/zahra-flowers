import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";

type CustomerLabelsProps = { isAdmin: boolean; emailVerified: boolean };

/** "Staff" and "Not verified" labels (specs/019-admin-customers-formatting FR-007, research R6). */
export async function CustomerLabels({ isAdmin, emailVerified }: CustomerLabelsProps) {
  if (!isAdmin && emailVerified) return null;
  const t = await getTranslations("admin.customers.labels");
  return (
    <span data-slot="customer-labels" className="inline-flex flex-wrap gap-1">
      {isAdmin ? <Badge variant="muted">{t("staff")}</Badge> : null}
      {emailVerified ? null : <Badge variant="warning">{t("unverified")}</Badge>}
    </span>
  );
}
