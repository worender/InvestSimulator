/**
 * Geometria kursora wykresu świecowego: przyciąganie do świecy pod palcem lub myszą.
 *
 * Funkcje są oznaczone dyrektywą `"worklet"`, bo na telefonie wywołuje je gest
 * przytrzymania (Reanimated) na wątku UI.
 *
 * @module src/components/candleCursor
 */

/** Pozycja kursora przyciągniętego do świecy. */
export type CandleCursor = {
  /** Indeks świecy w danych wykresu. */
  index: number;
  /** Środek świecy w poziomie (px) — tu stoi pionowa linia kursora. */
  x: number;
  /** Wysokość ceny zamknięcia świecy (px od góry) — tu stoi dymek z ceną. */
  y: number;
  /**
   * Po której stronie linii stoi dymek: po stronie z większą ilością miejsca
   * (w lewej połowie wykresu — na prawo od linii, w prawej — na lewo),
   * żeby nie wychodził poza wykres.
   */
  tooltipSide: "left" | "right";
};

/** Wymiary i dane wykresu potrzebne do przyciągnięcia kursora. */
export type CandleCursorChart = {
  /** Szerokość obszaru świec (px). */
  width: number;
  /** Wysokość obszaru świec (px). */
  height: number;
  /** Szerokość jednej świecy razem z odstępem (px). */
  step: number;
  /** Ceny zamknięcia kolejnych świec. */
  closes: number[];
  /** Zakres cen osi pionowej `[min, max]`. */
  domain: [number, number];
};

/**
 * Zamienia cenę na pozycję w pionie (cena maksymalna u góry, minimalna u dołu),
 * tak samo jak rysuje świece `react-native-wagmi-charts`.
 *
 * @param price - Cena.
 * @param domain - Zakres cen osi `[min, max]`.
 * @param height - Wysokość wykresu (px).
 * @returns Pozycja w pionie (px od góry), ograniczona do wysokości wykresu.
 */
export function priceToY(
  price: number,
  domain: [number, number],
  height: number,
): number {
  "worklet";
  const min = Math.min(domain[0], domain[1]);
  const max = Math.max(domain[0], domain[1]);
  if (max === min) return height / 2;
  const y = height - ((price - min) / (max - min)) * height;
  return Math.min(Math.max(y, 0), height);
}

/**
 * Przyciąga kursor do świecy pod pozycją `x`: pionowa linia trafia w środek
 * świecy, a dymek — na wysokość jej ceny zamknięcia. Kursor nie zależy więc
 * od tego, na jakiej wysokości jest palec lub mysz.
 *
 * @param x - Pozycja palca lub myszy w poziomie (px od lewej krawędzi wykresu).
 * @param chart - Wymiary i dane wykresu.
 * @returns Pozycja kursora albo `null`, gdy wykres nie ma jeszcze wymiarów lub świec.
 */
export function snapCursorToCandle(
  x: number,
  chart: CandleCursorChart,
): CandleCursor | null {
  "worklet";
  const { width, height, step, closes, domain } = chart;
  if (step <= 0 || width <= 0 || closes.length === 0) return null;

  const boundedX = Math.min(Math.max(x, 0), width - 1);
  const index = Math.min(closes.length - 1, Math.floor(boundedX / step));
  const centerX = index * step + step / 2;

  return {
    index,
    x: centerX,
    y: priceToY(closes[index], domain, height),
    tooltipSide: centerX > width / 2 ? "left" : "right",
  };
}
