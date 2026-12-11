import { describe, expect, it } from "@jest/globals";

import { resolveCurrency } from "../currency";
import {
  getMarketDetailTemplate,
  MARKET_CATEGORY_LABELS,
  MARKET_INSTRUMENT_INFO,
  resolveMarketCategory,
  type InstrumentMarketCategory,
} from "../instrumentCategories";
import {
  FIXED_MARKET_INSTRUMENTS,
  isDynamicMarketTab,
  isFixedMarketTab,
  MARKET_SECTION_LABELS,
  MARKET_TABS,
} from "../marketTabs";
import {
  getPillarOption,
  PORTFOLIO_PILLARS,
  resolvePillarFromQuoteType,
  resolvePillarKey,
} from "../portfolio/pillars";

const MARKET_CATEGORIES = Object.keys(
  MARKET_CATEGORY_LABELS,
) as InstrumentMarketCategory[];

describe("resolveMarketCategory", () => {
  it("mapuje kategorię portfela, filtra i rynku", () => {
    expect(resolveMarketCategory({ category: "STOCKS" })).toBe("stocks");
    expect(resolveMarketCategory({ category: "etf_funds" })).toBe("etf");
    expect(resolveMarketCategory({ category: "BONDS" })).toBe("bonds");
    expect(resolveMarketCategory({ category: "CFD" })).toBe("cfd");
    expect(resolveMarketCategory({ category: "crypto" })).toBe("crypto");
  });

  it("dla wspólnej kategorii CFD/krypto rozróżnia po symbolu i giełdzie", () => {
    expect(
      resolveMarketCategory({ category: "cfd_crypto", symbol: "BTC-USD" }),
    ).toBe("crypto");
    expect(
      resolveMarketCategory({
        category: "cfd_crypto",
        symbol: "XYZ",
        exchange: "ccc",
      }),
    ).toBe("crypto");
    expect(
      resolveMarketCategory({ category: "cfd_crypto", symbol: "^GSPC" }),
    ).toBe("cfd");
  });

  it("bez kategorii rozpoznaje obligacje, krypto, CFD i akcje", () => {
    expect(resolveMarketCategory({ symbol: "EDO" })).toBe("bonds");
    expect(resolveMarketCategory({ symbol: "ETH-USD" })).toBe("crypto");
    expect(resolveMarketCategory({ symbol: "^GSPC" })).toBe("cfd");
    expect(resolveMarketCategory({ symbol: "GC=F" })).toBe("cfd");
    expect(resolveMarketCategory({ symbol: "EURUSD=X" })).toBe("cfd");
    expect(resolveMarketCategory({ symbol: "XYZ", exchange: "forex" })).toBe(
      "cfd",
    );
    expect(resolveMarketCategory({ symbol: "PKO", exchange: "GPW" })).toBe(
      "stocks",
    );
    expect(resolveMarketCategory({})).toBe("stocks");
  });

  it("symbol obligacji na zwykłej giełdzie nie jest obligacją", () => {
    expect(resolveMarketCategory({ symbol: "EDO", exchange: "NYSE" })).toBe(
      "stocks",
    );
  });
});

describe("dane kategorii rynkowych", () => {
  it("każda kategoria ma etykietę, opis i szablon szczegółów", () => {
    for (const category of MARKET_CATEGORIES) {
      expect(MARKET_CATEGORY_LABELS[category]).toBeTruthy();
      expect(MARKET_INSTRUMENT_INFO[category].description).toBeTruthy();
      expect(getMarketDetailTemplate(category).length).toBeGreaterThan(0);
    }
  });

  it("szablony mają unikalne sekcje i pola", () => {
    for (const category of MARKET_CATEGORIES) {
      const sections = getMarketDetailTemplate(category);
      const sectionKeys = sections.map((section) => section.key);
      expect(new Set(sectionKeys).size).toBe(sectionKeys.length);
      for (const section of sections) {
        const fieldKeys = section.fields.map((field) => field.key);
        expect(new Set(fieldKeys).size).toBe(fieldKeys.length);
      }
    }
  });

  it("bez kategorii zwraca szablon akcji", () => {
    expect(getMarketDetailTemplate()).toBe(getMarketDetailTemplate("stocks"));
  });
});

