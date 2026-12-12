/**
 * Podatek od zysków kapitałowych („podatek Belki”).
 *
 * @module src/trading/tax
 */
/** Stawka podatku od zysków kapitałowych (%). */
export const CAPITAL_GAINS_TAX_PERCENT = 19;

/**
 * Podatek od zysku z transakcji.
 *
 * @param profit Zysk.
 * @returns 19% zysku; przy stracie lub niepoprawnej wartości — 0.
 */
export function calculateCapitalGainsTax(profit: number): number {
  if (!Number.isFinite(profit) || profit <= 0) return 0;
  return (profit * CAPITAL_GAINS_TAX_PERCENT) / 100;
}
