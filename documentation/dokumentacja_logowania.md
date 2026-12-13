# Logowanie i uwierzytelnianie

> [← Powrót do README](../README.md#31-uruchamianie) · [Ustawienia autoryzacji](../README.md#36-ustawienia) · [Architektura (Dostawcy kontekstu)](architektura.md#dostawcy-kontekstu) · [Baza danych](dokumentacja_bazy_danych.md#users)

## Przegląd rozwiązania

Mechanizm logowania zabezpiecza dostęp do aplikacji przed rozpoczęciem ładowania danych rynkowych i ekranu ładowania (`LoadingScreen`). Stan uwierzytelnienia jest weryfikowany podczas inicjalizacji aplikacji w `ThemeProvider` (`src/theme.tsx`) jeszcze zanim `AppStack` (`src/app/_layout.tsx`) uruchomi wstępne pobieranie danych (`preloadMarketData`) oraz nawigację główną `(tabs)`.

## Przepływ uruchamiania aplikacji

1. Podczas startu `ThemeProvider` ustawia `authReady = false` oraz `loggedIn = false`.
2. Z bazy SQLite pobierana jest lista profili użytkowników, aktywne konto (`getActiveAccountId`), ustawienia konta (`getSettings`) oraz informacja z `SecureStore`, czy aktywne konto ma ustawione hasło (`hasPassword`).
3. Jeśli aktywne konto **nie ma hasła**, użytkownik jest logowany automatycznie (`loggedIn = true`), a w razie niespójności ustawień flaga `biometric_enabled` jest wyłączana.
4. Jeśli aktywne konto **ma ustawione hasło**, `loggedIn` pozostaje `false`, dzięki czemu `AppStack` wyświetla `LoginScreen` przed uruchomieniem `LoadingScreen` i `preloadMarketData`.
5. Dopiero po udanym logowaniu (`loggedIn = true`) `AppStack` uruchamia `preloadMarketData()` oraz pokazuje `LoadingScreen` i docelowy stos ekranów `(tabs)`.

## Ekran logowania (`LoginScreen`)

Komponent `src/components/settings/LoginScreen.tsx` odpowiada za wybór konta i weryfikację tożsamości:

- **Lista dostępnych kont**: użytkownik może w każdej chwili wybrać dowolne konto z listy. Odrzucenie lub niepowodzenie logowania na jednym koncie nie wpuszcza do aplikacji, ale pozwala przełączyć się na inne konto.
- **Konto bez hasła**: loguje się bezpośrednio przyciskiem „Kontynuuj”.
- **Konto z hasłem**: wymaga podania poprawnego hasła weryfikowanego funkcją `verifyPassword` (`src/database/passwords.ts`, SHA-256 z losową solą w `expo-secure-store`).
- **Logowanie biometryczne**: dostępne wyłącznie na urządzeniach mobilnych (`Platform.OS !== "web"`). Dla wybranego konta sprawdzane są jednocześnie obecność hasła (`hasPassword`) oraz ustawienie `biometric_enabled` w SQLite. Gdy oba warunki są spełnione, przy wejściu na ekran lub wyborze konta systemowy monit biometryczny (`LocalAuthentication.authenticateAsync`) uruchamia się automatycznie. Na platformie `web` opcja biometrii jest całkowicie ukryta i wyłączona — logowanie odbywa się wyłącznie hasłem (jeśli jest ustawione).
- **Fallback systemowy (iOS i Android)**: w przypadku niepowodzenia lub anulowania biometrii wyświetlany jest natywny dialog systemowy (`Alert.alert`) z opcjami **„Spróbuj ponownie”** (ponowne wywołanie biometrii) oraz **„Podaj hasło”** (przekierowanie fokusu na pole hasła). Jeśli użytkownik wybierze systemowy przycisk fallbacku (`user_fallback`), fokus trafia bezpośrednio do pola hasła.

## Zależność między hasłem a biometrią w ustawieniach

Logowanie biometryczne nie może działać bez ustalonego hasła:

- W `src/app/(tabs)/settings.tsx` próba włączenia przełącznika „Logowanie biometrią” bez ustawionego hasła jest blokowana — aplikacja wyświetla komunikat ostrzegawczy i otwiera arkusz `PasswordSheet`.
- W `src/theme.tsx` funkcja `setBiometricEnabled(true)` dodatkowo weryfikuje obecność hasła w `SecureStore` przed zapisem ustawienia w bazie.
- W `src/components/settings/PasswordSheet.tsx` usunięcie hasła (`clearPassword`) wymaga podania obecnego hasła i automatycznie wyłącza logowanie biometryczne (`setBiometricEnabled(false)`).

## Zaangażowane moduły

| Moduł | Rola |
| --- | --- |
| `src/theme.tsx` | Inicjalizacja `authReady` i `loggedIn`, wymuszanie zależności biometrii od hasła |
| `src/app/_layout.tsx` | Bramkowanie `LoadingScreen` i `preloadMarketData` stanem `authReady && loggedIn` |
| `src/components/settings/LoginScreen.tsx` | Wybór konta, logowanie hasłem, automatyczna biometria i natywny fallback `Alert.alert` |
| `src/app/(tabs)/settings.tsx` | Blokada włączenia biometrii bez hasła i otwarcie `PasswordSheet` |
| `src/components/settings/PasswordSheet.tsx` | Ustawianie, zmiana oraz usuwanie hasła z wyłączeniem biometrii |
| `src/database/passwords.ts` | Przechowywanie i weryfikacja hasła (`SHA-256` + sól w `expo-secure-store`) |
