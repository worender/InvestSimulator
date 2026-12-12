/**
 * Scenariusze testów funkcjonalnych aplikacji webowej.
 *
 * Każdy scenariusz dostaje nową przeglądarkę z pustym profilem (czysta baza:
 * konto „Investor”, „Główny portfel” z 10 000,00 zł) i sprawdza zachowanie
 * widoczne dla użytkownika — bez zaglądania w kod aplikacji.
 *
 * Pole `data` wskazuje zestaw danych z `data.mjs`; scenariusz wykonuje się
 * raz dla każdego przypadku.
 */
import { sleep } from "./lib/browser.mjs";
import {
  blockedWithdrawals,
  deposits,
  searchQueries,
  walletNames,
} from "./data.mjs";

/** Rzuca błąd z opisem, gdy warunek nie jest spełniony. */
export function expect(condition, message) {
  if (!condition) throw new Error(message);
}

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 420, height: 900 };

/**
 * Otwiera aplikację i czeka na załadowanie. Na szerokim ekranie znacznikiem
 * jest pasek boczny („Ustawienia”), w wąskim — podany tekst ekranu.
 */
async function openApp(b, ctx, path = "/", readyText = "Ustawienia") {
  await b.goto(`${ctx.baseUrl}${path}`, readyText, 90000);
  await sleep(1500);
}

/** Kwota z paska bocznego „Konto” (tylko szeroki ekran). */
const sidebarBalance = async (b) =>
  (await b.text()).match(/Konto\s*\n\s*([\d ]+,\d{2} zł)/)?.[1];

