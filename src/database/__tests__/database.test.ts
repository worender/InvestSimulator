import { beforeEach, describe, expect, it, jest } from "@jest/globals";

/*
 * Testy działają na prawdziwym SQLite: `expo-sqlite` jest podmienione na
 * cienką nakładkę na wbudowany w Node moduł `node:sqlite` (Node 22.13+).
 * Dzięki temu sprawdzamy prawdziwy schemat, migracje i zapytania SQL,
 * a każdy test dostaje własną, pustą bazę w pamięci.
 */
jest.mock("expo-sqlite", () => {
  type MockParam = string | number | bigint | null | Uint8Array;
  // Projekt nie ma @types/node, więc opisujemy tylko używaną część API.
  type MockStatement = {
    run: (...mockParams: MockParam[]) => {
      changes: number | bigint;
      lastInsertRowid: number | bigint;
    };
    get: (...mockParams: MockParam[]) => unknown;
    all: (...mockParams: MockParam[]) => unknown[];
  };
  type MockDatabaseSync = new (mockPath: string) => {
    exec: (mockSql: string) => void;
    prepare: (mockSql: string) => MockStatement;
    close: () => void;
  };
  const { DatabaseSync } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("node:sqlite") as { DatabaseSync: MockDatabaseSync };

  const toParams = (params: unknown[]): MockParam[] => {
    const list =
      params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
    return list.map((value) => {
      if (value === undefined) return null;
      if (typeof value === "boolean") return value ? 1 : 0;
      return value as MockParam;
    });
  };
  // node:sqlite zwraca obiekty bez prototypu — zamieniamy je na zwykłe.
  const toRow = (row: unknown) => (row ? { ...(row as object) } : null);

  return {
    openDatabaseAsync: async () => {
      const db = new DatabaseSync(":memory:");
      return {
        execAsync: async (sql: string) => {
          db.exec(sql);
        },
        runAsync: async (sql: string, ...params: unknown[]) => {
          const result = db.prepare(sql).run(...toParams(params));
          return {
            changes: Number(result.changes),
            lastInsertRowId: Number(result.lastInsertRowid),
          };
        },
        getFirstAsync: async (sql: string, ...params: unknown[]) =>
          toRow(db.prepare(sql).get(...toParams(params))),
        getAllAsync: async (sql: string, ...params: unknown[]) =>
          db
            .prepare(sql)
            .all(...toParams(params))
            .map((row) => toRow(row)),
        withTransactionAsync: async (task: () => Promise<void>) => {
          db.exec("BEGIN");
          try {
            await task();
            db.exec("COMMIT");
          } catch (error) {
            db.exec("ROLLBACK");
            throw error;
          }
        },
        closeAsync: async () => db.close(),
      };
    },
  };
});

type DatabaseModule = typeof import("../database");
let db: DatabaseModule;

const USER = 1;
const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 0, 5, 9, 0);

beforeEach(() => {
  // Świeża kopia modułu = nowe połączenie = nowa, pusta baza.
  jest.isolateModules(() => {
    db = jest.requireActual<DatabaseModule>("../database");
  });
});

const mainWallet = async () => (await db.getWallets(USER))[0];
const balanceOf = async (walletId: number) =>
  (await db.getWallet(USER, walletId))!.balance;

/** Portfel główny z kategorią akcji — punkt wyjścia testów transakcji. */
const setupStocks = async () => {
  const wallet = await mainWallet();
  const category = await db.createCategory(wallet.id, {
    name: "Akcje",
    kind: "stocks",
  });
  return { wallet, category };
};

/* ------------------------------------------------------------------ */
/* Inicjalizacja                                                       */
/* ------------------------------------------------------------------ */

describe("initializeDatabase", () => {
  it("tworzy konto domyślne z jednym portfelem i ustawieniami", async () => {
    await db.initializeDatabase();
    await db.initializeDatabase();

    const wallets = await db.getWallets(USER);
    expect(wallets).toHaveLength(1);
    expect(wallets[0]).toMatchObject({
      name: "Główny portfel",
      balance: 10_000,
      currency: "PLN",
      id_user: USER,
    });
    expect(await db.getSettings(USER)).toMatchObject({ currency: "PLN" });
  });
});

/* ------------------------------------------------------------------ */
/* Portfele                                                            */
/* ------------------------------------------------------------------ */

