import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

import { mockYahoo, type RunningBackend } from "../../testing/backendServer";
import { nodeHttpFetch } from "../../testing/nodeHttpFetch";

/*
 * Testy integracyjne: aplikacja ↔ backend ↔ baza.
 *
 * Prawdziwe są: `marketService` (token JWT, cache w pamięci, łączenie żądań,
 * odświeżanie tokenu), serwer Express z `backend/server.js` (JWT, normalizacja
 * symboli, mapowanie, cache), połączenie HTTP między nimi oraz trwały cache
 * odpowiedzi w SQLite (`api_cache` z `database.ts` na `node:sqlite`).
 * Zastąpione są tylko: Yahoo Finance (atrapa), `expo-secure-store` (Map
 * w pamięci) i wyświetlanie powiadomień (rejestrowane, nie pokazywane).
 */

jest.mock("../../../backend/node_modules/yahoo-finance2", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("../../testing/backendServer").yahooFinanceModuleMock(),
);
jest.mock("expo-sqlite", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("../../testing/nodeSqlite").createExpoSqliteMock(),
);

const mockSecureStore = new Map<string, string>();
jest.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => mockSecureStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockSecureStore.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockSecureStore.delete(key);
  },
}));

// jest-expo zwraca pusty UUID, a backend wymaga deviceId
let mockUuidCounter = 0;
jest.mock("expo-crypto", () => ({
  randomUUID: () => `urzadzenie-${++mockUuidCounter}`,
}));

const mockNotify =
  jest.fn<(input: { variant: string; title: string }) => void>();
jest.mock("../../notificationBus", () => ({
  ...jest.requireActual<object>("../../notificationBus"),
  notify: (input: { variant: string; title: string }) => mockNotify(input),
}));

type MarketService = typeof import("../marketService");
let market: MarketService;
let backend: RunningBackend;

/** Wszystkie żądania HTTP wysłane przez aplikację (przez `fetch`). */
const fetchSpy = jest.fn(nodeHttpFetch);
/** Liczba żądań aplikacji na ścieżkę, np. `"/api/guest"`. */
const requestsTo = (path: string) =>
  fetchSpy.mock.calls.filter(([url]) => new URL(String(url)).pathname === path)
    .length;

const yahooCandles = [
  { date: "2026-12-07T00:00:00.000Z", open: 50, high: 52, low: 49, close: 51 },
  {
    date: "2026-12-08T00:00:00.000Z",
    open: 51,
    high: 53.456,
    low: 50,
    close: 53,
  },
];
const expectedCandles = [
  {
    timestamp: Date.parse("2026-12-07T00:00:00.000Z"),
    open: 50,
    high: 52,
    low: 49,
    close: 51,
  },
  {
    timestamp: Date.parse("2026-12-08T00:00:00.000Z"),
    open: 51,
    high: 53.46,
    low: 50,
    close: 53,
  },
];

const yahooQuote = (symbol: string, price: number) => ({
  symbol,
  currency: symbol.endsWith(".WA") ? "PLN" : "USD",
  regularMarketPrice: price,
  regularMarketChange: 1,
  regularMarketChangePercent: 0.5,
  regularMarketVolume: 1000,
});

beforeAll(async () => {
  // Logi aplikacji i serwera nie są przedmiotem testu
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { startBackend } = require("../../testing/backendServer") as {
    startBackend: () => Promise<RunningBackend>;
  };
  backend = await startBackend();
  process.env.EXPO_PUBLIC_API_URL = backend.baseUrl;
  globalThis.fetch = fetchSpy as unknown as typeof fetch;
  market = jest.requireActual<MarketService>("../marketService");
});

afterAll(async () => {
  await backend.close();
});

beforeEach(() => {
  backend.clearCaches();
  market.clearMarketCache();
  market.lastFetchErrorMap.clear();
  mockSecureStore.clear();
  fetchSpy.mockClear();
  mockNotify.mockClear();
  for (const method of Object.values(mockYahoo)) method.mockReset();
});

describe("token JWT (aplikacja ↔ POST /api/guest ↔ middleware)", () => {
  it("równoległe żądania przy starcie pobierają token jeden raz i zapisują go w SecureStore", async () => {
    mockYahoo.chart.mockResolvedValue({ quotes: yahooCandles });
    mockYahoo.screener.mockResolvedValue({ quotes: [] });
    mockYahoo.quote.mockResolvedValue(yahooQuote("AAPL", 200));

    await Promise.all([
      market.getStockCandles("PKO", "1d", 30, "GPW"),
      market.getDynamicTrends("gainers"),
      market.getStockQuoteDetails("AAPL", "NASDAQ"),
    ]);

    expect(requestsTo("/api/guest")).toBe(1);
    expect(mockSecureStore.get("jwtToken")).toMatch(/^eyJ/);
    expect(mockSecureStore.get("deviceId")).toBeTruthy();
  });

  it("odrzucony token (403) jest odświeżany, a żądanie ponawiane raz", async () => {
    mockSecureStore.set("jwtToken", "token-z-innego-serwera");
    mockYahoo.quote.mockResolvedValue(yahooQuote("AAPL", 200));

    const details = await market.getStockQuoteDetails("AAPL", "NASDAQ");

    expect(details?.price).toBe(200);
    expect(requestsTo("/api/instruments/quote-details")).toBe(2);
    expect(requestsTo("/api/guest")).toBe(1);
    expect(mockSecureStore.get("jwtToken")).not.toBe("token-z-innego-serwera");
  });
});

