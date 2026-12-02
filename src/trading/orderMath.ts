import type { CandleData } from "../api/marketService";

const CANDLE_LOOKBACK_MS = 6 * 60 * 60 * 1000;
const CANDLE_LOOKAHEAD_MS = 14 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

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

export function getCandleLookbackDays(
  scheduledAt: number,
  now: number,
): number {
  const elapsedDays = Math.max(0, Math.ceil((now - scheduledAt) / DAY_MS));
  return Math.min(3650, Math.max(7, elapsedDays + 7));
}
