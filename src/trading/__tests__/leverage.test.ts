import { describe, expect, it } from "@jest/globals";

import {
  DEFAULT_LEVERAGE,
  getDefaultLeverage,
  getMarginAmount,
  getMaxLeverage,
  isValidLeverage,
} from "../leverage";

describe("leverage", () => {
  it("domyślnie nie stosuje dźwigni", () => {
    expect(DEFAULT_LEVERAGE).toBe(1);
    expect(getDefaultLeverage()).toBe(1);
  });

  it("ustala maksymalną dźwignię per filar", () => {
    expect(getMaxLeverage("cfd")).toBe(10);
    expect(getMaxLeverage("crypto")).toBe(5);
    expect(getMaxLeverage("stocks")).toBe(1);
    expect(getMaxLeverage("bonds")).toBe(1);
    expect(getMaxLeverage("etf")).toBe(1);
    expect(getMaxLeverage(null)).toBe(1);
  });

  it("waliduje dźwignię względem limitu filaru", () => {
    expect(isValidLeverage(1, "cfd")).toBe(true);
    expect(isValidLeverage(10, "cfd")).toBe(true);
    expect(isValidLeverage(11, "cfd")).toBe(false);
    expect(isValidLeverage(0, "cfd")).toBe(false);
    expect(isValidLeverage(5, "crypto")).toBe(true);
    expect(isValidLeverage(6, "crypto")).toBe(false);
    expect(isValidLeverage(2, "stocks")).toBe(false);
  });

  it("wylicza depozyt i equity pozycji", () => {
    expect(getMarginAmount(1000, 5)).toBe(200);
    expect(getMarginAmount(1000, 0)).toBe(1000);
    expect(getMarginAmount(0, 5)).toBe(0);
  });
});
