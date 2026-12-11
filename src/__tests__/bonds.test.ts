import { describe, expect, it } from "@jest/globals";

import {
  BOND_EXCHANGE,
  BOND_EXCHANGE_NAME,
  BOND_NOMINAL_VALUE,
  formatBondDate,
  formatBondDecimal,
  getBondAccruedUnitValue,
  getBondEarlyRedemptionFeeLabel,
  getBondEarlyRedemptionWarning,
  getBondMaturityLabel,
  getBondMaturityUnitValue,
  getBondRateLabel,
  getBondRedemptionDate,
  getTreasuryBond,
  isTreasuryBond,
  searchTreasuryBonds,
  TREASURY_BONDS,
  type TreasuryBond,
} from "../bonds";

const bond = (symbol: string): TreasuryBond => {
  const found = getTreasuryBond(symbol);
  if (!found) throw new Error(`Brak obligacji ${symbol}`);
  return found;
};

describe("katalog obligacji", () => {
  it("ma unikalne symbole i spójne dane", () => {
    const symbols = TREASURY_BONDS.map((item) => item.symbol);
    expect(new Set(symbols).size).toBe(symbols.length);

    for (const item of TREASURY_BONDS) {
      expect(item.ratePercent).toBeGreaterThan(0);
      expect(item.maturityMonths).toBeGreaterThan(0);
      expect(item.earlyRedemptionFeePln).toBeGreaterThanOrEqual(0);
      expect(item.qa.length).toBeGreaterThan(0);
      // Obligacje o zmiennym i indeksowanym oprocentowaniu muszą mieć marżę.
      if (item.rateType !== "stałe") {
        expect(item.marginPercent).toBeDefined();
      }
    }
  });
});

describe("getTreasuryBond / isTreasuryBond", () => {
  it("znajduje obligację po symbolu bez względu na wielkość liter", () => {
    expect(getTreasuryBond(" edo ")?.symbol).toBe("EDO");
    expect(getTreasuryBond("AAPL")).toBeNull();
    expect(getTreasuryBond(null)).toBeNull();
    expect(getTreasuryBond("")).toBeNull();
  });

  it("uznaje obligację tylko na giełdzie obligacji lub bez podanej giełdy", () => {
    expect(isTreasuryBond("EDO")).toBe(true);
    expect(isTreasuryBond("EDO", BOND_EXCHANGE)).toBe(true);
    expect(isTreasuryBond("EDO", BOND_EXCHANGE_NAME.toLowerCase())).toBe(true);
    expect(isTreasuryBond("EDO", "GPW")).toBe(false);
    expect(isTreasuryBond("AAPL", BOND_EXCHANGE)).toBe(false);
  });
});

describe("searchTreasuryBonds", () => {
  it("wymaga co najmniej dwóch znaków", () => {
    expect(searchTreasuryBonds("")).toEqual([]);
    expect(searchTreasuryBonds(" e ")).toEqual([]);
  });

  it("szuka po symbolu, nazwie, typie oprocentowania i stawce", () => {
    expect(searchTreasuryBonds("edo").map((item) => item.symbol)).toContain(
      "EDO",
    );
    expect(searchTreasuryBonds("10-letnie").map((item) => item.symbol)).toEqual(
      ["EDO"],
    );
    const indexed = searchTreasuryBonds("inflacją").map((item) => item.symbol);
    expect(indexed).toEqual(
      expect.arrayContaining(["COI", "ROS", "EDO", "ROD"]),
    );
    expect(searchTreasuryBonds("5.35%").map((item) => item.symbol)).toEqual([
      "EDO",
    ]);
  });

  it("nie znajduje niczego dla obcej frazy", () => {
    expect(searchTreasuryBonds("bitcoin")).toEqual([]);
  });
});

describe("getBondRedemptionDate", () => {
  it("dodaje okres zapadalności w miesiącach", () => {
    const purchase = new Date(2024, 0, 15).getTime();
    expect(getBondRedemptionDate(bond("OTS"), purchase)).toEqual(
      new Date(2024, 3, 15),
    );
    expect(getBondRedemptionDate(bond("EDO"), purchase)).toEqual(
      new Date(2034, 0, 15),
    );
  });

  it("dla dnia, którego brakuje w miesiącu wykupu, wybiera ostatni dzień miesiąca", () => {
    // 30 listopada + 3 miesiące → luty nie ma 30 dni.
    expect(
      getBondRedemptionDate(bond("OTS"), new Date(2023, 10, 30).getTime()),
    ).toEqual(new Date(2024, 1, 29));
    expect(
      getBondRedemptionDate(bond("OTS"), new Date(2024, 10, 30).getTime()),
    ).toEqual(new Date(2025, 1, 28));
  });

  it("zachowuje godzinę zakupu", () => {
    const purchase = new Date(2024, 4, 10, 13, 45);
    const redemption = getBondRedemptionDate(bond("ROR"), purchase.getTime());
    expect(redemption.getHours()).toBe(13);
    expect(redemption.getMinutes()).toBe(45);
  });
});

