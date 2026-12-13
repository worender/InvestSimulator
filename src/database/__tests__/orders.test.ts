import { beforeEach, describe, expect, it, jest } from "@jest/globals";

import type { CandleData } from "../../api/marketService";
import type { CreateOrderInput, Order } from "../orders";

/* ------------------------------------------------------------------ */
/* Atrapa bazy SQLite w pamięci                                        */
/* ------------------------------------------------------------------ */

type FakeWallet = {
  id: number;
  balance: number;
  currency: string;
  id_user: number;
};
type FakeCategory = {
  id: number;
  wallet_id: number;
  kind: string | null;
  name: string;
};
type FakePosition = {
  id: number;
  wallet_id: number;
  symbol: string;
  remaining_quantity: number;
};
type FakeState = {
  wallets: Map<number, FakeWallet>;
  categories: Map<number, FakeCategory>;
  positions: Map<number, FakePosition>;
  orders: Map<number, Order>;
  nextOrderId: number;
};

const mockState: FakeState = {
  wallets: new Map(),
  categories: new Map(),
  positions: new Map(),
  orders: new Map(),
  nextOrderId: 1,
};

const cloneState = (state: FakeState): FakeState => ({
  wallets: new Map([...state.wallets].map(([k, v]) => [k, { ...v }])),
  categories: new Map(state.categories),
  positions: new Map([...state.positions].map(([k, v]) => [k, { ...v }])),
  orders: new Map([...state.orders].map(([k, v]) => [k, { ...v }])),
  nextOrderId: state.nextOrderId,
});

const sqlOf = (sql: string) => sql.replace(/\s+/g, " ").trim();

// Atrapa obsługuje tylko zapytania, których używa moduł zleceń — każde
// inne zapytanie kończy test błędem, żeby nie przeoczyć zmian w SQL.
const mockDatabase = {
  async getFirstAsync(sql: string, ...args: unknown[]) {
    const query = sqlOf(sql);
    if (query.includes("FROM wallet WHERE id = ?")) {
      const wallet = mockState.wallets.get(args[0] as number);
      return wallet ? { ...wallet } : null;
    }
    if (query.includes("FROM category_assets")) {
      const category = mockState.categories.get(args[0] as number);
      return category && category.wallet_id === args[1]
        ? { ...category }
        : null;
    }
    if (query.includes("FROM positions")) {
      const position = mockState.positions.get(args[0] as number);
      return position &&
        position.wallet_id === args[1] &&
        position.symbol === args[2]
        ? { id: position.id, remaining_quantity: position.remaining_quantity }
        : null;
    }
    if (query === "SELECT * FROM orders WHERE id = ?") {
      const order = mockState.orders.get(args[0] as number);
      return order ? { ...order } : null;
    }
    throw new Error(`Nieobsłużone zapytanie: ${query}`);
  },

  async getAllAsync(sql: string, ...args: unknown[]) {
    const query = sqlOf(sql);
    if (query.includes("INNER JOIN wallet")) {
      return [...mockState.orders.values()]
        .filter(
          (order) =>
            order.status === "PENDING" &&
            mockState.wallets.get(order.id_wallet)?.id_user === args[0],
        )
        .sort((a, b) => a.scheduled_at - b.scheduled_at || a.id - b.id)
        .map((order) => ({ ...order }));
    }
    throw new Error(`Nieobsłużone zapytanie: ${query}`);
  },

  async runAsync(sql: string, ...args: unknown[]) {
    const query = sqlOf(sql);

    if (query.startsWith("UPDATE wallet SET balance = balance - ?")) {
      const [amount, walletId] = args as [number, number];
      const wallet = mockState.wallets.get(walletId);
      if (!wallet || wallet.balance < amount) return { changes: 0 };
      wallet.balance -= amount;
      return { changes: 1 };
    }

    if (query.startsWith("UPDATE wallet SET balance = balance + ?")) {
      const [amount, walletId] = args as [number, number];
      const wallet = mockState.wallets.get(walletId);
      if (!wallet) return { changes: 0 };
      wallet.balance += amount;
      return { changes: 1 };
    }

    if (query.startsWith("INSERT INTO orders")) {
      const [
        id_wallet,
        category_id,
        symbol,
        name,
        exchange,
        currency,
        type,
        quantity,
        reference_price,
        tolerance_percent,
        fx_rate,
        reserved_amount,
        leverage,
        position_id,
        scheduled_at,
        created_at,
      ] = args as never[];
      const id = mockState.nextOrderId++;
      mockState.orders.set(id, {
        id,
        id_wallet,
        category_id,
        symbol,
        name,
        exchange,
        currency,
        type,
        quantity,
        reference_price,
        tolerance_percent,
        fx_rate,
        reserved_amount,
        leverage,
        position_id,
        status: "PENDING",
        scheduled_at,
        created_at,
        executed_at: null,
        execution_price: null,
        failure_reason: null,
      });
      return { changes: 1, lastInsertRowId: id };
    }

    if (query.startsWith("UPDATE orders SET status = 'EXECUTED'")) {
      const [executedAt, price, orderId] = args as number[];
      const order = mockState.orders.get(orderId);
      if (!order || order.status !== "PENDING") return { changes: 0 };
      Object.assign(order, {
        status: "EXECUTED",
        executed_at: executedAt,
        execution_price: price,
        failure_reason: null,
      });
      return { changes: 1 };
    }

    if (query.startsWith("UPDATE orders SET status = 'CANCELLED'")) {
      const [cancelledAt, reason, orderId] = args as [number, string, number];
      const order = mockState.orders.get(orderId);
      if (!order || order.status !== "PENDING") return { changes: 0 };
      Object.assign(order, {
        status: "CANCELLED",
        executed_at: cancelledAt,
        failure_reason: reason,
      });
      return { changes: 1 };
    }

    if (query.startsWith("UPDATE orders SET reserved_amount = 0")) {
      const order = mockState.orders.get(args[0] as number);
      if (order) order.reserved_amount = 0;
      return { changes: order ? 1 : 0 };
    }

    throw new Error(`Nieobsłużone zapytanie: ${query}`);
  },

  // Jak w SQLite: błąd w środku transakcji cofa wszystkie zmiany.
  async withTransactionAsync(task: () => Promise<void>) {
    const snapshot = cloneState(mockState);
    try {
      await task();
    } catch (error) {
      Object.assign(mockState, snapshot);
      throw error;
    }
  },
};

