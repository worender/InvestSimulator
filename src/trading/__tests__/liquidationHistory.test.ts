import { describe, expect, it } from "@jest/globals";

import type { CandleData } from "../../api/marketService";
import {
  findLiquidationFill,
  getLiquidationCandleDays,
  getLiquidationCandleDurationMs,
  getLiquidationCandleInterval,
} from "../liquidationHistory";

const candle = (
  timestamp: number,
  open: number,
  low: number,
  close = open,
): CandleData => ({
  timestamp,
  open,
  high: Math.max(open, close),
  low,
  close,
});

describe("findLiquidationFill", () => {
  it("zwraca null, gdy cena nie przebiła progu", () => {
    expect(findLiquidationFill([candle(1_000, 100, 95)], 90, 1_000)).toBeNull();
  });

  it("realizuje po cenie likwidacji, gdy open był powyżej progu", () => {
    expect(findLiquidationFill([candle(1_000, 100, 89)], 90, 1_000)).toEqual({
      price: 90,
      timestamp: 1_000,
    });
  });

  it("realizuje po cenie otwarcia przy luce w dół", () => {
    expect(findLiquidationFill([candle(1_000, 85, 80)], 90, 1_000)).toEqual({
      price: 85,
      timestamp: 1_000,
    });
  });

  it("pomija świeczniki sprzed otwarcia pozycji", () => {
    expect(
      findLiquidationFill(
        [candle(500, 100, 80), candle(1_000, 100, 95)],
        90,
        1_000,
      ),
    ).toBeNull();
  });

  it("wybiera pierwszy świecznik z przebiciem", () => {
    expect(
      findLiquidationFill(
        [
          candle(3_000, 100, 80),
          candle(1_000, 100, 95),
          candle(2_000, 100, 85),
        ],
        90,
        1_000,
      ),
    ).toEqual({ price: 90, timestamp: 2_000 });
  });

  it("sprawdza świecznik obejmujący otwarcie tylko po zamknięciu", () => {
    const duration = 60 * 60 * 1000;
    const openedAt = 30 * 60 * 1000;

    // Low sprzed otwarcia pozycji nie może jej likwidować.
    expect(
      findLiquidationFill(
        [candle(0, 100, 80, 95)],
        90,
        openedAt,
        duration,
      ),
    ).toBeNull();

    // Zamknięcie poniżej progu oznacza likwidację.
    expect(
      findLiquidationFill(
        [candle(0, 100, 80, 85)],
        90,
        openedAt,
        duration,
      ),
    ).toEqual({ price: 85, timestamp: openedAt });
  });

  it("ignoruje świeczniki bez poprawnej ceny", () => {
    expect(
      findLiquidationFill([candle(1_000, 100, 0)], 90, 1_000),
    ).toBeNull();
  });
});

describe("getLiquidationCandleInterval", () => {
  const DAY = 24 * 60 * 60 * 1000;

  it("dobiera interwał do długości okresu", () => {
    expect(getLiquidationCandleInterval(DAY)).toBe("5m");
    expect(getLiquidationCandleInterval(7 * DAY)).toBe("15m");
    expect(getLiquidationCandleInterval(30 * DAY)).toBe("1h");
    expect(getLiquidationCandleInterval(365 * DAY)).toBe("1d");
  });

  it("ogranicza liczbę dni", () => {
    expect(getLiquidationCandleDays(0)).toBe(1);
    expect(getLiquidationCandleDays(10 * DAY)).toBe(11);
    expect(getLiquidationCandleDays(10_000 * DAY)).toBe(3650);
  });

  it("zwraca długość świecznika w ms", () => {
    expect(getLiquidationCandleDurationMs("5m")).toBe(5 * 60 * 1000);
    expect(getLiquidationCandleDurationMs("15m")).toBe(15 * 60 * 1000);
    expect(getLiquidationCandleDurationMs("1h")).toBe(60 * 60 * 1000);
    expect(getLiquidationCandleDurationMs("1d")).toBe(DAY);
  });
});
