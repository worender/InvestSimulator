# Architektura aplikacji

> [← Powrót do README](../README.md) · [Baza danych](dokumentacja_bazy_danych.md) · [API Yahoo Finance](dokumentacja_api_yahoo_finance.md) · [Logowanie](dokumentacja_logowania.md) · [Dynamiczna analiza](dynamiczna_analiza_oprogramowania.md) · [Studium przypadków](studium_przypadkow_invest_simulator.md) · [TypeDoc](../docs/index.html)

Dokument opisuje, z jakich części składa się InvestSimulator, jak przepływają
między nimi dane i gdzie szukać kodu. Szczegóły funkcji i typów są w
dokumentacji technicznej generowanej przez TypeDoc (`npm run docs`, wynik w
`docs/`), a baza danych, logowanie i API Yahoo Finance mają osobne dokumenty w
tym katalogu.

## Przegląd

```mermaid
flowchart LR
  subgraph Urządzenie["Aplikacja (Expo / React Native, telefon lub przeglądarka)"]
    UI["Ekrany i komponenty<br/>src/app, src/components"]
    CTX["Konteksty React<br/>theme, PortfolioProvider, …"]
    LOGIC["Logika handlu<br/>src/trading, pricing, currency, bonds"]
    DB[("SQLite<br/>src/database")]
    API["Klient REST<br/>src/api"]
  end
  BE["Backend Express<br/>backend/server.js"]
  YF["Yahoo Finance<br/>(yahoo-finance2, RSS)"]

  UI --> CTX
  CTX --> LOGIC
  CTX --> DB
  CTX --> API
  API -- "HTTP + JWT" --> BE
  BE --> YF
```

Aplikacja działa w dwóch procesach:

- **Aplikacja kliencka** (`src/`) — Expo SDK 58, React Native 0.88,
  `react-native-web`. Całe konto użytkownika (portfele, pozycje, transakcje,
  zlecenia, ustawienia) jest przechowywane **lokalnie** w SQLite. Nie ma
  synchronizacji między urządzeniami.
- **Backend** (`backend/`) — Express 5. Pośredniczy w pobieraniu danych
  rynkowych z Yahoo Finance, buforuje je w pamięci i chroni dostęp tokenem JWT.
  Backend nie przechowuje danych użytkowników.

## Struktura katalogów

