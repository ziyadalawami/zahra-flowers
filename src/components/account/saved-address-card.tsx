import { getTranslations } from "next-intl/server";
import type { SavedAddress } from "../../../generated/prisma/client";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { DeleteAddressForm } from "./delete-address-form";
import { SetDefaultForm } from "./set-default-form";

/** The name that identifies an address: its label, or the recipient when it has none. */
export function addressDisplayName(address: Pick<SavedAddress, "label" | "recipientName">): string {
  return address.label ?? address.recipientName;
}

/**
 * One saved address in the list (specs/009-user-profile FR-013, contracts/ui-account.md
 * "SavedAddressCard"). Text the customer typed keeps its own direction (`dir="auto"`); the phone
 * is digits, so always left to right.
 */
export async function SavedAddressCard({ address }: { address: SavedAddress }) {
  const t = await getTranslations("account.addresses");
  const name = addressDisplayName(address);

  return (
    <li
      data-slot="saved-address"
      data-default={address.isDefault ? "true" : undefined}
      className="flex flex-col gap-4 rounded-md border border-border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <h3 dir="auto" className="font-display text-xl text-foreground break-words">
          {name}
        </h3>
        {address.isDefault ? (
          <span className="label-caps rounded-sm bg-secondary px-2 py-1 text-xs text-secondary-foreground">{t("default")}</span>
        ) : null}
      </div>
      <div className="flex flex-col gap-1 text-foreground">
        {address.label ? (
          <span dir="auto" className="break-words">
            {address.recipientName}
          </span>
        ) : null}
        <span dir="ltr" className="text-start">
          {address.recipientPhone}
        </span>
        <span dir="auto" className="break-words">
          {address.addressStreet}
        </span>
        <span dir="auto" className="break-words">
          {t("areaCity", { area: address.addressArea, city: address.addressCity })}
        </span>
        {address.addressNotes ? (
          <span dir="auto" className="whitespace-pre-line break-words text-muted-foreground">
            {address.addressNotes}
          </span>
        ) : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start">
        <Link
          href={`/account/addresses/${address.id}`}
          aria-label={t("editLabel", { name })}
          className="label-caps relative inline-flex min-h-11 items-center justify-center rounded-sm border border-primary/50 px-6 text-primary transition-colors duration-150 hover:border-primary hover:bg-primary hover:text-primary-foreground"
        >
          {t("edit")}
          <PendingLinkIndicator />
        </Link>
        {address.isDefault ? null : <SetDefaultForm addressId={address.id} name={name} />}
        <DeleteAddressForm addressId={address.id} name={name} />
      </div>
    </li>
  );
}
