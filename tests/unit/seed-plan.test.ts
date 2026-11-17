import { describe, expect, it } from "vitest";
import { planSeed } from "../../prisma/seed-plan";

// specs/008-admin-panel FR-029, research R15: the seed is create-only.

describe("planSeed", () => {
  it("loads the sample products only into an empty store", () => {
    expect(planSeed({ productCount: 0 })).toEqual({ loadProducts: true });
    expect(planSeed({ productCount: 1 })).toEqual({ loadProducts: false });
    expect(planSeed({ productCount: 40 })).toEqual({ loadProducts: false });
  });
});
