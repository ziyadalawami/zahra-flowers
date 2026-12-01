import { describe, expect, it } from "vitest";
import { pressedPhotoFor, rememberPressedPhoto } from "@/lib/catalog/pressed-photo";

describe("pressed card photo (mobile-perf 2026-11-30)", () => {
  it("gives the photo back only to the product that was pressed", () => {
    expect(pressedPhotoFor("coral-garden-rose")).toBeNull();
    rememberPressedPhoto("coral-garden-rose", "/_next/image?url=%2Fimages%2Fa.jpg&w=640&q=75");
    expect(pressedPhotoFor("coral-garden-rose")).toBe("/_next/image?url=%2Fimages%2Fa.jpg&w=640&q=75");
    expect(pressedPhotoFor("flame-tulip")).toBeNull();
    rememberPressedPhoto("flame-tulip", "/b.jpg");
    expect(pressedPhotoFor("coral-garden-rose")).toBeNull();
  });
});
