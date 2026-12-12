import { beforeEach, describe, expect, it } from "@jest/globals";

import {
  convertForDisplay,
  displayCurrency,
  displayRateLabel,
  displaySymbol,
  FALLBACK_RATES,
  formatMoneyForDisplay,
  getDisplayCurrencyState,
  setDisplayCurrencyState,
} from "../displayCurrency";

// Intl w języku polskim grupuje tysiące niełamliwą spacją — w asercjach
// zamieniamy ją na zwykłą, żeby oczekiwane teksty były czytelne.
const plain = (text: string) => text.replace(/[  ]/g, " ");

const RATES = { PLN: 1, EUR: 4.25, USD: 4 };

const singleCurrency = (currency: "PLN" | "EUR" | "USD") =>
  setDisplayCurrencyState({ multiCurrency: false, currency, rates: RATES });

beforeEach(() => {
  setDisplayCurrencyState({
    multiCurrency: true,
    currency: "PLN",
    rates: RATES,
  });
});

describe("setDisplayCurrencyState / getDisplayCurrencyState", () => {
  it("uzupełnia brakujące kursy wartościami zapasowymi", () => {
    setDisplayCurrencyState({
      multiCurrency: false,
      currency: "PLN",
      rates: { USD: 3.9 },
    });
    expect(getDisplayCurrencyState().rates).toEqual({
      ...FALLBACK_RATES,
      USD: 3.9,
    });
  });

  it("nie podmienia stanu, gdy ustawienia się nie zmieniły", () => {
    const before = getDisplayCurrencyState();
    setDisplayCurrencyState({
      multiCurrency: true,
      currency: "PLN",
      rates: { ...RATES },
    });
    expect(getDisplayCurrencyState()).toBe(before);
  });

  it("podmienia stan po zmianie kursu", () => {
    const before = getDisplayCurrencyState();
    setDisplayCurrencyState({
      multiCurrency: true,
      currency: "PLN",
      rates: { ...RATES, USD: 4.1 },
    });
    expect(getDisplayCurrencyState()).not.toBe(before);
    expect(getDisplayCurrencyState().rates.USD).toBe(4.1);
  });
});

describe("convertForDisplay", () => {
  it("w trybie wielu walut nie przelicza kwot", () => {
    expect(convertForDisplay(10, "USD")).toBe(10);
  });

  it("w trybie jednej waluty przelicza na walutę rozliczeniową", () => {
    singleCurrency("PLN");
    expect(convertForDisplay(10, "USD")).toBe(40);
    expect(convertForDisplay(10, "usd")).toBe(40);
    // Brak waluty źródłowej oznacza PLN.
    expect(convertForDisplay(10)).toBe(10);

    singleCurrency("EUR");
    expect(convertForDisplay(425, "PLN")).toBe(100);
  });

  it("nieznaną walutę traktuje jak kurs 1, a NaN i nieskończoność zwraca bez zmian", () => {
    singleCurrency("PLN");
    expect(convertForDisplay(10, "XYZ")).toBe(10);
    expect(convertForDisplay(Number.NaN, "USD")).toBeNaN();
    expect(convertForDisplay(Number.POSITIVE_INFINITY, "USD")).toBe(
      Number.POSITIVE_INFINITY,
    );
  });
});

describe("displayCurrency / displaySymbol", () => {
  it("w trybie wielu walut pokazuje walutę źródłową", () => {
    expect(displayCurrency("usd")).toBe("USD");
    expect(displaySymbol("USD")).toBe("$");
    // Tekst, który nie jest kodem waluty, zostaje bez zmian.
    expect(displayCurrency("pkt")).toBe("PKT");
    expect(displayCurrency("pkt.")).toBe("pkt.");
    expect(displaySymbol("pkt.")).toBe("pkt.");
  });

  it("bez waluty źródłowej pokazuje walutę rozliczeniową", () => {
    expect(displayCurrency()).toBe("PLN");
    expect(displaySymbol()).toBe("zł");
  });

  it("w trybie jednej waluty zawsze pokazuje walutę rozliczeniową", () => {
    singleCurrency("EUR");
    expect(displayCurrency("USD")).toBe("EUR");
    expect(displaySymbol("USD")).toBe("€");
  });
});

describe("formatMoneyForDisplay", () => {
  it("formatuje po polsku z dwoma miejscami po przecinku", () => {
    expect(plain(formatMoneyForDisplay(12345.5, "USD"))).toBe("12 345,50 $");
    expect(plain(formatMoneyForDisplay(0, "PLN"))).toBe("0,00 zł");
  });

  it("pomija znak minus (dodaje go wywołujący)", () => {
    expect(plain(formatMoneyForDisplay(-42.1, "EUR"))).toBe("42,10 €");
  });

  it("przelicza kwotę w trybie jednej waluty", () => {
    singleCurrency("PLN");
    expect(plain(formatMoneyForDisplay(10, "USD"))).toBe("40,00 zł");
  });

  it("pozwala nadpisać liczbę miejsc po przecinku", () => {
    expect(
      plain(
        formatMoneyForDisplay(1.23456, "USD", {
          minimumFractionDigits: 4,
          maximumFractionDigits: 4,
        }),
      ),
    ).toBe("1,2346 $");
  });
});

describe("displayRateLabel", () => {
  it("pokazuje kurs z czterema miejscami po przecinku", () => {
    expect(displayRateLabel("EUR", RATES)).toBe("1 EUR = 4,2500 zł");
  });

  it("bez kursu korzysta z kursu zapasowego", () => {
    expect(displayRateLabel("USD", {})).toBe("1 USD = 4,0000 zł");
  });
});
