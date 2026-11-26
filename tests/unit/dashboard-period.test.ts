import { describe, expect, it } from "vitest";
import { countDays, dashboardQuerySchema, resolvePeriod } from "@/lib/admin/dashboard-period";

// specs/022-admin-dashboard FR-003–FR-005, research R7, contracts/routes.md "Search params".

const TODAY = "2026-11-26";

function resolve(params: Record<string, unknown>, today = TODAY) {
  return resolvePeriod(dashboardQuerySchema.parse(params), today);
}

describe("presets", () => {
  it.each([
    ["today", "2026-11-26", 1],
    ["7d", "2026-11-20", 7],
    ["30d", "2026-10-28", 30],
  ])("%s ends today and covers its days", (range, from, length) => {
    const { period, error } = resolve({ range });
    expect(error).toBeUndefined();
    expect(period).toMatchObject({ kind: range, from, to: TODAY });
    expect(period.days).toHaveLength(length);
    expect(period.days[0]).toBe(from);
    expect(period.days.at(-1)).toBe(TODAY);
  });

  it("crosses a month and a year boundary", () => {
    expect(resolve({ range: "7d" }, "2027-01-03").period).toMatchObject({ from: "2026-12-28", to: "2027-01-03" });
    // 2024 is a leap year: 30 days ending 1 March start on 1 February.
    expect(resolve({ range: "30d" }, "2024-03-01").period.from).toBe("2024-02-01");
  });

  it("defaults to the last 7 days when the range is missing or unknown, without an error", () => {
    for (const params of [{}, { range: "bogus" }, { range: "" }, { range: ["7d", "30d"] }, { range: 7 }]) {
      const result = resolve(params);
      expect(result.period.kind).toBe("7d");
      expect(result.error).toBeUndefined();
    }
  });

  it("ignores from and to", () => {
    expect(resolve({ range: "today", from: "2026-01-01", to: "2026-01-05" }).period).toMatchObject({
      from: TODAY,
      to: TODAY,
    });
  });
});

describe("custom range", () => {
  it("covers both ends (US2-2)", () => {
    const { period, error } = resolve({ range: "custom", from: "2026-11-01", to: "2026-11-15" });
    expect(error).toBeUndefined();
    expect(period).toMatchObject({ kind: "custom", from: "2026-11-01", to: "2026-11-15" });
    expect(period.days).toHaveLength(15);
  });

  it("allows a single day and a range ending today", () => {
    expect(resolve({ range: "custom", from: TODAY, to: TODAY }).period.days).toEqual([TODAY]);
    expect(resolve({ range: "custom", from: "2005-06-01", to: "2005-06-03" }).period.days).toHaveLength(3);
  });

  it("accepts exactly 366 days and refuses 367", () => {
    expect(countDays("2025-11-26", TODAY)).toBe(366);
    expect(resolve({ range: "custom", from: "2025-11-26", to: TODAY }).error).toBeUndefined();
    expect(resolve({ range: "custom", from: "2025-11-25", to: TODAY }).error).toBe("customTooLong");
  });

  it.each([
    [{}, "customMissing"],
    [{ from: "2026-11-01" }, "customMissing"],
    [{ to: "2026-11-01" }, "customMissing"],
    [{ from: "2026-02-30", to: "2026-03-02" }, "customMissing"],
    [{ from: "x", to: "2026-03-02" }, "customMissing"],
    [{ from: "2026-11-10", to: "2026-11-09" }, "customOrder"],
    [{ from: "2026-11-20", to: "2026-11-27" }, "customFuture"],
    [{ from: "2020-01-01", to: "2026-11-26" }, "customTooLong"],
  ] as const)("refuses %o with %s and shows the default", (dates, key) => {
    const result = resolve({ range: "custom", ...dates });
    expect(result.error).toBe(key);
    expect(result.period.kind).toBe("7d");
    expect(result.typed).toEqual({ from: "from" in dates ? dates.from : "", to: "to" in dates ? dates.to : "" });
  });

  it("checks the order before the future and the length", () => {
    // After today and reversed: the start-after-end message comes first.
    expect(resolve({ range: "custom", from: "2026-12-10", to: "2026-12-01" }).error).toBe("customOrder");
    // In the future and too long: the future message comes first.
    expect(resolve({ range: "custom", from: "2020-01-01", to: "2026-12-01" }).error).toBe("customFuture");
  });

  it("treats values longer than 32 characters as missing", () => {
    const long = `2026-11-01${"x".repeat(30)}`;
    const result = resolve({ range: "custom", from: long, to: "2026-11-02" });
    expect(result.error).toBe("customMissing");
    expect(result.typed).toEqual({ from: "", to: "2026-11-02" });
    expect(resolve({ range: "x".repeat(40) }).period.kind).toBe("7d");
  });
});
