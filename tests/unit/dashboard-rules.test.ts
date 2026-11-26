import { describe, expect, it } from "vitest";
import {
  averageOrderMinor,
  chartLabelIndexes,
  chartScale,
  fillDays,
  fillStatuses,
  rankTopProducts,
  peakIndex,
  type TopProduct,
} from "@/lib/admin/dashboard-rules";

// specs/022-admin-dashboard research R5, R6, R9, data-model.md, contracts/statistics.md.

describe("averageOrderMinor (FR-010)", () => {
  it("is 0 without sales", () => {
    expect(averageOrderMinor(0, 0)).toBe(0);
    expect(averageOrderMinor(500, 0)).toBe(0);
  });

  it("divides exactly when it can (US1-3: 200.00 over 4 orders)", () => {
    expect(averageOrderMinor(20000, 4)).toBe(5000);
    expect(averageOrderMinor(21000, 3)).toBe(7000);
  });

  it("rounds half up to the smallest unit", () => {
    expect(averageOrderMinor(5, 2)).toBe(3);
    expect(averageOrderMinor(7, 2)).toBe(4);
    expect(averageOrderMinor(10, 3)).toBe(3);
    expect(averageOrderMinor(11, 3)).toBe(4);
  });

  it("stays exact for large totals", () => {
    expect(averageOrderMinor(9_000_000_001, 2)).toBe(4_500_000_001);
    expect(Number.isInteger(averageOrderMinor(123_456_789, 7))).toBe(true);
  });
});

describe("fillDays (FR-012)", () => {
  const days = ["2026-11-20", "2026-11-21", "2026-11-22"];

  it("keeps the period's order and fills gaps with 0", () => {
    expect(
      fillDays(days, [
        { date: "2026-11-22", orders: 4 },
        { date: "2026-11-20", orders: 1 },
      ]),
    ).toEqual([
      { date: "2026-11-20", orders: 1 },
      { date: "2026-11-21", orders: 0 },
      { date: "2026-11-22", orders: 4 },
    ]);
  });

  it("gives zeros without rows and drops rows outside the period", () => {
    expect(fillDays(days, []).map((day) => day.orders)).toEqual([0, 0, 0]);
    expect(fillDays(days, [{ date: "2026-11-30", orders: 9 }]).map((day) => day.orders)).toEqual([0, 0, 0]);
  });
});

describe("fillStatuses (FR-015)", () => {
  it("lists all five statuses in the store's order, zero included", () => {
    expect(
      fillStatuses([
        { status: "CANCELLED", orders: 2 },
        { status: "PENDING", orders: 1 },
      ]),
    ).toEqual([
      { status: "PENDING", orders: 1 },
      { status: "PREPARING", orders: 0 },
      { status: "OUT_FOR_DELIVERY", orders: 0 },
      { status: "DELIVERED", orders: 0 },
      { status: "CANCELLED", orders: 2 },
    ]);
  });
});

describe("rankTopProducts (FR-014)", () => {
  const compare = (a: string, b: string) => a.localeCompare(b, "en");
  const row = (productId: string | null, name: string, units: number, amountMinor: number): TopProduct => ({
    productId,
    name,
    units,
    amountMinor,
  });

  it("ranks by units sold (US4-1)", () => {
    const ranked = rankTopProducts([row("a", "A", 6, 600), row("b", "B", 9, 900), row("c", "C", 2, 200)], compare);
    expect(ranked.map((item) => item.name)).toEqual(["B", "A", "C"]);
  });

  it("breaks a tie on units by the higher amount (US4-5)", () => {
    const ranked = rankTopProducts([row("a", "A", 3, 300), row("b", "B", 3, 900)], compare);
    expect(ranked.map((item) => item.name)).toEqual(["B", "A"]);
  });

  it("then by name, then by product id, deleted products last", () => {
    const ranked = rankTopProducts(
      [row(null, "Rose", 2, 100), row("z", "Rose", 2, 100), row("y", "Rose", 2, 100), row("x", "Lily", 2, 100)],
      compare,
    );
    expect(ranked.map((item) => [item.name, item.productId])).toEqual([
      ["Lily", "x"],
      ["Rose", "y"],
      ["Rose", "z"],
      ["Rose", null],
    ]);
  });

  it("gives the same order whatever the input order", () => {
    const rows = [row("a", "A", 1, 100), row("b", "B", 1, 100), row(null, "C", 1, 100), row("d", "D", 2, 50)];
    const forward = rankTopProducts(rows, compare);
    const backward = rankTopProducts([...rows].reverse(), compare);
    expect(backward).toEqual(forward);
  });

  it("keeps at most 10 (US4-3) and doesn't change its input", () => {
    const rows = Array.from({ length: 12 }, (_, index) => row(`p${index}`, `P${index}`, index + 1, 100));
    const ranked = rankTopProducts(rows, compare);
    expect(ranked).toHaveLength(10);
    expect(ranked[0].units).toBe(12);
    expect(ranked.at(-1)?.units).toBe(3);
    expect(rows[0].units).toBe(1);
  });
});

describe("chartScale", () => {
  it.each([
    [0, 1, [0, 1]],
    [1, 1, [0, 1]],
    [2, 2, [0, 1, 2]],
    [3, 3, [0, 1, 2, 3]],
    [4, 4, [0, 1, 2, 3, 4]],
    [5, 6, [0, 2, 4, 6]],
    [7, 8, [0, 2, 4, 6, 8]],
    [10, 10, [0, 5, 10]],
    [11, 15, [0, 5, 10, 15]],
    [42, 60, [0, 20, 40, 60]],
    [120, 150, [0, 50, 100, 150]],
    [536, 600, [0, 200, 400, 600]],
    [1000, 1000, [0, 500, 1000]],
  ])("max %i gives top %i", (max, top, ticks) => {
    expect(chartScale(max)).toEqual({ top, ticks });
  });
});

describe("chart labels", () => {
  it("labels every day up to 7 days, otherwise first, middle and last", () => {
    expect(chartLabelIndexes(0)).toEqual([]);
    expect(chartLabelIndexes(1)).toEqual([0]);
    expect(chartLabelIndexes(7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(chartLabelIndexes(8)).toEqual([0, 3, 7]);
    expect(chartLabelIndexes(30)).toEqual([0, 14, 29]);
  });

  it("labels only the first day with the most orders, none when every day is 0", () => {
    const days = (counts: number[]) =>
      counts.map((orders, index) => ({
        date: `2026-11-${10 + index}`,
        orders,
      }));
    expect(peakIndex(days([1, 4, 2, 4]))).toBe(1);
    expect(peakIndex(days([0, 0, 0]))).toBe(-1);
    expect(peakIndex(days([]))).toBe(-1);
    expect(peakIndex(days([3]))).toBe(0);
  });
});
