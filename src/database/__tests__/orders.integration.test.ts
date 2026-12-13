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
 * Test integracyjny całego przepływu zlecenia odroczonego:
 *
 *   orders.ts → database.ts (SQLite) → marketService.ts → HTTP
 *     → backend/server.js → (atrapa) Yahoo Finance
 *
 * W przeciwieństwie do `orders.test.ts` nic z aplikacji nie jest tu
 * podmienione: rezerwacja środków, zapis zlecenia, pobranie świec przez
 * backend, wybór świecy otwarcia, transakcja kupna, pozycja i zwrot
 * nadwyżki rezerwacji działają na prawdziwym kodzie i prawdziwej bazie.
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
jest.mock("expo-crypto", () => ({
  randomUUID: () => "urzadzenie-testowe",
}));

const mockNotify =
  jest.fn<
    (input: { variant: string; title: string; message: string }) => void
  >();
jest.mock("../../notificationBus", () => ({
  ...jest.requireActual<object>("../../notificationBus"),
  notify: (input: { variant: string; title: string; message: string }) =>
    mockNotify(input),
}));

type OrdersModule = typeof import("../orders");
type DatabaseModule = typeof import("../database");

let orders: OrdersModule;
let db: DatabaseModule;
let backend: RunningBackend;

const USER = 1;
const HOUR = 60 * 60 * 1000;
/** Piątek 11.12.2026, 21:00 w Warszawie — GPW zamknięta. */
const FRIDAY_EVENING = Date.UTC(2026, 11, 11, 20, 0);
/** Poniedziałek 14.12.2026, 9:00 w Warszawie — otwarcie sesji. */
const MONDAY_OPEN = Date.UTC(2026, 11, 14, 8, 0);
/** Poniedziałek wieczorem — wtedy aplikacja przetwarza zlecenia. */
const MONDAY_EVENING = MONDAY_OPEN + 10 * HOUR;

/** Świece dzienne PKO z Yahoo: piątek i poniedziałek (otwarcie `mondayOpen`). */
const pkoCandles = (mondayOpen: number) => ({
  quotes: [
    {
      date: new Date(Date.UTC(2026, 11, 11, 8, 0)),
      open: 49,
      high: 50.5,
      low: 48.8,
      close: 50,
    },
    {
      date: new Date(MONDAY_OPEN),
      open: mondayOpen,
      high: mondayOpen + 1,
      low: mondayOpen - 1,
      close: mondayOpen + 0.5,
    },
  ],
});

/** Główny portfel użytkownika z kategorią akcji. */
const setupWallet = async () => {
  const wallet = (await db.getWallets(USER))[0];
  const category = await db.createCategory(wallet.id, {
    name: "Akcje",
    kind: "stocks",
  });
  return { wallet, category };
};

const balanceOf = async (walletId: number) =>
  (await db.getWallet(USER, walletId))!.balance;

/** Zlecenie kupna 10 akcji PKO po ~50 zł (±5%) na poniedziałkowe otwarcie. */
const placeMondayBuy = async (walletId: number, categoryId: number) =>
  orders.createOrder({
    id_wallet: walletId,
    category_id: categoryId,
    symbol: "PKO",
    name: "PKO Bank Polski",
    exchange: "GPW",
    currency: "PLN",
    type: "BUY",
    quantity: 10,
    reference_price: 50,
    tolerance_percent: 5,
    scheduled_at: MONDAY_OPEN,
    created_at: FRIDAY_EVENING,
  });

beforeAll(async () => {
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { startBackend } = require("../../testing/backendServer") as {
    startBackend: () => Promise<RunningBackend>;
  };
  backend = await startBackend();
  process.env.EXPO_PUBLIC_API_URL = backend.baseUrl;
});

afterAll(async () => {
  await backend.close();
});

beforeEach(() => {
  // Nowa kopia modułów = pusta baza i pusta pamięć aplikacji
  jest.isolateModules(() => {
    db = jest.requireActual<DatabaseModule>("../database");
    orders = jest.requireActual<OrdersModule>("../orders");
  });
  // Ponowne załadowanie modułów Expo podmienia globalny `fetch` — ustawiamy
  // prawdziwe HTTP dopiero po nim.
  globalThis.fetch = nodeHttpFetch as unknown as typeof fetch;
  backend.clearCaches();
  mockSecureStore.clear();
  mockNotify.mockClear();
  for (const method of Object.values(mockYahoo)) method.mockReset();
});

