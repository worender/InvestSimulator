/**
 * Atrapa `expo-sqlite` dla testów: cienka nakładka na wbudowany w Node moduł
 * `node:sqlite` (Node 22.13+).
 *
 * Dzięki niej testy sprawdzają prawdziwy schemat, migracje i zapytania SQL
 * z `src/database/database.ts`, a każde `openDatabaseAsync` daje nową,
 * pustą bazę w pamięci.
 *
 * Użycie w pliku testu:
 * ```ts
 * jest.mock("expo-sqlite", () =>
 *   require("../../testing/nodeSqlite").createExpoSqliteMock(),
 * );
 * ```
 *
 * @module src/testing/nodeSqlite
 */

type SqlParam = string | number | bigint | null | Uint8Array;

// Projekt nie ma @types/node, więc opisujemy tylko używaną część API.
type Statement = {
  run: (...params: SqlParam[]) => {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  };
  get: (...params: SqlParam[]) => unknown;
  all: (...params: SqlParam[]) => unknown[];
};
type DatabaseSyncClass = new (path: string) => {
  exec: (sql: string) => void;
  prepare: (sql: string) => Statement;
  close: () => void;
};

/** Zamienia parametry expo-sqlite (tablica albo lista) na typy `node:sqlite`. */
const toParams = (params: unknown[]): SqlParam[] => {
  const list =
    params.length === 1 && Array.isArray(params[0]) ? params[0] : params;
  return list.map((value) => {
    if (value === undefined) return null;
    if (typeof value === "boolean") return value ? 1 : 0;
    return value as SqlParam;
  });
};

/** `node:sqlite` zwraca obiekty bez prototypu — zamieniamy je na zwykłe. */
const toRow = (row: unknown) => (row ? { ...(row as object) } : null);

/**
 * Tworzy obiekt modułu `expo-sqlite` z funkcją `openDatabaseAsync`.
 *
 * @returns Atrapa modułu do zwrócenia z fabryki `jest.mock("expo-sqlite")`.
 */
export function createExpoSqliteMock() {
  const { DatabaseSync } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("node:sqlite") as { DatabaseSync: DatabaseSyncClass };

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
}
