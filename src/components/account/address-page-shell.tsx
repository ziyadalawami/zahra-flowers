import { ArrowLeftIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";

/** The add and edit address pages' frame: a link back, the heading and a short description. */
export async function AddressPageShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const t = await getTranslations("account.addressForm");
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <Link
        href="/account#addresses"
        className="relative inline-flex min-h-11 items-center gap-2 self-start font-medium text-primary underline-offset-4 hover:underline"
      >
        <ArrowLeftIcon strokeWidth={1.25} className="size-5 rtl:-scale-x-100" aria-hidden="true" />
        {t("back")}
        <PendingLinkIndicator />
      </Link>
      <div className="flex flex-col gap-3">
        <h1 className="text-4xl leading-tight text-foreground sm:text-5xl">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}