describe("getBondMaturityUnitValue", () => {
  it("bez kapitalizacji nalicza odsetki proste", () => {
    // OTS: 2% rocznie przez 3 miesiące.
    expect(getBondMaturityUnitValue(bond("OTS"))).toBeCloseTo(100.5);
    // DOR: 4,15% przez 2 lata.
    expect(getBondMaturityUnitValue(bond("DOR"))).toBeCloseTo(108.3);
  });

  it("z roczną kapitalizacją nalicza odsetki składane", () => {
    // TOS: 4,4% przez 3 lata.
    expect(getBondMaturityUnitValue(bond("TOS"))).toBeCloseTo(100 * 1.044 ** 3);
  });
});

describe("getBondAccruedUnitValue", () => {
  const purchase = new Date(2024, 0, 1).getTime();
  const DAY = 24 * 60 * 60 * 1000;

  it("w dniu zakupu i przed nim równa się wartości nominalnej", () => {
    expect(getBondAccruedUnitValue(bond("EDO"), purchase, purchase)).toBe(
      BOND_NOMINAL_VALUE,
    );
    expect(getBondAccruedUnitValue(bond("EDO"), purchase, purchase - DAY)).toBe(
      BOND_NOMINAL_VALUE,
    );
  });

  it("rośnie z upływem czasu", () => {
    const after30 = getBondAccruedUnitValue(
      bond("TOS"),
      purchase,
      purchase + 30 * DAY,
    );
    const after60 = getBondAccruedUnitValue(
      bond("TOS"),
      purchase,
      purchase + 60 * DAY,
    );
    expect(after30).toBeGreaterThan(BOND_NOMINAL_VALUE);
    expect(after60).toBeGreaterThan(after30);
  });

  it("po dniu wykupu przestaje rosnąć i jest bliska wartości w terminie", () => {
    const tos = bond("TOS");
    const redemption = getBondRedemptionDate(tos, purchase).getTime();
    const atRedemption = getBondAccruedUnitValue(tos, purchase, redemption);
    expect(getBondAccruedUnitValue(tos, purchase, redemption + 365 * DAY)).toBe(
      atRedemption,
    );
    expect(atRedemption).toBeCloseTo(getBondMaturityUnitValue(tos), 1);
  });
});

describe("etykiety obligacji", () => {
  it("formatuje liczby i daty po polsku", () => {
    expect(formatBondDecimal(5.35)).toBe("5,35");
    expect(formatBondDecimal(2)).toBe("2,00");
    expect(formatBondDate(new Date(2034, 0, 5))).toBe("05.01.2034");
  });

  it("opisuje oprocentowanie zależnie od jego typu", () => {
    expect(getBondRateLabel(bond("OTS"))).toBe("2,00% w skali roku, stałe");
    expect(getBondRateLabel(bond("DOR"))).toBe(
      "4,15% w pierwszym okresie, następnie stopa referencyjna NBP + 0,15%",
    );
    expect(getBondRateLabel(bond("EDO"))).toBe(
      "5,35% w pierwszym okresie, następnie inflacja + 2,00%",
    );
  });

  it("odmienia okres zapadalności", () => {
    expect(getBondMaturityLabel(bond("OTS"))).toBe("3 miesiące");
    expect(getBondMaturityLabel(bond("ROR"))).toBe("1 rok");
    expect(getBondMaturityLabel(bond("DOR"))).toBe("2 lata");
    expect(getBondMaturityLabel(bond("COI"))).toBe("4 lata");
    expect(getBondMaturityLabel(bond("ROS"))).toBe("6 lat");
    expect(getBondMaturityLabel(bond("EDO"))).toBe("10 lat");
    expect(getBondMaturityLabel(bond("ROD"))).toBe("12 lat");
  });

  it("opisuje opłatę za przedterminowy wykup", () => {
    expect(getBondEarlyRedemptionFeeLabel(bond("OTS"))).toBe(
      "Brak opłaty, ale odsetki nie są naliczane",
    );
    expect(getBondEarlyRedemptionFeeLabel(bond("ROR"))).toBe(
      "0,50 zł za sztukę",
    );
    expect(getBondEarlyRedemptionWarning(bond("OTS"))).toContain(
      "utratę naliczonych odsetek",
    );
    expect(getBondEarlyRedemptionWarning(bond("EDO"))).toContain(
      "opłaty 3,00 zł za sztukę",
    );
  });
});
