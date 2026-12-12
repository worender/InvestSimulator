import { beforeEach, describe, expect, it, jest } from "@jest/globals";

type FetchResult = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
} | null;

const mockFetch = jest.fn<(path: string) => Promise<FetchResult>>();
const mockNotify = jest.fn();

// Prawdziwy marketService ciągnie bazę danych i SecureStore — w testach
// zastępujemy go atrapą samego zapytania do backendu.
jest.mock("../marketService", () => ({
  authenticatedFetch: (path: string) => mockFetch(path),
}));
jest.mock("../../notificationBus", () => ({
  NOTIFICATION_GROUPS: { newsFeed: "news-feed" },
  notify: (input: unknown) => mockNotify(input),
}));

type NewsModule = typeof import("../newsService");
let news: NewsModule;

const respond = (body: unknown, ok = true, status = 200): FetchResult => ({
  ok,
  status,
  json: async () => body,
});

beforeEach(() => {
  news = jest.requireActual<NewsModule>("../newsService");
  mockFetch.mockReset();
  mockNotify.mockReset();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("detectNewsLanguage", () => {
  it("rozpoznaje polski po znakach diakrytycznych", () => {
    expect(news.detectNewsLanguage("Akcje PKO rosną")).toBe("pl");
    expect(news.detectNewsLanguage("ZYSK ORLENU WZRÓSŁ")).toBe("pl");
  });

  it("bez polskich znaków porównuje liczbę typowych słów", () => {
    expect(
      news.detectNewsLanguage("Stocks rise", "Investors cheer the news"),
    ).toBe("en");
    expect(news.detectNewsLanguage("Nowe dane dla rynku przed sesja")).toBe(
      "pl",
    );
  });

  it("łączy fragmenty i pomija puste", () => {
    expect(news.detectNewsLanguage(null, "  ", undefined, "Nowe zyski")).toBe(
      "pl",
    );
  });

  it("dla pustego tekstu lub remisu wybiera angielski", () => {
    expect(news.detectNewsLanguage()).toBe("en");
    expect(news.detectNewsLanguage("", null)).toBe("en");
    expect(news.detectNewsLanguage("WIG20 PKO")).toBe("en");
  });
});

describe("getYahooNews", () => {
  it("normalizuje artykuły i odrzuca niepoprawne", async () => {
    mockFetch.mockResolvedValue(
      respond({
        items: [
          {
            id: "a1",
            title: "  Stocks rise  ",
            summary: "Investors cheer the market",
            publisher: "Reuters",
            link: "https://example.com/a1",
            publishedAt: "2026-01-02T10:00:00Z",
          },
          // Brak wydawcy, id i poprawnej daty → wartości domyślne.
          {
            title: "Akcje rosną",
            link: "https://example.com/a2",
            publishedAt: "nie-data",
          },
          // Bez tytułu lub linku → odrzucone.
          { title: "", link: "https://example.com/a3" },
          { title: "Bez linku" },
          null,
          "tekst",
        ],
      }),
    );

    const items = await news.getYahooNews("world");

    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      id: "a1",
      topic: "world",
      title: "Stocks rise",
      summary: "Investors cheer the market",
      publisher: "Reuters",
      link: "https://example.com/a1",
      publishedAt: "2026-01-02T10:00:00.000Z",
      language: "en",
    });
    expect(items[1]).toMatchObject({
      id: "https://example.com/a2",
      publisher: "Yahoo Finance",
      summary: "",
      language: "pl",
    });
    expect(Number.isNaN(Date.parse(items[1].publishedAt))).toBe(false);
  });

  it("ogranicza limit do zakresu 1–30 i koduje temat", async () => {
    mockFetch.mockResolvedValue(respond({ items: [] }));

    await news.getYahooNews("poland", 100);
    await news.getYahooNews("world", 0);

    expect(mockFetch.mock.calls.map(([path]) => path)).toEqual([
      "/api/news?topic=poland&limit=30",
      "/api/news?topic=world&limit=1",
    ]);
  });

  it("przy błędzie zwraca pustą listę i pokazuje powiadomienie", async () => {
    mockFetch.mockResolvedValue(respond({}, false, 500));

    await expect(news.getYahooNews("world")).resolves.toEqual([]);
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });

  it("w trybie cichym nie pokazuje powiadomienia", async () => {
    mockFetch.mockResolvedValue(null);

    await expect(
      news.getYahooNews("world", 15, { silent: true }),
    ).resolves.toEqual([]);
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it("odrzuca odpowiedź bez listy artykułów", async () => {
    mockFetch.mockResolvedValue(respond({ items: "zły format" }));

    await expect(news.getYahooNews("world")).resolves.toEqual([]);
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });
});

describe("getYahooNewsByTopic", () => {
  it("pobiera oba tematy i nie pokazuje powiadomienia, gdy jeden się udał", async () => {
    mockFetch.mockImplementation(async (path) =>
      path.includes("poland")
        ? respond({ items: [{ title: "Akcje", link: "https://x.pl/1" }] })
        : respond({}, false, 500),
    );

    const result = await news.getYahooNewsByTopic();

    expect(result.poland).toHaveLength(1);
    expect(result.poland[0].topic).toBe("poland");
    expect(result.world).toEqual([]);
    expect(mockNotify).not.toHaveBeenCalled();
  });

  it("pokazuje jedno powiadomienie, gdy oba tematy są puste", async () => {
    mockFetch.mockResolvedValue(respond({}, false, 503));

    await news.getYahooNewsByTopic();

    expect(mockNotify).toHaveBeenCalledTimes(1);
  });
});