const mockCreateTransaction =
  jest.fn<
    (
      input: Record<string, unknown>,
    ) => Promise<{ total_wallet: number | null; tax: number }>
  >();
const mockGetCandles =
  jest.fn<
    (
      symbol: string,
      interval: string,
      days: number,
    ) => Promise<CandleData[] | null>
  >();
const mockGetQuote =
  jest.fn<(symbol: string) => Promise<{ price: number } | null>>();
const mockNotify =
  jest.fn<
    (input: { variant: string; title: string; message: string }) => void
  >();

jest.mock("../database", () => ({
  initializeDatabase: async () => undefined,
  getDatabase: () => mockDatabase,
  createTransaction: (input: Record<string, unknown>) =>
    mockCreateTransaction(input),
}));
jest.mock("../../api/marketService", () => ({
  getStockCandles: (symbol: string, interval: string, days: number) =>
    mockGetCandles(symbol, interval, days),
  getStockQuoteDetails: (symbol: string) => mockGetQuote(symbol),
}));
jest.mock("../../notificationBus", () => ({
  NOTIFICATION_GROUPS: { transactions: "transactions" },
  notify: (input: { variant: string; title: string; message: string }) =>
    mockNotify(input),
}));

type OrdersModule = typeof import("../orders");
let orders: OrdersModule;

/* ------------------------------------------------------------------ */
/* Dane testowe                                                        */
/* ------------------------------------------------------------------ */

// Poniedziałek, 5 stycznia 2026, 10:00 czasu polskiego.
const NOW = Date.UTC(2026, 0, 5, 9, 0);
const DAY = 24 * 60 * 60 * 1000;

const WALLET_ID = 1;
const OTHER_WALLET_ID = 2;
const USER_ID = 7;
const STOCKS_CATEGORY = 10;
const CFD_CATEGORY = 11;
const OTHER_WALLET_CATEGORY = 20;

