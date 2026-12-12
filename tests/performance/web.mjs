#!/usr/bin/env node
/**
 * Wydajność aplikacji webowej w przeglądarce (headless Edge/Chrome).
 *
 * Dla każdego przebiegu (nowy, pusty profil = „zimny” start) mierzy:
 * - TTFB, DOMContentLoaded, `load` (Navigation Timing),
 * - First Contentful Paint (Paint Timing),
 * - czas do pokazania danych pulpitu (tekst „Główny portfel”),
 * - Total Blocking Time — suma nadwyżek ponad 50 ms długich zadań (Long Tasks),
 * - pamięć sterty JS (CDP `Performance.getMetrics`),
 * - liczbę zapytań do API przy starcie i ich duplikaty,
 * - czas przełączenia zakładki „Rynek”.
 *
 * Użycie:
 *   node tests/performance/web.mjs           # serwer deweloperski (APP_URL, domyślnie :8082)
 *   node tests/performance/web.mjs --prod    # paczka z bundle.mjs serwowana lokalnie (gzip)
 *
 * Wynik: tests/performance/results/web-<dev|prod>.md + .json
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { launchBrowser, sleep } from "../functional/lib/browser.mjs";
import { markdownTable, summarize, verdict } from "./lib/stats.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const resultsDir = join(here, "results");
mkdirSync(resultsDir, { recursive: true });
const prod = process.argv.includes("--prod");
const RUNS = Number(process.env.RUNS ?? 5);

/** Kryteria (ms) — dla paczki produkcyjnej; tryb deweloperski jest tylko poglądowy. */
const LIMITS = { fcp: 1800, dashboard: 3000, tbt: 300, tabSwitch: 500 };

/** Prosty serwer plików paczki: SPA (fallback na index.html) + gzip. */
function serveDist(dist) {
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript",
    ".json": "application/json",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".ttf": "font/ttf",
    ".svg": "image/svg+xml",
  };
  const cache = new Map();
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file = normalize(join(dist, pathname));
    if (!file.startsWith(dist) || !existsSync(file) || pathname.endsWith("/")) {
      file = join(dist, "index.html");
    }
    const type = types[extname(file)] ?? "application/octet-stream";
    const gzipOk =
      /\bgzip\b/.test(req.headers["accept-encoding"] ?? "") &&
      /javascript|html|json|svg/.test(type);
    if (!cache.has(file)) {
      const data = readFileSync(file);
      cache.set(file, { data, gz: gzipSync(data) });
    }
    const entry = cache.get(file);
    res.writeHead(200, {
      "Content-Type": type,
      ...(gzipOk ? { "Content-Encoding": "gzip" } : {}),
      "Cache-Control": "no-store",
    });
    res.end(gzipOk ? entry.gz : entry.data);
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve(server)),
  );
}

let staticServer;
let baseUrl = process.env.APP_URL ?? "http://localhost:8082";
if (prod) {
  const dist = join(resultsDir, "web-dist");
  if (!existsSync(join(dist, "index.html"))) {
    console.error(
      "Brak paczki — uruchom najpierw: node tests/performance/bundle.mjs",
    );
    process.exit(2);
  }
  staticServer = await serveDist(dist);
  baseUrl = `http://127.0.0.1:${staticServer.address().port}`;
}

/** Rejestruje obserwatora długich zadań przed załadowaniem skryptów strony. */
const LONG_TASK_OBSERVER = `
  window.__longTasks = [];
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__longTasks.push(entry.duration);
    }).observe({ type: 'longtask', buffered: true });
  } catch {}
  // Niezależna kontrola: przerwy między klatkami (> 50 ms = wątek zablokowany)
  window.__frameGaps = [];
  let last = performance.now();
  const frame = (now) => {
    if (now - last > 50) window.__frameGaps.push(now - last);
    last = now;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
`;

