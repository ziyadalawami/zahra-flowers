import type { AppLocale } from "@/i18n/routing";
import type { PaymentMethodValue, PaymentStatusValue, RefundStateValue } from "@/lib/payments/payment-rules";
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
  discountMinor: number;
  couponCode: string | null;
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
  paymentMethod: PaymentMethodValue;
  paymentStatus: PaymentStatusValue;
  paidAt: Date | null;
  paymentDeadline: Date | null;
  paymentReference: string | null;
  refundState: RefundStateValue;
  refundedAt: Date | null;
  paymentAttempts: readonly { failureCode: string | null }[];
  items: readonly {
    nameEn: string;
    nameAr: string;
    unitPriceMinor: number;
    quantity: number;
    product: { id?: string; slug?: string; images: readonly { path: string; altEn: string; altAr: string }[] } | null;
  }[];
};

export type OrderLineView = {
  name: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  /** Null when the product has been deleted or has no photo. */
  mainImage: { path: string; alt: string } | null;
  /** The product, while it still exists (specs/017-product-reviews: review links). */
  product: { id: string; slug: string } | null;
};

export type OrderView = {
  orderNumber: string;
  /** Grouped for display: `K7MQ-4T9D`. */
  displayNumber: string;
  status: OrderStatusValue;
  currency: string;
  subtotalMinor: number;
  /** The coupon discount (0 without one), for `DeliveryCharges` (specs/018-discount-coupons FR-016). */
  discountMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  /** The coupon and its discount, or null for orders without one. */
  discount: OrderDiscountView | null;
  placedAt: Date;
  deliveryDate: IsoDate;
  slot: OrderSlotView | null;
  recipientName: string;
  recipientPhone: string;
  recipientIsBuyer: boolean;
  address: { street: string; area: string; city: string; notes: string | null };
  giftMessage: string | null;
  lines: OrderLineView[];
  payment: OrderPaymentView;
};

/** The copied coupon code and the discount given (specs/018-discount-coupons research R7). */
export type OrderDiscountView = { code: string; amountMinor: number };

export function orderDiscount(row: { couponCode: string | null; discountMinor: number }): OrderDiscountView | null {
  return row.couponCode !== null ? { code: row.couponCode, amountMinor: row.discountMinor } : null;
}

/** specs/015-card-payments contracts/ui.md "Customer order page" and "Admin order page". */
export type OrderPaymentView = {
  method: PaymentMethodValue;
  status: PaymentStatusValue;
  paidAt: Date | null;
  deadline: Date | null;
  reference: string | null;
  refundState: RefundStateValue;
  refundedAt: Date | null;
  /** The latest decline's code, for the reason shown to the customer. */
  failureCode: string | null;
};

export type OrderListItem = {
  orderNumber: string;
  displayNumber: string;
  status: OrderStatusValue;
  currency: string;
  totalMinor: number;
  discount: OrderDiscountView | null;
  placedAt: Date;
  deliveryDate: IsoDate;
  slot: OrderSlotView | null;
  payment: { method: PaymentMethodValue; status: PaymentStatusValue; deadline: Date | null };
};

export function localizeOrder(row: OrderRowInput, locale: AppLocale): OrderView {
  return {
    orderNumber: row.orderNumber,
    displayNumber: formatOrderNumber(row.orderNumber),
    status: row.status,
    currency: row.currency,
    subtotalMinor: row.subtotalMinor,
    discountMinor: row.discountMinor,
    deliveryFeeMinor: row.deliveryFeeMinor,
    totalMinor: row.totalMinor,
    discount: orderDiscount(row),
    placedAt: row.placedAt,
    deliveryDate: utcDateToIsoDate(row.deliveryDate),
    slot: orderSlot(row),
    recipientName: row.recipientName,
    recipientPhone: row.recipientPhone,
    recipientIsBuyer: row.recipientIsBuyer,
    address: { street: row.addressStreet, area: row.addressArea, city: row.addressCity, notes: row.addressNotes },
    giftMessage: row.giftMessage,
    payment: {
      method: row.paymentMethod,
      status: row.paymentStatus,
      paidAt: row.paidAt,
      deadline: row.paymentDeadline,
      reference: row.paymentReference,
      refundState: row.refundState,
      refundedAt: row.refundedAt,
      failureCode: row.paymentAttempts[0]?.failureCode ?? null,
    },
    lines: row.items.map((item) => {
      const image = item.product?.images[0];
      return {
        name: locale === "ar" ? item.nameAr : item.nameEn,
        quantity: item.quantity,
        unitPriceMinor: item.unitPriceMinor,
        lineTotalMinor: lineTotalMinor(item.unitPriceMinor, item.quantity),
        mainImage: image ? { path: image.path, alt: locale === "ar" ? image.altAr : image.altEn } : null,
        product: item.product?.id && item.product.slug ? { id: item.product.id, slug: item.product.slug } : null,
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
  discountMinor: number;
  couponCode: string | null;
  placedAt: Date;
  deliveryDate: Date;
  paymentMethod: PaymentMethodValue;
  paymentStatus: PaymentStatusValue;
  paymentDeadline: Date | null;
}): OrderListItem {
  return {
    orderNumber: row.orderNumber,
    displayNumber: formatOrderNumber(row.orderNumber),
    status: row.status,
    currency: row.currency,
    totalMinor: row.totalMinor,
    discount: orderDiscount(row),
    placedAt: row.placedAt,
    deliveryDate: utcDateToIsoDate(row.deliveryDate),
    slot: orderSlot(row),
    payment: { method: row.paymentMethod, status: row.paymentStatus, deadline: row.paymentDeadline },
  };
}
