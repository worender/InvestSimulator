export const CAPITAL_GAINS_TAX_PERCENT = 19;

export function calculateCapitalGainsTax(profit: number): number {
  if (!Number.isFinite(profit) || profit <= 0) return 0;
  return (profit * CAPITAL_GAINS_TAX_PERCENT) / 100;
}