describe("portfele", () => {
  it("createWallet uzupełnia wartości domyślne i normalizuje walutę", async () => {
    const wallet = await db.createWallet(USER, {
      name: "Oszczędności",
      currency: "eur",
    });

    expect(wallet).toMatchObject({
      name: "Oszczędności",
      currency: "EUR",
      balance: 10_000,
      icon: "wallet-outline",
      id_user: USER,
    });
    expect(await db.getWallets(USER)).toHaveLength(2);
  });

  it("nie pozwala na dwa portfele o tej samej nazwie", async () => {
    await expect(
      db.createWallet(USER, { name: "Główny portfel", currency: "PLN" }),
    ).rejects.toThrow("Portfel o tej nazwie już istnieje");
  });

  it("pozwala na najwyżej 5 portfeli na konto", async () => {
    for (let i = 2; i <= db.MAX_WALLETS_PER_ACCOUNT; i++) {
      await db.createWallet(USER, { name: `Portfel ${i}`, currency: "PLN" });
    }

    await expect(
      db.createWallet(USER, { name: "Za dużo", currency: "PLN" }),
    ).rejects.toThrow("maksymalnie 5 portfeli");
    expect(await db.getWallets(USER)).toHaveLength(db.MAX_WALLETS_PER_ACCOUNT);
  });

  it("odrzuca nieprawidłowe dane portfela", async () => {
    await expect(
      db.createWallet(USER, { name: "X", currency: "ZŁOTY" }),
    ).rejects.toThrow("Nieprawidłowy kod waluty");
    await expect(
      db.createWallet(USER, { name: "X", currency: "PLN", icon: "Zła Ikona" }),
    ).rejects.toThrow("Nieprawidłowa nazwa ikony portfela");
  });

  it("updateWallet zmienia tylko podane pola", async () => {
    const wallet = await mainWallet();

    await db.updateWallet(wallet.id, USER, { name: "Emerytura" });

    expect(await db.getWallet(USER, wallet.id)).toMatchObject({
      name: "Emerytura",
      balance: 10_000,
      currency: "PLN",
    });
  });

  it("updateWallet odrzuca zajętą nazwę i cudzy portfel", async () => {
    const wallet = await mainWallet();
    await db.createWallet(USER, { name: "Drugi", currency: "PLN" });

    await expect(
      db.updateWallet(wallet.id, USER, { name: "Drugi" }),
    ).rejects.toThrow("Portfel o tej nazwie już istnieje");
    await expect(
      db.updateWallet(wallet.id, 2, { name: "Cudzy" }),
    ).rejects.toThrow("Nie znaleziono portfela");
    expect((await db.getWallet(USER, wallet.id))!.name).toBe("Główny portfel");
  });

  it("wpłata i wypłata zmieniają saldo, ale nie pozwalają zejść poniżej zera", async () => {
    const wallet = await mainWallet();

    await db.depositToWallet(wallet.id, USER, 500);
    await db.withdrawFromWallet(wallet.id, USER, 2_000);
    expect(await balanceOf(wallet.id)).toBe(8_500);

    await expect(db.withdrawFromWallet(wallet.id, USER, 9_000)).rejects.toThrow(
      "Niewystarczające środki w portfelu",
    );
    await expect(db.depositToWallet(wallet.id, USER, 0)).rejects.toThrow(
      "Kwota musi być większa od zera",
    );
    expect(await balanceOf(wallet.id)).toBe(8_500);
  });

  it("przelew między portfelami uwzględnia przeliczoną kwotę docelową", async () => {
    const source = await mainWallet();
    const target = await db.createWallet(USER, {
      name: "Euro",
      currency: "EUR",
      balance: 0,
    });

    await db.transferBetweenWallets(USER, source.id, target.id, 430, 100);

    expect(await balanceOf(source.id)).toBe(9_570);
    expect(await balanceOf(target.id)).toBe(100);
  });

  it("przelew bez pokrycia niczego nie zmienia", async () => {
    const source = await mainWallet();
    const target = await db.createWallet(USER, {
      name: "Drugi",
      currency: "PLN",
    });

    await expect(
      db.transferBetweenWallets(USER, source.id, target.id, 50_000, 50_000),
    ).rejects.toThrow("Niewystarczające środki w portfelu");
    await expect(
      db.transferBetweenWallets(USER, source.id, source.id, 10, 10),
    ).rejects.toThrow("tego samego portfela");

    expect(await balanceOf(source.id)).toBe(10_000);
    expect(await balanceOf(target.id)).toBe(10_000);
  });

  it("deleteWallet usuwa portfel razem z kategoriami, pozycjami i historią", async () => {
    const { category } = await setupStocks();
    const second = await db.createWallet(USER, {
      name: "Drugi",
      currency: "PLN",
    });
    const secondCategory = await db.createCategory(second.id, {
      name: "Akcje",
    });
    await db.createTransaction({
      id_wallet: second.id,
      category_id: secondCategory.id,
      symbol: "PKO",
      type: "BUY",
      quantity: 1,
      price: 50,
    });

    await db.deleteWallet(second.id, USER);

    expect((await db.getWallets(USER)).map((w) => w.id)).not.toContain(
      second.id,
    );
    expect(await db.getCategories(second.id)).toEqual([]);
    expect(await db.getPositions(second.id)).toEqual([]);
    expect(await db.getTransactions(second.id)).toEqual([]);
    // Dane innego portfela zostają.
    expect(await db.getCategories((await mainWallet()).id)).toEqual([
      expect.objectContaining({ id: category.id }),
    ]);
  });

  it("nie pozwala usunąć ostatniego portfela", async () => {
    const wallet = await mainWallet();
    await expect(db.deleteWallet(wallet.id, USER)).rejects.toThrow(
      "co najmniej jedno portfolio",
    );
    expect(await db.getWallets(USER)).toHaveLength(1);
  });
});

