/**
 * Likwidacja pozycji z dźwignią: pozycja jest zamykana, gdy kapitał spadnie
 * do {@link MAINTENANCE_MARGIN_RATIO} depozytu początkowego.
 *
 * @module src/trading/liquidation
 */
/** Część depozytu początkowego, poniżej której pozycja jest zamykana (50%). */
export const MAINTENANCE_MARGIN_RATIO = 0.5;

/** Dane pozycji do sprawdzenia likwidacji. */
export interface LiquidationCheckInput {
  /** Liczba jednostek. */
  quantity: number;
  /** Średnia cena zakupu. */
  buyPrice: number;
  /** Bieżąca cena. */
  currentPrice: number;
  /** Dźwignia; ≤ 1 oznacza brak likwidacji. */
  leverage: number;
  /** Koszt utrzymania pozycji (finansowanie) odejmowany od kapitału. */
  carryingCost?: number;
}

/**
 * Cena, przy której kapitał spada do progu likwidacji (bez kosztów finansowania).
 *
 * @param buyPrice Cena zakupu.
 * @param leverage Dźwignia.
 * @param maintenanceRatio Próg jako część depozytu.
 * @returns `buyPrice × (1 − próg / dźwignia)`; bez dźwigni — 0.
 */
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

/**
 * Czy kapitał pozycji (depozyt + zysk − koszty) spadł do progu likwidacji.
 *
 * @param input Dane pozycji.
 * @returns `true`, gdy pozycję trzeba zamknąć; bez dźwigni zawsze `false`.
 */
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
