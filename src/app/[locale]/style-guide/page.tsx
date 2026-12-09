import { ChevronRightIcon, InfoIcon, CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { OfflineNotice } from "@/components/connection/offline-notice";
import { OfflineSubmitToast } from "@/components/connection/offline-submit-toast";
import { Spinner } from "@/components/auth/spinner";
import { FlowerInfo } from "@/components/catalog/flower-info";
import { ListingPagination } from "@/components/catalog/listing-pagination";
import { ListingSort } from "@/components/catalog/listing-sort";
import { ProductGallery } from "@/components/catalog/product-gallery";
import { ColorSwatch as ProductColorSwatch } from "@/components/catalog/color-swatch";
import { Price } from "@/components/catalog/price";
import { ProductCard } from "@/components/catalog/product-card";
import { SprigMark } from "@/components/brand/botanical-marks";
import { SiteLogo } from "@/components/brand/site-logo";
import { TwinWord } from "@/components/brand/twin-word";
import { OCCASION_PHOTO_ALT_KEYS, OCCASION_PHOTOS } from "@/components/occasions/occasion-photos";
import { ColorSwatch } from "@/components/style-guide/color-swatch";
import {
  StyleGuideSection,
  StyleGuideSubheading,
} from "@/components/style-guide/style-guide-section";
import { CheckoutSteps } from "@/components/checkout/checkout-steps";
import { DeliveryCharges } from "@/components/checkout/delivery-charges";
import { OrderLimitNotice } from "@/components/checkout/order-limit-notice";
import { OrderSummary } from "@/components/checkout/order-summary";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { CartSample } from "@/components/style-guide/cart-sample";
import { CheckoutSample } from "@/components/style-guide/checkout-sample";
import { DashboardSample } from "@/components/style-guide/dashboard-sample";
import { DialogSample } from "@/components/style-guide/dialog-sample";
import { GoogleLoginSample } from "@/components/style-guide/google-login-sample";
import { SheetSample } from "@/components/style-guide/sheet-sample";
import { StockBadge } from "@/components/catalog/stock-badge";
import { ToastProvider, ToastViewport } from "@/components/ui/toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { COLOR_KEYS } from "@/lib/catalog/colors";
import { OCCASION_SLUGS } from "@/lib/catalog/occasions";
import { localizeFlowerInfo, localizeProductCard } from "@/lib/catalog/localize";
import { paginate } from "@/lib/catalog/pagination";
import { EMPTY_QUERY } from "@/lib/catalog/shop-query";
import {
  COLOR_TOKEN_GROUPS,
  COLOR_TOKENS,
  RADIUS_SCALE,
  SPACING_SCALE,
  TYPE_SCALE,
} from "@/lib/design-tokens";
import { HOME_HERO } from "@/lib/home-hero";
import { buildPageMetadata } from "@/lib/page-metadata";
import { PRODUCT_SEEDS } from "../../../../prisma/seed-data/products";

type PageProps = { params: Promise<{ locale: string }> };

const BUTTON_VARIANTS = ["default", "secondary", "outline", "ghost", "link", "destructive"] as const;
const BUTTON_SIZES = ["sm", "default", "lg"] as const;
/**
 * Sample products for the catalog pieces: static seed data, so this page reads no database. The
 * second one is shown out of stock (specs/011-product-inventory tasks T027).
 */
/** The first sample has three published reviews (4.3), the second none (specs/017-product-reviews). */
const SAMPLE_PRODUCTS = PRODUCT_SEEDS.slice(0, 2).map((product, index) => ({
  ...product,
  stock: index === 1 ? 0 : 20,
  ratingCount: index === 0 ? 3 : 0,
  ratingSum: index === 0 ? 13 : 0,
}));
const CART_SAMPLE = PRODUCT_SEEDS.find((product) => product.slug === "blush-rose-posy") ?? PRODUCT_SEEDS[0];

const FIELD_STATES = ["default", "focused", "error", "disabled"] as const;
/** A static listing state for the sort and page links: page 5 of 10, sorted by price. */
const LISTING_QUERY = { ...EMPTY_QUERY, sort: "price-asc" as const };
const LISTING_WINDOW = paginate(240, 5);
/** Looks like the real `:focus-visible` ring, so the focused state can be shown statically. */
const FOCUS_DEMO_CLASSES =
  "border-primary shadow-[0_0_0_4px_rgb(162_74_91/0.15)] outline-2 outline-offset-2 outline-ring";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "styleGuide" });
  // Reference page for the team: reachable by link, kept out of search and navigation (FR-022).
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/style-guide",
    noIndex: true,
  });
}

