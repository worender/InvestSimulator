import { describe, expect, it } from "@jest/globals";

import { CAPITAL_GAINS_TAX_PERCENT, calculateCapitalGainsTax } from "../tax";

describe("capital gains tax", () => {
  it("pobiera 19% od dodatniego zysku", () => {
    expect(CAPITAL_GAINS_TAX_PERCENT).toBe(19);
    expect(calculateCapitalGainsTax(1000)).toBeCloseTo(190);
    expect(calculateCapitalGainsTax(123.45)).toBeCloseTo(23.4555);
  });

  it("nie pobiera podatku przy braku zysku lub stracie", () => {
    expect(calculateCapitalGainsTax(0)).toBe(0);
    expect(calculateCapitalGainsTax(-500)).toBe(0);
  });

  it("ignoruje niepoprawne dane", () => {
    expect(calculateCapitalGainsTax(Number.NaN)).toBe(0);
    expect(calculateCapitalGainsTax(Number.POSITIVE_INFINITY)).toBe(0);
  });
});