const runs = [];
for (let i = 1; i <= RUNS; i++) {
  const b = await launchBrowser();
  try {
    await b.send("Performance.enable");
    await b.send("Page.enable");
    await b.send("Page.addScriptToEvaluateOnNewDocument", {
      source: LONG_TASK_OBSERVER,
    });

    const started = Date.now();
    await b.goto(`${baseUrl}/`, "Główny portfel", 90000);
    const dashboardMs = Date.now() - started;
    // Dane w tle (trendy, świece) — czekamy, aż ruch sieciowy ucichnie
    await sleep(5000);

    const timing = await b.evaluate(`(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const fcp = performance.getEntriesByName('first-contentful-paint')[0];
      const blocking = window.__longTasks.reduce((sum, d) => sum + Math.max(0, d - 50), 0);
      return {
        longTaskSupported: PerformanceObserver.supportedEntryTypes.includes('longtask'),
        ttfb: nav.responseStart,
        domContentLoaded: nav.domContentLoadedEventEnd,
        load: nav.loadEventEnd,
        fcp: fcp ? fcp.startTime : null,
        longTasks: window.__longTasks.length,
        tbt: blocking,
        frameGaps: window.__frameGaps.length,
        maxFrameGap: Math.round(Math.max(0, ...window.__frameGaps)),
        frameBlocking: Math.round(window.__frameGaps.reduce((sum, g) => sum + g - 50, 0)),
        transferKb: Math.round(performance.getEntriesByType('resource')
          .reduce((sum, r) => sum + (r.transferSize || 0), nav.transferSize || 0) / 1024),
      };
    })()`);
    const { metrics } = await b.send("Performance.getMetrics");
    const metric = (name) => metrics.find((m) => m.name === name)?.value ?? 0;

    const requests = b.apiRequests.map((r) =>
      r.url.replace(/^https?:\/\/[^/]+/, ""),
    );
    const duplicates = requests.filter(
      (url, index) => requests.indexOf(url) !== index,
    );

    // Czas zmiany zakładki mierzony w stronie: od wciśnięcia myszy do
    // pojawienia się treści „Rynek” (MutationObserver), bez opóźnień narzędzia.
    await b.evaluate(`(() => {
      window.__tab = {};
      document.addEventListener('pointerdown', () => { window.__tab.down = performance.now(); }, { once: true, capture: true });
      new MutationObserver((_, observer) => {
        if (window.__tab.down && document.body.innerText.includes('Obserwowane')) {
          window.__tab.shown = performance.now();
          observer.disconnect();
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true });
    })()`);
    await b.click("Rynek");
    await b.waitForText("Obserwowane");
    const tab = await b.evaluate("window.__tab");
    const tabSwitchMs = Math.round((tab.shown - tab.down) * 10) / 10;

    runs.push({
      run: i,
      dashboardMs,
      ...timing,
      heapMb: Math.round((metric("JSHeapUsedSize") / 1024 / 1024) * 10) / 10,
      domNodes: metric("Nodes"),
      apiRequests: requests.length,
      duplicateRequests: duplicates.length,
      tabSwitchMs,
    });
    console.log(
      `przebieg ${i}/${RUNS}: pulpit ${dashboardMs} ms, FCP ${Math.round(timing.fcp)} ms, API ${requests.length}`,
    );
  } finally {
    await b.close();
  }
}
staticServer?.close();

const field = (name) => summarize(runs.map((r) => r[name]));
const stats = {
  ttfb: field("ttfb"),
  fcp: field("fcp"),
  domContentLoaded: field("domContentLoaded"),
  load: field("load"),
  dashboard: field("dashboardMs"),
  tbt: field("tbt"),
  frameBlocking: field("frameBlocking"),
  maxFrameGap: field("maxFrameGap"),
  heapMb: field("heapMb"),
  apiRequests: field("apiRequests"),
  tabSwitch: field("tabSwitchMs"),
};
const mode = prod ? "prod" : "dev";
writeFileSync(
  join(resultsDir, `web-${mode}.json`),
  JSON.stringify(
    {
      date: new Date().toISOString(),
      mode,
      baseUrl,
      limits: LIMITS,
      stats,
      runs,
    },
    null,
    2,
  ),
);

const row = (name, s, unit, limit) => [
  name,
  `${s.p50} ${unit}`,
  `${s.max} ${unit}`,
  limit === undefined ? "—" : `${limit} ${unit}`,
  limit === undefined ? "—" : verdict(s.p50, limit),
];
const md = [
  `# Wydajność aplikacji webowej (${prod ? "paczka produkcyjna" : "serwer deweloperski Metro"}) — ${new Date().toISOString()}`,
  ``,
  `${RUNS} zimnych startów (nowy profil przeglądarki), okno 1440×900, ${baseUrl}.`,
  ``,
  markdownTable(
    ["Miara", "mediana", "max", "kryterium", "ocena"],
    [
      row("TTFB (pierwszy bajt HTML)", stats.ttfb, "ms"),
      row(
        "First Contentful Paint",
        stats.fcp,
        "ms",
        prod ? LIMITS.fcp : undefined,
      ),
      row("DOMContentLoaded", stats.domContentLoaded, "ms"),
      row("Zdarzenie load", stats.load, "ms"),
      row(
        "Pulpit z danymi („Główny portfel”)",
        stats.dashboard,
        "ms",
        prod ? LIMITS.dashboard : undefined,
      ),
      row(
        "Total Blocking Time (Long Tasks API)",
        stats.tbt,
        "ms",
        prod ? LIMITS.tbt : undefined,
      ),
      row(
        "Blokowanie wg przerw między klatkami",
        stats.frameBlocking,
        "ms",
        prod ? LIMITS.tbt : undefined,
      ),
      row("Najdłuższa przerwa między klatkami", stats.maxFrameGap, "ms"),
      row("Sterta JS po starcie", stats.heapMb, "MB"),
      row("Zapytania API przy starcie", stats.apiRequests, ""),
      row("Przełączenie na „Rynek”", stats.tabSwitch, "ms", LIMITS.tabSwitch),
    ],
  ),
  ``,
  `Duplikaty zapytań API: ${runs.reduce((s, r) => s + r.duplicateRequests, 0)}. Węzły DOM: ${runs.at(-1).domNodes}. Przesłane dane: ~${runs.at(-1).transferKb} KB.`,
  ``,
].join("\n");
writeFileSync(join(resultsDir, `web-${mode}.md`), md);
console.log(`\n${md}`);
process.exit(0);
