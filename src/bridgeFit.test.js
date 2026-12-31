import { describe, expect, it } from "vitest";
import { bridgeFitScale } from "./bridgeFit.js";

describe("bridge fit scale", () => {
  it("keeps a short bridge at full size", () => {
    expect(bridgeFitScale(800, 240)).toBe(1);
  });

  it("shrinks a long bridge to the available width", () => {
    expect(bridgeFitScale(400, 800)).toBe(0.5);
  });

  it("falls back to full size when a measurement is missing", () => {
    expect(bridgeFitScale(0, 800)).toBe(1);
    expect(bridgeFitScale(800, 0)).toBe(1);
  });
});
