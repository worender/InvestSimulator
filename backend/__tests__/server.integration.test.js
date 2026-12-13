/**
 * Testy integracyjne backendu.
 *
 * Każdy test wysyła prawdziwe żądanie HTTP do serwera Express uruchomionego
 * na losowym porcie i przechodzi przez cały stos: CORS, parsowanie JSON,
 * middleware JWT, normalizację symboli, mapowanie odpowiedzi i cache.
 * Zastąpione są tylko usługi zewnętrzne:
 * - `yahoo-finance2` — atrapa z kontrolowanymi odpowiedziami,
 * - kanały RSS Yahoo — przechwycone w `fetch` (inne adresy idą normalnie).
 */
const {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} = require("@jest/globals");
// `jest` jest globalny: bez transformacji Babel import z @jest/globals koliduje z nim.
const jwt = require("jsonwebtoken");

const JWT_SECRET = "sekret-testowy";
process.env.JWT_SECRET = JWT_SECRET;

/** Atrapy metod klienta Yahoo, współdzielone przez wszystkie instancje. */
const mockYahoo = {
  search: jest.fn(),
  quote: jest.fn(),
  chart: jest.fn(),
  screener: jest.fn(),
  quoteSummary: jest.fn(),
  fundamentalsTimeSeries: jest.fn(),
};

jest.mock("yahoo-finance2", () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => mockYahoo),
}));

const { app, clearCaches } = require("../server");

/** Prawdziwy `fetch` — do żądań testu i jako przejście dla adresów spoza RSS. */
const realFetch = global.fetch;
/** Treść kanałów RSS zwracana przez przechwycony `fetch`, klucz: symbol. */
let rssFeeds = {};

let server;
let baseUrl;
let token;

/**
 * Wysyła żądanie do testowanego serwera.
 *
 * @param {string} path Ścieżka, np. `/api/quote?symbol=PKO`.
 * @param {{ method?: string, body?: unknown, auth?: string | null }} [options]
 *   `auth: null` — bez nagłówka `Authorization`; domyślnie ważny token.
 * @returns {Promise<{ status: number, body: any, headers: Headers }>}
 */
const request = async (path, { method = "GET", body, auth } = {}) => {
  const headers = { "Content-Type": "application/json" };
  const bearer = auth === undefined ? token : auth;
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const response = await realFetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null,
    headers: response.headers,
  };
};

/** Buduje kanał RSS z podanych elementów. */
const rss = (items) =>
  `<?xml version="1.0"?><rss><channel>${items
    .map(
      (item) =>
        `<item><title>${item.title}</title><link>${item.link}</link>` +
        `<description><![CDATA[${item.summary}]]></description>` +
        `<pubDate>${item.date}</pubDate></item>`,
    )
    .join("")}</channel></rss>`;

/** Treść newsa wystarczająco długa, żeby przejść filtr jakości (≥150 znaków, ≥25 słów). */
const longSummary = (subject) =>
  `${subject} ` +
  "reported quarterly results that beat analyst expectations, with revenue growing strongly across all business segments while management raised full year guidance and announced a new buyback program for shareholders.";

