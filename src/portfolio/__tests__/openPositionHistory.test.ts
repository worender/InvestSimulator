import { describe, expect, it } from "@jest/globals";
import { buildActivePurchaseHistory } from "../openPositionHistory";

describe("buildActivePurchaseHistory", () => {
  it("checks liquidation independently for mixed-leverage positions", () => {
    const openedAt = Date.UTC(2026, 11, 1);
    const history = buildActivePurchaseHistory(
      [
        {
          id: 1,
          opened_at: Date.UTC(2026, 10, 22),
          remaining_quantity: 0.03,
          buy_price: 59008.4,
          leverage: 1,
        },
        {
          id: 2,
          opened_at: openedAt,
          remaining_quantity: 0.01,
          buy_price: 60705.43,
          leverage: 5,
        },
      ],
      "crypto",
      47667,
      true,
      Date.UTC(2026, 11, 13),
    );

    expect(history[0].needsLiquidation).toBe(false);
    expect(history[1].needsLiquidation).toBe(true);
    expect(history[1].liquidationPrice).toBeCloseTo(54634.887);
    expect(history.map((position) => position.positionId)).toEqual([1, 2]);
  });
});
