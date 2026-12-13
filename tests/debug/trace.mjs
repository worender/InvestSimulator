#!/usr/bin/env node
/**
 * Nagrywa ślad wykonania aplikacji webowej do debugowania.
 *
 * Otwiera aplikację w przeglądarce headless (Edge/Chrome przez protokół
 * DevTools — CDP) i zapisuje w `tests/debug/results/`:
 *
 * - `trace.json` — ślad wydajności (oś czasu, wywołania JS, profil CPU,
 *   renderowanie). Otwórz w DevTools: Performance → „Load profile…”,
 *   albo na https://ui.perfetto.dev;
 * - `console.log` — wszystkie komunikaty konsoli i wyjątki z miejscem
 *   wywołania (plik:wiersz) i czasem od startu;
 * - `network.md` — żądania do backendu: status, czas całkowity, czas po
 *   stronie serwera (nagłówek `Server-Timing`) i identyfikator żądania
 *   (`X-Request-Id`). Identyfikator pozwala znaleźć te same żądania w logu
 *   backendu uruchomionego z `LOG_LEVEL=debug`.
 *
 * Wymaga działającego frontendu i backendu (jak testy funkcjonalne).
 *
 * Użycie:
 *   npm run debug:trace                 # strona główna
 *   npm run debug:trace -- /market      # inna ścieżka
 *
 * Zmienne środowiskowe: APP_URL (domyślnie http://localhost:8082),
 * READY_TEXT (tekst oznaczający gotowy ekran, domyślnie „Ustawienia”),
 * SETTLE_MS (ile czekać po gotowości na dociągnięcie danych, domyślnie 4000).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser, sleep } from "../functional/lib/browser.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const resultsDir = join(here, "results");
const baseUrl = process.env.APP_URL ?? "http://localhost:8082";
const path = process.argv[2] ?? "/";
const readyText = process.env.READY_TEXT ?? "Ustawienia";
const settleMs = Number(process.env.SETTLE_MS ?? 4000);

/** Kategorie śladu odpowiadające nagraniu z panelu Performance w DevTools. */
const TRACE_CATEGORIES = [
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "disabled-by-default-devtools.timeline.frame",
  "disabled-by-default-devtools.timeline.stack",
  "disabled-by-default-v8.cpu_profiler",
  "v8.execute",
  "blink.user_timing",
  "loading",
  "latencyInfo",
];

const browser = await launchBrowser();
const traceEvents = [];
const consoleLines = [];
/** Żądania sieciowe po `requestId` z CDP. */
const requests = new Map();
let traceDone;
const traceComplete = new Promise((resolve) => (traceDone = resolve));
/** Czas monotoniczny CDP (sekundy) pierwszego żądania — początek osi sieci. */
let startedAt;
/** Czas zegarowy (ms od epoki) otwarcia strony — początek osi konsoli. */
let wallStart = Date.now();

/** Czas żądania względem pierwszego żądania w ms (znaczniki sieci CDP są w sekundach). */
const since = (seconds) =>
  startedAt === undefined ? 0 : Math.round((seconds - startedAt) * 1000);

/** Czas komunikatu konsoli względem otwarcia strony (znaczniki konsoli CDP są w ms od epoki). */
const sinceWall = (epochMs) => Math.round(epochMs - wallStart);

/**
 * Miejsce wywołania: pierwsza ramka stosu spoza nakładek na `console`
 * (Expo/LogBox opakowuje `console.*`), jako `funkcja (plik:wiersz:kolumna)`.
 * W trybie deweloperskim cały kod jest w jednym pliku paczki — nazwa
 * funkcji wskazuje kod aplikacji, a wiersz paczki DevTools mapuje na źródło.
 */
