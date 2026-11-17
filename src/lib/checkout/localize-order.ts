import type { AppLocale } from "@/i18n/routing";
import { lineTotalMinor } from "@/lib/cart/cart-rules";
import { utcDateToIsoDate, type IsoDate } from "./delivery-date";
import { formatOrderNumber } from "./order-rules";

/**
 * Turns stored orders into one-language views (specs/007-checkout data-model.md "Read models").
 * The only order code that reads `nameEn`/`nameAr` and image alt texts, with no fallback to the
 * other language. Structural input types, so this file has no server-only import.
 */

export type OrderStatusValue = "PENDING" | "DELIVERED" | "CANCELLED";

type OrderRowInput = {
  orderNumber: string;
  status: OrderStatusValue;
  currency: string;
  totalMinor: number;
  recipientName: string;
  recipientPhone: string;
  recipientIsBuyer: boolean;
  addressStreet: string;
  addressArea: string;
  addressCity: string;
  addressNotes: string | null;
  deliveryDate: Date;
  giftMessage: string | null;
  placedAt: Date;
  items: readonly {
    nameEn: string;
    nameAr: string;
    unitPriceMinor: number;
    quantity: number;
    product: { images: readonly { path: string; altEn: string; altAr: string }[] } | null;
  }[];
};

export type OrderLineView = {
  name: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  /** Null when the product has been deleted or has no photo. */
  mainImage: { path: string; alt: string } | null;
};

export type OrderView = {
  orderNumber: string;
  /** Grouped for display: `K7MQ-4T9D`. */
  displayNumber: string;
  status: OrderStatusValue;
  currency: string;
  totalMinor: number;
  placedAt: Date;
  deliveryDate: IsoDate;
  recipientName: string;
  recipientPhone: string;
  recipientIsBuyer: boolean;
  address: { street: string; area: string; city: string; notes: string | null };
  giftMessage: string | null;
  lines: OrderLineView[];
};

export type OrderListItem = {
  orderNumber: string;
  displayNumber: string;
  status: OrderStatusValue;
  currency: string;
  totalMinor: number;
  placedAt: Date;
  deliveryDate: IsoDate;
};

export function localizeOrder(row: OrderRowInput, locale: AppLocale): OrderView {
  return {
    orderNumber: row.orderNumber,
    displayNumber: formatOrderNumber(row.orderNumber),
    status: row.status,
    currency: row.currency,
    totalMinor: row.totalMinor,
    placedAt: row.placedAt,
    deliveryDate: utcDateToIsoDate(row.deliveryDate),
    recipientName: row.recipientName,
    recipientPhone: row.recipientPhone,
    recipientIsBuyer: row.recipientIsBuyer,
    address: { street: row.addressStreet, area: row.addressArea, city: row.addressCity, notes: row.addressNotes },
    giftMessage: row.giftMessage,
    lines: row.items.map((item) => {
      const image = item.product?.images[0];
      return {
        name: locale === "ar" ? item.nameAr : item.nameEn,
        quantity: item.quantity,
        unitPriceMinor: item.unitPriceMinor,
        lineTotalMinor: lineTotalMinor(item.unitPriceMinor, item.quantity),
        mainImage: image ? { path: image.path, alt: locale === "ar" ? image.altAr : image.altEn } : null,
      };
    }),
  };
}

export function localizeOrderListItem(row: {
  orderNumber: string;
  status: OrderStatusValue;
  currency: string;
  totalMinor: number;
  placedAt: Date;
  deliveryDate: Date;
}): OrderListItem {
  return {
    orderNumber: row.orderNumber,
    displayNumber: formatOrderNumber(row.orderNumber),
    status: row.status,
    currency: row.currency,
    totalMinor: row.totalMinor,
    placedAt: row.placedAt,
    deliveryDate: utcDateToIsoDate(row.deliveryDate),
  };
}
