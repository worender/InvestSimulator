import { describe, expect, it } from "@jest/globals";

import {
  convertCurrency,
  currencySymbol,
  formatAmountInput,
  parseAmountInput,
  resolveCurrency,
  roundMoney,
} from "../currency";

describe("resolveCurrency", () => {
  it("rozpoznaje walutę po sufiksie tickera", () => {
    expect(resolveCurrency({ symbol: "PKN.WA" })).toBe("PLN");
    expect(resolveCurrency({ symbol: "CEZ.PR" })).toBe("CZK");
    expect(resolveCurrency({ symbol: "VOD.L" })).toBe("GBP");
    expect(resolveCurrency({ symbol: "7203.T" })).toBe("JPY");
  });

  it("ignoruje wielkość liter i spacje w tickerze", () => {
    expect(resolveCurrency({ symbol: "  pkn.wa " })).toBe("PLN");
  });

  it("sufiks ma pierwszeństwo przed kodem i nazwą giełdy", () => {
    expect(
      resolveCurrency({
        symbol: "CEZ.PR",
        exchange: "GPW",
        exchangeName: "Warsaw",
      }),
    ).toBe("CZK");
  });

  it("bez znanego sufiksu korzysta z kodu giełdy", () => {
    expect(resolveCurrency({ symbol: "CDR", exchange: "gpw" })).toBe("PLN");
    expect(resolveCurrency({ symbol: "BRK.B", exchange: "NYQ" })).toBe("USD");
  });

  it("bez kodu giełdy szuka fragmentu jej nazwy", () => {
    expect(resolveCurrency({ symbol: "X", exchangeName: "Tokyo" })).toBe(
      "JPY",
    );
    expect(
      resolveCurrency({ symbol: "X", exchangeName: "Warsaw Stock Exchange" }),
    ).toBe("PLN");
  });

  it("w ostateczności zwraca USD", () => {
    expect(resolveCurrency({ symbol: "AAPL" })).toBe("USD");
    expect(resolveCurrency({})).toBe("USD");
    expect(
      resolveCurrency({ symbol: "X", exchange: "???", exchangeName: "Mars" }),
    ).toBe("USD");
  });
});

describe("currencySymbol", () => {
  it("zwraca symbol znanej waluty niezależnie od wielkości liter", () => {
    expect(currencySymbol("PLN")).toBe("zł");
    expect(currencySymbol("usd")).toBe("$");
    expect(currencySymbol(" eur ")).toBe("€");
  });

  it("nieznany kod zwraca bez zmian, a brak wartości jako pusty tekst", () => {
    expect(currencySymbol("SAR")).toBe("SAR");
    expect(currencySymbol(undefined)).toBe("");
    expect(currencySymbol("")).toBe("");
  });
});

describe("roundMoney", () => {
  it("zaokrągla do groszy", () => {
    expect(roundMoney(10.004)).toBe(10);
    expect(roundMoney(10.006)).toBe(10.01);
    expect(roundMoney(-2.344)).toBe(-2.34);
  });

  it("poprawnie zaokrągla połówki mimo błędów reprezentacji liczb", () => {
    // 1.005 * 100 w JS daje 100.49999999999999.
    expect(roundMoney(1.005)).toBe(1.01);
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
  });

  it("zwraca 0 zamiast -0 i dla wartości nieskończonych", () => {
    expect(Object.is(roundMoney(-0.001), 0)).toBe(true);
    expect(roundMoney(Number.NaN)).toBe(0);
    expect(roundMoney(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("convertCurrency", () => {
  // Kursy jak w aplikacji: ile PLN kosztuje jednostka waluty.
  const rates = { PLN: 1, EUR: 4.25, USD: 4 };

  it("tę samą walutę zwraca bez przeliczenia", () => {
    expect(convertCurrency(123.45, "PLN", "pln", rates)).toBe(123.45);
  });

  it("przelicza przez kurs do PLN", () => {
    expect(convertCurrency(100, "USD", "PLN", rates)).toBe(400);
    expect(convertCurrency(425, "PLN", "EUR", rates)).toBe(100);
    expect(convertCurrency(100, "EUR", "USD", rates)).toBeCloseTo(106.25);
  });

  it("brakujący kurs traktuje jak 1", () => {
    expect(convertCurrency(10, "GBP", "PLN", rates)).toBe(10);
  });

  it("przy zerowym kursie nie dzieli przez zero", () => {
    expect(convertCurrency(10, "USD", "PLN", { PLN: 1, USD: 0 })).toBe(10);
    expect(convertCurrency(10, "PLN", "USD", { PLN: 1, USD: 0 })).toBe(10);
  });
});

describe("formatAmountInput", () => {
  it("grupuje tysiące spacjami", () => {
    expect(formatAmountInput("1234567")).toBe("1 234 567");
    expect(formatAmountInput("1 2 3 4")).toBe("1 234");
  });

  it("używa przecinka dziesiętnego i obcina do dwóch miejsc", () => {
    expect(formatAmountInput("1234.5")).toBe("1 234,5");
    expect(formatAmountInput("1234,567")).toBe("1 234,56");
  });

  it("zostawia przecinek na końcu, żeby można było dopisać grosze", () => {
    expect(formatAmountInput("12,")).toBe("12,");
    expect(formatAmountInput(",")).toBe("0,");
    expect(formatAmountInput(",5")).toBe("0,5");
  });

  it("usuwa wiodące zera i znaki inne niż cyfry", () => {
    expect(formatAmountInput("0005")).toBe("5");
    expect(formatAmountInput("0")).toBe("0");
    expect(formatAmountInput("12a3")).toBe("123");
    expect(formatAmountInput("abc")).toBe("");
    expect(formatAmountInput("")).toBe("");
  });
});

describe("parseAmountInput", () => {
  it("odczytuje kwotę sformatowaną przez formatAmountInput", () => {
    expect(parseAmountInput("1 234,56")).toBe(1234.56);
    expect(parseAmountInput(formatAmountInput("98765,4"))).toBe(98765.4);
  });

  it("akceptuje kropkę jako separator dziesiętny", () => {
    expect(parseAmountInput("10.5")).toBe(10.5);
  });

  it("niepoprawny lub pusty tekst zamienia na 0", () => {
    expect(parseAmountInput("")).toBe(0);
    expect(parseAmountInput("abc")).toBe(0);
    expect(parseAmountInput("0,")).toBe(0);
  });
});
