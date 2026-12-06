import { describe, expect, it } from "@jest/globals";

import {
  MAINTENANCE_MARGIN_RATIO,
  getLiquidationPrice,
  shouldLiquidate,
} from "../liquidation";

describe("liquidation", () => {
  it("wyznacza cenę likwidacji dla longa", () => {
    expect(MAINTENANCE_MARGIN_RATIO).toBe(0.5);
    expect(getLiquidationPrice(100, 5)).toBeCloseTo(90);
    expect(getLiquidationPrice(100, 10)).toBeCloseTo(95);
    expect(getLiquidationPrice(100, 1)).toBe(0);
  });

  it("likwiduje pozycję po spadku do 50% depozytu", () => {
    const base = { quantity: 10, buyPrice: 100, leverage: 5 };
    expect(shouldLiquidate({ ...base, currentPrice: 90 })).toBe(true);
    expect(shouldLiquidate({ ...base, currentPrice: 89.99 })).toBe(true);
    expect(shouldLiquidate({ ...base, currentPrice: 90.01 })).toBe(false);
    expect(
      shouldLiquidate({
        ...base,
        currentPrice: 90.01,
        carryingCost: 0.2,
      }),
    ).toBe(true);
  });

  it("nie likwiduje pozycji bez dźwigni", () => {
    expect(
      shouldLiquidate({
        quantity: 10,
        buyPrice: 100,
        currentPrice: 1,
        leverage: 1,
      }),
    ).toBe(false);
  });
});
