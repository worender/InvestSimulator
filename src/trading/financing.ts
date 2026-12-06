import type { PortfolioPillarKey } from "../portfolio/types";

// Roczna stopa finansowania pożyczonej części pozycji.
export const ANNUAL_FINANCING_RATE: Record<PortfolioPillarKey, number> = {
  stocks: 0,
  bonds: 0,
  cfd: 0.08,
  crypto: 0.12,
  etf: 0,
};

const MS_PER_YEAR = 365 * 24 * 60 * 60 * 1000;

export function getFinancingRate(kind?: PortfolioPillarKey | null): number {
  if (!kind) return 0;
  return ANNUAL_FINANCING_RATE[kind] ?? 0;
}

export function calculateFinancingCost(
  borrowedAmount: number,
  annualRate: number,
  openedAt: number,
  closedAt: number,
): number {
  if (!Number.isFinite(borrowedAmount) || borrowedAmount <= 0) return 0;
  if (!Number.isFinite(annualRate) || annualRate <= 0) return 0;
  if (!Number.isFinite(openedAt) || !Number.isFinite(closedAt)) return 0;

  const duration = Math.max(0, closedAt - openedAt);
  return borrowedAmount * annualRate * (duration / MS_PER_YEAR);
}
