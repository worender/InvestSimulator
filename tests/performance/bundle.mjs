#!/usr/bin/env node
/**
 * Rozmiar produkcyjnej paczki aplikacji webowej.
 *
 * Buduje aplikację (`expo export --platform web`) do
 * `tests/performance/results/web-dist` i mierzy rozmiar plików JS, CSS
 * i zasobów — surowy oraz po kompresji gzip i Brotli (tak serwuje je
 * typowy serwer WWW). Zbudowana paczka jest potem używana przez `web.mjs --prod`.
 *
 * Użycie: node tests/performance/bundle.mjs [--skip-build]
 * Wynik:  tests/performance/results/bundle.md + bundle.json
 */
import { execSync } from "node:child_process";
import {
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { markdownTable, verdict } from "./lib/stats.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const resultsDir = join(here, "results");
const dist = join(resultsDir, "web-dist");
mkdirSync(resultsDir, { recursive: true });

/** Kryteria: rozmiar głównego JS po gzip i łączny rozmiar JS po gzip (KB). */
const LIMITS = { mainJsGzipKb: 1500, totalJsGzipKb: 2500 };

if (!process.argv.includes("--skip-build")) {
  console.log("Budowanie paczki produkcyjnej (expo export)…");
  const started = Date.now();
  execSync(`npx expo export --platform web --output-dir "${dist}" --clear`, {
    cwd: root,
    stdio: "inherit",
  });
  console.log(`Zbudowano w ${((Date.now() - started) / 1000).toFixed(0)} s`);
}

/** Wszystkie pliki w katalogu (rekurencyjnie). */
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;
const files = walk(dist).map((path) => {
  const data = readFileSync(path);
  const ext = extname(path).toLowerCase();
  const compressible = [
    ".js",
    ".css",
    ".html",
    ".json",
    ".svg",
    ".map",
  ].includes(ext);
  return {
    file: relative(dist, path).replace(/\\/g, "/"),
    ext,
    raw: data.length,
    gzip: compressible ? gzipSync(data, { level: 9 }).length : data.length,
    brotli: compressible ? brotliCompressSync(data).length : data.length,
  };
});

const group = (predicate) => {
  const list = files.filter(predicate);
  return {
    count: list.length,
    raw: list.reduce((s, f) => s + f.raw, 0),
    gzip: list.reduce((s, f) => s + f.gzip, 0),
    brotli: list.reduce((s, f) => s + f.brotli, 0),
  };
};

const js = files.filter((f) => f.ext === ".js").sort((a, b) => b.raw - a.raw);
const groups = {
  js: group((f) => f.ext === ".js"),
  css: group((f) => f.ext === ".css"),
  fonts: group((f) => [".ttf", ".otf", ".woff", ".woff2"].includes(f.ext)),
  images: group((f) =>
    [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ico"].includes(f.ext),
  ),
  all: group(() => true),
};
const main = js[0];

const report = { date: new Date().toISOString(), limits: LIMITS, groups, js };
writeFileSync(join(resultsDir, "bundle.json"), JSON.stringify(report, null, 2));

const md = [
  `# Rozmiar paczki webowej — ${report.date}`,
  ``,
  markdownTable(
    ["Rodzaj", "Plików", "Surowo (KB)", "gzip (KB)", "Brotli (KB)"],
    Object.entries({
      JavaScript: groups.js,
      CSS: groups.css,
      Czcionki: groups.fonts,
      Obrazy: groups.images,
      Razem: groups.all,
    }).map(([name, g]) => [name, g.count, kb(g.raw), kb(g.gzip), kb(g.brotli)]),
  ),
  ``,
  `## Pliki JavaScript`,
  ``,
  markdownTable(
    ["Plik", "Surowo (KB)", "gzip (KB)", "Brotli (KB)"],
    js.map((f) => [f.file, kb(f.raw), kb(f.gzip), kb(f.brotli)]),
  ),
  ``,
  `## Ocena`,
  ``,
  markdownTable(
    ["Kryterium", "Wartość", "Limit", "Ocena"],
    [
      [
        "Główny plik JS (gzip)",
        `${kb(main.gzip)} KB`,
        `${LIMITS.mainJsGzipKb} KB`,
        verdict(kb(main.gzip), LIMITS.mainJsGzipKb),
      ],
      [
        "Cały JS (gzip)",
        `${kb(groups.js.gzip)} KB`,
        `${LIMITS.totalJsGzipKb} KB`,
        verdict(kb(groups.js.gzip), LIMITS.totalJsGzipKb),
      ],
    ],
  ),
  ``,
].join("\n");
writeFileSync(join(resultsDir, "bundle.md"), md);
console.log(`\n${md}`);
