import type { AppLocale } from "@/i18n/routing";
import { lineTotalMinor } from "@/lib/cart/cart-rules";
import { utcDateToIsoDate, type IsoDate } from "./delivery-date";
import type { DeliverySlotKeyValue } from "./delivery-slots";
import { formatOrderNumber } from "./order-rules";
import { buildOrderTimeline, type OrderStatusValue, type OrderTimeline, type RecordedStatusChange } from "./order-status";

/**
 * Turns stored orders into one-language views (specs/007-checkout data-model.md "Read models").
 * The only order code that reads `nameEn`/`nameAr` and image alt texts, with no fallback to the
 * other language. Structural input types, so this file has no server-only import.
 */

/** The slot an order was booked in, with the times copied at placement (012 research R10). */
export type OrderSlotView = { key: DeliverySlotKeyValue; startMinute: number; endMinute: number };

type OrderSlotColumns = {
  deliverySlot: DeliverySlotKeyValue | null;
  slotStartMinute: number | null;
  slotEndMinute: number | null;
};

/** The order's slot, or null for orders from before 012 (CHECK orders_slot_complete). */
export function orderSlot(row: OrderSlotColumns): OrderSlotView | null {
  if (row.deliverySlot === null || row.slotStartMinute === null || row.slotEndMinute === null) return null;
  return { key: row.deliverySlot, startMinute: row.slotStartMinute, endMinute: row.slotEndMinute };
}

type OrderRowInput = OrderSlotColumns & {
  orderNumber: string;
  status: OrderStatusValue;
  currency: string;
  totalMinor: number;
  subtotalMinor: number;
  deliveryFeeMinor: number;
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
  subtotalMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  placedAt: Date;
  deliveryDate: IsoDate;
  slot: OrderSlotView | null;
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
  slot: OrderSlotView | null;
};

export function localizeOrder(row: OrderRowInput, locale: AppLocale): OrderView {
  return {
    orderNumber: row.orderNumber,
    displayNumber: formatOrderNumber(row.orderNumber),
    status: row.status,
    currency: row.currency,
    subtotalMinor: row.subtotalMinor,
    deliveryFeeMinor: row.deliveryFeeMinor,
    totalMinor: row.totalMinor,
    placedAt: row.placedAt,
    deliveryDate: utcDateToIsoDate(row.deliveryDate),
    slot: orderSlot(row),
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

/**
 * The customer timeline (specs/013-order-tracking-cancel FR-006–FR-009). Separate from
 * `localizeOrder` because the admin order page reads orders without their status history.
 * Times stay `Date`s; `OrderTimeline` formats them in the store's time zone. Customers only learn
 * whether they or the store cancelled, never which admin.
 */
export function localizeOrderTimeline(row: {
  placedAt: Date;
  status: OrderStatusValue;
  statusChanges: readonly RecordedStatusChange[];
}): OrderTimeline {
  return buildOrderTimeline({ placedAt: row.placedAt, status: row.status, changes: row.statusChanges });
}

export function localizeOrderListItem(row: OrderSlotColumns & {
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
    slot: orderSlot(row),
  };
}
