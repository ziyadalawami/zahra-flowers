import { describe, expect, it } from "vitest";
import { arrangePhotos, resolveHoverIndex, type PhotoRoleRow } from "@/lib/admin/photo-roles";

// specs/010-product-extras research R2, FR-021 to FR-024.

function rows(...names: string[]): PhotoRoleRow<string>[] {
  return names.map((value, submittedIndex) => ({ submittedIndex, value }));
}

function hoverOf(result: { photos: string[]; hoverAt: number }): string | undefined {
  return result.photos[result.hoverAt];
}

describe("arrangePhotos", () => {
  it("keeps the order with the first as main and the second as hover when nothing is chosen", () => {
    const result = arrangePhotos(rows("a", "b", "c"), null, null);
    expect(result.photos).toEqual(["a", "b", "c"]);
    expect(result.hoverAt).toBe(1);
  });

  it("moves the chosen main to the front and keeps the others' order", () => {
    expect(arrangePhotos(rows("a", "b", "c", "d"), 2, null).photos).toEqual(["c", "a", "b", "d"]);
  });

  it("uses the chosen hover", () => {
    expect(hoverOf(arrangePhotos(rows("a", "b", "c"), null, 2))).toBe("c");
    expect(hoverOf(arrangePhotos(rows("a", "b", "c", "d"), 3, 1))).toBe("b");
  });

  it("falls back to the photo after the main when main and hover are the same", () => {
    const result = arrangePhotos(rows("a", "b", "c"), 1, 1);
    expect(result.photos).toEqual(["b", "a", "c"]);
    expect(hoverOf(result)).toBe("a");
  });

  it("falls back when the hover was removed or the choice is out of range", () => {
    // Row 1 was removed: only submitted rows 0, 2 and 3 are kept.
    const kept = [
      { submittedIndex: 0, value: "a" },
      { submittedIndex: 2, value: "c" },
      { submittedIndex: 3, value: "d" },
    ];
    expect(hoverOf(arrangePhotos(kept, null, 1))).toBe("c");
    expect(hoverOf(arrangePhotos(rows("a", "b"), null, 9))).toBe("b");
  });

  it("makes the first kept row the main when the chosen main was removed", () => {
    const kept = [
      { submittedIndex: 1, value: "b" },
      { submittedIndex: 2, value: "c" },
    ];
    expect(arrangePhotos(kept, 0, null).photos).toEqual(["b", "c"]);
  });

  it("always has exactly one hover, never the main", () => {
    const names = ["a", "b", "c", "d"];
    for (const main of [null, 0, 1, 2, 3, 7]) {
      for (const hover of [null, 0, 1, 2, 3, 7]) {
        const result = arrangePhotos(rows(...names), main, hover);
        expect(result.hoverAt).toBeGreaterThan(0);
        expect(result.hoverAt).toBeLessThan(names.length);
        expect([...result.photos].sort()).toEqual(names);
      }
    }
  });

  it("moves the main after the typed-position order (no-JavaScript form)", () => {
    // Typed positions put row 2 first, then 0, then 1; the main (row 1) then moves to the front.
    const typedOrder = [
      { submittedIndex: 2, value: "c" },
      { submittedIndex: 0, value: "a" },
      { submittedIndex: 1, value: "b" },
    ];
    expect(arrangePhotos(typedOrder, 1, null).photos).toEqual(["b", "c", "a"]);
  });

  it("has no hover with a single photo", () => {
    expect(arrangePhotos(rows("a"), 0, 0)).toEqual({ photos: ["a"], hoverAt: -1 });
  });
});

describe("resolveHoverIndex", () => {
  it("keeps a valid choice and falls back to the second photo otherwise", () => {
    expect(resolveHoverIndex(4, 3)).toBe(3);
    expect(resolveHoverIndex(4, 0)).toBe(1);
    expect(resolveHoverIndex(4, 4)).toBe(1);
    expect(resolveHoverIndex(4, null)).toBe(1);
  });
});
