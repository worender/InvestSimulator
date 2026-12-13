/**
 * Testy wydajności warstwy danych na dużej historii konta.
 *
 * Prawdziwy schemat i zapytania z `src/database/database.ts` oraz silnik
 * zleceń z `src/database/orders.ts`, na SQLite w pamięci (`node:sqlite`).
 * Na telefonie baza jest na dysku, więc czasy bezwzględne będą wyższe —
 * test służy głównie do oceny, jak czas rośnie z ilością danych.
 *
 * Uruchomienie: npm run test:perf
 * Wynik:        tests/performance/results/database.md
 */
import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

import type { CandleData } from "../../src/api/marketService";

jest.mock("expo-sqlite", () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require("../../src/testing/nodeSqlite").createExpoSqliteMock(),
);
// Ceny do realizacji zleceń — stała świeca otwarcia, bez sieci
jest.mock("../../src/api/marketService", () => ({
  getStockCandles: async (): Promise<CandleData[]> => [
    {
      timestamp: Date.UTC(2026, 11, 14, 8, 0),
      open: 50,
      high: 51,
      low: 49,
      close: 50.5,
    } as CandleData,
  ],
  getStockQuoteDetails: async () => null,
}));
jest.mock("../../src/notificationBus", () => ({
  ...jest.requireActual<object>("../../src/notificationBus"),
  notify: () => undefined,
}));

type DatabaseModule = typeof import("../../src/database/database");
type OrdersModule = typeof import("../../src/database/orders");
let db: DatabaseModule;
let orders: OrdersModule;

const USER = 1;
const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2025, 0, 2, 9, 0);

/** Kryteria (ms) — patrz dokumentacja, „Testowanie wydajności”. */
const LIMITS = {
  transactionP95: 20,
  read1000: 50,
  fifo500Lots: 250,
  orders200: 3000,
};

type Row = (string | number)[];
const report: { title: string; headers: string[]; rows: Row[] }[] = [];

// W jest-expo globalne `performance.now()` ma rozdzielczość 1 ms — bierzemy
// precyzyjny zegar z Node.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { performance: nodePerformance } = require("node:perf_hooks") as {
  performance: { now: () => number };
};
const now = () => nodePerformance.now();
const round = (ms: number) => Math.round(ms * 100) / 100;
const pct = (values: number[], p: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[
    Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  ];
};
const ok = (value: number, limit: number) => (value <= limit ? "✅" : "❌");

beforeEach(() => {
  jest.isolateModules(() => {
    db = jest.requireActual<DatabaseModule>("../../src/database/database");
    orders = jest.requireActual<OrdersModule>("../../src/database/orders");
  });
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});

/** Główny portfel z kategorią akcji i dużym saldem (żeby nie brakło środków). */
async function setup() {
  const wallet = (await db.getWallets(USER))[0];
  const category = await db.createCategory(wallet.id, {
    name: "Akcje",
    kind: "stocks",
  });
  await db.depositToWallet(wallet.id, USER, 100_000_000);
  return { wallet, category };
}