/* ------------------------------------------------------------------ */
/* Kategorie i pozycje                                                 */
/* ------------------------------------------------------------------ */

describe("kategorie", () => {
  it("createCategory przycina nazwę i zapisuje rodzaj filaru", async () => {
    const wallet = await mainWallet();

    const category = await db.createCategory(wallet.id, {
      name: "  Krypto  ",
      kind: "crypto",
    });

    expect(category).toMatchObject({
      name: "Krypto",
      kind: "crypto",
      wallet_id: wallet.id,
    });
    expect(await db.getCategories(wallet.id)).toHaveLength(1);
  });

  it("odrzuca pustą nazwę, nieznany filar i nieistniejący portfel", async () => {
    const wallet = await mainWallet();

    await expect(db.createCategory(wallet.id, { name: "   " })).rejects.toThrow(
      "Nieprawidłowa nazwa kategorii",
    );
    await expect(
      db.createCategory(wallet.id, { name: "X", kind: "forex" as never }),
    ).rejects.toThrow("Nieprawidłowy rodzaj filaru");
    await expect(db.createCategory(999, { name: "X" })).rejects.toThrow(
      "Nie znaleziono portfela",
    );
  });
});

describe("pozycje", () => {
  it("createPosition zapisuje partię, a getPositions zwraca najnowsze najpierw", async () => {
    const { wallet, category } = await setupStocks();

    await db.createPosition(category.id, {
      category_id: category.id,
      symbol: "pko",
      quantity: 10,
      buy_price: 50,
      opened_at: T0,
    });
    const newer = await db.createPosition(category.id, {
      category_id: category.id,
      symbol: "PZU",
      quantity: 2,
      buy_price: 40,
      opened_at: T0 + DAY,
      leverage: 1,
    });

    const positions = await db.getPositions(wallet.id);
    expect(positions.map((p) => p.symbol)).toEqual(["PZU", "PKO"]);
    expect(positions[1]).toMatchObject({
      initial_quantity: 10,
      remaining_quantity: 10,
      leverage: 1,
    });

    await db.updatePosition(newer.id, { remaining_quantity: 1 });
    expect((await db.getPositions(wallet.id))[0].remaining_quantity).toBe(1);
  });

  it("odrzuca nieprawidłowe dane pozycji", async () => {
    const { category } = await setupStocks();
    const base = {
      category_id: category.id,
      symbol: "PKO",
      quantity: 1,
      buy_price: 10,
    };

    await expect(
      db.createPosition(category.id, { ...base, quantity: 0 }),
    ).rejects.toThrow("Ilość i cena muszą być większe od zera");
    await expect(
      db.createPosition(category.id, { ...base, leverage: 0.5 }),
    ).rejects.toThrow("Nieprawidłowa dźwignia finansowa");
    await expect(db.createPosition(999, base)).rejects.toThrow(
      "Nie znaleziono kategorii aktywów",
    );
    await expect(
      db.updatePosition(999, { remaining_quantity: 1 }),
    ).rejects.toThrow("Nie znaleziono pozycji");
    await expect(
      db.updatePosition(1, { remaining_quantity: -1 }),
    ).rejects.toThrow("Pozostała ilość nie może być ujemna");
    await expect(db.updatePosition(1, {})).rejects.toThrow("Brak danych");
  });
});

