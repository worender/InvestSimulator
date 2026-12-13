# Dynamiczna analiza oprogramowania - InvestSimulator

> [← Powrót do README](../README.md#5-dynamiczna-analiza-oprogramowania) · [Architektura (Testy)](architektura.md#testy-i-dokumentacja) · [Baza danych (Testy)](dokumentacja_bazy_danych.md#testy) · [Studium przypadków](studium_przypadkow_invest_simulator.md)

Niniejszy dokument opisuje, w jaki sposób weryfikujemy działanie aplikacji **w trakcie jej rzeczywistego wykonywania**. Obejmuje to zarówno automatyczne testy jednostkowe, integracyjne, funkcjonalne i wydajnościowe, jak i sposoby diagnozowania błędów (debugowania) oraz zasady doboru wykorzystanych narzędzi. Wszystkie opisane poniżej mechanizmy i testy znajdują się bezpośrednio w repozytorium projektu i można je uruchomić za pomocą pojedynczych poleceń. Przedstawione wyniki pochodzą z rzeczywistych przebiegów wykonanych 12 grudnia 2026 roku.

## Spis treści

1. [Wprowadzenie](#1-wprowadzenie)
2. [Testy jednostkowe](#2-testy-jednostkowe)
3. [Testy integracyjne](#3-testy-integracyjne)
4. [Testy funkcjonalne](#4-testy-funkcjonalne)
5. [Testy wydajnościowe](#5-testy-wydajnościowe)
6. [Debugowanie](#6-debugowanie)
7. [Przegląd narzędzi i zasady ich doboru](#7-przegląd-narzędzi-i-zasady-ich-doboru)
8. [Podsumowanie](#8-podsumowanie)
9. [Dodatek: polecenia](#9-dodatek-polecenia)

---

## 1. Wprowadzenie

### 1.1. Czym jest analiza dynamiczna

Analiza dynamiczna polega na badaniu oprogramowania **w trakcie jego rzeczywistego działania**, w przeciwieństwie do analizy statycznej, która sprawdza jedynie sam kod źródłowy bez uruchamiania programu. Dzięki niej możemy potwierdzić, że uruchomiona aplikacja faktycznie zachowuje się tak, jak oczekiwali tego twórcy.

W naszym projekcie analiza dynamiczna obejmuje uruchamianie automatycznych testów (jednostkowych, integracyjnych w środowisku Jest oraz funkcjonalnych w przeglądarce), przeprowadzanie pomiarów wydajności, a także zbieranie logów i śladów wykonania. Pozwala to wykrywać błędną logikę biznesową, problemy we współpracy między modułami, powrót naprawionych wcześniej błędów (regresje) oraz zbyt wolne działanie aplikacji. Jej głównym ograniczeniem jest to, że weryfikuje wyłącznie te ścieżki działania programu, które zostały faktycznie uruchomione podczas testów.

### 1.2. Testowany system

Przedmiotem analizy są dwie współpracujące ze sobą części systemu:

- **Aplikacja kliencka** - wieloplatformowa aplikacja zbudowana w oparciu o Expo SDK 58 i React Native 0.88 (działająca na systemach Android, iOS oraz w przeglądarce dzięki `react-native-web`). Za nawigację odpowiada Expo Router, dane użytkownika i historia transakcji przechowywane są lokalnie w bazie SQLite (`expo-sqlite`), natomiast poufne dane, takie jak tokeny czy identyfikatory, trafiają do bezpiecznego magazynu urządzenia (`expo-secure-store`).
- **Backend** - serwer napisany w Express 5 (`backend/server.js`), który pełni rolę pośrednika między aplikacją a zewnętrznym źródłem danych rynkowych Yahoo Finance (`yahoo-finance2` oraz kanały informacyjne RSS). Serwer odpowiada także za uwierzytelnianie użytkowników za pomocą tokenów JWT oraz przechowywanie często pobieranych danych w pamięci podręcznej (cache).

### 1.3. Piramida testów w projekcie

Strukturę testów zaprojektowano zgodnie z klasyczną piramidą testowania, w której fundament stanowią szybkie i liczne testy najmniejszych elementów, a na szczycie znajdują się nieliczne, ale najbardziej złożone testy całego systemu:

```text
                 ┌──────────────────────┐
                 │  funkcjonalne (E2E)  │  11 scenariuszy / 19 przypadków - przeglądarka, prawdziwy backend
                 ├──────────────────────┤
                 │    integracyjne      │  53 testy - komunikacja HTTP, baza SQLite, aplikacja i backend
                 ├──────────────────────┤
                 │     jednostkowe      │  322 testy - logika biznesowa, walidacja, waluty, zlecenia
                 └──────────────────────┘
        + testy wydajności (API, baza danych, paczka webowa, czas startu aplikacji)
```

Najliczniejszą grupę stanowią szybkie testy jednostkowe - cały zestaw uruchomiony w środowisku Jest wykonuje się w zaledwie kilka sekund. Mniej liczne są wolniejsze testy integracyjne, które angażują bazę danych lub komunikację sieciową. Na samej górze znajdują się najkosztowniejsze w utrzymaniu i najwolniejsze testy funkcjonalne, które uruchamiają aplikację w prawdziwej przeglądarce.

### 1.4. Struktura katalogów

Wszystkie pliki związane z testowaniem oraz analizą dynamiczną zostały uporządkowane w dedykowanych katalogach:

| Katalog                       | Zawartość                                                                                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/**/__tests__/*.test.ts`  | Testy jednostkowe oraz integracyjne części klienckiej aplikacji                                                                                                |
| `backend/__tests__/*.test.js` | Testy jednostkowe i integracyjne serwera backendowego                                                                                                          |
| `src/testing/`                | Wspólne narzędzia pomocnicze: baza SQLite działająca w pamięci, prawdziwa obsługa zapytań HTTP (`fetch`) oraz serwer backendowy uruchamiany na potrzeby testów |
| `tests/functional/`           | Testy funkcjonalne: scenariusze użytkownika, zestawy danych testowych oraz moduł sterujący przeglądarką                                                        |
| `tests/performance/`          | Skrypty mierzące wydajność API, bazy danych, rozmiaru paczki oraz startu aplikacji                                                                             |
| `tests/debug/`                | Narzędzie do nagrywania szczegółowych śladów wykonania aplikacji w przeglądarce                                                                                |

Raporty generowane przez testy funkcjonalne, testy wydajnościowe oraz narzędzia diagnostyczne zapisywane są w podkatalogach `results/`, które nie są dodawane do historii repozytorium.

---

## 2. Testy jednostkowe

### 2.1. Cel i zasady

Zadaniem testu jednostkowego jest sprawdzenie **jednej, ściśle wydzielonej funkcji lub modułu w pełnej izolacji** od reszty systemu. Wszystkie zewnętrzne zależności, które nie są przedmiotem danego testu - takie jak połączenie z siecią, bezpieczny magazyn `SecureStore`, powiadomienia systemowe czy zegar systemowy - zastępowane są kontrolowanymi atrapami (tzw. mockami).

Przy pisaniu testów jednostkowych w projekcie kierujemy się czterema głównymi zasadami:

- **Schemat Przygotuj–Wykonaj–Sprawdź** (_Arrange–Act–Assert_) - każdy test ma czytelną strukturę i weryfikuje jedną konkretną właściwość lub zachowanie programu.
- **Opisowe nazwy w języku polskim** - tytuły testów formułujemy tak, aby raport z ich wykonania czytało się jak czytelną specyfikację wymagań, na przykład: `odrzuca hasło krótsze niż 8 znaków`.
- **Niezależność od kolejności wykonania** - testy nie mogą na siebie wpływać. Każdy przypadek startuje z czystym stanem, co zapewniamy poprzez tworzenie nowej bazy w pamięci, resetowanie modułów (`jest.resetModules`) oraz czyszczenie pamięci podręcznej.
- **Powtarzalne (deterministyczne) dane** - zamiast bieżącego czasu systemowego czy losowych identyfikatorów używamy stałego zegara (`jest.spyOn(Date, "now")`) oraz przewidywalnych wartości, dzięki czemu test zawsze daje ten sam wynik.

### 2.2. Techniki doboru przypadków testowych

Aby nie testować przypadków w sposób przypadkowy, przy projektowaniu danych wejściowych stosujemy sprawdzone techniki inżynierii oprogramowania:

- **Klasy równoważności** - dzielimy możliwe dane wejściowe na grupy, które program powinien potraktować w identyczny sposób, i wybieramy reprezentanta z każdej grupy (na przykład: poprawna nazwa portfela, nazwa zawierająca niedozwolony znak oraz nazwa pusta).
- **Wartości graniczne** - najwięcej błędów programistycznych pojawia się na krawędziach dopuszczalnych przedziałów. Sprawdzamy więc dokładnie wartości skrajne, takie jak długość tekstu wynosząca 30 i 31 znaków przy limicie 30, albo saldo konta równe dokładnie kwocie wypłaty oraz mniejsze od niej o jeden grosz.
- **Tabele przypadków** - dla logiki powtarzalnej o wielu kombinacjach wejść (na przykład przeliczanie różnych par walut czy sprawdzanie godzin otwarcia giełd w różnych strefach czasowych) stosujemy mechanizm `it.each`, który uruchamia ten sam test dla całego zestawu danych.
- **Przypadki błędne** - upewniamy się nie tylko, że program działa poprawnie dla dobrych danych, ale także że dla błędnych danych rzuca odpowiedni wyjątek z właściwym komunikatem (np. `toThrow("Niewystarczające środki w portfelu")`).

### 2.3. Zakres testowanych obszarów

Poniższa tabela przedstawia zestawienie wszystkich testów jednostkowych w projekcie wraz z liczbą przypadków w każdym obszarze:

| Obszar funkcjonalny                                                                 | Plik testów                                                       | Liczba testów |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------: |
| Walidacja danych wejściowych (nazwy, hasła, kwoty, identyfikatory)                  | `src/database/__tests__/checksecurityParam.test.ts`               |            58 |
| Silnik zleceń (zlecenia z limitem, stop, realizacja, rezerwacja środków)            | `src/database/__tests__/orders.test.ts`                           |            42 |
| Baza danych (konta, portfele, pozycje, rozliczanie FIFO, migracje schematu)         | `src/database/__tests__/database.test.ts`                         |            31 |
| Przeliczenia walutowe i wyświetlanie walut                                          | `src/__tests__/currency.test.ts`, `displayCurrency.test.ts`       |            37 |
| Obligacje, kategorie aktywów i wycena portfela                                      | `bonds.test.ts`, `categories.test.ts`, `pricing.test.ts`          |            49 |
| Ustawienia użytkownika (motywy kolorystyczne, powiadomienia, awatary)               | `src/settings/__tests__/*`                                        |            30 |
| Logika handlu (godziny otwarcia giełd, dźwignia, finansowanie, podatek, likwidacja) | `src/trading/__tests__/*`                                         |            39 |
| Wiadomości rynkowe, szyna powiadomień oraz blokady operacji                         | `newsService.test.ts`, `notificationBus.test.ts`, `locks.test.ts` |            28 |
| Mechanizm logowania zdarzeń po stronie backendu                                     | `backend/__tests__/logger.test.js`                                |             8 |
| **Razem**                                                                           | **22 pliki testowe**                                              |       **322** |

### 2.4. Przykład testu jednostkowego

Poniższy fragment pochodzi z testów silnika zleceń (`src/database/__tests__/orders.test.ts`). Weryfikuje on sytuację, w której użytkownik próbuje złożyć zlecenie, nie posiadając wystarczających środków w portfelu. Aplikacja musi takie zlecenie odrzucić **bez pozostawienia jakichkolwiek śladów ubocznych** - saldo portfela nie może się zmienić, a w bazie nie może zapisać się żadne nowe zlecenie:

```ts
it("przy braku środków nic nie zapisuje", async () => {
  // Przygotuj: ustawiamy saldo portfela na kwotę mniejszą niż wartość zlecenia
  mockState.wallets.get(WALLET_ID)!.balance = 500;

  // Wykonaj + Sprawdź: zlecenie musi zostać odrzucone z czytelnym komunikatem…
  await expect(orders.createOrder(orderInput())).rejects.toThrow(
    "Niewystarczające środki",
  );
  // …a stan portfela i listy zleceń nie może ulec zmianie (transakcja wycofana)
  expect(balance()).toBe(500);
  expect(mockState.orders.size).toBe(0);
});
```

### 2.5. Izolacja środowiska: atrapy i baza w pamięci

Aby testy działały szybko i nie wymagały uruchamiania fizycznego telefonu czy emulatora, zastosowano następujące mechanizmy izolacji:

- **Baza SQLite działająca w pamięci** - plik `src/testing/nodeSqlite.ts` dostarcza funkcję `createExpoSqliteMock()`, która odwzorowuje interfejs `expo-sqlite`, wykorzystując wbudowany w środowisko Node.js moduł `node:sqlite`. Dzięki temu testy wykonują **prawdziwe zapytania SQL** z pliku `database.ts`, ale wszystko odbywa się w pamięci operacyjnej, bez tworzenia plików na dysku:

  ```ts
  jest.mock("expo-sqlite", () =>
    require("../../testing/nodeSqlite").createExpoSqliteMock(),
  );
  ```

- **Atrapy natywnych modułów urządzenia** - bezpieczny magazyn `expo-secure-store` zastąpiono prostym słownikiem w pamięci (`Map`), moduł kryptograficzny `expo-crypto` zwraca przewidywalne kolejne wartości zamiast losowych identyfikatorów UUID, a powiadomienia systemowe są jedynie rejestrowane w pamięci.
- **Atrapa zewnętrznego serwisu giełdowego** - biblioteka `yahoo-finance2` zwraca w testach jednostkowych z góry ustalone dane. Dzięki temu testy nie zależą od dostępu do internetu ani od aktualnych wahań kursów giełdowych w danym dniu.

### 2.6. Pokrycie kodu testami

Pokrycie kodu informuje nas, jaka część instrukcji w projekcie została rzeczywiście wykonana podczas przebiegu testów. Mierzymy je poleceniem `npm run test:coverage`, korzystając z narzędzia Istanbul wbudowanego w Jest:

| Mierzona metryka               |   Uzyskane pokrycie |
| ------------------------------ | ------------------: |
| Instrukcje (_statements_)      | 72,0% (2028 / 2816) |
| Gałęzie warunkowe (_branches_) | 59,8% (1296 / 2169) |
| Funkcje                        |   74,7% (339 / 454) |
| Wiersze kodu                   | 72,9% (1899 / 2606) |

Pomiar obejmuje cały kod logiki aplikacji w katalogu `src/` (z wyłączeniem samych ekranów interfejsu w `src/app/` oraz plików pomocniczych do testów) oraz kod backendu. Warto pamiętać, że wysokie pokrycie kodu **nie daje gwarancji braku błędów** - mówi jedynie o tym, że dany fragment został uruchomiony. Z tego powodu wskaźnik ten traktujemy jako praktyczną wskazówkę pokazującą, gdzie jeszcze brakuje testów (przykładowo niższe pokrycie gałęzi warunkowych często oznacza nieprzetestowane ścieżki obsługi błędów), a nie jako cel sam w sobie.

### 2.7. Uruchamianie i ciągła integracja (CI)

Testy można uruchomić lokalnie za pomocą następujących poleceń:

```bash
npm test                 # uruchamia testy jednostkowe i integracyjne (aplikacja + backend)
npm run test:coverage    # wykonuje te same testy i generuje raport pokrycia w katalogu coverage/
npm run test:backend     # uruchamia wyłącznie testy serwera backendowego
```

Konfiguracja narzędzia Jest (`package.json` → `jest.projects`) dzieli testy na trzy odrębne projekty: `app` (środowisko `jest-expo` dla aplikacji mobilnej), `backend` (czyste środowisko Node.js bez transformacji kodu przez Babel) oraz `perf` (testy wydajności bazy danych, uruchamiane niezależnie).

Dodatkowo, w ramach ciągłej integracji w serwisie GitHub Actions (`.github/workflows/ci.yml`), każda propozycja zmian (Pull Request) jest automatycznie sprawdzana na trzech systemach operacyjnych: Ubuntu, macOS oraz Windows. Proces ten obejmuje kolejno sprawdzenie stylu kodu (lint), kontrolę typów (typecheck), uruchomienie testów (`npm test -- --ci`) oraz zbudowanie paczek wynikowych (`expo export --platform all`). Zmiany, które nie przejdą wszystkich testów, nie powinny zostać dołączone do głównej gałęzi projektu.

---

## 3. Testy integracyjne

### 3.1. Cel

O ile testy jednostkowe sprawdzają pojedyncze elementy w oderwaniu od reszty, o tyle zadaniem testów integracyjnych jest potwierdzenie, że **poszczególne moduły systemu poprawnie ze sobą współpracują**. W tych testach wykorzystujemy prawdziwą komunikację sieciową HTTP, prawdziwe zapytania do bazy SQLite oraz rzeczywisty kod po obu stronach połączenia. Atrapą zastępujemy wyłącznie zewnętrzny serwis Yahoo Finance, na którego działanie i dostępność nie mamy wpływu.

### 3.2. Poziomy integracji

Testy integracyjne zostały podzielone na cztery poziomy, które stopniowo łączą coraz większe fragmenty systemu:

| Poziom integracji                | Plik testowy                                          | Liczba testów | Co działa w sposób rzeczywisty                                                                                                                                                                                                               |
| -------------------------------- | ----------------------------------------------------- | ------------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend przez protokół HTTP      | `backend/__tests__/server.integration.test.js`        |            36 | Serwer Express uruchomiony na losowym porcie, mechanizm bezpieczeństwa CORS, parsowanie JSON, autoryzacja tokenem JWT, normalizacja symboli giełdowych, mapowanie odpowiedzi, pamięć podręczna z czasem wygasania oraz pobieranie newsów RSS |
| Śledzenie żądań na backendzie    | `backend/__tests__/server.tracing.test.js`            |             3 | Generowanie logów diagnostycznych oraz nagłówków śledzących (opisane szerzej w rozdziale 6)                                                                                                                                                  |
| Komunikacja aplikacja – backend  | `src/api/__tests__/marketService.integration.test.ts` |            10 | Moduł `marketService.ts` aplikacji wysyła prawdziwe żądania HTTP do serwera backendowego działającego w tym samym procesie testowym                                                                                                          |
| Pełny przepływ realizacji zleceń | `src/database/__tests__/orders.integration.test.ts`   |             4 | Cała ścieżka: złożenie zlecenia, zapis w SQLite, zapytanie z `marketService` przez HTTP do backendu, realizacja transakcji i aktualizacja salda                                                                                              |
| **Razem**                        |                                                       |        **53** |                                                                                                                                                                                                                                              |

### 3.3. Przykłady sprawdzanych zachowań

W trakcie testów integracyjnych weryfikujemy między innymi następujące scenariusze:

- Próba dostępu do chronionych zasobów bez tokenu kończy się błędem `401`, natomiast użycie niepoprawnego lub wygasłego tokenu zwraca kod `403`.
- Polski symbol `PKO` powiązany z warszawską giełdą GPW jest automatycznie przekształcany na format rozpoznawany przez Yahoo Finance, czyli `PKO.WA`.
- Ponowne zapytanie o te same dane świecowe w czasie ważności pamięci podręcznej (TTL) jest obsługiwane bezpośrednio z pamięci serwera (Yahoo wywoływane jest tylko raz), a dopiero po wygaśnięciu tego czasu dane są odświeżane z zewnątrz.
- Zapytania o notowania zbiorcze (`POST /api/instruments/quotes`) oraz o szczegóły pojedynczego instrumentu (`/quote-details`) korzystają z tej samej wspólnej pamięci podręcznej.
- Gdy przy starcie aplikacji wiele ekranów równocześnie potrzebuje danych, token gościa (`POST /api/guest`) pobierany jest **tylko jeden raz**. Jeśli serwer odrzuci token kodem `403`, aplikacja automatycznie go odświeża i ponawia przerwane żądanie.
- Równoległe wywołania po te same dane wykresu łączone są w jedno wspólne zapytanie sieciowe.
- W sytuacji, gdy backend zwróci błąd, aplikacja płynnie wyświetla ostatnie zapisane świece z lokalnej bazy SQLite.
- Zlecenie kupna złożone na otwarcie sesji giełdowej rezerwuje środki na koncie, po otwarciu rynku realizuje się po rzeczywistej cenie otwarcia pobranej z backendu i zwraca ewentualną nadwyżkę rezerwacji. Jeśli jednak cena otworzy się poza dopuszczalnymi widełkami (luka cenowa), zlecenie jest anulowane, a cała kwota wraca do portfela.
- Jeśli z backendu nie nadeszły jeszcze dane cenowe, zlecenie pozostaje w stanie oczekiwania, a środki nadal są zabezpieczone.

### 3.4. Narzędzia pomocnicze (`src/testing/`)

Aby testy integracyjne mogły działać bez zewnętrznego serwera i emulatora, w katalogu `src/testing/` przygotowano trzy moduły pomocnicze:

| Plik               | Rola w testach                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `nodeSqlite.ts`    | Udostępnia interfejs `expo-sqlite` oparty na wbudowanym w Node.js silniku `node:sqlite`, pozwalając na pracę bazy w pamięci                |
| `nodeHttpFetch.ts` | Zapewnia funkcję `fetch`, która wysyła **prawdziwe** żądania sieciowe przez moduł `node:http`                                              |
| `backendServer.ts` | Uruchamia właściwy serwer `backend/server.js` na wolnym, losowym porcie z podstawioną atrapą serwisu Yahoo (`startBackend()`, `mockYahoo`) |

### 3.5. Test regresyjny optymalizacji startu

Po wdrożeniu optymalizacji ładowania danych na starcie aplikacji (opisanej w rozdziale 5.5) dodaliśmy dedykowany test regresyjny. Pilnuje on, aby funkcja `preloadMarketData` pobierała początkowe notowania za pomocą **jednego zbiorczego żądania** zamiast wysyłania osobnych zapytań dla każdego instrumentu z osobna. Jeśli w przyszłości ktoś przypadkowo przywróciłby poprzednie, wolniejsze rozwiązanie, test natychmiast zgłosi błąd.

---

## 4. Testy funkcjonalne

### 4.1. Podejście

Testy funkcjonalne sprawdzają aplikację **oczami użytkownika końcowego**, traktując ją jak tzw. czarną skrzynkę - test nie zagląda do wewnętrznego kodu, lecz klika przyciski, wpisuje tekst w formularze i sprawdza, co faktycznie pojawia się na ekranie. Całość uruchamiana jest na webowej wersji aplikacji w przeglądarce Edge lub Chrome (w trybie bezokienkowym, czyli _headless_), przy włączonym prawdziwym backendzie i z wykorzystaniem rzeczywistych notowań z Yahoo Finance.

### 4.2. Scenariusze testowe

Przygotowaliśmy 11 głównych scenariuszy, które pokrywają najważniejsze ścieżki użytkownika w aplikacji:

| ID    | Scenariusz                                                             | Oczekiwany rezultat                                                                                        |
| ----- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| FT-01 | Uruchomienie aplikacji i ekran pulpitu                                 | Wyświetla się pulpit z kontem oraz portfelem, bez żadnych nieobsłużonych błędów JavaScript                 |
| FT-02 | Nawigacja między głównymi zakładkami (pasek boczny)                    | Kliknięcie każdej zakładki przenosi użytkownika na odpowiedni ekran                                        |
| FT-03 | Tworzenie portfela - sprawdzanie poprawności nazwy (6 zestawów danych) | Poprawne nazwy tworzą nowy portfel, natomiast błędne wyświetlają komunikat lub blokują przycisk zapisu     |
| FT-04 | Wpłata środków na portfel (2 zestawy danych)                           | Zarówno saldo portfela, jak i saldo konta widoczne w pasku bocznym zwiększają się o wpłaconą kwotę         |
| FT-05 | Próba wypłaty kwoty przekraczającej saldo (2 zestawy danych)           | Operacja wypłaty zostaje zablokowana, a saldo pozostaje bez zmian                                          |
| FT-06 | Wyszukiwarka instrumentów finansowych (2 zestawy, dane na żywo)        | Wpisanie „Apple” odnajduje spółkę AAPL, a „Microsoft” wskazuje MSFT                                        |
| FT-07 | Wybór instrumentu z wyników wyszukiwania (widok desktopowy)            | Prawy panel ekranu wyświetla wykres oraz szczegóły wybranego instrumentu                                   |
| FT-08 | Złożenie zlecenia kupna przy zamkniętym rynku (układ mobilny)          | Zlecenie nie realizuje się od razu, lecz trafia do sekcji „Oczekujących zleceń”                            |
| FT-09 | Zmiana motywu kolorystycznego (jasny / ciemny)                         | Wybrany motyw zostaje zapamiętany i utrzymuje się po odświeżeniu strony                                    |
| FT-10 | Symulacja utraty połączenia z internetem                               | Aplikacja wyświetla czytelny komunikat o braku sieci, pozwalając na dalsze korzystanie z zapisanych danych |
| FT-11 | Zmiana szerokości okna przeglądarki na wąskie                          | Interfejs automatycznie przełącza się na układ mobilny (dolny pasek nawigacji zamiast bocznego)            |

### 4.3. Zestawy danych testowych

Dane wejściowe oddzielono od logiki scenariuszy i umieszczono w pliku `tests/functional/data.mjs`. Pozwala to na wielokrotne uruchomienie tego samego scenariusza dla różnych wariantów danych:

| Testowany obszar | Przypadek             | Wprowadzana wartość   | Oczekiwane zachowanie         | Zastosowana technika |
| ---------------- | --------------------- | --------------------- | ----------------------------- | -------------------- |
| Nazwa portfela   | Typowa                | `Emerytura`           | Portfel utworzony             | Klasa poprawna       |
|                  | Polskie znaki         | `Zażółć gęślą jaźń`   | Portfel utworzony             | Klasa poprawna       |
|                  | Dokładna granica      | 30 × `A`              | Portfel utworzony             | Wartość graniczna    |
|                  | Przekroczenie granicy | 31 × `B`              | Komunikat błędu               | Wartość graniczna    |
|                  | Znak specjalny        | `Portfel#1`           | Komunikat błędu               | Klasa niepoprawna    |
|                  | Same spacje           | `   `                 | Przycisk pozostaje nieaktywny | Klasa niepoprawna    |
| Wpłata środków   | Pełna kwota           | `500`                 | Saldo wynosi 10 500,00 zł     | Klasa poprawna       |
|                  | Kwota z groszami      | `1234,56`             | Saldo wynosi 11 234,56 zł     | Format dziesiętny    |
| Wypłata środków  | Ponad dostępne saldo  | `20000`               | Wypłata zablokowana           | Klasa niepoprawna    |
|                  | O grosz za dużo       | `10000,01`            | Wypłata zablokowana           | Wartość graniczna    |
| Wyszukiwanie     | Spółka z USA          | `Apple` / `Microsoft` | Znaleziono AAPL / MSFT        | Dane na żywo         |

### 4.4. Automatyzacja przebiegu testów

Warstwa automatyzacji została zbudowana w prosty i samowystarczalny sposób:

- Moduł `tests/functional/lib/browser.mjs` steruje przeglądarką bezpośrednio poprzez protokół **Chrome DevTools Protocol (CDP)**, bez konieczności instalowania zewnętrznych bibliotek (środowisko Node 22+ posiada wbudowaną obsługę `WebSocket` oraz `fetch`). Każdy przebieg testowy uruchamia się na czystym, pustym profilu przeglądarki, dzięki czemu kolejne testy nie wpływają na siebie poprzez zapisane dane (np. w `localStorage` czy `IndexedDB`).
- Plik `tests/functional/scenarios.mjs` przechowuje kroki poszczególnych scenariuszy, natomiast `run.mjs` odpowiada za ich uruchomienie i wygenerowanie raportu.
- Podczas trwania każdego testu narzędzie zbiera wszystkie nieobsłużone wyjątki JavaScript, błędy wypisywane w konsoli (`console.error`) oraz informacje o każdym zapytaniu do API (adres, kod odpowiedzi i czas trwania). Wykrycie wyjątku podczas startu aplikacji automatycznie oznacza niezaliczenie scenariusza FT-01.
- Po zakończeniu testów w konsoli pojawia się czytelna tabela wyników, a w katalogu `results/` zapisywane są pliki `report.md`, `report.json` oraz zrzuty ekranu z zakończenia każdego przypadku. Jeśli choć jeden test zawiedzie, skrypt kończy działanie kodem błędu `1`.

Uruchomienie testów funkcjonalnych wymaga działającego frontendu oraz backendu w osobnych terminalach:

```bash
npx expo start --web --port 8082     # terminal 1: aplikacja webowa
cd backend && npm start              # terminal 2: serwer backendowy
npm run test:functional              # wykonanie wszystkich scenariuszy
npm run test:functional -- FT-03     # wykonanie tylko wybranego scenariusza
```

### 4.5. Stabilność testów (eliminacja błędów pozornych)

Pierwsze uruchomienia testów automatycznych w przeglądarce kończyły się czasem niepowodzeniem nie z winy samej aplikacji, lecz z powodu specyfiki działania przeglądarki i animacji (tzw. _flaky tests_). Każdą taką przyczynę przeanalizowaliśmy i wyeliminowaliśmy:

| Objaw problemu                                                | Wykryta przyczyna                                                                                         | Zastosowane rozwiązanie                                                                                                      |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Napis „10 500,00 zł” nie był odnajdywany na stronie           | Funkcja `toLocaleString("pl-PL")` wstawia między cyfry twardą spację (znak U+00A0) zamiast zwykłej spacji | Normalizacja białych znaków w tekście strony przed porównaniem                                                               |
| Kliknięcie zaraz po załadowaniu ekranu nie wywoływało reakcji | Biblioteka React nie zdążyła jeszcze podpiąć obsługi zdarzeń do wyrenderowanego przycisku                 | Funkcja `clickUntil`, która ponawia kliknięcie do momentu pojawienia się oczekiwanego efektu (liczba prób trafia do raportu) |
| Kliknięcie nie trafiało w przycisk na wysuwanym panelu        | Przycisk w trakcie wysuwania arkusza był jeszcze w ruchu (animacja)                                       | Wstrzymanie kliknięcia do chwili, aż pozycja elementu na ekranie przestanie się zmieniać                                     |
| Nagłówek sekcji nie był dopasowywany                          | Styl CSS `text-transform: uppercase` zmieniał wizualnie wielkość liter                                    | Porównywanie tekstów bez rozróżniania wielkości liter                                                                        |

Po wprowadzeniu tych usprawnień cały zestaw testów przeszedł pomyślnie **dwa razy z rzędu bez ani jednego błędu**.

### 4.6. Wyniki i błędy wykryte w aplikacji

| Przebieg testów              | Przypadki zaliczone | Przypadki niezaliczone |
| ---------------------------- | ------------------: | ---------------------: |
| Przed poprawkami w aplikacji |             16 / 19 |                      3 |
| Po wdrożeniu poprawek        |         **19 / 19** |                      0 |

Testy funkcjonalne wykryły **dwa rzeczywiste błędy w działaniu aplikacji**, które zostały od razu naprawione:

1. **Pasek boczny wyświetlał nieaktualne saldo konta** (scenariusz FT-04). Po wpłaceniu 500 zł sam portfel pokazywał już 10 500,00 zł, jednak sekcja „Konto” w pasku bocznym nadal wyświetlała 10 000,00 zł. Przyczyną było to, że komponent `SidebarTabBar` odczytywał saldo z bazy tylko raz, przy pierwszym uruchomieniu. Po poprawce dane pobierane są z kontekstu `usePortfolios()`, który odświeża się automatycznie po każdej operacji.
2. **Instrument wybrany z wyszukiwarki nie otwierał się w prawym panelu** (scenariusz FT-07 w widoku desktopowym). Po kliknięciu spółki AAPL w wynikach wyszukiwania prawy panel nadal wyświetlał prośbę o wybór instrumentu, jeśli dana spółka nie znajdowała się na aktualnie otwartej liście rynkowej. Naprawiono to poprzez zapamiętanie wyboru z wyszukiwarki w stanie `searchPick` w pliku `market.tsx`.

Dodatkowo zaobserwowaliśmy drobną niespójność w formularzu: pole wpisywania nazwy portfela pozwala na wpisanie 40 znaków, podczas gdy walidacja akceptuje maksymalnie 30 znaków, przez co użytkownik dowiaduje się o błędzie dopiero po próbie zatwierdzenia formularza.

---

## 5. Testy wydajnościowe

### 5.1. Kryteria wydajności

Przed przystąpieniem do pomiarów ustaliliśmy jasne progi akceptacji, opierając się na standardach branżowych (Core Web Vitals) oraz komforcie pracy użytkownika w aplikacji symulacyjnej:

| Obszar                     | Mierzony parametr                       | Wymagane kryterium                      | Uzasadnienie wyboru progu                                                                                     |
| -------------------------- | --------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| API bez pamięci podręcznej | Czas odpowiedzi (p95)                   | ≤ 2000 ms                               | Pobieranie danych z serwisu zewnętrznego; powyżej 2 sekund użytkownik ma wrażenie, że aplikacja się zawiesiła |
| API z pamięci podręcznej   | Czas odpowiedzi (p95)                   | ≤ 20 ms                                 | Odpowiedź z pamięci serwera powinna być dla użytkownika niezauważalna                                         |
| API pod dużym obciążeniem  | Czas p95 / przepustowość                | ≤ 100 ms / ≥ 500 żądań/s                | Symulacja 50 użytkowników korzystających z serwera jednocześnie                                               |
| Aplikacja web              | Pierwsze wyrenderowanie treści (FCP)    | ≤ 1800 ms                               | Próg uznawany za „dobry” według wytycznych Core Web Vitals                                                    |
| Aplikacja web              | Czas do wyświetlenia pulpitu z danymi   | ≤ 3000 ms                               | Czas oczekiwania na w pełni użyteczny ekran startowy                                                          |
| Aplikacja web              | Blokowanie wątku głównego               | ≤ 300 ms                                | Odpowiednik metryki Total Blocking Time (próg „dobry” wg Lighthouse)                                          |
| Aplikacja web              | Przełączenie zakładki                   | ≤ 500 ms                                | Płynna i naturalna reakcja interfejsu na kliknięcie                                                           |
| Paczka webowa              | Rozmiar kodu JS po kompresji gzip       | główny plik ≤ 1500 KB, całość ≤ 2500 KB | Akceptowalny czas pobrania aplikacji na wolniejszym łączu                                                     |
| Baza danych                | Zapis transakcji (p95)                  | ≤ 20 ms                                 | Natychmiastowa reakcja po kliknięciu przycisku „Kup”                                                          |
| Baza danych                | Odczyt 1000 wierszy (p95)               | ≤ 50 ms                                 | Sprawne ładowanie nawet bardzo długiej historii transakcji                                                    |
| Baza danych                | Rozliczenie sprzedaży 500 partii (FIFO) | ≤ 250 ms                                | Najbardziej złożony przypadek wyliczania zysku z wielu zakupów                                                |
| Silnik zleceń              | Przetworzenie 200 zleceń                | ≤ 3000 ms                               | Sprawdzanie oczekujących zleceń w tle bez obciążania urządzenia                                               |

Do oceny czasów odpowiedzi używamy **percentyli**: **p50** (mediana, czyli typowy przypadek w połowie prób) oraz **p95** (oznacza, że 95% wszystkich zapytań było szybszych od tej wartości - pokazuje więc niemal najgorszy przypadek). Średnia arytmetyczna bywa w takich pomiarach myląca, ponieważ pojedyncze, wyjątkowo wolne odpowiedzi potrafią ją mocno zawyżyć.

### 5.2. Rodzaje testów wydajnościowych

| Test                  | Polecenie             | Zakres pomiaru                                                                                                                                                                                                                                                                                          |
| --------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wydajność API         | `npm run perf:api`    | Serwer backendowy uruchomiony z prawdziwym połączeniem do Yahoo Finance: mierzy czasy bez pamięci podręcznej (5 prób z jej czyszczeniem) oraz z pamięcią podręczną (200 prób), porównuje zapytania zbiorcze z pojedynczymi oraz sprawdza obciążenie 50 równoczesnych klientów wysyłających po 100 żądań |
| Wydajność bazy danych | `npm run test:perf`   | Baza SQLite w pamięci wykonująca prawdziwe zapytania z `database.ts` oraz `orders.ts` z użyciem precyzyjnego zegara `perf_hooks` (standardowy zegar `jest-expo` ma dokładność ograniczoną do 1 ms)                                                                                                      |
| Rozmiar paczki web    | `npm run perf:bundle` | Buduje wersję produkcyjną (`expo export`) i sprawdza rozmiar plików JavaScript przed kompresją oraz po kompresji gzip i Brotli                                                                                                                                                                          |
| Czas startu aplikacji | `npm run perf:web`    | Serwuje skompresowaną paczkę produkcyjną i wykonuje 5 tzw. zimnych startów w nowym profilu przeglądarki: mierzy FCP, czas do pojawienia się danych na pulpicie, blokowanie wątku, liczbę zapytań API oraz czas przełączenia zakładki                                                                    |

### 5.3. Uzyskane wyniki

**Backend API** (pomiary z prawdziwym Yahoo Finance, wartości podane w milisekundach):

| Endpoint                          | Bez cache p50 | Bez cache p95 | Z cache p50 | Z cache p95 | Przyspieszenie |
| --------------------------------- | ------------: | ------------: | ----------: | ----------: | -------------: |
| Świece PKO (interwał 1d, 30 dni)  |          21,4 |         169,7 |        0,74 |        1,87 |            ×29 |
| Świece AAPL (interwał 1h, 7 dni)  |          22,8 |          71,5 |        1,14 |        2,11 |            ×20 |
| Notowanie pojedyncze AAPL         |          20,7 |         449,8 |        0,44 |        0,97 |            ×47 |
| Dane finansowe AAPL               |          25,3 |         103,3 |        0,33 |        0,40 |            ×77 |
| Trendy rynkowe (zyskujące spółki) |          20,7 |          94,3 |        0,33 |        0,53 |            ×63 |
| Wiadomości ze świata (newsy)      |         191,8 |         719,0 |        0,36 |        0,44 |           ×533 |

W teście obciążeniowym (50 równoczesnych klientów, łącznie 5000 żądań z wykorzystaniem pamięci podręcznej) serwer osiągnął przepustowość **3023 żądań na sekundę**, przy czasie p95 wynoszącym 21,9 ms, p99 równym 35,8 ms oraz zerowej liczbie błędów (kryterium spełnione OK).

**Baza danych:**

| Badana operacja                              | Zmierzony wynik                                                    | Status kryterium |
| -------------------------------------------- | ------------------------------------------------------------------ | ---------------- |
| Zapis 1000 transakcji kupna                  | p95 = 0,19 ms (pierwsze 100: 0,20 ms, ostatnie 100: 0,18 ms)       | OK               |
| Odczyt 1000 pozycji / 1000 transakcji        | p95 = 3,8 ms / 5,1 ms                                              | OK               |
| Sprzedaż metodą FIFO (10 / 100 / 500 partii) | 0,5 ms / 1,9 ms / 7,5 ms (około 0,02 ms na partię, wzrost liniowy) | OK               |
| Przetworzenie 200 zleceń oczekujących        | 87,7 ms (0,44 ms na pojedyncze zlecenie)                           | OK               |

**Rozmiar paczki webowej:** cały kod JavaScript zajmuje 903 KB po kompresji gzip (720 KB w formacie Brotli), z czego główny plik startowy ma 470 KB gzip - wynik bezpiecznie mieści się w limicie (OK).

**Start aplikacji w przeglądarce** (paczka produkcyjna, mediana z 5 uruchomień):

| Mierzony wskaźnik                    | Przed optymalizacją | Po optymalizacji | Status kryterium  |
| ------------------------------------ | ------------------: | ---------------: | ----------------- |
| Pierwsze wyrenderowanie treści (FCP) |              764 ms |           772 ms | OK (≤ 1800 ms)    |
| Pulpit z załadowanymi danymi         |             1132 ms |          1161 ms | OK (≤ 3000 ms)    |
| Blokowanie wątku głównego            |              338 ms |           350 ms | FAILED (> 300 ms) |
| Przełączenie na zakładkę „Rynek”     |              324 ms |           322 ms | OK (≤ 500 ms)     |
| **Liczba żądań API przy starcie**    |              **12** |            **7** | -                 |

### 5.4. Wnioski z analizy wydajności

- **Wąskim gardłem backendu jest zewnętrzny serwis Yahoo Finance**, a nie nasz własny kod. Odpowiedź z pamięci podręcznej serwera trwa poniżej 1,2 ms, co oznacza, że niemal cały czas oczekiwania (od 20 ms do ponad 0,7 s) wynika z komunikacji z Yahoo. Zastosowanie pamięci podręcznej przyspiesza powtórne zapytania od 20 do nawet 533 razy; najwięcej zyskują wiadomości rynkowe, ponieważ bez cache wymagają pobrania i odfiltrowania kilku osobnych kanałów RSS.
- **Duża rozpiętość między p50 a p95 bez pamięci podręcznej** (przykładowo dla notowania AAPL to 21 ms wobec 450 ms) pokazuje naturalną zmienność czasu odpowiedzi po stronie Yahoo Finance. Mimo tych wahań przyjęte kryterium 2000 ms spełnione jest z dużym zapasem.
- **Baza danych skaluje się liniowo**: czas zapisu nowej transakcji nie rośnie wraz z zapełnianiem bazy (setna i tysięczna transakcja zapisują się w niemal identycznym czasie), a rozliczanie sprzedaży metodą FIFO kosztuje stałe około 0,02 ms na każdą kolejną partię.
- **Blokowanie wątku głównego (350 ms) nieznacznie przekracza założony próg 300 ms.** Wynika to z faktu, że zaraz po uruchomieniu aplikacji przeglądarka musi wykonać główną paczkę JavaScript oraz narysować pierwszy widok pulpitu wraz z wykresami.
- **Przełączenie na nową zakładkę** w wersji produkcyjnej trwa dłużej (322 ms) niż w trybie deweloperskim (95 ms), ponieważ w produkcji kod kolejnego ekranu pobierany jest z serwera dopiero w momencie pierwszego wejścia (tzw. _lazy loading_). Jest to świadomy kompromis: zmniejszamy rozmiar początkowej paczki startowej kosztem ułamka sekundy przy pierwszym otwarciu kolejnej zakładki.

### 5.5. Przeprowadzona optymalizacja

**Zidentyfikowany problem:** Analiza ruchu sieciowego przy starcie aplikacji wykazała, że funkcja `preloadMarketData` pobierała notowania instrumentów widocznych na pulpicie **osobnym żądaniem dla każdego instrumentu** (`GET /quote-details` powtarzane wielokrotnie), mimo że nasz serwer posiadał już endpoint do zapytań zbiorczych.

**Wprowadzona zmiana:** Funkcję `preloadMarketData` zmodyfikowano tak, aby pobierała wszystkie potrzebne notowania jednym wspólnym zapytaniem `POST /api/instruments/quotes` (poprzez funkcję `getStockQuotesBatch`).

**Osiągnięty efekt:**

| Mierzona wielkość                           |             Przed zmianą |                 Po zmianie |
| ------------------------------------------- | -----------------------: | -------------------------: |
| Liczba żądań API przy starcie               |                       12 |                   7 (−42%) |
| Pobranie 6 notowań (mediana p50, bez cache) | 42 ms (6 osobnych żądań) | 20 ms (1 żądanie zbiorcze) |

Sam czas wyświetlenia pulpitu dla użytkownika zmienił się w granicach błędu statystycznego, ponieważ przeglądarka wcześniej wysyłała te zapytania równolegle. Główną korzyścią jest jednak wyraźne odciążenie naszego serwera, mniejsze zużycie limitu zapytań do Yahoo Finance oraz mniejsza liczba równoczesnych połączeń na urządzeniach mobilnych. Poprawność tej zmiany zabezpiecza opisany wcześniej test regresyjny (rozdział 3.5).

**Dalsze rekomendacje rozwojowe** (jeszcze niewdrożone):

- usunięcie pomocniczej trasy testowej `database-test` z produkcyjnej paczki aplikacji (pozwoli zaoszczędzić 6 KB po kompresji gzip);
- opóźnienie rysowania wykresów na pulpicie do pierwszej wolnej klatki obrazu, aby obniżyć blokowanie wątku głównego przy starcie;
- wcześniejsze doczytanie kodu zakładki „Rynek” w tle, gdy użytkownik przegląda pulpit (_prefetch_), dzięki czemu pierwsze przejście między ekranami będzie równie szybkie jak w wersji deweloperskiej.

---

## 6. Debugowanie

### 6.1. Schemat diagnozowania błędów

Każdy problem wykryty w trakcie prac nad projektem był rozwiązywany według jednolitego, pięcioetapowego schematu:

1. **Odtworzenie błędu** - najlepiej za pomocą automatycznego testu, który na początku nie przechodzi (dzięki temu mamy jednoznaczne potwierdzenie, kiedy problem zostanie rozwiązany).
2. **Zebranie danych diagnostycznych** - przegląd logów serwera, śladów wykonania, zapytań sieciowych oraz zrzutów ekranu.
3. **Postawienie hipotezy i jej weryfikacja** - zawężanie miejsca występowania błędu poprzez punkty przerwania (breakpointy), dodatkowe logi lub czasowe wyłączanie fragmentów kodu.
4. **Usunięcie rzeczywistej przyczyny**, a nie tylko maskowanie widocznych objawów.
5. **Pozostawienie testu regresyjnego** - test przygotowany w pierwszym kroku zostaje w repozytorium na stałe, aby błąd nigdy nie wrócił.

### 6.2. Logowanie zdarzeń na backendzie

Serwer korzysta z własnego, uporządkowanego mechanizmu logowania z podziałem na poziomy ważności (`backend/logger.js`), zamiast rozproszonych wywołań `console.log`. Poziom szczegółowości wybiera się zmienną środowiskową `LOG_LEVEL`:

| Poziom   | Zakres rejestrowanych informacji                                                                           |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| `silent` | Brak jakichkolwiek komunikatów (poziom domyślny podczas uruchamiania testów)                               |
| `error`  | Błędy usług zewnętrznych oraz odpowiedzi serwera z kodem `5xx`                                             |
| `warn`   | Powyższe oraz ostrzeżenia i błędy klienta z kodem `4xx`                                                    |
| `info`   | Powyższe oraz komunikaty o uruchomieniu serwera (poziom domyślny w pracy)                                  |
| `debug`  | Powyższe oraz szczegóły każdego żądania: czas obsługi, trafienia w pamięć podręczną i normalizacja symboli |

Uruchomienie serwera z pełnymi logami diagnostycznymi oraz przykładowy zapis z konsoli:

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

### 6.3. Śledzenie i korelacja żądań

Warstwa pośrednicząca `requestTracing` na serwerze nadaje każdemu przychodzącemu żądaniu unikalny identyfikator, a następnie:

- odsyła ten identyfikator z powrotem do aplikacji w nagłówku **`X-Request-Id`** (akceptuje także poprawny identyfikator przesłany przez klienta, odrzucając przy tym wartości mogące służyć do wstrzyknięcia fałszywych linii do logów);
- dopisuje identyfikator w nawiasie kwadratowym do **każdej linii logu** powiązanej z danym żądaniem (widoczne wyżej `[51f435fc]`);
- dołącza do odpowiedzi nagłówek **`Server-Timing: app;dur=73.3`**, który informuje przeglądarkę o dokładnym czasie pracy samego serwera (widoczne w narzędziach deweloperskich w zakładce _Network → Timing_).

Dzięki temu powiązaniu, widząc w przeglądarce wolne lub błędne zapytanie, można w kilka sekund odnaleźć dokładnie odpowiadające mu wpisy w logach backendu i natychmiast ustalić, czy opóźnienie powstało na serwerze, czy po stronie sieci.

### 6.4. Nagrywanie śladów wykonania aplikacji

Polecenie `npm run debug:trace [ścieżka]` (`tests/debug/trace.mjs`) uruchamia aplikację w przeglądarce bezokienkowej i zapisuje w jednym momencie kompletny zestaw danych diagnostycznych:

| Plik w `tests/debug/results/` | Co zawiera                                                                                                                                     | Jak go otworzyć i analizować                                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `trace.json`                  | Pełny ślad wydajnościowy: oś czasu, wywołania funkcji JS, profil procesora oraz rysowanie interfejsu (około 80 tys. zdarzeń dla samego startu) | Narzędzia deweloperskie Chrome → zakładka _Performance_ → „Load profile…” lub serwis [ui.perfetto.dev](https://ui.perfetto.dev) |
| `console.log`                 | Wszystkie komunikaty i błędy konsoli wraz z czasem od otwarcia strony oraz nazwą funkcji, która je wywołała                                    | Dowolny edytor tekstu lub polecenie `grep`                                                                                      |
| `network.md`                  | Zestawienie żądań do API: czas całkowity, czas pracy serwera (`Server-Timing`), narzut sieci i przeglądarki oraz `X-Request-Id`                | Czytelna tabela; identyfikator pozwala łatwo odnaleźć wpis w logach backendu                                                    |

Przykładowy fragment wygenerowanej tabeli `network.md` podczas uruchamiania aplikacji:

| Ścieżka zapytania                  | Czas razem [ms] | Praca serwera [ms] | Sieć i przeglądarka [ms] | X-Request-Id |
| ---------------------------------- | --------------: | -----------------: | -----------------------: | ------------ |
| `POST /api/guest`                  |              40 |               18,4 |                       22 | `5b8082c6`   |
| `POST /api/instruments/quotes`     |             591 |              586,6 |                        4 | `b57ddc4d`   |
| `GET /api/trends?category=gainers` |             627 |              591,4 |                       36 | `7fb9b9b1`   |
| `GET /api/candles?symbol=TRLN…`    |              86 |               73,3 |                       13 | `51f435fc`   |

Analiza tej tabeli od razu pokazuje, że najdłuższe zapytania startowe (notowania i trendy trwające około 0,6 s) spędzają niemal cały swój czas na serwerze, czekając na odpowiedź z Yahoo Finance. Oznacza to, że przyspieszyć może je wyłącznie pamięć podręczna, a nie zmiany w samej aplikacji.

Przykładowy fragment pliku `console.log`:

```text
+1962 ms WARNING Animated: `useNativeDriver` is not supported because the native animated module is missing. … - shouldUseNativeDriver (…entry.bundle:58085:17)
+2018 ms LOG Generowanie nowego anonimowego ID urządzenia: d642b79b-… - requestToken (…entry.bundle:174142:17)
+2144 ms LOG Pobieranie świec: TRLN (NMS) - fetchStockCandlesFromApi (…entry.bundle:174475:15)
```

Narzędzie automatycznie pomija wewnętrzne ramki nakładki Expo opakowującej `console.*`, dzięki czemu przy każdym komunikacie od razu widać właściwą funkcję z naszego kodu.

### 6.5. Narzędzia do debugowania aplikacji (Expo / React Native)

| Narzędzie                      | Sposób uruchomienia                                                                        | Zastosowanie w projekcie                                                                                                                                   |
| ------------------------------ | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **React Native DevTools**      | Klawisz `j` w terminalu `npx expo start` lub opcja „Open DevTools” w menu deweloperskim    | Konsola błędów, zatrzymywanie kodu (breakpointy, `debugger;`), podgląd żądań sieciowych, migawki pamięci, drzewo komponentów React oraz profiler JS        |
| **Menu deweloperskie**         | Klawisz `m` w terminalu, potrząśnięcie telefonem, Ctrl/Cmd + M (Android) lub Cmd + D (iOS) | Szybkie przeładowanie aplikacji, monitor płynności (FPS), inspektor elementów oraz Fast Refresh                                                            |
| **LogBox**                     | Uruchamia się automatycznie                                                                | _Redbox_ sygnalizuje błąd krytyczny zatrzymujący działanie aplikacji; _yellowbox_ pokazuje ostrzeżenia (`console.warn`), które warto usunąć przed wydaniem |
| **DevTools przeglądarki**      | Klawisz F12 w wersji webowej                                                               | Pełny odpowiednik powyższych narzędzi dla `react-native-web` wraz z zakładkami _Performance_ oraz _Application_ (podgląd `IndexedDB` i `localStorage`)     |
| **Expo Tools (VS Code)**       | Rozszerzenie edytora, polecenie „Expo: Debug …”                                            | Stawianie breakpointów bezpośrednio w edytorze kodu (narzędzie w wersji alfa - bardziej stabilne jest React Native DevTools)                               |
| **Logi natywne systemu**       | Polecenie `adb logcat` (Android) lub aplikacja Console (macOS)                             | Diagnozowanie błędów po stronie natywnych modułów (np. `expo-secure-store`, biometria)                                                                     |
| **Lokalna wersja produkcyjna** | `npx expo start --no-dev --minify`                                                         | Wykrywanie błędów ujawniających się dopiero po minifikacji i optymalizacji kodu                                                                            |

### 6.6. Przykłady zdiagnozowanych błędów z projektu

| Napotkany problem                                          | Jak został wykryty                                                                        | Ustalona przyczyna                                                                                                                                             | Wdrożona poprawka                                                                       |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Nieaktualne saldo w pasku bocznym                          | Test funkcjonalny FT-04 oraz zrzut ekranu pokazujący dwie różne kwoty                     | Komponent odczytywał saldo z bazy tylko jeden raz przy pierwszym wyświetleniu                                                                                  | Przełączenie odczytu na współdzielony kontekst `usePortfolios()`                        |
| Wybrany wynik wyszukiwania nie otwierał się w panelu       | Test FT-07 oraz analiza stanu pliku `market.tsx` w DevTools (_Components_)                | Panel szukał instrumentu wyłącznie na liście z aktualnie otwartej zakładki rynku                                                                               | Zapamiętywanie wyboru z wyszukiwarki w dedykowanym stanie `searchPick`                  |
| **Pełny token JWT trafiał do logów backendu**              | Przegląd logów podczas pisania testów integracyjnych                                      | Wywołanie `console.log` wypisywało cały token w `POST /api/guest` - każdy z dostępem do logów mógł przejąć sesję                                               | Zastąpienie pełnego tokenu jego skrótem (`maskToken`) i dodanie testu pilnującego logów |
| Nadmiarowe żądania sieciowe przy starcie                   | Zestawienie zapytań API wygenerowane przez test wydajnościowy                             | Aplikacja wysyłała osobne żądanie o notowanie dla każdego instrumentu na pulpicie                                                                              | Wprowadzenie jednego zapytania zbiorczego (rozdział 5.5)                                |
| Backend zgłaszał gotowość do pracy, mimo że nie odpowiadał | Aplikacja nie mogła połączyć się z serwerem, choć w terminalu widniał komunikat o starcie | Port 3000 był już zajęty przez starszy proces `node`; stary kod ignorował błąd `EADDRINUSE` przekazywany przez Express 5 i mimo to wypisywał „Backend działa…” | Serwer jawnie loguje błąd uruchomienia i kończy pracę kodem błędu `1`                   |

### 6.7. Dobre praktyki logowania

Na podstawie doświadczeń z projektu przyjęliśmy cztery proste zasady rejestrowania zdarzeń:

- Logujemy **konkretne zdarzenia i decyzje programu** (na przykład trafienie w pamięć podręczną lub normalizację symbolu), a nie całe obszerne obiekty danych.
- **Nigdy nie zapisujemy w logach danych poufnych** (tokenów, haseł, kluczy) - w razie potrzeby diagnostycznych wypisujemy wyłącznie ich bezpieczny, zamaskowany skrót.
- Poziom `debug` rezerwujemy na szczegółową diagnostykę, natomiast `warn` i `error` na realne problemy, dzięki czemu w wersji produkcyjnej domyślny poziom `info` utrzymuje przejrzystość logów.
- Każda linia logu związana z obsługą zapytania zawiera jego unikalny identyfikator, co pozwala łatwo odtworzyć przebieg jednego żądania pośród wielu operacji wykonywanych równolegle.

---

## 7. Przegląd narzędzi i zasady ich doboru

### 7.1. Kryteria wyboru

Wybierając narzędzia do testowania i analizy dynamicznej, kierowaliśmy się sześcioma praktycznymi kryteriami:

1. **Pełna zgodność z Expo SDK 58 i React Native** - wiele popularnych narzędzi do testowania interfejsu nie nadąża za szybkimi zmianami w kolejnych wydaniach Expo.
2. **Niski koszt utrzymania** - każda dodatkowa biblioteka to potencjalne konflikty wersji przy aktualizacjach, dlatego preferujemy rozwiązania już obecne w projekcie lub wbudowane bezpośrednio w Node.js.
3. **Bezproblemowe działanie w CI** - wszystkie narzędzia muszą działać powtarzalnie na systemach Ubuntu, macOS i Windows bez skomplikowanej konfiguracji.
4. **Szybkość informacji zwrotnej** - podstawowy zestaw testów uruchamiany przy każdej zmianie w kodzie powinien trwać sekundy, a nie minuty.
5. **Realizm testów** - narzędzie powinno weryfikować to, co naprawdę dzieje się w systemie (rzeczywiste zapytania HTTP, prawdziwy silnik SQL oraz realna przeglądarka).
6. **Przystępność dla zespołu** - próg wejścia powinien być na tyle niski, aby każdy członek zespołu mógł łatwo uruchamiać i dopisywać testy.

### 7.2. Wybrane narzędzia i uzasadnienie wyboru

| Obszar zastosowania              | Wybrane narzędzie                      | Uzasadnienie wyboru                                                                                                                                                                           |
| -------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Testy jednostkowe                | Jest (`jest-expo`)                     | Oficjalne wsparcie ze strony Expo (`jest-expo` poprawnie obsługuje moduły natywne); alternatywy takie jak Vitest są szybkie, ale nie posiadają gotowej konfiguracji dla React Native          |
| Baza danych w testach            | `node:sqlite`                          | Pozwala wykonywać prawdziwe zapytania SQL bez instalowania dodatkowych paczek (moduł wbudowany w Node.js)                                                                                     |
| Testy integracyjne HTTP          | `fetch` + losowy port                  | Rozwiązanie wbudowane w Node.js, które testuje uruchomiony serwer dokładnie tak, jak robi to prawdziwy klient                                                                                 |
| Testy funkcjonalne (web)         | Własny klient CDP                      | Brak zewnętrznych zależności (około 400 wierszy kodu), wykorzystuje zainstalowaną przeglądarkę Edge lub Chrome; Playwright byłby wygodniejszy przy znacznie większej liczbie scenariuszy      |
| Testy funkcjonalne (mobile)      | Testy ręczne                           | Narzędzia automatyczne wymagają budowania natywnych wersji aplikacji i utrzymywania emulatorów w CI; funkcje typowo mobilne (np. biometria, `SecureStore`) weryfikujemy ręcznie na urządzeniu |
| Wydajność API                    | Własny skrypt Node                     | Obliczanie percentyli i testy obciążenia mieszczą się w ~280 wierszach, a uruchomienie backendu w tym samym procesie pozwala czyścić pamięć podręczną między próbami                          |
| Wydajność aplikacji web          | CDP                                    | Narzędzia ogólne (np. Lighthouse) nie potrafią zmierzyć momentów specyficznych dla naszej aplikacji, takich jak załadowanie danych pulpitu czy czas przełączania zakładek                     |
| Pomiar rozmiaru paczki           | `expo export` + zlib                   | Szybkie sprawdzenie rozmiarów po kompresji gzip i Brotli bez dodatkowych narzędzi                                                                                                             |
| Debugowanie aplikacji            | React Native DevTools                  | Narzędzie wbudowane bezpośrednio w Expo CLI i bardzo stabilne; alternatywy takie jak Expo Tools są w fazie alfa, a Radon IDE jest rozwiązaniem płatnym                                        |
| Logowanie na backendzie          | Własny logger                          | Proste rozwiązanie (~170 wierszy) bez zewnętrznych zależności; przy dużym ruchu produkcyjnym warto rozważyć przejście na `pino`                                                               |
| Monitorowanie błędów w produkcji | Rekomendacja na przyszłość             | Warto wdrożyć przed publikacją aplikacji w sklepach (np. Sentry lub BugSnag — oba rozwiązania posiadają oficjalne poradniki integracji z Expo)                                                |
| Pokrycie kodu                    | Istanbul (wbudowany w Jest)            | Działa od razu przez flagę `jest --coverage`, bez dodatkowej konfiguracji                                                                                                                     |
| Analiza statyczna                | ESLint, TypeScript, expo-doctor, Trivy | Uruchamiane automatycznie w CI przy każdej propozycji zmian                                                                                                                                   |

### 7.3. Ograniczenia przyjętego podejścia

- Automatyczne testy funkcjonalne obejmują obecnie **wersję webową aplikacji**. Zachowania ściśle powiązane ze sprzętem mobilnym (logowanie biometryczne, `SecureStore`, gesty ekranowe czy klawiatura systemowa) weryfikowane są ręcznie na fizycznych urządzeniach.
- Testy korzystające z danych giełdowych na żywo (scenariusz FT-06 oraz `perf:api`) są uzależnione od dostępności serwerów Yahoo Finance - w przypadku ich czasowej awarii testy te mogą nie przejść z przyczyn niezależnych od naszego kodu.
- Pomiary wydajności wersji webowej wykonano na komputerze programistycznym; na słabszych urządzeniach mobilnych czasy będą naturalnie dłuższe, dlatego przyjęte kryteria akceptacji zakładają odpowiedni zapas bezpieczeństwa.

---

## 8. Podsumowanie

Przeprowadzona analiza dynamiczna potwierdziła stabilne działanie kluczowych mechanizmów aplikacji oraz pozwoliła wykryć i wyeliminować istotne błędy jeszcze przed udostępnieniem oprogramowania użytkownikom.

| Rodzaj analizy          | Uzyskany wynik                                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Testy jednostkowe       | 322 testy, wszystkie zaliczone; pokrycie instrukcji na poziomie 72%                                                     |
| Testy integracyjne      | 53 testy, wszystkie zaliczone                                                                                           |
| Testy funkcjonalne      | 19 / 19 przypadków zaliczonych (przed poprawkami aplikacji: 16 / 19)                                                    |
| Testy wydajnościowe     | Wszystkie kryteria spełnione poza jednym: blokowanie wątku głównego przy starcie web (350 ms wobec progu 300 ms)        |
| Narzędzia diagnostyczne | Uporządkowany logger z poziomami, korelacja żądań między klientem a serwerem oraz nagrywanie śladów wykonania przez CDP |

**Najważniejsze błędy wykryte i naprawione dzięki analizie dynamicznej:**

1. Nieaktualne saldo konta wyświetlane w pasku bocznym po dokonaniu wpłaty na portfel.
2. Brak otwierania szczegółów instrumentu w prawym panelu po wybraniu go z wyszukiwarki (w widoku desktopowym).
3. Zapisywanie pełnego tokenu JWT w logach serwera backendowego (poprawiono na bezpieczne maskowanie).
4. Wysyłanie nadmiarowych, pojedynczych zapytań o notowania przy starcie aplikacji (zredukowano liczbę żądań z 12 do 7).
5. Wypisywanie przez serwer komunikatu o poprawnym uruchomieniu nawet wtedy, gdy port sieciowy był już zajęty przez inny proces.

---

## 9. Dodatek: polecenia

Poniższa tabela zbiera wszystkie polecenia służące do uruchamiania testów, pomiarów wydajności oraz narzędzi diagnostycznych:

| Polecenie                                  | Przeznaczenie                                                           | Wymagania do uruchomienia                                              |
| ------------------------------------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `npm test`                                 | Wszystkie testy jednostkowe i integracyjne                              | Brak dodatkowych wymagań                                               |
| `npm run test:coverage`                    | Testy jednostkowe i integracyjne wraz z raportem pokrycia (`coverage/`) | Brak dodatkowych wymagań                                               |
| `npm run test:backend`                     | Wyłącznie testy serwera backendowego                                    | Brak dodatkowych wymagań                                               |
| `npm run test:functional [ID…]`            | Testy funkcjonalne w przeglądarce                                       | Uruchomiony frontend (`npx expo start --web --port 8082`) oraz backend |
| `npm run test:perf`                        | Testy wydajności bazy danych                                            | Brak dodatkowych wymagań                                               |
| `npm run perf:api`                         | Testy wydajności API                                                    | Dostęp do internetu (Yahoo Finance)                                    |
| `npm run perf:bundle`                      | Pomiar rozmiaru produkcyjnej paczki webowej                             | Brak dodatkowych wymagań                                               |
| `npm run perf:web`                         | Pomiar czasu startu wersji produkcyjnej w przeglądarce                  | Uruchomiony backend                                                    |
| `npm run debug:trace [ścieżka]`            | Nagranie śladu wykonania, logów konsoli oraz żądań sieciowych           | Uruchomiony frontend i backend                                         |
| `LOG_LEVEL=debug npm start` (w `backend/`) | Uruchomienie backendu ze szczegółowym logowaniem zdarzeń                | Brak dodatkowych wymagań                                               |
| `npm run lint`, `npm run typecheck`        | Analiza statyczna kodu i kontrola typów                                 | Brak dodatkowych wymagań                                               |

Dodatkowe zmienne środowiskowe obsługiwane przez narzędzia testowe i diagnostyczne: `APP_URL` (domyślnie `http://localhost:8082`), `API_URL` (domyślnie `http://localhost:3000`) oraz `BROWSER_PATH` (ręczna ścieżka do przeglądarki Edge lub Chrome, jeśli nie zostanie wykryta automatycznie).
