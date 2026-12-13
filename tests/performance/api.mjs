#!/usr/bin/env node
/**
 * Testy wydajności backendu (REST API).
 *
 * Skrypt uruchamia `backend/server.js` w swoim procesie na losowym porcie —
 * z prawdziwym Yahoo Finance (wymaga internetu). Dzięki temu może czyścić
 * cache serwera (`clearCaches`) i mierzyć osobno:
 *   1. czas odpowiedzi bez cache (zapytanie do Yahoo) i z cache,
 *   2. 6 pojedynczych notowań vs 1 zapytanie zbiorcze (start aplikacji),
 *   3. obciążenie: wiele równoległych klientów na endpoincie z cache.
 *
 * Użycie: node tests/performance/api.mjs
 * Wynik:  tests/performance/results/api.md + api.json
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { markdownTable, summarize, time, verdict } from "./lib/stats.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const resultsDir = join(here, "results");
mkdirSync(resultsDir, { recursive: true });

process.env.JWT_SECRET ??= "sekret-testow-wydajnosci";
// Logi serwera zaburzałyby pomiar (zapis do konsoli jest synchroniczny)
const originalLog = console.log;
console.log = () => {};
console.warn = () => {};
console.error = () => {};
const say = (...args) => originalLog(...args);

const { app, clearCaches } = require("../../backend/server.js");
const server = await new Promise((resolve) => {
  const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
});
const base = `http://127.0.0.1:${server.address().port}`;

const { token } = await (
  await fetch(`${base}/api/guest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceId: "perf" }),
  })
).json();
const auth = { Authorization: `Bearer ${token}` };

/** Wysyła żądanie i zwraca czas oraz status. */
async function hit(path, init = {}) {
  const { ms, result } = await time(() =>
    fetch(`${base}${path}`, {
      ...init,
      headers: { ...auth, ...(init.headers ?? {}) },
    }),
  );
  await result.arrayBuffer();
  return { ms, status: result.status };
}

/** Kryteria wydajności (ms) — patrz dokumentacja, rozdział „Testowanie wydajności”. */
const LIMITS = {
  coldP95: 2000, // pierwsze pobranie z Yahoo
  warmP95: 20, // odpowiedź z cache serwera
  loadP95: 100, // p95 pod obciążeniem 50 równoległych klientów
  loadMinRps: 500, // minimalna przepustowość z cache
};

const ENDPOINTS = [
  ["Świece PKO (1d, 30 dni)", "/api/candles?symbol=PKO&exchange=GPW"],
  [
    "Świece AAPL (1h, 7 dni)",
    "/api/candles?symbol=AAPL&exchange=NASDAQ&interval=1h&days=7",
  ],
  [
    "Notowanie AAPL",
    "/api/instruments/quote-details?symbol=AAPL&exchange=NASDAQ",
  ],
  [
    "Dane finansowe AAPL",
    "/api/instruments/financials?symbol=AAPL&exchange=NASDAQ",
  ],
  ["Trendy (gainers)", "/api/trends?category=gainers"],
  ["Newsy (world)", "/api/news?topic=world"],
];
const COLD_RUNS = 5;
const WARM_RUNS = 200;

say("1/3 Czas odpowiedzi bez cache i z cache…");
const latency = [];
for (const [name, path] of ENDPOINTS) {
  const cold = [];
  const statuses = new Set();
  for (let i = 0; i < COLD_RUNS; i++) {
    clearCaches();
    const r = await hit(path);
    cold.push(r.ms);
    statuses.add(r.status);
  }
  const warm = [];
  for (let i = 0; i < WARM_RUNS; i++) {
    const r = await hit(path);
    warm.push(r.ms);
    statuses.add(r.status);
  }
  latency.push({
    name,
    path,
    statuses: [...statuses],
    cold: summarize(cold),
    warm: summarize(warm),
  });
  say(
    `   ${name}: bez cache p50 ${summarize(cold).p50} ms, z cache p50 ${summarize(warm).p50} ms`,
  );
}

