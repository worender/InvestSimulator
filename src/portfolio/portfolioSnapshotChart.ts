/**
 * Dane do wykresu historii wyniku portfela: zakresy czasu, wybór punktów z
 * dziennych snapshotów i ograniczenie ich liczby do rysowania.
 *
 * @module src/portfolio/portfolioSnapshotChart
 */
import type { PortfolioSnapshot } from "../database/database";

/** Zakresy czasu dostępne dla historii wartości portfela. */
export type SnapshotRange = "7D" | "30D" | "90D" | "1Y";

/** Punkt wykresu: łączny zysk/strata portfela w konkretnym dniu. */
export interface PortfolioSnapshotPoint {
  snapshotDate: number;
  value: number;
}

/** Liczba dni uwzględnianych przez każdy zakres, razem z dniem bieżącym. */
const DAYS_BY_RANGE: Record<SnapshotRange, number> = {
  "7D": 7,
  "30D": 30,
  "90D": 90,
  "1Y": 365,
};

/** Maksymalna liczba punktów zwracanych do narysowania wykresu. */
const MAX_CHART_POINTS = 20;
const DAY_MS = 86_400_000;


/**
 * Tymczasowo generuje losowe dane do wizualnego podglądu wykresu.
 * Snapshoty obejmują kolejne dni do `currentDay`; funkcja niczego nie zapisuje
 * w bazie. `random` można podmienić, aby generowanie było deterministyczne.
 *
 * @throws RangeError gdy `snapshotCount` nie jest nieujemną liczbą całkowitą.
 */
export function createRandomPortfolioSnapshots(
  walletId: number,
  snapshotCount: number,
  currentDay = Math.floor(Date.now() / DAY_MS),
  random: () => number = Math.random,
): PortfolioSnapshot[] {
  if (!Number.isSafeInteger(snapshotCount) || snapshotCount < 0) {
    throw new RangeError("Liczba snapshotów musi być nieujemną liczbą całkowitą.");
  }

  let totalValue = 5_000 + random() * 15_000;
  const initialValue = totalValue;

  return Array.from({ length: snapshotCount }, (_, index) => {
    if (index > 0) {
      totalValue = Math.max(100, totalValue * (0.98 + random() * 0.04));
    }

    const cashBalance = Number((totalValue * 0.25).toFixed(2));

    return {
      wallet_id: walletId,
      snapshot_date: currentDay - snapshotCount + index + 1,
      cash_balance: cashBalance,
      assets_value: Number((totalValue - cashBalance).toFixed(2)),
      profit: Number((totalValue - initialValue).toFixed(2)),
    };
  });
}

/**
 * Dobiera widoczny zakres do liczby snapshotów: do 7 dni wybiera 7D,
 * do 30 — 30D, do 90 — 90D, a większą historię ogranicza do 1Y.
 */
export function getSnapshotRangeForCount(snapshotCount: number): SnapshotRange {
  if (snapshotCount <= 7) return "7D";
  if (snapshotCount <= 30) return "30D";
  if (snapshotCount <= 90) return "90D";
  return "1Y";
}

/**
 * Przygotowuje snapshoty do wykresu: używa zapisanego zysku, odrzuca
 * nieprawidłowe lub spoza zakresu daty, sortuje chronologicznie i grupuje
 * długą historię do maksymalnie 20 punktów (`MAX_CHART_POINTS`).
 *
 * @param snapshots Snapshoty pobrane dla portfela.
 * @param range Zakres czasu do wyświetlenia.
 * @param currentDay Numer bieżącego dnia; parametr pozwala testować zakresy.
 */
export function getPortfolioSnapshotPoints(
  snapshots: PortfolioSnapshot[],
  range: SnapshotRange,
  currentDay = Math.floor(Date.now() / DAY_MS),
): PortfolioSnapshotPoint[] {
  const firstDay = currentDay - DAYS_BY_RANGE[range] + 1;
  const points = snapshots
    .map((snapshot) => ({
      snapshotDate: snapshot.snapshot_date,
      value: snapshot.profit,
    }))
    .filter(
      (point): point is PortfolioSnapshotPoint =>
        Number.isSafeInteger(point.snapshotDate) &&
        point.snapshotDate >= firstDay &&
        point.snapshotDate <= currentDay &&
        point.value !== null &&
        Number.isFinite(point.value),
    )
    .sort((a, b) => a.snapshotDate - b.snapshotDate);

  if (points.length <= MAX_CHART_POINTS) return points;

  const startDay = points[0].snapshotDate;
  const daySpan = Math.max(
    points[points.length - 1].snapshotDate - startDay + 1,
    1,
  );
  const buckets = new Map<number, PortfolioSnapshotPoint>();

  for (const point of points) {
    const bucket = Math.min(
      MAX_CHART_POINTS - 1,
      Math.floor(
        ((point.snapshotDate - startDay) / daySpan) * MAX_CHART_POINTS,
      ),
    );
    buckets.set(bucket, point);
  }

  return Array.from(buckets.values());
}
