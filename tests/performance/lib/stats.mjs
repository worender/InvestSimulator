/**
 * Statystyki pomiarów wydajności: percentyle, średnia, formatowanie tabel.
 */

/**
 * Percentyl metodą najbliższej rangi.
 *
 * @param {number[]} sorted Posortowane rosnąco wartości.
 * @param {number} p Percentyl 0–100.
 */
export function percentile(sorted, p) {
  if (sorted.length === 0) return NaN;
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))];
}

/**
 * Podsumowanie serii czasów (ms).
 *
 * @param {number[]} samples Czasy pojedynczych pomiarów.
 * @returns {{ n: number, min: number, p50: number, p95: number, p99: number, max: number, mean: number }}
 */
export function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const mean = sorted.reduce((sum, v) => sum + v, 0) / (sorted.length || 1);
  const round = (v) => Math.round(v * 100) / 100;
  return {
    n: sorted.length,
    min: round(sorted[0]),
    p50: round(percentile(sorted, 50)),
    p95: round(percentile(sorted, 95)),
    p99: round(percentile(sorted, 99)),
    max: round(sorted.at(-1)),
    mean: round(mean),
  };
}

/** Mierzy czas wykonania funkcji asynchronicznej (ms, z dokładnością do µs). */
export async function time(fn) {
  const start = performance.now();
  const result = await fn();
  return { ms: performance.now() - start, result };
}

/**
 * Tabela Markdown.
 *
 * @param {string[]} headers
 * @param {(string | number)[][]} rows
 */
export function markdownTable(headers, rows) {
  return [
    `| ${headers.join(" | ")} |`,
    `|${headers.map(() => "---").join("|")}|`,
    ...rows.map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");
}

/** Ocena względem kryterium: `✅` gdy wartość ≤ limit, inaczej `❌`. */
export const verdict = (value, limit) => (value <= limit ? "✅" : "❌");
