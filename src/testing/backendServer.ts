/**
 * Prawdziwy serwer backendu (`backend/server.js`) uruchamiany w testach
 * integracyjnych aplikacji.
 *
 * Serwer nasłuchuje na losowym porcie `127.0.0.1`. Zastąpiona jest tylko
 * biblioteka `yahoo-finance2` — jej metody to atrapy z {@link mockYahoo},
 * którym test ustawia odpowiedzi. Plik testu musi zarejestrować atrapę:
 * ```ts
 * jest.mock("../../../backend/node_modules/yahoo-finance2", () =>
 *   require("../../testing/backendServer").yahooFinanceModuleMock(),
 * );
 * ```
 *
 * @module src/testing/backendServer
 */
import { jest } from "@jest/globals";

/** Sekret JWT używany przez serwer w testach. */
export const TEST_JWT_SECRET = "sekret-testow-integracyjnych";

type YahooMethod = (...args: unknown[]) => Promise<unknown>;

/** Atrapy metod klienta Yahoo Finance, wspólne dla wszystkich instancji. */
export const mockYahoo = {
  search: jest.fn<YahooMethod>(),
  quote: jest.fn<YahooMethod>(),
  chart: jest.fn<YahooMethod>(),
  screener: jest.fn<YahooMethod>(),
  quoteSummary: jest.fn<YahooMethod>(),
  fundamentalsTimeSeries: jest.fn<YahooMethod>(),
};

/**
 * Moduł `yahoo-finance2` do zwrócenia z fabryki `jest.mock`.
 *
 * @returns Obiekt modułu, którego domyślny eksport tworzy klienta z {@link mockYahoo}.
 */
export function yahooFinanceModuleMock() {
  return {
    __esModule: true,
    default: function YahooFinance() {
      return mockYahoo;
    },
  };
}

type BackendModule = {
  app: {
    listen: (
      port: number,
      host: string,
      callback: () => void,
    ) => {
      address: () => { port: number };
      close: (callback: () => void) => void;
    };
  };
  clearCaches: () => void;
};

/** Uruchomiony serwer testowy. */
export type RunningBackend = {
  /** Adres bazowy, np. `http://127.0.0.1:54321`. */
  baseUrl: string;
  /** Czyści cache backendu (między testami). */
  clearCaches: () => void;
  /** Zatrzymuje serwer. */
  close: () => Promise<void>;
};

/**
 * Ładuje `backend/server.js` (bez automatycznego startu) i uruchamia go
 * na losowym porcie.
 *
 * @returns Adres serwera i funkcje sterujące.
 */
export async function startBackend(): Promise<RunningBackend> {
  process.env.JWT_SECRET = TEST_JWT_SECRET;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const backend = require("../../backend/server") as BackendModule;

  const server = await new Promise<ReturnType<BackendModule["app"]["listen"]>>(
    (resolve) => {
      const instance = backend.app.listen(0, "127.0.0.1", () =>
        resolve(instance),
      );
    },
  );

  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    clearCaches: backend.clearCaches,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