/* ------------------------------------------------------------------ */
/* Transakcje                                                          */
/* ------------------------------------------------------------------ */

describe("createTransaction — kupno", () => {
  it("pobiera wartość ze spreadem i otwiera pozycję", async () => {
    const { wallet, category } = await setupStocks();

    const transaction = await db.createTransaction({
      id_wallet: wallet.id,
      category_id: category.id,
      symbol: "pko",
      type: "BUY",
      quantity: 10,
      price: 100,
      createdAt: T0,
    });

    // 1000 PLN + połowa spreadu PLN (0,3% / 2) = 1001,50 PLN.
    expect(transaction).toMatchObject({
      symbol: "PKO",
      type: "BUY",
      currency: "PLN",
      fx_rate: 1,
      tax: 0,
    });
    expect(transaction.total_wallet).toBeCloseTo(1001.5, 6);
    expect(transaction.fee).toBeCloseTo(1.5, 6);
    expect(await balanceOf(wallet.id)).toBeCloseTo(8998.5, 6);

    const [position] = await db.getPositions(wallet.id);
    expect(position).toMatchObject({
      symbol: "PKO",
      remaining_quantity: 10,
      buy_price: 100,
      opened_at: T0,
    });
    expect(position.buy_price_wallet).toBeCloseTo(100.15, 6);
  });

  it("dla waluty obcej przelicza kurs i dolicza opłatę FX", async () => {
    const { wallet, category } = await setupStocks();

    const transaction = await db.createTransaction({
      id_wallet: wallet.id,
      category_id: category.id,
      symbol: "AAPL",
      type: "BUY",
      quantity: 1,
      price: 200,
      currency: "usd",
      fxRate: 4,
    });

    expect(transaction.currency).toBe("USD");
    expect(transaction.total_wallet).toBeCloseTo(800 * 1.00075 * 1.0144, 6);
  });

  it("z dźwignią pobiera tylko depozyt, a przedpłatę odlicza", async () => {
    const wallet = await mainWallet();
    const crypto = await db.createCategory(wallet.id, {
      name: "Krypto",
      kind: "crypto",
    });

    await db.createTransaction({
      id_wallet: wallet.id,
      category_id: crypto.id,
      symbol: "BTC-USD",
      type: "BUY",
      quantity: 1,
      price: 1000,
      currency: "PLN",
      leverage: 5,
      prepaidAmount: 100,
    });

    // Depozyt 1001,50 / 5 = 200,30, z czego 100 opłacono wcześniej (rezerwacja zlecenia).
    expect(await balanceOf(wallet.id)).toBeCloseTo(10_000 - 100.3, 6);
    expect((await db.getPositions(wallet.id))[0].leverage).toBe(5);
  });

  it("przy braku środków wycofuje całą operację", async () => {
    const { wallet, category } = await setupStocks();

    await expect(
      db.createTransaction({
        id_wallet: wallet.id,
        category_id: category.id,
        symbol: "PKO",
        type: "BUY",
        quantity: 1000,
        price: 100,
      }),
    ).rejects.toThrow("Niewystarczające środki w portfelu");

    expect(await balanceOf(wallet.id)).toBe(10_000);
    expect(await db.getPositions(wallet.id)).toEqual([]);
    expect(await db.getTransactions(wallet.id)).toEqual([]);
  });

  it("odrzuca kategorię z innego portfela i brak kategorii", async () => {
    const { category } = await setupStocks();
    const other = await db.createWallet(USER, {
      name: "Drugi",
      currency: "PLN",
    });
    const input = {
      id_wallet: other.id,
      symbol: "PKO",
      type: "BUY" as const,
      quantity: 1,
      price: 10,
    };

    await expect(
      db.createTransaction({ ...input, category_id: category.id }),
    ).rejects.toThrow("Kategoria nie należy do wybranego portfela");
    await expect(db.createTransaction(input)).rejects.toThrow(
      "wymagany jest identyfikator kategorii",
    );
    expect(await balanceOf(other.id)).toBe(10_000);
  });
});

