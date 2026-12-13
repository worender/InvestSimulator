/**
 * Logowanie i śledzenie żądań backendu.
 *
 * Zamiast rozproszonych `console.log` serwer używa loggera z poziomami
 * ważności. Poziom ustawia zmienna środowiskowa `LOG_LEVEL`:
 *
 * | Poziom | Co widać |
 * |---|---|
 * | `silent` | nic (domyślnie w testach, `NODE_ENV=test`) |
 * | `error` | błędy usług zewnętrznych i odpowiedzi `5xx` |
 * | `warn` | jak wyżej + ostrzeżenia i odpowiedzi `4xx` |
 * | `info` | jak wyżej + start serwera (domyślnie) |
 * | `debug` | jak wyżej + każde żądanie z czasem, cache, normalizacja symboli |
 *
 * Każda linia ma postać:
 *
 * ```text
 * 2026-12-12T10:15:02.114Z DEBUG [a1b2c3d4] GET /api/quote?symbol=PKO → 200 (12.4 ms)
 * ```
 *
 * gdzie `[a1b2c3d4]` to identyfikator żądania z {@link requestTracing} —
 * pozwala powiązać linie logu z konkretnym żądaniem widocznym w zakładce
 * Network narzędzi deweloperskich (nagłówek `X-Request-Id`).
 *
 * @module backend/logger
 */
const crypto = require("crypto");

/** Poziomy logowania — wyższa liczba oznacza więcej szczegółów. */
const LEVELS = { silent: 0, error: 1, warn: 2, info: 3, debug: 4 };

/**
 * Poziom domyślny: `LOG_LEVEL`, a bez niego `silent` w testach i `info` poza nimi.
 *
 * @returns {keyof typeof LEVELS} Nazwa poziomu.
 */
const defaultLevel = () => {
  const fromEnv = String(process.env.LOG_LEVEL || "").toLowerCase();
  if (fromEnv in LEVELS) return fromEnv;
  return process.env.NODE_ENV === "test" ? "silent" : "info";
};

/**
 * Skraca token (np. JWT) do postaci bezpiecznej dla logów: pierwsze
 * i ostatnie 4 znaki. Pełny token w logach pozwoliłby każdemu, kto ma
 * dostęp do logów, podszyć się pod urządzenie.
 *
 * @param {string | undefined | null} token Token do zamaskowania.
 * @returns {string} Np. `eyJh…x9Qk (171 zn.)`.
 */
const maskToken = (token) => {
  if (!token) return "(brak)";
  const value = String(token);
  if (value.length <= 12) return "***";
  return `${value.slice(0, 4)}…${value.slice(-4)} (${value.length} zn.)`;
};

/**
 * @typedef {object} Logger
 * @property {keyof typeof LEVELS} level Aktywny poziom.
 * @property {(message: string, ...details: unknown[]) => void} error Błąd.
 * @property {(message: string, ...details: unknown[]) => void} warn Ostrzeżenie.
 * @property {(message: string, ...details: unknown[]) => void} info Informacja.
 * @property {(message: string, ...details: unknown[]) => void} debug Szczegóły do debugowania.
 * @property {(context: string) => Logger} child Logger dopisujący `[context]` do każdej linii.
 */

/**
 * Tworzy logger.
 *
 * @param {object} [options]
 * @param {keyof typeof LEVELS} [options.level] Poziom (domyślnie z `LOG_LEVEL`).
 * @param {Pick<Console, "error" | "warn" | "log">} [options.sink=console]
 *   Miejsce zapisu — w testach można podać atrapę.
 * @param {string} [options.context] Kontekst dopisywany w nawiasach kwadratowych.
 * @returns {Logger} Logger.
 */
const createLogger = ({
  level = defaultLevel(),
  sink = console,
  context,
} = {}) => {
  const threshold = LEVELS[level] ?? LEVELS.info;
  const prefix = context ? ` [${context}]` : "";

  const write =
    (name, method) =>
    (message, ...details) => {
      if (LEVELS[name] > threshold) return;
      const line = `${new Date().toISOString()} ${name.toUpperCase()}${prefix} ${message}`;
      sink[method](line, ...details);
    };

  return {
    level,
    error: write("error", "error"),
    warn: write("warn", "warn"),
    info: write("info", "log"),
    debug: write("debug", "log"),
    child: (childContext) =>
      createLogger({
        level,
        sink,
        context: context ? `${context} ${childContext}` : childContext,
      }),
  };
};

/** Dozwolony identyfikator żądania przysłany przez klienta (bez wstrzykiwania znaków do logów). */
const REQUEST_ID_PATTERN = /^[\w-]{1,64}$/;

/**
 * Middleware Express śledzący żądania.
 *
 * Dla każdego żądania:
 * - nadaje identyfikator (albo przyjmuje poprawny `X-Request-Id` od klienta)
 *   i odsyła go w nagłówku `X-Request-Id`;
 * - udostępnia `req.id` oraz `req.log` — logger z identyfikatorem żądania;
 * - dopisuje nagłówek `Server-Timing: app;dur=<ms>` — czas obsługi po stronie
 *   serwera widoczny w DevTools (Network → Timing);
 * - po wysłaniu odpowiedzi loguje `METODA ścieżka → status (czas)`:
 *   `5xx` jako błąd, `4xx` jako ostrzeżenie, pozostałe jako `debug`.
 *
 * @param {Logger} logger Logger bazowy.
 * @returns {import("express").RequestHandler} Middleware.
 */
const requestTracing = (logger) => (req, res, next) => {
  const started = process.hrtime.bigint();
  const elapsedMs = () => Number(process.hrtime.bigint() - started) / 1e6;

  const incoming = req.get("x-request-id");
  const id =
    incoming && REQUEST_ID_PATTERN.test(incoming)
      ? incoming
      : crypto.randomUUID().slice(0, 8);

  req.id = id;
  req.log = logger.child(id);
  res.setHeader("X-Request-Id", id);
  // Pozwala przeglądarce pokazać Server-Timing także dla żądań z innego origin.
  res.setHeader("Timing-Allow-Origin", "*");

  // Nagłówek z czasem trzeba dopisać tuż przed wysłaniem nagłówków odpowiedzi.
  const writeHead = res.writeHead;
  res.writeHead = function writeHeadWithTiming(...args) {
    if (!res.headersSent) {
      res.setHeader("Server-Timing", `app;dur=${elapsedMs().toFixed(1)}`);
    }
    return writeHead.apply(this, args);
  };

  res.on("finish", () => {
    const status = res.statusCode;
    const level = status >= 500 ? "error" : status >= 400 ? "warn" : "debug";
    req.log[level](
      `${req.method} ${req.originalUrl} → ${status} (${elapsedMs().toFixed(1)} ms)`,
    );
  });

  next();
};

module.exports = {
  LEVELS,
  createLogger,
  maskToken,
  requestTracing,
  REQUEST_ID_PATTERN,
};
