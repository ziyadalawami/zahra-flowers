import { describe, expect, it, vi } from "vitest";
import { ENTRANCE_GATE_SCRIPT, FONT_WAIT_MS, PHOTO_WAIT_MS } from "@/lib/entrance-gate";

/** Runs the inline gate script against a stand-in document (no DOM in the unit tests). */
function runGate({ photos }: { photos: { complete: boolean }[] }) {
  const attributes = new Set<string>();
  const listeners: Record<string, () => void> = {};
  const photoListeners: (() => void)[] = [];
  let fontsDone: () => void = () => undefined;
  const document = {
    documentElement: {
      setAttribute: (name: string) => attributes.add(name),
      removeAttribute: (name: string) => attributes.delete(name),
    },
    addEventListener: (type: string, listener: () => void) => {
      listeners[type] = listener;
    },
    fonts: { ready: { then: (done: () => void) => { fontsDone = done; } } },
    querySelectorAll: () =>
      photos.map((photo) => ({
        complete: photo.complete,
        addEventListener: (_type: string, listener: () => void) => photoListeners.push(listener),
      })),
  };
  const requestAnimationFrame = (callback: () => void) => callback();
  new Function("document", "requestAnimationFrame", ENTRANCE_GATE_SCRIPT)(document, requestAnimationFrame);
  return { attributes, ready: () => listeners.DOMContentLoaded(), fontsLoaded: () => fontsDone(), photoListeners };
}

describe("page-opening gate (mobile-perf 2026-11-30)", () => {
  it("holds the openings, then lets each go when its fonts or photo are ready", () => {
    const gate = runGate({ photos: [{ complete: false }] });
    expect([...gate.attributes].sort()).toEqual(["data-wait-fonts", "data-wait-photo"]);
    gate.ready();
    gate.fontsLoaded();
    expect([...gate.attributes]).toEqual(["data-wait-photo"]);
    // The photo's load and error listeners: the first to fire lets the settle start.
    gate.photoListeners[0]();
    expect(gate.attributes.size).toBe(0);
  });

  it("lets a page without an opening photo go at once", () => {
    const gate = runGate({ photos: [] });
    gate.ready();
    expect([...gate.attributes]).toEqual(["data-wait-fonts"]);
  });

  it("never waits longer than its limits", () => {
    vi.useFakeTimers();
    try {
      const gate = runGate({ photos: [{ complete: false }] });
      vi.advanceTimersByTime(FONT_WAIT_MS);
      expect([...gate.attributes]).toEqual(["data-wait-photo"]);
      vi.advanceTimersByTime(PHOTO_WAIT_MS - FONT_WAIT_MS);
      expect(gate.attributes.size).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
