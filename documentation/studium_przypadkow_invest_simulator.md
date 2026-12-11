# InvestSimulator – Studium przypadków i cykl życia aplikacji

Dokument przedstawia proces powstawania, ewolucję architektury oraz najważniejsze wyzwania techniczne i projektowe napotkane podczas tworzenia aplikacji **InvestSimulator** (wersja mobilna oraz webowa).

## Faza 1: Prototypowanie i wybór źródeł danych

### 1. Pierwszy szkielet aplikacji

Prace rozpoczęto od stworzenia podstawowego szkieletu nawigacji (zakładki *InvestSimulator* oraz *O grze*) i prostego ekranu głównego z przyciskami `KUP` / `SPRZEDAJ` oraz licznikiem ilości. W późniejszym etapie design ten został całkowicie zastąpiony.

<img src="./images/Pierwszy%20design.png" alt="Pierwszy szkielet aplikacji" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

### 2. Zmiana API giełdowego (Finnhub → yahoofinance2)

* **Problem:** Początkowo wybrano **Finnhub** i dostosowano do niego serwer pośredniczący między klientami a API. Okazało się jednak, że wymaga on płatnego klucza API oraz nakłada limity zapytań.

* **Rozwiązanie:** Przejście na bibliotekę **`yahoofinance2`**. Serwer pośredniczący pozostał w architekturze, tworząc zdywersyfikowaną warstwę obsługującą zapytania do API.

### 3. Pierwszy wykres świeczkowy

Zaimplementowano pierwszy interaktywny wykres świeczkowy w aplikacji mobilnej z wykorzystaniem biblioteki **`react-native-wagmi-charts`**.

<img src="./images/Pierwszy%20wykres%20candles.jpg" alt="Pierwszy wykres świeczkowy" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

## Faza 2: Przebudowa UI/UX i wersja webowa

### 4. Nowy design i nawigacja

Aplikacja przeszła całkowitą przebudowę wizualną:

* wprowadzono dolną nawigację w stylu **pływającej wyspy**,
* zaprojektowano nowy ekran **Portfolio** (w trybie jasnym i ciemnym),
* przygotowano szczegółowe widoki spółek (np. PKO Bank Polski) z zakresem czasowym, interwałami oraz panelem wartości `O / H / L / C`.

<img src="./images/Nowy%20wyglad%201.jpg" alt="Nowy wygląd – jasny motyw" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

<img src="./images/Nowy%20wyglad%202.jpg" alt="Nowy wygląd – ciemny motyw" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

<img src="./images/Nowy%20wyglad%203.jpg" alt="Wykres świecowy PKO Bank Polski" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

* **Problem z interakcją wykresu:** Na Androidzie nie można było poprawnie wybrać pojedynczej świeczki, aby wyświetlić jej dane pod wykresem.
  * **Rozwiązanie:** *(Do uzupełnienia – w dokumentacji źródłowej widnieje placeholder `TREZBA WYPEŁNIĆ`)*.

### 5. Problemy specyficzne dla systemu Android

* **Problem z gradientami:** Na kafelkach kategorii aktywów bez zdefiniowanego koloru tła pojawiały się nieestetyczne prostokąty.
  * **Rozwiązanie:** Dodanie jawnego koloru tła na kafelkach.

<img src="./images/Problem%20z%20gradientami.jpg" alt="Problem z gradientami na Androidzie" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">



### 6. Ekran transakcji i wersja webowa

Powstał dedykowany ekran **Kup / Sprzedaj** z wyszukiwarką, filtrami kategorii (*Wszystkie, Akcje, Obligacje, CFD*) oraz podglądem wolnych środków. Równolegle rozpoczęto prace nad **wersją webową** (Pulpit inwestora).

<img src="./images/PIERWSZE%20KUPOWANIE.jpg" alt="Pierwszy ekran kupna i sprzedaży" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

<img src="./images/pierwszy%20web.png" alt="Pierwsze implementacje wersji webowej" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

## Faza 3: Ewolucja bazy danych

### 7. Od prostego szablonu do złożonego modelu

