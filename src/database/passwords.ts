/**
 * Lokalne hasła kont w aplikacji.
 *
 * Hasło nie jest zapisywane wprost. Pod kluczem
 * `investsimulator.password.<userId>` trzymany jest tekst `"<sól>:<skrót>"`,
 * gdzie skrót to SHA-256 z `"<sól>:<hasło>"`, a sól to losowy UUID.
 * Konto bez zapisanego hasła nie wymaga hasła przy logowaniu.
 *
 * Magazyn: na telefonie SecureStore (Keychain / Keystore), na webie
 * `localStorage` — `expo-secure-store` nie działa w przeglądarce. Na webie
 * skrót jest więc czytelny dla skryptów strony; to wystarcza w symulatorze,
 * bo hasło chroni tylko lokalne konto w tej przeglądarce.
 *
 * **Błędy magazynu są traktowane bezpiecznie** (*fail closed*): gdy nie da się
 * odczytać hasła, konto uznajemy za chronione i nie wpuszczamy bez hasła.
 * Jeśli magazynu nie ma wcale (np. przeglądarka z wyłączonym
 * `localStorage`), konta nie mają haseł.
 *
 * @module src/database/passwords
 */
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Klucz SecureStore z hasłem danego konta.
 *
 * @param userId Identyfikator użytkownika.
 * @returns Klucz, np. `"investsimulator.password.1"`.
 */
const passwordKey = (userId: number) => `investsimulator.password.${userId}`;

/** Operacje magazynu haseł, wspólne dla SecureStore i `localStorage`. */
interface PasswordStore {
  /** Czy magazyn działa na tej platformie. */
  isAvailable(): Promise<boolean>;
  /** Odczytuje wartość; `null`, gdy jej nie ma. Błąd magazynu rzuca wyjątek. */
  get(key: string): Promise<string | null>;
  /** Zapisuje wartość. */
  set(key: string, value: string): Promise<void>;
  /** Usuwa wartość. */
  remove(key: string): Promise<void>;
}

/** Magazyn na telefonie: SecureStore. */
const secureStore: PasswordStore = {
  isAvailable: () => SecureStore.isAvailableAsync(),
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value),
  remove: (key) => SecureStore.deleteItemAsync(key),
};

/**
 * `localStorage` przeglądarki albo `null`, gdy go nie ma lub jest zablokowany
 * (sam dostęp do `window.localStorage` może wtedy rzucić wyjątek).
 *
 * @returns Magazyn przeglądarki albo `null`.
 */
function browserStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Magazyn na webie: `localStorage`. */
const webStore: PasswordStore = {
  isAvailable: async () => browserStorage() !== null,
  get: async (key) => {
    const storage = browserStorage();
    if (!storage) throw new Error("localStorage jest niedostępny");
    return storage.getItem(key);
  },
  set: async (key, value) => {
    const storage = browserStorage();
    if (!storage) throw new Error("localStorage jest niedostępny");
    storage.setItem(key, value);
  },
  remove: async (key) => {
    browserStorage()?.removeItem(key);
  },
};

/**
 * Magazyn haseł dla bieżącej platformy.
 *
 * @returns `localStorage` na webie, SecureStore na telefonie.
 */
const store = (): PasswordStore =>
  Platform.OS === "web" ? webStore : secureStore;

/**
 * Liczy skrót SHA-256 hasła z solą.
 *
 * @param password Hasło w postaci jawnej.
 * @param salt Sól (losowy UUID).
 * @returns Skrót w postaci szesnastkowej.
 */
async function hash(password: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${password}`,
  );
}

/**
 * Sprawdza, czy na tej platformie da się zapisać hasło. Gdy nie, formularze
 * ukrywają opcję jego ustawienia.
 *
 * @returns `true`, gdy magazyn haseł (SecureStore lub `localStorage`) działa.
 */
export async function isPasswordStorageAvailable(): Promise<boolean> {
  try {
    return await store().isAvailable();
  } catch {
    return false;
  }
}

/**
 * Sprawdza, czy konto ma ustawione hasło.
 *
 * @param userId Identyfikator użytkownika.
 * @returns `true`, gdy hasło jest zapisane **albo nie da się tego odczytać**
 *   (błąd magazynu — konto traktujemy jak chronione); `false`, gdy hasła nie
 *   ma lub platforma nie ma magazynu haseł.
 */
export async function hasPassword(userId: number): Promise<boolean> {
  if (!(await isPasswordStorageAvailable())) return false;
  try {
    return Boolean(await store().get(passwordKey(userId)));
  } catch {
    return true;
  }
}

/**
 * Ustawia lub zmienia hasło konta. Za każdym razem losowana jest nowa sól.
 *
 * @param userId Identyfikator użytkownika.
 * @param password Nowe hasło w postaci jawnej.
 * @throws Gdy magazyn haseł jest niedostępny.
 */
export async function setPassword(
  userId: number,
  password: string,
): Promise<void> {
  const salt = Crypto.randomUUID();
  const digest = await hash(password, salt);
  await store().set(passwordKey(userId), `${salt}:${digest}`);
}

/**
 * Wynik sprawdzenia hasła ({@link checkPassword}):
 * - `"ok"` — hasło poprawne albo konto nie ma hasła,
 * - `"wrong"` — hasło błędne,
 * - `"unreadable"` — nie udało się odczytać zapisanego hasła (błąd magazynu
 *   lub uszkodzony zapis); dostęp i tak jest blokowany.
 */
export type PasswordCheckResult = "ok" | "wrong" | "unreadable";

/** Komunikat dla użytkownika, gdy zapisanego hasła nie da się odczytać. */
export const PASSWORD_UNREADABLE_MESSAGE =
  "Nie udało się odczytać hasła tego konta. Spróbuj ponownie za chwilę.";

/**
 * Sprawdza hasło konta i rozróżnia hasło błędne od błędu odczytu, żeby
 * ekrany mogły pokazać właściwy komunikat.
 *
 * @param userId Identyfikator użytkownika.
 * @param password Wpisane hasło.
 * @returns Wynik sprawdzenia — patrz {@link PasswordCheckResult}.
 */
export async function checkPassword(
  userId: number,
  password: string,
): Promise<PasswordCheckResult> {
  if (!(await isPasswordStorageAvailable())) return "ok";

  let stored: string | null;
  try {
    stored = await store().get(passwordKey(userId));
  } catch {
    return "unreadable";
  }
  if (!stored) return "ok";

  const [salt, digest] = stored.split(":");
  if (!salt || !digest) return "unreadable";

  try {
    const candidate = await hash(password, salt);
    return candidate === digest ? "ok" : "wrong";
  } catch {
    return "unreadable";
  }
}

/**
 * Sprawdza, czy podane hasło jest poprawne dla konta.
 *
 * @param userId Identyfikator użytkownika.
 * @param password Wpisane hasło.
 * @returns `true`, gdy hasło się zgadza lub konto nie ma hasła; `false`, gdy
 *   hasło jest błędne albo nie da się go odczytać (patrz {@link checkPassword}).
 */
export async function verifyPassword(
  userId: number,
  password: string,
): Promise<boolean> {
  return (await checkPassword(userId, password)) === "ok";
}

/**
 * Usuwa hasło konta — logowanie nie będzie go wymagać. Błąd magazynu jest ignorowany.
 *
 * @param userId Identyfikator użytkownika.
 */
export async function clearPassword(userId: number): Promise<void> {
  try {
    await store().remove(passwordKey(userId));
  } catch {
    // Brak magazynu haseł
  }
}
