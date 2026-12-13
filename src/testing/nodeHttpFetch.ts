/**
 * Minimalny `fetch` oparty na wbudowanym module `node:http` — tylko do testów.
 *
 * W testach aplikacji (`jest-expo`) globalny `fetch` jest podmieniany na
 * implementację Expo, która nie wysyła prawdziwych żądań. Testy integracyjne
 * łączą aplikację z prawdziwym serwerem backendu, więc potrzebują
 * prawdziwego HTTP. Obsługuje to, czego używa `marketService`: metodę,
 * nagłówki, body tekstowe, `signal` oraz `ok`, `status`, `json()`, `text()`.
 *
 * @module src/testing/nodeHttpFetch
 */

/** Odpowiedź zgodna z używaną częścią interfejsu `Response`. */
export type TestResponse = {
  ok: boolean;
  status: number;
  headers: { get: (name: string) => string | null };
  text: () => Promise<string>;
  json: () => Promise<unknown>;
};

type NodeIncomingMessage = {
  statusCode?: number;
  headers: Record<string, string | string[] | undefined>;
  setEncoding: (encoding: string) => void;
  on: (event: string, listener: (chunk?: string) => void) => void;
};
type NodeClientRequest = {
  on: (event: string, listener: (error: Error) => void) => void;
  write: (body: string) => void;
  end: () => void;
  destroy: (error?: Error) => void;
};
type NodeHttp = {
  request: (
    url: string,
    options: { method: string; headers: Record<string, string> },
    callback: (response: NodeIncomingMessage) => void,
  ) => NodeClientRequest;
};

// Projekt nie ma @types/node, więc opisujemy tylko używaną część API.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const http = require("node:http") as NodeHttp;

/**
 * Wysyła żądanie HTTP przez `node:http`.
 *
 * @param input Adres URL (`http://…`).
 * @param init Metoda, nagłówki, body i sygnał przerwania.
 * @returns Odpowiedź z całym body wczytanym do pamięci.
 */
export function nodeHttpFetch(
  input: string | URL,
  init: RequestInit = {},
): Promise<TestResponse> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, key) => {
      headers[key] = value;
    });

    const request = http.request(
      String(input),
      { method: init.method ?? "GET", headers },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk ?? "";
        });
        response.on("end", () => {
          const status = response.statusCode ?? 0;
          resolve({
            ok: status >= 200 && status < 300,
            status,
            headers: {
              get: (name) => {
                const value = response.headers[name.toLowerCase()];
                return Array.isArray(value)
                  ? value.join(", ")
                  : (value ?? null);
              },
            },
            text: async () => body,
            json: async () => JSON.parse(body),
          });
        });
      },
    );

    request.on("error", reject);
    init.signal?.addEventListener("abort", () => {
      request.destroy(new Error("Żądanie przerwane"));
    });
    if (typeof init.body === "string") request.write(init.body);
    request.end();
  });
}
