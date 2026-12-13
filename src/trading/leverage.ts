/**
 * Dźwignia finansowa: limity dla filarów portfela i obliczenia depozytu
 * oraz kapitału pozycji.
 *
 * @module src/trading/leverage
 */
import type { PortfolioPillarKey } from "../portfolio/types";

/** Dźwignia domyślna i minimalna (bez pożyczki). */
export const DEFAULT_LEVERAGE = 1;

/** Maksymalna dźwignia w filarze; akcje, obligacje i ETF bez dźwigni. */
export const MAX_CATEGORY_LEVERAGE: Record<PortfolioPillarKey, number> = {
  stocks: 1,
  bonds: 1,
  cfd: 10,
  crypto: 5,
  etf: 1,
};

/**
 * Maksymalna dźwignia dla filaru.
 *
 * @param kind Filar portfela.
 * @returns Limit; bez filaru — 1.
 */
export function getMaxLeverage(kind?: PortfolioPillarKey | null): number {
  if (!kind) return 1;
  return MAX_CATEGORY_LEVERAGE[kind] ?? 1;
}

/**
 * Dźwignia ustawiana w nowym zleceniu.
 *
 * @returns {@link DEFAULT_LEVERAGE}.
 */
export function getDefaultLeverage(): number {
  return DEFAULT_LEVERAGE;
}

/**
 * Czy dźwignia jest liczbą z zakresu 1…limit filaru.
 *
 * @param leverage Dźwignia do sprawdzenia.
 * @param kind Filar portfela.
 * @returns `true`, gdy dozwolona.
 */
export function isValidLeverage(
  leverage: number,
  kind?: PortfolioPillarKey | null,
): boolean {
  return (
    Number.isFinite(leverage) &&
    leverage >= DEFAULT_LEVERAGE &&
    leverage <= getMaxLeverage(kind)
  );
}

/**
 * Depozyt (wkład własny) potrzebny dla pozycji o danej wartości.
 *
 * @param notional Wartość pozycji.
 * @param leverage Dźwignia; niepoprawna traktowana jak 1.
 * @returns `notional / leverage`; dla wartości ≤ 0 lub niepoprawnej — 0.
 */
export function getMarginAmount(notional: number, leverage: number): number {
  if (!Number.isFinite(notional) || notional <= 0) return 0;
  const safeLeverage =
    Number.isFinite(leverage) && leverage > 0 ? leverage : 1;
  return notional / safeLeverage;
}

/**
 * Kapitał pozycji: depozyt + zysk, nie mniej niż 0 (strata nie przekracza depozytu).
 *
 * @param margin Depozyt.
 * @param profit Zysk (ujemny przy stracie).
 * @returns Kapitał; dla wartości nieskończonych lub NaN — 0.
 */
export function getPositionEquity(margin: number, profit: number): number {
  if (!Number.isFinite(margin) || !Number.isFinite(profit)) return 0;
  return Math.max(0, margin + profit);
}