describe("createTransaction — sprzedaż", () => {
  const buy = (
    walletId: number,
    categoryId: number,
    price: number,
    at: number,
  ) =>
    db.createTransaction({
      id_wallet: walletId,
      category_id: categoryId,
      symbol: "PKO",
      type: "BUY",
      quantity: 10,
      price,
      createdAt: at,
    });

  it("sprzedaje najpierw najstarsze partie (FIFO) i pobiera podatek od zysku", async () => {
    const { wallet, category } = await setupStocks();
    await buy(wallet.id, category.id, 100, T0);
    await buy(wallet.id, category.id, 120, T0 + DAY);
    const balanceBefore = await balanceOf(wallet.id);

    const sell = await db.createTransaction({
      id_wallet: wallet.id,
      symbol: "PKO",
      type: "SELL",
      quantity: 15,
      price: 150,
      createdAt: T0 + 2 * DAY,
    });

    // Sprzedaż 15 × 150 minus połowa spreadu = 2246,625 PLN.
    // Zysk: partia 1 (10 szt. po 100,15) + partia 2 (5 szt. po 120,18)
    // = 496,25 + 147,975 = 644,225 → podatek 19% = 122,40 PLN.
    expect(sell.tax).toBeCloseTo(122.4, 6);
    expect(sell.total_wallet).toBeCloseTo(2246.63 - 122.4, 6);
    expect(await balanceOf(wallet.id)).toBeCloseTo(
      balanceBefore + 2246.63 - 122.4,
      6,
    );

    const remaining = (await db.getPositions(wallet.id))
      .sort((a, b) => a.opened_at - b.opened_at)
      .map((p) => p.remaining_quantity);
    expect(remaining).toEqual([0, 5]);
  });

  it("sprzedaje wskazaną pozycję i szacuje dla niej taki sam podatek", async () => {
    const { wallet, category } = await setupStocks();
    await buy(wallet.id, category.id, 100, T0);
    await buy(wallet.id, category.id, 120, T0 + DAY);
    const [newestPosition] = await db.getPositions(wallet.id);
    const saleInput = {
      id_wallet: wallet.id,
      symbol: "PKO",
      type: "SELL" as const,
      quantity: 5,
      price: 150,
      createdAt: T0 + 2 * DAY,
      positionId: newestPosition.id,
    };

    const estimatedTax = await db.estimateSaleTax(saleInput);
    const sell = await db.createTransaction(saleInput);

    expect(sell.tax).toBe(estimatedTax);
    expect(
      (await db.getPositions(wallet.id))
        .sort((a, b) => a.opened_at - b.opened_at)
        .map((position) => position.remaining_quantity),
    ).toEqual([10, 5]);
  });

  it("wymaga wskazania konkretnej pozycji z dźwignią", async () => {
    const wallet = await mainWallet();
    const category = await db.createCategory(wallet.id, {
      name: "Krypto",
      kind: "crypto",
    });
    await db.createTransaction({
      id_wallet: wallet.id,
      category_id: category.id,
      symbol: "BTC-USD",
      type: "BUY",
      quantity: 1,
      price: 100,
      leverage: 5,
      createdAt: T0,
    });
    const [position] = await db.getPositions(wallet.id);
    const sale = {
      id_wallet: wallet.id,
      symbol: "BTC-USD",
      type: "SELL" as const,
      quantity: 1,
      price: 120,
    };

    await expect(db.createTransaction(sale)).rejects.toThrow(
      "Wybierz konkretną pozycję z dźwignią do sprzedaży",
    );
    await expect(
      db.createTransaction({ ...sale, positionId: position.id }),
    ).resolves.toMatchObject({ type: "SELL", quantity: 1 });
    expect((await db.getPositions(wallet.id))[0].remaining_quantity).toBe(0);
  });

  it("przy stracie nie pobiera podatku", async () => {
    const { wallet, category } = await setupStocks();
    await buy(wallet.id, category.id, 100, T0);

    const sell = await db.createTransaction({
      id_wallet: wallet.id,
      symbol: "PKO",
      type: "SELL",
      quantity: 10,
      price: 80,
    });

    expect(sell.tax).toBe(0);
    expect(sell.total_wallet).toBeCloseTo(798.8, 6);
  });

  it("nie pozwala sprzedać więcej, niż jest w portfelu", async () => {
    const { wallet, category } = await setupStocks();
    await buy(wallet.id, category.id, 100, T0);
    const balanceBefore = await balanceOf(wallet.id);

    await expect(
      db.createTransaction({
        id_wallet: wallet.id,
        symbol: "PKO",
        type: "SELL",
        quantity: 11,
        price: 100,
      }),
    ).rejects.toThrow("Niewystarczająca ilość aktywa do sprzedaży");

    expect(await balanceOf(wallet.id)).toBe(balanceBefore);
    expect((await db.getPositions(wallet.id))[0].remaining_quantity).toBe(10);
  });

  it("historia transakcji jest posortowana od najnowszej", async () => {
    const { wallet, category } = await setupStocks();
    await buy(wallet.id, category.id, 100, T0);
    await db.createTransaction({
      id_wallet: wallet.id,
      symbol: "PKO",
      type: "SELL",
      quantity: 5,
      price: 100,
      createdAt: T0 + DAY,
    });

    expect((await db.getTransactions(wallet.id)).map((t) => t.type)).toEqual([
      "SELL",
      "BUY",
    ]);
  });
});

