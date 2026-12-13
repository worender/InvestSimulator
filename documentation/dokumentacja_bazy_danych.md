# Baza danych

> [← Powrót do README](../README.md#23-sqlite3) · [Architektura (Baza danych)](architektura.md#baza-danych) · [Studium przypadków (Ewolucja bazy)](studium_przypadkow_invest_simulator.md#faza-3-ewolucja-bazy-danych) · [Dynamiczna analiza](dynamiczna_analiza_oprogramowania.md)

## Wykorzystana technologia

### SQLite

Aplikacja korzysta z relacyjnej bazy danych SQLite za pośrednictwem biblioteki
`expo-sqlite`. SQLite jest wbudowanym silnikiem bazodanowym — nie wymaga
uruchamiania osobnego serwera ani połączenia z internetem, aby odczytywać i
zapisywać lokalne dane.

Na urządzeniach mobilnych baza jest przechowywana jako plik `invest-simulator.db`
w prywatnej pamięci aplikacji. Dane pozostają dostępne po ponownym uruchomieniu
aplikacji, ale nie są automatycznie synchronizowane z serwerem ani z innymi
urządzeniami. W wersji webowej `expo-sqlite` korzysta z pamięci przeglądarki.

Przy pierwszym użyciu aplikacja otwiera bazę i inicjalizuje jej strukturę:
tworzy tabele oraz włącza kontrolę kluczy obcych. Operacje na danych wykonuje moduł `src/database/database.ts`, który udostępnia funkcje odczytu i zapisu. Wiele operacji jest wykonywanych w transakcjach, co pomaga zachować spójność danych.


## Diagram
![alt text](<bada danych 13 grudnia.svg>)
## Opis tabel

Poniższe tabele opisują kolumny, ich typy oraz najważniejsze ograniczenia. Kolumny
bez oznaczenia `NOT NULL` są opcjonalne.

### `users`
Tabela przechowuje podstawowe dane użytkowników. 

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny numer użytkownika|
| `username` | `text` | `NOT NULL`, unikalna, domyślnie `'Investor'` | Nazwa użytkownika |
| `pass_hash` | `text` | — | Hash hasła|
| `avatar_uri` | `text` | — | Link do zdjęcia w pamięci telefonu |
| `active` | `integer` | Domyślnie `1` | Flaga określająca czy konto jest aktywne |
| `created_at` | `integer` | `NOT NULL` | Czas utworzenia konta |

### `wallet`
Tabela przechowuje portfele użytkowników, w tym dostępne saldo. Jeden użytkownik może mieć 5 portfelów.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator portfela |
| `balance` | `real` | `NOT NULL`, domyślnie `10000` | Aktualne saldo gotówkowe portfela |
| `currency` | `text` | — | Waluta używana do prezentacji wartości portfela |
| `id_user` | `integer` | — | Identyfikator właściciela portfela |
| `name` | `text` | — | Nazwa portfela |
| `icon` | `text` | Domyślnie `'wallet-outline'` | Nazwa ikony reprezentującej portfel |

### `category_assets`
Tabela przechowuje kategorie przypisane do konkretnego portfela.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator kategorii aktywów |
| `name` | `text` | — | Nazwa kategorii |
| `wallet_id` | `integer` | — | Identyfikator portfela, do którego należy kategoria |
| `kind` | `text` | — | Rodzaj aktywów grupowanych w kategorii np. CFD, Obligacje, Crypto |

### `positions`
Tabela przechowuje otwarte pozycje inwestycyjne, ich ilości, cenę zakupu i parametry rynkowe.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator pozycji |
| `category_id` | `integer` | `NOT NULL` | Identyfikator kategorii, do której przypisano pozycję |
| `symbol` | `text` | `NOT NULL` | Giełdowy symbol instrumentu |
| `initial_quantity` | `real` | `NOT NULL` | Początkowa ilość instrumentu w pozycji |
| `remaining_quantity` | `real` | `NOT NULL` | Ilość instrumentu pozostała w pozycji |
| `buy_price` | `real` | `NOT NULL` | Cena zakupu instrumentu |
| `opened_at` | `integer` | `NOT NULL` | Czas otwarcia pozycji |
| `name` | `text` | — | Nazwa instrumentu |
| `exchange` | `text` | — | Giełda, na której notowany jest instrument |
| `currency` | `text` | — | Waluta ceny instrumentu |
| `buy_price_wallet` | `real` | — | Cena zakupu przeliczona na walutę portfela |
| `leverage` | `real` | `NOT NULL`, domyślnie `1` | Dźwignia zastosowana dla pozycji |

### `portfolio_snapshots`
Tabela przechowuje dzienne migawki portfela, wykorzystywane do odtworzenia zmian jego wartości w czasie.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator migawki |
| `wallet_id` | `integer` | `NOT NULL` | Identyfikator portfela, którego dotyczy migawka |
| `snapshot_date` | `integer` | `NOT NULL` | Dzień, na który zapisano stan portfela |
| `cash_balance` | `real` | `NOT NULL` | Saldo gotówkowe portfela w danym dniu |
| `assets_value` | `real` | `NOT NULL` | Łączna wartość rynkowa aktywów w danym dniu |
| `profit` | `real` |  | Łączny zysk aktywów w danym dniu |
### `transactions`
Tabela przechowuje historię transakcji instrumentami oraz powiązane z nimi koszty i przeliczenia walutowe.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator transakcji |
| `symbol` | `text` | `NOT NULL` | Giełdowy symbol instrumentu |
| `type` | `text` | `NOT NULL` | Rodzaj transakcji, np. kupno lub sprzedaż |
| `quantity` | `real` | `NOT NULL` | Ilość instrumentu objęta transakcją |
| `price` | `real` | `NOT NULL` | Cena jednostkowa instrumentu w chwili transakcji |
| `created_at` | `integer` | `NOT NULL` | Czas utworzenia zapisu transakcji |
| `id_wallet` | `integer` | — | Identyfikator portfela powiązanego z transakcją |
| `name` | `text` | — | Nazwa instrumentu |
| `exchange` | `text` | — | Giełda, na której notowany jest instrument |
| `currency` | `text` | — | Waluta ceny instrumentu |
| `fx_rate` | `real` | — | Kurs wymiany użyty przy przeliczeniu waluty |
| `fee` | `real` | — | Opłata związana z transakcją |
| `total_wallet` | `real` | — | Łączna wartość transakcji w walucie portfela |
| `category_id` | `integer` | — | Identyfikator kategorii aktywów powiązanej z transakcją |
| `financing_cost` | `real` | `NOT NULL`, domyślnie `0` | Koszt finansowania transakcji |
| `tax` | `real` | `NOT NULL`, domyślnie `0` | Podatek naliczony dla transakcji |

### `dividend_payments`
Tabela przechowuje zaksięgowane wypłaty dywidend dla portfeli. Ograniczenie
unikalności zapobiega ponownemu zapisaniu tej samej wypłaty dla portfela,
instrumentu i dnia bez prawa do dywidendy (`ex_date`).

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator wypłaty |
| `id_wallet` | `integer` | `NOT NULL`, klucz obcy do `wallet.id` | Portfel, na który zaksięgowano dywidendę |
| `symbol` | `text` | `NOT NULL` | Giełdowy symbol instrumentu |
| `ex_date` | `integer` | `NOT NULL` | Dzień bez prawa do dywidendy zapisany jako znacznik czasu |
| `quantity` | `real` | `NOT NULL` | Liczba jednostek uprawniających do wypłaty |
| `amount_per_share` | `real` | `NOT NULL` | Kwota dywidendy przypadająca na jedną jednostkę |
| `currency` | `text` | `NOT NULL` | Waluta dywidendy |
| `gross_amount` | `real` | `NOT NULL` | Kwota dywidendy przed podatkiem |
| `tax_amount` | `real` | `NOT NULL` | Kwota pobranego podatku |
| `net_amount` | `real` | `NOT NULL` | Kwota dywidendy po podatku |
| `fx_rate` | `real` | `NOT NULL` | Kurs wymiany użyty przy księgowaniu |
| `processed_at` | `integer` | `NOT NULL` | Czas zaksięgowania wypłaty |

### `orders`
Tabela przechowuje zlecenia inwestycyjne, ich parametry wykonania oraz aktualny status.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator zlecenia |
| `id_wallet` | `integer` | `NOT NULL` | Identyfikator portfela, z którego składane jest zlecenie |
| `category_id` | `integer` | — | Identyfikator kategorii aktywów zlecenia |
| `symbol` | `text` | `NOT NULL` | Giełdowy symbol instrumentu |
| `name` | `text` | — | Nazwa instrumentu |
| `exchange` | `text` | — | Giełda, na której notowany jest instrument |
| `currency` | `text` | — | Waluta ceny instrumentu |
| `type` | `text` | `NOT NULL` | Rodzaj zlecenia |
| `quantity` | `real` | `NOT NULL` | Ilość instrumentu objęta zleceniem |
| `reference_price` | `real` | `NOT NULL` | Cena odniesienia używana przy sprawdzaniu warunków zlecenia |
| `tolerance_percent` | `real` | `NOT NULL` | Dopuszczalne odchylenie ceny wyrażone w procentach |
| `fx_rate` | `real` | — | Kurs wymiany waluty użyty dla zlecenia |
| `reserved_amount` | `real` | `NOT NULL`, domyślnie `0` | Kwota zarezerwowana na potrzeby zlecenia |
| `leverage` | `real` | `NOT NULL`, domyślnie `1` | Dźwignia zastosowana dla zlecenia |
| `position_id` | `integer` | — | Identyfikator powiązanej pozycji, jeśli zlecenie jej dotyczy |
| `status` | `text` | `NOT NULL`, domyślnie `'PENDING'` | Bieżący status zlecenia |
| `scheduled_at` | `integer` | `NOT NULL` | Zaplanowany czas sprawdzenia lub realizacji zlecenia |
| `created_at` | `integer` | `NOT NULL` | Czas utworzenia zlecenia |
| `executed_at` | `integer` | — | Czas wykonania zlecenia, jeśli zostało zrealizowane |
| `execution_price` | `real` | — | Cena, po której zlecenie zostało wykonane |
| `failure_reason` | `text` | — | Powód niepowodzenia zlecenia, jeśli wystąpił |

### `favorite_assets`
Tabela przechowuje obserwowane przez użytkownika instrumenty, ich status ulubionych oraz licznik interakcji.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator obserwowanego instrumentu |
| `user_id` | `integer` | `NOT NULL` | Identyfikator użytkownika |
| `symbol` | `text` | `NOT NULL` | Giełdowy symbol instrumentu |
| `counter` | `integer` | — | Licznik odwiedzin lub interakcji z instrumentem |
| `favorite` | `integer` | Domyślnie `0` | Flaga określająca, czy instrument jest ulubiony |

### `notification_settings`
Tabela przechowuje ustawienia powiadomień użytkownika dla poszczególnych obszarów aplikacji.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator zestawu ustawień |
| `user_id` | `integer` | `NOT NULL`, unikalna | Identyfikator użytkownika, którego dotyczą ustawienia |
| `notifications_enabled` | `integer` | Domyślnie `1` | Główna flaga włączająca lub wyłączająca powiadomienia |
| `portfolio` | `integer` | Domyślnie `1` | Ustawienie powiadomień o portfelu |
| `market` | `integer` | Domyślnie `1` | Ustawienie powiadomień rynkowych |
| `news` | `integer` | Domyślnie `1` | Ustawienie powiadomień o wiadomościach |
| `transactions` | `integer` | Domyślnie `1` | Ustawienie powiadomień o transakcjach |
| `reminders` | `integer` | Domyślnie `1` | Ustawienie powiadomień o przypomnieniach |

### `settings`
Tabela przechowuje preferencje wyglądu i działania aplikacji przypisane do użytkownika.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator zestawu ustawień |
| `user_id` | `integer` | `NOT NULL`, unikalna | Identyfikator użytkownika, którego dotyczą ustawienia |
| `dark_mode` | `integer` | Domyślnie `1` | Flaga określająca użycie ciemnego motywu |
| `color_mode` | `text` | Domyślnie `'default'` | Wybrany wariant kolorystyczny aplikacji |
| `multi_currency` | `integer` | Domyślnie `0` | Flaga określająca obsługę wielu walut |
| `font_size` | `text` | Domyślnie `'medium'` | Wybrany rozmiar tekstu |
| `biometric_enabled` | `integer` | Domyślnie `0` | Flaga określająca użycie uwierzytelniania biometrycznego |
| `currency` | `text` | Domyślnie `'PLN'` | Preferowana waluta użytkownika |

### `custom_accent_colors`
Tabela przechowuje własne kolory akcentu użytkownika w ustalonej kolejności.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator koloru |
| `user_id` | `integer` | `NOT NULL` | Identyfikator użytkownika, który dodał kolor |
| `color` | `text` | `NOT NULL` | Wartość koloru akcentu |
| `position` | `integer` | `NOT NULL`, domyślnie `0` | Pozycja koloru na liście użytkownika |

### `category_article`
Tabela zawiera unikalne kategorie wykorzystywane do porządkowania artykułów edukacyjnych.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator kategorii |
| `category` | `text` | `NOT NULL`, unikalna | Nazwa kategorii artykułów |

### `article`
Tabela przechowuje treść artykułów edukacyjnych oraz ich metadane potrzebne do wyświetlania i sortowania.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator artykułu |
| `title` | `text` | — | Tytuł artykułu |
| `text` | `text` | — | Pełna treść artykułu |
| `category_id` | `integer` | — | Identyfikator kategorii artykułu |
| `slug` | `text` | `NOT NULL`, unikalna | Unikalny tekstowy identyfikator artykułu |
| `summary` | `text` | — | Krótkie podsumowanie artykułu |
| `read_minutes` | `integer` | — | Szacowany czas czytania w minutach |
| `language` | `text` | Domyślnie `'pl'` | Język artykułu |
| `author` | `text` | — | Autor artykułu |
| `sort_order` | `integer` | Domyślnie `0` | Wartość określająca kolejność wyświetlania |

### `source`
Tabela przechowuje dane bibliograficzne źródeł cytowanych w artykułach.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `id` | `integer` | Klucz główny, autoincrement, `NOT NULL` | Unikalny identyfikator źródła |
| `author` | `text` | `NOT NULL` | Autor publikacji lub instytucja |
| `title` | `text` | `NOT NULL` | Tytuł książki lub dokumentu |
| `publisher` | `text` | `NOT NULL` | Wydawca źródła |
| `year` | `integer` | `NOT NULL` | Rok publikacji |
| `url` | `text` | — | Adres internetowy źródła, jeśli jest dostępny |

### `article_source`
Tabela łącznikowa realizuje relację wiele-do-wielu między artykułami a źródłami i przechowuje kolejność cytowań.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `article_id` | `integer` | `NOT NULL`, część klucza głównego | Identyfikator powiązanego artykułu |
| `source_id` | `integer` | `NOT NULL`, część klucza głównego | Identyfikator powiązanego źródła |
| `position` | `integer` | `NOT NULL`, domyślnie `0` | Kolejność źródła na liście cytowań artykułu |

### `saved_article`
Tabela łącznikowa zapisuje artykuły dodane przez użytkowników do listy „do przeczytania później”.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `user_id` | `integer` | `NOT NULL`, część klucza głównego | Identyfikator użytkownika zapisującego artykuł |
| `saved_article_id` | `integer` | `NOT NULL`, część klucza głównego | Identyfikator zapisanego artykułu |

### `api_cache`
Tabela przechowuje odpowiedzi zewnętrznych usług API wraz z kluczem i czasem pobrania, aby umożliwić ich ponowne wykorzystanie.

| Kolumna | Typ | Ograniczenia / wartość domyślna | Opis |
| --- | --- | --- | --- |
| `cache_key` | `text` | Klucz główny, `NOT NULL` | Unikalny klucz identyfikujący buforowaną odpowiedź |
| `payload` | `text` | `NOT NULL` | Zapisana treść odpowiedzi API |
| `fetched_at` | `integer` | `NOT NULL` | Czas pobrania odpowiedzi z API|


## Relacje

| Tabela źródłowa | Kolumna | Tabela docelowa | Kolumna docelowa |
| --- | --- | --- | --- |
| `wallet` | `id_user` | `users` | `id` |
| `category_assets` | `wallet_id` | `wallet` | `id` |
| `positions` | `category_id` | `category_assets` | `id` |
| `portfolio_snapshots` | `wallet_id` | `wallet` | `id` |
| `transactions` | `id_wallet` | `wallet` | `id` |
| `dividend_payments` | `id_wallet` | `wallet` | `id` |
| `orders` | `id_wallet` | `wallet` | `id` |
| `favorite_assets` | `user_id` | `users` | `id` |
| `notification_settings` | `user_id` | `users` | `id` |
| `settings` | `user_id` | `users` | `id` |
| `custom_accent_colors` | `user_id` | `users` | `id` |
| `article` | `category_id` | `category_article` | `id` |
| `article_source` | `article_id` | `article` | `id` |
| `article_source` | `source_id` | `source` | `id` |
| `saved_article` | `user_id` | `users` | `id` |
| `saved_article` | `saved_article_id` | `article` | `id` |

## Walidacja parametrów

Parametry przekazywane do funkcji obsługujących bazę są sprawdzane przed
wykonaniem operacji. Walidatory znajdują się w pliku
`src/database/checkSecurityParam.ts`. W zależności od rodzaju wartości m.in.
przycinają zbędne spacje i normalizują zapis, sprawdzają dozwolone znaki i
długość tekstu, format symbolu instrumentu i kodu waluty, poprawność adresu
zdjęcia. Wartości logiczne są
weryfikowane jako `0` lub `1`.

Niepoprawna wartość powoduje zgłoszenie błędu i nie powinna zostać zapisana.
Dodatkowo zapytania SQL korzystają z parametrów, a ograniczenia tabel i klucze
obce sprawdzają poprawność części danych już na poziomie bazy.

## Testy

Testy jednostkowe uruchamiane poleceniem `npm test` sprawdzają m.in.
normalizację oraz odrzucanie niepoprawnych symboli, nazw, adresów URL, kodów
walut, liczb, dat i wartości logicznych. Testy walidatorów znajdują się w
`src/database/__tests__/checksecurityParam.test.ts`.

Projekt zawiera też ekran deweloperski `/database-test`, na którym można
uruchomić testy integracyjne warstwy bazy. Sprawdzają one m.in. inicjalizację
bazy, operacje na użytkownikach, portfelach, pozycjach i transakcjach, migawki
portfela, cache oraz usuwanie danych. Wyniki są wyświetlane jako `PASS` lub
`FAIL`.

> **Uwaga:** testy na ekranie `/database-test` usuwają i ponownie tworzą lokalną
> bazę danych. Należy uruchamiać je wyłącznie w odizolowanym środowisku testowym, ponieważ
> mogą skasować zapisane dane użytkownika.