const orderInput = (
  overrides: Partial<CreateOrderInput> = {},
): CreateOrderInput => ({
  id_wallet: WALLET_ID,
  category_id: STOCKS_CATEGORY,
  symbol: "pko",
  type: "BUY",
  quantity: 10,
  reference_price: 100,
  tolerance_percent: 5,
  scheduled_at: NOW,
  created_at: NOW,
  currency: "PLN",
  ...overrides,
});

const seedOrder = (overrides: Partial<Order> = {}): Order => {
  const id = mockState.nextOrderId++;
  const order: Order = {
    id,
    id_wallet: WALLET_ID,
    category_id: STOCKS_CATEGORY,
    symbol: "PKO",
    name: null,
    exchange: null,
    currency: "PLN",
    type: "BUY",
    quantity: 10,
    reference_price: 100,
    tolerance_percent: 5,
    fx_rate: null,
    reserved_amount: 1050,
    leverage: 1,
    position_id: null,
    status: "PENDING",
    scheduled_at: NOW - DAY,
    created_at: NOW - 2 * DAY,
    executed_at: null,
    execution_price: null,
    failure_reason: null,
    ...overrides,
  };
  mockState.orders.set(id, order);
  return { ...order };
};

const candle = (timestamp: number, open: number): CandleData =>
  ({ timestamp, open, high: open, low: open, close: open }) as CandleData;

const balance = (walletId = WALLET_ID) =>
  mockState.wallets.get(walletId)!.balance;

