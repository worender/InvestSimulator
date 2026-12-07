import { describe, expect, it } from "@jest/globals";

import {
  ANNUAL_FINANCING_RATE,
  calculateFinancingCost,
  getFinancingRate,
} from "../financing";

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

describe("financing", () => {
  it("nie nalicza kosztu dla akcji, obligacji i ETF", () => {
    expect(getFinancingRate("stocks")).toBe(0);
    expect(getFinancingRate("bonds")).toBe(0);
    expect(getFinancingRate("etf")).toBe(0);
    expect(getFinancingRate(null)).toBe(0);
  });

  it("nalicza koszt tylko dla dźwigniowych filarów", () => {
    expect(getFinancingRate("cfd")).toBe(ANNUAL_FINANCING_RATE.cfd);
    expect(getFinancingRate("crypto")).toBe(ANNUAL_FINANCING_RATE.crypto);
    expect(getFinancingRate("cfd")).toBeGreaterThan(0);
    expect(getFinancingRate("crypto")).toBeGreaterThan(0);
  });

  it("liczy koszt proporcjonalnie do pożyczonej kwoty i czasu", () => {
    expect(calculateFinancingCost(1000, 0.1, 0, YEAR_MS)).toBeCloseTo(100);
    expect(calculateFinancingCost(1000, 0.1, 0, YEAR_MS / 2)).toBeCloseTo(50);
    expect(calculateFinancingCost(1000, 0.1, 0, 0)).toBe(0);
  });

  it("ignoruje niepoprawne dane", () => {
    expect(calculateFinancingCost(0, 0.1, 0, YEAR_MS)).toBe(0);
    expect(calculateFinancingCost(1000, 0, 0, YEAR_MS)).toBe(0);
    expect(calculateFinancingCost(1000, 0.1, YEAR_MS, 0)).toBe(0);
  });
});
