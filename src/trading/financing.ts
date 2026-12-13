/**
 * Koszt finansowania pozycji z dźwignią: odsetki od pożyczonej części,
 * naliczane liniowo za czas otwarcia pozycji.
 *
 * @module src/trading/financing
 */
import type { PortfolioPillarKey } from "../portfolio/types";

/** Roczna stopa finansowania pożyczonej części pozycji (ułamek, 0.08 = 8%). */
export const ANNUAL_FINANCING_RATE: Record<PortfolioPillarKey, number> = {
  stocks: 0,
  bonds: 0,
  cfd: 0.08,
  crypto: 0.12,
  etf: 0,
};

/** Liczba milisekund w roku (365 dni). */
const MS_PER_YEAR = 365 * 24 * 60 * 60 * 1000;

/**
 * Roczna stopa finansowania dla filaru.
 *
 * @param kind Filar portfela.
 * @returns Stopa; bez filaru — 0.
 */
export function getFinancingRate(kind?: PortfolioPillarKey | null): number {
  if (!kind) return 0;
  return ANNUAL_FINANCING_RATE[kind] ?? 0;
}

/**
 * Odsetki od pożyczonej kwoty za czas od otwarcia do zamknięcia.
 *
 * @param borrowedAmount Pożyczona część pozycji.
 * @param annualRate Roczna stopa (ułamek).
 * @param openedAt Czas otwarcia (ms).
 * @param closedAt Czas zamknięcia lub teraz (ms).
 * @returns `kwota × stopa × lata`; przy niepoprawnych danych — 0.
 */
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
