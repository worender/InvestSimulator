# InvestSimulator – Studium przypadków i cykl życia aplikacji

> [← Powrót do README](../README.md#6-napotkane-problemy---studium-przypadku) · [Architektura](architektura.md) · [Baza danych](dokumentacja_bazy_danych.md) · [API Yahoo Finance](dokumentacja_api_yahoo_finance.md) · [Dynamiczna analiza](dynamiczna_analiza_oprogramowania.md)

Dokument przedstawia proces powstawania, ewolucję architektury oraz najważniejsze wyzwania techniczne i projektowe napotkane podczas tworzenia aplikacji InvestSimulator (React Native / Expo dla iOS, Androida i Webu z lokalną bazą SQLite oraz serwerem pośredniczącym Node.js).

---

## Faza 1: Prototypowanie i wybór źródeł danych

### 1. Pierwszy szkielet aplikacji

Prace rozpoczęto od stworzenia podstawowego szkieletu nawigacji (zakładki _InvestSimulator_ oraz _O grze_) i prostego ekranu głównego z przyciskami `KUP` / `SPRZEDAJ` oraz licznikiem ilości. W późniejszym etapie design ten został całkowicie zastąpiony.

<p align="center">
  <img src="./images/Pierwszy%20design.png" alt="Pierwszy szkielet aplikacji" width="720" />
  <br />
  <sub>Pierwszy prototyp interfejsu z podstawową nawigacją i panelem transakcji</sub>
</p>

### 2. Zmiana API giełdowego (z Finnhub na yahoo-finance2)

- **Problem:** Początkowo zintegrowano Finnhub i zbudowano pod niego backendowy serwer pośredniczący między aplikacją kliencką a zewnętrznym API. W trakcie testów okazało się jednak, że darmowy plan nakłada limity zapytań (_rate limiting_) i ogranicza dostęp do wybranych danych historycznych oraz rynków.
- **Rozwiązanie:** Przejście na bibliotekę `yahoo-finance2` po stronie serwera pośredniczącego (`backend/`). Architektura proxy została zachowana — klient (`src/api/marketService.ts`) nie odpytuje zewnętrznego dostawcy bezpośrednio, lecz komunikuje się z własnym backendem uwierzytelnianym tokenem JWT (`POST /api/guest`) oraz stosuje cache w pamięci (_stale-while-revalidate_) i deduplikację równoległych zapytań.

```ts
// src/api/marketService.ts — normalizacja bazowego adresu backendu oraz uwierzytelnianie JWT
// Klient pobiera dane przez warstwę proxy, co izoluje aplikację od zmian po stronie dostawcy.
const API_PORT = 3000;
const normalizeBaseUrl = (url: string) => url.trim().replace(/\/+$/, "");
```

### 3. Pierwszy wykres świeczkowy

Zaimplementowano pierwszy interaktywny wykres świeczkowy w aplikacji mobilnej z wykorzystaniem biblioteki `react-native-wagmi-charts`.

<p align="center">
  <img src="./images/Pierwszy%20wykres%20candles.jpg" alt="Pierwszy wykres świeczkowy" height="480" />
  <br />
  <sub>Pierwsza implementacja wykresu świeczkowego na bazie react-native-wagmi-charts</sub>
</p>

---

## Faza 2: Przebudowa UI/UX i wersja webowa

### 4. Nowy design i nawigacja

Aplikacja przeszła całkowitą przebudowę wizualną:

- wprowadzono dolną nawigację w stylu pływającej wyspy (na urządzeniach mobilnych) oraz panel boczny dla szerokich ekranów (Web),
- zaprojektowano nowy ekran Portfolio 
- wprowadzono obsługę trybu jasnego i ciemnego (`src/theme.tsx`),
- przygotowano szczegółowe widoki spółek (np. PKO Bank Polski) z wyborem zakresu czasowego, interwałów oraz panelem wartości `O / H / L / C`.

<table align="center">
  <tr>
    <td align="center" valign="top">
      <img src="./images/Nowy%20wyglad%201.jpg" alt="Nowy wygląd – jasny motyw" height="440" />
      <br />
      <sub>Ekran główny – motyw jasny</sub>
    </td>
    <td align="center" valign="top">
      <img src="./images/Nowy%20wyglad%202.jpg" alt="Nowy wygląd – ciemny motyw" height="440" />
      <br />
      <sub>Ekran główny – motyw ciemny</sub>
    </td>
    <td align="center" valign="top">
      <img src="./images/Nowy%20wyglad%203.jpg" alt="Wykres świecowy PKO Bank Polski" height="440" />
      <br />
      <sub>Szczegóły spółki z wykresem OHLC</sub>
    </td>
  </tr>
</table>

- **Problem z interakcją wykresu:** Na Androidzie nie można było poprawnie wybrać pojedynczej świeczki, aby odczytać jej wartości pod wykresem, ponieważ gest przesunięcia kolidował z nawigacją i przewijaniem. Dodatkowo generowane linie pomocnicze (_crosshair_) miały stałe wymiary niedopasowane do wersji Web.
- **Rozwiązanie:** Wprowadzono dynamiczne wyliczanie szerokości kontenera wykresu (`chartWidth`), dzięki czemu linie pomocnicze zawsze pokrywają pełną powierzchnię wykresu niezależnie od platformy i rozdzielczości. Problem z aktywacją gestu rozwiązano przez wymuszenie minimalnego czasu przytrzymania (320 ms) w komponencie `ChartCrosshair`:

```tsx
// src/components/StockCandleChart.tsx
<CandlestickChart.Provider data={chartCandles}>
  <CandlestickChart height={280} width={chartWidth}>
    <CandlestickChart.Candles
      useAnimations={false}
      renderLine={renderCandleLine}
      renderRect={renderCandleRect}
    />
    <ChartCrosshair color={colors.textMuted} minDurationMs={320}>
      {/* Tooltip wyświetlający dokładne wartości O/H/L/C wybranej świeczki */}
    </ChartCrosshair>
  </CandlestickChart>
</CandlestickChart.Provider>
```

### 5. Problemy specyficzne dla systemu Android

- **Problem z gradientami i rozmyciem (`BlurView`):** Na kafelkach kategorii aktywów pojawiały się nieestetyczne prostokąty i artefakty renderowania cieni/rozmycia. O ile na iOS oraz Webie silnik renderujący pomijał lub kompensował nakładanie się efektu rozmycia z `elevation`, o tyle na Androidzie powodowało to widoczne błędy wizualne i spadek płynności.
- **Rozwiązanie:** Wydzielono warstwę tła do komponentu `GlassBackground` (`src/components/GlassBackground.tsx`), rozdzielając sposób renderowania zależnie od `Platform.OS`. Na iOS i Webie wykorzystano natywny `BlurView` z `expo-blur`, natomiast na Androidzie zastosowano wydajne półprzezroczyste tło `colors.surfaceGlass` z kontrolą zaokrągleń przez `overflow: "hidden"`.

```tsx
// src/components/GlassBackground.tsx
{
  Platform.OS === "android" ? (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: colors.surfaceGlass },
      ]}
    />
  ) : (
    <BlurView
      pointerEvents="none"
      intensity={intensity}
      tint={isDark ? "dark" : "light"}
      style={StyleSheet.absoluteFill}
    />
  );
}
```

<p align="center">
  <img src="./images/Problem%20z%20gradientami.jpg" alt="Problem z gradientami na Androidzie" height="480" />
  <br />
  <sub>Artefakty renderowania tła i gradientów na kafelkach w systemie Android</sub>
</p>

### 6. Ekran transakcji i wersja webowa

Powstał dedykowany ekran Kup / Sprzedaj z wyszukiwarką, filtrami kategorii (_Wszystkie, Akcje, Obligacje, CFD_) oraz podglądem wolnych środków. Równolegle rozpoczęto prace nad wersją webową (Pulpit inwestora), dostosowując układ do szerokich ekranów (`src/useLayoutMode.ts`).

<table align="center">
  <tr>
    <td align="center" valign="middle">
      <img src="./images/PIERWSZE%20KUPOWANIE.jpg" alt="Pierwszy ekran kupna i sprzedaży" height="340" />
      <br />
      <sub>Mobilny ekran transakcji (Kup / Sprzedaj)</sub>
    </td>
    <td align="center" valign="middle">
      <img src="./images/pierwszy%20web.png" alt="Pierwsze implementacje wersji webowej" height="340" />
      <br />
      <sub>Pierwsza wersja Pulpitu inwestora (Web)</sub>
    </td>
  </tr>
</table>

### 7. Gesty dla rodzica okna modalnego

- **Problem z gestami tła:** Natywny komponent `Modal` w React Native nie blokuje automatycznie gestów obsługiwanych w warstwie JavaScript przez rodzica (np. `PanResponder` odpowiedzialny za przełączanie zakładek w App Stack). Powodowało to przypadkowe przełączanie ekranów w tle, gdy użytkownik wykonywał gesty wewnątrz otwartego okna modalnego.
- **Rozwiązanie:** Wprowadzono globalny kontekst blokady w pliku `src/interactionLock.tsx`. Oparty jest na liczniku referencji (`countRef`), dzięki czemu poprawnie obsługuje także zagnieżdżone modale.

```tsx
// src/interactionLock.tsx
export function useLockScreenWhileActive(active: boolean) {
  const { acquire, release } = useInteractionLock();

  useEffect(() => {
    if (!active) return;
    acquire();
    return () => release();
  }, [active, acquire, release]);
}
```

### 8. Aktualizacja do Expo w wersji 58.0

- **Problem:** Automatyczna aktualizacja aplikacji Expo Go na urządzeniach mobilnych do SDK 58.0 uniemożliwiła bieżące testowanie projektu rozwijanego dotąd na SDK 57 ze względu na niezgodność wersji. Konieczna migracja do Expo SDK 58 (`expo ~58.1.2`, `expo-router ~58.0.35`, `react-native 0.88.2`, `react 19.3.0`) ujawniła zmiany w sposobie renderowania, API oraz typowaniu wbudowanych komponentów, co wymagało dostosowania kilku obszarów aplikacji.
- **Rozwiązanie:**
  - w nawigacji zakładkowej (`src/app/(tabs)/_layout.tsx`, `src/components/SidebarTabBar.tsx`) przełączono importy `Tabs` i `BottomTabBarProps` na `expo-router/js-tabs`, zastąpiono `navigation.navigate(route.name)` wywołaniem `navigateToTab(route.key)` oraz jawnie przekazano kolory ikon w `tabBarIcon` (`focused ? colors.accent : colors.textMuted`),
  - w komponentach korzystających z referencji do natywnych kontrolek (`src/app/(tabs)/settings.tsx`, `src/components/PanelHeader.tsx`) zaktualizowano typy `useRef` z `ScrollView` / `TextInput` na `ScrollViewInstance` / `TextInputInstance` wymagane przez React Native 0.88,
  - w `app.json` jawnie zarejestrowano wtyczki `expo-font`, `expo-image`, `expo-status-bar` oraz `expo-web-browser`.

```tsx
// src/app/(tabs)/_layout.tsx — migracja zakładek na expo-router/js-tabs
import { Tabs, type BottomTabBarProps } from "expo-router/js-tabs";

// src/components/PanelHeader.tsx & settings.tsx — nowe typy referencji w RN 0.88
const inputRef = useRef<TextInputInstance>(null);
const scrollRef = useRef<ScrollViewInstance>(null);
```

---

## Faza 3: Ewolucja bazy danych

### 9. Od prostego szablonu do złożonego modelu

Początkowy schemat bazy danych (`wallet`, `transactions`, `assets`, `category_assets`, `user_profil`, `favorite_assets`) musiał zostać mocno rozbudowany wraz z pojawianiem się nowych funkcji.

<p align="center">
  <img src="./images/baza1.png" alt="Początkowy schemat bazy danych" width="760" />
  <br />
  <sub>Pierwszy schemat relacyjnej bazy danych</sub>
</p>

- **Problem kategoryzacji:** Należało zdecydować, czy aktywo może istnieć bez przypisanej kategorii.
  - **Rozwiązanie:** Wymuszono, aby każde aktywo miało kategorię przypisywaną automatycznie.

### 10. Błąd współbieżności / blokada zakupu

W trakcie rozwoju wykryto błąd w strukturze relacji bazy danych, który blokował możliwość zakupu tego samego instrumentu przez wielu użytkowników lokalnych jednocześnie. Doprowadziło to do przebudowy relacji między tabelami (`assets`, `category_assets`, `wallet`, `user`, `transaction`) oraz odseparowania transakcji od pozycji konkretnego portfela i jego kategorii.

<table align="center">
  <tr>
    <td align="center" valign="middle">
      <img src="./images/problem%20z%20aktywami.png" alt="Problem z kategoryzacją aktywów" width="380" />
      <br />
      <sub>Błąd powiązania kategorii i aktywów</sub>
    </td>
    <td align="center" valign="middle">
      <img src="./images/baza2.png" alt="Błąd relacji w bazie danych" width="380" />
      <br />
      <sub>Korekta relacji w modelu pośrednim</sub>
    </td>
  </tr>
</table>

Ustawienia szczegółowe powiadomień zostały wydzielone z głównej tabeli ustawień, aby rozdzielić odpowiedzialności oraz uprościć i ograniczyć rozmiar tabeli settings.

<p align="center">
  <img src="./images/baza3.png" alt="Rozbudowany schemat bazy danych" width="760" />
  <br />
  <sub>Rozbudowany model bazy po rozdzieleniu kont użytkowników i ustawień</sub>
</p>

### 11. Finalna struktura bazy i migracje

Ostateczny model bazy danych znacznie odbiega od pierwotnych szkiców — obejmuje m.in. tabele `orders` (zlecenia oczekujące), `positions` (otwarte partie FIFO), `api_cache`, `portfolio_snapshots`, `article`, `saved_article` oraz `custom_accent_colors`. Ze względu na skalę zmian strukturalnych w trakcie prac deweloperskich w ustawieniach aplikacji dodano funkcję pełnego wyczyszczenia i reinicjalizacji bazy danych, umożliwiającą bezpieczne wdrożenie nowego schematu bez konfliktów migracji.

<p align="center">
  <img src="./baza%20danych%20svg.svg" alt="Finalny schemat bazy danych" width="820" />
  <br />
  <sub>Finalny schemat bazy danych SQLite z pełnym zestawem tabel i relacji</sub>
</p>

---

## Faza 4: Bezpieczeństwo, logika biznesowa i edukacja

### 12. Zabezpieczenie przed SQL Injection

Wszystkie operacje na lokalnej bazie danych `expo-sqlite` zabezpieczono dwuwarstwowo:

- zastosowano wyłącznie zapytania parametryzowane (bindowanie przez `?`), eliminując konkatenację ciągów znaków w SQL,
- przed wywołaniem zapytań wprowadzono ścisłą walidację i normalizację danych wejściowych w module `src/database/checkSecurityParam.ts` (weryfikacja długości, dozwolonych znaków oraz protokołów URL).

```ts
// src/database/checkSecurityParam.ts
export function normalizeAndValidateSymbol(value: string): string {
  const symbol = value.trim().toUpperCase();

  // Przykłady poprawnych symboli: PKO.WA, BRK-B, ^GSPC, EURUSD=X
  if (
    symbol.length === 0 ||
    symbol.length > 20 ||
    !/^[A-Z0-9^][A-Z0-9.-]{0,18}(?:=[A-Z])?$/.test(symbol)
  ) {
    throw new Error("Nieprawidłowy symbol instrumentu");
  }

  return symbol;
}
```

### 13. Zmiana modelu wyceny aktywów (ze Średnia na FIFO)

- **Problem:** Wcześniejsze uśrednianie ceny zakupu wszystkich pozycji danego aktywa wprowadzało zbyt dużą fikcyjność w symulacji.
- **Rozwiązanie:** Zapisywanie każdej zakupionej paczki osobno wraz z jej kosztem. Przy sprzedaży system zamyka najstarszą paczkę (podejście FIFO).

```ts
// src/database/database.ts — pobieranie paczek do zamknięcia w kolejności FIFO
const positions = await database.getAllAsync<
  Position & { category_kind: string | null }
>(
  `SELECT p.*, c.kind AS category_kind
   FROM positions p
   INNER JOIN category_assets c ON c.id = p.category_id
   WHERE c.wallet_id = ?
     AND p.symbol = ?
     AND p.remaining_quantity > 0
   ORDER BY p.opened_at ASC, p.id ASC`,
  input.id_wallet,
  symbol,
);
```

### 14. Moduł edukacyjny i newsy

Dodano sekcję Artykułów edukacyjnych (21 materiałów tematycznych przechowywanych w bazie wraz z funkcją zapisywania ulubionych) oraz agregator wiadomości rynkowych z Polski i ze świata (`src/api/newsService.ts`).

<p align="center">
  <img src="./images/artykuly.png" alt="Artykuły edukacyjne i newsy" width="640" />
  <br />
  <sub>Moduł artykułów edukacyjnych oraz wiadomości rynkowych</sub>
</p>


### 15. Dokumentacja

- Ze względu na rosnącą objętość kodu wdrożono automatyczne generowanie dokumentacji z komentarzy za pomocą narzędzia TypeDoc.


### 16. Obsługa zleceń i poczekalnia

Zaimplementowano pełny cykl życia zlecenia kupna i sprzedaży wraz z poczekalnią dla zleceń oczekujących (`status = 'PENDING'`). Gdy użytkownik składa zlecenie poza godzinami pracy danej giełdy (`src/trading/marketHours.ts`), środki są rezerwowane, a zlecenie trafia do tabeli `orders` i zostaje automatycznie zrealizowane po otwarciu rynku (z weryfikacją tolerancji odchylenia ceny otwarcia).

```ts
// src/database/orders.ts — ochrona przed podwójnym wykonaniem zlecenia oczekującego
export async function executeOrder(
  order: Order,
  options: ExecuteOrderOptions = {},
): Promise<OrderExecutionResult> {
  if (order.status !== "PENDING") {
    return { status: order.status, order };
  }
  if (executingOrderIds.has(order.id)) {
    return { status: "PENDING", order };
  }
  executingOrderIds.add(order.id);
  // ... pobranie ceny otwarcia, sprawdzenie tolerancji i rozliczenie transakcji
}
```

<p align="center">
  <img src="./images/kupno%201.jpg" alt="Oczekujące zlecenia i filary portfela" height="480" />
  <br />
  <sub>Widok zleceń oczekujących oraz struktury portfela</sub>
</p>

---

## Faza 5: Ostatnie szlify i tryb offline

### 17. Dopracowanie wykresów i powiadomień

- Przebudowano wykres prezentujący wyniki i dzienny zysk/stratę portfela (`PortfolioResultChart.tsx`), zastępując go czytelnym wykresem słupkowym.
- Zmodyfikowano system powiadomień (`NotificationCard.tsx` i `notificationBus.ts`), aby banery informacyjne nie przechwytywały zdarzeń dotyku na całym ekranie.

<p align="center">
  <img src="./images/wykres%20portfela.png" alt="Nowy wykres postępów portfela" height="420" />
  <br />
  <sub>Wykres słupkowy dziennych wyników portfela</sub>
</p>

### 18. Obsługa braku internetu

Dodano dedykowany ekran informujący o braku połączenia z siecią, umożliwiający przejście do ustawień, korzystanie z zapisanych danych historycznych lub wyjście z aplikacji.

<p align="center">
  <img src="./images/brak%20internetu.jpg" alt="Ekran braku dostępu do internetu" height="480" />
  <br />
  <sub>Ekran obsługi trybu offline przy braku połączenia z siecią</sub>
</p>
