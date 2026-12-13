/**
 * Testy śledzenia żądań w działającym serwerze.
 *
 * Serwer startuje z `LOG_LEVEL=debug`, a wyjście `console` jest
 * przechwytywane — sprawdzamy, że linia logu jest powiązana z żądaniem
 * (ten sam identyfikator co w nagłówku `X-Request-Id`) i że do logów
 * nie trafia pełny token JWT.
 */
const {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} = require("@jest/globals");

process.env.JWT_SECRET = "sekret-testowy";
process.env.LOG_LEVEL = "debug";

jest.mock("yahoo-finance2", () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({})),
}));

const { app } = require("../server");

/** Wszystkie linie wypisane przez logger w bieżącym teście. */
let output = [];
let server;
let baseUrl;

beforeAll(async () => {
  for (const method of ["log", "warn", "error"]) {
    jest
      .spyOn(console, method)
      .mockImplementation((...args) => output.push(args.join(" ")));
  }
  await new Promise((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  jest.restoreAllMocks();
});

beforeEach(() => {
  output = [];
});

/** Czeka, aż logger zapisze linię po zdarzeniu `finish` odpowiedzi. */
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("śledzenie żądań", () => {
  it("POST /api/guest nie zapisuje pełnego tokenu JWT w logach", async () => {
    const response = await fetch(`${baseUrl}/api/guest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: "urzadzenie-testowe" }),
    });
    const { token } = await response.json();
    await flush();

    const log = output.join("\n");
    expect(token.length).toBeGreaterThan(100);
    expect(log).not.toContain(token);
    expect(log).toContain(`Wydano token JWT ${token.slice(0, 4)}…`);
  });

  it("linia logu ma ten sam identyfikator co nagłówek X-Request-Id", async () => {
    const response = await fetch(`${baseUrl}/api/quote?symbol=PKO`);
    await flush();

    const id = response.headers.get("x-request-id");
    expect(response.status).toBe(401);
    expect(id).toMatch(/^[0-9a-f]{8}$/);
    expect(output).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          new RegExp(
            `WARN \\[${id}\\] GET /api/quote\\?symbol=PKO → 401 \\(\\d+\\.\\d ms\\)$`,
          ),
        ),
      ]),
    );
  });

  it("udostępnia przeglądarce X-Request-Id i Server-Timing (CORS)", async () => {
    const response = await fetch(`${baseUrl}/api/config`, {
      headers: { Origin: "http://localhost:8081", "X-Request-Id": "web-1" },
    });

    expect(response.headers.get("x-request-id")).toBe("web-1");
    expect(response.headers.get("server-timing")).toMatch(/^app;dur=\d+\.\d$/);
    expect(response.headers.get("timing-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-expose-headers")).toBe(
      "X-Request-Id,Server-Timing",
    );
  });
});