beforeEach(() => {
  orders = jest.requireActual<OrdersModule>("../orders");

  mockState.wallets = new Map([
    [
      WALLET_ID,
      { id: WALLET_ID, balance: 10_000, currency: "PLN", id_user: USER_ID },
    ],
    [
      OTHER_WALLET_ID,
      { id: OTHER_WALLET_ID, balance: 10_000, currency: "PLN", id_user: 99 },
    ],
  ]);
  mockState.categories = new Map([
    [
      STOCKS_CATEGORY,
      {
        id: STOCKS_CATEGORY,
        wallet_id: WALLET_ID,
        kind: "stocks",
        name: "Akcje",
      },
    ],
    [
      CFD_CATEGORY,
      { id: CFD_CATEGORY, wallet_id: WALLET_ID, kind: "cfd", name: "CFD" },
    ],
    [
      OTHER_WALLET_CATEGORY,
      {
        id: OTHER_WALLET_CATEGORY,
        wallet_id: OTHER_WALLET_ID,
        kind: "stocks",
        name: "Akcje",
      },
    ],
  ]);
  mockState.positions = new Map();
  mockState.orders = new Map();
  mockState.nextOrderId = 1;

  mockCreateTransaction.mockReset();
  mockCreateTransaction.mockResolvedValue({ total_wallet: 1000, tax: 0 });
  mockGetCandles.mockReset();
  mockGetCandles.mockResolvedValue(null);
  mockGetQuote.mockReset();
  mockGetQuote.mockResolvedValue(null);
  mockNotify.mockReset();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

/* ------------------------------------------------------------------ */
/* createOrder                                                         */
/* ------------------------------------------------------------------ */

describe("createOrder — walidacja", () => {
  it.each<[string, Partial<CreateOrderInput>, string]>([
    [
      "nieprawidłowy portfel",
      { id_wallet: 0 },
      "Nieprawidłowy identyfikator portfela",
    ],
    ["nieznany typ", { type: "HOLD" as never }, "Nieprawidłowy typ zlecenia"],
    ["zerowa ilość", { quantity: 0 }, "Ilość i cena muszą być większe od zera"],
    [
      "ujemna cena",
      { reference_price: -1 },
      "Ilość i cena muszą być większe od zera",
    ],
    ["cena NaN", { reference_price: Number.NaN }, "Nieprawidłowa liczba"],
    ["ujemne widełki", { tolerance_percent: -1 }, "Widełki cenowe"],
    ["widełki ponad 50%", { tolerance_percent: 51 }, "Widełki cenowe"],
    [
      "data z przeszłości",
      { scheduled_at: NOW - 2 * 60_000 },
      "nie może być z przeszłości",
    ],
    [
      "dźwignia poniżej 1",
      { leverage: 0.5 },
      "Nieprawidłowa dźwignia finansowa",
    ],
    [
      "dźwignia ponad 100",
      { leverage: 101 },
      "Nieprawidłowa dźwignia finansowa",
    ],
    [
      "kupno bez kategorii",
      { category_id: undefined },
      "wymagany jest identyfikator kategorii",
    ],
    ["zły kod waluty", { currency: "ZŁOTY" }, "Nieprawidłowy kod waluty"],
  ])("odrzuca: %s", async (_label, overrides, message) => {
    await expect(orders.createOrder(orderInput(overrides))).rejects.toThrow(
      message,
    );
    expect(mockState.orders.size).toBe(0);
    expect(balance()).toBe(10_000);
  });

  it("toleruje minutę opóźnienia daty realizacji", async () => {
    const order = await orders.createOrder(
      orderInput({ scheduled_at: NOW - 30_000 }),
    );
    expect(order.status).toBe("PENDING");
  });

  it("odrzuca nieistniejący portfel", async () => {
    await expect(
      orders.createOrder(orderInput({ id_wallet: 5 })),
    ).rejects.toThrow("Nie znaleziono portfela");
  });

  it("odrzuca kategorię z innego portfela", async () => {
    await expect(
      orders.createOrder(orderInput({ category_id: OTHER_WALLET_CATEGORY })),
    ).rejects.toThrow("Kategoria nie należy do wybranego portfela");
  });

  it("pilnuje limitu dźwigni dla filaru kategorii", async () => {
    await expect(
      orders.createOrder(orderInput({ leverage: 2 })),
    ).rejects.toThrow("Maksymalna dźwignia dla tego filaru to 1:1");
    await expect(
      orders.createOrder(
        orderInput({ category_id: CFD_CATEGORY, leverage: 20 }),
      ),
    ).rejects.toThrow("Maksymalna dźwignia dla tego filaru to 10:1");
  });
});

describe("createOrder — rezerwacja środków", () => {
  it("zlecenie natychmiastowe rezerwuje wartość ze spreadem, bez bufora widełek", async () => {
    const order = await orders.createOrder(orderInput());

    // 10 × 100 PLN + połowa spreadu PLN (0,3% / 2).
    expect(order.reserved_amount).toBeCloseTo(1001.5, 6);
    expect(balance()).toBeCloseTo(10_000 - 1001.5, 6);
    expect(order).toMatchObject({
      symbol: "PKO",
      status: "PENDING",
      category_id: STOCKS_CATEGORY,
      currency: "PLN",
      leverage: 1,
    });
  });

  it("zlecenie odroczone rezerwuje dodatkowo bufor widełek", async () => {
    const order = await orders.createOrder(
      orderInput({ scheduled_at: NOW + DAY }),
    );
    expect(order.reserved_amount).toBeCloseTo(1001.5 * 1.05, 6);
  });

  it("dla waluty obcej przelicza kurs i dolicza opłatę za przewalutowanie", async () => {
    const order = await orders.createOrder(
      orderInput({ symbol: "AAPL", currency: "USD", fx_rate: 4 }),
    );
    // 10 × 100 USD × 4 + połowa spreadu USD (0,15% / 2) + 1,44% FX.
    expect(order.reserved_amount).toBeCloseTo(4000 * 1.00075 * 1.0144, 6);
    expect(order.fx_rate).toBe(4);
  });

  it("z dźwignią rezerwuje tylko depozyt", async () => {
    const order = await orders.createOrder(
      orderInput({ symbol: "^GSPC", category_id: CFD_CATEGORY, leverage: 10 }),
    );
    expect(order.reserved_amount).toBeCloseTo(100.15, 6);
    expect(order.leverage).toBe(10);
  });

  it("przy braku środków nic nie zapisuje", async () => {
    mockState.wallets.get(WALLET_ID)!.balance = 500;

    await expect(orders.createOrder(orderInput())).rejects.toThrow(
      "Niewystarczające środki",
    );
    expect(balance()).toBe(500);
    expect(mockState.orders.size).toBe(0);
  });

  it("zlecenie sprzedaży nie wymaga kategorii i niczego nie rezerwuje", async () => {
    const order = await orders.createOrder(
      orderInput({ type: "SELL", category_id: undefined }),
    );
    expect(order).toMatchObject({
      type: "SELL",
      category_id: null,
      reserved_amount: 0,
    });
    expect(balance()).toBe(10_000);
  });

  it("weryfikuje i zapisuje pozycję wskazaną w zleceniu sprzedaży", async () => {
    mockState.positions.set(101, {
      id: 101,
      wallet_id: WALLET_ID,
      symbol: "PKO",
      remaining_quantity: 8,
    });

    const order = await orders.createOrder(
      orderInput({
        type: "SELL",
        quantity: 5,
        positionId: 101,
        category_id: undefined,
      }),
    );

    expect(order.position_id).toBe(101);
    await expect(
      orders.createOrder(
        orderInput({
          type: "SELL",
          quantity: 9,
          positionId: 101,
          category_id: undefined,
        }),
      ),
    ).rejects.toThrow(
      "Wybrana pozycja nie zawiera wystarczającej liczby jednostek",
    );
  });
});

/* ------------------------------------------------------------------ */
/* getOrder / cancelOrder                                              */
/* ------------------------------------------------------------------ */

describe("getOrder", () => {
  it("zgłasza błąd dla nieistniejącego lub nieprawidłowego id", async () => {
    await expect(orders.getOrder(123)).rejects.toThrow(
      "Nie znaleziono zlecenia",
    );
    await expect(orders.getOrder(1.5)).rejects.toThrow(
      "Nieprawidłowy identyfikator zlecenia",
    );
  });
});

describe("cancelOrder", () => {
  it("zwraca zarezerwowane środki i powiadamia użytkownika", async () => {
    const created = await orders.createOrder(orderInput());

    const cancelled = await orders.cancelOrder(created.id);

    expect(cancelled).toMatchObject({
      status: "CANCELLED",
      reserved_amount: 0,
      failure_reason: "Anulowane przez użytkownika",
    });
    expect(balance()).toBeCloseTo(10_000, 6);
    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "info",
        title: "Zlecenie kupna anulowane",
        message: expect.stringContaining("wróciły do portfela"),
      }),
    );
  });

  it("nie pozwala anulować zlecenia, które już nie czeka", async () => {
    const order = seedOrder({ status: "EXECUTED" });

    await expect(orders.cancelOrder(order.id)).rejects.toThrow(
      "Zlecenie nie oczekuje już na realizację",
    );
    expect(balance()).toBe(10_000);
    expect(mockNotify).not.toHaveBeenCalled();
  });
});