describe("zlecenie kupna na otwarcie sesji — pełny przepływ", () => {
  it("rezerwuje środki, a po otwarciu kupuje po cenie otwarcia z backendu i zwraca nadwyżkę", async () => {
    const { wallet, category } = await setupWallet();
    const startBalance = await balanceOf(wallet.id);

    const order = await placeMondayBuy(wallet.id, category.id);

    // Rezerwacja: wartość z prowizją/spreadem + bufor 5% na zmianę ceny
    expect(order.status).toBe("PENDING");
    expect(order.reserved_amount).toBeGreaterThan(10 * 50 * 1.05);
    expect(await balanceOf(wallet.id)).toBeCloseTo(
      startBalance - order.reserved_amount,
      6,
    );

    mockYahoo.chart.mockResolvedValue(pkoCandles(51.2));
    const results = await orders.processPendingOrders(USER, MONDAY_EVENING);

    // Backend dostał symbol GPW zamieniony na symbol Yahoo i świece dzienne
    expect(mockYahoo.chart).toHaveBeenCalledTimes(1);
    expect(mockYahoo.chart.mock.calls[0][0]).toBe("PKO.WA");
    expect(mockYahoo.chart.mock.calls[0][1]).toMatchObject({ interval: "1d" });

    expect(results).toHaveLength(1);
    expect(results[0].status).toBe("EXECUTED");
    expect(results[0].order.execution_price).toBe(51.2);
    expect(results[0].order.executed_at).toBe(MONDAY_OPEN);

    // Pozycja w bazie po cenie otwarcia
    const positions = await db.getPositions(wallet.id);
    expect(positions).toHaveLength(1);
    expect(positions[0]).toMatchObject({
      symbol: "PKO",
      remaining_quantity: 10,
      buy_price: 51.2,
    });

    // Saldo: pobrany jest tylko faktyczny koszt, nadwyżka rezerwacji wraca
    const [transaction] = await db.getTransactions(wallet.id);
    const cost = transaction.total_wallet ?? 0;
    expect(cost).toBeGreaterThan(10 * 51.2);
    expect(cost).toBeLessThan(order.reserved_amount);
    expect(await balanceOf(wallet.id)).toBeCloseTo(startBalance - cost, 6);
    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "success" }),
    );
  });

  it("luka cenowa poza widełkami anuluje zlecenie i zwraca całą rezerwację", async () => {
    const { wallet, category } = await setupWallet();
    const startBalance = await balanceOf(wallet.id);
    await placeMondayBuy(wallet.id, category.id);

    // Otwarcie 56 zł to +12% względem 50 zł przy dozwolonych ±5%
    mockYahoo.chart.mockResolvedValue(pkoCandles(56));
    const [result] = await orders.processPendingOrders(USER, MONDAY_EVENING);

    expect(result.status).toBe("CANCELLED");
    expect(result.reason).toMatch(/odbiega od ceny referencyjnej/);
    expect(await balanceOf(wallet.id)).toBeCloseTo(startBalance, 6);
    expect(await db.getPositions(wallet.id)).toHaveLength(0);
    expect(await db.getTransactions(wallet.id)).toHaveLength(0);
  });

  it("bez danych z backendu zlecenie czeka dalej, a środki zostają zarezerwowane", async () => {
    const { wallet, category } = await setupWallet();
    const order = await placeMondayBuy(wallet.id, category.id);
    const reservedBalance = await balanceOf(wallet.id);

    mockYahoo.chart.mockRejectedValue(new Error("Yahoo niedostępne"));
    const [result] = await orders.processPendingOrders(USER, MONDAY_EVENING);

    expect(result.status).toBe("PENDING");
    expect(result.reason).toBe("Brak danych cenowych do realizacji zlecenia");
    expect((await orders.getOrder(order.id)).status).toBe("PENDING");
    expect(await balanceOf(wallet.id)).toBeCloseTo(reservedBalance, 6);
  });

  it("zlecenie zaplanowane na przyszłość nie jest jeszcze przetwarzane", async () => {
    const { wallet, category } = await setupWallet();
    await placeMondayBuy(wallet.id, category.id);

    const results = await orders.processPendingOrders(USER, MONDAY_OPEN - HOUR);

    expect(results).toHaveLength(0);
    expect(mockYahoo.chart).not.toHaveBeenCalled();
  });
});