say("2/3 Start aplikacji: 6 pojedynczych notowań vs 1 zbiorcze…");
const START_SYMBOLS = [
  ["PKO", "GPW"],
  ["AAPL", "NASDAQ"],
  ["MC.PA", "EURONEXT_PARIS"],
  ["NVDA", "NASDAQ"],
  ["BTC-USD", "CCC"],
  ["GC=F", "COMEX"],
];
const singles = [];
const batches = [];
for (let i = 0; i < COLD_RUNS; i++) {
  clearCaches();
  const { ms } = await time(() =>
    Promise.all(
      START_SYMBOLS.map(([symbol, exchange]) =>
        hit(
          `/api/instruments/quote-details?symbol=${encodeURIComponent(symbol)}&exchange=${exchange}`,
        ),
      ),
    ),
  );
  singles.push(ms);

  clearCaches();
  const batch = await hit("/api/instruments/quotes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      instruments: START_SYMBOLS.map(([symbol, exchange]) => ({
        symbol,
        exchange,
      })),
    }),
  });
  batches.push(batch.ms);
}
const startQuotes = { singles: summarize(singles), batch: summarize(batches) };

say("3/3 Obciążenie: 50 równoległych klientów, 5000 żądań z cache…");
const LOAD_PATH = "/api/candles?symbol=PKO&exchange=GPW";
const CONCURRENCY = 50;
const TOTAL = 5000;
await hit(LOAD_PATH); // rozgrzanie cache
const loadSamples = [];
let errors = 0;
let next = 0;
const loadStart = performance.now();
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (next < TOTAL) {
      next++;
      const r = await hit(LOAD_PATH);
      loadSamples.push(r.ms);
      if (r.status !== 200) errors++;
    }
  }),
);
const loadSeconds = (performance.now() - loadStart) / 1000;
const load = {
  concurrency: CONCURRENCY,
  total: TOTAL,
  errors,
  rps: Math.round(TOTAL / loadSeconds),
  latency: summarize(loadSamples),
};

await new Promise((resolve) => server.close(resolve));

const report = {
  date: new Date().toISOString(),
  node: process.version,
  limits: LIMITS,
  latency,
  startQuotes,
  load,
};
writeFileSync(join(resultsDir, "api.json"), JSON.stringify(report, null, 2));

const md = [
  `# Wydajność API — ${report.date}`,
  ``,
  `Node ${report.node}. Backend w procesie testu, prawdziwe Yahoo Finance. Bez cache: ${COLD_RUNS} prób (cache czyszczony przed każdą), z cache: ${WARM_RUNS} prób.`,
  ``,
  `## Czas odpowiedzi (ms)`,
  ``,
  markdownTable(
    [
      "Endpoint",
      "bez cache p50",
      "bez cache p95",
      `ocena (≤ ${LIMITS.coldP95})`,
      "z cache p50",
      "z cache p95",
      `ocena (≤ ${LIMITS.warmP95})`,
      "przyspieszenie (p50)",
    ],
    latency.map((r) => [
      r.name,
      r.cold.p50,
      r.cold.p95,
      verdict(r.cold.p95, LIMITS.coldP95),
      r.warm.p50,
      r.warm.p95,
      verdict(r.warm.p95, LIMITS.warmP95),
      `×${Math.round(r.cold.p50 / r.warm.p50)}`,
    ]),
  ),
  ``,
  `## Start aplikacji: notowania 6 instrumentów (bez cache, ms)`,
  ``,
  markdownTable(
    ["Wariant", "żądania HTTP", "p50", "p95", "max"],
    [
      [
        "6 × GET /quote-details (równolegle)",
        6,
        startQuotes.singles.p50,
        startQuotes.singles.p95,
        startQuotes.singles.max,
      ],
      [
        "1 × POST /quotes (zbiorczo)",
        1,
        startQuotes.batch.p50,
        startQuotes.batch.p95,
        startQuotes.batch.max,
      ],
    ],
  ),
  ``,
  `## Obciążenie (${LOAD_PATH}, z cache)`,
  ``,
  markdownTable(
    [
      "Klienci",
      "Żądania",
      "Błędy",
      "Przepustowość",
      "p50",
      "p95",
      "p99",
      "max",
      `ocena p95 (≤ ${LIMITS.loadP95})`,
      `ocena req/s (≥ ${LIMITS.loadMinRps})`,
    ],
    [
      [
        load.concurrency,
        load.total,
        load.errors,
        `${load.rps} req/s`,
        load.latency.p50,
        load.latency.p95,
        load.latency.p99,
        load.latency.max,
        verdict(load.latency.p95, LIMITS.loadP95),
        load.rps >= LIMITS.loadMinRps ? "✅" : "❌",
      ],
    ],
  ),
  ``,
].join("\n");
writeFileSync(join(resultsDir, "api.md"), md);
say(`\n${md}`);
process.exit(0);
