"use client";

import { HeartIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useSyncExternalStore } from "react";
import { toggleWishlistAction } from "@/app/[locale]/wishlist/actions";
import { useCart } from "@/components/cart/cart-provider";
import { Button } from "@/components/ui/button";
import { Link, usePathname } from "@/i18n/navigation";
import { INITIAL_WISHLIST_ACTION_STATE, type WishlistActionState } from "@/lib/wishlist/action-state";
import { cn } from "@/lib/utils";
import { useWishlist } from "./wishlist-provider";

type WishlistHeartFormProps = {
  productSlug: string;
  productName: string;
  /** `card`: a round icon button over the photo. `page`: an outline button with visible text. */
  variant: "card" | "page";
  className?: string;
};

const subscribeNothing = () => () => {};

/**
 * The heart (specs/016-wishlist US1, FR-001–FR-007, research R3/R4, contracts/ui-wishlist.md).
 * A form passed straight to `useActionState`, so it works before hydration and without
 * JavaScript. It posts an explicit intent (`save` or `remove`), so a double press or a stale tab
 * can never flip the state the wrong way.
 *
 * After hydration the shown state comes from `WishlistProvider`, so every heart for a product
 * agrees. Before hydration, or without JavaScript, the server-rendered heart is an outline (the
 * static page doesn't know the visitor) and shows the result after a post (FR-006). Guests post
 * like anyone else; the action sends them to log in (FR-007).
 */
export function WishlistHeartForm({ productSlug, productName, variant, className }: WishlistHeartFormProps) {
  const t = useTranslations("wishlist");
  const locale = useLocale();
  const pathname = usePathname();
  const { isSaved, markSaved, markRemoved } = useWishlist();
  const { showNotice } = useCart();
  const [state, formAction, isPending] = useActionState<WishlistActionState, FormData>(
    toggleWishlistAction,
    INITIAL_WISHLIST_ACTION_STATE,
  );
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const handledNonce = useRef<string | undefined>(undefined);
  const returnToRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!hydrated || state.status === "idle" || handledNonce.current === state.nonce) return;
    handledNonce.current = state.nonce;
    if (state.status === "success") {
      if (state.saved) markSaved(productSlug);
      else markRemoved(productSlug);
      const name = state.productName ?? productName;
      showNotice({ kind: state.saved ? "wishlistSaved" : "wishlistRemoved", productName: name });
    } else if (state.error === "wishlistFull") {
      showNotice({ kind: "wishlistFull" });
    } else {
      showNotice({ kind: "wishlistError", error: state.error });
    }
  }, [hydrated, state, productSlug, productName, markSaved, markRemoved, showNotice]);

  const saved = hydrated ? isSaved(productSlug) : state.status === "success" ? state.saved : false;
  const label = t(saved ? "heart.remove" : "heart.save", { name: productName });

  const icon = (
    <HeartIcon
      aria-hidden="true"
      strokeWidth={1.25}
      className={cn(
        "size-5 shrink-0 transition-colors duration-150",
        saved ? "fill-current text-primary" : "fill-transparent text-foreground",
        isPending && "animate-pulse motion-reduce:animate-none",
      )}
    />
  );

  return (
    <form
      action={formAction}
      data-slot="wishlist-heart"
      data-variant={variant}
      data-saved={saved}
      onSubmit={() => {
        // The static render can't know the query (filters, sort, page): add it as the form is
        // sent, so a guest comes back to exactly this view after logging in (research R5).
        if (returnToRef.current) returnToRef.current.value = `${pathname}${window.location.search}`;
      }}
      className={cn(variant === "page" ? "flex flex-col gap-2" : "contents", className)}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="productSlug" value={productSlug} />
      <input type="hidden" name="intent" value={saved ? "remove" : "save"} />
      <input ref={returnToRef} type="hidden" name="returnTo" defaultValue={pathname} />
      {variant === "card" ? (
        // The form is `display: contents`, so this sits over the card's photo (the article is
        // `relative`) while the status line below joins the card's own column (research R4).
        <div className="absolute end-2 top-2 z-10">
          <button
            type="submit"
            aria-label={label}
            aria-pressed={saved}
            aria-busy={isPending || undefined}
            disabled={isPending}
            data-slot="wishlist-heart-button"
            className={cn(
              "inline-flex size-11 items-center justify-center rounded-full bg-card/80 shadow-sm backdrop-blur-sm",
              "transition-colors duration-150 hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              "disabled:cursor-wait",
            )}
          >
            {icon}
          </button>
        </div>
      ) : (
        <Button
          type="submit"
          variant="outline"
          size="lg"
          // No aria-label: the visible text is the name (axe label-content-name-mismatch), and
          // the product's name is the page heading right above.
          aria-pressed={saved}
          aria-busy={isPending || undefined}
          disabled={isPending}
          data-slot="wishlist-heart-button"
          className="min-w-48 flex-1 sm:flex-none"
        >
          {icon}
          {t(saved ? "heart.savedLabel" : "heart.saveLabel")}
        </Button>
      )}
      {!hydrated && state.status !== "idle" ? (
        <p
          role="status"
          data-slot="wishlist-heart-status"
          className={cn(
            "text-sm leading-6",
            variant === "card" && "order-last",
            state.status === "error" ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {state.status === "error"
            ? t(`errors.${state.error}`)
            : t(state.saved ? "status.saved" : "status.removed", { name: state.productName ?? productName })}{" "}
          {state.status === "success" && state.saved ? (
            <Link href="/wishlist" className="font-medium text-primary underline underline-offset-4">
              {t("status.viewWishlist")}
            </Link>
          ) : null}
        </p>
      ) : null}
    </form>
  );
}
