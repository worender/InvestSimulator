import { describe, expect, it } from "@jest/globals";

import type { CandleData } from "../../api/marketService";
import { findExecutionCandle, getCandleLookbackDays } from "../orderMath";

const candle = (timestamp: number, open: number): CandleData => ({
  timestamp,
  open,
  high: open,
  low: open,
  close: open,
});

describe("findExecutionCandle", () => {
  const scheduledAt = 1_000_000_000;

  it("wybiera najwcześniejszą świecę w oknie realizacji", () => {
    const candles = [
      candle(scheduledAt + 600_000, 101),
      candle(scheduledAt, 100),
      candle(scheduledAt - 60_000, 99),
    ];
    expect(findExecutionCandle(candles, scheduledAt)?.open).toBe(99);
  });

  it("respektuje zawężone okno dla świec intraday", () => {
    const candles = [
      candle(scheduledAt - 60 * 60 * 1000, 95),
      candle(scheduledAt, 100),
    ];
    expect(
      findExecutionCandle(candles, scheduledAt, 5 * 60 * 1000)?.open,
    ).toBe(100);
  });

  it("zwraca null bez świec w oknie", () => {
    expect(findExecutionCandle([], scheduledAt)).toBeNull();
    expect(
      findExecutionCandle([candle(scheduledAt - 24 * 60 * 60 * 1000, 90)], scheduledAt),
    ).toBeNull();
  });
});

describe("getCandleLookbackDays", () => {
  const DAY = 24 * 60 * 60 * 1000;

  it("zawsze pobiera co najmniej tydzień", () => {
    expect(getCandleLookbackDays(1_000, 1_000)).toBe(7);
  });

  it("dodaje zapas do czasu oczekiwania", () => {
    expect(getCandleLookbackDays(0, 3 * DAY)).toBe(10);
  });
});