/* ------------------------------------------------------------------ */
/* executeOrder                                                        */
/* ------------------------------------------------------------------ */

describe("executeOrder", () => {
  it("zlecenia zakończone zwraca bez zmian", async () => {
    const order = seedOrder({ status: "CANCELLED" });
    await expect(orders.executeOrder(order)).resolves.toEqual({
      status: "CANCELLED",
      order,
    });
    expect(mockCreateTransaction).not.toHaveBeenCalled();
  });

  it("nie realizuje zlecenia przed terminem", async () => {
    const order = seedOrder({ scheduled_at: NOW + DAY });

    const result = await orders.executeOrder(order, { now: NOW });

    expect(result.status).toBe("PENDING");
    expect(mockGetCandles).not.toHaveBeenCalled();
  });

  it("realizuje natychmiast po podanej cenie i rozlicza przedpłatę", async () => {
    const order = seedOrder({ reserved_amount: 1050 });

    const result = await orders.executeOrder(order, {
      immediate: true,
      price: 101,
      now: NOW,
    });

    expect(result.status).toBe("EXECUTED");
    expect(result.order).toMatchObject({
      execution_price: 101,
      executed_at: NOW,
    });
    expect(mockCreateTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        symbol: "PKO",
        type: "BUY",
        quantity: 10,
        price: 101,
        prepaidAmount: 1050,
        leverage: 1,
      }),
    );
    // Zarezerwowano 1050, transakcja kosztowała 1000 → 50 zwrotu.
    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "success",
        title: "Zlecenie kupna zrealizowane",
        message: expect.stringContaining("Zwrot 50,00 PLN"),
      }),
    );
  });

  it("przekazuje wybraną pozycję do transakcji sprzedaży", async () => {
    const order = seedOrder({
      type: "SELL",
      category_id: null,
      quantity: 2,
      reserved_amount: 0,
      position_id: 101,
    });

    await orders.executeOrder(order, {
      immediate: true,
      price: 102,
      now: NOW,
    });

    expect(mockCreateTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "SELL",
        quantity: 2,
        positionId: 101,
      }),
    );
  });

  it("w trybie natychmiastowym bez ceny pobiera aktualny kurs", async () => {
    mockGetQuote.mockResolvedValue({ price: 99 });
    const order = seedOrder();

    const result = await orders.executeOrder(order, {
      immediate: true,
      now: NOW,
    });

    expect(mockGetQuote).toHaveBeenCalledWith("PKO");
    expect(result.order.execution_price).toBe(99);
  });

  it("bez danych cenowych zostawia zlecenie w oczekiwaniu", async () => {
    const order = seedOrder();

    const result = await orders.executeOrder(order, { now: NOW });

    expect(result).toMatchObject({
      status: "PENDING",
      reason: "Brak danych cenowych do realizacji zlecenia",
    });
    expect(mockState.orders.get(order.id)!.status).toBe("PENDING");
  });

  it("zlecenie odroczone realizuje po cenie otwarcia pierwszej świecy po terminie", async () => {
    const order = seedOrder({ scheduled_at: NOW - DAY });
    mockGetCandles.mockResolvedValue([
      candle(NOW - 3 * DAY, 80),
      candle(NOW - DAY + 60_000, 102),
      candle(NOW, 104),
    ]);

    const result = await orders.executeOrder(order, { now: NOW });

    expect(mockGetCandles).toHaveBeenCalledWith("PKO", "1d", 8);
    expect(result.status).toBe("EXECUTED");
    expect(result.order).toMatchObject({
      execution_price: 102,
      executed_at: NOW - DAY + 60_000,
    });
  });

  it("anuluje zlecenie, gdy cena wyjdzie poza widełki, i zwraca rezerwację", async () => {
    mockState.wallets.get(WALLET_ID)!.balance = 8_950;
    const order = seedOrder({ reserved_amount: 1050, tolerance_percent: 5 });
    mockGetCandles.mockResolvedValue([candle(NOW - DAY, 110)]);

    const result = await orders.executeOrder(order, { now: NOW });

    expect(result.status).toBe("CANCELLED");
    expect(result.reason).toContain("odbiega od ceny referencyjnej");
    expect(result.order).toMatchObject({
      status: "CANCELLED",
      reserved_amount: 0,
    });
    expect(balance()).toBe(10_000);
    expect(mockCreateTransaction).not.toHaveBeenCalled();
    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: "error",
        title: "Zlecenie kupna anulowane",
      }),
    );
  });

  it("krypto nie podlega widełkom (rynek działa całą dobę)", async () => {
    const order = seedOrder({
      symbol: "BTC-USD",
      currency: "USD",
      reference_price: 100,
    });
    mockGetCandles.mockResolvedValue([candle(NOW - DAY, 150)]);

    const result = await orders.executeOrder(order, { now: NOW });

    expect(result.status).toBe("EXECUTED");
    expect(result.order.execution_price).toBe(150);
  });

  it("obligacje skarbowe realizuje po wartości nominalnej bez pobierania kursu", async () => {
    const order = seedOrder({ symbol: "EDO", reference_price: 100 });

    const result = await orders.executeOrder(order, { now: NOW });

    expect(result.order.execution_price).toBe(100);
    expect(mockGetCandles).not.toHaveBeenCalled();
    expect(mockGetQuote).not.toHaveBeenCalled();
  });

  it("CFD szuka świec 5-minutowych, a gdy ich brak — dziennych", async () => {
    const order = seedOrder({ symbol: "^GSPC", currency: "USD" });
    mockGetCandles.mockImplementation(async (_symbol, interval) =>
      interval === "5m" ? [] : [candle(NOW - DAY, 101)],
    );

    const result = await orders.executeOrder(order, { now: NOW });

    expect(mockGetCandles.mock.calls.map(([, interval]) => interval)).toEqual([
      "5m",
      "1d",
    ]);
    expect(result.order.execution_price).toBe(101);
  });

  it("gdy transakcja się nie powiedzie, anuluje zlecenie z jej powodem", async () => {
    mockCreateTransaction.mockRejectedValue(
      new Error("Brak pozycji do sprzedaży"),
    );
    const order = seedOrder({ type: "SELL", reserved_amount: 0 });

    const result = await orders.executeOrder(order, {
      immediate: true,
      price: 100,
      now: NOW,
    });

    expect(result).toMatchObject({
      status: "CANCELLED",
      reason: "Brak pozycji do sprzedaży",
    });
    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Zlecenie sprzedaży anulowane" }),
    );
  });

  it("informuje o podatku przy sprzedaży", async () => {
    mockCreateTransaction.mockResolvedValue({ total_wallet: 1000, tax: 19 });
    const order = seedOrder({ type: "SELL", reserved_amount: 0 });

    await orders.executeOrder(order, { immediate: true, price: 100, now: NOW });

    expect(mockNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Zlecenie sprzedaży zrealizowane",
        message: expect.stringContaining("podatek w kwocie 19,00 PLN"),
      }),
    );
  });

  it("nie realizuje tego samego zlecenia dwa razy równolegle", async () => {
    let finish!: () => void;
    mockCreateTransaction.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ total_wallet: 1000, tax: 0 });
        }),
    );
    const order = seedOrder();

    const first = orders.executeOrder(order, {
      immediate: true,
      price: 100,
      now: NOW,
    });
    const second = await orders.executeOrder(order, {
      immediate: true,
      price: 100,
      now: NOW,
    });
    finish();

    expect(second.status).toBe("PENDING");
    expect((await first).status).toBe("EXECUTED");
    expect(mockCreateTransaction).toHaveBeenCalledTimes(1);
  });
});