/** Jasność koloru CSS `rgb(r, g, b)` w skali 0–255. */
function luminance(rgb) {
  const [r, g, b] = rgb.match(/\d+/g).map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kolor tła głównego kontenera aplikacji. */
const appBackground = (b) =>
  b.evaluate(`(() => {
    let el = document.elementFromPoint(window.innerWidth - 20, window.innerHeight - 20);
    while (el && getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)') el = el.parentElement;
    return el ? getComputedStyle(el).backgroundColor : 'rgb(255, 255, 255)';
  })()`);

export const scenarios = [
  {
    id: "FT-01",
    title: "Start aplikacji i pulpit",
    viewport: DESKTOP,
    async run(b, ctx) {
      const started = Date.now();
      await openApp(b, ctx);
      ctx.metric("czas do wyświetlenia pulpitu (ms)", Date.now() - started);
      const text = await b.waitForText("10 000,00 zł");
      expect(text.includes("WARTE UWAGI"), "Brak sekcji „Warte uwagi”");
      expect(
        b.pageErrors.length === 0,
        `Nieobsłużone wyjątki JS: ${b.pageErrors.join("; ")}`,
      );
    },
  },
  {
    id: "FT-02",
    title: "Nawigacja między zakładkami (pasek boczny)",
    viewport: DESKTOP,
    async run(b, ctx) {
      await openApp(b, ctx);
      const tabs = [
        ["Rynek", "/market", "Obserwowane"],
        ["Portfolio", "/portfolio", "FILARY PORTFELA"],
        ["Nauka", "/about", "Nauka"],
        ["Ustawienia", "/settings", "WYGLĄD"],
        ["Start", "/", "WARTE UWAGI"],
      ];
      for (const [label, path, marker] of tabs) {
        ctx.step(`klik „${label}”`);
        await b.click(label);
        await b.waitForText(marker);
        const pathname = await b.evaluate("location.pathname");
        expect(
          pathname === path,
          `„${label}”: adres ${pathname}, oczekiwano ${path}`,
        );
      }
    },
  },
  {
    id: "FT-03",
    title: "Tworzenie portfela — walidacja nazwy",
    viewport: DESKTOP,
    data: walletNames,
    async run(b, ctx, item) {
      await openApp(b, ctx, "/portfolio");
      await b.clickUntil("Dodaj nowe portfolio", "UTWÓRZ PORTFEL");
      await b.fill("np. Portfel emerytalny", item.name);
      await b.click("Dodaj portfel");
      await sleep(1500);
      const text = await b.text();

      if (item.expected === "ok") {
        expect(
          text.includes("Utworzono nowy portfel"),
          `Nie utworzono portfela „${item.name}”`,
        );
      } else if (item.expected === "error") {
        expect(
          !text.includes("Utworzono nowy portfel"),
          `Utworzono portfel z niepoprawną nazwą „${item.name}”`,
        );
        expect(
          text.includes("Nie udało się utworzyć portfela"),
          "Brak komunikatu o błędzie",
        );
      } else {
        expect(
          text.includes("UTWÓRZ PORTFEL") && !text.includes("Utworzono"),
          "Formularz z pustą nazwą nie powinien się wysłać",
        );
      }
    },
  },
  {
    id: "FT-04",
    title: "Wpłata środków zwiększa saldo portfela",
    viewport: DESKTOP,
    data: deposits,
    async run(b, ctx, item) {
      await openApp(b, ctx, "/portfolio");
      await b.clickUntil("Wpłata lub wypłata środków", "Środki portfela");
      await b.click("Wpłata");
      await b.fill("0", item.amount);
      await b.click("Potwierdź operację");
      await b.waitForText("Potwierdź wpłatę");
      await b.click("Potwierdź");
      await b.waitForText(item.expectedBalance, 10000);
      await sleep(3000);
      const sidebar = await sidebarBalance(b);
      expect(
        sidebar === item.expectedBalance,
        `Pasek boczny „Konto” pokazuje ${sidebar}, a portfel ${item.expectedBalance}`,
      );
    },
  },
  {
    id: "FT-05",
    title: "Wypłata ponad saldo jest blokowana",
    viewport: DESKTOP,
    data: blockedWithdrawals,
    async run(b, ctx, item) {
      await openApp(b, ctx, "/portfolio");
      await b.clickUntil("Wpłata lub wypłata środków", "Środki portfela");
      await b.click("Wypłata");
      await b.fill("0", item.amount);
      await b.waitForText("Niewystarczające środki w aktywnym portfelu.");
      await b.click("Potwierdź operację");
      await sleep(800);
      const text = await b.text();
      expect(
        !text.includes("Potwierdź wypłatę"),
        "Otworzyło się potwierdzenie wypłaty ponad saldo",
      );
    },
  },
  {
    id: "FT-06",
    title: "Wyszukiwarka instrumentów (dane na żywo)",
    viewport: DESKTOP,
    needsInternet: true,
    data: searchQueries,
    async run(b, ctx, item) {
      await openApp(b, ctx, "/market");
      await b.clickUntil("Szukaj instrumentu", async () =>
        b.evaluate(
          `Boolean([...document.querySelectorAll('input')].find((el) => el.placeholder === 'Nazwa lub ticker, np. Apple'))`,
        ),
      );
      await b.fill("Nazwa lub ticker, np. Apple", item.query);
      await b.waitForText(/WYNIKI DLA/i, 15000);
      await b.waitForText(item.expectedSymbol, 15000);
    },
  },
  {
    id: "FT-07",
    title: "Wybór wyniku wyszukiwania pokazuje wykres (desktop)",
    viewport: DESKTOP,
    needsInternet: true,
    async run(b, ctx) {
      await openApp(b, ctx, "/market");
      await b.clickUntil("Szukaj instrumentu", async () =>
        b.evaluate(
          `Boolean([...document.querySelectorAll('input')].find((el) => el.placeholder === 'Nazwa lub ticker, np. Apple'))`,
        ),
      );
      await b.fill("Nazwa lub ticker, np. Apple", "Apple");
      await b.waitForText("Apple Inc.", 15000);
      await b.click("AAPL");
      await sleep(3000);
      const text = await b.text();
      expect(
        !text.includes("Wybierz instrument, aby zobaczyć wykres"),
        "Po wybraniu AAPL prawy panel nadal prosi o wybór instrumentu",
      );
      expect(/APPLE INC\./.test(text), "Prawy panel nie pokazuje Apple Inc.");
    },
  },
  {
    id: "FT-08",
    title:
      "Zlecenie kupna akcji (telefon, rynek zamknięty → zlecenie oczekujące)",
    viewport: PHONE,
    needsInternet: true,
    async run(b, ctx) {
      await openApp(b, ctx, "/market", "Rynek");
      await b.clickUntil("Polska", "PKO Bank Polski");
      await b.clickUntil("PKO Bank Polski", "WOLNE ŚRODKI", { timeout: 8000 });
      const card = await b.text();
      if (!card.includes("Zamknięty")) {
        ctx.skip("GPW jest otwarta — scenariusz dotyczy zamkniętego rynku");
        return;
      }
      await b.click("Zwiększ ilość");
      await b.click("Zwiększ ilość");
      const buyLabel = await b.evaluate(
        `[...document.querySelectorAll('[aria-label^="Zleć kupno"]')].at(-1)?.getAttribute('aria-label')`,
      );
      expect(
        buyLabel?.startsWith("Zleć kupno 3 szt. PKO"),
        `Przycisk kupna: ${buyLabel}`,
      );
      const reserved = buyLabel.match(/za (.+)$/)[1];
      await b.click(buyLabel);
      // Pierwszy zakup akcji dodaje filar „Akcje”
      await b.click("Dodaj i kontynuuj");
      await b.waitForText("REZERWACJA (Z WIDEŁKAMI)");
      expect(
        (await b.text()).includes(reserved),
        "Kwota rezerwacji różni się od przycisku",
      );
      await b.click("Złóż zlecenie");
      await sleep(2000);

      const parse = (value) =>
        Number(value.replace(/[^\d,]/g, "").replace(",", "."));
      const free = (await b.text()).match(
        /WOLNE ŚRODKI\s*\n?\s*([\d\s ]+,\d{2} zł)/,
      );
      expect(free, "Brak kwoty wolnych środków");
      ctx.step(`wolne środki: ${free[1]}, rezerwacja: ${reserved}`);
      expect(
        Math.abs(parse(free[1]) - (10000 - parse(reserved))) < 0.01,
        `Wolne środki ${free[1]} ≠ 10 000 zł − ${reserved}`,
      );

      await b.click("Zamknij okno modalne");
      await b.goto(`${ctx.baseUrl}/portfolio`, /oczekujące zlecenia/i, 30000);
      const portfolio = await b.text();
      expect(
        /PKO\s*\n\s*Kupno/.test(portfolio),
        "Brak zlecenia kupna PKO na liście",
      );
      expect(
        portfolio.includes(`Pobrano: ${reserved}`),
        "Kwota pobrana różni się od rezerwacji",
      );
    },
  },
  {
    id: "FT-09",
    title: "Zmiana motywu jasny/ciemny jest zapamiętywana",
    viewport: DESKTOP,
    async run(b, ctx) {
      await openApp(b, ctx, "/settings");
      expect(
        luminance(await appBackground(b)) < 80,
        "Domyślny motyw nie jest ciemny",
      );
      await b.clickUntil(
        "Jasny",
        async () => luminance(await appBackground(b)) > 200,
      );
      ctx.step("przeładowanie strony");
      await openApp(b, ctx, "/settings");
      expect(
        luminance(await appBackground(b)) > 200,
        "Motyw jasny nie przetrwał odświeżenia",
      );
      await b.clickUntil(
        "Ciemny",
        async () => luminance(await appBackground(b)) < 80,
      );
    },
  },
  {
    id: "FT-10",
    title: "Utrata internetu pokazuje komunikat i pozwala kontynuować",
    viewport: DESKTOP,
    async run(b, ctx) {
      await openApp(b, ctx);
      await b.setOffline(true);
      await b.waitForText("Brak dostępu do internetu", 10000);
      await b.click("Korzystaj z danych historycznych");
      await b.waitForNoText("Brak dostępu do internetu");
      await b.setOffline(false);
      await b.click("Portfolio");
      await b.waitForText("FILARY PORTFELA");
    },
  },
  {
    id: "FT-11",
    title: "Wąskie okno przeglądarki używa układu mobilnego",
    viewport: PHONE,
    async run(b, ctx) {
      await openApp(b, ctx, "/", "Główny portfel");
      const layout = await b.evaluate(`(() => {
        const brand = [...document.querySelectorAll('body *')].find(
          (el) => el.children.length === 0 && el.textContent.trim() === 'InvestSimulator'
            && el.getBoundingClientRect().width > 0);
        return { sidebar: Boolean(brand), width: document.documentElement.scrollWidth };
      })()`);
      expect(!layout.sidebar, "W wąskim oknie widoczny jest pasek boczny");
      expect(layout.width <= 420, `Strona szersza niż okno: ${layout.width}px`);
    },
  },
];