describe("wydajność bazy danych", () => {
  it("zapis 1000 transakcji kupna i odczyt dużej historii", async () => {
    const { wallet, category } = await setup();
    const symbols = Array.from({ length: 20 }, (_, i) => `S${i}`);
    const samples: number[] = [];

    for (let i = 0; i < 1000; i++) {
      const start = now();
      await db.createTransaction({
        id_wallet: wallet.id,
        category_id: category.id,
        symbol: symbols[i % symbols.length],
        type: "BUY",
        quantity: 1 + (i % 5),
        price: 50 + (i % 30),
        createdAt: T0 + i * 60_000,
      });
      samples.push(now() - start);
    }

    const firstHundred = samples.slice(0, 100);
    const lastHundred = samples.slice(-100);
    report.push({
      title: "Zapis transakcji kupna (1000 kolejnych)",
      headers: [
        "Próba",
        "p50 (ms)",
        "p95 (ms)",
        "max (ms)",
        `ocena p95 (≤ ${LIMITS.transactionP95})`,
      ],
      rows: [
        [
          "transakcje 1–100",
          round(pct(firstHundred, 50)),
          round(pct(firstHundred, 95)),
          round(Math.max(...firstHundred)),
          ok(pct(firstHundred, 95), LIMITS.transactionP95),
        ],
        [
          "transakcje 901–1000",
          round(pct(lastHundred, 50)),
          round(pct(lastHundred, 95)),
          round(Math.max(...lastHundred)),
          ok(pct(lastHundred, 95), LIMITS.transactionP95),
        ],
        [
          "wszystkie 1000",
          round(pct(samples, 50)),
          round(pct(samples, 95)),
          round(Math.max(...samples)),
          ok(pct(samples, 95), LIMITS.transactionP95),
        ],
      ],
    });

    const reads: Row[] = [];
    for (const [name, read] of [
      ["getPositions (1000 pozycji)", () => db.getPositions(wallet.id)],
      [
        "getTransactions (1000 transakcji)",
        () => db.getTransactions(wallet.id),
      ],
    ] as const) {
      const times: number[] = [];
      let count = 0;
      for (let i = 0; i < 30; i++) {
        const start = now();
        count = (await read()).length;
        times.push(now() - start);
      }
      expect(count).toBe(1000);
      reads.push([
        name,
        round(pct(times, 50)),
        round(pct(times, 95)),
        ok(pct(times, 95), LIMITS.read1000),
      ]);
    }
    report.push({
      title: "Odczyt dużej historii (30 powtórzeń)",
      headers: [
        "Zapytanie",
        "p50 (ms)",
        "p95 (ms)",
        `ocena p95 (≤ ${LIMITS.read1000})`,
      ],
      rows: reads,
    });

    expect(pct(samples, 95)).toBeLessThan(LIMITS.transactionP95 * 5);
  });

  it("sprzedaż FIFO — czas rośnie liniowo z liczbą zamykanych partii", async () => {
    const rows: Row[] = [];
    for (const lots of [10, 100, 500]) {
      jest.isolateModules(() => {
        db = jest.requireActual<DatabaseModule>("../../src/database/database");
      });
      const { wallet, category } = await setup();
      for (let i = 0; i < lots; i++) {
        await db.createTransaction({
          id_wallet: wallet.id,
          category_id: category.id,
          symbol: "PKO",
          type: "BUY",
          quantity: 2,
          price: 40 + (i % 10),
          createdAt: T0 + i * DAY,
        });
      }
      const start = now();
      await db.createTransaction({
        id_wallet: wallet.id,
        symbol: "PKO",
        type: "SELL",
        quantity: lots * 2,
        price: 60,
        createdAt: T0 + (lots + 1) * DAY,
      });
      const ms = now() - start;
      const open = (await db.getPositions(wallet.id)).filter(
        (p) => p.remaining_quantity > 0,
      );
      expect(open).toHaveLength(0);
      rows.push([
        lots,
        round(ms),
        round(ms / lots),
        lots === 500 ? ok(ms, LIMITS.fifo500Lots) : "—",
      ]);
    }
    report.push({
      title: "Sprzedaż zamykająca wszystkie partie (FIFO)",
      headers: [
        "Partie",
        "czas (ms)",
        "ms / partię",
        `ocena (500 partii ≤ ${LIMITS.fifo500Lots})`,
      ],
      rows,
    });
  });

  it("przetwarzanie 200 zaległych zleceń kupna", async () => {
    const { wallet, category } = await setup();
    const scheduledAt = Date.UTC(2026, 11, 14, 8, 0);
    for (let i = 0; i < 200; i++) {
      await orders.createOrder({
        id_wallet: wallet.id,
        category_id: category.id,
        symbol: `T${i % 25}`,
        exchange: "GPW",
        currency: "PLN",
        type: "BUY",
        quantity: 1,
        reference_price: 50,
        tolerance_percent: 5,
        scheduled_at: scheduledAt,
        created_at: scheduledAt - DAY,
      });
    }

    const start = now();
    const results = await orders.processPendingOrders(
      USER,
      scheduledAt + 10 * 60 * 60 * 1000,
    );
    const ms = now() - start;

    expect(results.filter((r) => r.status === "EXECUTED")).toHaveLength(200);
    report.push({
      title: "Silnik zleceń (ceny z atrapy, bez sieci)",
      headers: [
        "Zlecenia",
        "czas (ms)",
        "ms / zlecenie",
        `ocena (≤ ${LIMITS.orders200})`,
      ],
      rows: [[200, round(ms), round(ms / 200), ok(ms, LIMITS.orders200)]],
    });
  });
});

afterAll(() => {
  // Projekt nie ma @types/node — opisujemy tylko używane funkcje.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require("node:fs") as {
    mkdirSync: (path: string, options: { recursive: boolean }) => void;
    writeFileSync: (path: string, data: string) => void;
  };
  const testPath = expect.getState().testPath ?? "";
  const dir = `${testPath.replace(/[\\/][^\\/]+$/, "")}/results`;
  fs.mkdirSync(dir, { recursive: true });
  const md = [
    `# Wydajność bazy danych — ${new Date().toISOString()}`,
    ``,
    `SQLite w pamięci (node:sqlite), prawdziwe zapytania z database.ts i orders.ts.`,
    ``,
    ...report.flatMap(({ title, headers, rows }) => [
      `## ${title}`,
      ``,
      `| ${headers.join(" | ")} |`,
      `|${headers.map(() => "---").join("|")}|`,
      ...rows.map((row) => `| ${row.join(" | ")} |`),
      ``,
    ]),
  ].join("\n");
  fs.writeFileSync(`${dir}/database.md`, md);
  console.info(`\n${md}`);
});