/* ------------------------------------------------------------------ */
/* processPendingOrders                                                */
/* ------------------------------------------------------------------ */

describe("processPendingOrders", () => {
  it("realizuje tylko wymagalne zlecenia użytkownika", async () => {
    const due = seedOrder({ symbol: "EDO", scheduled_at: NOW - DAY });
    seedOrder({ symbol: "EDO", scheduled_at: NOW + DAY });
    seedOrder({
      symbol: "EDO",
      id_wallet: OTHER_WALLET_ID,
      scheduled_at: NOW - DAY,
    });

    const results = await orders.processPendingOrders(USER_ID, NOW);

    expect(results.map((result) => [result.order.id, result.status])).toEqual([
      [due.id, "EXECUTED"],
    ]);
  });

  it("błąd jednego zlecenia nie zatrzymuje pozostałych", async () => {
    seedOrder({ symbol: "EDO", scheduled_at: NOW - 2 * DAY });
    const second = seedOrder({ symbol: "EDO", scheduled_at: NOW - DAY });
    mockCreateTransaction
      .mockRejectedValueOnce("nie-Error")
      .mockResolvedValueOnce({ total_wallet: 1000, tax: 0 });

    const results = await orders.processPendingOrders(USER_ID, NOW);

    expect(results.map((result) => result.status)).toEqual([
      "CANCELLED",
      "EXECUTED",
    ]);
    expect(results[0].reason).toBe("Nie udało się zrealizować zlecenia");
    expect(results[1].order.id).toBe(second.id);
  });

  it("równoległe wywołania dla jednego użytkownika współdzielą przetwarzanie", async () => {
    seedOrder({ symbol: "EDO" });

    const [a, b] = await Promise.all([
      orders.processPendingOrders(USER_ID, NOW),
      orders.processPendingOrders(USER_ID, NOW),
    ]);

    expect(a).toBe(b);
    expect(mockCreateTransaction).toHaveBeenCalledTimes(1);
  });

  it("odrzuca nieprawidłowy identyfikator użytkownika", async () => {
    await expect(orders.processPendingOrders(0)).rejects.toThrow(
      "Nieprawidłowy identyfikator użytkownika",
    );
  });
});
