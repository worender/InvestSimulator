/**
 * Zapamiętanie aktywnego konta i stanu zalogowania między uruchomieniami aplikacji.
 *
 * Na telefonie wartości są trzymane w `expo-secure-store`, a na webie (gdzie
 * SecureStore nie działa) w `localStorage` — to nie są dane wrażliwe. Bez tego
 * po odświeżeniu strony aplikacja zawsze wracała na konto nr 1, a jego
 * ustawienia (np. kolor) wyglądały, jakby zmiany na innym koncie się nie
 * zapisały. Gdy magazyn jest niedostępny, odczyt zwraca wartości domyślne,
 * a zapis jest pomijany — aplikacja działa wtedy na koncie domyślnym (id 1).
 *
 * @module src/database/activeAccount
 */
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Klucz magazynu z identyfikatorem aktywnego konta.
 */
const ACTIVE_ACCOUNT_KEY = "investsimulator.activeAccountId";
/**
 * Klucz magazynu ze stanem zalogowania (`"1"` / `"0"`).
 */
const LOGGED_IN_KEY = "investsimulator.loggedIn";

/**
 * Odczytuje wartość z magazynu platformy (`localStorage` na webie, SecureStore
 * na telefonie) bez rzucania wyjątków — błąd odczytu jest traktowany jak brak wartości.
 *
 * @param key Klucz wartości.
 * @returns Zapisana wartość albo `null`.
 */
async function safeGet(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web")
      return globalThis.localStorage?.getItem(key) ?? null;
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

/**
 * Zapisuje wartość w magazynie platformy bez rzucania wyjątków — brak magazynu nie
 * blokuje zmiany ustawień.
 *
 * @param key Klucz wartości.
 * @param value Wartość do zapisania.
 */
async function safeSet(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      globalThis.localStorage?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Brak magazynu nie powinien blokować ustawień.
  }
}

/**
 * Zwraca identyfikator konta, które było aktywne przy ostatnim użyciu aplikacji.
 *
 * @returns Identyfikator użytkownika; `1` (konto domyślne), gdy brak zapisanej
 *   lub poprawnej wartości.
 */
export async function getActiveAccountId(): Promise<number> {
  const stored = await safeGet(ACTIVE_ACCOUNT_KEY);
  const parsed = Number(stored);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/**
 * Zapamiętuje aktywne konto (np. po przełączeniu konta w ustawieniach).
 *
 * @param userId Identyfikator użytkownika z tabeli `users`.
 */
export async function setActiveAccountId(userId: number): Promise<void> {
  await safeSet(ACTIVE_ACCOUNT_KEY, String(userId));
}

/**
 * Sprawdza, czy użytkownik był zalogowany przy ostatnim użyciu aplikacji.
 *
 * @returns `false` tylko po jawnym wylogowaniu; domyślnie `true`.
 */
export async function getLoggedIn(): Promise<boolean> {
  const stored = await safeGet(LOGGED_IN_KEY);
  return stored !== "0";
}

/**
 * Zapamiętuje stan zalogowania (wylogowanie pokazuje ekran logowania przy następnym starcie).
 *
 * @param value `true` — zalogowany, `false` — wylogowany.
 */
export async function setLoggedIn(value: boolean): Promise<void> {
  await safeSet(LOGGED_IN_KEY, value ? "1" : "0");
}