describe("dywidendy", () => {
  it("rozlicza ułamkowe udziały posiadane w ex-date po podatku i kursie FX tylko raz", async () => {
    const { wallet, category } = await setupStocks();
    await db.createTransaction({
      id_wallet: wallet.id,
      category_id: category.id,
      symbol: "AAPL",
      type: "BUY",
      quantity: 1.25,
      price: 100,
      createdAt: T0,
    });
    await db.createTransaction({
      id_wallet: wallet.id,
      symbol: "AAPL",
      type: "SELL",
      quantity: 0.25,
      price: 110,
      createdAt: T0 + 2 * DAY,
    });
    const exDate = T0 + DAY;
    const balanceBefore = await balanceOf(wallet.id);

    const payment = await db.creditStockDividend({
      id_wallet: wallet.id,
      symbol: "AAPL",
      exDate,
      amountPerShare: 2,
      currency: "USD",
      fxRate: 4,
    });

    expect(payment).toMatchObject({
      quantity: 1.25,
      gross_amount: 10,
      tax_amount: 1.9,
      net_amount: 8.1,
      fx_rate: 4,
    });
    expect(await balanceOf(wallet.id)).toBeCloseTo(balanceBefore + 8.1, 6);

    await expect(
      db.creditStockDividend({
        id_wallet: wallet.id,
        symbol: "AAPL",
        exDate,
        amountPerShare: 2,
        currency: "USD",
        fxRate: 4,
      }),
    ).resolves.toBeNull();
    expect(await balanceOf(wallet.id)).toBeCloseTo(balanceBefore + 8.1, 6);
  });

  it("czyści zaksięgowane dywidendy przed usunięciem portfeli", async () => {
    const { wallet, category } = await setupStocks();
    await db.createTransaction({
      id_wallet: wallet.id,
      category_id: category.id,
      symbol: "AAPL",
      type: "BUY",
      quantity: 1,
      price: 100,
      createdAt: T0,
    });
    await db.creditStockDividend({
      id_wallet: wallet.id,
      symbol: "AAPL",
      exDate: T0 + DAY,
      amountPerShare: 1,
      currency: "PLN",
      fxRate: 1,
    });

    await expect(db.clearLocalDatabase()).resolves.toBeUndefined();
    await expect(db.getWallets(USER)).resolves.toHaveLength(0);
  });
});

describe("createTransaction — walidacja", () => {
  it.each<[string, Record<string, unknown>, string]>([
    ["nieznany typ", { type: "HOLD" }, "Nieprawidłowy typ transakcji"],
    ["zerowa ilość", { quantity: 0 }, "Ilość i cena muszą być większe od zera"],
    [
      "ujemna przedpłata",
      { prepaidAmount: -1 },
      "Nieprawidłowa kwota przedpłaty",
    ],
    [
      "dźwignia ponad 100",
      { leverage: 101 },
      "Nieprawidłowa dźwignia finansowa",
    ],
    ["zły symbol", { symbol: "PKO;DROP" }, ""],
    ["nieistniejący portfel", { id_wallet: 999 }, "Nie znaleziono portfela"],
  ])("odrzuca: %s", async (_label, overrides, message) => {
    const { wallet, category } = await setupStocks();

    await expect(
      db.createTransaction({
        id_wallet: wallet.id,
        category_id: category.id,
        symbol: "PKO",
        type: "BUY",
        quantity: 1,
        price: 10,
        ...overrides,
      } as never),
    ).rejects.toThrow(message);
    expect(await balanceOf(wallet.id)).toBe(10_000);
  });
});
