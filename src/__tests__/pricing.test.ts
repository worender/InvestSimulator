import { describe, expect, it } from "@jest/globals";

import { BOND_EXCHANGE } from "../bonds";
import { FX_FEE_PERCENT } from "../currency";
import {
  applyFxFeeToAmount,
  applyTradeFee,
  applyTradePricing,
  DEFAULT_ASSET_SPREAD_PERCENT,
  getAssetSpreadPercent,
  getEffectiveUnitPrice,
  isFxMismatch,
} from "../pricing";

const FX = FX_FEE_PERCENT / 100;

describe("getAssetSpreadPercent", () => {
  it("zwraca spread przypisany do waluty", () => {
    expect(getAssetSpreadPercent("USD")).toBe(0.15);
    expect(getAssetSpreadPercent(" pln ")).toBe(0.3);
    expect(getAssetSpreadPercent("try")).toBe(0.5);
  });

  it("dla nieznanej lub brakującej waluty zwraca spread domyślny", () => {
    expect(getAssetSpreadPercent("XYZ")).toBe(DEFAULT_ASSET_SPREAD_PERCENT);
    expect(getAssetSpreadPercent(null)).toBe(DEFAULT_ASSET_SPREAD_PERCENT);
    expect(getAssetSpreadPercent(undefined)).toBe(DEFAULT_ASSET_SPREAD_PERCENT);
    expect(getAssetSpreadPercent("")).toBe(DEFAULT_ASSET_SPREAD_PERCENT);
  });
});

describe("isFxMismatch", () => {
  it("porównuje kody walut bez względu na wielkość liter i spacje", () => {
    expect(isFxMismatch("PLN", " pln ")).toBe(false);
    expect(isFxMismatch("USD", "PLN")).toBe(true);
  });
});

describe("applyTradePricing", () => {
  it("przy zakupie dolicza połowę spreadu, przy sprzedaży ją odejmuje", () => {
    // Spread PLN 0,3% → połowa to 0,15%.
    expect(applyTradePricing(1000, "BUY", "PLN", "PLN")).toBeCloseTo(1001.5);
    expect(applyTradePricing(1000, "SELL", "PLN", "PLN")).toBeCloseTo(998.5);
  });

  it("zakup zawsze kosztuje więcej niż daje sprzedaż", () => {
    for (const currency of ["USD", "PLN", "HUF", "XYZ"]) {
      const buy = applyTradePricing(100, "BUY", currency, "PLN");
      const sell = applyTradePricing(100, "SELL", currency, "PLN");
      expect(buy).toBeGreaterThan(100);
      expect(sell).toBeLessThan(100);
    }
  });

  it("przy innej walucie portfela dolicza opłatę za przewalutowanie", () => {
    const halfSpread = 0.15 / 2 / 100; // USD
    expect(applyTradePricing(1000, "BUY", "USD", "PLN")).toBeCloseTo(
      1000 * (1 + halfSpread) * (1 + FX),
    );
    expect(applyTradePricing(1000, "SELL", "USD", "PLN")).toBeCloseTo(
      1000 * (1 - halfSpread) * (1 - FX),
    );
  });

  it("bez waluty portfela nie nalicza przewalutowania", () => {
    expect(applyTradePricing(1000, "BUY", "USD", null)).toBeCloseTo(1000.75);
  });

  it("obligacje skarbowe kupuje i sprzedaje po cenie nominalnej", () => {
    expect(
      applyTradePricing(100, "BUY", "PLN", "USD", "EDO", BOND_EXCHANGE),
    ).toBe(100);
    expect(applyTradePricing(100, "SELL", "PLN", "PLN", "ots")).toBe(100);
  });

  it("symbol obligacji na innej giełdzie traktuje jak zwykły instrument", () => {
    expect(applyTradePricing(100, "BUY", "PLN", "PLN", "EDO", "GPW")).not.toBe(
      100,
    );
  });

  it("applyTradeFee daje ten sam wynik co applyTradePricing", () => {
    expect(applyTradeFee(250, "SELL", "EUR", "PLN", "SAP.DE", "GER")).toBe(
      applyTradePricing(250, "SELL", "EUR", "PLN", "SAP.DE", "GER"),
    );
  });
});

describe("applyFxFeeToAmount", () => {
  it("dolicza lub odejmuje opłatę za przewalutowanie", () => {
    expect(applyFxFeeToAmount(1000, "BUY")).toBeCloseTo(1000 + 1000 * FX);
    expect(applyFxFeeToAmount(1000, "SELL")).toBeCloseTo(1000 - 1000 * FX);
  });

  it("bez różnicy walut zwraca kwotę bez zmian", () => {
    expect(applyFxFeeToAmount(1000, "BUY", false)).toBe(1000);
  });
});

describe("getEffectiveUnitPrice", () => {
  const rates = { PLN: 1, USD: 4 };

  it("przelicza cenę na walutę portfela i dolicza spread oraz przewalutowanie", () => {
    const halfSpread = 0.15 / 2 / 100;
    expect(getEffectiveUnitPrice(10, "USD", "PLN", rates, "BUY")).toBeCloseTo(
      40 * (1 + halfSpread) * (1 + FX),
    );
  });

  it("w tej samej walucie dolicza tylko spread", () => {
    expect(getEffectiveUnitPrice(100, "PLN", "PLN", rates, "SELL")).toBeCloseTo(
      99.85,
    );
  });
});