| Katalog / plik    | Zawartość                                                                                                                                                                                                                                 |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`        | Ekrany Expo Router. `_layout.tsx` składa dostawców kontekstu; `(tabs)/` to zakładki: pulpit (`index`), rynek (`market`), portfel (`portfolio`), ustawienia (`settings`), informacje (`about`). `database-test.tsx` to ekran deweloperski. |
| `src/components/` | Komponenty UI: karty instrumentów, wykresy, panel transakcji, arkusze i modale. `settings/` — ekrany ustawień, logowania i zarządzania kontem.                                                                                            |
| `src/portfolio/`  | Model portfela: typy widoku (`types.ts`), filary (`pillars.ts`), kontekst `PortfolioProvider` i dane wykresu historii (`portfolioSnapshotChart.ts`).                                                                                      |
| `src/trading/`    | Czyste funkcje handlu: dźwignia, finansowanie, likwidacja (bieżąca i wsteczna), podatek, godziny sesji, obliczenia zleceń.                                                                                                                |
| `src/database/`   | SQLite (`database.ts`), zlecenia (`orders.ts`), walidacja danych, hasła kont, aktywne konto, blokada bazy na webie, artykuły edukacyjne.                                                                                                  |
| `src/api/`        | Klient REST backendu (`marketService.ts`) i newsy (`newsService.ts`).                                                                                                                                                                     |
| `src/settings/`   | Logika ustawień: awatary, kolory akcentu, kategorie powiadomień.                                                                                                                                                                          |
| `src/*.ts(x)`     | Moduły wspólne: motyw i ustawienia (`theme.tsx`), waluty (`currency.ts`, `displayCurrency.ts`), koszty transakcji (`pricing.ts`), obligacje (`bonds.ts`), kategorie instrumentów, powiadomienia, hooki układu i nawigacji.                |
| `backend/`        | `server.js` (endpointy, cache, JWT), `newsQuality.js` (filtr newsów).                                                                                                                                                                     |
| `__tests__/`      | Testy jednostkowe leżą obok testowanego kodu.                                                                                                                                                                                             |

## Warstwy aplikacji klienckiej

### Dostawcy kontekstu

`src/app/_layout.tsx` opakowuje całą nawigację w dostawców, od zewnątrz:

1. `GestureHandlerRootView` — gesty (`react-native-gesture-handler`).
2. `ThemeProvider` (`src/theme.tsx`) — motyw i kolory, **aktywne konto i stan
   logowania**, kursy walut, ustawienia walut i powiadomień. Synchronizuje
   globalny stan `displayCurrency`, z którego korzystają funkcje formatujące
   kwoty poza Reactem.
3. `PortfolioProvider` (`src/portfolio/PortfolioProvider.tsx`) — portfele
   aktywnego konta (opis niżej).
4. `SavedArticlesProvider` — artykuły edukacyjne i zakładki.
5. `InteractionLockProvider`, `NavigationVisibilityProvider` — blokada ekranu
   pod modalem i chowanie paska zakładek.
6. `NotificationProvider` — wyświetla powiadomienia wysłane przez
   `notificationBus` (także z modułów spoza Reacta, np. z warstwy API).

Import `src/webIsolation.ts` w tym samym pliku wymusza w przeglądarce
izolację między źródłami, której `expo-sqlite` potrzebuje do działania.

### Portfel

`PortfolioProvider` jest centrum stanu inwestycji:

1. Przy pierwszym wczytaniu konta realizuje zlecenia oczekujące
   (`processPendingOrders` w `src/database/orders.ts`).
2. Wczytuje portfele, kategorie, pozycje (loty), transakcje i zlecenia z
   SQLite, a notowania z pamięci podręcznej `marketService`.
3. Buduje widok `Portfolio` → `PortfolioCategory` → `PortfolioAssetItem`:
   grupuje loty po symbolu, liczy średnią cenę, dźwignię, depozyt, koszt
   finansowania, cenę likwidacji i zysk; sumy przelicza na walutę portfela.
4. Zapisuje dzienny snapshot każdego portfela (historia wyniku na wykresie).
5. Odświeża dane przy zmianie notowań, co 2 minuty i po powrocie aplikacji
   na pierwszy plan.
6. Najczęściej co minutę sprawdza pozycje z dźwignią. Pobiera świece od
   otwarcia pozycji (`liquidationHistory.ts`) i likwiduje pozycję po cenie i w
   chwili, w której cena przebiła poziom likwidacji, także jeśli aplikacja
   była wtedy zamknięta.

Komponenty czytają ten stan hookiem `usePortfolios()`.

### Transakcje i zlecenia

Panel transakcji (`src/components/TradePanel.tsx`) tworzy zlecenie przez
`createOrder` (`src/database/orders.ts`):

- **Rynek otwarty** (`src/trading/marketHours.ts`) — zlecenie jest
  realizowane od razu po bieżącej cenie.
- **Rynek zamknięty** — zlecenie czeka na otwarcie sesji, a gotówka jest
  rezerwowana z zapasem na tolerancję ceny. Przy realizacji
  (`executeOrder`) cena pochodzi ze świecy otwarcia (`orderMath.ts`). Jeśli
  odchyli się ponad tolerancję, zlecenie jest anulowane, a rezerwacja
  zwracana.

Kwotę transakcji wyznaczają moduły:

- `pricing.ts` — spread zależny od waluty instrumentu i opłata za
  przewalutowanie;
- `currency.ts` — przeliczenie kursem;
- `trading/leverage.ts` — depozyt przy dźwigni;
- `trading/financing.ts` — odsetki od pożyczonej części;
- `trading/tax.ts` — podatek od zysku przy sprzedaży.

Obligacje skarbowe (`bonds.ts`) są wyceniane lokalnie z oprocentowania emisji
i nie mają opłat.

### Baza danych

`src/database/database.ts` otwiera plik `invest-simulator.db` przez
`expo-sqlite` i zakłada tabele (m.in. `users`, `wallet`, `category_assets`,
`positions`, `transactions`, `orders`, `portfolio_snapshots`, `settings`,
`api_cache`). Zapisy wieloetapowe wykonuje w transakcjach, a dane przed
zapisem sprawdza `checkSecurityParam.ts`. Na webie `dbLock.ts` dopuszcza do
bazy tylko jedną kartę przeglądarki. Hasła kont są przechowywane jako skróty
w `expo-secure-store` (`passwords.ts`), poza bazą. Pełny opis tabel:
[dokumentacja_bazy_danych.md](dokumentacja_bazy_danych.md).

### Dane rynkowe po stronie klienta

`src/api/marketService.ts`:

- wybiera adres backendu w kolejności: `EXPO_PUBLIC_API_URL`, adres serwera
  deweloperskiego Expo, `/api/config` na `localhost`;
- pobiera token gościa (`POST /api/guest`) i dołącza go jako
  `Authorization: Bearer`;
- buforuje odpowiedzi w pamięci i w tabeli `api_cache` z osobnym czasem
  ważności dla każdego rodzaju danych (np. notowania 2 min, świece 5 min).

Hooki z `src/quotes.ts` przerenderowują komponenty po każdej zmianie tej
pamięci.

## Backend

`backend/server.js` (Express 5):

- `POST /api/guest` wydaje token JWT ważny 7 dni dla identyfikatora
  urządzenia. Pozostałe endpointy `/api/*` (wyszukiwanie, notowania, świece,
  dane finansowe, wyniki, trendy, newsy) wymagają tego tokenu.
  `GET /api/config` zwraca adres serwera w sieci lokalnej, żeby telefon
  mógł go znaleźć.
- Dane pobiera z Yahoo Finance (`yahoo-finance2`, newsy z RSS filtrowane
  przez `newsQuality.js`) i buforuje w obiektach `Map` z czasem ważności.

Endpointy i ich parametry są opisane w komentarzu modułu `backend/server.js`
(widocznym w TypeDoc) oraz w
[dokumentacja_api_yahoo_finance.md](dokumentacja_api_yahoo_finance.md).

## Platformy

Ten sam kod działa na Androidzie, iOS i w przeglądarce. Różnice są
zamknięte w kilku miejscach:

- pliki `*.web.tsx` (np. `LoadingScreen.web.tsx`);
- warunki `Platform.OS === "web"`;
- `useLayoutMode` — układ mobilny, tabletowy lub desktopowy, na szerokim
  ekranie boczny pasek zakładek `SidebarTabBar`;
- `WebGlobalStyles.tsx` — style hover, fokusu i scrollbara;
- `secure-store` — na webie niedostępny, więc konta nie mają tam haseł;
- `webIsolation.ts` i `dbLock.ts` — warunki działania SQLite w
  przeglądarce.

## Testy i dokumentacja

- `npm test` — testy jednostkowe Jest (preset `jest-expo`).
- `npm run docs` — TypeDoc z komentarzy `/** … */`. Każdy moduł ma nagłówek z
  `@module`, a walidacja linków (`invalidLink`) zgłasza błędne odwołania
  `{@link}`.

> Logowanie backendu (`backend/logger.js`), podział testów na projekty Jest
> oraz testy funkcjonalne w przeglądarce (`tests/`) dochodzą w PR #123 —
> opisuje je dokument [dynamiczna_analiza_oprogramowania.md](dynamiczna_analiza_oprogramowania.md) z tego PR.
