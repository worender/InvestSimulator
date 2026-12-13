/**
 * Wsteczne wykrywanie likwidacji: na podstawie historii świec ustala, czy i
 * kiedy cena dotknęła ceny likwidacji, gdy aplikacja była zamknięta.
 * Interwał świec rośnie z wiekiem pozycji, żeby ograniczyć ilość danych.
 *
 * @module src/trading/liquidationHistory
 */
import type { CandleData } from "../api/marketService";

/** Interwał świec używany do sprawdzania likwidacji. */
export type LiquidationCandleInterval = "5m" | "15m" | "1h" | "1d";

/** Wynik likwidacji: cena i czas zamknięcia pozycji. */
export interface LiquidationFill {
  /** Cena realizacji. */
  price: number;
  /** Czas realizacji (ms). */
  timestamp: number;
}

/** Liczba milisekund w dobie. */
const DAY_MS = 24 * 60 * 60 * 1000;
/** Liczba milisekund w minucie. */
const MINUTE_MS = 60 * 1000;

/** Długość świecy dla każdego interwału. */
const CANDLE_DURATION_MS: Record<LiquidationCandleInterval, number> = {
  "5m": 5 * MINUTE_MS,
  "15m": 15 * MINUTE_MS,
  "1h": 60 * MINUTE_MS,
  "1d": DAY_MS,
};

/**
 * Interwał świec dla wieku pozycji: do 2 dni 5m, do 14 dni 15m, do 60 dni 1h, dalej 1d.
 *
 * @param elapsedMs Czas od otwarcia pozycji (ms).
 * @returns Interwał.
 */
export function getLiquidationCandleInterval(
  elapsedMs: number,
): LiquidationCandleInterval {
  const days = Math.max(0, elapsedMs) / DAY_MS;
  if (days <= 2) return "5m";
  if (days <= 14) return "15m";
  if (days <= 60) return "1h";
  return "1d";
}

/**
 * Ile dni historii pobrać dla wieku pozycji.
 *
 * @param elapsedMs Czas od otwarcia pozycji (ms).
 * @returns Pełne dni + 1, w zakresie 1…3650.
 */
export function getLiquidationCandleDays(elapsedMs: number): number {
  return Math.min(3650, Math.max(1, Math.ceil(elapsedMs / DAY_MS) + 1));
}

/**
 * Długość świecy w ms.
 *
 * @param interval Interwał.
 * @returns Długość świecy.
 */
export function getLiquidationCandleDurationMs(
  interval: LiquidationCandleInterval,
): number {
  return CANDLE_DURATION_MS[interval];
}

/**
 * Szuka pierwszego świecznika po otwarciu pozycji, który przebił cenę
 * likwidacji longa.
 *
 * Świecznik, który rozpoczął się przed otwarciem pozycji, ale obejmuje ten
 * moment, jest sprawdzany tylko po cenie zamknięcia — jego `low` mógł
 * wystąpić zanim pozycja istniała, co dawałoby fałszywą likwidację.
 *
 * Ceną realizacji jest cena likwidacji, a przy luce w dół — cena otwarcia
 * świecznika.
 *
 * @param candles Świece instrumentu.
 * @param liquidationPrice Cena likwidacji.
 * @param openedAt Czas otwarcia pozycji (ms).
 * @param candleDurationMs Długość świecy; 0 = nieznana (świece sprzed otwarcia są pomijane).
 * @returns Cena i czas likwidacji albo `null`, gdy cena nie została przebita.
 */
export function findLiquidationFill(
  candles: CandleData[],
  liquidationPrice: number,
  openedAt: number,
  candleDurationMs = 0,
): LiquidationFill | null {
  if (
    !Number.isFinite(liquidationPrice) ||
    liquidationPrice <= 0 ||
    !Number.isFinite(openedAt)
  ) {
    return null;
  }

  const duration =
    Number.isFinite(candleDurationMs) && candleDurationMs > 0
      ? candleDurationMs
      : 0;

  let first: { candle: CandleData; coversOpen: boolean } | null = null;

  for (const candle of candles) {
    if (!Number.isFinite(candle.timestamp)) continue;

    const startedBeforeOpen = candle.timestamp < openedAt;
    const coversOpen =
      startedBeforeOpen &&
      duration > 0 &&
      candle.timestamp + duration > openedAt;

    if (startedBeforeOpen && !coversOpen) continue;

    const triggerPrice = coversOpen ? candle.close : candle.low;
    if (!Number.isFinite(triggerPrice) || triggerPrice <= 0) continue;
    if (triggerPrice > liquidationPrice) continue;

    if (!first || candle.timestamp < first.candle.timestamp) {
      first = { candle, coversOpen };
    }
  }

  if (!first) return null;

  const { candle, coversOpen } = first;
  const open =
    Number.isFinite(candle.open) && candle.open > 0
      ? candle.open
      : liquidationPrice;

  return {
    price: coversOpen ? candle.close : Math.min(open, liquidationPrice),
    timestamp: coversOpen ? openedAt : candle.timestamp,
  };
}