describe("filary portfela", () => {
  it("każda kategoria rynkowa ma dokładnie jeden filar", () => {
    const keys = PORTFOLIO_PILLARS.map((pillar) => pillar.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual([...MARKET_CATEGORIES].sort());
  });

  it("getPillarOption zwraca filar po kluczu", () => {
    expect(getPillarOption("crypto").title).toBe("Krypto");
    expect(getPillarOption("etf").key).toBe("etf");
  });

  it("resolvePillarKey używa rodzaju, a gdy go brak — nazwy kategorii", () => {
    expect(resolvePillarKey("cfd", "Obligacje")).toBe("cfd");
    expect(resolvePillarKey(null, "Moje obligacje")).toBe("bonds");
    expect(resolvePillarKey(undefined, "Krypto")).toBe("crypto");
    expect(resolvePillarKey("", "Fundusze")).toBe("etf");
    expect(resolvePillarKey("nieznany", "CFD na złoto")).toBe("cfd");
    expect(resolvePillarKey(null, null)).toBe("stocks");
  });

  it("resolvePillarFromQuoteType rozpoznaje typ notowania z Yahoo", () => {
    expect(resolvePillarFromQuoteType("ETF")).toBe("etf");
    expect(resolvePillarFromQuoteType("mutualfund")).toBe("etf");
    expect(resolvePillarFromQuoteType("CRYPTOCURRENCY")).toBe("crypto");
    expect(resolvePillarFromQuoteType("BOND")).toBe("bonds");
    expect(resolvePillarFromQuoteType("FUTURE")).toBe("cfd");
    expect(resolvePillarFromQuoteType("CURRENCY")).toBe("cfd");
    expect(resolvePillarFromQuoteType(" equity ")).toBe("stocks");
  });

  it("bez typu notowania rozpoznaje filar po symbolu", () => {
    expect(resolvePillarFromQuoteType(null, "BTC-USD")).toBe("crypto");
    expect(resolvePillarFromQuoteType(undefined, "EDO")).toBe("bonds");
    expect(resolvePillarFromQuoteType("", "AAPL", "NASDAQ")).toBe("stocks");
  });
});

describe("zakładki rynku", () => {
  it("każda zakładka ma unikalny klucz i nagłówek sekcji", () => {
    const keys = MARKET_TABS.map((tab) => tab.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual(Object.keys(MARKET_SECTION_LABELS).sort());
  });

  it("zakładki stałe mają listę instrumentów, a dynamiczne nie", () => {
    const fixed = MARKET_TABS.filter((tab) => isFixedMarketTab(tab.key)).map(
      (tab) => tab.key,
    );
    expect(fixed.sort()).toEqual(Object.keys(FIXED_MARKET_INSTRUMENTS).sort());

    for (const tab of MARKET_TABS) {
      expect(isFixedMarketTab(tab.key) && isDynamicMarketTab(tab.key)).toBe(
        false,
      );
    }
    expect(isDynamicMarketTab("gainers")).toBe(true);
    expect(isDynamicMarketTab("watchlist")).toBe(false);
  });

  it("listy instrumentów nie mają duplikatów ani pustych pól", () => {
    for (const [tab, instruments] of Object.entries(FIXED_MARKET_INSTRUMENTS)) {
      expect(instruments.length).toBeGreaterThan(0);
      const symbols = instruments.map((item) => item.symbol);
      expect({
        tab,
        duplicates: symbols.length - new Set(symbols).size,
      }).toEqual({ tab, duplicates: 0 });
      for (const item of instruments) {
        expect(item.symbol.trim()).toBe(item.symbol);
        expect(item.name).toBeTruthy();
        expect(item.exchange).toBeTruthy();
      }
    }
  });

  it("instrumenty z zakładek CFD i Krypto rozpoznają się w swojej kategorii", () => {
    for (const item of FIXED_MARKET_INSTRUMENTS.crypto) {
      expect({
        symbol: item.symbol,
        category: resolveMarketCategory(item),
      }).toEqual({ symbol: item.symbol, category: "crypto" });
    }
    for (const item of FIXED_MARKET_INSTRUMENTS.cfd) {
      expect({
        symbol: item.symbol,
        category: resolveMarketCategory(item),
      }).toEqual({ symbol: item.symbol, category: "cfd" });
    }
  });

  it("spółki z GPW są notowane w PLN", () => {
    for (const item of FIXED_MARKET_INSTRUMENTS.pl) {
      expect(item.currency ?? resolveCurrency(item)).toBe("PLN");
      expect(resolveCurrency(item)).toBe("PLN");
    }
  });
});