const location = (stackTrace) => {
  const frame = stackTrace?.callFrames?.find(
    (f) => f.url && !f.functionName.startsWith("console."),
  );
  if (!frame) return "";
  const file = frame.url.replace(/^https?:\/\/[^/]+\//, "").split("?")[0];
  const name = frame.functionName || "(anonimowa)";
  return ` — ${name} (${file}:${frame.lineNumber + 1}:${frame.columnNumber + 1})`;
};

/** Wartości argumentów `console.*` jako tekst. */
const describeArgs = (args) =>
  args
    .map((a) =>
      a.value !== undefined
        ? typeof a.value === "string"
          ? a.value
          : JSON.stringify(a.value)
        : (a.description ?? a.type),
    )
    .join(" ");

/** Nagłówek odpowiedzi bez względu na wielkość liter. */
const header = (headers, name) => {
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
  return key ? headers[key] : undefined;
};

// Obok obsługi z testów funkcjonalnych zbieramy pełne dane do śladu.
const baseHandler = browser.onEvent.bind(browser);
browser.onEvent = (msg) => {
  baseHandler(msg);
  const { method, params } = msg;
  switch (method) {
    case "Tracing.dataCollected":
      traceEvents.push(...params.value);
      break;
    case "Tracing.tracingComplete":
      traceDone();
      break;
    case "Runtime.consoleAPICalled":
      consoleLines.push(
        `+${sinceWall(params.timestamp)} ms ${params.type.toUpperCase()} ${describeArgs(params.args)}${location(params.stackTrace)}`,
      );
      break;
    case "Runtime.exceptionThrown": {
      const details = params.exceptionDetails;
      consoleLines.push(
        `+${sinceWall(params.timestamp)} ms EXCEPTION ${details.exception?.description ?? details.text}${location(details.stackTrace)}`,
      );
      break;
    }
    case "Log.entryAdded":
      consoleLines.push(
        `+${sinceWall(params.entry.timestamp)} ms BROWSER-${params.entry.level.toUpperCase()} ${params.entry.text}${params.entry.url ? ` (${params.entry.url})` : ""}`,
      );
      break;
    case "Network.requestWillBeSent":
      startedAt ??= params.timestamp;
      requests.set(params.requestId, {
        url: params.request.url,
        method: params.request.method,
        start: params.timestamp,
      });
      break;
    case "Network.responseReceived": {
      const request = requests.get(params.requestId);
      if (!request) break;
      const headers = params.response.headers;
      request.status = params.response.status;
      request.requestId = header(headers, "x-request-id");
      const timing = /dur=([\d.]+)/.exec(
        header(headers, "server-timing") ?? "",
      );
      request.serverMs = timing ? Number(timing[1]) : undefined;
      break;
    }
    case "Network.loadingFinished":
    case "Network.loadingFailed": {
      const request = requests.get(params.requestId);
      if (!request) break;
      request.end = params.timestamp;
      request.bytes = params.encodedDataLength;
      if (method === "Network.loadingFailed") request.error = params.errorText;
      break;
    }
  }
};

await browser.send("Log.enable");
await browser.send("Tracing.start", {
  transferMode: "ReportEvents",
  traceConfig: { includedCategories: TRACE_CATEGORIES },
});

const url = `${baseUrl}${path}`;
console.log(`Nagrywam ślad: ${url}`);
let readyMs;
try {
  const t0 = Date.now();
  wallStart = t0;
  await browser.goto(url, readyText, 90000);
  readyMs = Date.now() - t0;
  await sleep(settleMs);
} finally {
  await browser.send("Tracing.end");
  await Promise.race([traceComplete, sleep(30000)]);
  await browser.close();
}

const api = [...requests.values()].filter(
  (r) => r.method !== "OPTIONS" && new URL(r.url).pathname.startsWith("/api/"),
);
const rows = api.map((r) => {
  const total = r.end ? Math.round((r.end - r.start) * 1000) : undefined;
  return {
    start: since(r.start),
    method: r.method,
    path: new URL(r.url).pathname + new URL(r.url).search,
    status: r.error ?? r.status ?? "—",
    total,
    server: r.serverMs,
    // Reszta czasu to sieć, kolejka przeglądarki i parsowanie odpowiedzi.
    other:
      total !== undefined && r.serverMs !== undefined
        ? Math.max(0, Math.round(total - r.serverMs))
        : undefined,
    id: r.requestId ?? "—",
  };
});

const fmt = (v) => (v === undefined ? "—" : String(v));
const consoleErrors = consoleLines.filter((l) =>
  /\b(ERROR|EXCEPTION|BROWSER-ERROR)\b/.test(l),
).length;
const consoleWarnings = consoleLines.filter((l) =>
  /\b(WARN|WARNING|BROWSER-WARNING)\b/.test(l),
).length;

const report = [
  `# Ślad wykonania — ${path}`,
  "",
  `- Adres: ${url}`,
  `- Ekran gotowy po: ${fmt(readyMs)} ms (tekst „${readyText}”)`,
  `- Żądania ogółem: ${requests.size}, do API: ${api.length}`,
  `- Konsola: ${consoleLines.length} komunikatów, błędy: ${consoleErrors}, ostrzeżenia: ${consoleWarnings}`,
  `- Zdarzenia śladu: ${traceEvents.length} (\`trace.json\`)`,
  "",
  "Czas „serwer” pochodzi z nagłówka `Server-Timing`; „reszta” to sieć, kolejka",
  "przeglądarki i odbiór odpowiedzi. Identyfikator wyszukasz w logu backendu",
  "(`LOG_LEVEL=debug npm start`) — linie mają postać `[identyfikator] METODA ścieżka → status`.",
  "",
  "| start [ms] | metoda | ścieżka | status | razem [ms] | serwer [ms] | reszta [ms] | X-Request-Id |",
  "|---:|---|---|---|---:|---:|---:|---|",
  ...rows.map(
    (r) =>
      `| ${r.start} | ${r.method} | \`${r.path}\` | ${r.status} | ${fmt(r.total)} | ${fmt(r.server)} | ${fmt(r.other)} | \`${r.id}\` |`,
  ),
  "",
].join("\n");

mkdirSync(resultsDir, { recursive: true });
writeFileSync(
  join(resultsDir, "trace.json"),
  JSON.stringify({ traceEvents, metadata: { url, readyMs } }),
);
writeFileSync(join(resultsDir, "console.log"), `${consoleLines.join("\n")}\n`);
writeFileSync(join(resultsDir, "network.md"), report);

console.log(report);
console.log(`Zapisano: ${resultsDir}`);