/**
 * The design system on one page (specs/003-design-system US3, FR-021): colors, typefaces and
 * type scale in both scripts, spacing and radius, buttons, fields, alerts, cards, the
 * logo, occasion photos, the listing sort, page links and product gallery (specs/010), and the
 * cart and checkout pieces.
 */
export default async function StyleGuidePage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "styleGuide" });
  const tCart = await getTranslations({ locale, namespace: "cart" });
  const tOccasions = await getTranslations({ locale, namespace: "occasions" });
  const tColors = await getTranslations({ locale, namespace: "catalog.colors" });
  const tHero = await getTranslations({ locale, namespace: "home.hero" });
  const tDate = await getTranslations({ locale, namespace: "checkout.date" });
  // The twin word sample is the store name in Arabic (brand round 2026-11-27).
  const tArabicCommon = await getTranslations({ locale: "ar", namespace: "common" });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      <header className="py-14 sm:py-20">
        <h1 className="text-5xl leading-tight text-foreground sm:text-6xl">{t("title")}</h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground">{t("intro")}</p>
      </header>

      <StyleGuideSection id="colors" title={t("sections.colors")}>
        {COLOR_TOKEN_GROUPS.map((group) => (
          <div key={group}>
            <StyleGuideSubheading>{t(`colorGroups.${group}`)}</StyleGuideSubheading>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              {COLOR_TOKENS.filter((token) => token.group === group).map((token) => (
                <ColorSwatch
                  key={token.name}
                  label={t(`colors.${token.labelKey}`)}
                  token={token.name}
                  hex={token.hex}
                />
              ))}
            </div>
          </div>
        ))}
      </StyleGuideSection>

      <StyleGuideSection id="typography" title={t("sections.typography")}>
        <div>
          <StyleGuideSubheading>{t("typefaces")}</StyleGuideSubheading>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["latin", "arabic"] as const).map((script) => {
              const lang = script === "latin" ? "en" : "ar";
              const display = script === "latin" ? "displayLatin" : "displayArabic";
              const body = script === "latin" ? "bodyLatin" : "bodyArabic";
              return (
                <Card key={script} className="gap-4 px-6">
                  <p className="text-sm font-medium text-muted-foreground">{t(`scripts.${script}`)}</p>
                  <div lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="flex flex-col gap-4 text-start">
                    <div>
                      <p dir="ltr" className="text-start text-xs text-muted-foreground">
                        {t("fontLabel", { role: t("fontRoles.display"), font: t(`fonts.${display}`) })}
                      </p>
                      <p className="mt-1 font-display text-4xl leading-snug">{t(`samples.${script}`)}</p>
                    </div>
                    {script === "latin" ? (
                      <div>
                        <p dir="ltr" className="text-start text-xs text-muted-foreground">
                          {t("fontLabel", { role: t("fontRoles.twin"), font: t("fonts.displayLatin") })}
                        </p>
                        <TwinWord text={tArabicCommon("logoWord")} locale="ar" className="mt-1 text-6xl" />
                      </div>
                    ) : null}
                    <div>
                      <p dir="ltr" className="text-start text-xs text-muted-foreground">
                        {t("fontLabel", { role: t("fontRoles.body"), font: t(`fonts.${body}`) })}
                      </p>
                      <p className="mt-1 font-sans text-lg leading-relaxed">{t(`samples.${script}`)}</p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
        <div>
          <StyleGuideSubheading>{t("typeScale")}</StyleGuideSubheading>
          <ul className="flex flex-col divide-y divide-border">
            {TYPE_SCALE.map((step) => (
              <li key={step.key} className="grid gap-2 py-4 md:grid-cols-[10rem_1fr_1fr] md:items-baseline">
                <span className="text-sm text-muted-foreground">{t(`type.${step.key}`)}</span>
                <span lang="en" dir="ltr" className={`text-start break-words ${step.className}`}>
                  {t("samples.latin")}
                </span>
                <span lang="ar" dir="rtl" className={`text-start break-words ${step.className}`}>
                  {t("samples.arabic")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </StyleGuideSection>

      <StyleGuideSection id="spacing" title={t("sections.spacing")}>
        <div>
          <StyleGuideSubheading>{t("spacingScale")}</StyleGuideSubheading>
          <ul className="flex flex-col gap-3">
            {SPACING_SCALE.map((step) => (
              <li key={step.step} className="flex items-center gap-4">
                <span className={`h-4 shrink-0 rounded-sm bg-primary/70 ${step.className}`} />
                <span dir="ltr" className="text-sm text-muted-foreground">
                  {t("spacingValue", { step: String(step.step), px: String(step.px) })}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <StyleGuideSubheading>{t("radiusScale")}</StyleGuideSubheading>
          <ul className="flex flex-wrap gap-4">
            {RADIUS_SCALE.map((step) => (
              <li key={step.key} className="flex flex-col items-center gap-2">
                <span className={`size-20 border border-primary/40 bg-secondary ${step.className}`} />
                <span className="text-sm text-muted-foreground">{t(`radius.${step.key}`)}</span>
              </li>
            ))}
          </ul>
        </div>
      </StyleGuideSection>

      <StyleGuideSection id="buttons" title={t("sections.buttons")}>
        <div>
          <StyleGuideSubheading>{t("variantsHeading")}</StyleGuideSubheading>
          <div className="flex flex-wrap items-center gap-3">
            {BUTTON_VARIANTS.map((variant) => (
              <Button key={variant} variant={variant}>
                {t(`buttonVariants.${variant}`)}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <StyleGuideSubheading>{t("sizesHeading")}</StyleGuideSubheading>
          <div className="flex flex-wrap items-center gap-3">
            {BUTTON_SIZES.map((size) => (
              <Button key={size} size={size}>
                {t(`buttonSizes.${size}`)}
              </Button>
            ))}
            <Button size="icon" variant="outline" aria-label={t("iconButton")}>
              <ChevronRightIcon aria-hidden="true" className="rtl:-scale-x-100" />
            </Button>
          </div>
        </div>
        <div>
          <StyleGuideSubheading>{t("statesHeading")}</StyleGuideSubheading>
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled>{t("buttonStates.disabled")}</Button>
            <Button disabled aria-busy="true">
              <Spinner />
              <span>{t("buttonStates.loading")}</span>
            </Button>
            <Button asChild variant="outline">
              <Link href="/shop">{t("sampleButton")}</Link>
            </Button>
          </div>
        </div>
        <div>
          <StyleGuideSubheading>{t("textLinks.heading")}</StyleGuideSubheading>
          <div className="flex flex-col gap-2">
            <Link href="/shop" className="text-link">
              {t("textLinks.action")}
            </Link>
            <p className="text-foreground">
              {t.rich("textLinks.sentence", {
                link: (chunks) => (
                  <Link href="/cart" className="text-link-inline">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          </div>
        </div>
      </StyleGuideSection>

      <StyleGuideSection id="fields" title={t("sections.fields")}>
        <div className="grid gap-6 sm:grid-cols-2">
          {FIELD_STATES.map((state) => {
            const id = `style-guide-field-${state}`;
            const isError = state === "error";
            return (
              <div key={state} className="flex flex-col gap-2">
                <p className="text-xs font-semibold text-muted-foreground">{t(`fieldStates.${state}`)}</p>
                <Label htmlFor={id} className="text-base">
                  {t("fieldLabel")}
                </Label>
                <Input
                  id={id}
                  type="email"
                  dir="ltr"
                  placeholder={t("fieldPlaceholder")}
                  disabled={state === "disabled"}
                  aria-invalid={isError ? true : undefined}
                  aria-describedby={`${id}-help`}
                  className={state === "focused" ? FOCUS_DEMO_CLASSES : undefined}
                />
                <p
                  id={`${id}-help`}
                  className={isError ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}
                >
                  {isError ? t("fieldError") : t("fieldHint")}
                </p>
              </div>
            );
          })}
        </div>
      </StyleGuideSection>

      <StyleGuideSection id="google-login" title={t("sections.googleLogin")}>
        <GoogleLoginSample />
      </StyleGuideSection>

      <StyleGuideSection id="alerts" title={t("sections.alerts")}>
        <div className="grid gap-4 md:grid-cols-3">
          <Alert>
            <InfoIcon aria-hidden="true" />
            <AlertTitle>{t("alertSamples.defaultTitle")}</AlertTitle>
            <AlertDescription className="text-muted-foreground">{t("alertSamples.defaultBody")}</AlertDescription>
          </Alert>
          <Alert variant="destructive">
            <CircleAlertIcon aria-hidden="true" />
            <AlertTitle>{t("alertSamples.destructiveTitle")}</AlertTitle>
            <AlertDescription>{t("alertSamples.destructiveBody")}</AlertDescription>
          </Alert>
          <Alert variant="success">
            <CircleCheckIcon aria-hidden="true" />
            <AlertTitle>{t("alertSamples.successTitle")}</AlertTitle>
            <AlertDescription>{t("alertSamples.successBody")}</AlertDescription>
          </Alert>
        </div>
      </StyleGuideSection>

      <StyleGuideSection id="connection" title={t("sections.connection")}>
        <div className="flex max-w-md flex-col gap-3">
          <StyleGuideSubheading>{t("connectionSamples.toast")}</StyleGuideSubheading>
          {/* Its own provider and an in-page viewport, so the sample sits here instead of the corner. */}
          <ToastProvider>
            <OfflineSubmitToast preview />
            <ToastViewport data-slot="offline-toast-sample" className="static inset-auto max-h-none sm:w-96" />
          </ToastProvider>
        </div>
        <div className="flex flex-col gap-3">
          <StyleGuideSubheading>{t("connectionSamples.notice")}</StyleGuideSubheading>
          <OfflineNotice preview />
        </div>
      </StyleGuideSection>

      <StyleGuideSection id="cards" title={t("sections.cards")}>
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("cardSamples.title")}</CardTitle>
              <CardDescription>{t("cardSamples.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="leading-relaxed">{t("cardSamples.body")}</p>
            </CardContent>
            <CardFooter>
              <Button asChild>
                <Link href="/shop">{t("sampleButton")}</Link>
              </Button>
            </CardFooter>
          </Card>
          <Card className="pt-0 sm:pt-0">
            <div className="relative aspect-[16/9] overflow-hidden">
              <Image
                src={HOME_HERO.image}
                alt={tHero("alt")}
                fill
                sizes="(min-width: 768px) 36rem, 100vw"
                className="object-cover"
              />
            </div>
            <CardHeader>
              <CardTitle>{t("cardSamples.photoTitle")}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="leading-relaxed text-muted-foreground">{t("cardSamples.photoBody")}</p>
            </CardContent>
          </Card>
        </div>
      </StyleGuideSection>

      <StyleGuideSection id="product-card" title={t("sections.productCard")}>
        <ul className="grid max-w-xl grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6">
          {SAMPLE_PRODUCTS.map((product) => (
            <li key={product.slug} className="min-w-0">
              <ProductCard product={localizeProductCard(product, locale)} />
            </li>
          ))}
        </ul>
      </StyleGuideSection>

      {/* specs/011-product-inventory contracts/ui-stock.md */}
      <StyleGuideSection id="stock" title={t("sections.stock")}>
        <StyleGuideSubheading>{t("stockSample.badgesNote")}</StyleGuideSubheading>
        <div className="flex flex-wrap items-center gap-3">
          <StockBadge />
          <Badge variant="warning">{t("stockSample.low")}</Badge>
          <Badge variant="destructive-outline">{t("stockSample.out")}</Badge>
        </div>
        <StyleGuideSubheading>{t("stockSample.alertNote")}</StyleGuideSubheading>
        <Alert variant="warning" className="max-w-xl">
          <AlertDescription>{tCart("summary.needsAttention")}</AlertDescription>
        </Alert>
        <p className="text-muted-foreground">{t("stockSample.cardNote")}</p>
      </StyleGuideSection>

      <StyleGuideSection id="listing" title={t("sections.listing")}>
        <div className="flex flex-col gap-8">
          <ListingSort query={LISTING_QUERY} basePath="/shop" idPrefix="style-guide" />
          <ListingPagination basePath="/shop" query={LISTING_QUERY} window={LISTING_WINDOW} />
          <div className="max-w-md">
            {/* Its own morph name: the same product's card is on this page too. */}
            <ProductGallery
              productSlug="style-guide-sample"
              images={SAMPLE_PRODUCTS[0].images.map((image) => ({
                path: image.path,
                alt: locale === "ar" ? image.altAr : image.altEn,
              }))}
            />
          </div>
        </div>
      </StyleGuideSection>

      <StyleGuideSection id="flower-facts" title={t("sections.flowerInfo")}>
        <FlowerInfo info={localizeFlowerInfo(SAMPLE_PRODUCTS[0], locale)} />
      </StyleGuideSection>

      <StyleGuideSection id="brand" title={t("sections.brand")}>
        <div className="flex flex-col items-center gap-10 rounded-lg border border-border bg-muted px-6 py-10 sm:flex-row sm:justify-around">
          <SiteLogo variant="stacked" />
          <SiteLogo variant="inline" />
          <SprigMark className="w-48 text-leaf" />
        </div>
        <p className="mt-4 text-muted-foreground">{t("brandNote")}</p>
        <StyleGuideSubheading>{t("occasionPhotos")}</StyleGuideSubheading>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {OCCASION_SLUGS.map((slug) => (
            <li key={slug} className="relative aspect-[4/5] overflow-hidden rounded-sm bg-muted">
              <Image
                src={OCCASION_PHOTOS[slug]}
                alt={tOccasions(`photoAlt.${OCCASION_PHOTO_ALT_KEYS[slug]}`)}
                fill
                sizes="(min-width: 640px) 25vw, 50vw"
                className="object-cover"
              />
            </li>
          ))}
        </ul>
      </StyleGuideSection>

      <StyleGuideSection id="product-colors" title={t("sections.productColors")}>
        <ul className="flex flex-wrap gap-x-6 gap-y-3">
          {COLOR_KEYS.map((color) => (
            <li key={color} className="flex items-center gap-2 text-foreground">
              <ProductColorSwatch color={color} />
              <span>{tColors(color)}</span>
            </li>
          ))}
        </ul>
      </StyleGuideSection>

      <StyleGuideSection id="sheet" title={t("sections.sheet")}>
        <SheetSample
          openLabel={t("sheetSample.open")}
          closeLabel={t("sheetSample.close")}
          title={t("sheetSample.title")}
          body={t("sheetSample.body")}
          actionLabel={t("sheetSample.action")}
        />
      </StyleGuideSection>

      <StyleGuideSection id="dialog" title={t("sections.dialog")}>
        <DialogSample
          openLabel={t("dialogSample.open")}
          closeLabel={t("dialogSample.close")}
          title={t("dialogSample.title")}
          body={t("dialogSample.body")}
        />
      </StyleGuideSection>

      <StyleGuideSection id="cart" title={t("sections.cart")}>
        <CartSample
          productName={t("cartSample.productName")}
          toastLabel={t("cartSample.toast")}
          errorLabel={t("cartSample.error")}
        />
        <StyleGuideSubheading>{t("cartSample.lineNote")}</StyleGuideSubheading>
        {/* A look-alike of a cart line with sample data; the real one posts Server Actions. */}
        <div className="flex max-w-xl gap-4 border-y border-border py-5">
          <div className="relative aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-sm bg-muted sm:w-24">
            <Image
              src={CART_SAMPLE.images[0].path}
              alt={locale === "ar" ? CART_SAMPLE.images[0].altAr : CART_SAMPLE.images[0].altEn}
              fill
              sizes="96px"
              className="object-cover"
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-6 gap-y-2">
            <div className="flex flex-col gap-1">
              <p className="font-display text-xl text-foreground">{t("cartSample.productName")}</p>
              <Price amountMinor={CART_SAMPLE.priceMinor} className="text-sm text-muted-foreground" />
            </div>
            <Price amountMinor={CART_SAMPLE.priceMinor * 2} className="text-lg text-foreground" />
          </div>
        </div>
      </StyleGuideSection>

      <StyleGuideSection id="checkout" title={t("sections.checkout")}>
        <CheckoutSteps current="review" />
        <CheckoutSample
          openCalendarLabel={t("checkoutSample.openCalendar")}
          calendarLabels={{
            grid: tDate("calendarLabel"),
            previousMonth: tDate("previousMonth"),
            nextMonth: tDate("nextMonth"),
          }}
          giftMessage={t("checkoutSample.giftMessage")}
        />
        <StyleGuideSubheading>{t("checkoutSample.statusNote")}</StyleGuideSubheading>
        <div className="flex flex-wrap gap-3">
          <OrderStatusBadge status="PENDING" />
          <OrderStatusBadge status="PREPARING" />
          <OrderStatusBadge status="OUT_FOR_DELIVERY" />
          <OrderStatusBadge status="DELIVERED" />
          <OrderStatusBadge status="CANCELLED" />
        </div>
        <div className="max-w-xl">
          <OrderLimitNotice kind="pendingLimit" />
        </div>
        {/* A zero fee reads "Free delivery" (specs/012-delivery-slots-fee FR-012). */}
        <div className="max-w-sm">
          <DeliveryCharges
            totals={{ subtotalMinor: CART_SAMPLE.priceMinor, discountMinor: 0, deliveryFeeMinor: 0, totalMinor: CART_SAMPLE.priceMinor }}
            totalSlot="style-guide-total"
          />
        </div>
        <StyleGuideSubheading>{t("checkoutSample.summaryNote")}</StyleGuideSubheading>
        {/* Sample props only: the real summary reads the customer's draft and cart. */}
        <div className="max-w-3xl">
          <OrderSummary
            cart={{
              lines: [
                {
                  slug: CART_SAMPLE.slug,
                  name: t("cartSample.productName"),
                  mainImage: {
                    path: CART_SAMPLE.images[0].path,
                    alt: locale === "ar" ? CART_SAMPLE.images[0].altAr : CART_SAMPLE.images[0].altEn,
                  },
                  unitPriceMinor: CART_SAMPLE.priceMinor,
                  quantity: 2,
                  lineTotalMinor: CART_SAMPLE.priceMinor * 2,
                  availability: { kind: "ok" },
                },
              ],
              totalMinor: CART_SAMPLE.priceMinor * 2,
            }}
            totals={{
              subtotalMinor: CART_SAMPLE.priceMinor * 2,
              discountMinor: 0,
              deliveryFeeMinor: 1500,
              totalMinor: CART_SAMPLE.priceMinor * 2 + 1500,
            }}
            details={{
              recipientName: t("checkoutSample.recipientName"),
              recipientPhone: "+966501234567",
              recipientIsBuyer: false,
              addressStreet: t("checkoutSample.street"),
              addressArea: t("checkoutSample.area"),
              addressCity: t("checkoutSample.city"),
              addressNotes: null,
              deliveryDate: "2026-12-24",
              slot: { key: "AFTERNOON", startMinute: 720, endMinute: 960 },
              giftMessage: t("checkoutSample.giftMessage"),
            }}
          />
        </div>
      </StyleGuideSection>

      {/* specs/022-admin-dashboard contracts/ui.md */}
      <StyleGuideSection id="dashboard" title={t("sections.dashboard")}>
        <DashboardSample locale={locale} />
      </StyleGuideSection>
    </div>
  );
}
