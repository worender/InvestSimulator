import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

// Atrapa expo-sqlite: zapisuje wykonane zapytania i pozwala ustawić wyniki SELECT-ów.
type FakeState = {
  executed: string[];
  userExists: boolean;
  userCount: number;
  inTransaction: boolean;
  transactionStatements: string[];
};

const mockState: FakeState = {
  executed: [],
  userExists: true,
  userCount: 2,
  inTransaction: false,
  transactionStatements: [],
};

const mockNormalize = (sql: string) => sql.replace(/\s+/g, " ").trim();

const mockDatabase = {
  execAsync: jest.fn(async () => undefined),
  runAsync: jest.fn(async (sql: string) => {
    const statement = mockNormalize(sql);
    mockState.executed.push(statement);
    if (mockState.inTransaction) mockState.transactionStatements.push(statement);
    return { lastInsertRowId: 1, changes: 1 };
  }),
  getFirstAsync: jest.fn(async (sql: string) => {
    const statement = mockNormalize(sql);
    if (statement.startsWith("SELECT id FROM users WHERE id = ?")) {
      return mockState.userExists ? { id: 5 } : null;
    }
    if (statement.startsWith("SELECT COUNT(*) AS total FROM users")) {
      return { total: mockState.userCount };
    }
    // Pozostałe SELECT-y (np. seedowanie artykułów przy inicjalizacji) dostają dowolny wiersz.
    return { id: 1 };
  }),
  getAllAsync: jest.fn(async () => []),
  withTransactionAsync: jest.fn(async (task: () => Promise<void>) => {
    mockState.inTransaction = true;
    try {
      await task();
    } finally {
      mockState.inTransaction = false;
    }
  }),
};

jest.mock("expo-sqlite", () => ({
  openDatabaseAsync: jest.fn(async () => mockDatabase),
}));

// eslint-disable-next-line import/first
import {
  deleteUserProfile,
  initializeDatabase,
  LAST_ACCOUNT_MESSAGE,
} from "../database";

// Inicjalizacja (tworzenie tabel, dane startowe) jest zapamiętywana — wykonujemy
// ją raz, żeby jej zapytania nie mieszały się z tym, co sprawdzają testy.
beforeAll(async () => {
  await initializeDatabase();
});

beforeEach(() => {
  mockState.executed = [];
  mockState.transactionStatements = [];
  mockState.userExists = true;
  mockState.userCount = 2;
});

describe("deleteUserProfile", () => {
  it("usuwa wszystkie dane konta w jednej transakcji, na końcu wiersz users", async () => {
    await deleteUserProfile(5);

    const deletes = mockState.transactionStatements.filter((sql) =>
      sql.startsWith("DELETE FROM"),
    );
    const tables = deletes.map((sql) => sql.split(" ")[2]);

    expect(tables).toEqual([
      "positions",
      "category_assets",
      "orders",
      "transactions",
      "portfolio_snapshots",
      "wallet",
      "favorite_assets",
      "notification_settings",
      "settings",
      "custom_accent_colors",
      "saved_article",
      "users",
    ]);
    // Żadne DELETE nie zostało wykonane poza transakcją.
    expect(
      mockState.executed.filter((sql) => sql.startsWith("DELETE FROM")),
    ).toEqual(deletes);
  });

  it("odmawia usunięcia jedynego konta i niczego nie kasuje", async () => {
    mockState.userCount = 1;

    await expect(deleteUserProfile(5)).rejects.toThrow(LAST_ACCOUNT_MESSAGE);
    expect(
      mockState.executed.filter((sql) => sql.startsWith("DELETE FROM")),
    ).toEqual([]);
  });

  it("zgłasza błąd dla nieistniejącego konta", async () => {
    mockState.userExists = false;

    await expect(deleteUserProfile(5)).rejects.toThrow("Nie znaleziono konta");
    expect(
      mockState.executed.filter((sql) => sql.startsWith("DELETE FROM")),
    ).toEqual([]);
  });

  it.each([0, -1, 1.5])(
    "odrzuca nieprawidłowy identyfikator: %s",
    async (id) => {
      await expect(deleteUserProfile(id)).rejects.toThrow();
    },
  );
});
