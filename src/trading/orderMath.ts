/**
 * Obliczenia dla zleceń oczekujących: odchylenie ceny realizacji od ceny
 * referencyjnej oraz wybór świecy, której cena otwarcia realizuje zlecenie.
 *
 * @module src/trading/orderMath
 */
import type { CandleData } from "../api/marketService";

/** Jak daleko przed planowanym czasem może zacząć się świeca realizacji (6 h). */
const CANDLE_LOOKBACK_MS = 6 * 60 * 60 * 1000;
/** Jak daleko po planowanym czasie szukać świecy (14 dni — weekendy, święta). */
const CANDLE_LOOKAHEAD_MS = 14 * 24 * 60 * 60 * 1000;
/** Liczba milisekund w dobie. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Odchylenie ceny realizacji od referencyjnej w %.
 *
 * @param referencePrice Cena z chwili złożenia zlecenia.
 * @param executionPrice Cena realizacji.
 * @returns Wartość bezwzględna odchylenia w %; przy niepoprawnych danych — `Infinity`.
 */
export function calculateDeviationPercent(
  referencePrice: number,
  executionPrice: number,
): number {
  if (
    !Number.isFinite(referencePrice) ||
    !Number.isFinite(executionPrice) ||
    referencePrice <= 0
  ) {
    return Number.POSITIVE_INFINITY;
  }
  return (Math.abs(executionPrice - referencePrice) / referencePrice) * 100;
}

/**
 * Czy cena realizacji mieści się w tolerancji zlecenia.
 *
 * @param referencePrice Cena referencyjna.
 * @param executionPrice Cena realizacji (musi być > 0).
 * @param tolerancePercent Tolerancja w %.
 * @returns `true`, gdy odchylenie ≤ tolerancja.
 */
export function isWithinTolerance(
  referencePrice: number,
  executionPrice: number,
  tolerancePercent: number,
): boolean {
  if (!Number.isFinite(executionPrice) || executionPrice <= 0) return false;
  return (
    calculateDeviationPercent(referencePrice, executionPrice) <=
    tolerancePercent + 1e-9
  );
}

/**
 * Najwcześniejsza świeca w oknie od `scheduledAt − lookbackMs` do 14 dni po
 * planowanym czasie.
 *
 * @param candles Świece instrumentu.
 * @param scheduledAt Planowany czas realizacji (ms).
 * @param lookbackMs Tolerancja wstecz (domyślnie 6 h).
 * @returns Świeca albo `null`, gdy w oknie brak danych.
 */
export function findExecutionCandle(
  candles: CandleData[],
  scheduledAt: number,
  lookbackMs = CANDLE_LOOKBACK_MS,
): CandleData | null {
  let best: CandleData | null = null;
  for (const candle of candles) {
    if (!Number.isFinite(candle.timestamp)) continue;
    if (candle.timestamp < scheduledAt - lookbackMs) continue;
    if (candle.timestamp > scheduledAt + CANDLE_LOOKAHEAD_MS) continue;
    if (!best || candle.timestamp < best.timestamp) best = candle;
  }
  return best;
}

/**
 * Ile dni historii pobrać, by objąć planowany czas realizacji.
 *
 * @param scheduledAt Planowany czas realizacji (ms).
 * @param now Bieżący czas (ms).
 * @returns Liczba dni od planowanego czasu + 7, w zakresie 7…3650.
 */
export function getCandleLookbackDays(
  scheduledAt: number,
  now: number,
): number {
  const elapsedDays = Math.max(0, Math.ceil((now - scheduledAt) / DAY_MS));
  return Math.min(3650, Math.max(7, elapsedDays + 7));
}