beforeAll(async () => {
  global.fetch = jest.fn(async (url, init) => {
    const href = String(url);
    if (href.startsWith("https://feeds.finance.yahoo.com/")) {
      const symbol = new URL(href).searchParams.get("s");
      const feed = rssFeeds[symbol];
      if (feed === undefined) return new Response("", { status: 404 });
      return new Response(feed, { status: 200 });
    }
    return realFetch(url, init);
  });

  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  global.fetch = realFetch;
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(async () => {
  jest.clearAllMocks();
  clearCaches();
  rssFeeds = {};
  // Logi serwera zaśmiecają wynik testów — wyciszamy je
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
  if (!token) {
    const res = await request("/api/guest", {
      method: "POST",
      body: { deviceId: "urzadzenie-testowe" },
      auth: null,
    });
    token = res.body.token;
  }
});

describe("uwierzytelnianie (POST /api/guest + middleware JWT)", () => {
  it("wydaje token JWT z deviceId, ważny 7 dni", async () => {
    const res = await request("/api/guest", {
      method: "POST",
      body: { deviceId: "abc-123" },
      auth: null,
    });

    expect(res.status).toBe(200);
    const payload = jwt.verify(res.body.token, JWT_SECRET);
    expect(payload.deviceId).toBe("abc-123");
    expect(payload.exp - payload.iat).toBe(7 * 24 * 60 * 60);
  });

  it("odrzuca żądanie tokenu bez deviceId (400)", async () => {
    const res = await request("/api/guest", {
      method: "POST",
      body: {},
      auth: null,
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Brak ID urządzenia");
  });

  it("bez tokenu zwraca 401 i nie odpytuje Yahoo", async () => {
    const res = await request("/api/quote?symbol=PKO", { auth: null });
    expect(res.status).toBe(401);
    expect(mockYahoo.quote).not.toHaveBeenCalled();
  });

  it("token podpisany innym sekretem → 403", async () => {
    const forged = jwt.sign({ deviceId: "x" }, "inny-sekret");
    const res = await request("/api/quote?symbol=PKO", { auth: forged });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("Token wygasł");
  });

  it("wygasły token → 403", async () => {
    const expired = jwt.sign(
      { deviceId: "x", exp: Math.floor(Date.now() / 1000) - 60 },
      JWT_SECRET,
    );
    const res = await request("/api/quote?symbol=PKO", { auth: expired });
    expect(res.status).toBe(403);
  });

  it("odpowiada z nagłówkiem CORS (aplikacja webowa z innego portu)", async () => {
    mockYahoo.quote.mockResolvedValue({ regularMarketPrice: 1 });
    const res = await request("/api/quote?symbol=AAPL");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });
});

describe("GET /api/quote — normalizacja symbolu i mapowanie", () => {
  it.each([
    ["PKO", undefined, "PKO.WA"],
    ["AAPL", undefined, "AAPL"],
    ["CDR", "GPW", "CDR.WA"],
    ["VOD", "LSE", "VOD.L"],
    ["MSFT.WA", "NASDAQ", "MSFT"],
    ["^GSPC", undefined, "^GSPC"],
  ])("%s [%s] → Yahoo %s", async (symbol, exchange, yahooSymbol) => {
    mockYahoo.quote.mockResolvedValue({
      regularMarketPrice: 42.5,
      regularMarketChange: 1.5,
      regularMarketChangePercent: 3.66,
    });
    const query = exchange
      ? `symbol=${encodeURIComponent(symbol)}&exchange=${exchange}`
      : `symbol=${encodeURIComponent(symbol)}`;

    const res = await request(`/api/quote?${query}`);

    expect(res.status).toBe(200);
    expect(mockYahoo.quote).toHaveBeenCalledWith(
      yahooSymbol,
      {},
      { validate: false },
    );
    expect(res.body).toEqual({
      symbol,
      currentPrice: 42.5,
      change: 1.5,
      changePercent: 3.66,
    });
  });

  it("brak symbolu → 400, błąd Yahoo → 500", async () => {
    expect((await request("/api/quote")).status).toBe(400);

    mockYahoo.quote.mockRejectedValue(new Error("Yahoo niedostępne"));
    const res = await request("/api/quote?symbol=PKO");
    expect(res.status).toBe(500);
    expect(res.body.error).toBe("Błąd notowania");
  });
});

describe("GET /api/instruments/search", () => {
  it("fraza krótsza niż 2 znaki → pusta lista bez odpytywania Yahoo", async () => {
    const res = await request("/api/instruments/search?q=a");
    expect(res.body).toEqual([]);
    expect(mockYahoo.search).not.toHaveBeenCalled();
  });

  it("filtruje wyniki spoza Yahoo i ogranicza limit do 25", async () => {
    mockYahoo.search.mockResolvedValue({
      quotes: [
        {
          symbol: "PKO.WA",
          longname: "PKO Bank Polski",
          exchange: "WSE",
          exchDisp: "Warsaw",
          quoteType: "EQUITY",
        },
        { symbol: "XYZ", isYahooFinance: false },
        { shortname: "bez symbolu" },
        { symbol: "PKOBP", shortname: "PKO ADR" },
      ],
    });

    const res = await request("/api/instruments/search?q=pko&limit=100");

    expect(mockYahoo.search).toHaveBeenCalledWith("pko", {
      quotesCount: 25,
      newsCount: 0,
    });
    expect(res.body).toEqual([
      {
        symbol: "PKO.WA",
        name: "PKO Bank Polski",
        exchange: "WSE",
        exchangeName: "Warsaw",
        quoteType: "EQUITY",
      },
      {
        symbol: "PKOBP",
        name: "PKO ADR",
        exchange: "",
        exchangeName: "Yahoo Finance",
        quoteType: "EQUITY",
      },
    ]);
  });

  it("błąd Yahoo → 502", async () => {
    mockYahoo.search.mockRejectedValue(new Error("timeout"));
    const res = await request("/api/instruments/search?q=pko");
    expect(res.status).toBe(502);
  });
});

describe("GET /api/instruments/quote — status giełdy", () => {
  it.each([
    ["REGULAR", true],
    ["PRE", true],
    ["POSTPOST", true],
    ["CLOSED", false],
    [undefined, false],
  ])("marketState %s → isOpen %s", async (marketState, isOpen) => {
    mockYahoo.quote.mockResolvedValue({
      marketState,
      fullExchangeName: "Warsaw",
    });
    const res = await request("/api/instruments/quote?symbol=PKO");
    expect(res.body).toEqual({
      symbol: "PKO.WA",
      exchange: "Warsaw",
      marketState: marketState ?? "CLOSED",
      isOpen,
    });
  });

  it("brak notowania → 404", async () => {
    mockYahoo.quote.mockResolvedValue(undefined);
    const res = await request("/api/instruments/quote?symbol=PKO");
    expect(res.status).toBe(404);
  });
});

describe("GET /api/candles — świece i cache", () => {
  const quotes = [
    {
      date: "2026-12-01T00:00:00.000Z",
      open: 10.123,
      high: 11.456,
      low: 9.991,
      close: 10.999,
    },
    { date: "2026-12-02T00:00:00.000Z", open: null, close: null },
    {
      date: "2026-12-03T00:00:00.000Z",
      open: 11,
      high: 12,
      low: 10.5,
      close: 11.5,
    },
  ];

  it("pomija niepełne świece, zaokrągla ceny i liczy datę początkową z `days`", async () => {
    mockYahoo.chart.mockResolvedValue({ quotes });
    const before = Date.now();

    const res = await request("/api/candles?symbol=CDR&interval=1h&days=7");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        timestamp: Date.parse("2026-12-01T00:00:00.000Z"),
        open: 10.12,
        high: 11.46,
        low: 9.99,
        close: 11,
      },
      {
        timestamp: Date.parse("2026-12-03T00:00:00.000Z"),
        open: 11,
        high: 12,
        low: 10.5,
        close: 11.5,
      },
    ]);
    const [symbol, options] = mockYahoo.chart.mock.calls[0];
    expect(symbol).toBe("CDR.WA");
    expect(options.interval).toBe("1h");
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    expect(options.period1.getTime()).toBeGreaterThanOrEqual(
      before - sevenDays - 1000,
    );
    expect(options.period1.getTime()).toBeLessThanOrEqual(
      Date.now() - sevenDays,
    );
  });

  it("drugie identyczne żądanie idzie z cache (Yahoo odpytane raz)", async () => {
    mockYahoo.chart.mockResolvedValue({ quotes });

    const first = await request("/api/candles?symbol=PKO");
    const second = await request("/api/candles?symbol=PKO");
    await request("/api/candles?symbol=PKO&interval=1wk");

    expect(second.body).toEqual(first.body);
    // 1d/30 z cache, 1wk to inny klucz cache
    expect(mockYahoo.chart).toHaveBeenCalledTimes(2);
  });

  it("wpis cache wygasa po 5 minutach", async () => {
    mockYahoo.chart.mockResolvedValue({ quotes });
    const now = Date.now();
    const dateNow = jest.spyOn(Date, "now").mockReturnValue(now);

    await request("/api/candles?symbol=PKO");
    dateNow.mockReturnValue(now + 5 * 60 * 1000 - 1);
    await request("/api/candles?symbol=PKO");
    expect(mockYahoo.chart).toHaveBeenCalledTimes(1);

    dateNow.mockReturnValue(now + 5 * 60 * 1000 + 1);
    await request("/api/candles?symbol=PKO");
    expect(mockYahoo.chart).toHaveBeenCalledTimes(2);
    dateNow.mockRestore();
  });

  it("brak symbolu → 400, brak danych → 404 (bez zapisu do cache), błąd → 500", async () => {
    expect((await request("/api/candles")).status).toBe(400);

    mockYahoo.chart.mockResolvedValue({ quotes: [] });
    expect((await request("/api/candles?symbol=PKO")).status).toBe(404);

    mockYahoo.chart.mockRejectedValue(new Error("boom"));
    expect((await request("/api/candles?symbol=PKO")).status).toBe(500);
    expect(mockYahoo.chart).toHaveBeenCalledTimes(2);
  });
});

describe("notowania: GET /quote-details i POST /quotes (wspólny cache)", () => {
  const yahooQuote = (symbol, price) => ({
    symbol,
    currency: "PLN",
    regularMarketPrice: price,
    regularMarketChange: 1,
    regularMarketChangePercent: 2,
  });

  it("quote-details mapuje brakujące pola na 0 i zapisuje cache, z którego korzysta POST /quotes", async () => {
    mockYahoo.quote.mockResolvedValueOnce(yahooQuote("PKO.WA", 50));

    const details = await request("/api/instruments/quote-details?symbol=PKO");
    expect(details.body).toMatchObject({
      symbol: "PKO",
      currency: "PLN",
      price: 50,
      volume: 0,
      marketCap: 0,
      dividendYield: 0,
    });

    const batch = await request("/api/instruments/quotes", {
      method: "POST",
      body: { instruments: [{ symbol: "PKO" }] },
    });
    expect(batch.body.quotes.PKO_).toEqual(details.body);
    expect(mockYahoo.quote).toHaveBeenCalledTimes(1);
  });

  it("POST /quotes: jedno zapytanie wsadowe, brakujące dociągane pojedynczo, nieznane → null", async () => {
    mockYahoo.quote.mockImplementation(async (symbols) => {
      if (Array.isArray(symbols)) {
        // Yahoo w odpowiedzi wsadowej czasem pomija część symboli
        return [yahooQuote("AAPL", 200)];
      }
      if (symbols === "CDR.WA") return yahooQuote("CDR.WA", 300);
      throw new Error("Nie znaleziono");
    });

    const res = await request("/api/instruments/quotes", {
      method: "POST",
      body: {
        instruments: [
          { symbol: "AAPL", exchange: "NASDAQ" },
          { symbol: "CDR" },
          { symbol: "NIEMA" },
          { symbol: "  " },
        ],
      },
    });

    expect(res.status).toBe(200);
    expect(mockYahoo.quote).toHaveBeenNthCalledWith(
      1,
      ["AAPL", "CDR.WA", "NIEMA.WA"],
      {},
      { validate: false },
    );
    expect(res.body.quotes.AAPL_NASDAQ.price).toBe(200);
    expect(res.body.quotes.CDR_.price).toBe(300);
    expect(res.body.quotes.NIEMA_).toBeNull();
    expect(Object.keys(res.body.quotes)).toHaveLength(3);
  });

  it("POST /quotes przyjmuje maks. 40 instrumentów, pusta lista → 400", async () => {
    mockYahoo.quote.mockResolvedValue([]);
    const instruments = Array.from({ length: 50 }, (_, i) => ({
      symbol: `S${i}`,
      exchange: "NYSE",
    }));

    await request("/api/instruments/quotes", {
      method: "POST",
      body: { instruments },
    });
    expect(mockYahoo.quote.mock.calls[0][0]).toHaveLength(40);

    const empty = await request("/api/instruments/quotes", {
      method: "POST",
      body: { instruments: [] },
    });
    expect(empty.status).toBe(400);
  });
});

describe("GET /api/trends", () => {
  it("nieznana kategoria → gainers; wynik w cache osobno dla każdej kategorii", async () => {
    mockYahoo.screener.mockResolvedValue({
      quotes: [
        {
          symbol: "NVDA",
          shortName: "NVIDIA",
          exchange: "NMS",
          regularMarketChangePercent: 5.1,
        },
      ],
    });

    const res = await request("/api/trends?category=cokolwiek");
    await request("/api/trends?category=gainers");
    await request("/api/trends?category=active");

    expect(res.body).toEqual([
      {
        symbol: "NVDA",
        name: "NVIDIA",
        exchange: "NMS",
        exchangeName: "NMS",
        changePercent: 5.1,
      },
    ]);
    expect(mockYahoo.screener).toHaveBeenNthCalledWith(1, "day_gainers", {
      count: 10,
    });
    expect(mockYahoo.screener).toHaveBeenNthCalledWith(2, "most_actives", {
      count: 10,
    });
  });

  it("błąd Yahoo → 502 i brak zapisu w cache", async () => {
    mockYahoo.screener.mockRejectedValueOnce(new Error("429"));
    expect((await request("/api/trends")).status).toBe(502);

    mockYahoo.screener.mockResolvedValueOnce({ quotes: [] });
    expect((await request("/api/trends")).status).toBe(200);
  });
});

describe("GET /api/news — RSS → filtr jakości → kolejność → cache", () => {
  it("scala kanały, usuwa duplikaty i krótkie newsy, sortuje od najnowszego", async () => {
    rssFeeds["^GSPC"] = rss([
      {
        title: "Stocks rally",
        link: "https://finance.yahoo.com/news/rally?src=rss",
        summary: longSummary("Apple"),
        date: "Fri, 11 Dec 2026 10:00:00 GMT",
      },
      {
        title: "Za krótki",
        link: "https://finance.yahoo.com/news/short",
        summary: "Krótko.",
        date: "Fri, 11 Dec 2026 12:00:00 GMT",
      },
    ]);
    rssFeeds["^DJI"] = rss([
      {
        title: "Stocks rally (duplikat)",
        link: "https://finance.yahoo.com/news/rally?src=other",
        summary: longSummary("Apple"),
        date: "Fri, 11 Dec 2026 10:00:00 GMT",
      },
      {
        title: "Dow &amp; Nasdaq",
        link: "https://www.reuters.com/markets/dow",
        summary: longSummary("Microsoft"),
        date: "Sat, 12 Dec 2026 08:00:00 GMT",
      },
    ]);
    // Pozostałe kanały tematu `world` zwracają 404 — mają zostać pominięte

    const res = await request("/api/news?topic=world");

    expect(res.status).toBe(200);
    expect(res.body.topic).toBe("world");
    expect(res.body.items.map((item) => item.title)).toEqual([
      "Dow & Nasdaq",
      "Stocks rally",
    ]);
    expect(res.body.items[0].publisher).toBe("reuters.com");
    expect(res.body.items[1].publisher).toBe("Yahoo Finance");
  });

  it("dla `poland` stawia newsy o polskim rynku na początku", async () => {
    rssFeeds.EPOL = rss([
      {
        title: "Global tech",
        link: "https://finance.yahoo.com/news/tech",
        summary: longSummary("Nvidia"),
        date: "Sat, 12 Dec 2026 09:00:00 GMT",
      },
      {
        title: "Warsaw stocks gain",
        link: "https://finance.yahoo.com/news/wig20",
        summary: longSummary("PKO"),
        date: "Fri, 11 Dec 2026 09:00:00 GMT",
      },
    ]);

    const res = await request("/api/news?topic=poland");

    expect(res.body.items.map((item) => item.title)).toEqual([
      "Warsaw stocks gain",
      "Global tech",
    ]);
  });

  it("wynik jest w cache (RSS pobrane raz), nieznany temat → 400", async () => {
    rssFeeds["^GSPC"] = rss([]);
    await request("/api/news?topic=world&limit=5");
    const rssCalls = global.fetch.mock.calls.length;
    await request("/api/news?topic=world&limit=5");
    expect(global.fetch.mock.calls.length).toBe(rssCalls);

    expect((await request("/api/news?topic=mars")).status).toBe(400);
  });
});

describe("GET /api/instruments/performance", () => {
  it("liczy stopy zwrotu z miesięcznych notowań (1R, 3R, 5R, CAGR)", async () => {
    // 61 miesięcy: cena rośnie od 100 do 220 (2 zł miesięcznie)
    const start = new Date();
    start.setMonth(start.getMonth() - 60);
    const quotes = Array.from({ length: 61 }, (_, i) => {
      const date = new Date(start);
      date.setMonth(start.getMonth() + i);
      return { date, close: 100 + i * 2 };
    });
    mockYahoo.chart.mockResolvedValue({ quotes });

    const res = await request("/api/instruments/performance?symbol=AAPL");

    expect(res.status).toBe(200);
    // 1 rok: 196 → 220, 3 lata: 148 → 220, 5 lat: 100 → 220
    expect(res.body.performance1Y).toBeCloseTo(12.24, 2);
    expect(res.body.performance3Y).toBeCloseTo(48.65, 2);
    expect(res.body.performance5Y).toBe(120);
    expect(res.body.fiveYearAvgReturn).toBeCloseTo(17.08, 2);
    expect(mockYahoo.chart.mock.calls[0][1].interval).toBe("1mo");
  });

  it("brak notowań → 404", async () => {
    mockYahoo.chart.mockResolvedValue({ quotes: [] });
    const res = await request("/api/instruments/performance?symbol=AAPL");
    expect(res.status).toBe(404);
  });
});
