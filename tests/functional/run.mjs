#!/usr/bin/env node
/**
 * Uruchamia testy funkcjonalne aplikacji webowej w przeglądarce headless.
 *
 * Wymaga działającego frontendu (`npx expo start --web`) i backendu
 * (`cd backend && npm start`).
 *
 * Użycie:
 *   node tests/functional/run.mjs              # wszystkie scenariusze
 *   node tests/functional/run.mjs FT-03 FT-04  # wybrane
 *
 * Zmienne środowiskowe:
 *   APP_URL      adres aplikacji (domyślnie http://localhost:8082)
 *   API_URL      adres backendu (domyślnie http://localhost:3000)
 *   BROWSER_PATH ścieżka do Edge/Chrome
 *
 * Wynik: tabela w konsoli, raport `results/report.md` + `results/report.json`
 * i zrzuty ekranu (`results/<id>.png`). Kod wyjścia 1, gdy coś nie przeszło.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./lib/browser.mjs";
import { scenarios } from "./scenarios.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const resultsDir = join(here, "results");
const baseUrl = process.env.APP_URL ?? "http://localhost:8082";
const apiUrl = process.env.API_URL ?? "http://localhost:3000";
const only = process.argv.slice(2);

/** Sprawdza, czy usługa odpowiada. */
async function reachable(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    return response.status < 500;
  } catch {
    return false;
  }
}

if (!(await reachable(baseUrl))) {
  console.error(
    `Frontend nie odpowiada pod ${baseUrl} — uruchom: npx expo start --web --port 8082`,
  );
  process.exit(2);
}
const backendUp = await reachable(`${apiUrl}/api/config`);
if (!backendUp) {
  console.warn(
    `Backend nie odpowiada pod ${apiUrl} — scenariusze wymagające danych na żywo zostaną pominięte.`,
  );
}

mkdirSync(resultsDir, { recursive: true });

/** Rozwija scenariusze z zestawem danych na osobne przypadki. */
const cases = scenarios
  .filter((s) => only.length === 0 || only.includes(s.id))
  .flatMap((s) =>
    s.data
      ? s.data.map((item) => ({ scenario: s, item, id: `${s.id}/${item.id}` }))
      : [{ scenario: s, item: undefined, id: s.id }],
  );

const results = [];

for (const { scenario, item, id } of cases) {
  const title = item?.why ? `${scenario.title} — ${item.why}` : scenario.title;
  const result = { id, title, status: "passed", ms: 0, steps: [], metrics: {} };
  const started = Date.now();

  if (scenario.needsInternet && !backendUp) {
    results.push({ ...result, status: "skipped", reason: "brak backendu" });
    console.log(`○ ${id} ${title} (pominięty: brak backendu)`);
    continue;
  }

  const browser = await launchBrowser(scenario.viewport);
  const ctx = {
    baseUrl,
    step: (text) => result.steps.push(text),
    metric: (name, value) => (result.metrics[name] = value),
    skip: (reason) => {
      result.status = "skipped";
      result.reason = reason;
    },
  };

  try {
    await scenario.run(browser, ctx, item);
  } catch (error) {
    result.status = "failed";
    result.error = error.message;
  }

  result.ms = Date.now() - started;
  result.pageErrors = browser.pageErrors;
  result.retries = browser.retries;
  result.apiRequests = browser.apiRequests.length;
  const shot = `${id.replace(/\//g, "_")}.png`;
  try {
    await browser.screenshot(join(resultsDir, shot));
    result.screenshot = shot;
  } catch {
    // brak zrzutu nie przerywa testów
  }
  await browser.close();

  results.push(result);
  const icon = { passed: "✓", failed: "✗", skipped: "○" }[result.status];
  console.log(
    `${icon} ${id} ${title} (${(result.ms / 1000).toFixed(1)} s)` +
      (result.error ? `\n    → ${result.error}` : "") +
      (result.reason ? ` [${result.reason}]` : "") +
      (result.retries.length
        ? ` (ponowione kliknięcia: ${result.retries.join(", ")})`
        : ""),
  );
}

const count = (status) => results.filter((r) => r.status === status).length;
const summary = {
  date: new Date().toISOString(),
  baseUrl,
  passed: count("passed"),
  failed: count("failed"),
  skipped: count("skipped"),
  results,
};
writeFileSync(
  join(resultsDir, "report.json"),
  JSON.stringify(summary, null, 2),
);

const status = {
  passed: "✅ zaliczony",
  failed: "❌ niezaliczony",
  skipped: "⏭ pominięty",
};
const md = [
  `# Raport testów funkcjonalnych`,
  ``,
  `Data: ${summary.date} · aplikacja: ${baseUrl}`,
  ``,
  `Zaliczone: **${summary.passed}**, niezaliczone: **${summary.failed}**, pominięte: **${summary.skipped}**`,
  ``,
  `| ID | Scenariusz | Wynik | Czas | Uwagi |`,
  `|---|---|---|---|---|`,
  ...results.map(
    (r) =>
      `| ${r.id} | ${r.title} | ${status[r.status]} | ${(r.ms / 1000).toFixed(1)} s | ${[
        r.error ?? r.reason,
        r.retries?.length
          ? `ponowione kliknięcia: ${r.retries.join(", ")}`
          : "",
      ]
        .filter(Boolean)
        .join("; ")
        .replace(/\|/g, "\\|")} |`,
  ),
  ``,
].join("\n");
writeFileSync(join(resultsDir, "report.md"), md);

console.log(
  `\nZaliczone: ${summary.passed}, niezaliczone: ${summary.failed}, pominięte: ${summary.skipped}` +
    `\nRaport: ${join(resultsDir, "report.md")}`,
);
process.exit(summary.failed > 0 ? 1 : 0);
