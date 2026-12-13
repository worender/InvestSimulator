import type { Position } from "../database/database";

/**
 * Synchronizuje wybraną pozycję ze świeżą listą otwartych pozycji.
 *
 * @param selected Aktualnie wybrana pozycja lub `null`.
 * @param openPositions Aktualne otwarte pozycje instrumentu.
 * @returns Odświeżona pozycja, jedyna dostępna pozycja albo `null`, gdy wybór jest niejednoznaczny.
 */
export function reconcileSelectedSalePosition(
  selected: Position | null,
  openPositions: Position[],
): Position | null {
  return (
    openPositions.find((position) => position.id === selected?.id) ??
    (openPositions.length === 1 ? openPositions[0] : null)
  );
}
