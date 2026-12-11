// Poziom depozytu, przy którym broker zamyka pozycję (50% depozytu początkowego).
export const MAINTENANCE_MARGIN_RATIO = 0.5;

export interface LiquidationCheckInput {
  quantity: number;
  buyPrice: number;
  currentPrice: number;
  leverage: number;
  carryingCost?: number;
}

export function getLiquidationPrice(
  buyPrice: number,
  leverage: number,
  maintenanceRatio = MAINTENANCE_MARGIN_RATIO,
): number {
  if (
    !Number.isFinite(buyPrice) ||
    buyPrice <= 0 ||
    !Number.isFinite(leverage) ||
    leverage <= 1
  ) {
    return 0;
  }

  return buyPrice * (1 - maintenanceRatio / leverage);
}

export function shouldLiquidate({
  quantity,
  buyPrice,
  currentPrice,
  leverage,
  carryingCost = 0,
}: LiquidationCheckInput): boolean {
  if (
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    !Number.isFinite(buyPrice) ||
    buyPrice <= 0 ||
    !Number.isFinite(currentPrice) ||
    currentPrice <= 0 ||
    !Number.isFinite(leverage) ||
    leverage <= 1
  ) {
    return false;
  }

  const margin = (buyPrice * quantity) / leverage;
  const cost = Number.isFinite(carryingCost) ? carryingCost : 0;
  const equity =
    margin + (currentPrice - buyPrice) * quantity - cost;
  return equity <= margin * MAINTENANCE_MARGIN_RATIO;
}
