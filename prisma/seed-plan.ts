/**
 * Whether the seed loads the sample products (specs/008-admin-panel FR-029, research R15): only
 * into a store that has none, so it never undoes an admin's edits or brings back a deleted
 * product. Pure, so it is unit-tested.
 */
export function planSeed({ productCount }: { productCount: number }): { loadProducts: boolean } {
  return { loadProducts: productCount === 0 };
}

/**
 * A sample product's photo rows: the second photo (the view from above, constitution VII) is the
 * hover photo (specs/010-product-extras research R1). Images arrive in position order.
 */
export function seedImageRows<T extends { position: number }>(
  images: readonly T[],
  productId: string,
): (T & { productId: string; isHover: boolean })[] {
  return images.map((image, index) => ({ ...image, productId, isHover: index === 1 }));
}
