import { describe, expect, it } from "@jest/globals";
import type { Position } from "../../database/database";
import { reconcileSelectedSalePosition } from "../positionSelection";

const position = (
  id: number,
  remainingQuantity: number,
  leverage = 1,
): Position => ({
  id,
  category_id: 1,
  symbol: "BTC-USD",
  initial_quantity: 0.1,
  remaining_quantity: remainingQuantity,
  buy_price: 60_000,
  opened_at: id,
  name: "Bitcoin",
  exchange: "CCC",
  currency: "USD",
  buy_price_wallet: null,
  leverage,
});

describe("reconcileSelectedSalePosition", () => {
  it("uses the refreshed position when it remains open", () => {
    const selected = position(1, 0.1);
    const refreshed = position(1, 0.04);

    expect(reconcileSelectedSalePosition(selected, [refreshed])).toBe(
      refreshed,
    );
  });

  it("selects the sole remaining position when the previous one was closed", () => {
    const selected = position(2, 0.1, 2);
    const remaining = position(1, 0.04);

    expect(reconcileSelectedSalePosition(selected, [remaining])).toBe(
      remaining,
    );
  });

  it("clears a closed selection when multiple positions remain", () => {
    const selected = position(2, 0.1, 2);

    expect(
      reconcileSelectedSalePosition(selected, [
        position(1, 0.04),
        position(3, 0.06),
      ]),
    ).toBeNull();
  });
});
