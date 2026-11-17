/**
 * Whether the seed loads the sample products (specs/008-admin-panel FR-029, research R15): only
 * into a store that has none, so it never undoes an admin's edits or brings back a deleted
 * product. Pure, so it is unit-tested.
 */
export function planSeed({ productCount }: { productCount: number }): { loadProducts: boolean } {
  return { loadProducts: productCount === 0 };
}
