# Dynamiczna analiza oprogramowania — InvestSimulator

Dokument opisuje, jak sprawdzamy działanie aplikacji **w trakcie jej wykonywania**:
testy jednostkowe, integracyjne, funkcjonalne i wydajnościowe, debugowanie oraz
dobór narzędzi. Wszystkie opisane testy i narzędzia są w repozytorium i dają się
uruchomić jednym poleceniem; podane wyniki pochodzą z rzeczywistych przebiegów
z 12 grudnia 2026 r.

## Spis treści

1. [Wprowadzenie](#1-wprowadzenie)
2. [Testy jednostkowe](#2-testy-jednostkowe)
3. [Testy integracyjne](#3-testy-integracyjne)
4. [Testy funkcjonalne](#4-testy-funkcjonalne)
5. [Testy wydajnościowe](#5-testy-wydajnościowe)
6. [Debugowanie](#6-debugowanie)
7. [Przegląd narzędzi i zasady ich doboru](#7-przegląd-narzędzi-i-zasady-ich-doboru)
8. [Podsumowanie i znane problemy](#8-podsumowanie-i-znane-problemy)
9. [Dodatek: polecenia](#9-dodatek-polecenia)

---

## 1. Wprowadzenie

### 1.1. Analiza statyczna a dynamiczna

|              | Analiza statyczna                                                                                    | Analiza dynamiczna                                                                                                     |
| ------------ | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Co bada      | kod źródłowy bez uruchamiania                                                                        | program w trakcie działania                                                                                            |
| W projekcie  | ESLint (`npm run lint`), TypeScript (`npm run typecheck`), React Compiler lint, `expo-doctor`, Trivy | Jest (testy jednostkowe i integracyjne), testy funkcjonalne w przeglądarce, pomiary wydajności, logi i ślady wykonania |
| Wykrywa      | błędy typów, nieużywany kod, podatne zależności                                                      | błędną logikę, błędy współpracy modułów, regresje, wolne działanie                                                     |
| Ograniczenie | nie wie, jakie dane przyjdą w czasie działania                                                       | sprawdza tylko te ścieżki, które zostały wykonane                                                                      |

Obie analizy się uzupełniają: analiza statyczna jest tania i działa na każdym
pliku, a analiza dynamiczna potwierdza, że aplikacja rzeczywiście robi to, co ma
robić. Ten dokument dotyczy drugiej z nich.

### 1.2. Testowany system

- **Aplikacja** — Expo SDK 58 / React Native 0.88 (Android, iOS i web przez
  `react-native-web`), Expo Router, lokalna baza SQLite (`expo-sqlite`), hasła
  w `expo-secure-store`.
- **Backend** — Express 5 (`backend/server.js`): pośrednik do Yahoo Finance
  (`yahoo-finance2`, kanały RSS), uwierzytelnianie tokenem JWT, cache w pamięci.

### 1.3. Piramida testów w projekcie

```text
                 ┌──────────────────────┐
                 │  funkcjonalne (E2E)  │  11 scenariuszy / 19 przypadków — przeglądarka, prawdziwy backend
                 ├──────────────────────┤
                 │    integracyjne      │  53 testy — HTTP, SQLite, aplikacja ↔ backend
                 ├──────────────────────┤
                 │     jednostkowe      │  322 testy — logika domenowa, walidacja, waluty, zlecenia
                 └──────────────────────┘
        + testy wydajności (API, baza, paczka web, start aplikacji)
```

Najwięcej jest szybkich testów jednostkowych (cały zestaw Jest trwa kilka
sekund), mniej wolniejszych integracyjnych, a najmniej najdroższych testów
funkcjonalnych w przeglądarce.

### 1.4. Struktura katalogów

| Katalog                       | Zawartość                                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| `src/**/__tests__/*.test.ts`  | testy jednostkowe i integracyjne aplikacji                                                   |
| `backend/__tests__/*.test.js` | testy backendu (jednostkowe i integracyjne)                                                  |
| `src/testing/`                | wspólne pomocniki testów: SQLite w pamięci, prawdziwy `fetch` HTTP, backend w procesie testu |
| `tests/functional/`           | testy funkcjonalne (scenariusze, dane, automatyzacja przeglądarki)                           |
| `tests/performance/`          | testy wydajności                                                                             |
| `tests/debug/`                | narzędzie do nagrywania śladów wykonania                                                     |

Wyniki testów funkcjonalnych, wydajności i śladów trafiają do podkatalogów
`results/` (nie są wersjonowane).

---

## 2. Testy jednostkowe

### 2.1. Cel i zasady

Test jednostkowy sprawdza **jedną funkcję lub moduł w izolacji**. Zależności,
które nie są przedmiotem testu (sieć, `SecureStore`, powiadomienia, zegar),
są zastępowane atrapami.

Zasady stosowane w projekcie:

- **schemat Przygotuj–Wykonaj–Sprawdź** (_Arrange–Act–Assert_) i jedna
  sprawdzana właściwość na test;
- **opisowe nazwy po polsku** — raport czyta się jak specyfikację, np.
  `odrzuca hasło krótsze niż 8 znaków`;
- **testy niezależne od kolejności** — każdy test zaczyna od czystego stanu
  (nowa baza w pamięci, `jest.resetModules`, czyszczenie cache);
- **deterministyczne dane** — stały czas (`jest.spyOn(Date, "now")`),
  przewidywalne identyfikatory zamiast losowych.

### 2.2. Techniki doboru przypadków

- **Klasy równoważności** — dane dzielimy na grupy, które program powinien
  traktować tak samo, i bierzemy po jednym przedstawicielu (np. poprawna nazwa,
  nazwa ze znakiem niedozwolonym, nazwa pusta).
- **Wartości graniczne** — błędy najczęściej są na krawędziach: długość 30 i 31
  przy limicie 30, saldo dokładnie równe kwocie wypłaty i o grosz mniejsze.
- **Tabele przypadków** — `it.each` dla wielu kombinacji wejść (np. przeliczenia
  walut, godziny otwarcia giełd w różnych strefach czasowych).
- **Przypadki błędne** — sprawdzamy nie tylko wynik poprawny, ale też rzucany
  wyjątek i jego komunikat (`toThrow("Niewystarczające środki w portfelu")`).

### 2.3. Co jest testowane

| Obszar                                                             | Plik testów                                                       |   Testy |
| ------------------------------------------------------------------ | ----------------------------------------------------------------- | ------: |
| Walidacja danych wejściowych (nazwy, hasła, kwoty, identyfikatory) | `src/database/__tests__/checksecurityParam.test.ts`               |      58 |
| Silnik zleceń (limit, stop, realizacja, rezerwacja środków)        | `src/database/__tests__/orders.test.ts`                           |      42 |
| Baza danych (konta, portfele, pozycje, FIFO, migracje)             | `src/database/__tests__/database.test.ts`                         |      31 |
| Przeliczenia walut                                                 | `src/__tests__/currency.test.ts`, `displayCurrency.test.ts`       |      37 |
| Obligacje, kategorie, wycena                                       | `bonds.test.ts`, `categories.test.ts`, `pricing.test.ts`          |      49 |
| Ustawienia (kolory, powiadomienia, avatary)                        | `src/settings/__tests__/*`                                        |      30 |
| Handel: godziny giełd, dźwignia, finansowanie, podatek, likwidacja | `src/trading/__tests__/*`                                         |      39 |
| Newsy, szyna powiadomień, blokady                                  | `newsService.test.ts`, `notificationBus.test.ts`, `locks.test.ts` |      28 |
| Logger backendu                                                    | `backend/__tests__/logger.test.js`                                |       8 |
| **Razem**                                                          | 22 pliki                                                          | **322** |

### 2.4. Przykład

Test z silnika zleceń (`src/database/__tests__/orders.test.ts`) — zlecenie,
na które brakuje środków, musi zostać odrzucone **bez żadnych skutków ubocznych**
(saldo bez zmian, żadne zlecenie nie zostało zapisane):

```ts
it("przy braku środków nic nie zapisuje", async () => {
  // Przygotuj: saldo portfela mniejsze niż wartość zlecenia
  mockState.wallets.get(WALLET_ID)!.balance = 500;

  // Wykonaj + Sprawdź: zlecenie jest odrzucone z czytelnym komunikatem…
  await expect(orders.createOrder(orderInput())).rejects.toThrow(
    "Niewystarczające środki",
  );
  // …a stan nie zmienił się (transakcja została wycofana)
  expect(balance()).toBe(500);
  expect(mockState.orders.size).toBe(0);
});
```

### 2.5. Izolacja: atrapy i baza w pamięci

- **SQLite w pamięci** — `src/testing/nodeSqlite.ts` udostępnia
  `createExpoSqliteMock()`: implementację API `expo-sqlite` opartą na wbudowanym
  w Node module `node:sqlite`. Testy wykonują **prawdziwe zapytania SQL** z
  `database.ts`, ale bez urządzenia i bez pliku bazy:

  ```ts
  jest.mock("expo-sqlite", () =>
    require("../../testing/nodeSqlite").createExpoSqliteMock(),
  );
  ```

- **Atrapy modułów natywnych** — `expo-secure-store` (słownik `Map`),
  `expo-crypto` (licznik zamiast losowego UUID), powiadomienia.
- **Atrapa usługi zewnętrznej** — `yahoo-finance2` zwraca kontrolowane dane,
  więc testy nie zależą od internetu ani od notowań z danego dnia.

### 2.6. Pokrycie kodu

Pokrycie mierzy, jaka część kodu została wykonana podczas testów
(`npm run test:coverage`, Istanbul wbudowany w Jest):

| Miara                     |            Pokrycie |
| ------------------------- | ------------------: |
| Instrukcje (_statements_) | 72,0% (2028 / 2816) |
| Gałęzie (_branches_)      | 59,8% (1296 / 2169) |
| Funkcje                   |   74,7% (339 / 454) |
| Wiersze                   | 72,9% (1899 / 2606) |

Pokrycie obejmuje cały kod `src/` (bez tras ekranów `src/app/` i pomocników
testów) oraz backend. Wysokie pokrycie **nie oznacza** braku błędów — mówi tylko, że kod
został wykonany. Dlatego liczbę traktujemy jako wskazówkę, gdzie brakuje testów
(np. niższe pokrycie gałęzi wskazuje nieprzetestowane ścieżki błędów), a nie
jako cel sam w sobie.

### 2.7. Uruchamianie i ciągła integracja

```bash
npm test                 # testy jednostkowe i integracyjne (aplikacja + backend)
npm run test:coverage    # to samo + raport pokrycia (coverage/)
npm run test:backend     # tylko backend
```

Jest jest podzielony na **projekty** (`package.json` → `jest.projects`):
`app` (środowisko `jest-expo`), `backend` (czysty Node, bez transformacji
Babel) i `perf` (testy wydajności bazy, uruchamiane osobno).

W GitHub Actions (`.github/workflows/ci.yml`) każdy pull request przechodzi na
Ubuntu, macOS i Windows kolejno: lint → typecheck → `npm test -- --ci` →
budowę paczek (`expo export --platform all`). PR z czerwonym testem nie powinien
zostać scalony.

---

## 3. Testy integracyjne

### 3.1. Cel

Testy integracyjne sprawdzają, czy **moduły poprawnie współpracują** — przez
prawdziwe HTTP, prawdziwe zapytania SQL i prawdziwy kod obu stron. Atrapami
zastępujemy tylko to, czego nie kontrolujemy (Yahoo Finance).

### 3.2. Poziomy integracji

| Poziom                   | Plik                                                  |  Testy | Co jest prawdziwe                                                                                                                |
| ------------------------ | ----------------------------------------------------- | -----: | -------------------------------------------------------------------------------------------------------------------------------- |
| Backend przez HTTP       | `backend/__tests__/server.integration.test.js`        |     36 | Express na losowym porcie, CORS, parsowanie JSON, JWT, normalizacja symboli, mapowanie odpowiedzi, cache z TTL, potok newsów RSS |
| Śledzenie żądań backendu | `backend/__tests__/server.tracing.test.js`            |      3 | logi i nagłówki diagnostyczne (rozdz. 6)                                                                                         |
| Aplikacja ↔ backend      | `src/api/__tests__/marketService.integration.test.ts` |     10 | `marketService.ts` aplikacji wysyła prawdziwe żądania HTTP do backendu uruchomionego w procesie testu                            |
| Pełny przepływ zleceń    | `src/database/__tests__/orders.integration.test.ts`   |      4 | zlecenie → SQLite → `marketService` → HTTP → backend → realizacja i zmiana salda                                                 |
| **Razem**                |                                                       | **53** |                                                                                                                                  |

### 3.3. Przykłady sprawdzanych zachowań

- brak tokenu → `401`, niepoprawny lub wygasły token → `403`;
- `PKO` z giełdą GPW jest zamieniane na symbol Yahoo `PKO.WA`;
- drugie identyczne żądanie świec w czasie TTL jest obsługiwane z cache
  (Yahoo wywołane tylko raz), a po upływie TTL — ponownie z Yahoo;
- zbiorcze notowania (`POST /api/instruments/quotes`) i pojedyncze
  (`/quote-details`) współdzielą cache;
- równoległe żądania przy starcie aplikacji pobierają token (`POST /api/guest`)
  **tylko raz**, a odrzucony token (`403`) jest odświeżany i żądanie ponawiane
  jeden raz;
- równoległe wywołania tych samych świec dają jedno żądanie HTTP;
- gdy backend zwraca błąd, aplikacja pokazuje świece z trwałego cache SQLite;
- zlecenie kupna na otwarcie sesji rezerwuje środki, po otwarciu realizuje się
  po cenie otwarcia z backendu i zwraca nadwyżkę rezerwacji; luka cenowa poza
  widełkami anuluje zlecenie i zwraca całą rezerwację;
- bez danych z backendu zlecenie czeka dalej, a środki pozostają zarezerwowane.

### 3.4. Pomocniki testów (`src/testing/`)

| Plik               | Do czego służy                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `nodeSqlite.ts`    | API `expo-sqlite` na `node:sqlite` (baza w pamięci)                                            |
| `nodeHttpFetch.ts` | `fetch` wysyłający **prawdziwe** żądania przez `node:http`                                     |
| `backendServer.ts` | uruchamia `backend/server.js` na losowym porcie z atrapą Yahoo (`startBackend()`, `mockYahoo`) |

### 3.5. Problemy napotkane przy integracji i ich rozwiązania

Pisanie testów integracyjnych samo w sobie było formą analizy dynamicznej —
ujawniło zachowania środowiska, których nie widać w kodzie:

| Objaw                                                            | Przyczyna (ustalona debugowaniem)                                                            | Rozwiązanie                                             |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Żądania z testu „nie docierały” do backendu                      | `jest-expo` podmienia globalny `fetch` na implementację Expo, która w Node nie wykonuje HTTP | `nodeHttpFetch.ts` ustawiany jako `globalThis.fetch`    |
| Po `jest.isolateModules` problem wracał                          | przeładowanie modułów Expo ponownie instaluje ich `fetch`                                    | ustawianie `fetch` **po** przeładowaniu modułów         |
| Backend odpowiadał `400 Brak ID urządzenia`                      | `expo-crypto.randomUUID()` w testach zwraca pusty tekst                                      | atrapa `expo-crypto` z licznikiem                       |
| `Identifier 'jest' has already been declared` w testach backendu | bez Babel import `jest` z `@jest/globals` koliduje z globalnym `jest`                        | w testach backendu `jest` używany jako zmienna globalna |

### 3.6. Test regresyjny optymalizacji

Po optymalizacji startu (rozdz. 5.5) dodano test, który pilnuje, że
`preloadMarketData` pobiera notowania **jednym** żądaniem zbiorczym zamiast
osobnego żądania na każdy instrument. Gdyby ktoś przywrócił poprzednie
zachowanie, test zakończy się błędem.

---

## 4. Testy funkcjonalne

### 4.1. Podejście

Testy funkcjonalne sprawdzają aplikację **z perspektywy użytkownika**, jak
czarną skrzynkę: klikają, wpisują tekst i sprawdzają to, co widać na ekranie.
Działają na wersji webowej aplikacji w przeglądarce Edge/Chrome w trybie
headless, z prawdziwym backendem i prawdziwymi danymi z Yahoo Finance.

### 4.2. Scenariusze

| ID    | Scenariusz                                               | Oczekiwany wynik                                                              |
| ----- | -------------------------------------------------------- | ----------------------------------------------------------------------------- |
| FT-01 | Start aplikacji i pulpit                                 | pulpit z kontem i portfelem, bez nieobsłużonych wyjątków JS                   |
| FT-02 | Nawigacja między zakładkami (pasek boczny)               | każda zakładka otwiera właściwy ekran                                         |
| FT-03 | Tworzenie portfela — walidacja nazwy (6 zestawów danych) | poprawne nazwy tworzą portfel, niepoprawne pokazują błąd lub blokują przycisk |
| FT-04 | Wpłata środków (2 zestawy)                               | saldo portfela **i** saldo konta w pasku bocznym rosną o kwotę wpłaty         |
| FT-05 | Wypłata ponad saldo (2 zestawy)                          | wypłata zablokowana, saldo bez zmian                                          |
| FT-06 | Wyszukiwarka instrumentów (2 zestawy, dane na żywo)      | „Apple” znajduje AAPL, „Microsoft” znajduje MSFT                              |
| FT-07 | Wybór wyniku wyszukiwania (desktop)                      | prawy panel pokazuje wykres wybranego instrumentu                             |
| FT-08 | Zlecenie kupna przy zamkniętym rynku (układ telefonu)    | zlecenie trafia do „Oczekujących zleceń”                                      |
| FT-09 | Zmiana motywu jasny/ciemny                               | motyw zostaje zapamiętany po przeładowaniu strony                             |
| FT-10 | Utrata internetu                                         | komunikat o braku połączenia z możliwością kontynuowania                      |
| FT-11 | Wąskie okno przeglądarki                                 | układ mobilny (dolny pasek zamiast bocznego)                                  |

### 4.3. Zestawy danych testowych

Dane są oddzielone od scenariuszy (`tests/functional/data.mjs`), dzięki czemu
jeden scenariusz wykonuje się dla wielu zestawów:

| Zestaw         | Przypadek       | Wartość               | Oczekiwanie         | Technika          |
| -------------- | --------------- | --------------------- | ------------------- | ----------------- |
| nazwa portfela | typowa          | `Emerytura`           | utworzony           | klasa poprawna    |
|                | polskie znaki   | `Zażółć gęślą jaźń`   | utworzony           | klasa poprawna    |
|                | granica         | 30 × `A`              | utworzony           | wartość graniczna |
|                | granica + 1     | 31 × `B`              | błąd                | wartość graniczna |
|                | znak specjalny  | `Portfel#1`           | błąd                | klasa niepoprawna |
|                | same spacje     | `   `                 | przycisk nieaktywny | klasa niepoprawna |
| wpłata         | pełna kwota     | `500`                 | saldo 10 500,00 zł  | klasa poprawna    |
|                | z groszami      | `1234,56`             | saldo 11 234,56 zł  | format dziesiętny |
| wypłata        | ponad saldo     | `20000`               | zablokowana         | klasa niepoprawna |
|                | o grosz za dużo | `10000,01`            | zablokowana         | wartość graniczna |
| wyszukiwanie   | firma US        | `Apple` / `Microsoft` | AAPL / MSFT         | dane na żywo      |

### 4.4. Automatyzacja

- `tests/functional/lib/browser.mjs` steruje przeglądarką przez **Chrome
  DevTools Protocol (CDP)** — bez dodatkowych zależności (Node 22+ ma
  wbudowane `WebSocket` i `fetch`). Każdy przebieg używa nowego, pustego
  profilu przeglądarki, więc testy nie dzielą stanu (localStorage, IndexedDB).
- `tests/functional/scenarios.mjs` — scenariusze, `run.mjs` — uruchamianie
  i raport.
- Podczas testu zbierane są nieobsłużone wyjątki JS, komunikaty `console.error`
  i wszystkie żądania do API (adres, status, czas) — trafiają do raportu, a wyjątek
  JS przy starcie oznacza niezaliczony FT-01.
- Wynik: tabela w konsoli, `results/report.md` + `report.json` i zrzut ekranu
  z końca każdego przypadku. Kod wyjścia `1`, gdy coś nie przeszło.

```bash
npx expo start --web --port 8082     # terminal 1
cd backend && npm start              # terminal 2
npm run test:functional              # wszystkie scenariusze
npm run test:functional -- FT-03     # wybrany scenariusz
```

### 4.5. Stabilność testów (_flaky tests_)

Pierwsze przebiegi zawodziły z przyczyn niezwiązanych z błędami aplikacji.
Każdą przyczynę zdiagnozowano i usunięto:

| Objaw                                         | Przyczyna                                                                | Rozwiązanie                                                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| „10 500,00 zł” nie jest znajdowane na stronie | `toLocaleString("pl-PL")` wstawia twardą spację (U+00A0) zamiast zwykłej | normalizacja tekstu strony przed porównaniem                                                           |
| Kliknięcie tuż po załadowaniu nic nie robi    | React nie zdążył jeszcze podpiąć obsługi zdarzeń                         | `clickUntil` — ponawianie kliknięcia aż pojawi się oczekiwany efekt (ponowienia są liczone w raporcie) |
| Kliknięcie trafia obok przycisku              | przycisk w wysuwanym arkuszu jest jeszcze w trakcie animacji             | klikanie dopiero po ustabilizowaniu się pozycji elementu                                               |
| Nagłówek nie jest znajdowany                  | CSS `text-transform: uppercase` zmienia widoczny tekst                   | porównanie bez rozróżniania wielkości liter                                                            |

Po poprawkach zestaw przeszedł **dwa razy z rzędu bez żadnego błędu**.

### 4.6. Wyniki i znalezione błędy

| Przebieg                   |   Zaliczone | Niezaliczone |
| -------------------------- | ----------: | -----------: |
| przed poprawkami aplikacji |     16 / 19 |            3 |
| po poprawkach              | **19 / 19** |            0 |

Testy funkcjonalne wykryły **dwa prawdziwe błędy aplikacji**, oba poprawione:

1. **Pasek boczny pokazywał nieaktualne saldo konta** (FT-04). Po wpłacie
   500 zł portfel pokazywał 10 500,00 zł, a pasek „Konto” nadal 10 000,00 zł.
   Przyczyna: `SidebarTabBar` odczytywał saldo z bazy tylko raz przy
   montowaniu. Poprawka: saldo pochodzi teraz z kontekstu `usePortfolios()`,
   który odświeża się po każdej operacji.
2. **Wynik wyszukiwania nie otwierał się w prawym panelu** (FT-07, układ
   desktopowy). Po wybraniu AAPL z wyszukiwarki panel nadal prosił o wybór
   instrumentu, jeśli instrument nie należał do aktualnie otwartej zakładki
   rynku. Poprawka: zapamiętanie wyboru z wyszukiwarki (`searchPick`
   w `market.tsx`).

Dodatkowo zauważono niespójność: pole nazwy portfela pozwala wpisać 40 znaków,
a walidacja przyjmuje najwyżej 30 (użytkownik dostaje komunikat błędu dopiero
po wysłaniu formularza).

---

## 5. Testy wydajnościowe

### 5.1. Kryteria wydajności

Kryteria ustalono przed pomiarami, na podstawie przyjętych progów branżowych
(Core Web Vitals) i oczekiwań wobec aplikacji symulacyjnej:

| Obszar              | Miara                      | Kryterium                        | Uzasadnienie                                                               |
| ------------------- | -------------------------- | -------------------------------- | -------------------------------------------------------------------------- |
| API bez cache       | czas odpowiedzi p95        | ≤ 2000 ms                        | dane z zewnętrznego serwisu; dłużej użytkownik uznaje, że aplikacja „wisi” |
| API z cache         | czas odpowiedzi p95        | ≤ 20 ms                          | odpowiedź z pamięci nie powinna być zauważalna                             |
| API pod obciążeniem | p95 / przepustowość        | ≤ 100 ms / ≥ 500 żądań/s         | 50 równoczesnych klientów                                                  |
| Web                 | First Contentful Paint     | ≤ 1800 ms                        | próg „dobry” Core Web Vitals                                               |
| Web                 | pulpit z danymi            | ≤ 3000 ms                        | czas do użytecznego ekranu                                                 |
| Web                 | blokowanie wątku głównego  | ≤ 300 ms                         | odpowiednik Total Blocking Time („dobry” wg Lighthouse)                    |
| Web                 | przełączenie zakładki      | ≤ 500 ms                         | reakcja na kliknięcie                                                      |
| Paczka web          | JS (gzip)                  | główny ≤ 1500 KB, cały ≤ 2500 KB | czas pobrania na wolnym łączu                                              |
| Baza                | zapis transakcji p95       | ≤ 20 ms                          | operacja po kliknięciu „Kup”                                               |
| Baza                | odczyt 1000 wierszy p95    | ≤ 50 ms                          | długa historia transakcji                                                  |
| Baza                | sprzedaż 500 partii (FIFO) | ≤ 250 ms                         | najgorszy przypadek rozliczenia                                            |
| Silnik zleceń       | 200 zleceń                 | ≤ 3000 ms                        | sprawdzanie zleceń w tle                                                   |

Do opisu czasów używamy **percentyli**: p50 (mediana — typowy przypadek)
i p95 (95% żądań jest szybszych — „prawie najgorszy” przypadek). Średnia jest
myląca, bo pojedyncze bardzo wolne odpowiedzi ją zawyżają.

### 5.2. Testy

| Test            | Polecenie             | Co mierzy                                                                                                                                                                                 |
| --------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API             | `npm run perf:api`    | backend w procesie testu + prawdziwe Yahoo: czasy bez cache (5 prób, cache czyszczony) i z cache (200 prób), zbiorcze vs pojedyncze notowania, obciążenie 50 klientów × 100 żądań         |
| Baza danych     | `npm run test:perf`   | SQLite w pamięci, prawdziwe zapytania z `database.ts` i `orders.ts`; zegar `perf_hooks` (zegar `jest-expo` ma rozdzielczość tylko 1 ms)                                                   |
| Paczka web      | `npm run perf:bundle` | `expo export`, rozmiar plików JS surowo / gzip / Brotli                                                                                                                                   |
| Start aplikacji | `npm run perf:web`    | paczka produkcyjna serwowana z kompresją gzip, 5 zimnych startów w nowym profilu przeglądarki: FCP, pulpit z danymi, blokowanie wątku, sterta JS, liczba żądań API, przełączenie zakładki |

### 5.3. Wyniki

**API** (Yahoo Finance na żywo, ms):

| Endpoint                | bez cache p50 | bez cache p95 | z cache p50 | z cache p95 | przyspieszenie |
| ----------------------- | ------------: | ------------: | ----------: | ----------: | -------------: |
| Świece PKO (1d, 30 dni) |          21,4 |         169,7 |        0,74 |        1,87 |            ×29 |
| Świece AAPL (1h, 7 dni) |          22,8 |          71,5 |        1,14 |        2,11 |            ×20 |
| Notowanie AAPL          |          20,7 |         449,8 |        0,44 |        0,97 |            ×47 |
| Dane finansowe AAPL     |          25,3 |         103,3 |        0,33 |        0,40 |            ×77 |
| Trendy (gainers)        |          20,7 |          94,3 |        0,33 |        0,53 |            ×63 |
| Newsy (world)           |         191,8 |         719,0 |        0,36 |        0,44 |           ×533 |

Obciążenie (50 klientów, 5000 żądań, z cache): **3023 żądań/s**, p95 21,9 ms,
p99 35,8 ms, 0 błędów — ✅.

**Baza danych:**

| Operacja                            | Wynik                                                      | Kryterium |
| ----------------------------------- | ---------------------------------------------------------- | --------- |
| 1000 transakcji kupna               | p95 0,19 ms (pierwsze 100: 0,20 ms, ostatnie 100: 0,18 ms) | ✅        |
| odczyt 1000 pozycji / transakcji    | p95 3,8 / 5,1 ms                                           | ✅        |
| sprzedaż FIFO 10 / 100 / 500 partii | 0,5 / 1,9 / 7,5 ms (≈ 0,02 ms na partię, liniowo)          | ✅        |
| 200 zleceń oczekujących             | 87,7 ms (0,44 ms / zlecenie)                               | ✅        |

**Paczka web:** cały JS 903 KB gzip (720 KB Brotli), główny plik 470 KB gzip — ✅.

**Start aplikacji web** (paczka produkcyjna, mediana z 5 startów):

| Miara                                      | Przed optymalizacją | Po optymalizacji | Kryterium |
| ------------------------------------------ | ------------------: | ---------------: | --------- |
| First Contentful Paint                     |              764 ms |           772 ms | ✅ ≤ 1800 |
| Pulpit z danymi                            |             1132 ms |          1161 ms | ✅ ≤ 3000 |
| Blokowanie wątku (przerwy między klatkami) |              338 ms |           350 ms | ❌ > 300  |
| Przełączenie na „Rynek”                    |              324 ms |           322 ms | ✅ ≤ 500  |
| Sterta JS po starcie                       |             18,8 MB |          18,7 MB | —         |
| **Żądania API przy starcie**               |              **12** |            **7** | —         |

### 5.4. Analiza

- **Wąskim gardłem backendu jest Yahoo Finance**, nie nasz kod. Odpowiedź
  z cache trwa poniżej 1,2 ms, czyli cały pozostały czas (od 20 ms do 0,7 s)
  to oczekiwanie na serwis zewnętrzny. Cache przyspiesza powtórne żądania od
  20 do 533 razy; najwięcej zyskują newsy, bo wymagają pobrania i filtrowania
  kilku kanałów RSS.
- **Duża różnica p50 i p95 bez cache** (np. notowanie: 21 ms i 450 ms) to
  zmienność czasu odpowiedzi Yahoo — pojedyncze żądania są wolne niezależnie
  od nas. Kryterium 2000 ms jest spełnione z dużym zapasem.
- **Baza danych skaluje się liniowo**: czas zapisu nie rośnie wraz z liczbą
  transakcji (ostatnie 100 są tak samo szybkie jak pierwsze), a sprzedaż FIFO
  kosztuje stałe ~0,02 ms na partię.
- **Blokowanie wątku głównego (350 ms) przekracza kryterium.** Przyczyną jest
  start aplikacji: wykonanie dużej paczki JS i pierwsze renderowanie pulpitu
  z wykresami. Najdłuższa pojedyncza przerwa między klatkami trwa ~230 ms.
  W trybie deweloperskim blokowanie jest jeszcze większe (~450 ms), bo paczka
  nie jest zminifikowana.
- **Przełączenie zakładki** w wersji produkcyjnej (322 ms) jest wolniejsze niż
  w deweloperskiej (95 ms), bo produkcja ładuje kod zakładki dopiero przy
  pierwszym wejściu (osobny plik JS — _lazy loading_). To świadomy kompromis:
  mniejsza paczka startowa kosztem pierwszego przejścia.
- Uwaga metodologiczna: API _Long Tasks_ przeglądarki w trybie headless
  zgłaszało 0 ms blokowania także wtedy, gdy strona wyraźnie się zacinała.
  Dlatego blokowanie mierzymy niezależnie — z przerw między kolejnymi klatkami
  `requestAnimationFrame`.

### 5.5. Optymalizacja

**Problem:** analiza żądań przy starcie pokazała, że `preloadMarketData`
pobierał notowania instrumentów z pulpitu **osobnym żądaniem dla każdego
instrumentu** (`GET /quote-details` × N), mimo że backend ma endpoint zbiorczy.

**Zmiana:** `preloadMarketData` używa jednego `POST /api/instruments/quotes`
(`getStockQuotesBatch`).

**Efekt:**

| Miara                             |           Przed |                Po |
| --------------------------------- | --------------: | ----------------: |
| żądania API przy starcie          |              12 |          7 (−42%) |
| 6 notowań — czas (p50, bez cache) | 42 ms (6 żądań) | 20 ms (1 żądanie) |

Czasy startu (FCP, pulpit) zmieniły się w granicach błędu pomiaru, bo
przeglądarka i tak wysyłała żądania równolegle — zysk to mniejsze obciążenie
backendu i limitu zapytań do Yahoo oraz mniej połączeń na telefonie. Zmianę
zabezpiecza test regresyjny (rozdz. 3.6).

**Dalsze rekomendacje** (niewdrożone):

- usunięcie trasy testowej `database-test` z wersji produkcyjnej (zbędne
  6 KB gzip w paczce);
- odroczenie renderowania wykresów pulpitu do pierwszej wolnej klatki, aby
  zmniejszyć blokowanie wątku przy starcie;
- wcześniejsze doładowanie kodu zakładki „Rynek” w wolnym czasie po starcie
  (_prefetch_), aby pierwsze przejście było tak szybkie jak w trybie deweloperskim.

---

## 6. Debugowanie

### 6.1. Proces debugowania

Każdy błąd opisany w tym dokumencie był usuwany według tego samego schematu:

1. **Odtworzenie** — najlepiej automatycznym testem, który zawodzi (wtedy
   wiadomo, kiedy błąd jest naprawiony).
2. **Zebranie danych** — logi, ślad wykonania, żądania sieciowe, zrzut ekranu.
3. **Hipoteza i jej sprawdzenie** — zawężanie miejsca błędu (breakpoint,
   dodatkowy log, wyłączenie części kodu).
4. **Poprawka przyczyny**, a nie objawu.
5. **Test regresyjny** — test z punktu 1 zostaje w repozytorium.

### 6.2. Logi backendu

Backend używa loggera z poziomami (`backend/logger.js`) zamiast rozproszonych
`console.log`. Poziom wybiera zmienna `LOG_LEVEL`:

| Poziom   | Co widać                                                                  |
| -------- | ------------------------------------------------------------------------- |
| `silent` | nic (domyślnie w testach)                                                 |
| `error`  | błędy usług zewnętrznych, odpowiedzi `5xx`                                |
| `warn`   | + ostrzeżenia, odpowiedzi `4xx`                                           |
| `info`   | + start serwera (domyślnie)                                               |
| `debug`  | + każde żądanie z czasem obsługi, trafienia w cache, normalizacja symboli |

```bash
LOG_LEVEL=debug npm start
```

```text
2026-12-12T20:06:04.811Z DEBUG [5b8082c6] Wydano token JWT eyJh…Tp98 (195 zn.)
2026-12-12T20:06:04.812Z DEBUG [5b8082c6] POST /api/guest → 200 (18.7 ms)
2026-12-12T20:06:05.478Z DEBUG [51f435fc] Normalizacja symbolu: TRLN [NMS] -> TRLN
2026-12-12T20:06:05.479Z DEBUG [51f435fc] Pobieram świece z giełdy: TRLN_1d_30
2026-12-12T20:06:05.551Z DEBUG [51f435fc] GET /api/candles?symbol=TRLN&interval=1d&days=30&exchange=NMS → 200 (73.6 ms)
```

### 6.3. Śledzenie żądań (korelacja)

Middleware `requestTracing` nadaje każdemu żądaniu identyfikator i:

- odsyła go w nagłówku **`X-Request-Id`** (przyjmuje też poprawny identyfikator
  od klienta; wartości mogące wstrzyknąć fałszywe linie do logu są odrzucane);
- dopisuje go w nawiasach do **każdej linii logu** dotyczącej tego żądania
  (`[51f435fc]` powyżej);
- dodaje nagłówek **`Server-Timing: app;dur=73.3`** — czas obsługi po stronie
  serwera, który DevTools pokazuje w zakładce _Network → Timing_.

Dzięki temu wolne lub błędne żądanie widoczne w przeglądarce można jednoznacznie
odnaleźć w logu backendu i od razu ocenić, czy czas tracony jest na serwerze,
czy w sieci.

### 6.4. Ślady wykonania aplikacji

`npm run debug:trace [ścieżka]` (`tests/debug/trace.mjs`) otwiera aplikację
w przeglądarce headless i nagrywa jednocześnie:

| Plik w `tests/debug/results/` | Zawartość                                                                                                 | Jak analizować                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `trace.json`                  | ślad wydajności: oś czasu, wywołania JS, profil CPU, renderowanie (~80 tys. zdarzeń dla startu aplikacji) | DevTools → _Performance_ → „Load profile…” albo [ui.perfetto.dev](https://ui.perfetto.dev) |
| `console.log`                 | wszystkie komunikaty konsoli i wyjątki z czasem od otwarcia strony i funkcją, która je wywołała           | edytor tekstu, `grep`                                                                      |
| `network.md`                  | żądania API: czas całkowity, czas serwera (`Server-Timing`), reszta (sieć + przeglądarka), `X-Request-Id` | tabela; identyfikator wyszukuje się w logu backendu                                        |

Fragment `network.md` dla startu aplikacji:

| ścieżka                            | razem [ms] | serwer [ms] | reszta [ms] | X-Request-Id |
| ---------------------------------- | ---------: | ----------: | ----------: | ------------ |
| `POST /api/guest`                  |         40 |        18,4 |          22 | `5b8082c6`   |
| `POST /api/instruments/quotes`     |        591 |       586,6 |           4 | `b57ddc4d`   |
| `GET /api/trends?category=gainers` |        627 |       591,4 |          36 | `7fb9b9b1`   |
| `GET /api/candles?symbol=TRLN…`    |         86 |        73,3 |          13 | `51f435fc`   |

Odczyt: najdłuższe żądania startowe (notowania i trendy, ~0,6 s) spędzają
prawie cały czas na serwerze, czyli w Yahoo Finance — przyspieszyć je może
tylko cache, nie zmiany w aplikacji.

Fragment `console.log`:

```text
+1962 ms WARNING Animated: `useNativeDriver` is not supported because the native animated module is missing. … — shouldUseNativeDriver (…entry.bundle:58085:17)
+2018 ms LOG Generowanie nowego anonimowego ID urządzenia: d642b79b-… — requestToken (…entry.bundle:174142:17)
+2144 ms LOG Pobieranie świec: TRLN (NMS) — fetchStockCandlesFromApi (…entry.bundle:174475:15)
```

Narzędzie pomija ramki nakładki, którą Expo opakowuje `console.*`, więc przy
każdym komunikacie widać funkcję aplikacji, która go wypisała.

### 6.5. Narzędzia debugowania aplikacji (Expo / React Native)

| Narzędzie                       | Jak uruchomić                                                                                              | Do czego                                                                                                                                                     |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **React Native DevTools**       | klawisz `j` w terminalu `npx expo start` albo „Open DevTools” w menu deweloperskim                         | konsola, breakpointy (_Sources_, `debugger;`, zatrzymanie na wyjątkach), żądania sieciowe, migawki pamięci, drzewo komponentów React z propsami, profiler JS |
| **Menu deweloperskie**          | klawisz `m` w terminalu, potrząśnięcie telefonem, Ctrl/Cmd + M (emulator Android), Cmd + D (symulator iOS) | przeładowanie, monitor wydajności (FPS), inspektor elementów, Fast Refresh                                                                                   |
| **LogBox**                      | automatycznie                                                                                              | _redbox_ — błąd krytyczny zatrzymujący aplikację; _yellowbox_ — ostrzeżenie (`console.warn`) do usunięcia przed wydaniem; stos wywołań także w terminalu     |
| **DevTools przeglądarki**       | F12 w wersji webowej                                                                                       | to samo co wyżej dla `react-native-web` + _Performance_, _Application_ (IndexedDB, localStorage)                                                             |
| **Expo Tools (VS Code)**        | rozszerzenie, polecenie „Expo: Debug …”                                                                    | breakpointy w edytorze (wersja alfa — stabilniejsze jest React Native DevTools)                                                                              |
| **Logi natywne**                | `adb logcat`, aplikacja Console (macOS)                                                                    | błędy natywnych modułów (np. `expo-secure-store`, biometria)                                                                                                 |
| **Wersja produkcyjna lokalnie** | `npx expo start --no-dev --minify`                                                                         | błędy występujące tylko po minifikacji                                                                                                                       |

### 6.6. Przykłady debugowania z projektu

| Problem                                 | Jak został znaleziony                                                           | Przyczyna                                                                                                                                                                               | Poprawka                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Nieaktualne saldo w pasku bocznym       | test funkcjonalny FT-04 + zrzut ekranu z dwiema różnymi kwotami                 | jednorazowy odczyt salda z bazy przy montowaniu komponentu                                                                                                                              | odczyt z kontekstu `usePortfolios()`                                               |
| Wynik wyszukiwania nie trafia do panelu | test FT-07, analiza stanu `market.tsx` w DevTools (_Components_)                | panel szukał instrumentu tylko w bieżącej zakładce rynku                                                                                                                                | stan `searchPick`                                                                  |
| **Pełny token JWT w logach backendu**   | przegląd logów przy testach integracyjnych                                      | `console.log` całego tokenu w `POST /api/guest` — każdy z dostępem do logów mógł przejąć sesję urządzenia                                                                               | log tylko skrótu (`maskToken`) + test, który sprawdza, że token nie trafia do logu |
| Zbędne żądania przy starcie             | tabela żądań API z testu wydajności                                             | osobne żądanie notowania dla każdego instrumentu                                                                                                                                        | żądanie zbiorcze (rozdz. 5.5)                                                      |
| Backend „działa”, ale nie odpowiada     | aplikacja nie łączyła się z backendem, choć w terminalu był komunikat o starcie | port 3000 zajęty przez wcześniej uruchomiony proces `node`; Express 5 przekazuje błąd `EADDRINUSE` do funkcji zwrotnej `listen`, a stary kod go ignorował i wypisywał „Backend działa…” | serwer loguje błąd startu i kończy się kodem 1                                     |
| Testy integracyjne nie wysyłały HTTP    | test kończył się bez żadnego wpisu w logu backendu                              | `jest-expo` podmienia `fetch`                                                                                                                                                           | rozdz. 3.5                                                                         |

### 6.7. Dobre praktyki logowania

- logować **zdarzenia i decyzje** (cache trafiony / nietrafiony, normalizacja
  symbolu), nie całe obiekty;
- **nigdy nie logować sekretów** (tokeny, hasła, klucze) — tylko ich skrót;
- poziom `debug` dla szczegółów, `warn`/`error` dla problemów — w produkcji
  domyślny poziom `info` nie zaśmieca logów;
- identyfikator żądania w każdej linii, żeby dało się odtworzyć przebieg
  jednego żądania wśród wielu równoległych.

---

## 7. Przegląd narzędzi i zasady ich doboru

### 7.1. Kryteria wyboru

1. **Zgodność z Expo SDK 58 i React Native** — wiele narzędzi (np. biblioteki
   do testów natywnych) nie nadąża za zmianami SDK.
2. **Koszt utrzymania** — mniej zależności to mniej aktualizacji i konfliktów
   wersji; preferujemy narzędzia już obecne w projekcie lub w Node.
3. **Działanie w CI** na Ubuntu, macOS i Windows bez dodatkowej konfiguracji.
4. **Szybkość informacji zwrotnej** — testy uruchamiane przy każdym PR muszą
   trwać sekundy, nie minuty.
5. **Realizm** — czy narzędzie sprawdza to, co naprawdę widzi użytkownik
   (prawdziwy HTTP, prawdziwy SQL, prawdziwa przeglądarka).
6. **Krzywa nauki** dla zespołu.

### 7.2. Porównanie i wybór

| Rodzaj                     | Rozważane narzędzia                                        | Wybór                 | Uzasadnienie                                                                                                                                                                   |
| -------------------------- | ---------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Testy jednostkowe          | **Jest + jest-expo**, Vitest                               | Jest                  | oficjalnie wspierany przez Expo (`jest-expo` zna moduły natywne Expo); Vitest szybszy, ale bez presetu dla React Native                                                        |
| Baza w testach             | atrapa ręczna, **`node:sqlite`**                           | `node:sqlite`         | prawdziwe zapytania SQL bez nowych zależności (wbudowany w Node)                                                                                                               |
| Integracja HTTP            | supertest, **`fetch` + losowy port**                       | `fetch`               | wbudowany w Node; testuje prawdziwy serwer jak klient                                                                                                                          |
| Testy funkcjonalne web     | Playwright, Cypress, **własny klient CDP**                 | własny klient CDP     | zero zależności (~400 wierszy), używa zainstalowanego Edge/Chrome; Playwright byłby wygodniejszy przy większej liczbie scenariuszy (automatyczne czekanie, wiele przeglądarek) |
| Testy funkcjonalne natywne | Detox, Maestro, Appium                                     | — (testy ręczne)      | wymagają buildów natywnych i emulatorów w CI; funkcje natywne (SecureStore, biometria) sprawdzane ręcznie na urządzeniu                                                        |
| Wydajność API              | k6, autocannon, **skrypt Node**                            | skrypt Node           | percentyle i obciążenie w ~280 wierszach, backend w tym samym procesie (można czyścić cache między próbami)                                                                    |
| Wydajność web              | Lighthouse, WebPageTest, **CDP**                           | CDP                   | Lighthouse nie mierzy „pulpitu z danymi” ani przełączania zakładek; CDP pozwala mierzyć własne punkty                                                                          |
| Rozmiar paczki             | source-map-explorer, **`expo export` + zlib**              | `expo export` + zlib  | rozmiary gzip/Brotli bez dodatkowych narzędzi                                                                                                                                  |
| Debugowanie                | **React Native DevTools**, Expo Tools (VS Code), Radon IDE | React Native DevTools | wbudowane w Expo CLI, stabilne; Expo Tools jest w wersji alfa, Radon IDE płatny                                                                                                |
| Logi backendu              | winston, pino, **własny logger**                           | własny logger         | ~170 wierszy, bez zależności; przy większym ruchu warto przejść na `pino` (logi JSON)                                                                                          |
| Błędy produkcyjne          | Sentry, BugSnag                                            | — (rekomendacja)      | do rozważenia przy publikacji w sklepach; oba mają oficjalne przewodniki Expo                                                                                                  |
| Pokrycie kodu              | **Istanbul (wbudowany w Jest)**                            | Istanbul              | `jest --coverage`, bez konfiguracji                                                                                                                                            |
| Analiza statyczna          | **ESLint, TypeScript, expo-doctor, Trivy**                 | wszystkie             | uruchamiane w CI przy każdym PR                                                                                                                                                |

### 7.3. Ograniczenia przyjętego zestawu

- Testy funkcjonalne działają **na wersji webowej**. Zachowanie specyficzne dla
  telefonu (biometria, `SecureStore`, gesty, klawiatura systemowa) jest
  sprawdzane ręcznie na urządzeniu.
- Testy z danymi na żywo (FT-06, `perf:api`) zależą od dostępności Yahoo
  Finance — przy awarii serwisu są pomijane lub zawodzą z przyczyn
  zewnętrznych.
- Pomiary wydajności web wykonywane są na komputerze deweloperskim; na słabszym
  telefonie czasy będą dłuższe, dlatego kryteria mają zapas.

---

## 8. Podsumowanie i znane problemy

| Rodzaj analizy      | Wynik                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------- |
| Testy jednostkowe   | 322 testy, wszystkie zaliczone; pokrycie instrukcji 72%                                       |
| Testy integracyjne  | 53 testy, wszystkie zaliczone                                                                 |
| Testy funkcjonalne  | 19 / 19 przypadków (przed poprawkami 16 / 19)                                                 |
| Testy wydajnościowe | wszystkie kryteria spełnione poza jednym: blokowanie wątku przy starcie web (350 ms > 300 ms) |
| Debugowanie         | logger z poziomami, korelacja żądań, ślady CDP                                                |

**Błędy znalezione i poprawione dzięki analizie dynamicznej:**

1. nieaktualne saldo konta w pasku bocznym;
2. wynik wyszukiwania nieotwierany w panelu (desktop);
3. wyciek pełnego tokenu JWT do logów backendu;
4. nadmiarowe żądania API przy starcie (12 → 7);
5. backend przy zajętym porcie wypisywał komunikat o udanym starcie zamiast błędu.

**Znane, niepoprawione problemy:**

| Problem                                                                          | Wpływ                                           | Proponowane działanie                            |
| -------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------ |
| blokowanie wątku przy starcie web 350 ms                                         | krótkie „zacięcie” zaraz po załadowaniu         | odroczenie wykresów pulpitu, _prefetch_ zakładek |
| pole nazwy portfela przyjmuje 40 znaków, walidacja 30                            | błąd widoczny dopiero po wysłaniu               | `maxLength={30}`                                 |
| trasa `database-test` w paczce produkcyjnej                                      | +6 KB gzip, dostępny ekran testowy              | usunięcie lub wyłączenie w produkcji             |
| ostrzeżenie `useNativeDriver` w konsoli web                                      | tylko szum w logach                             | wyłączać `useNativeDriver` na webie              |
| aplikacja wypisuje w konsoli identyfikator urządzenia                            | identyfikator widoczny w logach                 | logowanie tylko w trybie deweloperskim           |
| CI uruchamia się przy _push_ tylko na gałąź `main`, a gałąź domyślna to `master` | brak sprawdzenia po scaleniu (PR są sprawdzane) | zmiana `branches: [main]` na `[master]`          |

---

## 9. Dodatek: polecenia

| Polecenie                                  | Opis                             | Wymaga                                                  |
| ------------------------------------------ | -------------------------------- | ------------------------------------------------------- |
| `npm test`                                 | testy jednostkowe i integracyjne | —                                                       |
| `npm run test:coverage`                    | + raport pokrycia (`coverage/`)  | —                                                       |
| `npm run test:backend`                     | tylko testy backendu             | —                                                       |
| `npm run test:functional [ID…]`            | testy funkcjonalne               | frontend (`npx expo start --web --port 8082`) i backend |
| `npm run test:perf`                        | wydajność bazy danych            | —                                                       |
| `npm run perf:api`                         | wydajność API                    | internet (Yahoo)                                        |
| `npm run perf:bundle`                      | rozmiar paczki web               | —                                                       |
| `npm run perf:web`                         | start aplikacji (produkcja)      | backend                                                 |
| `npm run debug:trace [ścieżka]`            | ślad wykonania, konsola, żądania | frontend i backend                                      |
| `LOG_LEVEL=debug npm start` (w `backend/`) | szczegółowe logi backendu        | —                                                       |
| `npm run lint`, `npm run typecheck`        | analiza statyczna                | —                                                       |

Zmienne środowiskowe narzędzi: `APP_URL` (domyślnie `http://localhost:8082`),
`API_URL` (domyślnie `http://localhost:3000`), `BROWSER_PATH` (ścieżka do
Edge/Chrome, gdy nie jest wykrywana automatycznie).
