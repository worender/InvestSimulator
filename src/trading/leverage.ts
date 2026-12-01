import type { PortfolioPillarKey } from "../portfolio/types";

export const CATEGORY_LEVERAGE: Record<PortfolioPillarKey, number> = {
  stocks: 1,
  bonds: 1,
  cfd: 10,
  crypto: 5,
  etf: 1,
};

export function getCategoryLeverage(
  kind?: PortfolioPillarKey | null,
): number {
  if (!kind) return 1;
  return CATEGORY_LEVERAGE[kind] ?? 1;
}

export function getMarginAmount(notional: number, leverage: number): number {
  if (!Number.isFinite(notional) || notional <= 0) return 0;
  const safeLeverage =
    Number.isFinite(leverage) && leverage > 0 ? leverage : 1;
  return notional / safeLeverage;
}

export function getPositionEquity(margin: number, profit: number): number {
  if (!Number.isFinite(margin) || !Number.isFinite(profit)) return 0;
  return Math.max(0, margin + profit);
}
