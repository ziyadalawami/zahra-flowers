import { describe, expect, it } from "vitest";
import { BOUQUET_VIEWBOX, angleToDegrees, buildBouquet, projectBouquet } from "@/lib/bouquet-model";

// The turnable bouquet on the home page (design polish 2026-11-19).

describe("bouquet model", () => {
  const pieces = buildBouquet();

  it("builds the same bouquet every time, so the server and browser draw one frame", () => {
    expect(buildBouquet()).toEqual(pieces);
    expect(projectBouquet(pieces, 0.35)).toEqual(projectBouquet(pieces, 0.35));
  });

  it("has flowers and greenery with unique ids", () => {
    const ids = new Set(pieces.map((piece) => piece.id));
    expect(ids.size).toBe(pieces.length);
    expect(pieces.some((piece) => piece.kind === "leaf")).toBe(true);
    expect(pieces.filter((piece) => piece.kind !== "leaf").length).toBeGreaterThanOrEqual(20);
  });

  it("draws far pieces first and keeps everything on the canvas at any angle", () => {
    for (const angle of [0, 1, 2.5, 4, 6]) {
      const projected = projectBouquet(pieces, angle);
      expect(projected).toHaveLength(pieces.length);
      for (let i = 1; i < projected.length; i += 1) {
        expect(projected[i].depth).toBeGreaterThanOrEqual(projected[i - 1].depth);
      }
      for (const item of projected) {
        expect(item.cx - item.radius).toBeGreaterThan(0);
        expect(item.cx + item.radius).toBeLessThan(BOUQUET_VIEWBOX.width);
        expect(item.cy - item.radius).toBeGreaterThan(0);
        expect(item.squash).toBeGreaterThan(0);
        expect(item.squash).toBeLessThanOrEqual(1);
      }
    }
  });

  it("looks the same after a full turn", () => {
    const start = projectBouquet(pieces, 0.5).map(({ piece, cx, cy }) => [piece.id, cx, cy]);
    const turned = projectBouquet(pieces, 0.5 + Math.PI * 2).map(({ piece, cx, cy }) => [piece.id, cx, cy]);
    expect(turned).toEqual(start);
  });

  it("turns angles into slider degrees from 0 to 359", () => {
    expect(angleToDegrees(0)).toBe(0);
    expect(angleToDegrees(Math.PI)).toBe(180);
    expect(angleToDegrees(-Math.PI / 2)).toBe(270);
    expect(angleToDegrees(Math.PI * 2)).toBe(0);
  });
});