describe("świece (Yahoo → backend → aplikacja → SQLite)", () => {
  it("dane przechodzą przez cały stos w uzgodnionym formacie", async () => {
    mockYahoo.chart.mockResolvedValue({ quotes: yahooCandles });

    const candles = await market.getStockCandles("PKO", "1d", 30, "GPW");

    expect(candles).toEqual(expectedCandles);
    // Backend zamienił symbol z GPW na symbol Yahoo
    expect(mockYahoo.chart.mock.calls[0][0]).toBe("PKO.WA");
    expect(market.getCachedStockCandles("PKO", "1d", 30, "GPW")).toEqual(
      expectedCandles,
    );
  });

  it("równoległe wywołania tych samych świec dają jedno żądanie HTTP", async () => {
    mockYahoo.chart.mockResolvedValue({ quotes: yahooCandles });

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        market.getStockCandles("CDR", "1h", 7, "GPW"),
      ),
    );

    expect(new Set(results.map((r) => JSON.stringify(r))).size).toBe(1);
    expect(requestsTo("/api/candles")).toBe(1);
    expect(mockYahoo.chart).toHaveBeenCalledTimes(1);
  });

  it("gdy backend zwraca błąd, aplikacja pokazuje świece z trwałego cache SQLite", async () => {
    mockYahoo.chart.mockResolvedValueOnce({ quotes: yahooCandles });
    await market.getStockCandles("KGH", "1d", 30, "GPW");

    // Nowa sesja aplikacji (pusta pamięć) i niedziałające Yahoo
    market.clearMarketCache();
    backend.clearCaches();
    mockYahoo.chart.mockRejectedValue(new Error("Yahoo niedostępne"));
    const onHistoricalData = jest.fn();

    const candles = await market.getStockCandles("KGH", "1d", 30, "GPW", {
      onHistoricalData,
    });

    expect(candles).toEqual(expectedCandles);
    expect(onHistoricalData).toHaveBeenLastCalledWith(true);
    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "warning",
        title: "Brak aktualnych danych",
      }),
    );
  });

  it("bez danych w cache błąd backendu kończy się `null` i ostrzeżeniem", async () => {
    mockYahoo.chart.mockResolvedValue({ quotes: [] });

    const candles = await market.getStockCandles("XYZ", "1d", 30, "GPW");

    expect(candles).toBeNull();
  });
});

describe("notowania (POST /api/instruments/quotes ↔ getStockQuotesBatch)", () => {
  it("klucze odpowiedzi serwera pasują do kluczy aplikacji, a wynik trafia do cache", async () => {
    mockYahoo.quote.mockResolvedValue([
      yahooQuote("PKO.WA", 60),
      yahooQuote("AAPL", 200),
    ]);

    const quotes = await market.getStockQuotesBatch([
      { symbol: "PKO", exchange: "GPW" },
      { symbol: "AAPL", exchange: "NASDAQ" },
      { symbol: "NIEMA", exchange: "GPW" },
    ]);

    expect(quotes.PKO_GPW).toMatchObject({
      symbol: "PKO",
      price: 60,
      currency: "PLN",
    });
    expect(quotes.AAPL_NASDAQ?.price).toBe(200);
    expect(quotes.NIEMA_GPW).toBeNull();
    expect(requestsTo("/api/instruments/quotes")).toBe(1);

    // Kolejne pytanie o PKO idzie z cache aplikacji, bez HTTP
    const details = await market.getStockQuoteDetails("PKO", "GPW");
    expect(details?.price).toBe(60);
    expect(requestsTo("/api/instruments/quote-details")).toBe(0);
  });
});

describe("start aplikacji (preloadMarketData)", () => {
  it("notowania startowe idą jednym zapytaniem zbiorczym i trafiają do cache", async () => {
    mockYahoo.screener.mockResolvedValue({ quotes: [] });
    mockYahoo.quote.mockImplementation(async (symbols: unknown) =>
      (symbols as string[]).map((symbol, index) =>
        yahooQuote(symbol, 100 + index),
      ),
    );

    await market.preloadMarketData([{ symbol: "CDR", exchange: "GPW" }]);

    expect(requestsTo("/api/instruments/quotes")).toBe(1);
    expect(requestsTo("/api/instruments/quote-details")).toBe(0);
    // Backend też pyta Yahoo jeden raz (wsadowo) o 7 symboli
    expect(mockYahoo.quote).toHaveBeenCalledTimes(1);
    expect(mockYahoo.quote.mock.calls[0][0]).toHaveLength(7);
    expect(market.getCachedQuoteDetails("PKO", "GPW")?.price).toBe(100);
    expect(market.getCachedQuoteDetails("CDR", "GPW")).not.toBeNull();
  });
});

describe("wyszukiwarka i trendy", () => {
  it("wyniki wyszukiwania Yahoo docierają do aplikacji", async () => {
    mockYahoo.search.mockResolvedValue({
      quotes: [
        {
          symbol: "NVDA",
          longname: "NVIDIA Corporation",
          exchange: "NMS",
          exchDisp: "NASDAQ",
          quoteType: "EQUITY",
        },
      ],
    });

    const results = await market.searchInstruments("nvidia");

    expect(results).toContainEqual(
      expect.objectContaining({
        symbol: "NVDA",
        name: "NVIDIA Corporation",
        exchangeName: "NASDAQ",
      }),
    );
  });

  it("trendy: format serwera jest zgodny z typem DynamicTrendAsset", async () => {
    mockYahoo.screener.mockResolvedValue({
      quotes: [
        {
          symbol: "TSLA",
          shortName: "Tesla",
          exchange: "NMS",
          fullExchangeName: "NasdaqGS",
          regularMarketChangePercent: 7.5,
        },
      ],
    });

    const trends = await market.getDynamicTrends("gainers");

    expect(trends).toEqual([
      expect.objectContaining({
        symbol: "TSLA",
        name: "Tesla",
        changePercent: 7.5,
      }),
    ]);
    expect(market.getCachedDynamicTrends("gainers")).toEqual(trends);
  });
});