Początkowy schemat bazy danych (`wallet`, `transactions`, `assets`, `category_assets`, `user_profil`, `favorite_assets`) musiał zostać mocno rozbudowany wraz z pojawianiem się nowych funkcji.

<img src="./images/baza1.png" alt="Początkowy schemat bazy danych" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

* **Problem kategoryzacji:** Należało zdecydować, czy aktywo może istnieć bez przypisanej kategorii.
  * **Rozwiązanie:** Wymuszono, aby każde aktywo miało kategorię przypisywaną automatycznie.

### 8. Błąd współbieżności / blokada zakupu

W trakcie rozwoju wykryto błąd w strukturze bazy danych, który blokował możliwość zakupu tej samej akcji przez wielu użytkowników jednocześnie. Doprowadziło to do przebudowy relacji między tabelami (`assets_copy`, `category_assets_copy`, `users`, `settings`, `notification_settings`).

<img src="./images/problem%20z%20aktywami.png" alt="Problem z kategoryzacją aktywów" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">




<img src="./images/baza2.png" alt="Błąd relacji w bazie danych" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

<img src="./images/baza3.png" alt="Rozbudowany schemat bazy danych" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

### 9. Finalna struktura bazy i migracje

Ostateczny model bazy danych znacznie odbiega od pierwotnych szkiców (obejmuje m.in. `orders`, `positions`, `api_cache`, `portfolio_snapshots`, `article`, `saved_article`, `custom_accent_colors`). Ze względu na skalę zmian dodano w aplikacji przycisk pozwalający na **wyczyszczenie całej bazy danych**, aby nowa struktura mogła wdrożyć się bez konfliktów.
![alt text](<baza danych svg.svg>)
## Faza 4: Bezpieczeństwo, logika biznesowa i edukacja

### 10. Zabezpieczenie przed SQL Injection

* Zastosowano **zapytania parametryzowane** (znak `?`).
* Do każdej funkcji odpytującej bazę dodano **walidację danych wejściowych** (sprawdzanie typów, długości oraz dozwolonych znaków).

### 11. Zmiana modelu wyceny aktywów (Średnia → FIFO)

* **Problem:** Wcześniejsze uśrednianie ceny zakupu wszystkich pozycji danego aktywa wprowadzało zbyt dużą fikcyjność w symulacji.
* **Rozwiązanie:** Zapisywanie każdej zakupionej paczki osobno wraz z jej kosztem. Przy sprzedaży system zamyka **najstarszą paczkę** (podejście FIFO).

### 12. Moduł edukacyjny, newsy

* Dodano sekcję **Artykułów edukacyjnych** (21 materiałów) oraz wiadomości z Polski i ze świata.


### 13. Dokumentacja
* Ze względu na rosnącą objętość kodu wdrożono automatyczne generowanie dokumentacji z komentarzy za pomocą narzędzia **TypeDoc**.

<img src="./images/artykuly.png" alt="Artykuły edukacyjne i newsy" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

### 14. Obsługa zleceń i poczekalnia

Zaimplementowano pełny proces kupna i sprzedaży akcji wraz z **poczekalnią dla zleceń oczekujących** – na wypadek, gdy dana giełda  w momencie składania zlecenia była zamknięta.

<img src="./images/kupno%201.jpg" alt="Oczekujące zlecenia i filary portfela" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

## Faza 5: Ostatnie szlify i tryb offline

### 15. Dopracowanie wykresów i powiadomień

* Zmieniono wykres obrazujący postępy i dzienny zysk/stratę portfela (czytelny wykres słupkowy).
* Poprawiono wyświetlanie powiadomień, aby nie blokowały dotyku na całym ekranie.

<img src="./images/wykres%20portfela.png" alt="Nowy wykres postępów portfela" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">

### 16. Obsługa braku internetu

Dodano dedykowany ekran informujący o braku połączenia z siecią, umożliwiający przejście do ustawień, korzystanie z zapisanych danych historycznych lub wyjście z aplikacji.

<img src="./images/brak%20internetu.jpg" alt="Ekran braku dostępu do internetu" style="max-width: 100%; max-height: 700px; width: auto; height: auto;">


