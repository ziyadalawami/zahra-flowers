import { describe, expect, it } from "vitest";
import { BLOOM_REST, BLOOM_VIEW_BOX, bloomFrame, easeBloom } from "@/lib/brand/bloom-geometry";

function numbers(path: string): number[] {
  return (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
}

describe("bloom mark geometry", () => {
  const [x, y, size] = BLOOM_VIEW_BOX.split(" ").map(Number);

  it("draws five petals, far ones before near ones, at every stage", () => {
    for (const progress of [0, BLOOM_REST, 0.5, 1]) {
      const frame = bloomFrame(progress);
      expect(frame.back.length + frame.front.length).toBe(5);
      expect(frame.back.every((petal) => !petal.front)).toBe(true);
      expect(frame.front.every((petal) => petal.front)).toBe(true);
    }
  });

  it("keeps the same petals on the same side while opening, so none jumps in front", () => {
    const sides = (progress: number) => bloomFrame(progress).front.length;
    expect(new Set([0, 0.25, 0.5, 0.75, 1].map(sides)).size).toBe(1);
  });

  it("fits every stage of the opening in its square view box", () => {
    expect(size).toBeGreaterThan(0);
    for (let step = 0; step <= 10; step += 1) {
      const frame = bloomFrame(step / 10);
      const paths = [frame.stem, ...frame.back.map((p) => p.d), ...frame.front.map((p) => p.d)];
      const values = paths.flatMap(numbers);
      const xs = values.filter((_, index) => index % 2 === 0);
      const ys = values.filter((_, index) => index % 2 === 1);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(x);
      expect(Math.max(...xs)).toBeLessThanOrEqual(x + size);
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(y);
      expect(Math.max(...ys)).toBeLessThanOrEqual(y + size);
    }
  });

  it("hides the heart in the bud and shows it fully open", () => {
    expect(bloomFrame(BLOOM_REST).heart.opacity).toBe(0);
    expect(bloomFrame(1).heart.opacity).toBe(1);
  });

  it("is the same drawing every time (server and browser agree)", () => {
    expect(bloomFrame(0.37)).toEqual(bloomFrame(0.37));
  });

  it("eases out without overshooting", () => {
    expect(easeBloom(0)).toBe(0);
    expect(easeBloom(1)).toBe(1);
    expect(easeBloom(1.5)).toBe(1);
    expect(easeBloom(0.5)).toBeGreaterThan(0.5);
  });
});
