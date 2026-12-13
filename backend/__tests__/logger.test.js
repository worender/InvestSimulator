/**
 * Testy jednostkowe loggera backendu (`backend/logger.js`).
 */
const { describe, expect, it } = require("@jest/globals");
const { createLogger, maskToken, requestTracing } = require("../logger");

/** Atrapa `console` zbierająca linie logu. */
const createSink = () => {
  const lines = [];
  const push =
    (method) =>
    (line, ...details) =>
      lines.push({ method, text: [line, ...details].join(" ") });
  return { lines, error: push("error"), warn: push("warn"), log: push("log") };
};

describe("createLogger", () => {
  it("pomija komunikaty poniżej ustawionego poziomu", () => {
    const sink = createSink();
    const log = createLogger({ level: "warn", sink });

    log.debug("szczegóły");
    log.info("start");
    log.warn("uwaga");
    log.error("awaria");

    expect(sink.lines.map((line) => line.method)).toEqual(["warn", "error"]);
  });

  it("poziom silent nic nie zapisuje", () => {
    const sink = createSink();
    const log = createLogger({ level: "silent", sink });
    log.error("awaria");
    expect(sink.lines).toHaveLength(0);
  });

  it("dopisuje znacznik czasu, poziom i kontekst loggera potomnego", () => {
    const sink = createSink();
    const log = createLogger({ level: "debug", sink }).child("abc123");

    log.debug("GET /api/quote", 42);

    expect(sink.lines[0].text).toMatch(
      /^\d{4}-\d\d-\d\dT[\d:.]+Z DEBUG \[abc123\] GET \/api\/quote 42$/,
    );
  });

  it("nieznany poziom z LOG_LEVEL zastępuje domyślnym", () => {
    const previous = process.env.LOG_LEVEL;
    process.env.LOG_LEVEL = "gadatliwy";
    try {
      // W Jest NODE_ENV=test, więc domyślnie logger milczy.
      expect(createLogger().level).toBe("silent");
    } finally {
      if (previous === undefined) delete process.env.LOG_LEVEL;
      else process.env.LOG_LEVEL = previous;
    }
  });
});

describe("maskToken", () => {
  it("zostawia tylko początek, koniec i długość tokenu", () => {
    const token = "eyJhbGciOiJIUzI1NiJ9.payload.podpis-XYZ9";
    const masked = maskToken(token);
    expect(masked).toBe(`eyJh…XYZ9 (${token.length} zn.)`);
    expect(masked).not.toContain("payload");
  });

  it("krótkie i puste wartości ukrywa w całości", () => {
    expect(maskToken("krotki")).toBe("***");
    expect(maskToken(undefined)).toBe("(brak)");
  });
});

describe("requestTracing", () => {
  /** Minimalne atrapy obiektów Express dla middleware. */
  const run = (headers = {}) => {
    const sink = createSink();
    const responseHeaders = {};
    const listeners = {};
    const req = {
      method: "GET",
      originalUrl: "/api/test",
      get: (name) => headers[name.toLowerCase()],
    };
    const res = {
      statusCode: 200,
      headersSent: false,
      setHeader: (name, value) => (responseHeaders[name] = value),
      writeHead() {
        this.headersSent = true;
      },
      on: (event, handler) => (listeners[event] = handler),
    };
    let nextCalled = false;
    requestTracing(createLogger({ level: "debug", sink }))(req, res, () => {
      nextCalled = true;
    });
    return { req, res, sink, responseHeaders, listeners, nextCalled };
  };

  it("nadaje identyfikator, dopisuje Server-Timing i loguje wynik żądania", () => {
    const { req, res, sink, responseHeaders, listeners, nextCalled } = run();

    expect(nextCalled).toBe(true);
    expect(req.id).toMatch(/^[0-9a-f]{8}$/);
    expect(responseHeaders["X-Request-Id"]).toBe(req.id);

    res.writeHead(200);
    expect(responseHeaders["Server-Timing"]).toMatch(/^app;dur=\d+\.\d$/);

    res.statusCode = 503;
    listeners.finish();
    expect(sink.lines[0].method).toBe("error");
    expect(sink.lines[0].text).toContain(`[${req.id}] GET /api/test → 503`);
  });

  it("przyjmuje poprawny X-Request-Id klienta, a podejrzany zastępuje", () => {
    expect(run({ "x-request-id": "klient-42" }).req.id).toBe("klient-42");

    const injected = run({ "x-request-id": "x\nFAŁSZYWA LINIA LOGU" });
    expect(injected.req.id).toMatch(/^[0-9a-f]{8}$/);
  });
});
