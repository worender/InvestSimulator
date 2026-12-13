import type { Position } from "../database/database";
import { calculateFinancingCost, getFinancingRate } from "../trading/financing";
import { getLiquidationPrice, shouldLiquidate } from "../trading/liquidation";
import type {
  OpenPositionHistoryItem,
  PortfolioPillarKey,
} from "./types";

type ActivePositionLot = Pick<
  Position,
  "id" | "opened_at" | "remaining_quantity" | "buy_price" | "leverage"
>;

const dateOnly = (timestamp: number) =>
  new Date(timestamp).toISOString().slice(0, 10);

/**
 * Buduje historię otwartych partii z osobnymi parametrami dźwigni i likwidacji.
 *
 * @param lots Otwarte partie pozycji.
 * @param kind Rodzaj filaru, od którego zależy koszt finansowania.
 * @param currentPrice Aktualna cena instrumentu.
 * @param hasLiveQuote Czy aktualna cena pochodzi z poprawnego notowania.
 * @param now Bieżący czas w milisekundach od epoki Unix.
 * @returns Partie z indywidualnymi danymi potrzebnymi w widoku i procesie likwidacji.
 */
export function buildActivePurchaseHistory(
  lots: ActivePositionLot[],
  kind: PortfolioPillarKey,
  currentPrice: number,
  hasLiveQuote: boolean,
  now: number,
): OpenPositionHistoryItem[] {
  return lots
    .filter((lot) => lot.remaining_quantity > 0)
    .sort((a, b) => a.opened_at - b.opened_at)
    .map((lot) => {
      const leverage = lot.leverage > 0 ? lot.leverage : 1;
      const notional = lot.remaining_quantity * lot.buy_price;
      const margin = notional / leverage;
      const borrowed = Math.max(0, notional - margin);
      const financingCost = calculateFinancingCost(
        borrowed,
        getFinancingRate(kind),
        lot.opened_at,
        now,
      );

      return {
        id: String(lot.id),
        positionId: lot.id,
        openedAt: lot.opened_at,
        date: dateOnly(lot.opened_at),
        type: "BUY",
        quantity: lot.remaining_quantity,
        price: lot.buy_price,
        total: notional,
        leverage,
        financingCost,
        liquidationPrice: getLiquidationPrice(lot.buy_price, leverage),
        needsLiquidation:
          hasLiveQuote &&
          shouldLiquidate({
            quantity: lot.remaining_quantity,
            buyPrice: lot.buy_price,
            currentPrice,
            leverage,
            carryingCost: financingCost,
          }),
      };
    });
}
