/**
 * Length and count limits for catalog data, shared by the seed schemas (`product-schema.ts`) and
 * the admin panel's input schemas, so a seeded product can always be opened and saved unchanged
 * (specs/008-admin-panel research R9, R15, FR-008, FR-014, FR-015). Pure: no `server-only`.
 */

export const CATEGORY_NAME_MAX = 50;
export const OCCASION_NAME_MAX = 50;
export const OCCASION_DESCRIPTION_MAX = 300;

export const PRODUCT_NAME_MAX = 100;
export const PRODUCT_DESCRIPTION_MAX = 2000;
export const PRODUCT_MEANING_MAX = 300;

export const CARE_TIP_MAX = 200;
export const MIN_CARE_TIPS = 1;
export const MAX_CARE_TIPS = 6;

export const PHOTO_ALT_MAX = 150;
export const MIN_PRODUCT_IMAGES = 2;
export const MAX_PRODUCT_IMAGES = 8;

export const LIFESPAN_MIN_VALUE = 1;
export const LIFESPAN_MAX_VALUE = 999;

export const SLUG_MIN_LENGTH = 3;

/** Highest price an admin can enter, in the currency's major units (spec Edge Cases "Price"). */
export const MAX_PRICE_MAJOR = 100_000;
