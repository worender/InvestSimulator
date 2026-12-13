/**
 * Sterowanie przeglądarką (Edge/Chrome) przez Chrome DevTools Protocol —
 * bez dodatkowych bibliotek (Playwright, Puppeteer).
 *
 * Każde uruchomienie dostaje nowy, pusty profil przeglądarki, więc aplikacja
 * startuje z czystą bazą (jedno konto „Investor”, portfel 10 000 zł).
 *
 * Ścieżkę przeglądarki można wskazać zmienną `BROWSER_PATH`.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CANDIDATES = [
  process.env.BROWSER_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/microsoft-edge",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Zwraca ścieżkę pierwszej znalezionej przeglądarki opartej na Chromium. */
export function findBrowser() {
  const found = CANDIDATES.find((path) => existsSync(path));
  if (!found) {
    throw new Error(
      "Nie znaleziono Edge/Chrome. Ustaw zmienną BROWSER_PATH na plik przeglądarki.",
    );
  }
  return found;
}

/**
 * Uruchamia przeglądarkę w trybie headless z nowym profilem.
 *
 * @param {{ width?: number, height?: number }} [options] Rozmiar okna (domyślnie 1440×900 — widok webowy).
 * @returns {Promise<Browser>}
 */
export async function launchBrowser({ width = 1440, height = 900 } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "investsim-functional-"));
  const port = 9400 + Math.floor(Math.random() * 500);
  const proc = spawn(
    findBrowser(),
    [
      "--headless=new",
      `--remote-debugging-port=${port}`,
      `--window-size=${width},${height}`,
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  let targets = [];
  for (let i = 0; i < 150; i++) {
    try {
      targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      if (targets.some((t) => t.type === "page")) break;
    } catch {
      // przeglądarka jeszcze startuje
    }
    await sleep(200);
  }
  const target = targets.find((t) => t.type === "page");
  if (!target) throw new Error("Przeglądarka nie wystartowała");

  const browser = new Browser(proc, profile, target.webSocketDebuggerUrl);
  await browser.connect();
  await browser.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.send("Runtime.enable");
  await browser.send("Network.enable");
  return browser;
}

/** Połączenie z jedną kartą przeglądarki. */
export class Browser {
  constructor(proc, profile, wsUrl) {
    this.proc = proc;
    this.profile = profile;
    this.wsUrl = wsUrl;
    this.nextId = 0;
    this.pending = new Map();
    /** Błędy JS i `console.error` ze strony (do raportu). */
    this.consoleErrors = [];
    /** Etykiety kliknięć, które trzeba było ponowić (patrz `clickUntil`). */
    this.retries = [];
    /** Nieobsłużone wyjątki JS na stronie. */
    this.pageErrors = [];
    /** Żądania do backendu: `{ url, status, ms }` (do raportu). */
    this.apiRequests = [];
    this.requestStarts = new Map();
  }

  connect() {
    this.ws = new WebSocket(this.wsUrl);
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        this.pending.get(msg.id)(msg);
        this.pending.delete(msg.id);
        return;
      }
      this.onEvent(msg);
    };
    return new Promise((resolve) => (this.ws.onopen = resolve));
  }

  onEvent({ method, params }) {
    if (method === "Runtime.consoleAPICalled" && params.type === "error") {
      this.consoleErrors.push(
        params.args.map((a) => a.value ?? a.description ?? "").join(" "),
      );
    } else if (method === "Runtime.exceptionThrown") {
      this.pageErrors.push(
        params.exceptionDetails.exception?.description ??
          params.exceptionDetails.text,
      );
    } else if (
      method === "Network.requestWillBeSent" &&
      params.request.method !== "OPTIONS"
    ) {
      this.requestStarts.set(params.requestId, {
        url: params.request.url,
        time: params.timestamp,
      });
    } else if (method === "Network.responseReceived") {
      const start = this.requestStarts.get(params.requestId);
      if (start && new URL(start.url).pathname.startsWith("/api/")) {
        this.apiRequests.push({
          url: start.url,
          status: params.response.status,
          ms: Math.round((params.timestamp - start.time) * 1000),
        });
      }
    }
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      this.pending.set(id, (msg) =>
        msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result),
      );
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  /** Wykonuje JS na stronie i zwraca wynik (JSON). */
  async evaluate(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description ?? "eval");
    }
    return res.result?.value;
  }

  /** Przechodzi pod adres i czeka, aż aplikacja wyrenderuje podany tekst. */
  async goto(url, readyText, timeout = 60000) {
    await this.send("Page.navigate", { url });
    if (readyText) await this.waitForText(readyText, timeout);
  }

  /**
   * Cały widoczny tekst strony. Twarde spacje (U+00A0, U+202F), których
   * `toLocaleString("pl-PL")` używa w kwotach, są zamieniane na zwykłe —
   * dzięki temu w testach można pisać „10 000,00 zł”.
   */
  async text() {
    const text = await this.evaluate("document.body.innerText");
    return (text ?? "").replace(/[\u00a0\u202f]/g, " ");
  }

  /**
   * Czeka, aż na stronie pojawi się tekst (albo dopasowanie wyrażenia).
   *
   * @param {string | RegExp} expected
   * @param {number} [timeout=10000]
   */
  async waitForText(expected, timeout = 10000) {
    const deadline = Date.now() + timeout;
    let last = "";
    while (Date.now() < deadline) {
      last = (await this.text().catch(() => "")) ?? "";
      if (
        typeof expected === "string"
          ? last.includes(expected)
          : expected.test(last)
      ) {
        return last;
      }
      await sleep(250);
    }
    throw new Error(`Nie pojawił się tekst: ${expected}`);
  }

  /** Czeka, aż tekst zniknie ze strony. */
  async waitForNoText(expected, timeout = 10000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const text = (await this.text().catch(() => "")) ?? "";
      if (!text.includes(expected)) return;
      await sleep(250);
    }
    throw new Error(`Tekst nadal widoczny: ${expected}`);
  }

  /** Klika w punkt (x, y) — prawdziwe zdarzenia myszy. */
  async clickAt(x, y) {
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
      await this.send("Input.dispatchMouseEvent", {
        type,
        x,
        y,
        button: "left",
        clickCount: 1,
      });
    }
  }

  /**
   * Klika ostatni widoczny element o dokładnie takim tekście albo
   * etykiecie `aria-label` (ostatni = najwyżej położone okno dialogowe).
   */
  async click(label, timeout = 10000) {
    const deadline = Date.now() + timeout;
    let previous = null;
    while (Date.now() < deadline) {
      const point = await this.evaluate(`(() => {
        const want = ${JSON.stringify(label)};
        const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        const byText = [...document.querySelectorAll('body *')].filter(
          (el) => el.children.length === 0 && visible(el) && el.textContent.trim() === want);
        const byLabel = [...document.querySelectorAll('[aria-label]')].filter(
          (el) => visible(el) && el.getAttribute('aria-label') === want);
        const el = byText.at(-1) ?? byLabel.at(-1);
        if (!el) return null;
        el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      })()`);
      // Element w trakcie animacji (np. wysuwane okno) zmienia pozycję —
      // klikamy dopiero, gdy dwa odczyty w odstępie 150 ms są takie same.
      if (
        point &&
        previous &&
        point.x === previous.x &&
        point.y === previous.y
      ) {
        await this.clickAt(point.x, point.y);
        await sleep(400);
        return;
      }
      previous = point;
      await sleep(150);
    }
    throw new Error(`Nie znaleziono elementu do kliknięcia: ${label}`);
  }

  /**
   * Klika i czeka na efekt; gdy go nie ma, ponawia kliknięcie.
   *
   * Tuż po załadowaniu strony React Native Web potrafi jeszcze nie mieć
   * podpiętych obsług zdarzeń — pierwsze kliknięcie wtedy „ginie”. Ponowienia
   * są liczone w `retries`, żeby raport pokazywał niestabilność.
   *
   * @param {string} label Tekst lub `aria-label` elementu.
   * @param {string | RegExp | (() => Promise<boolean>)} effect Oczekiwany tekst albo warunek.
   * @param {{ tries?: number, timeout?: number }} [options]
   */
  async clickUntil(label, effect, { tries = 3, timeout = 3000 } = {}) {
    const check =
      typeof effect === "function"
        ? effect
        : async () => {
            const text = await this.text();
            return typeof effect === "string"
              ? text.includes(effect)
              : effect.test(text);
          };
    for (let attempt = 1; attempt <= tries; attempt++) {
      await this.click(label);
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        if (await check()) return;
        await sleep(200);
      }
      if (attempt < tries) this.retries.push(label);
    }
    throw new Error(`Kliknięcie „${label}” nie dało efektu (${tries} próby)`);
  }

  /**
   * Wpisuje tekst w pole wskazane przez `aria-label` albo placeholder
   * (ostatnie pasujące — najwyżej położone okno).
   */
  async fill(field, value) {
    const ok = await this.evaluate(`(() => {
      const want = ${JSON.stringify(field)};
      const inputs = [...document.querySelectorAll('input, textarea')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (el.getAttribute('aria-label') === want || el.placeholder === want);
      });
      const el = inputs.at(-1);
      if (!el) return false;
      el.focus();
      el.select?.();
      return true;
    })()`);
    if (!ok) throw new Error(`Nie znaleziono pola: ${field}`);
    // Zaznaczony tekst jest zastępowany; pusty string czyści pole
    await this.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Delete",
      code: "Delete",
      windowsVirtualKeyCode: 46,
    });
    await this.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Delete",
      code: "Delete",
      windowsVirtualKeyCode: 46,
    });
    if (value) await this.send("Input.insertText", { text: value });
    await sleep(300);
  }

  /** Naciska klawisz (np. `Escape`, `Enter`). */
  async press(key) {
    const codes = { Escape: 27, Enter: 13, Tab: 9 };
    for (const type of ["keyDown", "keyUp"]) {
      await this.send("Input.dispatchKeyEvent", {
        type,
        key,
        code: key,
        windowsVirtualKeyCode: codes[key] ?? 0,
      });
    }
    await sleep(300);
  }

  /** Włącza/wyłącza emulację braku internetu. */
  setOffline(offline) {
    return this.send("Network.emulateNetworkConditions", {
      offline,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  }

  /** Zapisuje zrzut ekranu PNG. */
  async screenshot(file) {
    const { data } = await this.send("Page.captureScreenshot", {
      format: "png",
    });
    writeFileSync(file, Buffer.from(data, "base64"));
  }

  /** Zamyka przeglądarkę i usuwa tymczasowy profil. */
  async close() {
    try {
      this.ws.close();
    } catch {
      // ignorujemy
    }
    this.proc.kill();
    await sleep(500);
    try {
      rmSync(this.profile, { recursive: true, force: true });
    } catch {
      // Windows bywa wolny ze zwalnianiem plików profilu
    }
  }
}
